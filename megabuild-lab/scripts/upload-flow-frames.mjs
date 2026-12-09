import {spawn} from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {resolveChromeExe, resolveChromeProfileDir, resolveStorageRoot} from './lib/paths.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const projectRoot = path.resolve(__dirname, '..');
const brand = JSON.parse(fs.readFileSync(path.join(projectRoot, 'brand.config.json'), 'utf8'));

const CHROME_EXE = resolveChromeExe();
const PROFILE_DIR = resolveChromeProfileDir(projectRoot);
const FLOW_BASE = path.join(resolveStorageRoot(projectRoot, brand), 'Flow');
const CDP_PORT = 9236;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const epArgs = process.argv.slice(2).filter((a) => !a.startsWith('--')).map((a) => a.toLowerCase());
const episodes = epArgs.length > 0 ? epArgs : ['ep004', 'ep005'];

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
				const entry = this.pending.get(msg.id);
				this.pending.delete(msg.id);
				clearTimeout(entry.timer);
				if (msg.error) entry.rej(new Error(JSON.stringify(msg.error)));
				else entry.res(msg.result);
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

async function waitForCond(cdp, expr, timeoutMs = 30000) {
	const t0 = Date.now();
	while (Date.now() - t0 < timeoutMs) {
		try {
			const ok = await cdp.evalVal(expr);
			if (ok) return true;
		} catch {}
		await sleep(600);
	}
	return false;
}

async function dismissOverlays(cdp) {
	await cdp.evalVal(`(() => {
    for (const b of document.querySelectorAll('button')) {
      const t = (b.innerText || '').trim();
      const r = b.getBoundingClientRect();
      if (r.width > 10 && r.height > 10 && (/^(Đóng|Bỏ qua|Dismiss|Got it|Đã hiểu|OK|right_panel_close)$/i.test(t))) {
        b.click();
      }
    }
  })()`);
	await sleep(400);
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
		await sleep(600);
	}
}

async function ensureProject(cdp, accountIdx, epSlug, cachePath) {
	let cache = {};
	if (fs.existsSync(cachePath)) {
		try {
			cache = JSON.parse(fs.readFileSync(cachePath, 'utf8'));
		} catch {}
	}
	const key = `u${accountIdx}`;
	if (cache[key]) {
		await cdp.send('Page.navigate', {url: cache[key]});
		await sleep(2500);
		await waitForCond(cdp, `!!document.querySelector('[aria-label="Điều kiện kích hoạt cài đặt"]') || !![...document.querySelectorAll('button')].find(x => /^(Bắt đầu|Start)$/i.test((x.innerText || '').trim()))`, 25000);
		await dismissOverlays(cdp);
		return cache[key];
	}

	await cdp.send('Page.navigate', {url: `https://flow.google.com/u/${accountIdx}/`});
	await sleep(2500);
	await waitForCond(cdp, `!![...document.querySelectorAll('button, a, [role=button]')].find(x => /Dự án mới|New project/i.test((x.innerText || '') + ' ' + (x.getAttribute('aria-label') || '')))`, 25000);
	await dismissOverlays(cdp);

	const newBtn = JSON.parse(
		await cdp.evalVal(`(() => {
      const el = [...document.querySelectorAll('button, a, [role=button]')].find(x =>
        /Dự án mới|New project/i.test((x.innerText || '') + ' ' + (x.getAttribute('aria-label') || ''))
      );
      if (!el) return 'null';
      const r = el.getBoundingClientRect();
      el.click();
      return JSON.stringify({x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2)});
    })()`),
	);
	if (!newBtn) throw new Error(`"+ Dự án mới" not found on /u/${accountIdx}/`);
	await sleep(1800);
	const onProj = await cdp.evalVal(`location.href.includes('/project/')`);
	if (!onProj) await cdp.clickPoint(newBtn.x, newBtn.y);

	const ok = await waitForCond(cdp, `location.href.includes('/project/') && (!!document.querySelector('[aria-label="Điều kiện kích hoạt cài đặt"]') || !!document.querySelector('[aria-label="Tác nhân Flow"]'))`, 30000);
	if (!ok) throw new Error(`New project did not load on /u/${accountIdx}/`);
	await sleep(1200);
	await dismissOverlays(cdp);
	await sleep(800);

	const projUrl = await cdp.evalVal('location.href');
	cache[key] = projUrl;
	fs.mkdirSync(path.dirname(cachePath), {recursive: true});
	fs.writeFileSync(cachePath, `${JSON.stringify(cache, null, 2)}\n`, 'utf8');
	console.log(`[upload-mb] Cached ${epSlug} /u/${accountIdx}/ -> ${projUrl}`);
	return projUrl;
}

async function ensurePickerOpen(cdp) {
	const hasUpload = () =>
		cdp.evalVal(`!![...document.querySelectorAll('button, [role=button]')].find(x => {
      const r = x.getBoundingClientRect();
      return r.width > 20 && r.height > 14 && /Tải nội dung|Upload media/i.test((x.innerText || '') + ' ' + (x.getAttribute('aria-label') || ''));
    })`);

	for (let tries = 0; tries < 5; tries++) {
		if (await hasUpload()) return true;
		await dismissOverlays(cdp);
		// Ensure Video -> Khung hình mode if Bắt đầu button isn't visible yet
		const clickedStart = await cdp.evalVal(`(() => {
      const b = [...document.querySelectorAll('button')].find(x => /^(Bắt đầu|Start)$/i.test((x.innerText || '').trim()));
      if (b) { b.click(); return true; }
      const addBtn = document.querySelector('[aria-label="Thêm thành phần vào ô nhập câu lệnh"]');
      if (addBtn) { addBtn.click(); return true; }
      return false;
    })()`);
		if (!clickedStart) {
			await cdp.evalVal(`document.querySelector('[aria-label="Điều kiện kích hoạt cài đặt"]')?.click()`);
			await sleep(600);
			await cdp.evalVal(`(() => {
        const b = [...document.querySelectorAll('button, [role=tab], [role=radio]')].find(e => /^(Video|Khung hình|Frames)$/i.test((e.innerText || '').trim()));
        if (b) b.click();
      })()`);
			await sleep(500);
			await cdp.evalVal(`document.querySelector('[aria-label="Điều kiện kích hoạt cài đặt"]')?.click()`);
		}
		await sleep(1100);
		if (await hasUpload()) return true;
	}
	return false;
}

async function getPresentNames(cdp, targetBasenames) {
	const raw = await cdp.evalVal(`(() => {
    const targets = ${JSON.stringify(targetBasenames.map((n) => n.toLowerCase()))};
    const found = new Set();
    const bodyText = (document.body.innerText || '').toLowerCase();
    for (const t of targets) {
      if (bodyText.includes(t)) found.add(t);
    }
    for (const el of document.querySelectorAll('img, button, [role=option], [role=button]')) {
      const a = ((el.getAttribute('alt') || '') + ' ' + (el.getAttribute('aria-label') || '')).toLowerCase();
      for (const t of targets) {
        if (a.includes(t)) found.add(t);
      }
    }
    return JSON.stringify([...found]);
  })()`);
	return new Set(JSON.parse(raw || '[]'));
}

async function uploadBatchToProject(cdp, epSlug, accountIdx, files, cachePath) {
	const projUrl = await ensureProject(cdp, accountIdx, epSlug, cachePath);
	const basenames = files.map((f) => path.basename(f));

	const pickerOk = await ensurePickerOpen(cdp);
	if (!pickerOk) throw new Error(`Could not open asset picker for ${epSlug} /u/${accountIdx}/`);
	await sleep(900);

	const already = await getPresentNames(cdp, basenames);
	const missing = files.filter((f) => !already.has(path.basename(f).toLowerCase()));
	console.log(`[upload-mb] ${epSlug} /u/${accountIdx}/: ${already.size}/${files.length} already present, uploading ${missing.length}...`);

	if (missing.length > 0) {
		let chooserResolver = null;
		cdp.on('Page.fileChooserOpened', (params) => {
			if (chooserResolver) {
				chooserResolver(params);
				chooserResolver = null;
			}
		});
		await cdp.send('Page.setInterceptFileChooserDialog', {enabled: true});

		for (let i = 0; i < missing.length; i++) {
			const filePath = missing[i];
			const baseName = path.basename(filePath);
			if (!(await ensurePickerOpen(cdp))) {
				await cdp.send('Page.reload', {ignoreCache: false});
				await sleep(3200);
				await ensurePickerOpen(cdp);
			}
			const chooserPromise = new Promise((res) => {
				chooserResolver = res;
			});
			const clicked = await cdp.evalVal(`(() => {
        const b = [...document.querySelectorAll('button, [role=button]')].find(x => {
          const r = x.getBoundingClientRect();
          return r.width > 20 && r.height > 14 && /Tải nội dung|Upload media/i.test((x.innerText || '') + ' ' + (x.getAttribute('aria-label') || ''));
        });
        if (!b) return false;
        b.click();
        return true;
      })()`);
			if (!clicked) throw new Error(`Upload button missing before ${baseName}`);

			const ev = await Promise.race([chooserPromise, sleep(6000).then(() => null)]);
			if (ev?.backendNodeId) {
				await cdp.send('DOM.setFileInputFiles', {files: [filePath], backendNodeId: ev.backendNodeId});
			} else {
				const doc = await cdp.send('DOM.getDocument', {depth: -1});
				const q = await cdp.send('DOM.querySelector', {nodeId: doc.root.nodeId, selector: 'input[type="file"]'});
				if (!q.nodeId) throw new Error(`No file input for ${baseName}`);
				await cdp.send('DOM.setFileInputFiles', {files: [filePath], nodeId: q.nodeId});
			}

			let seen = false;
			for (let w = 0; w < 14; w++) {
				await sleep(650);
				await cdp.evalVal(`(() => {
          const b = [...document.querySelectorAll('button')].find(x => /^(Cắt và lưu|Crop and save|Lưu|Save)$/i.test((x.innerText || '').trim()) && x.getBoundingClientRect().width > 30);
          if (b) b.click();
        })()`);
				const now = await getPresentNames(cdp, [baseName]);
				if (now.has(baseName.toLowerCase())) {
					seen = true;
					break;
				}
			}
			await cdp.evalVal(`(() => {
        const c = document.querySelector('[aria-label="Xoá câu lệnh"], [aria-label="Clear prompt"]');
        if (c) c.click();
      })()`);
			console.log(`[upload-mb]   [${i + 1}/${missing.length}] ${seen ? '✓' : '~'} ${baseName} (/u/${accountIdx}/)`);
			await sleep(500);
		}
		await cdp.send('Page.setInterceptFileChooserDialog', {enabled: false});
	}

	await sleep(1200);
	await cdp.send('Page.reload', {ignoreCache: false});
	await sleep(3000);
	await ensurePickerOpen(cdp);
	await sleep(1000);
	const verified = (await getPresentNames(cdp, basenames)).size;
	console.log(`[upload-mb] VERIFIED ${epSlug} /u/${accountIdx}/: ${verified}/${files.length} images in ${projUrl}`);
	return {projUrl, verified, total: files.length};
}

async function run() {
	const child = spawn(
		CHROME_EXE,
		[
			`--remote-debugging-port=${CDP_PORT}`,
			`--user-data-dir=${PROFILE_DIR}`,
			'--no-first-run',
			'--no-default-browser-check',
			'--window-size=1440,960',
			'https://flow.google.com/u/7/',
		],
		{stdio: 'ignore'},
	);

	let cdp = null;
	const summary = [];
	try {
		let target = null;
		for (let i = 0; i < 40; i++) {
			try {
				const res = await fetch(`http://127.0.0.1:${CDP_PORT}/json/list`);
				const list = await res.json();
				target = list.find((t) => t.type === 'page' && t.url.includes('flow.google.com')) || list.find((t) => t.type === 'page');
				if (target?.webSocketDebuggerUrl) break;
			} catch {}
			await sleep(500);
		}
		if (!target) throw new Error('Chrome CDP target not found');

		cdp = new CDP(target.webSocketDebuggerUrl);
		await cdp.ready;
		await cdp.send('Page.enable');
		await cdp.send('DOM.enable');
		await cdp.send('Runtime.enable');

		for (const epSlug of episodes) {
			const epPath = path.join(projectRoot, 'episodes', `${epSlug}.json`);
			const ep = JSON.parse(fs.readFileSync(epPath, 'utf8'));
			const epFlowDir = path.join(FLOW_BASE, epSlug);
			const cachePath = path.join(epFlowDir, '.flow-projects.json');
			const allImgs = ep.beats
				.map((b) => path.join(projectRoot, 'public', b.shotImage))
				.filter((p) => fs.existsSync(p));
			const splitAt = Math.ceil(allImgs.length / 2);
			const u7Files = allImgs.slice(0, splitAt);
			const u6Files = allImgs.slice(splitAt);

			const r7 = await uploadBatchToProject(cdp, epSlug, 7, u7Files, cachePath);
			const r6 = await uploadBatchToProject(cdp, epSlug, 6, u6Files, cachePath);
			summary.push({epSlug, u7: r7, u6: r6});
		}

		console.log('\n=== SUMMARY ===');
		for (const s of summary) {
			console.log(`${s.epSlug.toUpperCase()} /u/7/ (01-06): ${s.u7.verified}/${s.u7.total} -> ${s.u7.projUrl}`);
			console.log(`${s.epSlug.toUpperCase()} /u/6/ (07-12): ${s.u6.verified}/${s.u6.total} -> ${s.u6.projUrl}`);
		}
	} finally {
		try {
			cdp?.close();
		} catch {}
		try {
			child.kill();
		} catch {}
		await sleep(600);
	}
}

run().catch((err) => {
	console.error('[upload-mb] ERROR:', err.message);
	process.exit(1);
});
