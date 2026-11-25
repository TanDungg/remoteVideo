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

    // 1. Remove any existing cancel chip in composer
    const cancelInfo = JSON.parse(await cdp.evalVal(`(() => {
      const b = [...document.querySelectorAll('button')].find(x => {
        const t = (x.innerText || '').trim();
        const r = x.getBoundingClientRect();
        return (t === 'cancel' || /close|xoá|xóa/i.test(t)) && r.y > 600;
      });
      if (!b) return 'null';
      const r = b.getBoundingClientRect();
      return JSON.stringify({ x: Math.round(r.left + r.width/2), y: Math.round(r.top + r.height/2) });
    })()`));
    if (cancelInfo) {
      console.log('Clearing existing frame chip at', cancelInfo);
      await cdp.evalVal(`(() => {
        const b = [...document.querySelectorAll('button')].find(x => {
          const t = (x.innerText || '').trim();
          const r = x.getBoundingClientRect();
          return (t === 'cancel' || /close|xoá|xóa/i.test(t)) && r.y > 600;
        });
        if (b) b.click();
      })()`);
      await cdp.clickPoint(cancelInfo.x, cancelInfo.y);
      await sleep(800);
    }

    // 2. Click "Bắt đầu" button
    const batDauCoord = JSON.parse(await cdp.evalVal(`(() => {
      const b = [...document.querySelectorAll('button')].find(x => (x.innerText || '').trim() === 'Bắt đầu');
      if (!b) return 'null';
      const r = b.getBoundingClientRect();
      return JSON.stringify({ x: Math.round(r.left + r.width/2), y: Math.round(r.top + r.height/2) });
    })()`));
    console.log('"Bắt đầu" coord:', batDauCoord);
    if (!batDauCoord) throw new Error('"Bắt đầu" button not found');
    await cdp.evalVal(`[...document.querySelectorAll('button')].find(x => (x.innerText || '').trim() === 'Bắt đầu')?.click()`);
    await cdp.clickPoint(batDauCoord.x, batDauCoord.y);
    await sleep(1200);

    // 3. Click scene-03-shot-01.jpg row
    const rowCoord = JSON.parse(await cdp.evalVal(`(() => {
      const item = [...document.querySelectorAll('button, [role=option], [role=button]')].find(e => {
        const t = (e.innerText || '').trim();
        const a = (e.getAttribute('aria-label') || '').trim();
        const r = e.getBoundingClientRect();
        return t.includes('scene-03-shot-01.jpg') && !a && r.width > 80 && r.height > 18 && r.y > 70 && r.y < 700;
      });
      if (!item) return 'null';
      item.click();
      const r = item.getBoundingClientRect();
      return JSON.stringify({ x: Math.round(r.left + r.width/2), y: Math.round(r.top + r.height/2) });
    })()`));
    console.log('scene-03 row coord:', rowCoord);
    if (!rowCoord) throw new Error('scene-03-shot-01.jpg row not found in modal');
    await cdp.clickPoint(rowCoord.x, rowCoord.y);
    await sleep(600);

    // 4. Click "Thêm vào câu lệnh"
    const addCoord = JSON.parse(await cdp.evalVal(`(() => {
      const b = [...document.querySelectorAll('button')].find(x => /Thêm vào câu lệnh|Add to prompt/i.test(x.innerText || '') && x.getBoundingClientRect().width > 0);
      if (!b) return 'null';
      const r = b.getBoundingClientRect();
      return JSON.stringify({ x: Math.round(r.left + r.width/2), y: Math.round(r.top + r.height/2) });
    })()`));
    console.log('"Thêm vào câu lệnh" coord:', addCoord);
    if (!addCoord) throw new Error('"Thêm vào câu lệnh" button not found');
    await cdp.evalVal(`[...document.querySelectorAll('button')].find(x => /Thêm vào câu lệnh|Add to prompt/i.test(x.innerText || ''))?.click()`);
    await cdp.clickPoint(addCoord.x, addCoord.y);
    await sleep(1500);

    // 5. Verify composer state
    const composerState = await cdp.evalVal(`(() => {
      const hasBatDau = [...document.querySelectorAll('button')].some(x => (x.innerText || '').trim() === 'Bắt đầu');
      const startChipImg = document.querySelector('img[src*="blob:"], img[src*="data:"], img[src*="googleusercontent"]');
      const cancelChip = [...document.querySelectorAll('button')].some(x => (x.innerText || '').trim() === 'cancel' && x.getBoundingClientRect().y > 600);
      return JSON.stringify({
        hasBatDau,
        cancelChip,
        startChipSrc: startChipImg ? startChipImg.src.slice(0, 50) : null
      });
    })()`);
    console.log('Composer state after attaching frame:', composerState);

  } finally {
    if (cdp) cdp.close();
    child.kill();
  }
}

run().catch(console.error);
