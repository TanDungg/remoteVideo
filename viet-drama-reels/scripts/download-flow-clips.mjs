import {execFileSync, spawn} from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {resolveChromeExe, resolveChromeProfileDir, resolveStorageRoot} from './lib/paths.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const projectRoot = path.resolve(__dirname, '..');

const CHROME_EXE = resolveChromeExe();
const PROFILE_DIR = resolveChromeProfileDir(projectRoot);
const CDP_PORT = 9234;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const epSlug = (process.argv[2] ?? 'ep01').toLowerCase();
const accountIdx = Number(process.argv[3] ?? '7');
const brand = JSON.parse(fs.readFileSync(path.join(projectRoot, 'brand.config.json'), 'utf8'));
const ep = JSON.parse(fs.readFileSync(path.join(projectRoot, 'episodes', `${epSlug}.json`), 'utf8'));
const epFlowDir = path.join(resolveStorageRoot(projectRoot, brand), ep.seriesId, 'Flow', epSlug);
const clipsDir = path.join(epFlowDir, 'clips');
const tempDir = path.join(epFlowDir, '.dl-temp');
const cachePath = path.join(epFlowDir, '.flow-projects.json');

fs.mkdirSync(clipsDir, {recursive: true});
fs.mkdirSync(tempDir, {recursive: true});

if (!fs.existsSync(cachePath)) {
	throw new Error(`Missing Flow project cache: ${cachePath}`);
}
const cache = JSON.parse(fs.readFileSync(cachePath, 'utf8'));
const projectUrl = cache[`u${accountIdx}`];
if (!projectUrl) {
	throw new Error(`No cached project URL for u${accountIdx} in ${cachePath}`);
}

const isValidVideo = (filePath) => {
	if (!fs.existsSync(filePath)) return false;
	try {
		if (fs.statSync(filePath).size < 40_000) return false;
		const out = execFileSync(
			'ffprobe',
			['-v', 'error', '-show_entries', 'format=duration', '-of', 'default=nw=1:nk=1', filePath],
			{encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore']},
		).trim();
		const dur = Number(out);
		return Number.isFinite(dur) && dur >= 2.0;
	} catch {
		return false;
	}
};

class CDP {
	constructor(wsUrl) {
		this.ws = new WebSocket(wsUrl);
		this.id = 0;
		this.pending = new Map();
		this.ready = new Promise((res, rej) => {
			this.ws.onopen = res;
			this.ws.onerror = rej;
		});
		this.ws.onmessage = (ev) => {
			const msg = JSON.parse(ev.data);
			if (msg.id && this.pending.has(msg.id)) {
				const entry = this.pending.get(msg.id);
				this.pending.delete(msg.id);
				clearTimeout(entry.timer);
				if (msg.error) entry.rej(new Error(JSON.stringify(msg.error)));
				else entry.res(msg.result);
			}
		};
	}
	send(method, params = {}, timeoutMs = 45000) {
		const id = ++this.id;
		return new Promise((res, rej) => {
			const timer = setTimeout(() => {
				if (this.pending.has(id)) {
					this.pending.delete(id);
					rej(new Error(`CDP timeout after ${timeoutMs}ms on ${method}`));
				}
			}, timeoutMs);
			this.pending.set(id, {res, rej, timer});
			this.ws.send(JSON.stringify({id, method, params}));
		});
	}
	async evalVal(expression) {
		const r = await this.send('Runtime.evaluate', {expression, returnByValue: true, awaitPromise: true});
		if (r.exceptionDetails) throw new Error(`Eval exception: ${JSON.stringify(r.exceptionDetails)}`);
		return r.result?.value;
	}
	async clickPoint(x, y) {
		await this.send('Input.dispatchMouseEvent', {type: 'mouseMoved', x, y});
		await this.send('Input.dispatchMouseEvent', {type: 'mousePressed', x, y, button: 'left', clickCount: 1});
		await this.send('Input.dispatchMouseEvent', {type: 'mouseReleased', x, y, button: 'left', clickCount: 1});
	}
	close() {
		this.ws.close();
	}
}

const parseShotNumber = (rawTitle) => {
	const t = String(rawTitle || '').trim();
	let m = t.match(/shot[-_\s]?0?(\d{1,2})\b/i);
	if (m) return Number(m[1]);
	m = t.match(/^0?(\d{1,2})(?:\b|[-_\s.])/);
	if (m) return Number(m[1]);
	m = t.match(/\b(?:cảnh|canh|clip|video)\s*0?(\d{1,2})\b/i);
	if (m) return Number(m[1]);
	return null;
};

async function run() {
	console.log(`[dl-flow] Opening ${projectUrl} via .chrome-agent-profile...`);
	const child = spawn(
		CHROME_EXE,
		[
			`--remote-debugging-port=${CDP_PORT}`,
			`--user-data-dir=${PROFILE_DIR}`,
			'--no-first-run',
			'--no-default-browser-check',
			'--disable-session-crashed-bubble',
			'--window-size=1440,980',
			projectUrl,
		],
		{stdio: 'ignore'},
	);

	let target = null;
	for (let i = 0; i < 40; i++) {
		try {
			const res = await fetch(`http://127.0.0.1:${CDP_PORT}/json`);
			const list = await res.json();
			target = list.find((t) => t.type === 'page' && t.url && !t.url.startsWith('chrome://'));
			if (target) break;
		} catch {}
		await sleep(400);
	}
	if (!target) {
		try {
			child.kill();
		} catch {}
		throw new Error('Could not connect to Chrome CDP — make sure the visible .chrome-agent-profile Chrome window is closed first!');
	}

	const cdp = new CDP(target.webSocketDebuggerUrl);
	try {
		await cdp.ready;
		await cdp.send('Page.enable');
		await cdp.send('Browser.setDownloadBehavior', {
			behavior: 'allow',
			downloadPath: tempDir,
			eventsEnabled: true,
		});

		for (let w = 0; w < 30; w++) {
			const ok = await cdp.evalVal(`document.querySelectorAll('img[src*="/asb/"]').length > 0`);
			if (ok) break;
			await sleep(800);
		}
		await sleep(1800);

		// Scroll down gradually to ensure all gallery cards render, then inspect all video cards
		const seenBySrc = new Map();
		const collectVisibleCards = async () => {
			const raw = JSON.parse(
				await cdp.evalVal(`(() => {
          const imgs = [...document.querySelectorAll('img[src*="/asb/"]')];
          const out = [];
          for (const el of imgs) {
            const src = el.currentSrc || el.src || '';
            if (!src) continue;
            const alt = el.alt || '';
            let isVideo = alt === 'Hình thu nhỏ của video đã tạo' || /video/i.test(alt);
            let tile = el.closest('flow-grid-tile-container, flow-tile-container, flow-video-tile');
            let txt = '';
            let p = el.parentElement;
            for (let d = 0; d < 7 && p && p !== document.body; d++, p = p.parentElement) {
              const pr = p.getBoundingClientRect();
              const pt = (p.innerText || '').trim();
              if (pr.width > 90 && pr.width < 820 && pr.height > 90 && pr.height < 680) {
                if (pt.includes('play_circle') || /\\b0:\\d{2}\\b/.test(pt)) isVideo = true;
                if (!tile && pt.length > 0) tile = p;
                if (pt.length > txt.length && pt.length < 300) txt = pt;
              }
            }
            const label = (tile ? (tile.innerText || '') : txt).replace(/\\s+/g, ' ').trim();
            out.push({src, alt, isVideo, label});
          }
          return JSON.stringify(out);
        })()`),
			);
			for (const c of raw) {
				if (c.isVideo && !seenBySrc.has(c.src)) {
					seenBySrc.set(c.src, c);
				}
			}
		};

		await collectVisibleCards();
		for (let s = 1; s <= 14; s++) {
			await cdp.evalVal(`window.scrollBy(0, 650)`);
			await sleep(600);
			await collectVisibleCards();
		}
		await cdp.evalVal(`window.scrollTo(0, 0)`);
		await sleep(600);

		const videoCards = [...seenBySrc.values()];
		console.log(`[dl-flow] Found ${videoCards.length} video cards in project:`);
		const mapped = [];
		const unmatched = [];
		for (const vc of videoCards) {
			const cleanLabel = vc.label.replace(/play_circle|more_vert|favorite|download|0:\d\d/gi, ' ').replace(/\s+/g, ' ').trim();
			const shotNum = parseShotNumber(cleanLabel);
			console.log(`  - shot=${shotNum ?? '?'} | label="${cleanLabel.slice(0, 80)}"`);
			if (shotNum !== null && shotNum >= 1 && shotNum <= ep.beats.length) {
				mapped.push({shotNum, src: vc.src, label: cleanLabel});
			} else {
				unmatched.push({src: vc.src, label: cleanLabel});
			}
		}

		// Deduplicate by shotNum (keep first/top-most latest generation if renamed duplicates exist)
		const byShot = new Map();
		for (const m of mapped) {
			if (!byShot.has(m.shotNum)) byShot.set(m.shotNum, m);
		}
		const missingShots = [];
		for (let n = 1; n <= ep.beats.length; n++) {
			if (!byShot.has(n)) missingShots.push(n);
		}
		if (missingShots.length === 1 && unmatched.length === 1) {
			console.log(`[dl-flow] Assigning sole unmatched video ("${unmatched[0].label}") to sole missing slot shot-${String(missingShots[0]).padStart(2, '0')} for inspection.`);
			byShot.set(missingShots[0], {shotNum: missingShots[0], src: unmatched[0].src, label: unmatched[0].label});
		}
		const ordered = [...byShot.values()].sort((a, b) => a.shotNum - b.shotNum);
		console.log(`[dl-flow] Matched ${ordered.length}/${ep.beats.length} renamed video shots.`);

		for (const item of ordered) {
			const pad = String(item.shotNum).padStart(2, '0');
			const beat = ep.beats[item.shotNum - 1];
			const destPath = path.join(clipsDir, `${pad}_${beat.id}.mp4`);
			if (isValidVideo(destPath)) {
				console.log(`[dl-flow] Skip existing valid clip: ${path.basename(destPath)}`);
				continue;
			}
			console.log(`[dl-flow] Downloading ${path.basename(destPath)} ("${item.label}")...`);
			const beforeFiles = new Set(fs.readdirSync(tempDir));

			// Scroll target card into view
			let cardPos = null;
			for (let sc = 0; sc < 8; sc++) {
				cardPos = JSON.parse(
					await cdp.evalVal(`(() => {
            const el = [...document.querySelectorAll('img[src*="/asb/"]')].find(x => (x.currentSrc || x.src) === ${JSON.stringify(item.src)});
            if (!el) return 'null';
            el.scrollIntoView({block: 'center'});
            const r = el.getBoundingClientRect();
            return JSON.stringify({x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2)});
          })()`),
				);
				if (cardPos) break;
				await cdp.evalVal(`window.scrollBy(0, 550)`);
				await sleep(500);
			}
			if (!cardPos) {
				console.warn(`[dl-flow] Could not locate DOM card for ${path.basename(destPath)} — skipping`);
				continue;
			}
			await sleep(450);
			await cdp.send('Input.dispatchMouseEvent', {type: 'mouseMoved', x: 6, y: 6});
			await sleep(150);
			await cdp.send('Input.dispatchMouseEvent', {type: 'mouseMoved', x: cardPos.x, y: cardPos.y});
			await sleep(650);

			const clickedMore = await cdp.evalVal(`(() => {
        const targetImg = [...document.querySelectorAll('img[src*="/asb/"]')].find(x => (x.currentSrc || x.src) === ${JSON.stringify(item.src)});
        let scoped = [];
        const tileHost = targetImg?.closest?.('flow-grid-tile-container, flow-tile-container, flow-video-tile');
        if (tileHost) {
          const hits = [...tileHost.querySelectorAll('button')].filter(b => /Tuỳ chọn khác|Tùy chọn khác|More options|more_vert/i.test((b.getAttribute('aria-label') || '') + ' ' + (b.innerText || '')) && b.getBoundingClientRect().width > 0);
          if (hits.length > 0) scoped = [hits[0]];
        }
        const all = scoped.length > 0
          ? scoped
          : [...document.querySelectorAll('button')].filter(b => {
              const lbl = (b.getAttribute('aria-label') || '') + ' ' + (b.innerText || '');
              const r = b.getBoundingClientRect();
              return /Tuỳ chọn khác|Tùy chọn khác|More options|more_vert/i.test(lbl) && r.width > 0 && Math.hypot(r.left + r.width/2 - ${cardPos.x}, r.top + r.height/2 - ${cardPos.y}) < 420;
            });
        if (all.length === 0) return false;
        all.sort((a, b) => {
          const ra = a.getBoundingClientRect();
          const rb = b.getBoundingClientRect();
          return Math.hypot(ra.left + ra.width/2 - ${cardPos.x}, ra.top + ra.height/2 - ${cardPos.y}) - Math.hypot(rb.left + rb.width/2 - ${cardPos.x}, rb.top + rb.height/2 - ${cardPos.y});
        });
        all[0].click();
        return true;
      })()`);
			if (!clickedMore) {
				console.warn(`[dl-flow] More options button not found for ${path.basename(destPath)}`);
				continue;
			}

			let dlCoord = null;
			for (let m = 0; m < 6; m++) {
				await sleep(400);
				dlCoord = JSON.parse(
					await cdp.evalVal(`(() => {
            const b = [...document.querySelectorAll('[role=menuitem]')].find(x => /Tải xuống|Download/i.test(x.innerText || '') && x.getBoundingClientRect().width > 0);
            if (!b) return 'null';
            const r = b.getBoundingClientRect();
            return JSON.stringify({x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2)});
          })()`),
				);
				if (dlCoord) break;
			}
			if (!dlCoord) {
				console.warn(`[dl-flow] Download menuitem not found for ${path.basename(destPath)}`);
				await cdp.send('Input.dispatchKeyEvent', {type: 'keyDown', key: 'Escape', code: 'Escape'});
				await cdp.send('Input.dispatchKeyEvent', {type: 'keyUp', key: 'Escape', code: 'Escape'});
				continue;
			}
			await cdp.send('Input.dispatchMouseEvent', {type: 'mouseMoved', x: dlCoord.x, y: dlCoord.y});
			await sleep(650);

			let clickedSub = false;
			for (let s = 0; s < 8; s++) {
				const hit = await cdp.evalVal(`(() => {
          const b = [...document.querySelectorAll('[role=menuitem]')].find(x => {
            const t = (x.innerText || '').trim();
            return /(^|\\s)720p(\\s|$)|Original|gốc/i.test(t) && !/GIF/i.test(t) && x.getBoundingClientRect().width > 0;
          });
          if (!b) return false;
          b.click();
          return true;
        })()`);
				if (hit) {
					clickedSub = true;
					break;
				}
				if (s === 2) await cdp.clickPoint(dlCoord.x, dlCoord.y);
				await sleep(400);
			}
			if (!clickedSub) {
				console.warn(`[dl-flow] 720p/Original submenu item not found for ${path.basename(destPath)}`);
				continue;
			}

			let saved = false;
			for (let w = 0; w < 180; w++) {
				await sleep(800);
				const cur = fs.readdirSync(tempDir).filter((f) => !beforeFiles.has(f));
				const done = cur.filter((f) => !f.endsWith('.crdownload') && !f.endsWith('.tmp') && /\.mp4$/i.test(f));
				if (done.length > 0) {
					const srcDl = path.join(tempDir, done[0]);
					fs.renameSync(srcDl, destPath);
					if (isValidVideo(destPath)) {
						console.log(`[dl-flow]   ✓ Saved ${path.basename(destPath)} (${(fs.statSync(destPath).size / 1024 / 1024).toFixed(2)} MB)`);
						saved = true;
						break;
					}
				}
			}
			if (!saved) {
				console.warn(`[dl-flow] Timed out downloading ${path.basename(destPath)}`);
			}
			await sleep(900);
		}
	} finally {
		try {
			cdp.close();
		} catch {}
		try {
			child.kill();
		} catch {}
	}
}

run().catch((err) => {
	console.error('[dl-flow] ERROR:', err.message);
	process.exit(1);
});
