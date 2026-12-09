import {execFileSync} from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {resolveStorageRoot} from './lib/paths.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const projectRoot = path.resolve(__dirname, '..');

const seriesId = process.argv[2] ?? 'Series01';
const brand = JSON.parse(fs.readFileSync(path.join(projectRoot, 'brand.config.json'), 'utf8'));
const finalBase = path.join(resolveStorageRoot(projectRoot, brand), seriesId, 'Final');
if (!fs.existsSync(finalBase)) {
	console.error(`Series folder not found: ${finalBase}`);
	process.exit(1);
}

const epDirs = fs
	.readdirSync(finalBase)
	.filter((d) => /^ep\d+$/i.test(d) && fs.statSync(path.join(finalBase, d)).isDirectory())
	.sort();

const videos = epDirs
	.map((d) => path.join(finalBase, d, `${d}_reels.mp4`))
	.filter((p) => fs.existsSync(p));

if (videos.length < 2) {
	console.error(`Need at least 2 rendered episodes in ${finalBase} (found ${videos.length}).`);
	process.exit(1);
}

const listPath = path.join(finalBase, 'concat_list.txt');
const outPath = path.join(finalBase, `${seriesId.toLowerCase()}_full_youtube.mp4`);
fs.writeFileSync(listPath, videos.map((v) => `file '${v.replace(/'/g, "'\\''")}'`).join('\n'), 'utf8');
execFileSync('ffmpeg', ['-y', '-f', 'concat', '-safe', '0', '-i', listPath, '-c', 'copy', '-movflags', '+faststart', outPath], {
	stdio: 'inherit',
});
fs.unlinkSync(listPath);
console.log(`[DONE] Concatenated ${videos.length} episodes -> ${outPath}`);
