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

  // Download the image of scene-03 tile in Flow gallery via canvas toDataURL
  const dataUrl = await evalVal(`(async () => {
    const tile = [...document.querySelectorAll('flow-grid-tile-container')].find(c => (c.getAttribute('aria-label') || '').includes('scene-03'));
    if (!tile) return 'NO_TILE';
    const img = tile.querySelector('img');
    if (!img) return 'NO_IMG';
    const c = document.createElement('canvas');
    c.width = img.naturalWidth || 300;
    c.height = img.naturalHeight || 500;
    const ctx = c.getContext('2d');
    ctx.drawImage(img, 0, 0);
    return c.toDataURL('image/jpeg');
  })()`);

  if (dataUrl && dataUrl.startsWith('data:image/jpeg;base64,')) {
    const b64 = dataUrl.replace('data:image/jpeg;base64,', '');
    const outPath = 'D:/Làm Youtube/What Happens If/Flow/.temp/review/flow-scene03-keyframe.jpg';
    fs.writeFileSync(outPath, Buffer.from(b64, 'base64'));
    console.log('Saved flow-scene03-keyframe.jpg to disk, size:', fs.statSync(outPath).size);
  } else {
    console.log('Failed to grab dataUrl:', dataUrl?.slice(0, 50));
  }

  ws.close();
  child.kill();
}

run().catch(console.error);
