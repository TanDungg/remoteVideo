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
const TEMP_DIR = path.join(FLOW_STORAGE_ROOT, '.temp');
const REVIEW_DIR = path.join(TEMP_DIR, 'review');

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

async function run() {
  fs.mkdirSync(TEMP_DIR, { recursive: true });
  fs.mkdirSync(REVIEW_DIR, { recursive: true });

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
    await cdp.send('Browser.setDownloadBehavior', {
      behavior: 'allow',
      downloadPath: TEMP_DIR,
      eventsEnabled: true,
    });
    await sleep(2000);

    // Close any modal or details drawer with Escape
    await cdp.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape', code: 'Escape' });
    await cdp.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Escape', code: 'Escape' });
    await sleep(400);

    // Dismiss banner
    await cdp.evalVal(`(() => {
      const b = [...document.querySelectorAll('button')].find(x =>
        /Đóng biểu ngữ|close banner/i.test((x.innerText || '') + ' ' + (x.getAttribute('aria-label') || ''))
      );
      if (b) b.click();
    })()`);
    await sleep(300);

    console.log('[shot03] Clearing any previous frame chip in composer...');
    await cdp.evalVal(`(() => {
      const b = [...document.querySelectorAll('button')].find(x => (x.innerText || '').trim() === 'cancel' && x.getBoundingClientRect().y > 600);
      if (b) b.click();
    })()`);
    await sleep(800);

    // 1. Open frame picker modal via "Bắt đầu"
    console.log('[shot03] Clicking "Bắt đầu"...');
    await cdp.evalVal(`[...document.querySelectorAll('button')].find(x => (x.innerText || '').trim() === 'Bắt đầu')?.click()`);
    await sleep(1500);

    // 2. Click scene-03-shot-01.jpg row
    const rowRect = JSON.parse(await cdp.evalVal(`(() => {
      const b = [...document.querySelectorAll('button[role=option], button')].find(x => (x.innerText || '').trim() === 'scene-03-shot-01.jpg');
      if (!b) return 'null';
      const r = b.getBoundingClientRect();
      return JSON.stringify({ x: Math.round(r.left + r.width/2), y: Math.round(r.top + r.height/2) });
    })()`));
    if (!rowRect) throw new Error('scene-03-shot-01.jpg row not found in modal');
    console.log('[shot03] Clicking scene-03 row at', rowRect);
    await cdp.clickPoint(rowRect.x, rowRect.y);
    await sleep(1000);

    // 3. Click "Thêm vào câu lệnh"
    const addRect = JSON.parse(await cdp.evalVal(`(() => {
      const b = [...document.querySelectorAll('button')].find(x => (x.innerText || '').trim() === 'Thêm vào câu lệnh');
      if (!b) return 'null';
      const r = b.getBoundingClientRect();
      return JSON.stringify({ x: Math.round(r.left + r.width/2), y: Math.round(r.top + r.height/2) });
    })()`));
    if (!addRect) throw new Error('"Thêm vào câu lệnh" button not found');
    console.log('[shot03] Clicking "Thêm vào câu lệnh" at', addRect);
    await cdp.clickPoint(addRect.x, addRect.y);
    await sleep(1500);

    // Verify chip attached
    const isChipAttached = await cdp.evalVal(`(() => {
      const cancelBtn = [...document.querySelectorAll('button')].find(x => (x.innerText || '').trim() === 'cancel' && x.getBoundingClientRect().y > 600);
      const hasBatDau = [...document.querySelectorAll('button')].some(x => (x.innerText || '').trim() === 'Bắt đầu');
      return Boolean(cancelBtn) && !hasBatDau;
    })()`);
    console.log('[shot03] Verified start frame attached:', isChipAttached);
    if (!isChipAttached) throw new Error('Start frame failed to attach to composer!');

    // 4. Enter prompt
    const prompt = '2D stylized vector cartoon animation continuing directly from the exact start frame, keeping the mascot front three-quarter expressive face and eyes clearly visible toward camera (never turning back of head away): Tired white cartoon mascot sits beside the giant glass hourglass on the desert floor, taking a quick sip from its coffee mug and yawning widely as two mini suns streak rapidly overhead. Smooth gentle zoom, zero jump cuts, no text, no numbers.';
    
    await cdp.evalVal(`(() => {
      const clearBtn = document.querySelector('[aria-label="Xoá câu lệnh"], [aria-label="Clear prompt"]');
      if (clearBtn) clearBtn.click();
      const tb = document.querySelector('[role="textbox"]');
      if (tb) {
        tb.focus();
        document.execCommand('selectAll', false, null);
        document.execCommand('delete', false, null);
      }
    })()`);
    await sleep(300);

    const boxCoord = JSON.parse(await cdp.evalVal(`(() => {
      const b = document.querySelector('[role="textbox"]');
      if (!b) return 'null';
      const r = b.getBoundingClientRect();
      return JSON.stringify({ x: Math.round(r.left + 40), y: Math.round(r.top + r.height / 2) });
    })()`));
    await cdp.clickPoint(boxCoord.x, boxCoord.y);
    await sleep(200);

    await cdp.send('Input.insertText', { text: prompt });
    await sleep(600);

    // 5. Record all existing video card image URLs before generate
    const existingVideoUrls = new Set(
      JSON.parse(
        await cdp.evalVal(`JSON.stringify([...document.querySelectorAll('flow-grid-tile-container')].filter(c => (c.innerText || '').includes('play_circle')).map(c => c.querySelector('img')?.src).filter(Boolean))`)
      )
    );
    console.log('[shot03] Existing video cards before generate:', existingVideoUrls.size);

    // 6. Click "Bắt đầu tạo"
    const genCoord = JSON.parse(await cdp.evalVal(`(() => {
      const b = document.querySelector('[aria-label="Bắt đầu tạo"], [aria-label="Generate"]');
      if (!b || b.disabled || b.getAttribute('aria-disabled') === 'true') return 'null';
      const r = b.getBoundingClientRect();
      return JSON.stringify({ x: Math.round(r.left + r.width/2), y: Math.round(r.top + r.height/2) });
    })()`));
    console.log('[shot03] Clicking "Bắt đầu tạo" at', genCoord);
    await cdp.clickPoint(genCoord.x, genCoord.y);

    // Wait until generation is officially started (% appears)
    let genStarted = false;
    for (let w = 0; w < 12; w++) {
      await sleep(1000);
      const pct = await cdp.evalVal(`document.body.innerText.match(/\\b\\d{1,3}%/)?.[0] || null`);
      if (pct) {
        genStarted = true;
        console.log(`[shot03] Generation in progress: ${pct}`);
        break;
      }
    }
    if (!genStarted) console.log('[shot03] Progress % did not show immediately, continuing to poll...');

    // 7. Poll until progress reaches 100% AND then finishes (pct disappears AND new completed card appears)
    console.log('[shot03] Polling for video completion...');
    let newCardImg = null;
    const deadline = Date.now() + 240 * 1000;
    while (Date.now() < deadline) {
      await sleep(3000);
      const status = JSON.parse(await cdp.evalVal(`(() => {
        const pct = document.body.innerText.match(/\\b\\d{1,3}%/)?.[0] || null;
        const currentVids = [...document.querySelectorAll('flow-grid-tile-container')].filter(c => (c.innerText || '').includes('play_circle')).map(c => {
          const img = c.querySelector('img');
          const r = c.getBoundingClientRect();
          return {
            aria: c.getAttribute('aria-label') || '',
            src: img ? img.src : '',
            x: Math.round(r.left + r.width/2),
            y: Math.round(r.top + r.height/2)
          };
        }).filter(v => v.src);
        return JSON.stringify({ pct, currentVids });
      })()`));

      if (status.pct) {
        process.stdout.write(`[shot03] Progress: ${status.pct}\r`);
      }

      // ONLY check for completed card if progress is NOT currently active (or if card is brand new and pct is null)
      if (!status.pct) {
        const added = status.currentVids.find((v) => !existingVideoUrls.has(v.src));
        if (added) {
          console.log(`\n[shot03] GENERATION FINISHED! New video card:`, added);
          newCardImg = added;
          break;
        }
      }
    }

    if (!newCardImg) throw new Error('Timed out waiting for new video card to finish generating');

    // 8. Download the video from this new card
    const beforeFiles = new Set(fs.readdirSync(TEMP_DIR));

    // Scroll card into view
    await cdp.evalVal(`(() => {
      const tile = [...document.querySelectorAll('flow-grid-tile-container')].find(c => c.querySelector('img')?.src === ${JSON.stringify(newCardImg.src)});
      if (tile) tile.scrollIntoView({ block: 'center' });
    })()`);
    await sleep(600);

    const tileCenter = JSON.parse(await cdp.evalVal(`(() => {
      const tile = [...document.querySelectorAll('flow-grid-tile-container')].find(c => c.querySelector('img')?.src === ${JSON.stringify(newCardImg.src)});
      if (!tile) return 'null';
      const r = tile.getBoundingClientRect();
      return JSON.stringify({ x: Math.round(r.left + r.width/2), y: Math.round(r.top + r.height/2) });
    })()`));
    console.log('[shot03] Hovering tile center at', tileCenter);
    await cdp.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: tileCenter.x, y: tileCenter.y });
    await sleep(700);

    // Find "Tuỳ chọn khác"
    const menuBtn = JSON.parse(await cdp.evalVal(`(() => {
      const all = [...document.querySelectorAll('button')].filter(b => ((b.getAttribute('aria-label') || '') === 'Tuỳ chọn khác' || (b.getAttribute('aria-label') || '') === 'More options') && b.getBoundingClientRect().width > 0);
      if (all.length === 0) return 'null';
      all.sort((a, b) => {
        const ra = a.getBoundingClientRect();
        const rb = b.getBoundingClientRect();
        return Math.hypot(ra.left + ra.width/2 - ${tileCenter.x}, ra.top - ${tileCenter.y}) - Math.hypot(rb.left + rb.width/2 - ${tileCenter.x}, rb.top - ${tileCenter.y});
      });
      const r = all[0].getBoundingClientRect();
      return JSON.stringify({ x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2) });
    })()`));
    if (!menuBtn) throw new Error('Menu button "Tuỳ chọn khác" not found');
    console.log('[shot03] Clicking menu button at', menuBtn);
    await cdp.clickPoint(menuBtn.x, menuBtn.y);
    await sleep(600);

    // Find "Tải xuống"
    const dlBtn = JSON.parse(await cdp.evalVal(`(() => {
      const b = [...document.querySelectorAll('[role=menuitem]')].find(x => /Tải xuống|Download/i.test(x.innerText || '') && x.getBoundingClientRect().width > 0);
      if (!b) return 'null';
      const r = b.getBoundingClientRect();
      return JSON.stringify({ x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2) });
    })()`));
    if (!dlBtn) throw new Error('"Tải xuống" menu item not found');
    console.log('[shot03] Clicking "Tải xuống" at', dlBtn);
    await cdp.clickPoint(dlBtn.x, dlBtn.y);
    await sleep(700);

    // Find "720p"
    const subDl = JSON.parse(await cdp.evalVal(`(() => {
      const b = [...document.querySelectorAll('[role=menuitem]')].find(x => /(^|\\s)720p(\\s|$)|Original/i.test(x.innerText || '') && x.getBoundingClientRect().width > 0);
      if (!b) return 'null';
      const r = b.getBoundingClientRect();
      return JSON.stringify({ x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2) });
    })()`));
    if (subDl) {
      console.log('[shot03] Clicking "720p" at', subDl);
      await cdp.clickPoint(subDl.x, subDl.y);
    }

    // Wait for download
    let downloadedFile = null;
    for (let w = 0; w < 60; w++) {
      await sleep(1000);
      const now = fs.readdirSync(TEMP_DIR).filter((f) => !beforeFiles.has(f) && !f.endsWith('.crdownload') && !f.endsWith('.tmp') && /\.mp4$/i.test(f));
      if (now.length > 0) {
        const cand = path.join(TEMP_DIR, now[0]);
        if (isValidVideo(cand)) {
          downloadedFile = cand;
          break;
        }
      }
    }
    if (!downloadedFile) throw new Error('Download timed out');
    console.log(`[shot03] Downloaded valid video: ${downloadedFile}`);

    // Copy to clips and public
    const destFlow = path.join(FLOW_STORAGE_ROOT, 'ep003', 'clips', '03_scene-03-shot-01.mp4');
    const destPublic = path.join(projectRoot, 'public', 'flow', 'ep003', 'scene-03-shot-01.mp4');
    fs.copyFileSync(downloadedFile, destFlow);
    fs.copyFileSync(downloadedFile, destPublic);
    console.log(`[shot03] Copied to:\n  - ${destFlow}\n  - ${destPublic}`);

    // Extract frame 0.0s and 2.5s for review
    const frame0 = path.join(REVIEW_DIR, 'new-shot03-frame0.jpg');
    const frame25 = path.join(REVIEW_DIR, 'new-shot03-frame25.jpg');
    execFileSync('ffmpeg', ['-y', '-ss', '00:00:00.0', '-i', destPublic, '-vframes', '1', frame0], { stdio: 'ignore' });
    execFileSync('ffmpeg', ['-y', '-ss', '00:00:02.5', '-i', destPublic, '-vframes', '1', frame25], { stdio: 'ignore' });
    console.log(`[shot03] Extracted review frames:\n  - ${frame0} (${fs.statSync(frame0).size} bytes)\n  - ${frame25} (${fs.statSync(frame25).size} bytes)`);

  } finally {
    if (cdp) cdp.close();
    child.kill();
  }
}

run().catch((err) => {
  console.error('[shot03] ERROR:', err);
  process.exit(1);
});
