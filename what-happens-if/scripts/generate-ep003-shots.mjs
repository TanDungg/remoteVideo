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

const SHOTS_TO_GENERATE = [
  {
    shotNum: '03',
    shotId: 'scene-03-shot-01',
    keyframe: 'scene-03-shot-01.jpg',
    prompt: '2D stylized vector cartoon animation continuing directly from the exact start frame, keeping the mascot front three-quarter expressive face and eyes clearly visible toward camera (never turning back of head away): Tired white cartoon mascot sits beside the giant glass hourglass on the desert floor, taking a quick sip from its coffee mug and yawning widely as two mini suns streak rapidly overhead. Smooth gentle zoom, zero jump cuts, no text, no numbers.',
    destFlow: path.join(FLOW_STORAGE_ROOT, 'ep003', 'clips', '03_scene-03-shot-01.mp4'),
    destPublic: path.join(projectRoot, 'public', 'flow', 'ep003', 'scene-03-shot-01.mp4'),
  },
  {
    shotNum: '04',
    shotId: 'scene-04-shot-01',
    keyframe: 'scene-04-shot-01.jpg',
    prompt: '2D stylized vector cartoon animation continuing directly from the exact start frame, keeping the mascot front three-quarter expressive face and eyes clearly visible toward camera: The single confused cute white mascot stands centered on the floating cliff looking sharply from the sunlit warm bed on the left to the cool moonlit bed on the right, then shakes its head and lifts both hands in a cheerful shrug while the daytime bed gently turns translucent. Smooth gentle camera sway, zero jump cuts, no text, no numbers.',
    destFlow: path.join(FLOW_STORAGE_ROOT, 'ep003', 'clips', '04_scene-04-shot-01.mp4'),
    destPublic: path.join(projectRoot, 'public', 'flow', 'ep003', 'scene-04-shot-01.mp4'),
  },
  {
    shotNum: '05',
    shotId: 'scene-05-shot-01',
    keyframe: 'scene-05-shot-01.jpg',
    prompt: '2D stylized vector cartoon animation continuing directly from the exact start frame, keeping the mascot front three-quarter expressive face and eyes clearly visible toward camera (never turning back of head away): Cheerful white cartoon mascot stands on the twilight canyon cliff balancing a glowing golden sun sphere on the left and a radiant cyan bio-crystal orb on the right, weighing both hands playfully before smiling warmly and waving toward the viewer as stars twinkle overhead. Smooth slow pull-back, zero jump cuts, no text, no numbers.',
    destFlow: path.join(FLOW_STORAGE_ROOT, 'ep003', 'clips', '05_scene-05-shot-01.mp4'),
    destPublic: path.join(projectRoot, 'public', 'flow', 'ep003', 'scene-05-shot-01.mp4'),
  },
];

async function main() {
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

    // Dismiss any banner
    await cdp.evalVal(`(() => {
      const b = [...document.querySelectorAll('button')].find(x =>
        /Đóng biểu ngữ|close banner/i.test((x.innerText || '') + ' ' + (x.getAttribute('aria-label') || ''))
      );
      if (b) b.click();
    })()`);
    await sleep(400);

    const pillText = await cdp.evalVal(`document.querySelector('[aria-label="Điều kiện kích hoạt cài đặt"]')?.innerText?.replace(/\\s+/g, ' ') || ''`);
    console.log('[generator] Current settings pill:', pillText);

    for (const shot of SHOTS_TO_GENERATE) {
      console.log(`\n========================================`);
      console.log(`[generator] Starting ${shot.shotId} (${shot.keyframe})`);
      console.log(`========================================`);

      // 1. Remove existing chip if present
      const hasChip = await cdp.evalVal(`(() => {
        const b = [...document.querySelectorAll('button')].find(x => {
          const t = (x.innerText || '').trim();
          const r = x.getBoundingClientRect();
          return (t === 'cancel' || /close|xoá|xóa/i.test(t)) && r.y > 600;
        });
        if (b) {
          b.click();
          return true;
        }
        return false;
      })()`);
      if (hasChip) {
        console.log(`[generator] Cleared previous frame chip`);
        await sleep(1000);
      }

      // 2. Open modal by clicking "Bắt đầu" if modal is not already open
      const isModalOpen = await cdp.evalVal(`(() => {
        return [...document.querySelectorAll('button[role=option], button')].some(b => (b.innerText || '').includes('scene-'));
      })()`);

      if (!isModalOpen) {
        console.log(`[generator] Opening modal via "Bắt đầu"...`);
        const clickedBatDau = await cdp.evalVal(`(() => {
          const b = [...document.querySelectorAll('button')].find(x => (x.innerText || '').trim() === 'Bắt đầu');
          if (b) {
            b.click();
            return true;
          }
          return false;
        })()`);
        if (!clickedBatDau) throw new Error('Could not click "Bắt đầu"');
        await sleep(1500);
      }

      // 3. Find and click row for shot.keyframe
      let foundRow = false;
      for (let w = 0; w < 10; w++) {
        foundRow = await cdp.evalVal(`(() => {
          const b = [...document.querySelectorAll('button[role=option], button')].find(x => (x.innerText || '').includes(${JSON.stringify(shot.keyframe)}));
          if (b) {
            b.click();
            return true;
          }
          return false;
        })()`);
        if (foundRow) break;
        await sleep(500);
      }
      if (!foundRow) throw new Error(`Row for ${shot.keyframe} not found in modal!`);
      console.log(`[generator] Selected ${shot.keyframe} in modal`);
      await sleep(1000);

      // 4. Click "Thêm vào câu lệnh" if still visible
      await cdp.evalVal(`(() => {
        const b = [...document.querySelectorAll('button')].find(x => /Thêm vào câu lệnh|Add to prompt/i.test(x.innerText || '') && x.getBoundingClientRect().width > 0);
        if (b) b.click();
      })()`);
      await sleep(1200);

      // Verify frame attached
      const composerReady = await cdp.evalVal(`(() => {
        const hasBatDau = [...document.querySelectorAll('button')].some(x => (x.innerText || '').trim() === 'Bắt đầu');
        const hasCancel = [...document.querySelectorAll('button')].some(x => (x.innerText || '').trim() === 'cancel' && x.getBoundingClientRect().y > 600);
        return !hasBatDau && hasCancel;
      })()`);
      console.log(`[generator] Start frame ${shot.keyframe} attached: ${composerReady}`);
      if (!composerReady) throw new Error(`Failed to attach start frame ${shot.keyframe}`);

      // 5. Clear prompt box and insert shot prompt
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
        b.focus();
        const r = b.getBoundingClientRect();
        return JSON.stringify({ x: Math.round(r.left + 40), y: Math.round(r.top + r.height / 2) });
      })()`));
      if (!boxCoord) throw new Error('Prompt textbox not found');
      await cdp.clickPoint(boxCoord.x, boxCoord.y);
      await sleep(200);

      await cdp.send('Input.insertText', { text: shot.prompt });
      await sleep(600);

      // 6. Record existing video URLs before generating
      const beforeUrls = new Set(
        JSON.parse(
          await cdp.evalVal(`JSON.stringify([...document.querySelectorAll('img[src*="/asb/"]')].filter(el => {
            let p = el.parentElement;
            for (let d = 0; d < 6 && p && p !== document.body; d++, p = p.parentElement) {
              const pr = p.getBoundingClientRect();
              if (pr.width > 100 && pr.width < 360 && pr.height > 150 && pr.height < 460 && (p.innerText || '').includes('play_circle')) return true;
            }
            return false;
          }).map(i => i.currentSrc || i.src).filter(Boolean))`)
        )
      );
      console.log(`[generator] Baseline completed video URLs: ${beforeUrls.size}`);

      // 7. Click Generate ("Bắt đầu tạo")
      const genCoord = JSON.parse(await cdp.evalVal(`(() => {
        const b = document.querySelector('[aria-label="Bắt đầu tạo"], [aria-label="Generate"]');
        if (!b || b.disabled || b.getAttribute('aria-disabled') === 'true') return 'null';
        const r = b.getBoundingClientRect();
        return JSON.stringify({ x: Math.round(r.left + r.width/2), y: Math.round(r.top + r.height/2) });
      })()`));
      if (!genCoord) throw new Error('Generate button disabled or missing');

      console.log(`[generator] Clicking "Bắt đầu tạo" at`, genCoord);
      await cdp.evalVal(`document.querySelector('[aria-label="Bắt đầu tạo"], [aria-label="Generate"]')?.click()`);
      await cdp.clickPoint(genCoord.x, genCoord.y);

      // Verify accepted
      let accepted = false;
      for (let v = 0; v < 8; v++) {
        await sleep(800);
        const started = await cdp.evalVal(`(() => {
          const boxEmpty = !(document.querySelector('[role="textbox"]')?.innerText || '').trim();
          const hasPct = /\\b\\d{1,3}%/.test(document.body.innerText || '');
          return boxEmpty || hasPct;
        })()`);
        if (started) {
          accepted = true;
          break;
        }
        await cdp.evalVal(`document.querySelector('[aria-label="Bắt đầu tạo"], [aria-label="Generate"]')?.click()`);
        await cdp.clickPoint(genCoord.x, genCoord.y);
      }
      if (!accepted) throw new Error('Flow failed to accept prompt submission');
      console.log(`[generator] Prompt submission accepted! Waiting for generation...`);

      // 8. Poll for completion
      let newMedia = null;
      const deadline = Date.now() + 240 * 1000;
      while (Date.now() < deadline) {
        await sleep(3500);
        const probe = JSON.parse(await cdp.evalVal(`(() => {
          const toasts = [...document.querySelectorAll('[role="alert"], [role="status"], [data-sonner-toast], [data-radix-toast-root]')].map(e => e.innerText || '').join(' ');
          const lowCredits = /Không đủ tín dụng|Out of credits|Insufficient credits|hết tín dụng/i.test(toasts);
          const policyErr = /không thể tạo|could not generate|vi phạm|policy/i.test(toasts);
          const allImgs = [...document.querySelectorAll('img[src*="/asb/"]')];
          allImgs.sort((a, b) => {
            const ra = a.getBoundingClientRect();
            const rb = b.getBoundingClientRect();
            return (ra.top - rb.top) || (ra.left - rb.left);
          });
          const items = allImgs.map(el => {
            const r = el.getBoundingClientRect();
            let hasPlayIcon = false;
            let p = el.parentElement;
            for (let d = 0; d < 6 && p && p !== document.body; d++, p = p.parentElement) {
              const pr = p.getBoundingClientRect();
              if (pr.width > 100 && pr.width < 360 && pr.height > 150 && pr.height < 460) {
                if ((p.innerText || '').includes('play_circle')) hasPlayIcon = true;
              }
            }
            const ready = el.complete && el.naturalWidth >= 180 && r.width > 60 && hasPlayIcon;
            return {
              src: el.currentSrc || el.src || '',
              ready,
              x: Math.round(r.left + r.width / 2),
              y: Math.round(r.top + r.height / 2),
              w: Math.round(r.width)
            };
          }).filter(v => v.src && v.ready);
          const pctMatch = document.body.innerText.match(/(\\d{1,3})%/);
          return JSON.stringify({ lowCredits, policyErr, toasts, pct: pctMatch ? pctMatch[1] : null, items });
        })()`));

        if (probe.lowCredits) throw new Error(`LOW_CREDITS: ${probe.toasts}`);
        if (probe.policyErr) throw new Error(`POLICY_ERROR: ${probe.toasts}`);

        if (probe.pct) {
          process.stdout.write(`[generator] Progress: ${probe.pct}%\r`);
        }

        const added = probe.items.find((v) => !beforeUrls.has(v.src)) || (probe.items.length > beforeUrls.size ? probe.items[0] : null);
        if (added) {
          console.log(`\n[generator] Generation complete! New media card found:`, added.src.slice(0, 60));
          newMedia = added;
          break;
        }
      }
      if (!newMedia) throw new Error(`Timed out waiting for video generation of ${shot.shotId}`);

      // 9. Download the video
      const beforeFiles = new Set(fs.readdirSync(TEMP_DIR));
      await cdp.evalVal(`(() => {
        const el = [...document.querySelectorAll('img[src*="/asb/"]')].find(x => (x.currentSrc || x.src) === ${JSON.stringify(newMedia.src)});
        if (el) el.scrollIntoView({ block: 'center' });
      })()`);
      await sleep(500);

      const cardPos = JSON.parse(await cdp.evalVal(`(() => {
        const el = [...document.querySelectorAll('img[src*="/asb/"]')].find(x => (x.currentSrc || x.src) === ${JSON.stringify(newMedia.src)});
        if (!el) return 'null';
        const r = el.getBoundingClientRect();
        return JSON.stringify({ x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2) });
      })()`));
      if (!cardPos) throw new Error('Card position lost before download hover');

      await cdp.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: cardPos.x, y: cardPos.y });
      await sleep(600);

      // Find "Tuỳ chọn khác"
      const menuBtn = JSON.parse(await cdp.evalVal(`(() => {
        const all = [...document.querySelectorAll('button')].filter(b => ((b.getAttribute('aria-label') || '') === 'Tuỳ chọn khác' || (b.getAttribute('aria-label') || '') === 'More options') && b.getBoundingClientRect().width > 0);
        if (all.length === 0) return 'null';
        all.sort((a, b) => {
          const ra = a.getBoundingClientRect();
          const rb = b.getBoundingClientRect();
          return Math.hypot(ra.left + ra.width/2 - ${cardPos.x}, ra.top - ${cardPos.y}) - Math.hypot(rb.left + rb.width/2 - ${cardPos.x}, rb.top - ${cardPos.y});
        });
        const r = all[0].getBoundingClientRect();
        return JSON.stringify({ x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2) });
      })()`));
      if (!menuBtn) throw new Error('Card menu button "Tuỳ chọn khác" not found');
      console.log(`[generator] Clicking menu button at`, menuBtn);
      await cdp.clickPoint(menuBtn.x, menuBtn.y);
      await sleep(600);

      // Find "Tải xuống"
      const dlBtn = JSON.parse(await cdp.evalVal(`(() => {
        const b = [...document.querySelectorAll('[role=menuitem]')].find(x => /Tải xuống|Download/i.test(x.innerText || '') && x.getBoundingClientRect().width > 0);
        if (!b) return 'null';
        const r = b.getBoundingClientRect();
        return JSON.stringify({ x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2) });
      })()`));
      if (!dlBtn) throw new Error('Download menu item not found');
      console.log(`[generator] Clicking "Tải xuống" at`, dlBtn);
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
        console.log(`[generator] Clicking "720p" at`, subDl);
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
      if (!downloadedFile) throw new Error(`Download timed out for ${shot.shotId}`);
      console.log(`[generator] Downloaded valid video: ${downloadedFile}`);

      // Copy to flow storage and public folder
      fs.mkdirSync(path.dirname(shot.destFlow), { recursive: true });
      fs.mkdirSync(path.dirname(shot.destPublic), { recursive: true });
      fs.copyFileSync(downloadedFile, shot.destFlow);
      fs.copyFileSync(downloadedFile, shot.destPublic);
      console.log(`[generator] Copied to:\n  - ${shot.destFlow}\n  - ${shot.destPublic}`);

      // Extract review frame at 2.5s
      const reviewFrame = path.join(REVIEW_DIR, `${shot.shotId}.mp4.jpg`);
      execFileSync('ffmpeg', ['-y', '-ss', '00:00:02.5', '-i', shot.destPublic, '-vframes', '1', reviewFrame], { stdio: 'ignore' });
      console.log(`[generator] Extracted review frame: ${reviewFrame} (${fs.statSync(reviewFrame).size} bytes)`);

      await sleep(2000);
    }

    console.log(`\n========================================`);
    console.log(`[generator] ALL 3 SHOTS GENERATED SUCCESSFULLY!`);
    console.log(`========================================`);

  } finally {
    if (cdp) cdp.close();
    child.kill();
  }
}

main().catch((err) => {
  console.error('[generator] FATAL ERROR:', err);
  process.exit(1);
});
