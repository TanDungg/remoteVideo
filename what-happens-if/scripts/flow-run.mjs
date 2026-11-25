import {execFileSync, spawn} from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const projectRoot = path.resolve(__dirname, '..');

const CHROME_EXE = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const PROFILE_DIR = path.join(projectRoot, '.chrome-agent-profile');
const FLOW_STORAGE_ROOT = 'D:\\Làm Youtube\\What Happens If\\Flow';
const CDP_PORT = 9233;
const DEFAULT_ACCOUNTS = [0, 1, 2, 3, 4];

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function parseArgs(argv) {
	const out = {
		ep: null,
		project: projectRoot,
		flowRoot: null,
		mode: 'video',
		model: null,
		aspect: null,
		duration: null,
		only: null,
		startAccount: 0,
		accounts: [...DEFAULT_ACCOUNTS],
		dryRun: false,
		maxWaitSec: 240,
	};
	for (let i = 0; i < argv.length; i++) {
		const a = argv[i];
		if (a === '--ep' && argv[i + 1]) out.ep = argv[++i].toLowerCase();
		else if (a === '--project' && argv[i + 1]) out.project = path.resolve(argv[++i]);
		else if (a === '--flow-root' && argv[i + 1]) out.flowRoot = path.resolve(argv[++i]);
		else if (a === '--mode' && argv[i + 1]) out.mode = argv[++i].toLowerCase();
		else if (a === '--model' && argv[i + 1]) out.model = argv[++i];
		else if (a === '--aspect' && argv[i + 1]) out.aspect = argv[++i];
		else if (a === '--duration' && argv[i + 1]) {
			const d = Math.round(Number(argv[++i]));
			if (Number.isFinite(d)) out.duration = Math.min(15, Math.max(3, d));
		} else if (a === '--accounts' && argv[i + 1]) {
			out.accounts = argv[++i]
				.split(',')
				.map((s) => Number(s.trim()))
				.filter((n) => Number.isInteger(n) && n >= 0);
		} else if (a === '--only' && argv[i + 1]) {
			out.only = new Set(
				argv[++i]
					.split(',')
					.map((s) => s.trim())
					.filter(Boolean),
			);
		} else if (a === '--start-account' && argv[i + 1]) {
			out.startAccount = Math.max(0, Number(argv[++i]) || 0);
		} else if (a === '--max-wait' && argv[i + 1]) {
			out.maxWaitSec = Math.max(60, Number(argv[++i]) || 210);
		} else if (a === '--dry-run') {
			out.dryRun = true;
		}
	}
	if (!out.model) {
		out.model = out.mode === 'images' ? 'Nano Banana Pro' : 'Veo 3.1 - Lite';
	}
	if (!out.ep) {
		throw new Error('Usage: node scripts/flow-run.mjs --ep ep007 [--mode video|images] [--model "Veo 3.1 - Lite"] [--aspect 16:9|9:16] [--accounts 0,1,2,3,4] [--only scene-01-shot-01] [--start-account 0] [--dry-run]');
	}
	return out;
}

function isValidImage(filePath) {
	if (!fs.existsSync(filePath)) return false;
	try {
		return fs.statSync(filePath).size > 20_000;
	} catch {
		return false;
	}
}

function buildImagePrompt(shot, hasRef, aspect = '9:16') {
	const orientationNote =
		aspect === '16:9'
			? 'Full-bleed borderless edge-to-edge 16:9 widescreen horizontal illustration: continuous seamless natural lighting and scenery across the ENTIRE 16:9 canvas with ZERO top/bottom letterbox bars, ZERO horizontal dark bands, ZERO vignette stripes, and ZERO borders. Place the mascot clearly in the central/lower-middle focal zone with natural headroom above.'
			: 'Full-bleed borderless edge-to-edge vertical artwork: fill the ENTIRE frame from top edge to bottom edge with continuous atmospheric painted sky/ceiling gradients and foreground terrain — NEVER add solid flat bars, letterbox stripes, panels, or white/dark borders at the top or bottom edges. Keep the upper sky/wall naturally calm and uncluttered without harsh bright hotspots behind where titles appear.';
	const characterLock = hasRef
		? 'Keep the EXACT cute cartoon mascot character design from the attached reference image 100% locked: perfectly round PURE STARK WHITE cartoon head with bold black ink outline, large expressive black-and-white eyes with zero cheek blush, sleek solid-black stick-figure torso and legs ending in simple solid-black rounded oval feet, white 4-finger cartoon gloves, and ONE bright cyan (#22D3EE) wristband on the left wrist. STRICTLY FORBIDDEN: NO rosy cheeks, NO pink blush, NO shoes, NO sneakers, NO boots, NO socks, NO pants/shirts/clothing, NO chubby blob body, NO extra limbs or accessories.'
		: '2D modern stylized vector cartoon explainer illustration matching a bold-outlined YouTube science mascot: cute oversized pure-white round head with thick black ink outline, large expressive black-and-white eyes with zero cheek blush, sleek solid-black stick torso and legs ending in simple solid-black rounded oval feet, white 4-finger cartoon gloves, single bright cyan wristband. NO rosy cheeks, NO shoes/sneakers, NO clothes.';
	return [
		characterLock,
		`Scene artwork: ${shot.visualIdea}`,
		`Composition & camera: ${shot.cameraDirection}`,
		`${orientationNote} ABSOLUTELY NO text, NO words, NO letters, NO numbers, NO UI labels anywhere.`,
	].join(' ');
}

function isValidVideo(filePath) {
	if (!fs.existsSync(filePath)) return false;
	try {
		const stat = fs.statSync(filePath);
		if (stat.size < 40_000) return false;
		const out = execFileSync(
			'ffprobe',
			[
				'-v',
				'error',
				'-show_entries',
				'format=duration',
				'-of',
				'default=nw=1:nk=1',
				filePath,
			],
			{encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore']},
		).trim();
		const dur = Number(out);
		return Number.isFinite(dur) && dur >= 1.5;
	} catch {
		return false;
	}
}

class CDP {
	constructor(wsUrl) {
		this.ws = new WebSocket(wsUrl);
		this.id = 0;
		this.pending = new Map();
		this.listeners = new Map();
		this.ready = new Promise((res, rej) => {
			this.ws.onopen = res;
			this.ws.onerror = rej;
		});
		this.ws.onmessage = (ev) => {
			const msg = JSON.parse(ev.data);
			if (msg.id && this.pending.has(msg.id)) {
				const {res, rej} = this.pending.get(msg.id);
				this.pending.delete(msg.id);
				if (msg.error) rej(new Error(JSON.stringify(msg.error)));
				else res(msg.result);
			} else if (msg.method && this.listeners.has(msg.method)) {
				for (const cb of this.listeners.get(msg.method)) {
					try {
						cb(msg.params);
					} catch {}
				}
			}
		};
	}
	on(method, cb) {
		if (!this.listeners.has(method)) this.listeners.set(method, []);
		this.listeners.get(method).push(cb);
	}
	send(method, params = {}) {
		const id = ++this.id;
		return new Promise((res, rej) => {
			this.pending.set(id, {res, rej});
			this.ws.send(JSON.stringify({id, method, params}));
		});
	}
	async evalVal(expression) {
		const r = await this.send('Runtime.evaluate', {
			expression,
			returnByValue: true,
			awaitPromise: true,
		});
		if (r.exceptionDetails) {
			throw new Error(`Eval exception: ${JSON.stringify(r.exceptionDetails)}`);
		}
		return r.result?.value;
	}
	async clickPoint(x, y) {
		await this.send('Input.dispatchMouseEvent', {
			type: 'mouseMoved',
			x,
			y,
		});
		await this.send('Input.dispatchMouseEvent', {
			type: 'mousePressed',
			x,
			y,
			button: 'left',
			clickCount: 1,
		});
		await this.send('Input.dispatchMouseEvent', {
			type: 'mouseReleased',
			x,
			y,
			button: 'left',
			clickCount: 1,
		});
	}
	close() {
		this.ws.close();
	}
}

async function launchIsolatedChrome(initialUrl) {
	// Refuse to collide with another lingering Chrome instance on CDP_PORT
	const child = spawn(
		CHROME_EXE,
		[
			`--remote-debugging-port=${CDP_PORT}`,
			`--user-data-dir=${PROFILE_DIR}`,
			'--no-first-run',
			'--no-default-browser-check',
			'--disable-session-crashed-bubble',
			'--window-size=1440,960',
			initialUrl,
		],
		{stdio: 'ignore'},
	);

	let target = null;
	for (let i = 0; i < 40; i++) {
		try {
			const res = await fetch(`http://127.0.0.1:${CDP_PORT}/json`);
			const list = await res.json();
			target = list.find(
				(t) => t.type === 'page' && t.url && !t.url.startsWith('chrome://'),
			);
			if (target) break;
		} catch {}
		await sleep(400);
	}
	if (!target) {
		try {
			child.kill();
		} catch {}
		throw new Error(`Timed out waiting for isolated Chrome on port ${CDP_PORT}. Close any visible Open-Agent-Chrome window if locked.`);
	}
	const cdp = new CDP(target.webSocketDebuggerUrl);
	await cdp.ready;
	await cdp.send('Page.enable');
	await cdp.send('DOM.enable');
	return {child, cdp};
}

async function dismissPromoBanner(cdp) {
	await cdp.evalVal(`(() => {
    const b = [...document.querySelectorAll('button')].find(x =>
      /Đóng biểu ngữ|close banner/i.test((x.innerText || '') + ' ' + (x.getAttribute('aria-label') || ''))
    );
    if (b) b.click();
  })()`);
}

async function waitForFlowReady(cdp, selectorExpr, timeoutMs = 25000) {
	const deadline = Date.now() + timeoutMs;
	while (Date.now() < deadline) {
		const ok = await cdp.evalVal(selectorExpr);
		if (ok) return true;
		await sleep(600);
	}
	return false;
}

async function readAccountStatus(cdp, accountIdx) {
	await cdp.send('Page.navigate', {url: `https://flow.google.com/u/${accountIdx}/`});
	await waitForFlowReady(
		cdp,
		`!!document.querySelector('[aria-label="Thông tin về tài khoản"], [aria-label="Account info"]') && !(document.body.innerText || '').includes('Đang tải')`,
		25000,
	);
	await sleep(1600);
	await dismissPromoBanner(cdp);
	await sleep(300);

	const hasAccountBtn = await cdp.evalVal(`!!document.querySelector('[aria-label="Thông tin về tài khoản"], [aria-label="Account info"]')`);
	if (!hasAccountBtn) {
		const dbgUrl = await cdp.evalVal('location.href');
		const dbgTxt = await cdp.evalVal('(document.body.innerText||"").slice(0,200).replace(/\\s+/g," ")');
		console.log(`[flow-run] DEBUG /u/${accountIdx}/ no avatarCoord | url=${dbgUrl} | body=${dbgTxt}`);
		return {accountIdx, email: 'UNKNOWN', credits: 0, resetText: 'Not signed in'};
	}

	let parsed = {email: 'UNKNOWN', credits: 0, resetText: ''};
	for (let attempt = 0; attempt < 3; attempt++) {
		await cdp.evalVal(`document.querySelector('[aria-label="Thông tin về tài khoản"], [aria-label="Account info"]')?.click()`);
		await sleep(1200);

		const rawInfo = await cdp.evalVal(`(() => {
      const emailMatch = document.body.innerText.match(/[\\w.+-]+@gmail\\.com/);
      const creditMatch = document.body.innerText.match(/(\\d[\\d.,]*)\\s+(?:tín dụng Google Flow|Google Flow credits|credits)/i);
      const resetMatch = document.body.innerText.match(/(?:Đặt lại lúc|Resets)[^\\n]*/i);
      return JSON.stringify({
        email: emailMatch ? emailMatch[0] : 'UNKNOWN',
        credits: creditMatch ? Number(creditMatch[1].replace(/[.,]/g, '')) : 0,
        resetText: resetMatch ? resetMatch[0].trim() : ''
      });
    })()`);
		parsed = JSON.parse(rawInfo);
		if (parsed.email !== 'UNKNOWN') break;
		await sleep(900);
	}

	await cdp.send('Input.dispatchKeyEvent', {type: 'keyDown', key: 'Escape', code: 'Escape'});
	await cdp.send('Input.dispatchKeyEvent', {type: 'keyUp', key: 'Escape', code: 'Escape'});
	await sleep(300);

	return {accountIdx, ...parsed};
}

async function ensureEpisodeProject(cdp, accountIdx, epSlug, cachePath) {
	let cache = {};
	if (fs.existsSync(cachePath)) {
		try {
			cache = JSON.parse(fs.readFileSync(cachePath, 'utf8'));
		} catch {}
	}
	const key = `u${accountIdx}`;
	if (cache[key]) {
		await cdp.send('Page.navigate', {url: cache[key]});
		const ready = await waitForFlowReady(
			cdp,
			`!!document.querySelector('[aria-label="Điều kiện kích hoạt cài đặt"]')`,
			20000,
		);
		if (ready) {
			await sleep(1200);
			return cache[key];
		}
	}

	await cdp.send('Page.navigate', {url: `https://flow.google.com/u/${accountIdx}/`});
	await waitForFlowReady(
		cdp,
		`!![...document.querySelectorAll('button, a, [role=button]')].find(x => /Dự án mới|New project/i.test((x.innerText || '') + ' ' + (x.getAttribute('aria-label') || '')))`,
		25000,
	);
	await sleep(800);
	await dismissPromoBanner(cdp);

	const newBtn = JSON.parse(
		await cdp.evalVal(`(() => {
      const el = [...document.querySelectorAll('button, a, [role=button]')].find(x =>
        /Dự án mới|New project/i.test((x.innerText || '') + ' ' + (x.getAttribute('aria-label') || ''))
      );
      if (!el) return 'null';
      const r = el.getBoundingClientRect();
      return JSON.stringify({x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2)});
    })()`),
	);
	if (!newBtn) throw new Error(`Could not find "+ Dự án mới" on /u/${accountIdx}/`);
	await cdp.clickPoint(newBtn.x, newBtn.y);

	const loaded = await waitForFlowReady(
		cdp,
		`!!document.querySelector('[aria-label="Điều kiện kích hoạt cài đặt"]')`,
		25000,
	);
	if (!loaded) throw new Error(`Editor settings pill did not appear on /u/${accountIdx}/`);
	await sleep(1200);

	const projUrl = await cdp.evalVal('location.href');
	cache[key] = projUrl;
	fs.mkdirSync(path.dirname(cachePath), {recursive: true});
	fs.writeFileSync(cachePath, `${JSON.stringify(cache, null, 2)}\n`, 'utf8');
	console.log(`[flow-run] Cached ${epSlug} project on /u/${accountIdx}/: ${projUrl}`);
	await dismissFlowAgent(cdp);
	await sleep(800);
	return projUrl;
}

async function dismissFlowAgent(cdp) {
	// Close "Tác nhân Flow" sidebar and/or switch Agent pill from "spark" -> "spark_off" so standard "Bắt đầu / Kết thúc" composer appears
	const closeSidebar = JSON.parse(
		await cdp.evalVal(`(() => {
      const b = [...document.querySelectorAll('button')].find(x => (x.innerText || '').trim() === 'right_panel_close' && x.getBoundingClientRect().width > 0);
      if (!b) return 'null';
      const r = b.getBoundingClientRect();
      return JSON.stringify({x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2)});
    })()`),
	);
	if (closeSidebar) {
		await cdp.clickPoint(closeSidebar.x, closeSidebar.y);
		await sleep(600);
	}
	const agentToggle = JSON.parse(
		await cdp.evalVal(`(() => {
      const b = document.querySelector('[aria-label="Tác nhân Flow"]');
      if (!b || b.getBoundingClientRect().width === 0) return 'null';
      if ((b.innerText || '').trim() !== 'spark') return 'null';
      const r = b.getBoundingClientRect();
      return JSON.stringify({x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2)});
    })()`),
	);
	if (agentToggle) {
		await cdp.clickPoint(agentToggle.x, agentToggle.y);
		await sleep(700);
	}
}

async function configureGenerationSettings(cdp, {mode, model, aspect, durationSec = null}) {
	await dismissFlowAgent(cdp);
	const pillCoord = JSON.parse(
		await cdp.evalVal(`(() => {
      const el = document.querySelector('[aria-label="Điều kiện kích hoạt cài đặt"]');
      if (!el) return 'null';
      const r = el.getBoundingClientRect();
      return JSON.stringify({x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2)});
    })()`),
	);
	if (!pillCoord) throw new Error('Settings pill not found');
	for (let pTry = 0; pTry < 4; pTry++) {
		if (pTry === 0 || pTry === 2) {
			await cdp.evalVal(`document.querySelector('[aria-label="Điều kiện kích hoạt cài đặt"]')?.click()`);
		} else {
			const freshPill = JSON.parse(
				await cdp.evalVal(`(() => {
          const el = document.querySelector('[aria-label="Điều kiện kích hoạt cài đặt"]');
          if (!el) return 'null';
          const r = el.getBoundingClientRect();
          return JSON.stringify({x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2)});
        })()`),
			);
			if (freshPill) await cdp.clickPoint(freshPill.x, freshPill.y);
		}
		await sleep(900);
		const panelOpen = await cdp.evalVal(`!!document.querySelector('[aria-label="Chọn nhóm mô hình"]') || !![...document.querySelectorAll('div')].find(d => (d.innerText || '').includes('tín dụng') && d.getBoundingClientRect().width < 420)`);
		if (panelOpen) break;
		await sleep(500);
	}

	const clickOptionText = async (labelText) => {
		const coord = JSON.parse(
			await cdp.evalVal(`(() => {
        const panel = [...document.querySelectorAll('div')].find(d => (d.innerText || '').includes('tín dụng') && d.getBoundingClientRect().width < 420);
        if (!panel) return 'null';
        const b = [...panel.querySelectorAll('button, [role=tab], [role=radio], [role=option], div, span')].find(e => {
          const t = (e.innerText || '').trim();
          const r = e.getBoundingClientRect();
          return (t === ${JSON.stringify(labelText)} || t.endsWith(${JSON.stringify(labelText)}) || t.endsWith('(' + ${JSON.stringify(labelText)} + ')')) && r.width > 12 && r.height > 12 && r.width < 240 && r.height < 60;
        });
        if (!b) return 'null';
        const p = b.closest('button, [role=tab], [role=radio]') || b;
        const r = p.getBoundingClientRect();
        return JSON.stringify({x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2)});
      })()`),
		);
		if (coord) {
			await cdp.clickPoint(coord.x, coord.y);
			await sleep(300);
		}
	};

	if (mode === 'images') {
		await clickOptionText('Hình ảnh');
		await sleep(500);
	} else {
		await clickOptionText('Video');
		await sleep(300);
		await clickOptionText('Khung hình');
	}
	await clickOptionText(aspect);

	let dropCoord = null;
	for (let attempt = 0; attempt < 8; attempt++) {
		dropCoord = JSON.parse(
			await cdp.evalVal(`(() => {
        const panel = [...document.querySelectorAll('div')].find(d => (d.innerText || '').includes('tín dụng') && d.getBoundingClientRect().width < 480);
        const b = document.querySelector('[aria-label="Chọn nhóm mô hình"]')
          || (panel && [...panel.querySelectorAll('button, [role=combobox]')].find(e => /Omni|Veo|Nano|Imagen/i.test(e.innerText)));
        if (!b) return 'null';
        const r = b.getBoundingClientRect();
        return JSON.stringify({x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2), text: (b.innerText || '').replace(/\\s+/g, ' ').trim()});
      })()`),
		);
		if (dropCoord) break;
		await sleep(350);
	}
	if (!dropCoord) {
		const dbg = await cdp.evalVal(`(() => ({
      pill: document.querySelector('[aria-label="Điều kiện kích hoạt cài đặt"]')?.innerText?.replace(/\\s+/g,' '),
      hasPanelTxt: [...document.querySelectorAll('div')].filter(d => (d.innerText||'').includes('tín dụng')).map(d => ({w: Math.round(d.getBoundingClientRect().width), txt: d.innerText.slice(0,120).replace(/\\n+/g,'|')})).slice(0,3),
      btns: [...document.querySelectorAll('button')].filter(b => b.getBoundingClientRect().top > 400 && b.getBoundingClientRect().left > 500).map(b => ({aria: b.getAttribute('aria-label'), txt: (b.innerText||'').replace(/\\s+/g,' ')}))
    }))()`);
		console.log('[flow-run] DEBUG dropCoord missing:', JSON.stringify(dbg));
		throw new Error('Model selector button not found');
	}
	if (!dropCoord.text.includes(model)) {
		let optCoord = null;
		for (let mTry = 0; mTry < 4 && !optCoord; mTry++) {
			if (mTry === 0 || mTry === 2) {
				await cdp.clickPoint(dropCoord.x, dropCoord.y);
			}
			await sleep(450);
			optCoord = JSON.parse(
				await cdp.evalVal(`(() => {
          const candidates = [...document.querySelectorAll('[role=option], [role=menuitem], [role=menuitemradio], button, div')].filter(e => {
            const t = (e.innerText || '').trim();
            const r = e.getBoundingClientRect();
            return t.includes(${JSON.stringify(model)}) && r.height > 16 && r.height < 80 && r.width > 80 && r.width < 420;
          });
          candidates.sort((a, b) => a.getBoundingClientRect().height - b.getBoundingClientRect().height);
          const b = candidates[0];
          if (!b) return 'null';
          const r = b.getBoundingClientRect();
          return JSON.stringify({x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2)});
        })()`),
			);
		}
		if (!optCoord) throw new Error(`Model option "${model}" not found (button showed "${dropCoord.text}")`);
		await cdp.clickPoint(optCoord.x, optCoord.y);
		await sleep(450);
	}

	// Always enforce x1 to conserve Pro credits!
	await clickOptionText('x1');
	if (mode !== 'images' && model.includes('Omni')) {
		await clickOptionText('720p');
		if (durationSec !== null) {
			const targetDur = Math.min(15, Math.max(3, Math.round(durationSec)));
			const sliderRect = JSON.parse(
				await cdp.evalVal(`(() => {
          const panel = [...document.querySelectorAll('div')].find(d => (d.innerText || '').includes('tín dụng') && d.getBoundingClientRect().width < 480);
          const slider = panel?.querySelector('input[aria-label="Độ dài"], input[type="range"]');
          if (!slider) return 'null';
          const r = slider.getBoundingClientRect();
          const curMatch = (panel.innerText || '').match(/(\\d+)\\s*(?:giây|s)\\b/i);
          return JSON.stringify({
            min: Number(slider.min ?? 0),
            max: Number(slider.max ?? 12),
            left: r.left,
            width: r.width,
            top: r.top,
            height: r.height,
            curDur: curMatch ? Number(curMatch[1]) : 3
          });
        })()`),
			);
			if (sliderRect) {
				const rawTarget = sliderRect.max === 12 && sliderRect.min === 0 ? targetDur - 3 : targetDur;
				const frac = (rawTarget - sliderRect.min) / Math.max(1, sliderRect.max - sliderRect.min);
				const clickX = Math.round(sliderRect.left + 8 + frac * Math.max(1, sliderRect.width - 16));
				const clickY = Math.round(sliderRect.top + sliderRect.height / 2);
				await cdp.clickPoint(clickX, clickY);
				await sleep(250);

				for (let nudge = 0; nudge < 15; nudge++) {
					const curDur = await cdp.evalVal(`(() => {
            const panel = [...document.querySelectorAll('div')].find(d => (d.innerText || '').includes('tín dụng') && d.getBoundingClientRect().width < 480);
            const m = (panel?.innerText || '').match(/(\\d+)\\s*(?:giây|s)\\b/i);
            return m ? Number(m[1]) : null;
          })()`);
					if (curDur === targetDur || curDur === null) break;
					await cdp.evalVal(`document.querySelector('input[aria-label="Độ dài"], input[type="range"]')?.focus()`);
					const key = curDur < targetDur ? 'ArrowRight' : 'ArrowLeft';
					await cdp.send('Input.dispatchKeyEvent', {type: 'keyDown', key, code: key});
					await cdp.send('Input.dispatchKeyEvent', {type: 'keyUp', key, code: key});
					await sleep(120);
				}
			}
		}
	}

	const summary = await cdp.evalVal(`(() => {
    const m = [...document.querySelectorAll('div')].find(d => (d.innerText || '').includes('Quá trình tạo sẽ tốn') && d.getBoundingClientRect().width < 420);
    return m ? m.innerText.replace(/\\n+/g, ' | ') : 'NO_PANEL';
  })()`);

	// Close settings popover reliably and confirm it is dismissed before interacting with composer
	for (let c = 0; c < 4; c++) {
		const isOpen = await cdp.evalVal(`!![...document.querySelectorAll('div')].find(d => (d.innerText || '').includes('Quá trình tạo sẽ tốn') && d.getBoundingClientRect().width < 420)`);
		if (!isOpen) break;
		await cdp.send('Input.dispatchKeyEvent', {type: 'keyDown', key: 'Escape', code: 'Escape'});
		await cdp.send('Input.dispatchKeyEvent', {type: 'keyUp', key: 'Escape', code: 'Escape'});
		await sleep(250);
		const stillOpen = await cdp.evalVal(`!![...document.querySelectorAll('div')].find(d => (d.innerText || '').includes('Quá trình tạo sẽ tốn') && d.getBoundingClientRect().width < 420)`);
		if (stillOpen) {
			await cdp.clickPoint(pillCoord.x, pillCoord.y);
			await sleep(300);
		}
	}

	const pillText = await cdp.evalVal(`document.querySelector('[aria-label="Điều kiện kích hoạt cài đặt"]')?.innerText?.replace(/\\s+/g, ' ') || ''`);
	const costMatch = summary.match(/(\d+)\s+(?:tín dụng|credits)/i);
	const estimatedCost = costMatch ? Number(costMatch[1]) : mode === 'images' ? 0 : 10;

	const hasCountPicker = /\bx[1-4]\b/.test(summary) || /\bx[1-4]\b/.test(pillText);
	const singleOutputLocked = summary.includes('x1') || pillText.includes('x1') || (!hasCountPicker && summary !== 'NO_PANEL' && estimatedCost <= 10);
	if (!singleOutputLocked) {
		throw new Error(`Safety abort: failed to lock x1 count (panel="${summary}", pill="${pillText}")`);
	}
	return {summary, pillText, estimatedCost};
}

async function attachComposerImage(cdp, kind, absImagePath, isReattach = false) {
	const existingChipSelector =
		kind === 'start'
			? `[...document.querySelectorAll('button')].find(x => (x.innerText || '').trim() === 'Bắt đầu' || (x.innerText || '').trim() === 'Start')`
			: `document.querySelector('[aria-label="Thêm thành phần vào ô nhập câu lệnh"]')`;

	// Clear stale start frame if present in video mode
	if (kind === 'start') {
		const hasClearBtn = JSON.parse(
			await cdp.evalVal(`(() => {
        if (${existingChipSelector}) return 'null';
        const rm = document.querySelector('[aria-label="Thành phần tạo hình ảnh"]')
          || [...document.querySelectorAll('button')].find(x => {
            const a = (x.getAttribute('aria-label') || '') + ' ' + (x.innerText || '');
            const r = x.getBoundingClientRect();
            return r.y > 620 && r.y < 760 && r.x < 560 && /close|xoá|xóa|remove|clear|cancel/i.test(a);
          });
        if (!rm) return 'null';
        const r = rm.getBoundingClientRect();
        return JSON.stringify({x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2)});
      })()`),
		);
		if (hasClearBtn) {
			await cdp.clickPoint(hasClearBtn.x, hasClearBtn.y);
			await sleep(400);
		}
	}

	const triggerCoord = JSON.parse(
		await cdp.evalVal(`(() => {
      const b = ${existingChipSelector};
      if (!b) return 'null';
      const r = b.getBoundingClientRect();
      return JSON.stringify({x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2)});
    })()`),
	);
	if (!triggerCoord) {
		throw new Error(`Composer trigger button not found for kind="${kind}"`);
	}
	for (let openTry = 0; openTry < 3; openTry++) {
		await cdp.clickPoint(triggerCoord.x, triggerCoord.y);
		await sleep(900);
		const modalOpened = await cdp.evalVal(`!![...document.querySelectorAll('button, input')].find(x => x.getBoundingClientRect().width > 20 && (/Tải nội dung|Upload media|Tìm kiếm thành phần/i.test((x.innerText || '') + ' ' + (x.placeholder || '') + ' ' + (x.getAttribute('aria-label') || ''))))`);
		if (modalOpened) break;
		await sleep(500);
	}

	// Reuse existing uploaded item by basename if already present in picker modal list (exclude background gallery cards which have aria-label)
	const baseName = path.basename(absImagePath);
	const findItemInPicker = () =>
		cdp.evalVal(`(() => {
      const item = [...document.querySelectorAll('button, [role=option], [role=button]')].find(e => {
        const t = (e.innerText || '').trim();
        const a = (e.getAttribute('aria-label') || '').trim();
        const r = e.getBoundingClientRect();
        return t.startsWith(${JSON.stringify(baseName)}) && !a
          && r.width > 80 && r.height > 18 && r.height < 80;
      });
      if (!item) return 'null';
      item.scrollIntoView({block: 'center'});
      const r = item.getBoundingClientRect();
      return JSON.stringify({x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2)});
    })()`);

	let reusedExisting = JSON.parse(await findItemInPicker());
	if (!reusedExisting) {
		const searchCoord = JSON.parse(
			await cdp.evalVal(`(() => {
        const inp = [...document.querySelectorAll('input')].find(i => /tìm kiếm thành phần|search/i.test(i.placeholder || i.getAttribute('aria-label') || '') && i.getBoundingClientRect().width > 80);
        if (!inp) return 'null';
        inp.focus();
        const r = inp.getBoundingClientRect();
        return JSON.stringify({x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2)});
      })()`),
		);
		if (searchCoord) {
			await cdp.clickPoint(searchCoord.x, searchCoord.y);
			await sleep(150);
			await cdp.evalVal(`(() => {
        const inp = [...document.querySelectorAll('input')].find(i => /tìm kiếm thành phần|search/i.test(i.placeholder || i.getAttribute('aria-label') || '') && i.getBoundingClientRect().width > 80);
        if (inp) { inp.focus(); inp.select(); document.execCommand('delete', false, null); }
      })()`);
			await cdp.send('Input.insertText', {text: baseName});
			await sleep(700);
			reusedExisting = JSON.parse(await findItemInPicker());
		}
	}
	if (!reusedExisting && isReattach) {
		for (let r = 0; r < 6 && !reusedExisting; r++) {
			await sleep(900);
			reusedExisting = JSON.parse(await findItemInPicker());
		}
	}

	if (reusedExisting) {
		await cdp.clickPoint(reusedExisting.x, reusedExisting.y);
		await sleep(500);
	} else {
		await cdp.send('Page.setInterceptFileChooserDialog', {enabled: true});
		let fileChooserResolver = null;
		const chooserPromise = new Promise((res) => {
			fileChooserResolver = res;
		});
		cdp.on('Page.fileChooserOpened', (params) => {
			if (fileChooserResolver) {
				fileChooserResolver(params);
				fileChooserResolver = null;
			}
		});

		let uploadBtn = null;
		for (let u = 0; u < 10; u++) {
			uploadBtn = JSON.parse(
				await cdp.evalVal(`(() => {
          const b = [...document.querySelectorAll('button, [role=button]')].find(x => {
            const r = x.getBoundingClientRect();
            return r.width > 20 && r.height > 14 && r.y > 400
              && /Tải nội dung|Upload media/i.test((x.innerText || '') + ' ' + (x.getAttribute('aria-label') || ''));
          });
          if (!b) return 'null';
          const r = b.getBoundingClientRect();
          return JSON.stringify({x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2)});
        })()`),
			);
			if (uploadBtn) break;
			await sleep(500);
		}
		if (!uploadBtn) {
			const err = new Error('Upload button inside frame/ingredient picker not found');
			err.code = 'RETRY_SUBMIT';
			throw err;
		}
		await cdp.clickPoint(uploadBtn.x, uploadBtn.y);

		const chooserEvent = await Promise.race([
			chooserPromise,
			sleep(8000).then(() => null),
		]);
		if (chooserEvent?.backendNodeId) {
			await cdp.send('DOM.setFileInputFiles', {
				files: [absImagePath],
				backendNodeId: chooserEvent.backendNodeId,
			});
		} else {
			const doc = await cdp.send('DOM.getDocument', {depth: -1});
			const q = await cdp.send('DOM.querySelector', {
				nodeId: doc.root.nodeId,
				selector: 'input[type="file"]',
			});
			if (!q.nodeId) throw new Error('No file chooser event or <input type="file"> found');
			await cdp.send('DOM.setFileInputFiles', {
				files: [absImagePath],
				nodeId: q.nodeId,
			});
		}
		await cdp.send('Page.setInterceptFileChooserDialog', {enabled: false});
	}

	// Complete Crop & Save or Add to prompt modal ONLY after new upload/selection settles
	let confirmedNewUpload = Boolean(reusedExisting);
	for (let step = 0; step < 32; step++) {
		await sleep(900);
		const actionBtn = JSON.parse(
			await cdp.evalVal(`(() => {
        const agreeBtn = [...document.querySelectorAll('button')].find(b => /^(Tôi đồng ý|I agree|Đồng ý|Accept)$/i.test((b.innerText || '').trim()) && b.getBoundingClientRect().width > 0 && !b.disabled);
        if (agreeBtn) {
          const r = agreeBtn.getBoundingClientRect();
          return JSON.stringify({kind: 'agree', x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2)});
        }
        const cropSave = [...document.querySelectorAll('button')].find(b => /Cắt và lưu|Crop and save/i.test((b.innerText || '').trim()) && b.getBoundingClientRect().width > 0 && !b.disabled && b.getAttribute('aria-disabled') !== 'true');
        if (cropSave) {
          const r = cropSave.getBoundingClientRect();
          return JSON.stringify({kind: 'crop', x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2)});
        }
        const matchedRow = [...document.querySelectorAll('button, [role=option], [role=button]')].find(e => {
          const t = (e.innerText || '').trim();
          const a = (e.getAttribute('aria-label') || '').trim();
          const r = e.getBoundingClientRect();
          return t.startsWith(${JSON.stringify(baseName)}) && !a
            && r.width > 80 && r.height > 18 && r.height < 80;
        });
        const addBtn = [...document.querySelectorAll('button')].find(b => /Thêm vào câu lệnh|Add to prompt/i.test((b.innerText || '').trim()) && b.getBoundingClientRect().width > 0);
        const rowRect = matchedRow ? matchedRow.getBoundingClientRect() : null;
        const addRect = addBtn ? addBtn.getBoundingClientRect() : null;
        const pickerOpen = [...document.querySelectorAll('button')].some(b => /Thêm vào câu lệnh|Add to prompt|Tải nội dung/i.test(b.innerText || '') && b.getBoundingClientRect().width > 0);
        return JSON.stringify({
          kind: !pickerOpen ? 'done' : (addRect ? 'add' : 'wait'),
          hasMatchedRow: Boolean(rowRect),
          rowCoord: rowRect ? {x: Math.round(rowRect.left + rowRect.width / 2), y: Math.round(rowRect.top + rowRect.height / 2)} : null,
          addCoord: addRect ? {x: Math.round(addRect.left + addRect.width / 2), y: Math.round(addRect.top + addRect.height / 2)} : null
        });
      })()`),
		);
		if (actionBtn.kind === 'done') {
			if (kind === 'start') {
				const stillMissing = await cdp.evalVal(`[...document.querySelectorAll('button')].some(x => (x.innerText || '').trim() === 'Bắt đầu')`);
				if (stillMissing) throw new Error(`Failed to attach start frame "${baseName}" (placeholder button "Bắt đầu" still present)`);
			}
			return !reusedExisting && kind === 'start' ? 'uploaded' : 'reused';
		}
		if (actionBtn.kind === 'agree') {
			await cdp.clickPoint(actionBtn.x, actionBtn.y);
			await sleep(1100);
			continue;
		}
		if (actionBtn.kind === 'crop') {
			confirmedNewUpload = true;
			await cdp.clickPoint(actionBtn.x, actionBtn.y);
			await sleep(900);
			continue;
		}
		if (!confirmedNewUpload && actionBtn.hasMatchedRow && actionBtn.rowCoord) {
			confirmedNewUpload = true;
			await cdp.clickPoint(actionBtn.rowCoord.x, actionBtn.rowCoord.y);
			await sleep(600);
		}
		if (confirmedNewUpload && actionBtn.kind === 'add' && actionBtn.addCoord) {
			await cdp.clickPoint(actionBtn.addCoord.x, actionBtn.addCoord.y);
			await sleep(900);
			if (kind === 'start') {
				const stillMissing = await cdp.evalVal(`[...document.querySelectorAll('button')].some(x => (x.innerText || '').trim() === 'Bắt đầu')`);
				if (stillMissing) {
					throw new Error(`Start frame "${baseName}" did not attach after clicking "Thêm vào câu lệnh" ("Bắt đầu" still present)`);
				}
			}
			return !reusedExisting && kind === 'start' ? 'uploaded' : 'reused';
		}
	}
	const err = new Error(`Timed out confirming uploaded image "${baseName}" in Flow composer`);
	err.code = 'RETRY_SUBMIT';
	throw err;
}

async function enterPromptAndGenerate(cdp, promptText) {
	await cdp.evalVal(`(() => {
		const clearBtn = document.querySelector('[aria-label="Xoá câu lệnh"], [aria-label="Clear prompt"]');
		if (clearBtn) clearBtn.click();
	})()`);
	await sleep(200);

	const boxCoord = JSON.parse(
		await cdp.evalVal(`(() => {
      const b = document.querySelector('[role="textbox"]');
      if (!b) return 'null';
      b.focus();
      document.execCommand('selectAll', false, null);
      document.execCommand('delete', false, null);
      const r = b.getBoundingClientRect();
      return JSON.stringify({x: Math.round(r.left + 40), y: Math.round(r.top + r.height / 2)});
    })()`),
	);
	if (!boxCoord) throw new Error('Prompt textbox not found');

	for (let t = 0; t < 4; t++) {
		await cdp.clickPoint(boxCoord.x, boxCoord.y);
		await sleep(250);
		await cdp.evalVal(`(() => {
      const b = document.querySelector('[role="textbox"]');
      if (b) {
        b.focus();
        document.execCommand('selectAll', false, null);
        document.execCommand('delete', false, null);
      }
    })()`);
		await cdp.send('Input.insertText', {text: promptText});
		await sleep(450);
		const typedLen = await cdp.evalVal(`(document.querySelector('[role="textbox"]')?.innerText || '').trim().length`);
		if (typedLen >= Math.min(20, promptText.length)) break;
		await sleep(500);
	}
	const finalTypedLen = await cdp.evalVal(`(document.querySelector('[role="textbox"]')?.innerText || '').trim().length`);
	if (finalTypedLen < 10) {
		throw new Error('Failed to type prompt into Flow textbox (textbox remained empty)');
	}

	let submitCoord = null;
	for (let w = 0; w < 10; w++) {
		submitCoord = JSON.parse(
			await cdp.evalVal(`(() => {
        const b = document.querySelector('[aria-label="Bắt đầu tạo"], [aria-label="Generate"]');
        if (!b || b.disabled || b.getAttribute('aria-disabled') === 'true') return 'null';
        const r = b.getBoundingClientRect();
        return JSON.stringify({x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2)});
      })()`),
		);
		if (submitCoord) break;
		await sleep(300);
	}
	if (!submitCoord) throw new Error('Generate button ("Bắt đầu tạo") is disabled or missing');
	await cdp.clickPoint(submitCoord.x, submitCoord.y);

	// Confirm Flow accepted submission (textbox clears or % progress badge appears)
	let accepted = false;
	for (let v = 0; v < 8; v++) {
		await sleep(800);
		const started = await cdp.evalVal(`(() => {
      const boxEmpty = !(document.querySelector('[role="textbox"]')?.innerText || '').trim();
      const hasPct = /\\b\\d{1,3}%/.test(document.body.innerText || '');
      return boxEmpty || hasPct;
    })()`);
		if (started) {
			accepted = true;
			break;
		}
		await cdp.clickPoint(submitCoord.x, submitCoord.y);
	}
	if (!accepted) {
		throw new Error('Flow failed to accept prompt submission (textbox did not clear and no progress badge appeared)');
	}
}

async function waitAndDownloadNewMedia(cdp, mode, beforeUrls, destFilePath, extraCopyPath, clipsDir, maxWaitSec) {
	const tempDir = path.join(FLOW_STORAGE_ROOT, '.temp');
	fs.mkdirSync(tempDir, {recursive: true});
	await cdp.send('Browser.setDownloadBehavior', {
		behavior: 'allow',
		downloadPath: tempDir,
		eventsEnabled: true,
	});

	let newMedia = null;
	let sawProgress = false;
	const startedAt = Date.now();
	const deadline = startedAt + maxWaitSec * 1000;
	while (Date.now() < deadline) {
		await sleep(3000);
		const probe = JSON.parse(
			await cdp.evalVal(`(() => {
        const toasts = [...document.querySelectorAll('[role="alert"], [role="status"], [data-sonner-toast], [data-radix-toast-root]')].map(e => e.innerText || '').join(' ');
        const bodyText = document.body.innerText || '';
        const lowCredits = /Không đủ tín dụng|Out of credits|Insufficient credits|hết tín dụng/i.test(toasts);
        const policyErr = /không thể tạo|could not generate|vi phạm|policy/i.test(toasts);
        const unusualErr = /hoạt động bất thường|unusual activity|Không thành công/i.test(bodyText);
        const hasPct = [...document.querySelectorAll('div, span')].some(e => /^\\d{1,3}%$/.test((e.innerText || '').trim()));
        const allImgs = [...document.querySelectorAll('img[src*="/asb/"]')];
        allImgs.sort((a, b) => {
          const ra = a.getBoundingClientRect();
          const rb = b.getBoundingClientRect();
          return (ra.top - rb.top) || (ra.left - rb.left);
        });
        const items = allImgs.map(el => {
          const r = el.getBoundingClientRect();
          let hasPlayIcon = (el.alt || '') === 'Hình thu nhỏ của video đã tạo' || /video/i.test(el.alt || '');
          let p = el.parentElement;
          for (let d = 0; d < 6 && p && p !== document.body && !hasPlayIcon; d++, p = p.parentElement) {
            const pr = p.getBoundingClientRect();
            if (pr.width > 100 && pr.width < 680 && pr.height > 120 && pr.height < 520) {
              if ((p.innerText || '').includes('play_circle')) hasPlayIcon = true;
            }
          }
          const ready = el.complete && el.naturalWidth >= 180 && r.width > 60 && (${mode === 'video' ? 'hasPlayIcon' : 'true'});
          return {
            src: el.currentSrc || el.src || '',
            ready,
            x: Math.round(r.left + r.width / 2),
            y: Math.round(r.top + r.height / 2),
            w: Math.round(r.width)
          };
        }).filter(v => v.src && v.ready);
        return JSON.stringify({lowCredits, policyErr, unusualErr, hasPct, toasts, items});
      })()`),
		);
		if (probe.lowCredits) {
			const err = new Error(`LOW_CREDITS: ${probe.toasts}`);
			err.code = 'LOW_CREDITS';
			throw err;
		}
		if (probe.policyErr) {
			throw new Error(`Google Flow reported generation error/policy block: ${probe.toasts}`);
		}
		if (probe.unusualErr) {
			const err = new Error('Google Flow blocked generation ("hoạt động bất thường" / unusual activity check triggered). Please verify/run interactively in Chrome or try another account.');
			err.code = 'UNUSUAL_ACTIVITY';
			throw err;
		}
		if (probe.hasPct) sawProgress = true;
		const added = probe.items.find((v) => !beforeUrls.has(v.src)) || (probe.items.length > beforeUrls.size ? probe.items[0] : null);
		if (added) {
			newMedia = added;
			break;
		}
		if (!sawProgress && Date.now() - startedAt > 24_000) {
			const err = new Error('NO_PROGRESS_RETRY');
			err.code = 'RETRY_SUBMIT';
			throw err;
		}
	}
	if (!newMedia) {
		throw new Error(`Timed out after ${maxWaitSec}s waiting for Flow ${mode} card`);
	}

	// Hover the newly generated card (note: completed video thumbnails share the same /asb/ src!) -> Tuỳ chọn khác -> Tải xuống -> 1K/720p
	const beforeFiles = new Set(fs.readdirSync(tempDir));
	await cdp.evalVal(`(() => {
    const el = [...document.querySelectorAll('img[src*="/asb/"]')].find(x => (x.currentSrc || x.src) === ${JSON.stringify(newMedia.src)});
    if (el) el.scrollIntoView({block: 'center'});
  })()`);
	await sleep(400);
	const cardPos = JSON.parse(
		await cdp.evalVal(`(() => {
      const el = [...document.querySelectorAll('img[src*="/asb/"]')].find(x => (x.currentSrc || x.src) === ${JSON.stringify(newMedia.src)});
      if (!el) return 'null';
      const r = el.getBoundingClientRect();
      return JSON.stringify({x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2)});
    })()`),
	);
	if (!cardPos) throw new Error('Generated card thumbnail lost before download hover');
	await cdp.send('Input.dispatchMouseEvent', {type: 'mouseMoved', x: cardPos.x, y: cardPos.y});
	await sleep(600);

	const menuBtn = JSON.parse(
		await cdp.evalVal(`(() => {
      const all = [...document.querySelectorAll('button')].filter(b => ((b.getAttribute('aria-label') || '') === 'Tuỳ chọn khác' || (b.getAttribute('aria-label') || '') === 'More options') && b.getBoundingClientRect().width > 0);
      if (all.length === 0) return 'null';
      all.sort((a, b) => {
        const ra = a.getBoundingClientRect();
        const rb = b.getBoundingClientRect();
        return Math.hypot(ra.left + ra.width/2 - ${cardPos.x}, ra.top - ${cardPos.y}) - Math.hypot(rb.left + rb.width/2 - ${cardPos.x}, rb.top - ${cardPos.y});
      });
      const r = all[0].getBoundingClientRect();
      return JSON.stringify({x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2)});
    })()`),
	);
	if (!menuBtn) throw new Error('Card "Tuỳ chọn khác" menu button not found');
	await cdp.clickPoint(menuBtn.x, menuBtn.y);

	let dlBtn = null;
	for (let m = 0; m < 6; m++) {
		await sleep(400);
		dlBtn = JSON.parse(
			await cdp.evalVal(`(() => {
        const b = [...document.querySelectorAll('[role=menuitem]')].find(x => /Tải xuống|Download/i.test(x.innerText || '') && x.getBoundingClientRect().width > 0);
        if (!b) return 'null';
        const r = b.getBoundingClientRect();
        return JSON.stringify({x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2)});
      })()`),
		);
		if (dlBtn) break;
	}
	if (!dlBtn) throw new Error('Download item in menu not found');
	await cdp.clickPoint(dlBtn.x, dlBtn.y);
	await sleep(700);

	const subRegex = mode === 'images' ? '/(^|\\s)1K(\\s|$)|Original/i' : '/(^|\\s)720p(\\s|$)|Original/i';
	const subDl = JSON.parse(
		await cdp.evalVal(`(() => {
      const b = [...document.querySelectorAll('[role=menuitem]')].find(x => ${subRegex}.test(x.innerText || '') && x.getBoundingClientRect().width > 0);
      if (!b) return 'null';
      const r = b.getBoundingClientRect();
      return JSON.stringify({x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2)});
    })()`),
	);
	if (subDl) await cdp.clickPoint(subDl.x, subDl.y);

	const dlExtRe = mode === 'images' ? /\.(png|jpe?g|webp)$/i : /\.mp4$/i;
	for (let w = 0; w < 60; w++) {
		await sleep(900);
		const now = fs.readdirSync(tempDir).filter((f) => !beforeFiles.has(f) && !f.endsWith('.crdownload') && !f.endsWith('.tmp') && dlExtRe.test(f));
		if (now.length > 0) {
			const dlPath = path.join(tempDir, now[0]);
			fs.mkdirSync(path.dirname(destFilePath), {recursive: true});
			if (mode === 'images') {
				execFileSync('ffmpeg', ['-y', '-i', dlPath, '-q:v', '2', destFilePath], {stdio: 'ignore'});
				try {
					fs.unlinkSync(dlPath);
				} catch {}
				if (isValidImage(destFilePath)) {
					if (extraCopyPath) {
						fs.mkdirSync(path.dirname(extraCopyPath), {recursive: true});
						fs.copyFileSync(destFilePath, extraCopyPath);
					}
					return;
				}
			} else {
				fs.renameSync(dlPath, destFilePath);
				if (isValidVideo(destFilePath)) return;
			}
		}
	}
	throw new Error(`Download timed out without producing valid ${mode} file`);
}

async function run() {
	const opts = parseArgs(process.argv.slice(2));
	const activeRoot = opts.project || projectRoot;
	const activeFlowRoot =
		opts.flowRoot ||
		(activeRoot.toLowerCase().includes('you-just-invented')
			? 'D:\\Làm Youtube\\You Just Invented\\Flow'
			: FLOW_STORAGE_ROOT);
	const epPath = path.join(activeRoot, 'episodes', `${opts.ep}.json`);
	if (!fs.existsSync(epPath)) throw new Error(`Episode JSON not found: ${epPath}`);
	const episode = JSON.parse(fs.readFileSync(epPath, 'utf8'));
	const aspect = opts.aspect || episode.aspectRatio || '9:16';

	const epFlowDir = path.join(activeFlowRoot, opts.ep);
	const clipsDir = path.join(epFlowDir, 'clips');
	const cachePath = path.join(epFlowDir, '.flow-projects.json');
	fs.mkdirSync(clipsDir, {recursive: true});

	const refImage = path.join(activeRoot, 'public', 'shots', 'mascot-ref.jpg');
	const hasRef = fs.existsSync(refImage);
	// Build shot queue (supports both what-happens-if scenes[].shots[] and you-just-invented beats[])
	const refYou = path.join(activeRoot, 'public', 'shots', 'ref-you.jpg');
	const refKyle = path.join(activeRoot, 'public', 'shots', 'ref-kyle.jpg');
	const shots = [];
	let seq = 0;
	if (Array.isArray(episode.beats) && episode.beats.length > 0) {
		for (const beat of episode.beats) {
			seq += 1;
			if (opts.only && !opts.only.has(beat.id)) continue;
			const pad = String(seq).padStart(2, '0');
			const destFileName = `${pad}_${beat.id}.mp4`;
			const destPath = path.join(clipsDir, destFileName);
			const imageFile = beat.shotImage
				? path.join(activeRoot, 'public', beat.shotImage)
				: path.join(activeRoot, 'public', 'shots', opts.ep, `${pad}_${beat.id}.jpg`);
			const flowImageCopy = path.join(epFlowDir, `${pad}_${beat.id}.jpg`);
			const refs = [];
			const txt = `${beat.imagePrompt || ''} ${beat.narration || ''}`;
			if (/\bYOU\b/.test(txt) && fs.existsSync(refYou)) refs.push(refYou);
			if (/\bKYLE\b/i.test(txt) && fs.existsSync(refKyle)) refs.push(refKyle);
			shots.push({
				seq,
				pad,
				shotId: beat.id,
				destFileName,
				destPath,
				imageFile,
				flowImageCopy,
				refImages: refs,
				durationSec: opts.duration ?? (typeof beat.durationSec === 'number' ? Math.min(15, Math.max(3, Math.round(beat.durationSec))) : 8),
				prompt: opts.mode === 'images' ? (beat.imagePrompt || beat.narration) : (beat.flowPrompt || beat.narration),
			});
		}
	}
	for (const scene of episode.scenes || []) {
		for (const shot of scene.shots || []) {
			seq += 1;
			if (opts.only && !opts.only.has(shot.shotId)) continue;
			if (opts.mode === 'video' && shot.flowSkip === true) continue;
			const pad = String(seq).padStart(2, '0');
			const destFileName = `${pad}_${shot.shotId}.mp4`;
			const destPath = path.join(clipsDir, destFileName);
			const imageFile = shot.shotImage
				? path.join(activeRoot, 'public', shot.shotImage)
				: path.join(activeRoot, 'public', 'shots', opts.ep, `${shot.shotId}.jpg`);
			const flowImageCopy = path.join(epFlowDir, `${pad}_${shot.shotId}.jpg`);
			shots.push({
				seq,
				pad,
				shotId: shot.shotId,
				destFileName,
				destPath,
				imageFile,
				flowImageCopy,
				durationSec: opts.duration ?? (typeof shot.durationSec === 'number' ? Math.min(15, Math.max(3, Math.round(shot.durationSec))) : null),
				prompt: opts.mode === 'images' ? buildImagePrompt(shot, hasRef, aspect) : (shot.flowPrompt || shot.visualIdea),
			});
		}
	}

	const pending = shots.filter((s) =>
		opts.mode === 'images' ? !isValidImage(s.imageFile) : !isValidVideo(s.destPath),
	);
	console.log(`[flow-run] Mode=${opts.mode} | Episode=${opts.ep} | aspect=${aspect} | model="${opts.model}" | total=${shots.length} | pending=${pending.length}`);
	if (opts.mode === 'video') {
		for (const s of pending) {
			if (!fs.existsSync(s.imageFile)) {
				throw new Error(`Missing shot start frame image: ${s.imageFile} (run --mode images first!)`);
			}
		}
	}

	const {child, cdp} = await launchIsolatedChrome(`https://flow.google.com/u/${opts.startAccount}/`);
	try {
		const rawAccounts = opts.accounts.includes(opts.startAccount)
			? [opts.startAccount, ...opts.accounts.filter((a) => a !== opts.startAccount)]
			: [opts.startAccount, ...opts.accounts];
		const seenEmails = new Set();
		const balances = [];
		for (const acc of rawAccounts) {
			const status = await readAccountStatus(cdp, acc);
			// Ignore duplicate redirect back to /u/0/ if /u/N/ doesn't exist yet
			if (status.email !== 'UNKNOWN' && !seenEmails.has(status.email)) {
				seenEmails.add(status.email);
				balances.push(status);
				console.log(`[flow-run] Account /u/${acc}/ (${status.email}): ${status.credits} credits (${status.resetText})`);
			} else if (status.email === 'UNKNOWN') {
				console.log(`[flow-run] Account /u/${acc}/: not signed in (skipped)`);
			}
		}

		if (opts.dryRun || pending.length === 0) {
			console.log(`[flow-run] ${opts.dryRun ? 'Dry-run complete (0 credits spent).' : 'All requested items already present & valid.'}`);
			return;
		}

		const minAccCredits = opts.mode === 'images' ? 0 : 10;
		let accCursor = 0;
		const switchAccount = async (durSec = null) => {
			while (accCursor + 1 < balances.length) {
				accCursor += 1;
				if (balances[accCursor].credits >= minAccCredits) {
					const nextAcc = balances[accCursor];
					console.log(`[flow-run] Failover -> /u/${nextAcc.accountIdx}/ (${nextAcc.email}, ${nextAcc.credits} credits)`);
					await ensureEpisodeProject(cdp, nextAcc.accountIdx, opts.ep, cachePath);
					return await configureGenerationSettings(cdp, {mode: opts.mode, model: opts.model, aspect, durationSec: durSec});
				}
			}
			throw new Error('All configured Pro accounts exhausted, out of credits, or flagged by Flow.');
		};

		while (accCursor < balances.length && balances[accCursor].credits < minAccCredits) {
			accCursor += 1;
		}
		if (accCursor >= balances.length) {
			throw new Error(`Configured accounts report < ${minAccCredits} credits available.`);
		}

		let activeAcc = balances[accCursor];
		await ensureEpisodeProject(cdp, activeAcc.accountIdx, opts.ep, cachePath);
		let currentDuration = pending[0]?.durationSec ?? opts.duration ?? null;
		let settings = await configureGenerationSettings(cdp, {mode: opts.mode, model: opts.model, aspect, durationSec: currentDuration});
		console.log(`[flow-run] Active /u/${activeAcc.accountIdx}/ (${activeAcc.email}) | cost/item=${settings.estimatedCost} credits | ${settings.pillText}`);

		for (const item of pending) {
			if (settings.estimatedCost > 0 && activeAcc.credits < settings.estimatedCost) {
				currentDuration = item.durationSec ?? opts.duration ?? null;
				settings = await switchAccount(currentDuration);
				activeAcc = balances[accCursor];
			}
			const wantedDur = item.durationSec ?? opts.duration ?? null;
			if (opts.mode === 'video' && opts.model.includes('Omni') && wantedDur !== null && wantedDur !== currentDuration) {
				currentDuration = wantedDur;
				settings = await configureGenerationSettings(cdp, {mode: opts.mode, model: opts.model, aspect, durationSec: currentDuration});
			}
			let done = false;
			let retries = 0;
			while (!done) {
				try {
					const targetOut = opts.mode === 'images' ? item.imageFile : item.destPath;
					console.log(`[flow-run] Generating (${opts.mode}) ${path.basename(targetOut)} on /u/${activeAcc.accountIdx}/...`);
					if (opts.mode === 'video') {
						const att = await attachComposerImage(cdp, 'start', item.imageFile);
						if (att === 'uploaded') {
							await sleep(1800);
							await ensureEpisodeProject(cdp, activeAcc.accountIdx, opts.ep, cachePath);
							settings = await configureGenerationSettings(cdp, {mode: opts.mode, model: opts.model, aspect, durationSec: currentDuration});
							await attachComposerImage(cdp, 'start', item.imageFile);
						}
					} else if (Array.isArray(item.refImages) && item.refImages.length > 0) {
						for (let rmTry = 0; rmTry < 4; rmTry++) {
							const rmBtn = JSON.parse(await cdp.evalVal(`(() => {
                const b = [...document.querySelectorAll('button')].find(x => {
                  const a = (x.getAttribute('aria-label') || '') + ' ' + (x.innerText || '');
                  const r = x.getBoundingClientRect();
                  return r.y > 620 && r.y < 760 && r.x < 560 && /close|xoá|xóa|remove|clear|cancel/i.test(a);
                });
                if (!b) return 'null';
                const r = b.getBoundingClientRect();
                return JSON.stringify({x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2)});
              })()`));
							if (!rmBtn) break;
							await cdp.clickPoint(rmBtn.x, rmBtn.y);
							await sleep(250);
						}
						for (const rImg of item.refImages) {
							await attachComposerImage(cdp, 'ingredient', rImg);
							await sleep(300);
						}
					} else if (hasRef) {
						await attachComposerImage(cdp, 'ingredient', refImage);
					}
					const beforeUrls = new Set(
						JSON.parse(
							await cdp.evalVal(
								opts.mode === 'video'
									? `JSON.stringify([...document.querySelectorAll('img[src*="/asb/"]')].filter(el => {
                      if ((el.alt || '') === 'Hình thu nhỏ của video đã tạo' || /video/i.test(el.alt || '')) return true;
                      let p = el.parentElement;
                      for (let d = 0; d < 6 && p && p !== document.body; d++, p = p.parentElement) {
                        const pr = p.getBoundingClientRect();
                        if (pr.width > 100 && pr.width < 680 && pr.height > 120 && pr.height < 520 && (p.innerText || '').includes('play_circle')) return true;
                      }
                      return false;
                    }).map(i => i.currentSrc || i.src).filter(Boolean))`
									: `JSON.stringify([...document.querySelectorAll('img[src*="/asb/"]')].map(i => i.currentSrc || i.src).filter(Boolean))`,
							),
						),
					);
					await enterPromptAndGenerate(cdp, item.prompt);
					await waitAndDownloadNewMedia(
						cdp,
						opts.mode,
						beforeUrls,
						targetOut,
						opts.mode === 'images' ? item.flowImageCopy : null,
						clipsDir,
						opts.maxWaitSec,
					);
					activeAcc.credits = Math.max(0, activeAcc.credits - settings.estimatedCost);
					console.log(`[flow-run] Saved -> ${targetOut} (est. remaining on /u/${activeAcc.accountIdx}/: ~${activeAcc.credits})`);
					done = true;
					await sleep(5000);
				} catch (err) {
					if (err?.code === 'LOW_CREDITS' || err?.code === 'UNUSUAL_ACTIVITY') {
						console.log(`[flow-run] Account /u/${activeAcc.accountIdx}/ unavailable (${err.code}) — failing over to next account...`);
						activeAcc.credits = 0;
						settings = await switchAccount(currentDuration);
						activeAcc = balances[accCursor];
					} else if (err?.code === 'RETRY_SUBMIT' && retries < 2) {
						retries += 1;
						console.log(`[flow-run] ${err.message} (${item.shotId}) — reloading & retrying (${retries}/2)...`);
						await ensureEpisodeProject(cdp, activeAcc.accountIdx, opts.ep, cachePath);
						settings = await configureGenerationSettings(cdp, {mode: opts.mode, model: opts.model, aspect, durationSec: currentDuration});
					} else {
						throw err;
					}
				}
			}
		}
	} finally {
		try {
			cdp.close();
		} catch {}
		try {
			child.kill();
		} catch {}
		await sleep(600);
	}
}

run().catch((err) => {
	console.error('[flow-run] ERROR:', err.message);
	process.exit(1);
});
