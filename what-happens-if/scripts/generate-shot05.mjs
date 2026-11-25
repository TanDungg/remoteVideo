import { spawn, execFileSync } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const projectRoot = path.resolve(__dirname, '..');

const CHROME_EXE = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const PROFILE_DIR = path.join(projectRoot, '.chrome-agent-profile');
const CDP_PORT = 9233;
const PROJECT_URL = 'https://flow.google.com/u/0/project/61379eaf-445d-478c-83ba-f577d5c04e92';
const FLOW_STORAGE_ROOT = 'D:\\Làm Youtube\\What Happens If\\Flow';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function isValidVideo(filePath) {
  if (!fs.existsSync(filePath)) return false;
  try {
    const stat = fs.statSync(filePath);
    if (stat.size < 40_000) return false;
    const out = execFileSync('ffprobe', [
      '-v', 'error', '-show_entries', 'format=duration', '-of', 'default=nw=1:nk=1', filePath
    ], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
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
        const { res, rej } = this.pending.get(msg.id);
        this.pending.delete(msg.id);
        if (msg.error) rej(new Error(JSON.stringify(msg.error)));
        else res(msg.result);
      } else if (msg.method && this.listeners.has(msg.method)) {
        for (const cb of this.listeners.get(msg.method)) {
          try { cb(msg.params); } catch {}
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
      this.pending.set(id, { res, rej });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }
  async evalVal(expression) {
    const r = await this.send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
    return r.result?.value;
  }
  async clickPoint(x, y) {
    await this.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y });
    await this.send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', clickCount: 1 });
    await this.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', clickCount: 1 });
  }
  close() { this.ws.close(); }
}

async function run() {
  const child = spawn(
    CHROME_EXE,
    [
      `--remote-debugging-port=${CDP_PORT}`,
      `--user-data-dir=${PROFILE_DIR}`,
      '--no-first-run',
      '--no-default-browser-check',
      '--disable-blink-features=AutomationControlled',
      '--window-size=1440,900',
      PROJECT_URL,
    ],
    { stdio: 'ignore', detached: false }
  );

  let cdp = null;
  try {
    for (let i = 0; i < 30; i++) {
      await sleep(400);
      try {
        const json = await new Promise((res, rej) => {
          http.get(`http://127.0.0.1:${CDP_PORT}/json`, (r) => {
            let data = '';
            r.on('data', (c) => (data += c));
            r.on('end', () => res(JSON.parse(data)));
          }).on('error', rej);
        });
        const target = json.find((t) => t.type === 'page' && t.url.includes('flow.google.com'));
        if (target && target.webSocketDebuggerUrl) {
          cdp = new CDP(target.webSocketDebuggerUrl);
          await cdp.ready;
          break;
        }
      } catch {}
    }
    if (!cdp) throw new Error('CDP connection failed');

    await cdp.send('Page.enable');
    await cdp.send('DOM.enable');

    const tempDir = path.join(FLOW_STORAGE_ROOT, '.temp');
    fs.mkdirSync(tempDir, { recursive: true });
    await cdp.send('Browser.setDownloadBehavior', {
      behavior: 'allow',
      downloadPath: tempDir,
      eventsEnabled: true,
    });

    await sleep(2500);

    // 1. Clear any old start frame if present
    const hasCancelChip = JSON.parse(await cdp.evalVal(`(() => {
      const b = [...document.querySelectorAll('button')].find(x => (x.innerText || '').trim() === 'cancel' && x.getBoundingClientRect().y > 500);
      return Boolean(b);
    })()`));
    console.log('[shot05] hasCancelChip:', hasCancelChip);
    if (hasCancelChip) {
      await cdp.evalVal(`(() => {
        const b = [...document.querySelectorAll('button')].find(x => (x.innerText || '').trim() === 'cancel' && x.getBoundingClientRect().y > 500);
        if (b) b.click();
      })()`);
      await sleep(500);
    }

    // 2. Open frame picker modal by clicking "Bắt đầu"
    console.log('[shot05] Opening frame picker...');
    await cdp.evalVal(`(() => {
      const b = [...document.querySelectorAll('button')].find(x => (x.innerText || '').trim() === 'Bắt đầu');
      if (b) b.click();
    })()`);
    await sleep(1500);

    // 3. Check if scene-05-shot-01.jpg is in the list
    let rowCoord = JSON.parse(await cdp.evalVal(`(() => {
      const item = [...document.querySelectorAll('button, [role=option], [role=button]')].find(e => {
        const t = (e.innerText || '').trim();
        const a = (e.getAttribute('aria-label') || '').trim();
        const r = e.getBoundingClientRect();
        return (t.startsWith('scene-05-shot-01.jpg') || a === 'scene-05-shot-01.jpg') && r.width > 30 && r.y > 60 && r.y < 700;
      });
      if (!item) return 'null';
      const r = item.getBoundingClientRect();
      return JSON.stringify({x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2)});
    })()`));

    if (!rowCoord) {
      console.log('[shot05] scene-05-shot-01.jpg not found in picker, uploading...');
      const absPath = path.join(projectRoot, 'public', 'shots', 'ep003', 'scene-05-shot-01.jpg');
      if (!fs.existsSync(absPath)) throw new Error(`Missing source image: ${absPath}`);

      await cdp.send('Page.setInterceptFileChooserDialog', { enabled: true });
      let fileChooserResolver = null;
      const chooserPromise = new Promise((res) => { fileChooserResolver = res; });
      cdp.on('Page.fileChooserOpened', (params) => {
        console.log('[shot05] File chooser dialog opened:', params);
        if (fileChooserResolver) { fileChooserResolver(params); fileChooserResolver = null; }
      });

      // Find and click upload button
      const uploadBtn = JSON.parse(await cdp.evalVal(`(() => {
        const b = [...document.querySelectorAll('button, [role=button]')].find(x => {
          const t = (x.innerText || '') + ' ' + (x.getAttribute('aria-label') || '');
          const r = x.getBoundingClientRect();
          return /Tải nội dung|Upload media|Upload/i.test(t) && r.width > 20 && r.height > 15;
        });
        if (!b) return 'null';
        const r = b.getBoundingClientRect();
        return JSON.stringify({x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2)});
      })()`));
      if (!uploadBtn) throw new Error('Upload button inside picker not found');
      console.log('[shot05] Clicking upload button at', uploadBtn);
      await cdp.clickPoint(uploadBtn.x, uploadBtn.y);

      const chooserEvent = await Promise.race([chooserPromise, sleep(6000).then(() => null)]);
      if (chooserEvent?.backendNodeId) {
        console.log('[shot05] Delivering file via backendNodeId:', chooserEvent.backendNodeId);
        await cdp.send('DOM.setFileInputFiles', { files: [absPath], backendNodeId: chooserEvent.backendNodeId });
      } else {
        console.log('[shot05] Fallback: querying input[type="file"]');
        const doc = await cdp.send('DOM.getDocument', { depth: -1 });
        const q = await cdp.send('DOM.querySelector', { nodeId: doc.root.nodeId, selector: 'input[type="file"]' });
        if (!q.nodeId) throw new Error('No file chooser event or input[type=file] found');
        await cdp.send('DOM.setFileInputFiles', { files: [absPath], nodeId: q.nodeId });
      }
      await cdp.send('Page.setInterceptFileChooserDialog', { enabled: false });
      await sleep(2000);

      // Handle "Cắt và lưu" (Crop and save) if present
      for (let s = 0; s < 5; s++) {
        const cropBtn = JSON.parse(await cdp.evalVal(`(() => {
          const b = [...document.querySelectorAll('button')].find(x => /Cắt và lưu|Crop and save/i.test(x.innerText || '') && x.getBoundingClientRect().width > 0);
          if (!b) return 'null';
          const r = b.getBoundingClientRect();
          return JSON.stringify({x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2)});
        })()`));
        if (cropBtn) {
          console.log('[shot05] Clicking "Cắt và lưu" at', cropBtn);
          await cdp.clickPoint(cropBtn.x, cropBtn.y);
          await sleep(1500);
          break;
        }
        await sleep(600);
      }

      // Wait for uploaded item row to appear
      for (let s = 0; s < 15; s++) {
        rowCoord = JSON.parse(await cdp.evalVal(`(() => {
          const item = [...document.querySelectorAll('button, [role=option], [role=button]')].find(e => {
            const t = (e.innerText || '').trim();
            const a = (e.getAttribute('aria-label') || '').trim();
            const r = e.getBoundingClientRect();
            return (t.startsWith('scene-05-shot-01.jpg') || a === 'scene-05-shot-01.jpg') && r.width > 30 && r.y > 60 && r.y < 700;
          });
          if (!item) return 'null';
          const r = item.getBoundingClientRect();
          return JSON.stringify({x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2)});
        })()`));
        if (rowCoord) break;
        await sleep(800);
      }
    }

    if (!rowCoord) throw new Error('Uploaded item scene-05-shot-01.jpg not found in picker');
    console.log('[shot05] Clicking scene-05-shot-01.jpg at', rowCoord);
    await cdp.clickPoint(rowCoord.x, rowCoord.y);
    await sleep(600);

    // Click "Thêm vào câu lệnh" (Add to prompt)
    const addBtn = JSON.parse(await cdp.evalVal(`(() => {
      const b = [...document.querySelectorAll('button')].find(x => /Thêm vào câu lệnh|Add to prompt/i.test(x.innerText || '') && x.getBoundingClientRect().width > 0);
      if (!b) return 'null';
      const r = b.getBoundingClientRect();
      return JSON.stringify({x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2)});
    })()`));
    if (addBtn) {
      console.log('[shot05] Clicking "Thêm vào câu lệnh" at', addBtn);
      await cdp.clickPoint(addBtn.x, addBtn.y);
      await sleep(1000);
    }

    // Verify modal closed / start frame attached
    const stillHasStartBtn = await cdp.evalVal(`[...document.querySelectorAll('button')].some(x => (x.innerText || '').trim() === 'Bắt đầu')`);
    console.log('[shot05] stillHasStartBtn (should be false):', stillHasStartBtn);

    // 4. Clear old prompt
    await cdp.evalVal(`(() => {
      const b = document.querySelector('[aria-label="Xoá câu lệnh"], [aria-label="Clear prompt"]');
      if (b) b.click();
      const tb = document.querySelector('[role="textbox"]');
      if (tb) {
        tb.focus();
        document.execCommand('selectAll', false, null);
        document.execCommand('delete', false, null);
      }
    })()`);
    await sleep(300);

    // 5. Insert shot 05 prompt
    const shot05Prompt = '2D stylized vector cartoon animation continuing directly from the exact start frame, keeping the mascot front three-quarter expressive face and eyes clearly visible toward camera (never turning back of head away): Cheerful white cartoon mascot stands on the twilight canyon cliff balancing a glowing golden sun sphere on the left and a radiant cyan bio-crystal orb on the right, weighing both hands playfully before smiling warmly and waving toward the viewer as stars twinkle overhead. Smooth slow pull-back, zero jump cuts, no text, no numbers.';
    
    await cdp.evalVal(`document.querySelector('[role="textbox"]')?.focus()`);
    await sleep(200);
    await cdp.send('Input.insertText', { text: shot05Prompt });
    await sleep(600);

    // 6. Record existing video URLs before generating
    const beforeUrls = new Set(
      JSON.parse(
        await cdp.evalVal(`JSON.stringify([...document.querySelectorAll('img[src*="/asb/"]')].filter(el => {
          let p = el.parentElement;
          for (let d = 0; d < 6 && p && p !== document.body; d++, p = p.parentElement) {
            const pr = p.getBoundingClientRect();
            if (pr.width > 100 && pr.width < 360 && pr.height > 150 && pr.height < 460 && (p.innerText || '').includes('play_circle')) return true;
          }
          return false;
        }).map(i => i.currentSrc || i.src).filter(Boolean))`)
      )
    );
    console.log('[shot05] Existing video URLs count:', beforeUrls.size);

    // 7. Click Generate ("Bắt đầu tạo")
    let submitCoord = null;
    for (let w = 0; w < 10; w++) {
      submitCoord = JSON.parse(await cdp.evalVal(`(() => {
        const b = document.querySelector('[aria-label="Bắt đầu tạo"], [aria-label="Generate"]');
        if (!b || b.disabled || b.getAttribute('aria-disabled') === 'true') return 'null';
        const r = b.getBoundingClientRect();
        return JSON.stringify({x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2)});
      })()`));
      if (submitCoord) break;
      await sleep(300);
    }
    if (!submitCoord) throw new Error('Generate button not ready or disabled');

    console.log('[shot05] Clicking "Bắt đầu tạo" at', submitCoord);
    await cdp.evalVal(`document.querySelector('[aria-label="Bắt đầu tạo"], [aria-label="Generate"]')?.click()`);
    await cdp.clickPoint(submitCoord.x, submitCoord.y);

    // Confirm submission accepted
    let accepted = false;
    for (let v = 0; v < 8; v++) {
      await sleep(800);
      const started = await cdp.evalVal(`(() => {
        const boxEmpty = !(document.querySelector('[role="textbox"]')?.innerText || '').trim();
        const hasPct = /\\b\\d{1,3}%/.test(document.body.innerText || '');
        return boxEmpty || hasPct;
      })()`);
      if (started) { accepted = true; break; }
      await cdp.evalVal(`document.querySelector('[aria-label="Bắt đầu tạo"], [aria-label="Generate"]')?.click()`);
      await cdp.clickPoint(submitCoord.x, submitCoord.y);
    }
    if (!accepted) throw new Error('Submission not accepted by Flow');
    console.log('[shot05] Submission accepted! Waiting for video generation...');

    // 8. Wait for video generation to complete
    let newVideo = null;
    const deadline = Date.now() + 210_000;
    while (Date.now() < deadline) {
      await sleep(3000);
      const probe = JSON.parse(await cdp.evalVal(`(() => {
        const toasts = [...document.querySelectorAll('[role="alert"], [role="status"]')].map(e => e.innerText || '').join(' ');
        const pct = (document.body.innerText || '').match(/\\b\\d{1,3}%/)?.[0] || null;
        const allVideos = [...document.querySelectorAll('img[src*="/asb/"]')].filter(el => {
          let p = el.parentElement;
          for (let d = 0; d < 6 && p && p !== document.body; d++, p = p.parentElement) {
            const pr = p.getBoundingClientRect();
            if (pr.width > 100 && pr.width < 360 && pr.height > 150 && pr.height < 460 && (p.innerText || '').includes('play_circle')) return true;
          }
          return false;
        });
        allVideos.sort((a, b) => {
          const ra = a.getBoundingClientRect();
          const rb = b.getBoundingClientRect();
          return (ra.top - rb.top) || (ra.left - rb.left);
        });
        const items = allVideos.map(el => {
          const r = el.getBoundingClientRect();
          return {
            src: el.currentSrc || el.src,
            x: Math.round(r.left + r.width / 2),
            y: Math.round(r.top + r.height / 2),
            ready: el.complete && el.naturalWidth >= 180
          };
        }).filter(x => x.ready);
        return JSON.stringify({pct, toasts, items});
      })()`));

      if (probe.pct) {
        process.stdout.write(`\r[shot05] Progress: ${probe.pct}... `);
      }

      const added = probe.items.find(v => !beforeUrls.has(v.src)) || (probe.items.length > beforeUrls.size ? probe.items[0] : null);
      if (added) {
        console.log('\n[shot05] Video ready!', added);
        newVideo = added;
        break;
      }
    }

    if (!newVideo) throw new Error('Timed out waiting for video completion');

    // 9. Download video
    const beforeFiles = new Set(fs.readdirSync(tempDir));
    await cdp.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: newVideo.x, y: newVideo.y });
    await sleep(600);

    const menuBtn = JSON.parse(await cdp.evalVal(`(() => {
      const all = [...document.querySelectorAll('button')].filter(b => ((b.getAttribute('aria-label') || '') === 'Tuỳ chọn khác' || (b.getAttribute('aria-label') || '') === 'More options') && b.getBoundingClientRect().width > 0);
      if (all.length === 0) return 'null';
      all.sort((a, b) => {
        const ra = a.getBoundingClientRect();
        const rb = b.getBoundingClientRect();
        return Math.hypot(ra.left + ra.width/2 - ${newVideo.x}, ra.top - ${newVideo.y}) - Math.hypot(rb.left + rb.width/2 - ${newVideo.y}, rb.top - ${newVideo.y});
      });
      const r = all[0].getBoundingClientRect();
      return JSON.stringify({x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2)});
    })()`));
    if (!menuBtn) throw new Error('Menu button not found');
    await cdp.clickPoint(menuBtn.x, menuBtn.y);
    await sleep(600);

    const dlBtn = JSON.parse(await cdp.evalVal(`(() => {
      const b = [...document.querySelectorAll('[role=menuitem]')].find(x => /Tải xuống|Download/i.test(x.innerText || '') && x.getBoundingClientRect().width > 0);
      if (!b) return 'null';
      const r = b.getBoundingClientRect();
      return JSON.stringify({x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2)});
    })()`));
    if (!dlBtn) throw new Error('Download button not found');
    await cdp.clickPoint(dlBtn.x, dlBtn.y);
    await sleep(700);

    const subDl = JSON.parse(await cdp.evalVal(`(() => {
      const b = [...document.querySelectorAll('[role=menuitem]')].find(x => /(^|\\s)720p(\\s|$)|Original/i.test(x.innerText || '') && x.getBoundingClientRect().width > 0);
      if (!b) return 'null';
      const r = b.getBoundingClientRect();
      return JSON.stringify({x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2)});
    })()`));
    if (subDl) await cdp.clickPoint(subDl.x, subDl.y);

    const targetOut = path.join(FLOW_STORAGE_ROOT, 'ep003', 'clips', '05_scene-05-shot-01.mp4');
    fs.mkdirSync(path.dirname(targetOut), { recursive: true });

    console.log('[shot05] Waiting for file download...');
    for (let w = 0; w < 60; w++) {
      await sleep(1000);
      const now = fs.readdirSync(tempDir).filter(f => !beforeFiles.has(f) && !f.endsWith('.crdownload') && !f.endsWith('.tmp') && f.endsWith('.mp4'));
      if (now.length > 0) {
        const dlPath = path.join(tempDir, now[0]);
        console.log('[shot05] Downloaded:', dlPath);
        fs.renameSync(dlPath, targetOut);
        if (isValidVideo(targetOut)) {
          console.log('[shot05] SUCCESS! Saved valid video ->', targetOut);
          return;
        }
      }
    }
    throw new Error('Download timed out');

  } finally {
    if (cdp) cdp.close();
    child.kill();
  }
}

run().catch(e => {
  console.error('\n[shot05] ERROR:', e.message);
  process.exit(1);
});
