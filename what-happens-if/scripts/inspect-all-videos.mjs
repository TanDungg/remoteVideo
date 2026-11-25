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

async function listVideos() {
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

    const cards = JSON.parse(await cdp.evalVal(`(() => {
      // Find all cards on the page
      const playIcons = [...document.querySelectorAll('div, span, i')].filter(e => (e.innerText || '').trim() === 'play_circle');
      return JSON.stringify(playIcons.map(icon => {
        let card = icon.parentElement;
        for (let d = 0; d < 8 && card && card !== document.body; d++, card = card.parentElement) {
          const r = card.getBoundingClientRect();
          if (r.width > 120 && r.height > 180 && r.width < 400 && r.height < 500) break;
        }
        const rect = card ? card.getBoundingClientRect() : icon.getBoundingClientRect();
        const img = card ? card.querySelector('img') : null;
        const text = (card ? card.innerText : '').replace(/play_circle/g, '').trim().slice(0, 100);
        return {
          text,
          imgSrc: img ? img.src : null,
          rect: { x: Math.round(rect.left), y: Math.round(rect.top), w: Math.round(rect.width), h: Math.round(rect.height) },
          center: { x: Math.round(rect.left + rect.width / 2), y: Math.round(rect.top + rect.height / 2) }
        };
      }));
    })()`));

    console.log('Project video cards count:', cards.length);
    console.log(JSON.stringify(cards, null, 2));

  } finally {
    if (cdp) cdp.close();
    child.kill();
  }
}

listVideos().catch(e => console.error(e));
