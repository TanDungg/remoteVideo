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

  // Clear chip
  await evalVal(`(() => {
    const b = [...document.querySelectorAll('button')].find(x => (x.innerText || '').trim() === 'cancel' && x.getBoundingClientRect().y > 600);
    if (b) b.click();
  })()`);
  await sleep(800);

  // Click 'Bắt đầu'
  await evalVal(`[...document.querySelectorAll('button')].find(x => (x.innerText || '').trim() === 'Bắt đầu')?.click()`);
  await sleep(1500);

  // Inspect the whole modal structure
  const modalInfo = await evalVal(`(() => {
    const popover = document.querySelector('flow-add-menu-popover-content') || document.querySelector('[role="dialog"]');
    if (!popover) return 'NO_POPOVER';
    
    // Find all images inside popover
    const imgs = [...popover.querySelectorAll('img')].map(i => ({
      src: i.src.slice(0, 80),
      x: Math.round(i.getBoundingClientRect().x),
      y: Math.round(i.getBoundingClientRect().y),
      w: Math.round(i.getBoundingClientRect().width),
      h: Math.round(i.getBoundingClientRect().height)
    }));

    // Find all items / buttons / options
    const options = [...popover.querySelectorAll('[role=option], button')].map(o => ({
      text: (o.innerText || '').trim().replace(/\\n/g, ' '),
      tag: o.tagName,
      role: o.getAttribute('role'),
      selected: o.getAttribute('aria-selected') || o.classList.contains('selected'),
      x: Math.round(o.getBoundingClientRect().x),
      y: Math.round(o.getBoundingClientRect().y),
      w: Math.round(o.getBoundingClientRect().width),
      h: Math.round(o.getBoundingClientRect().height)
    }));

    return JSON.stringify({ imgs, options });
  })()`);
  console.log('Modal inspection:');
  const parsed = JSON.parse(modalInfo);
  console.log('Images in modal:', parsed.imgs);
  console.log('Options in modal:');
  for (const opt of parsed.options) {
    console.log(' - ', JSON.stringify(opt));
  }

  ws.close();
  child.kill();
}

run().catch(console.error);
