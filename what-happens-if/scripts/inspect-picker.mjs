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
  close() { this.ws.close(); }
}

async function inspect() {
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

    // Open frame picker modal by clicking "Bắt đầu"
    console.log('Clicking "Bắt đầu"...');
    await cdp.evalVal(`(() => {
      const b = [...document.querySelectorAll('button')].find(x => (x.innerText || '').trim() === 'Bắt đầu');
      if (b) b.click();
    })()`);
    await sleep(1500);

    // Search for images, cards, buttons in the picker
    const info = JSON.parse(await cdp.evalVal(`(() => {
      const allText = document.body.innerText;
      const images = [...document.querySelectorAll('img')].map(img => ({
        src: (img.src || '').slice(0, 80),
        alt: img.alt || '',
        w: img.naturalWidth || img.width,
        h: img.naturalHeight || img.height,
        x: Math.round(img.getBoundingClientRect().left),
        y: Math.round(img.getBoundingClientRect().top)
      }));
      const buttons = [...document.querySelectorAll('button')].map(b => ({
        text: (b.innerText || '').trim().slice(0, 40),
        aria: b.getAttribute('aria-label') || '',
        x: Math.round(b.getBoundingClientRect().left),
        y: Math.round(b.getBoundingClientRect().top)
      })).filter(b => b.text || b.aria);

      return JSON.stringify({
        hasScene05: allText.includes('scene-05'),
        buttons: buttons.filter(b => /scene|shot|Tải|Thêm|Cắt|Upload|Image|Hình ảnh/i.test(b.text + ' ' + b.aria)),
        sampleButtons: buttons.slice(0, 15)
      });
    })()`));

    console.log('Picker info:', JSON.stringify(info, null, 2));
  } finally {
    if (cdp) cdp.close();
    child.kill();
  }
}

inspect().catch(e => console.error('ERROR:', e));
