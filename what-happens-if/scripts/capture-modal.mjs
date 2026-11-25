import { spawn } from 'node:child_process';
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
      }
    };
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

    await sleep(2500);

    // 1. Click Bat dau
    await cdp.evalVal(`(() => {
      const b = [...document.querySelectorAll('button')].find(x => (x.innerText || '').trim() === 'Bắt đầu');
      if (b) b.click();
    })()`);
    await sleep(1200);

    // 2. Click scene-04-shot-01.jpg row
    await cdp.evalVal(`(() => {
      const r = [...document.querySelectorAll('button')].find(b => (b.innerText || '').trim() === 'scene-04-shot-01.jpg');
      if (r) r.click();
    })()`);
    await sleep(800);

    // 3. Look for all elements containing "Thêm vào câu lệnh"
    const addElements = JSON.parse(await cdp.evalVal(`(() => {
      const all = [...document.querySelectorAll('*')].filter(e => (e.innerText || '').trim() === 'Thêm vào câu lệnh').map(e => ({
        tag: e.tagName,
        role: e.getAttribute('role'),
        aria: e.getAttribute('aria-label'),
        rect: e.getBoundingClientRect()
      }));
      return JSON.stringify(all);
    })()`));
    console.log('[add-test] All elements with "Thêm vào câu lệnh":', addElements);

    // Click the innermost or button element
    const clickedBtn = await cdp.evalVal(`(() => {
      const b = [...document.querySelectorAll('*')].reverse().find(e => (e.innerText || '').trim() === 'Thêm vào câu lệnh' && e.getBoundingClientRect().width > 0);
      if (!b) return false;
      b.click();
      return true;
    })()`);
    console.log('[add-test] clicked element with "Thêm vào câu lệnh":', clickedBtn);
    await sleep(1500);

    // 4. Capture screenshot after adding
    const shot = await cdp.send('Page.captureScreenshot', { format: 'png' });
    const outPath = path.join(projectRoot, 'out', 'flow-after-add.png');
    fs.mkdirSync(path.dirname(outPath), { recursive: true });
    fs.writeFileSync(outPath, Buffer.from(shot.data, 'base64'));
    console.log('[add-test] Screenshot saved to', outPath);

  } finally {
    if (cdp) cdp.close();
    child.kill();
  }
}

run().catch(e => console.error(e));
