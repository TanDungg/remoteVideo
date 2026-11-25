import { spawn, execFileSync } from 'node:child_process';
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
const FLOW_STORAGE_ROOT = 'D:\\Làm Youtube\\What Happens If\\Flow';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function isValidVideo(filePath) {
  if (!fs.existsSync(filePath)) return false;
  try {
    const stat = fs.statSync(filePath);
    if (stat.size < 40_000) return false;
    const out = execFileSync('ffprobe', [
      '-v', 'error', '-show_entries', 'format=duration', '-of', 'default=nw=1:nk=1', filePath
    ], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
    const dur = Number(out);
    return Number.isFinite(dur) && dur >= 1.5;
  } catch {
    return false;
  }
}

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
  async clickPoint(x, y) {
    await this.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y });
    await this.send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', clickCount: 1 });
    await this.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', clickCount: 1 });
  }
  close() { this.ws.close(); }
}

async function downloadShot05() {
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

    const tempDir = path.join(FLOW_STORAGE_ROOT, '.temp');
    fs.mkdirSync(tempDir, { recursive: true });
    await cdp.send('Browser.setDownloadBehavior', {
      behavior: 'allow',
      downloadPath: tempDir,
      eventsEnabled: true,
    });

    await sleep(2500);

    // Find the specific card with aria-label matching /Cartoon mascot balancing glowing/
    const targetCard = JSON.parse(await cdp.evalVal(`(() => {
      const card = [...document.querySelectorAll('*')].find(el => {
        const aria = (el.getAttribute('aria-label') || '');
        const r = el.getBoundingClientRect();
        return aria.includes('Cartoon mascot balancing glowing') && r.width > 100 && r.height > 150;
      });
      if (!card) return 'null';
      const r = card.getBoundingClientRect();
      return JSON.stringify({
        aria: card.getAttribute('aria-label'),
        rect: { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) },
        center: { x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2) }
      });
    })()`));

    console.log('[download] Target card found:', targetCard);
    if (!targetCard) throw new Error('Could not find card for "Cartoon mascot balancing glowing"');

    // Hover card center
    const beforeFiles = new Set(fs.readdirSync(tempDir));
    await cdp.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: targetCard.center.x, y: targetCard.center.y });
    await sleep(700);

    // Find "Tuỳ chọn khác" button inside or immediately top-right of this card
    const menuBtn = JSON.parse(await cdp.evalVal(`(() => {
      const card = [...document.querySelectorAll('*')].find(el => {
        const aria = (el.getAttribute('aria-label') || '');
        const r = el.getBoundingClientRect();
        return aria.includes('Cartoon mascot balancing glowing') && r.width > 100 && r.height > 150;
      });
      if (!card) return 'null';
      const btns = [...card.querySelectorAll('button')].filter(b => {
        const a = b.getAttribute('aria-label') || '';
        const t = b.innerText || '';
        return /Tuỳ chọn khác|More options|more_vert/i.test(a + ' ' + t);
      });
      if (btns.length === 0) {
        // Fallback: search anywhere within 80px of top-right of card
        const cr = card.getBoundingClientRect();
        const topBtns = [...document.querySelectorAll('button')].filter(b => {
          const r = b.getBoundingClientRect();
          const a = b.getAttribute('aria-label') || '';
          const t = b.innerText || '';
          return /Tuỳ chọn khác|More options|more_vert/i.test(a + ' ' + t)
            && r.x > cr.left && r.x < cr.right + 20 && r.y >= cr.top - 10 && r.y < cr.top + 70;
        });
        if (topBtns.length > 0) {
          const r = topBtns[0].getBoundingClientRect();
          return JSON.stringify({ x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2) });
        }
        return 'null';
      }
      const r = btns[0].getBoundingClientRect();
      return JSON.stringify({ x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2) });
    })()`));

    console.log('[download] Menu button:', menuBtn);
    if (!menuBtn) throw new Error('Menu button on target card not found');

    await cdp.clickPoint(menuBtn.x, menuBtn.y);
    await sleep(600);

    const dlBtn = JSON.parse(await cdp.evalVal(`(() => {
      const b = [...document.querySelectorAll('[role=menuitem]')].find(x => /Tải xuống|Download/i.test(x.innerText || '') && x.getBoundingClientRect().width > 0);
      if (!b) return 'null';
      const r = b.getBoundingClientRect();
      return JSON.stringify({x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2)});
    })()`));
    console.log('[download] Download item:', dlBtn);
    if (!dlBtn) throw new Error('Download menuitem not found');
    await cdp.clickPoint(dlBtn.x, dlBtn.y);
    await sleep(700);

    const subDl = JSON.parse(await cdp.evalVal(`(() => {
      const b = [...document.querySelectorAll('[role=menuitem]')].find(x => /(^|\\s)720p(\\s|$)|Original/i.test(x.innerText || '') && x.getBoundingClientRect().width > 0);
      if (!b) return 'null';
      const r = b.getBoundingClientRect();
      return JSON.stringify({x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2)});
    })()`));
    console.log('[download] 720p option:', subDl);
    if (subDl) await cdp.clickPoint(subDl.x, subDl.y);

    const targetOut = path.join(FLOW_STORAGE_ROOT, 'ep003', 'clips', '05_scene-05-shot-01.mp4');

    console.log('[download] Waiting for file download in', tempDir, '...');
    for (let w = 0; w < 60; w++) {
      await sleep(1000);
      const now = fs.readdirSync(tempDir).filter(f => !beforeFiles.has(f) && !f.endsWith('.crdownload') && !f.endsWith('.tmp') && f.endsWith('.mp4'));
      if (now.length > 0) {
        const dlPath = path.join(tempDir, now[0]);
        console.log('[download] Downloaded new file:', dlPath);
        fs.copyFileSync(dlPath, targetOut);
        if (isValidVideo(targetOut)) {
          console.log('[download] SUCCESS! Saved valid video ->', targetOut);
          return;
        }
      }
    }
    throw new Error('Download timed out');

  } finally {
    if (cdp) cdp.close();
    child.kill();
  }
}

downloadShot05().catch(e => {
  console.error('\n[download] ERROR:', e.message);
  process.exit(1);
});
