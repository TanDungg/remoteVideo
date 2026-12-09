import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {resolveStorageRoot} from './lib/paths.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const projectRoot = path.resolve(__dirname, '..');
const brand = JSON.parse(fs.readFileSync(path.join(projectRoot, 'brand.config.json'), 'utf8'));
const flowRoot = path.join(resolveStorageRoot(projectRoot, brand), 'Series01', 'Flow');

const EPISODES = [
	{ep: 'ep01', label: 'Tập 1 — Đêm 4 Giờ 30 Sáng & Hộp Tiền Cọc Trống Rỗng'},
	{ep: 'ep02', label: 'Tập 2 — Tiền Mua Nhà Không Cánh Mà Bay & Chiếc Vali Dưới Mưa'},
	{ep: 'ep03', label: 'Tập 3 — Cuộc Gọi Trong Mưa & Chiếc Túi Vải Đen Ở Bệnh Viện'},
	{ep: 'ep04', label: 'Tập 4 — Sự Thật Trong Chiếc Túi Vải Đen (Chợ Đầu Mối & Sổ Nợ)'},
	{ep: 'ep05', label: 'Tập 5 — Bữa Cơm Muộn Dưới Ánh Đèn Vàng & Lời Xin Lỗi Mẹ'},
];

const esc = (s) =>
	String(s)
		.replace(/&/g, '&amp;')
		.replace(/</g, '&lt;')
		.replace(/>/g, '&gt;')
		.replace(/"/g, '&quot;');

const refsDir = path.join(projectRoot, 'public', 'refs');
const flowRefsDir = path.join(flowRoot, 'Refs');
fs.mkdirSync(flowRefsDir, {recursive: true});
for (const file of fs.readdirSync(refsDir)) {
	fs.copyFileSync(path.join(refsDir, file), path.join(flowRefsDir, file));
}

const sections = [];
let pendingCount = 0;
let doneCount = 0;

for (const group of EPISODES) {
	const epData = JSON.parse(
		fs.readFileSync(path.join(projectRoot, 'episodes', `${group.ep}.json`), 'utf8'),
	);
	const cards = [];
	epData.beats.forEach((beat, idx) => {
		const pad = String(idx + 1).padStart(2, '0');
		const outFileName = `${pad}_${beat.id}.jpg`;
		const destPath = path.join(projectRoot, 'public', 'shots', group.ep, outFileName);
		const exists = fs.existsSync(destPath) && fs.statSync(destPath).size > 20_000;
		if (exists) {
			doneCount += 1;
			return;
		}
		pendingCount += 1;
		const refBadges = (beat.refImages || []).map((rel) => {
			const base = path.basename(rel);
			const existsInRefs = fs.existsSync(path.join(flowRefsDir, base));
			const imgTag = existsInRefs
				? `<img src="./Refs/${esc(base)}" alt="${esc(base)}" />`
				: `<div class="missing-ref">Thiếu ref: ${esc(base)}</div>`;
			return `<div class="ref-chip">${imgTag}<span>${esc(base)}</span></div>`;
		});
		const cardKey = `${group.ep}_${outFileName}`;
		const isCover = epData.coverImage === `shots/${group.ep}/${outFileName}`;
		cards.push(`
      <article class="card" data-key="${esc(cardKey)}">
        <div class="card-head">
          <div>
            <span class="tag">${esc(group.ep.toUpperCase())} · ${esc(outFileName)}${isCover ? ' · ẢNH BÌA' : ''}</span>
            <label class="done-toggle"><input type="checkbox" data-check="${esc(cardKey)}" /> Đã lưu xong</label>
          </div>
          <code class="dest">${esc(destPath)}</code>
        </div>
        <p class="reason"><strong>Nội dung cảnh:</strong> ${esc(beat.dialogueLine || beat.narration)}</p>
        <div class="refs-row">
          <div class="refs-label">Ảnh mốc gốc (kéo thả từ thư mục <code>Refs/</code> vào dấu <strong>+</strong> trong Google Flow):</div>
          <div class="refs-grid">${refBadges.join('')}</div>
        </div>
        <div class="prompt-box">
          <pre id="p_${esc(cardKey)}">${esc(beat.imagePrompt)}</pre>
          <button type="button" class="copy-btn" data-copy="p_${esc(cardKey)}">Copy Prompt</button>
        </div>
      </article>`);
	});
	if (cards.length > 0) {
		sections.push(`
    <section class="ep-section">
      <h2>${esc(group.label)} (${cards.length} ảnh còn lại)</h2>
      ${cards.join('\n')}
    </section>`);
	}
}

const html = `<!doctype html>
<html lang="vi">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>Google Flow — Còn ${pendingCount} Ảnh Đồng Bộ (Đã Xong ${doneCount}/50) — Chuyện Nhà Đèn Vàng</title>
<style>
  :root { color-scheme: dark; }
  body { margin: 0; font-family: 'Segoe UI', system-ui, sans-serif; background: #111318; color: #f3f4f6; line-height: 1.5; }
  header { position: sticky; top: 0; z-index: 20; background: rgba(17,19,24,0.96); backdrop-filter: blur(10px); border-bottom: 1px solid #262a35; padding: 16px 24px; display: flex; flex-wrap: wrap; gap: 14px; align-items: center; justify-content: space-between; }
  h1 { margin: 0; font-size: 20px; color: #ffd43b; }
  .meta { font-size: 13px; color: #cbd5e1; }
  .steps { max-width: 1120px; margin: 18px auto 0; padding: 14px 20px; background: #181c24; border: 1px solid #2b3240; border-radius: 12px; font-size: 14px; }
  .steps code { background: #0f1218; padding: 2px 6px; border-radius: 5px; color: #93c5fd; }
  main { max-width: 1120px; margin: 18px auto 60px; padding: 0 20px; }
  .ep-section h2 { margin: 28px 0 12px; padding-bottom: 8px; border-bottom: 2px solid #f59e0b; font-size: 18px; color: #fde68a; }
  .card { background: #181c24; border: 1px solid #2a3140; border-radius: 12px; padding: 16px; margin-bottom: 14px; transition: opacity 0.2s; }
  .card.is-done { opacity: 0.45; border-color: #16a34a; }
  .card-head { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 10px; align-items: center; margin-bottom: 8px; }
  .tag { display: inline-block; background: #dc2626; color: #fff; font-weight: 700; font-size: 13px; padding: 3px 10px; border-radius: 999px; margin-right: 10px; }
  .done-toggle { font-size: 13px; color: #86efac; cursor: pointer; user-select: none; }
  .dest { font-size: 12px; color: #94a3b8; background: #0f1218; padding: 3px 8px; border-radius: 6px; }
  .reason { margin: 6px 0 10px; font-size: 14px; color: #e2e8f0; }
  .refs-label { font-size: 12px; color: #93c5fd; margin-bottom: 6px; }
  .refs-grid { display: flex; flex-wrap: wrap; gap: 10px; margin-bottom: 12px; }
  .ref-chip { display: flex; align-items: center; gap: 8px; background: #10141c; border: 1px solid #2e3748; border-radius: 8px; padding: 6px 10px; font-size: 12px; font-weight: 600; color: #f8fafc; }
  .ref-chip img { width: 42px; height: 64px; object-fit: cover; border-radius: 5px; border: 1px solid #475569; }
  .missing-ref { font-size: 11px; color: #fbbf24; max-width: 140px; }
  .prompt-box { position: relative; background: #0d1017; border: 1px solid #273042; border-radius: 8px; padding: 12px 115px 12px 12px; }
  pre { margin: 0; white-space: pre-wrap; word-break: break-word; font-family: ui-monospace, Consolas, monospace; font-size: 12.5px; color: #e5e7eb; }
  .copy-btn { position: absolute; top: 10px; right: 10px; background: #2563eb; color: #fff; border: 0; border-radius: 7px; padding: 8px 12px; font-weight: 700; font-size: 12.5px; cursor: pointer; }
  .copy-btn:hover { background: #1d4ed8; }
  .copy-btn.copied { background: #16a34a; }
  .flow-link { background: #f59e0b; color: #111; text-decoration: none; font-weight: 800; padding: 8px 14px; border-radius: 8px; font-size: 13px; }
</style>
</head>
<body>
<header>
  <div>
    <h1>Google Flow — Còn ${pendingCount} Ảnh Đồng Bộ (Đã Xong ${doneCount}/50 · 9 Ảnh Mốc Mới)</h1>
    <div class="meta">Tiến độ: <strong id="progress">0 / ${pendingCount}</strong> · Chế độ: <strong>Hình ảnh · Nano Banana Pro · 9:16 · x1 (0 credits)</strong></div>
  </div>
  <a class="flow-link" href="https://flow.google.com/u/7/" target="_blank" rel="noreferrer">Mở Google Flow (/u/7/) ↗</a>
</header>
<div class="steps">
  <strong>Đã hoàn tất 16/50 ảnh đầu (Tập 1: 10/10 + Bìa Tập 1, Tập 2: 6/10 + Bìa Tập 2) cùng trọn bộ 9 ảnh mốc mới 100% đồng bộ!</strong><br/>
  1. Toàn bộ 9 ảnh mốc mới (<code>ref_cast_series01.jpg</code>, <code>ref_props_series01.jpg</code>, <code>ref_setA–G</code>) nằm gọn trong: <code>${esc(flowRefsDir)}</code>.<br/>
  2. Chọn chế độ <code>Hình ảnh</code> · <code>Nano Banana Pro</code> · <code>9:16</code> · <code>x1</code> → thêm đúng ảnh mốc trên từng thẻ → <strong>Copy Prompt</strong> → tải bản <code>1K</code> lưu vào đường dẫn đích bên dưới (hoặc nhắn tôi tiếp tục tạo tự động khi server ảnh hết bận).
</div>
<main>
  ${sections.join('\n')}
</main>
<script>
const KEY = 'cndv_series01_flow_img_remaining_v2';
const state = JSON.parse(localStorage.getItem(KEY) || '{}');
const total = ${pendingCount};
function refreshProgress() {
  let done = 0;
  document.querySelectorAll('[data-check]').forEach((cb) => {
    const k = cb.getAttribute('data-check');
    cb.checked = !!state[k];
    const card = cb.closest('.card');
    if (card) card.classList.toggle('is-done', cb.checked);
    if (cb.checked) done += 1;
  });
  document.getElementById('progress').textContent = done + ' / ' + total;
}
document.addEventListener('change', (e) => {
  const cb = e.target.closest('[data-check]');
  if (!cb) return;
  state[cb.getAttribute('data-check')] = cb.checked;
  localStorage.setItem(KEY, JSON.stringify(state));
  refreshProgress();
});
document.addEventListener('click', async (e) => {
  const btn = e.target.closest('[data-copy]');
  if (!btn) return;
  const el = document.getElementById(btn.getAttribute('data-copy'));
  if (!el) return;
  await navigator.clipboard.writeText(el.textContent || '');
  btn.textContent = 'Đã Copy ✓';
  btn.classList.add('copied');
  setTimeout(() => { btn.textContent = 'Copy Prompt'; btn.classList.remove('copied'); }, 1500);
});
refreshProgress();
</script>
</body>
</html>
`;

const outHtml = path.join(flowRoot, 'fix-images-google-flow.html');
fs.mkdirSync(flowRoot, {recursive: true});
fs.writeFileSync(outHtml, html, 'utf8');
console.log(`Done=${doneCount}/50 | Pending=${pendingCount} -> ${outHtml}`);
