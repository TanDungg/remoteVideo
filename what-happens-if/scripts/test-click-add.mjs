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

async function run() {
  await sleep(2500);
  const json = await new Promise((res, rej) => {
    http.get(`http://127.0.0.1:${CDP_PORT}/json`, (r) => {
      let data = '';
      r.on('data', (c) => (data += c));
      r.on('end', () => res(JSON.parse(data)));
    }).on('error', rej);
  });
  const target = json.find((t) => t.type === 'page' && t.url.includes('flow.google.com'));
  const ws = new WebSocket(target.webSocketDebuggerUrl);
  let id = 0;
  const pending = new Map();
  ws.onmessage = (ev) => {
    const msg = JSON.parse(ev.data);
    if (msg.id && pending.has(msg.id)) {
      const { res, rej } = pending.get(msg.id);
      pending.delete(msg.id);
      if (msg.error) rej(msg.error);
      else res(msg.result);
    }
  };
  await new Promise((r) => (ws.onopen = r));
  const send = (method, params = {}) => {
    const mid = ++id;
    return new Promise((res, rej) => {
      pending.set(mid, { res, rej });
      ws.send(JSON.stringify({ id: mid, method, params }));
    });
  };
  const evalVal = async (expression) => {
    const r = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
    return r.result?.value;
  };
  const clickPoint = async (x, y) => {
    await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y });
    await send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', clickCount: 1 });
    await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', clickCount: 1 });
  };

  await sleep(2500);

  // 1. Click "Bắt đầu"
  console.log('Clicking "Bắt đầu"...');
  await evalVal(`[...document.querySelectorAll('button')].find(x => (x.innerText || '').trim() === 'Bắt đầu')?.click()`);
  await sleep(1500);

  // 2. Click scene-03 row using CDP mouse click!
  const rowRect = JSON.parse(await evalVal(`(() => {
    const b = [...document.querySelectorAll('button[role=option], button')].find(x => (x.innerText || '').trim() === 'scene-03-shot-01.jpg');
    if (!b) return 'null';
    const r = b.getBoundingClientRect();
    return JSON.stringify({ x: Math.round(r.left + r.width/2), y: Math.round(r.top + r.height/2) });
  })()`));
  console.log('rowRect for scene-03:', rowRect);
  if (rowRect) {
    await clickPoint(rowRect.x, rowRect.y);
    await sleep(1000);
  }

  // 3. Click "Thêm vào câu lệnh" via CDP mouse click!
  const addRect = JSON.parse(await evalVal(`(() => {
    const b = [...document.querySelectorAll('button')].find(x => (x.innerText || '').trim() === 'Thêm vào câu lệnh');
    if (!b) return 'null';
    const r = b.getBoundingClientRect();
    return JSON.stringify({ x: Math.round(r.left + r.width/2), y: Math.round(r.top + r.height/2) });
  })()`));
  console.log('addRect for "Thêm vào câu lệnh":', addRect);
  if (addRect) {
    await clickPoint(addRect.x, addRect.y);
    await sleep(2000);
  }

  // 4. Now inspect what is in the composer!
  const comp = await evalVal(`(() => {
    const hasBatDau = [...document.querySelectorAll('button')].some(x => (x.innerText || '').trim() === 'Bắt đầu');
    const compImgs = [...document.querySelectorAll('img')].filter(i => {
      const r = i.getBoundingClientRect();
      return r.y > 600 && r.x < 550;
    }).map(i => ({ src: i.src.slice(0, 80), x: Math.round(i.getBoundingClientRect().x), y: Math.round(i.getBoundingClientRect().y) }));
    const cancelBtns = [...document.querySelectorAll('button')].filter(b => {
      const r = b.getBoundingClientRect();
      return r.y > 600 && r.x < 550;
    }).map(b => ({ text: (b.innerText || '').trim(), aria: b.getAttribute('aria-label') }));
    return JSON.stringify({ hasBatDau, compImgs, cancelBtns });
  })()`);
  console.log('Composer after clicking Thêm vào câu lệnh:');
  console.log(comp);

  ws.close();
  child.kill();
}

run().catch(console.error);
