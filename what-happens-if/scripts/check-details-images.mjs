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

  // Click the tile at x=248, y=76
  await evalVal(`(() => {
    const tile = [...document.querySelectorAll('flow-grid-tile-container')].find(c => (c.getAttribute('aria-label') || '').includes('Tired mascot drinking coffee desert'));
    if (tile) tile.click();
  })()`);
  await sleep(1500);

  // Check all images and labels in the details view
  const dump = await evalVal(`(() => {
    const imgs = [...document.querySelectorAll('img')].map(i => ({
      src: i.src.slice(0, 80),
      rect: i.getBoundingClientRect(),
      aria: i.getAttribute('aria-label') || i.alt
    }));
    const textAll = document.body.innerText;
    const hasKhungHinh = textAll.includes('Khung hình') || textAll.includes('Frames');
    const hasBatDau = textAll.includes('Bắt đầu') || textAll.includes('Start frame');
    return JSON.stringify({ hasKhungHinh, hasBatDau, imgs });
  })()`);
  console.log('Details dump:', dump);

  ws.close();
  child.kill();
}

run().catch(console.error);
