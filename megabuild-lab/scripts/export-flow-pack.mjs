import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {resolveStorageRoot} from './lib/paths.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const projectRoot = path.resolve(__dirname, '..');

const args = process.argv.slice(2);
const epSlug = (args.find((a) => !a.startsWith('--')) ?? 'ep001').toLowerCase();
const epPath = path.join(projectRoot, 'episodes', `${epSlug}.json`);
if (!fs.existsSync(epPath)) {
	console.error(`Episode not found: ${epPath}`);
	process.exit(1);
}

const brand = JSON.parse(fs.readFileSync(path.join(projectRoot, 'brand.config.json'), 'utf8'));
const ep = JSON.parse(fs.readFileSync(epPath, 'utf8'));
const outDir = path.join(resolveStorageRoot(projectRoot, brand), 'Flow', epSlug);
const clipsDir = path.join(outDir, 'clips');
fs.mkdirSync(clipsDir, {recursive: true});

const escHtml = (s) =>
	String(s)
		.replace(/&/g, '&amp;')
		.replace(/</g, '&lt;')
		.replace(/>/g, '&gt;')
		.replace(/"/g, '&quot;');

const prompts = [];
const aspect = ep.aspectRatio || '16:9';
const model = ep.flowModel || 'Omni 1.2 Flash';

ep.beats.forEach((beat, idx) => {
	const pad = String(idx + 1).padStart(2, '0');
	const imgName = beat.shotImage ? path.basename(beat.shotImage) : `${pad}_${beat.id}.jpg`;
	const srcImg = beat.shotImage
		? path.join(projectRoot, 'public', beat.shotImage)
		: path.join(projectRoot, 'public', 'shots', epSlug, imgName);
	const dstImg = path.join(outDir, imgName);
	if (fs.existsSync(srcImg)) {
		fs.copyFileSync(srcImg, dstImg);
	}
	const dur = Math.min(15, Math.max(3, Math.round(beat.durationSec || 15)));
	const clipName = `${pad}_${beat.id}`;
	const clipDone = fs.existsSync(path.join(clipsDir, `${clipName}.mp4`));
	prompts.push({
		index: idx + 1,
		pad,
		beatId: beat.id,
		clipName,
		clipDone,
		label: beat.label,
		model,
		aspectRatio: aspect,
		durationSec: dur,
		startFrameFile: imgName,
		outputClipFile: `clips/${clipName}.mp4`,
		flowPrompt: beat.flowPrompt || beat.narration,
	});
});

const pending = prompts.filter((p) => !p.clipDone);
const splitAt = Math.ceil(pending.length / 2);

const mdLines = [
	`# ${epSlug.toUpperCase()} — BẢNG COPY NHANH CHO GOOGLE FLOW`,
	'',
	`Cài đặt Flow:  Video  |  Khung hình  |  ${aspect}  |  ${model}  |  720p  |  15 giây  |  x1`,
	`Tổng tiến độ:  ${prompts.length - pending.length}/${prompts.length} clip đã xong — còn ${pending.length} clip bên dưới.`,
	`Mẹo copy nhanh: Click đúp/ba lần vào dòng Prompt để bôi chọn trọn 1 dòng, HOẶC mở file copy-prompts.html để bấm nút Copy 1 click!`,
	'',
];

pending.forEach((p, idx) => {
	if (idx === 0) {
		const endPad = pending[Math.min(splitAt, pending.length) - 1]?.pad ?? p.pad;
		mdLines.push(
			'====================================================================',
			`  TAB 1 — /u/7/ (tatky.cntt@gmail.com) — LÀM ${Math.min(splitAt, pending.length)} CLIP (${p.pad} -> ${endPad})`,
			'====================================================================',
			'',
		);
	} else if (idx === splitAt) {
		const endPad = pending[pending.length - 1]?.pad ?? p.pad;
		mdLines.push(
			'====================================================================',
			`  TAB 2 — /u/6/ (liuliu230698@gmail.com) — LÀM ${pending.length - splitAt} CLIP (${p.pad} -> ${endPad})`,
			'====================================================================',
			'',
		);
	}
	mdLines.push(
		'--------------------------------------------------------------------',
		`[${p.pad}]  ẢNH CHỌN:  ${p.startFrameFile}`,
		`     ĐỔI TÊN:   ${p.clipName}`,
		'--------------------------------------------------------------------',
		p.flowPrompt,
		'',
	);
});

const htmlCards = pending
	.map((p, idx) => {
		const isTab1 = idx < splitAt;
		const tabLabel = isTab1 ? 'TAB 1 · /u/7/ (tatky)' : 'TAB 2 · /u/6/ (liuliu)';
		const tabCls = isTab1 ? 't1' : 't2';
		return `<div class="card" id="c-${p.pad}">
  <div class="top">
    <label class="chk"><input type="checkbox" onchange="toggleDone('${p.pad}', this.checked)"><span class="num">#${p.pad}</span></label>
    <span class="badge ${tabCls}">${tabLabel}</span>
    <span class="imgname">${escHtml(p.startFrameFile)}</span>
  </div>
  <div class="prompt">${escHtml(p.flowPrompt)}</div>
  <div class="btns">
    <button class="btn p" data-copy="${escHtml(p.flowPrompt)}" onclick="copyBtn(this)">Copy Prompt</button>
    <button class="btn n" data-copy="${escHtml(p.clipName)}" onclick="copyBtn(this)">Copy Tên Clip: ${escHtml(p.clipName)}</button>
    <button class="btn i" data-copy="${escHtml(p.startFrameFile)}" onclick="copyBtn(this)">Copy Tên Ảnh</button>
  </div>
</div>`;
	})
	.join('\n');

const htmlDoc = `<!doctype html>
<html lang="vi">
<head>
<meta charset="utf-8">
<title>${epSlug.toUpperCase()} — Flow 1-Click Copy</title>
<style>
  body{font-family:Segoe UI,system-ui,sans-serif;background:#0b1120;color:#e2e8f0;margin:0;padding:24px;max-width:960px;margin-inline:auto;}
  h1{margin:0 0 6px;font-size:22px;color:#38bdf8;}
  .sub{color:#94a3b8;margin-bottom:20px;font-size:14px;}
  .card{background:#111827;border:1px solid #1f2937;border-radius:14px;padding:16px 18px;margin-bottom:14px;transition:.15s;}
  .card.done{opacity:.42;border-color:#10b981;}
  .top{display:flex;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:10px;}
  .chk{display:flex;align-items:center;gap:6px;cursor:pointer;}
  .num{font-weight:800;font-size:18px;color:#facc15;}
  .badge{font-size:12px;font-weight:700;padding:3px 10px;border-radius:999px;}
  .t1{background:#0284c733;color:#38bdf8;}
  .t2{background:#9333ea33;color:#c084fc;}
  .imgname{font-family:Consolas,monospace;font-size:14px;color:#a7f3d0;background:#064e3b66;padding:3px 10px;border-radius:8px;}
  .prompt{background:#0f172a;border:1px solid #334155;border-radius:10px;padding:12px 14px;font-size:15px;line-height:1.5;color:#f8fafc;margin-bottom:12px;user-select:all;}
  .btns{display:flex;gap:10px;flex-wrap:wrap;}
  .btn{border:0;border-radius:9px;padding:9px 14px;font-size:13px;font-weight:700;cursor:pointer;color:#0f172a;}
  .btn.p{background:#38bdf8;}
  .btn.n{background:#facc15;}
  .btn.i{background:#cbd5e1;}
  .btn.ok{background:#22c55e!important;color:#052e16!important;}
</style>
</head>
<body>
  <h1>${epSlug.toUpperCase()} — Bảng Copy 1-Click cho Google Flow</h1>
  <div class="sub">Cài đặt: <b>Video · Khung hình · ${aspect} · ${model} · 720p · 15 giây · x1</b> &nbsp;|&nbsp; Đã xong ${prompts.length - pending.length}/${prompts.length} clip, còn ${pending.length} clip bên dưới.</div>
  ${htmlCards}
  <script>
    function copyBtn(btn){
      navigator.clipboard.writeText(btn.getAttribute('data-copy') || '');
      const old = btn.textContent;
      btn.textContent = '✓ Đã copy!';
      btn.classList.add('ok');
      setTimeout(() => { btn.textContent = old; btn.classList.remove('ok'); }, 1100);
    }
    function toggleDone(pad, checked){
      document.getElementById('c-' + pad)?.classList.toggle('done', checked);
    }
  </script>
</body>
</html>
`;

fs.writeFileSync(path.join(outDir, 'flow-prompts.json'), JSON.stringify(prompts, null, 2) + '\n', 'utf8');
fs.writeFileSync(path.join(outDir, `FLOW_PROMPTS_${epSlug.toUpperCase()}.md`), mdLines.join('\n') + '\n', 'utf8');
fs.writeFileSync(path.join(outDir, 'copy-prompts.html'), htmlDoc, 'utf8');
console.log(`Exported clean Flow pack (${pending.length} pending / ${prompts.length} total) -> ${outDir}`);
