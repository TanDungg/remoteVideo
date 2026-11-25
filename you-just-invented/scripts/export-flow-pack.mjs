import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const projectRoot = path.resolve(__dirname, '..');

const args = process.argv.slice(2);
const epSlug = (args.find((a) => !a.startsWith('--')) ?? 'ep002').toLowerCase();
const epPath = path.join(projectRoot, 'episodes', `${epSlug}.json`);
if (!fs.existsSync(epPath)) {
	console.error(`Episode not found: ${epPath}`);
	process.exit(1);
}

const ep = JSON.parse(fs.readFileSync(epPath, 'utf8'));
const outDir = path.join('D:\\Làm Youtube\\You Just Invented\\Flow', epSlug);
fs.mkdirSync(path.join(outDir, 'clips'), {recursive: true});

const prompts = [];
const mdLines = [
	`# ${ep.title} (${epSlug.toUpperCase()}) — Google Flow Omni 1.2 Pack`,
	'',
	`- **Model khuyên dùng**: \`${ep.flowModel || 'Omni 1.2'}\``,
	`- **Aspect Ratio**: \`9:16\` (Portrait)`,
	`- **Mỗi beat**: Tải ảnh \`NN_beat-NN.jpg\` vào mục Start Frame trong Flow, chọn thời lượng \`3s–15s\` đúng theo cột Duration bên dưới.`,
	`- **Thư mục lưu clip Flow**: \`D:\\Làm Youtube\\You Just Invented\\Flow\\${epSlug}\\clips\\NN_beat-NN.mp4\``,
	'',
	'| # | Beat | Duration (Omni 1.2) | Keyframe File | Flow Video Output |',
	'|---|------|---------------------|---------------|-------------------|',
];

ep.beats.forEach((beat, idx) => {
	const pad = String(idx + 1).padStart(2, '0');
	const imgName = `${pad}_${beat.id}.jpg`;
	const srcImg = beat.shotImage ? path.join(projectRoot, 'public', beat.shotImage) : path.join(projectRoot, 'public', 'shots', epSlug, imgName);
	const dstImg = path.join(outDir, imgName);
	if (fs.existsSync(srcImg)) {
		fs.copyFileSync(srcImg, dstImg);
	}
	const dur = Math.min(15, Math.max(3, Math.round(beat.durationSec || 8)));
	prompts.push({
		index: idx + 1,
		beatId: beat.id,
		label: beat.label,
		model: ep.flowModel || 'Omni 1.2',
		aspectRatio: '9:16',
		durationSec: dur,
		startFrameFile: imgName,
		outputClipFile: `clips/${pad}_${beat.id}.mp4`,
		flowPrompt: beat.flowPrompt || beat.narration,
	});
	mdLines.push(`| ${pad} | ${beat.label} | **${dur}s** | \`${imgName}\` | \`clips/${pad}_${beat.id}.mp4\` |`);
});

mdLines.push('', '## Chi tiết prompt cho từng beat');
for (const p of prompts) {
	mdLines.push(
		'',
		`### ${String(p.index).padStart(2, '0')}. ${p.beatId} — ${p.label} (\`${p.durationSec}s\` · \`${p.model}\`)`,
		`- **Start Frame**: \`${p.startFrameFile}\``,
		`- **Flow Prompt**:`,
		'```text',
		p.flowPrompt,
		'```',
	);
}

fs.writeFileSync(path.join(outDir, 'flow-prompts.json'), JSON.stringify(prompts, null, 2) + '\n', 'utf8');
fs.writeFileSync(path.join(outDir, `FLOW_PROMPTS_${epSlug.toUpperCase()}.md`), mdLines.join('\n') + '\n', 'utf8');
console.log(`Exported Flow Omni 1.2 pack (${prompts.length} beats) -> ${outDir}`);
