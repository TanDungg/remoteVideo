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

  await sleep(2500);
  await send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape', code: 'Escape' });
  await send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Escape', code: 'Escape' });
  await sleep(400);

  // Clear chip
  await evalVal(`(() => {
    const b = [...document.querySelectorAll('button')].find(x => (x.innerText || '').trim() === 'cancel' && x.getBoundingClientRect().y > 600);
    if (b) b.click();
  })()`);
  await sleep(800);

  // 1. Click "Bắt đầu"
  await evalVal(`[...document.querySelectorAll('button')].find(x => (x.innerText || '').trim() === 'Bắt đầu')?.click()`);
  await sleep(1500);

  // 2. Select scene-03 via DOM click
  await evalVal(`[...document.querySelectorAll('[role=option]')].find(x => (x.innerText || '').trim() === 'scene-03-shot-01.jpg')?.click()`);
  await sleep(1000);

  // Check selected
  const selectedText = await evalVal(`[...document.querySelectorAll('[role=option]')].find(x => x.getAttribute('aria-selected') === 'true')?.innerText?.trim()`);
  console.log('Selected row:', selectedText);

  // 3. Click "Thêm vào câu lệnh"
  await evalVal(`[...document.querySelectorAll('button')].find(x => (x.innerText || '').trim() === 'Thêm vào câu lệnh')?.click()`);
  await sleep(1500);

  // Check composer start frame
  const compImg = await evalVal(`(() => {
    // In composer, find the image inside the start frame chip (around x: 420-500, y: 600-700)
    const imgs = [...document.querySelectorAll('img')].filter(i => {
      const r = i.getBoundingClientRect();
      return r.x > 380 && r.x < 550 && r.y > 580 && r.y < 700;
    });
    return JSON.stringify(imgs.map(i => ({ src: i.src, w: i.getBoundingClientRect().width, h: i.getBoundingClientRect().height })));
  })()`);
  console.log('Composer start frame image:', compImg);

  ws.close();
  child.kill();
}

run().catch(console.error);
