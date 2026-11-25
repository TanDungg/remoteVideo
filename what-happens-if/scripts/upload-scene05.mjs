import { spawn } from 'node:child_process';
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
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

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
    await sleep(2000);

    // Dismiss banner
    await cdp.evalVal(`(() => {
      const b = [...document.querySelectorAll('button')].find(x =>
        /Đóng biểu ngữ|close banner/i.test((x.innerText || '') + ' ' + (x.getAttribute('aria-label') || ''))
      );
      if (b) b.click();
    })()`);
    await sleep(500);

    // Click 'Bắt đầu'
    await cdp.evalVal(`(() => {
      const b = [...document.querySelectorAll('button')].find(x => (x.innerText || '').trim() === 'Bắt đầu');
      if (b) b.click();
    })()`);
    await sleep(1500);

    // Set file chooser intercept
    await cdp.send('Page.setInterceptFileChooserDialog', { enabled: true });
    let fileChooserParams = null;
    cdp.on('Page.fileChooserOpened', (p) => {
      console.log('Page.fileChooserOpened fired:', p);
      fileChooserParams = p;
    });

    // Find and click upload button
    const uploadBtn = JSON.parse(await cdp.evalVal(`(() => {
      const b = [...document.querySelectorAll('button')].find(x => (x.innerText || '').includes('Tải nội dung nghe nhìn lên'));
      if (!b) return 'null';
      const r = b.getBoundingClientRect();
      return JSON.stringify({ x: Math.round(r.left + r.width/2), y: Math.round(r.top + r.height/2) });
    })()`));
    console.log('Upload button:', uploadBtn);
    if (!uploadBtn) throw new Error('Upload button not found');

    // Dual dispatch click
    await cdp.evalVal(`[...document.querySelectorAll('button')].find(x => (x.innerText || '').includes('Tải nội dung nghe nhìn lên'))?.click()`);
    await cdp.clickPoint(uploadBtn.x, uploadBtn.y);

    for (let w = 0; w < 10; w++) {
      if (fileChooserParams) break;
      await sleep(500);
    }

    if (!fileChooserParams) {
      throw new Error('File chooser did not open');
    }

    const filePath = path.join(projectRoot, 'public', 'shots', 'ep003', 'scene-05-shot-01.jpg');
    console.log('Setting file:', filePath);
    await cdp.send('DOM.setFileInputFiles', {
      files: [filePath],
      backendNodeId: fileChooserParams.backendNodeId
    });
    console.log('File sent to file input!');
    await cdp.send('Page.setInterceptFileChooserDialog', { enabled: false });

    // Wait for upload & check if "Cắt và lưu" (Crop and save) appears
    for (let i = 0; i < 15; i++) {
      await sleep(1000);
      const cropBtn = JSON.parse(await cdp.evalVal(`(() => {
        const b = [...document.querySelectorAll('button')].find(x => /Cắt và lưu|Crop and save/i.test(x.innerText || ''));
        if (!b) return 'null';
        const r = b.getBoundingClientRect();
        return JSON.stringify({ x: Math.round(r.left + r.width/2), y: Math.round(r.top + r.height/2) });
      })()`));
      if (cropBtn) {
        console.log('Found "Cắt và lưu" button, clicking:', cropBtn);
        await cdp.evalVal(`[...document.querySelectorAll('button')].find(x => /Cắt và lưu|Crop and save/i.test(x.innerText || ''))?.click()`);
        await cdp.clickPoint(cropBtn.x, cropBtn.y);
        await sleep(1500);
        break;
      }
      console.log('Waiting for crop/settle step', i);
    }

    // Check modal rows again
    const rows = await cdp.evalVal(`(() => {
      const items = [...document.querySelectorAll('button, [role=option], [role=button]')].map(e => ({
        text: (e.innerText || '').trim(),
        rect: e.getBoundingClientRect()
      })).filter(x => x.text && x.rect.width > 50 && x.rect.height > 15 && x.rect.y < 800);
      return JSON.stringify(items);
    })()`);
    console.log('Modal rows after upload:');
    for (const item of JSON.parse(rows)) {
      if (item.text.includes('.jpg')) {
        console.log(' - ', item.text, 'y=' + Math.round(item.rect.y));
      }
    }

  } finally {
    if (cdp) cdp.close();
    child.kill();
  }
}

run().catch(console.error);
