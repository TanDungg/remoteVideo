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
    this.listeners = new Map();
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
      } else if (msg.method && this.listeners.has(msg.method)) {
        for (const cb of this.listeners.get(msg.method)) {
          try { cb(msg.params); } catch {}
        }
      }
    };
  }
  on(method, cb) {
    if (!this.listeners.has(method)) this.listeners.set(method, []);
    this.listeners.get(method).push(cb);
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

async function main() {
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

    await cdp.send('Page.enable');
    await cdp.send('DOM.enable');
    await sleep(2500);

    // Open frame picker modal by clicking "Bắt đầu"
    console.log('Clicking "Bắt đầu"...');
    await cdp.evalVal(`(() => {
      const b = [...document.querySelectorAll('button')].find(x => (x.innerText || '').trim() === 'Bắt đầu');
      if (b) b.click();
    })()`);
    await sleep(1500);

    // Find the button where text contains "Tải nội dung nghe nhìn lên"
    const btnInfo = JSON.parse(await cdp.evalVal(`(() => {
      const allButtons = [...document.querySelectorAll('button')];
      const match = allButtons.find(b => (b.innerText || '').includes('Tải nội dung nghe nhìn lên'));
      if (!match) return 'null';
      const r = match.getBoundingClientRect();
      return JSON.stringify({
        outerHTML: match.outerHTML.slice(0, 300),
        rect: { x: Math.round(r.left), y: Math.round(r.top), w: Math.round(r.width), h: Math.round(r.height) },
        center: { x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2) }
      });
    })()`));

    console.log('Target button info:', btnInfo);

    if (btnInfo) {
      await cdp.send('Page.setInterceptFileChooserDialog', { enabled: true });
      let dialogEvent = null;
      cdp.on('Page.fileChooserOpened', (p) => {
        console.log('FILE CHOOSER EVENT:', p);
        dialogEvent = p;
      });

      // Try DOM click on the button
      await cdp.evalVal(`(() => {
        const b = [...document.querySelectorAll('button')].find(x => (x.innerText || '').includes('Tải nội dung nghe nhìn lên'));
        if (b) b.click();
      })()`);

      await sleep(1000);
      if (!dialogEvent) {
        console.log('DOM click did not trigger chooser, trying clickPoint at', btnInfo.center);
        await cdp.clickPoint(btnInfo.center.x, btnInfo.center.y);
        await sleep(1500);
      }

      if (dialogEvent) {
        const absPath = path.join(projectRoot, 'public', 'shots', 'ep003', 'scene-05-shot-01.jpg');
        await cdp.send('DOM.setFileInputFiles', {
          files: [absPath],
          backendNodeId: dialogEvent.backendNodeId
        });
        console.log('SUCCESS! Set file via backendNodeId:', dialogEvent.backendNodeId);
      } else {
        console.log('Still no file chooser event.');
      }
    }

  } finally {
    if (cdp) cdp.close();
    child.kill();
  }
}

main().catch(e => console.error('ERROR:', e));
