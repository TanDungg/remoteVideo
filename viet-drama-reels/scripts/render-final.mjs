import {execFileSync} from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {resolveStorageRoot} from './lib/paths.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const projectRoot = path.resolve(__dirname, '..');

const args = process.argv.slice(2);
const epSlug = (args.find((a) => !a.startsWith('--')) ?? 'ep01').toLowerCase();
const allowStatic = args.includes('--allow-static');
const epPath = path.join(projectRoot, 'episodes', `${epSlug}.json`);
if (!fs.existsSync(epPath)) {
	console.error(`Episode not found: ${epPath}`);
	process.exit(1);
}

const probeDuration = (filePath) => {
	const out = execFileSync(
		'ffprobe',
		['-v', 'error', '-show_entries', 'format=duration', '-of', 'default=noprint_wrappers=1:nokey=1', filePath],
		{encoding: 'utf8'},
	).trim();
	return Number.parseFloat(out) || 0;
};

const brand = JSON.parse(fs.readFileSync(path.join(projectRoot, 'brand.config.json'), 'utf8'));
const ep = JSON.parse(fs.readFileSync(epPath, 'utf8'));
const missing = [];

const isFilmNative = ep.audioMode === 'film-native';

for (const beat of ep.beats ?? []) {
	const hasVideo = Boolean(beat.flowVideo && fs.existsSync(path.join(projectRoot, 'public', beat.flowVideo)));
	const hasImage = Boolean(beat.shotImage && fs.existsSync(path.join(projectRoot, 'public', beat.shotImage)));
	let beatTargetSec = beat.durationSec ?? 8;
	if (!isFilmNative) {
		const voiceMp3 = path.join(projectRoot, 'public', 'voiceover', epSlug, `${beat.id}.mp3`);
		const voiceSec = fs.existsSync(voiceMp3) ? probeDuration(voiceMp3) : (beat.durationSec ?? 8);
		beatTargetSec = voiceSec + 0.35;
	}
	const minClipSec = beatTargetSec * (isFilmNative ? 0.75 : 0.8);

	if (beat.sceneType === 'flow-video' || beat.sceneType === 'flow-3s') {
		if (!allowStatic && !hasVideo) {
			missing.push(`${beat.id} (missing flowVideo — pass --allow-static to render from shotImage)`);
		} else if (!allowStatic && hasVideo) {
			const videoAbs = path.join(projectRoot, 'public', beat.flowVideo);
			const clipDur = probeDuration(videoAbs);
			if (clipDur < minClipSec) {
				missing.push(`${beat.id} (TOO_SHORT: ${clipDur.toFixed(2)}s < ${minClipSec.toFixed(2)}s required for ${beatTargetSec.toFixed(2)}s beat)`);
			}
		}
	} else if (!hasVideo && !hasImage) {
		missing.push(`${beat.id} (missing shotImage/flowVideo)`);
	}
}

if (missing.length > 0) {
	console.error(`[BLOCKED] Missing visual assets for ${epSlug}:`);
	for (const m of missing) console.error(`  - ${m}`);
	process.exit(1);
}

const compositionId = `${epSlug.toUpperCase()}-${String(ep.episodeId || epSlug)}`;
const outDir = path.join(resolveStorageRoot(projectRoot, brand), ep.seriesId, 'Final', epSlug);
fs.mkdirSync(outDir, {recursive: true});
const rawOut = path.join(projectRoot, 'out', `${epSlug}-raw.mp4`);
const finalOut = path.join(outDir, `${epSlug}_reels.mp4`);
fs.mkdirSync(path.dirname(rawOut), {recursive: true});

execFileSync('bunx', ['remotion', 'render', compositionId, rawOut], {cwd: projectRoot, stdio: 'inherit'});
execFileSync(
	'ffmpeg',
	[
		'-y', '-i', rawOut,
		'-vf', 'eq=contrast=1.04:saturation=1.08:brightness=0.005:gamma=0.98,format=yuv420p',
		'-c:v', 'libx264', '-crf', '18',
		'-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709',
		'-af', 'loudnorm=I=-16:TP=-1.5:LRA=11',
		'-c:a', 'aac', '-b:a', '192k', '-ar', '48000',
		'-movflags', '+faststart', '-map_metadata', '-1',
		finalOut,
	],
	{stdio: 'inherit'},
);

const postInfo = [
	`# ${ep.seriesId} — ${ep.coverTopLine}: ${ep.coverMainLine}`,
	'',
	'## Facebook Reels (Copy & Dán)',
	'```text',
	ep.fbCaption,
	'```',
	'',
	'## YouTube Shorts — Title',
	'```text',
	ep.ytTitle,
	'```',
	'',
	'## YouTube Shorts — Description & Tags',
	'```text',
	ep.fbCaption,
	'',
	`Tags: ${ep.ytTags.join(', ')}`,
	'```',
	'',
].join('\n');
fs.writeFileSync(path.join(outDir, 'POST_CAPTION.md'), postInfo, 'utf8');
console.log(`[DONE] Rendered 9:16 Reels/Shorts -> ${finalOut}`);
