import {execFileSync} from 'node:child_process';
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

const episode = JSON.parse(fs.readFileSync(epPath, 'utf8'));
const isDocumentary = episode.format === 'documentary' || episode.aspectRatio === '16:9';
const missing = [];
for (const beat of episode.beats ?? []) {
	if (isDocumentary) {
		const hasVideo = Boolean(beat.flowVideo && fs.existsSync(path.join(projectRoot, 'public', beat.flowVideo)));
		const hasImage = Boolean(beat.shotImage && fs.existsSync(path.join(projectRoot, 'public', beat.shotImage)));
		const hasDiagram = Boolean(beat.diagramType && beat.diagramType !== 'none');
		if (!hasVideo && !hasImage && !hasDiagram) {
			missing.push(`${beat.id} (needs flowVideo, shotImage, or animated diagramType)`);
		}
		continue;
	}
	if (!beat.flowVideo) {
		missing.push(`${beat.id} (missing flowVideo — run Google Flow Omni 1.2 first)`);
		continue;
	}
	const fullClip = path.join(projectRoot, 'public', beat.flowVideo);
	if (!fs.existsSync(fullClip)) {
		missing.push(`${beat.id} (file not found: ${fullClip})`);
	}
}

if (missing.length > 0) {
	console.error(`[BLOCKED] Refusing to render ${epSlug}. Missing visual assets:`);
	for (const m of missing) console.error(`  - ${m}`);
	process.exit(1);
}

const brand = JSON.parse(fs.readFileSync(path.join(projectRoot, 'brand.config.json'), 'utf8'));
const compositionId = `${epSlug.toUpperCase()}-${String(episode.episodeId || epSlug)}`;
const outDir = path.join(resolveStorageRoot(projectRoot, brand), 'Final', epSlug);
fs.mkdirSync(outDir, {recursive: true});
const rawOut = path.join(projectRoot, 'out', `${epSlug}-raw.mp4`);
const finalOut = path.join(outDir, isDocumentary ? `${epSlug}-final.mp4` : `${epSlug}-final-us.mp4`);
fs.mkdirSync(path.dirname(rawOut), {recursive: true});

execFileSync('bunx', ['remotion', 'render', compositionId, rawOut], {cwd: projectRoot, stdio: 'inherit'});
const ffmpegArgs = isDocumentary
	? [
			'-y', '-i', rawOut,
			'-vf', 'eq=contrast=1.04:saturation=1.12:brightness=0.005:gamma=0.98,format=yuv420p',
			'-c:v', 'libx264', '-crf', '18', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709',
			'-af', 'loudnorm=I=-16:TP=-1.5:LRA=11',
			'-c:a', 'aac', '-b:a', '192k', '-ar', '48000',
			'-movflags', '+faststart', '-map_metadata', '-1',
			finalOut,
		]
	: ['-y', '-i', rawOut, '-c:v', 'copy', '-af', 'loudnorm=I=-16:TP=-1.5:LRA=11', '-c:a', 'aac', '-b:a', '192k', '-ar', '48000', finalOut];
execFileSync('ffmpeg', ffmpegArgs, {stdio: 'inherit'});
console.log(`[DONE] Rendered ${isDocumentary ? '16:9 Documentary' : '100%-video Short'} -> ${finalOut}`);
