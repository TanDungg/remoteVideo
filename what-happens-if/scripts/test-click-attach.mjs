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

    // Click 'Bắt đầu'
    await cdp.evalVal(`[...document.querySelectorAll('button')].find(x => (x.innerText || '').trim() === 'Bắt đầu')?.click()`);
    await sleep(1500);

    // Click scene-03 button
    const clickedRow = await cdp.evalVal(`(() => {
      const b = [...document.querySelectorAll('button[role=option], button')].find(x => (x.innerText || '').trim() === 'scene-03-shot-01.jpg');
      if (b) {
        b.click();
        const r = b.getBoundingClientRect();
        return JSON.stringify({ x: Math.round(r.left + r.width/2), y: Math.round(r.top + r.height/2) });
      }
      return 'null';
    })()`);
    console.log('Clicked scene-03 button:', clickedRow);
    const coord = JSON.parse(clickedRow);
    if (coord) {
      await cdp.clickPoint(coord.x, coord.y);
      await sleep(600);
    }

    // Click 'Thêm vào câu lệnh'
    const clickedAdd = await cdp.evalVal(`(() => {
      const b = [...document.querySelectorAll('button')].find(x => /Thêm vào câu lệnh|Add to prompt/i.test(x.innerText || '') && x.getBoundingClientRect().width > 0);
      if (b) {
        b.click();
        const r = b.getBoundingClientRect();
        return JSON.stringify({ x: Math.round(r.left + r.width/2), y: Math.round(r.top + r.height/2) });
      }
      return 'null';
    })()`);
    console.log('Clicked Thêm vào câu lệnh:', clickedAdd);
    const addCoord = JSON.parse(clickedAdd);
    if (addCoord) {
      await cdp.clickPoint(addCoord.x, addCoord.y);
      await sleep(1500);
    }

    // Check composer
    const composer = await cdp.evalVal(`(() => {
      const hasBatDau = [...document.querySelectorAll('button')].some(x => (x.innerText || '').trim() === 'Bắt đầu');
      const cancelChip = [...document.querySelectorAll('button')].some(x => (x.innerText || '').trim() === 'cancel' && x.getBoundingClientRect().y > 600);
      const text = document.querySelector('[role="textbox"]')?.innerText || '';
      return JSON.stringify({ hasBatDau, cancelChip, text });
    })()`);
    console.log('Composer after add:', composer);

  } finally {
    if (cdp) cdp.close();
    child.kill();
  }
}

run().catch(console.error);
