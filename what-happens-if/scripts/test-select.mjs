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

  // Click 'Bắt đầu'
  await evalVal(`[...document.querySelectorAll('button')].find(x => (x.innerText || '').trim() === 'Bắt đầu')?.click()`);
  await sleep(1500);

  console.log('Before selecting, check which row is aria-selected=true:');
  const selBefore = await evalVal(`[...document.querySelectorAll('[role=option]')].find(x => x.getAttribute('aria-selected') === 'true')?.innerText?.trim()`);
  console.log('Initially selected:', selBefore);

  // Method 1: DOM click on scene-03
  console.log('Trying DOM .click() on scene-03 button...');
  await evalVal(`[...document.querySelectorAll('[role=option]')].find(x => (x.innerText || '').trim() === 'scene-03-shot-01.jpg')?.click()`);
  await sleep(600);

  const selAfterDomClick = await evalVal(`[...document.querySelectorAll('[role=option]')].find(x => x.getAttribute('aria-selected') === 'true')?.innerText?.trim()`);
  console.log('Selected after DOM .click():', selAfterDomClick);

  // Method 2: CDP mouse click
  if (selAfterDomClick !== 'scene-03-shot-01.jpg') {
    console.log('DOM click failed, trying CDP mouse click...');
    const r = JSON.parse(await evalVal(`(() => {
      const b = [...document.querySelectorAll('[role=option]')].find(x => (x.innerText || '').trim() === 'scene-03-shot-01.jpg');
      if (!b) return 'null';
      const rect = b.getBoundingClientRect();
      return JSON.stringify({ x: Math.round(rect.left + rect.width/2), y: Math.round(rect.top + rect.height/2) });
    })()`));
    await clickPoint(r.x, r.y);
    await sleep(600);
    const selAfterMouse = await evalVal(`[...document.querySelectorAll('[role=option]')].find(x => x.getAttribute('aria-selected') === 'true')?.innerText?.trim()`);
    console.log('Selected after CDP mouse click:', selAfterMouse);
  }

  // Check preview image on right
  const previewImgSrc = await evalVal(`document.querySelector('flow-add-menu-popover-content img[src*="/asb/"]:not([src*="=s"])')?.src || [...document.querySelectorAll('flow-add-menu-popover-content img')].slice(-1)[0]?.src`);
  console.log('Preview image src:', previewImgSrc);

  ws.close();
  child.kill();
}

run().catch(console.error);
