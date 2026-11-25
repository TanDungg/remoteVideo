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

  await sleep(3000);
  console.log('Current URL:', await evalVal('location.href'));

  // Dismiss any promo banner
  await evalVal(`(() => {
    const b = [...document.querySelectorAll('button')].find(x =>
      /Đóng biểu ngữ|close banner/i.test((x.innerText || '') + ' ' + (x.getAttribute('aria-label') || ''))
    );
    if (b) b.click();
  })()`);
  await sleep(500);

  // Check what's in composer:
  const composerInfo = await evalVal(`(() => {
    const hasBatDau = [...document.querySelectorAll('button')].some(x => (x.innerText || '').trim() === 'Bắt đầu');
    const cancelChips = [...document.querySelectorAll('button')].filter(x => (x.innerText || '').trim() === 'cancel').map(b => {
      const r = b.getBoundingClientRect();
      return { x: r.x, y: r.y };
    });
    const tb = document.querySelector('[role="textbox"]')?.innerText || '';
    const genBtn = document.querySelector('[aria-label="Bắt đầu tạo"], [aria-label="Generate"]');
    return JSON.stringify({
      hasBatDau,
      cancelChips,
      textbox: tb.slice(0, 80),
      genBtnDisabled: genBtn ? (genBtn.disabled || genBtn.getAttribute('aria-disabled') === 'true') : true
    });
  })()`);
  console.log('Composer info:', composerInfo);

  // Click 'Bắt đầu' if present
  const hasBatDau = await evalVal(`(() => {
    const b = [...document.querySelectorAll('button')].find(x => (x.innerText || '').trim() === 'Bắt đầu');
    if (b) { b.click(); return true; }
    return false;
  })()`);
  console.log('Clicked Bắt đầu:', hasBatDau);
  await sleep(1500);

  // List rows in modal
  const rows = await evalVal(`(() => {
    const items = [...document.querySelectorAll('button, [role=option], [role=button]')].map(e => ({
      text: (e.innerText || '').trim(),
      aria: (e.getAttribute('aria-label') || '').trim(),
      tag: e.tagName,
      rect: e.getBoundingClientRect()
    })).filter(x => x.text && x.rect.width > 50 && x.rect.height > 15 && x.rect.y < 800);
    return JSON.stringify(items);
  })()`);
  console.log('Relevant rows in modal:');
  for (const item of JSON.parse(rows)) {
    if (item.text.includes('.jpg') || item.text.includes('Tải') || item.text.includes('scene') || item.text.includes('Thêm')) {
      console.log(' - ', item.text, 'y=' + Math.round(item.rect.y), 'h=' + Math.round(item.rect.height));
    }
  }

  ws.close();
  child.kill();
}

run().catch(console.error);
