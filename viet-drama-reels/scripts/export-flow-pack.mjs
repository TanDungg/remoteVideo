import {execFileSync} from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {resolveStorageRoot} from './lib/paths.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const projectRoot = path.resolve(__dirname, '..');

const epSlug = (process.argv[2] ?? 'ep01').toLowerCase();
const epPath = path.join(projectRoot, 'episodes', `${epSlug}.json`);
if (!fs.existsSync(epPath)) {
	console.error(`Episode not found: ${epPath}`);
	process.exit(1);
}

const brand = JSON.parse(fs.readFileSync(path.join(projectRoot, 'brand.config.json'), 'utf8'));
const ep = JSON.parse(fs.readFileSync(epPath, 'utf8'));
const storageRoot = resolveStorageRoot(projectRoot, brand);
const outDir = path.join(storageRoot, ep.seriesId, 'Flow', epSlug);
const clipsDir = path.join(outDir, 'clips');
fs.mkdirSync(clipsDir, {recursive: true});

const escHtml = (s) =>
	String(s)
		.replace(/&/g, '&amp;')
		.replace(/</g, '&lt;')
		.replace(/>/g, '&gt;')
		.replace(/"/g, '&quot;');

const clipFiles = fs.existsSync(clipsDir) ? fs.readdirSync(clipsDir) : [];

const findExistingClip = (pad, beatId) => {
	const exact = path.join(clipsDir, `${pad}_${beatId}.mp4`);
	if (fs.existsSync(exact)) return exact;
	const re = new RegExp(`^${pad}_${beatId}(?:\\s*\\(\\d+\\))?\\.mp4$`, 'i');
	const matched = clipFiles.find((f) => re.test(f));
	return matched ? path.join(clipsDir, matched) : null;
};

const probeMediaSec = (filePath) => {
	try {
		const out = execFileSync(
			'ffprobe',
			['-v', 'error', '-show_entries', 'format=duration', '-of', 'default=noprint_wrappers=1:nokey=1', filePath],
			{encoding: 'utf8'},
		).trim();
		const sec = Number.parseFloat(out);
		return Number.isFinite(sec) ? Math.round(sec * 10) / 10 : null;
	} catch {
		return null;
	}
};

const isFilmNative = ep.audioMode === 'film-native';
const prompts = [];
const model = ep.flowModel || 'Omni 1.2 Flash';

ep.beats.forEach((beat, idx) => {
	if (beat.sceneType !== 'flow-video' && beat.sceneType !== 'flow-3s') return;
	const pad = String(idx + 1).padStart(2, '0');
	const imgName = beat.shotImage ? path.basename(beat.shotImage) : `${pad}_${beat.id}.jpg`;
	const srcImg = beat.shotImage
		? path.join(projectRoot, 'public', beat.shotImage)
		: path.join(projectRoot, 'public', 'shots', epSlug, imgName);
	const dstImg = path.join(outDir, imgName);
	if (fs.existsSync(srcImg)) {
		fs.copyFileSync(srcImg, dstImg);
	}
	const endImgName = beat.endImage ? path.basename(beat.endImage) : null;
	if (endImgName) {
		const srcEnd = path.join(projectRoot, 'public', beat.endImage);
		const dstEnd = path.join(outDir, endImgName);
		if (fs.existsSync(srcEnd)) {
			fs.copyFileSync(srcEnd, dstEnd);
		}
	}
	const targetFlowSec = beat.durationSec || 8;
	const minClipSec = Math.round(targetFlowSec * (isFilmNative ? 0.75 : 0.8) * 10) / 10;

	const clipName = `${pad}_${beat.id}`;
	const existingClip = findExistingClip(pad, beat.id);
	const existingDurSec = existingClip ? probeMediaSec(existingClip) : null;
	const isTooShort = existingClip !== null && existingDurSec !== null && existingDurSec < minClipSec;
	const clipDone = Boolean(existingClip && existingDurSec !== null && existingDurSec >= minClipSec);

	const dialogueDisplay = isFilmNative
		? beat.dialogueLine
			? `${beat.dialogueSpeaker ? `${beat.dialogueSpeaker}: ` : ''}"${beat.dialogueLine}"`
			: '(Cảnh phim im lặng · Chỉ giữ tiếng động hiện trường thật)'
		: beat.narration;

	prompts.push({
		index: prompts.length + 1,
		beatNumber: idx + 1,
		pad,
		beatId: beat.id,
		clipName,
		clipDone,
		isTooShort,
		existingDurSec,
		minClipSec,
		hasDialogue: Boolean(beat.dialogueLine),
		dialogueSpeaker: beat.dialogueSpeaker ?? null,
		dialogueDisplay,
		model,
		aspectRatio: ep.aspectRatio || '9:16',
		durationSec: targetFlowSec,
		startFrameFile: imgName,
		endFrameFile: endImgName,
		outputClipFile: `clips/${clipName}.mp4`,
		flowPrompt: beat.flowPrompt || beat.imagePrompt || beat.narration,
	});
});

const pending = prompts.filter((p) => !p.clipDone);
const completed = prompts.filter((p) => p.clipDone);
const cleanTitle = `${ep.coverTopLine}: ${String(ep.coverMainLine || '').replace(/\s*\n\s*/g, ' ')}`;

const mdLines = [
	`# ${epSlug.toUpperCase()} — ${cleanTitle} — PHIM NGẮN ĐỐI THOẠI TRỰC TIẾP (GOOGLE FLOW)`,
	'',
	`- **Định dạng:** Phim ngắn có **nhân vật tự thoại tiếng Việt + tiếng động hiện trường thật** (tắt nhạc nền trong Flow để Remotion ghép nhạc nền liền mạch).`,
	`- **Cài đặt Flow chuẩn:** \`Video · Khung hình · ${ep.aspectRatio || '9:16'} · ${model} · 720p · 8 giây · x1\``,
	`- **Thư mục lưu file tải về:** \`${clipsDir}\``,
	`- **Tiến độ đạt chuẩn QC:** **${completed.length}/${prompts.length} clip**, còn **${pending.length} clip cần tạo**.`,
	`- Mở file \`copy-prompts.html\` trong trình duyệt để bấm Copy 1 click + xem trước ảnh đầu cảnh.`,
	'',
	'## Các cảnh phim cần tạo',
	'',
];

pending.forEach((p) => {
	const warn = p.isTooShort ? ` (Cảnh báo: Clip cũ ${p.existingDurSec}s quá ngắn — cần tạo mới ${p.durationSec}s)` : '';
	mdLines.push(
		'--------------------------------------------------------------------',
		`[${p.pad}] ẢNH CHỌN: ${p.startFrameFile}  ->  ĐỔI TÊN: ${p.clipName}.mp4  |  THỜI LƯỢNG: ${p.durationSec} giây${warn}`,
		`Thoại / Âm thanh cảnh ${p.pad}: ${p.dialogueDisplay}`,
		'--------------------------------------------------------------------',
		p.flowPrompt,
		'',
	);
});

if (completed.length > 0) {
	mdLines.push('', '## Các cảnh đã đạt chuẩn QC trong clips/', '');
	completed.forEach((p) => {
		const durNote = p.existingDurSec !== null ? ` (${p.existingDurSec}s)` : '';
		mdLines.push(`- [${p.pad}] \`${p.outputClipFile}\`${durNote} — ${p.startFrameFile}`);
	});
}

const renderCard = (p, isCompleted) => {
	const warnHtml = p.isTooShort
		? `<div class="warn">⚠ Clip cũ (${p.existingDurSec}s) dưới mức tối thiểu ${p.minClipSec}s — cần tạo mới ${p.durationSec}s</div>`
		: '';
	const kindBadge = p.hasDialogue
		? `<span class="voiceTag">Có thoại · ${escHtml(p.dialogueSpeaker || 'Nhân vật')}</span>`
		: `<span class="foleyTag">Cảnh điện ảnh · Tiếng động thật</span>`;
	const endThumbHtml = p.endFrameFile
		? `<div class="thumb-col"><img class="thumb" src="${escHtml(p.endFrameFile)}" alt="${escHtml(p.endFrameFile)}"><span class="thumb-cap">KẾT THÚC</span></div>`
		: '';
	const endBtnHtml = p.endFrameFile
		? `<button class="btn i" data-copy="${escHtml(p.endFrameFile)}" onclick="copyBtn(this)">Copy Ảnh Kết Thúc</button>`
		: '';
	return `<div class="card${isCompleted ? ' ready' : ''}" id="c-${p.pad}">
  <div class="thumbs">
    <div class="thumb-col"><img class="thumb" src="${escHtml(p.startFrameFile)}" alt="${escHtml(p.startFrameFile)}"><span class="thumb-cap">BẮT ĐẦU</span></div>
    ${endThumbHtml}
  </div>
  <div class="body">
    <div class="top">
      <label class="chk"><input type="checkbox" ${isCompleted ? 'checked' : ''} onchange="toggleDone('${p.pad}', this.checked)"><span class="num">#${p.pad}</span></label>
      <span class="badge ${isCompleted ? 'doneBadge' : 'todoBadge'}">${isCompleted ? `Đạt chuẩn (${p.existingDurSec ?? '?'}s)` : `Cần tạo (${p.durationSec} giây)`}</span>
      ${kindBadge}
      <span class="imgname">Bắt đầu: ${escHtml(p.startFrameFile)}${p.endFrameFile ? ` · Kết thúc: ${escHtml(p.endFrameFile)}` : ''} → <b>${escHtml(p.clipName)}.mp4</b></span>
    </div>
    ${warnHtml}
    <div class="dialogue">${escHtml(p.dialogueDisplay)}</div>
    <div class="prompt">${escHtml(p.flowPrompt)}</div>
    <div class="btns">
      <button class="btn p" data-copy="${escHtml(p.flowPrompt)}" onclick="copyBtn(this)">Copy Prompt</button>
      <button class="btn n" data-copy="${escHtml(p.clipName)}" onclick="copyBtn(this)">Copy Tên Clip: ${escHtml(p.clipName)}</button>
      <button class="btn i" data-copy="${escHtml(p.startFrameFile)}" onclick="copyBtn(this)">Copy Ảnh Bắt Đầu</button>
      ${endBtnHtml}
    </div>
  </div>
</div>`;
};

const pendingHtml = pending.map((p) => renderCard(p, false)).join('\n');
const completedHtml = completed.map((p) => renderCard(p, true)).join('\n');

const html = `<!doctype html>
<html lang="vi">
<head>
<meta charset="utf-8">
<title>${epSlug.toUpperCase()} — Chuyện Nhà Đèn Vàng · Phim Ngắn Flow Pack</title>
<style>
  body { font-family: system-ui, -apple-system, sans-serif; background: #0d1117; color: #e6edf3; margin: 0; padding: 24px; max-width: 1080px; margin-inline: auto; }
  h1 { margin: 0 0 8px; font-size: 22px; color: #ffd95a; }
  h2 { font-size: 16px; color: #f5efe3; margin: 22px 0 12px; }
  .meta { color: #b6c2cf; font-size: 14px; line-height: 1.65; background: #161b22; border: 1px solid #30363d; border-radius: 10px; padding: 12px 16px; margin-bottom: 18px; }
  .meta code { color: #ffd95a; background: #0d1117; padding: 2px 6px; border-radius: 5px; }
  .card { display: flex; gap: 16px; background: #161b22; border: 1px solid #30363d; border-radius: 12px; padding: 14px; margin-bottom: 14px; align-items: flex-start; }
  .card.done { opacity: 0.42; }
  .card.ready { border-color: #23863666; }
  .thumbs { display: flex; gap: 8px; flex-shrink: 0; }
  .thumb-col { display: flex; flex-direction: column; align-items: center; gap: 4px; }
  .thumb-cap { font-size: 11px; font-weight: 700; color: #ffd95a; letter-spacing: 0.06em; }
  .thumb { width: 96px; height: 170px; object-fit: cover; border-radius: 8px; border: 1px solid #30363d; flex-shrink: 0; background: #000; }
  .body { flex: 1; min-width: 0; }
  .top { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; margin-bottom: 8px; }
  .chk { display: inline-flex; align-items: center; gap: 6px; cursor: pointer; }
  .num { font-weight: 800; font-size: 16px; color: #ffffff; }
  .badge { font-size: 12px; font-weight: 700; padding: 3px 9px; border-radius: 999px; }
  .todoBadge { background: #9e6a0333; color: #ffd95a; border: 1px solid #ffd95a66; }
  .doneBadge { background: #23863633; color: #7ee787; border: 1px solid #23863688; }
  .voiceTag { font-size: 12px; font-weight: 600; color: #ff9f89; background: #da363322; border: 1px solid #f8514966; padding: 2px 9px; border-radius: 999px; }
  .foleyTag { font-size: 12px; font-weight: 600; color: #79c0ff; background: #1f6feb22; border: 1px solid #1f6feb55; padding: 2px 9px; border-radius: 999px; }
  .warn { font-size: 12px; color: #ff7b72; background: #da363322; border: 1px solid #f8514955; padding: 6px 10px; border-radius: 6px; margin-bottom: 8px; }
  .imgname { font-family: ui-monospace, Consolas, monospace; font-size: 13px; color: #e3b341; }
  .dialogue { font-size: 14px; font-weight: 600; color: #fff4d2; margin-bottom: 8px; }
  .prompt { background: #0d1117; border: 1px solid #21262d; border-radius: 8px; padding: 10px 12px; font-size: 13.5px; line-height: 1.5; color: #d8e1eb; margin-bottom: 10px; }
  .btns { display: flex; gap: 8px; flex-wrap: wrap; }
  .btn { border: none; border-radius: 6px; padding: 8px 12px; font-size: 13px; font-weight: 600; cursor: pointer; }
  .btn.p { background: #238636; color: #fff; }
  .btn.n { background: #1f6feb; color: #fff; }
  .btn.i { background: #30363d; color: #e6edf3; }
  .btn.ok { background: #ffd95a; color: #0d1117; }
  details { margin-top: 20px; background: #12171e; border: 1px solid #30363d; border-radius: 10px; padding: 12px 14px; }
  summary { cursor: pointer; font-weight: 700; color: #7ee787; font-size: 15px; }
</style>
</head>
<body>
  <h1>${epSlug.toUpperCase()} — ${escHtml(cleanTitle)}</h1>
  <div class="meta">
    <div><b>Định dạng:</b> <b>Phim ngắn thuần điện ảnh — KHÔNG chèn chữ/title/watermark đè lên video</b> (nhân vật tự thoại tiếng Việt đúng khẩu hình + tiếng động hiện trường thật, chạy tốc độ gốc <code>1.0x</code>).</div>
    <div><b>Cài đặt Google Flow BẮT BUỘC:</b> <code>Video · Khung hình → Bắt đầu · ${escHtml(ep.aspectRatio || '9:16')} · Veo 3.1 - Fast · 720p · 8 giây · x1</code></div>
    <div style="color:#ff8b82;font-weight:700;margin-top:6px;">⚠️ QUAN TRỌNG: Phải chọn tab <code>Khung hình</code> rồi gắn ảnh vào ô <code>Bắt đầu</code> (TUYỆT ĐỐI KHÔNG gắn vào <code>Thành phần</code> — gắn vào Thành phần sẽ bị Flow tự đổi bối cảnh/mặt nhân vật khác hoàn toàn ảnh gốc!).</div>
    <div style="margin-top:6px;"><b>Lưu tất cả clip tải về vào thư mục:</b> <code>${escHtml(clipsDir)}</code></div>
    <div><b>Tiến độ đạt chuẩn QC:</b> <b>${completed.length}/${prompts.length}</b> clip đạt chuẩn · còn <b>${pending.length}</b> clip cần tạo.</div>
  </div>
  <h2>Các cảnh phim cần tạo (${pending.length})</h2>
  ${pendingHtml || '<p>Đã đủ 100% cảnh phim đạt chuẩn QC cho tập này!</p>'}
  ${
		completed.length > 0
			? `<details><summary>Các cảnh đã đạt chuẩn (${completed.length} clip)</summary><div style="margin-top:12px;">${completedHtml}</div></details>`
			: ''
	}
<script>
function copyBtn(el) {
  navigator.clipboard.writeText(el.dataset.copy);
  const old = el.textContent;
  el.classList.add('ok');
  el.textContent = '✓ Đã Copy!';
  setTimeout(() => { el.classList.remove('ok'); el.textContent = old; }, 1100);
}
function toggleDone(pad, checked) {
  document.getElementById('c-' + pad).classList.toggle('done', checked);
}
</script>
</body>
</html>`;

fs.writeFileSync(path.join(outDir, `FLOW_PROMPTS_${epSlug.toUpperCase()}.md`), `${mdLines.join('\n')}\n`, 'utf8');
fs.writeFileSync(path.join(outDir, 'copy-prompts.html'), html, 'utf8');
fs.writeFileSync(
	path.join(outDir, 'flow-prompts.json'),
	`${JSON.stringify({episode: epSlug, audioMode: ep.audioMode, title: cleanTitle, model, aspectRatio: ep.aspectRatio || '9:16', clips: prompts}, null, 2)}\n`,
	'utf8',
);
console.log(`Exported ${prompts.length} film-native Flow prompts (${pending.length} pending) -> ${outDir}`);
