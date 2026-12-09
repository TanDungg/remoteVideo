import {spawn} from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {resolveChromeExe, resolveChromeProfileDir, resolveStorageRoot} from './lib/paths.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const projectRoot = path.resolve(__dirname, '..');

const CHROME_EXE = resolveChromeExe();
const PROFILE_DIR = resolveChromeProfileDir(projectRoot);
const CDP_PORT = 9235;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const epSlug = (process.argv[2] ?? 'ep01').toLowerCase();
const accountIdx = Number(process.argv[3] ?? '7');
const brand = JSON.parse(fs.readFileSync(path.join(projectRoot, 'brand.config.json'), 'utf8'));
const ep = JSON.parse(fs.readFileSync(path.join(projectRoot, 'episodes', `${epSlug}.json`), 'utf8'));
const epFlowDir = path.join(resolveStorageRoot(projectRoot, brand), ep.seriesId, 'Flow', epSlug);
const cachePath = path.join(epFlowDir, '.flow-projects.json');

if (!fs.existsSync(cachePath)) {
	throw new Error(`Missing Flow project cache: ${cachePath}`);
}
const cache = JSON.parse(fs.readFileSync(cachePath, 'utf8'));
const projectUrl = cache[`u${accountIdx}`];
if (!projectUrl) {
	throw new Error(`No cached project URL for u${accountIdx} in ${cachePath}`);
}

const filesToUpload = [];
for (const beat of ep.beats || []) {
	if (beat.shotImage) {
		const p = path.join(projectRoot, 'public', beat.shotImage);
		if (fs.existsSync(p)) filesToUpload.push(p);
	}
	if (beat.endImage) {
		const p = path.join(projectRoot, 'public', beat.endImage);
		if (fs.existsSync(p)) filesToUpload.push(p);
	}
}
console.log(`[upload-flow] Found ${filesToUpload.length} Start+End frames for ${epSlug} -> ${projectUrl}`);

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
	close() {
		this.ws.close();
	}
}

async function waitForFileInput(cdp) {
	// Ensure picker modal or top Add/Upload button exposes <input type="file">
	const openPicker = async () => {
		const hasUpload = await cdp.evalVal(`!![...document.querySelectorAll('button, [role=button]')].find(x => {
      const r = x.getBoundingClientRect();
      return r.width > 20 && r.height > 14 && /Tải nội dung|Upload media/i.test((x.innerText || '') + ' ' + (x.getAttribute('aria-label') || ''));
    })`);
		if (hasUpload) return true;
		// Click Bắt đầu / Start button in composer to open asset picker modal
		await cdp.evalVal(`(() => {
      const b = [...document.querySelectorAll('button')].find(x => /^(Bắt đầu|Start)$/i.test((x.innerText || '').trim()));
      if (b) b.click();
    })()`);
		await sleep(1200);
		return await cdp.evalVal(`!![...document.querySelectorAll('button, [role=button]')].find(x => {
      const r = x.getBoundingClientRect();
      return r.width > 20 && r.height > 14 && /Tải nội dung|Upload media/i.test((x.innerText || '') + ' ' + (x.getAttribute('aria-label') || ''));
    })`);
	};

	for (let tries = 0; tries < 5; tries++) {
		if (await openPicker()) return true;
		await sleep(800);
	}
	return false;
}

async function getExistingNames(cdp) {
	const raw = await cdp.evalVal(`(() => {
    const names = new Set();
    for (const el of document.querySelectorAll('button, [role=option], [role=button], img, div')) {
      const txt = (el.innerText || '').trim();
      const alt = (el.getAttribute && (el.getAttribute('alt') || el.getAttribute('aria-label'))) || '';
      for (const s of [txt, alt]) {
        const matches = s.match(/\\b\\d{2}_shot-\\d{2}_(?:start|end)\\.jpg\\b/gi);
        if (matches) matches.forEach(m => names.add(m.toLowerCase()));
      }
    }
    return JSON.stringify([...names]);
  })()`);
	return new Set(JSON.parse(raw || '[]'));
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
			projectUrl,
		],
		{stdio: 'ignore'},
	);

	let cdp = null;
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

		// Wait for Flow project UI to render
		for (let i = 0; i < 30; i++) {
			const ready = await cdp.evalVal(`!![...document.querySelectorAll('button')].find(x => /^(Bắt đầu|Start|Tạo|Create)$/i.test((x.innerText || '').trim()))`);
			if (ready) break;
			await sleep(800);
		}
		await sleep(1500);

		// Open asset picker once to see existing uploaded names
		const pickerOk = await waitForFileInput(cdp);
		if (!pickerOk) throw new Error('Could not open Flow asset picker');
		await sleep(1000);

		const existing = await getExistingNames(cdp);
		console.log(`[upload-flow] Already present in project (${existing.size}): ${[...existing].sort().join(', ') || '(none)'}`);

		const missing = filesToUpload.filter((f) => !existing.has(path.basename(f).toLowerCase()));
		if (missing.length === 0) {
			console.log(`[upload-flow] ALL ${filesToUpload.length} Start+End frames are already uploaded!`);
			return;
		}
		console.log(`[upload-flow] Uploading ${missing.length} missing frame(s)...`);

		// Upload missing frames cleanly one-by-one via file chooser (waiting only until the uploaded asset card appears!)
		let chooserResolver = null;
		cdp.on('Page.fileChooserOpened', (params) => {
			if (chooserResolver) {
				chooserResolver(params);
				chooserResolver = null;
			}
		});
		await cdp.send('Page.setInterceptFileChooserDialog', {enabled: true});

		for (let idx = 0; idx < missing.length; idx++) {
			const filePath = missing[idx];
			const baseName = path.basename(filePath);
			const ok = await waitForFileInput(cdp);
			if (!ok) {
				await cdp.send('Page.reload', {ignoreCache: false});
				await sleep(3500);
				await waitForFileInput(cdp);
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
			if (!clicked) throw new Error(`Upload button not found before ${baseName}`);

			const chooserEv = await Promise.race([chooserPromise, sleep(6000).then(() => null)]);
			if (chooserEv?.backendNodeId) {
				await cdp.send('DOM.setFileInputFiles', {files: [filePath], backendNodeId: chooserEv.backendNodeId});
			} else {
				const doc = await cdp.send('DOM.getDocument', {depth: -1});
				const q = await cdp.send('DOM.querySelector', {nodeId: doc.root.nodeId, selector: 'input[type="file"]'});
				if (!q.nodeId) throw new Error(`No file input found for ${baseName}`);
				await cdp.send('DOM.setFileInputFiles', {files: [filePath], nodeId: q.nodeId});
			}

			// Wait briefly for upload network request to register the asset
			let seen = false;
			for (let w = 0; w < 15; w++) {
				await sleep(700);
				// Dismiss Crop/Save modal if it popped up
				await cdp.evalVal(`(() => {
          const b = [...document.querySelectorAll('button')].find(x => {
            const t = (x.innerText || '').trim();
            return /^(Cắt và lưu|Crop and save|Lưu|Save)$/i.test(t) && x.getBoundingClientRect().width > 30;
          });
          if (b) b.click();
        })()`);
				const nowNames = await getExistingNames(cdp);
				if (nowNames.has(baseName.toLowerCase())) {
					seen = true;
					break;
				}
			}
			// Clear composer chip so next upload stays clean
			await cdp.evalVal(`(() => {
        const c = document.querySelector('[aria-label="Xoá câu lệnh"], [aria-label="Clear prompt"]');
        if (c) c.click();
      })()`);
			console.log(`[upload-flow] [${idx + 1}/${missing.length}] ${seen ? '✓' : '~'} ${baseName}`);
			await sleep(600);
		}

		await cdp.send('Page.setInterceptFileChooserDialog', {enabled: false});
		await sleep(1500);
		// Final reload & verify count
		await cdp.send('Page.reload', {ignoreCache: false});
		await sleep(3500);
		await waitForFileInput(cdp);
		await sleep(1200);
		const finalNames = await getExistingNames(cdp);
		const verified = filesToUpload.filter((f) => finalNames.has(path.basename(f).toLowerCase())).length;
		console.log(`[upload-flow] DONE! Verified ${verified}/${filesToUpload.length} Start+End frames in ${projectUrl}`);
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
	console.error('[upload-flow] ERROR:', err.message);
	process.exit(1);
});
