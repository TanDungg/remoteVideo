import {execFileSync} from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {resolveStorageRoot} from './lib/paths.mjs';
import {syncEpisodes} from './sync-episodes.mjs';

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
const srcDir = path.join(resolveStorageRoot(projectRoot, brand), ep.seriesId, 'Flow', epSlug, 'clips');
const dstDir = path.join(projectRoot, 'public', 'flow', epSlug);
fs.mkdirSync(dstDir, {recursive: true});

let synced = 0;
let totalFlow = 0;

const existingFiles = fs.existsSync(srcDir) ? fs.readdirSync(srcDir) : [];

const probeFileDuration = (filePath) => {
	const out = execFileSync(
		'ffprobe',
		['-v', 'error', '-show_entries', 'format=duration', '-of', 'default=noprint_wrappers=1:nokey=1', filePath],
		{encoding: 'utf8'},
	).trim();
	return Number.parseFloat(out);
};

const findMatchingClip = (pad, beatId) => {
	const exact = path.join(srcDir, `${pad}_${beatId}.mp4`);
	if (fs.existsSync(exact)) return exact;
	const re = new RegExp(`^${pad}_${beatId}(?:\\s*\\(\\d+\\))?\\.mp4$`, 'i');
	const matched = existingFiles.find((f) => re.test(f));
	return matched ? path.join(srcDir, matched) : null;
};

const hasAudioStream = (filePath) => {
	try {
		const out = execFileSync(
			'ffprobe',
			['-v', 'error', '-select_streams', 'a:0', '-show_entries', 'stream=codec_type', '-of', 'default=noprint_wrappers=1:nokey=1', filePath],
			{encoding: 'utf8'},
		).trim();
		return out === 'audio';
	} catch {
		return false;
	}
};

const isFilmNative = ep.audioMode === 'film-native';

ep.beats.forEach((beat, idx) => {
	if (beat.sceneType !== 'flow-video' && beat.sceneType !== 'flow-3s') return;
	totalFlow += 1;
	const pad = String(idx + 1).padStart(2, '0');
	const fileName = `${pad}_${beat.id}.mp4`;
	const dst = path.join(dstDir, fileName);
	let beatTargetSec = beat.durationSec ?? 8;
	if (!isFilmNative) {
		const voicePath = path.join(projectRoot, 'public', 'voiceover', epSlug, `${beat.id}.mp3`);
		const voiceSec = fs.existsSync(voicePath) ? probeFileDuration(voicePath) : (beat.durationSec ?? 8);
		beatTargetSec = (Number.isFinite(voiceSec) ? voiceSec : 7.0) + 0.35;
	}
	const minClipSec = Math.round(beatTargetSec * (isFilmNative ? 0.75 : 0.8) * 100) / 100;

	const src = findMatchingClip(pad, beat.id);
	if (!src) {
		beat.flowVideo = null;
		beat.flowDurationSec = null;
		if (fs.existsSync(dst)) fs.unlinkSync(dst);
		console.warn(`  ! Missing clip: ${path.join(srcDir, fileName)}`);
		return;
	}

	const rawDur = probeFileDuration(src);
	const srcDur = Math.round((Number.isFinite(rawDur) ? rawDur : 0) * 100) / 100;
	if (srcDur < minClipSec) {
		beat.flowVideo = null;
		beat.flowDurationSec = null;
		if (fs.existsSync(dst)) fs.unlinkSync(dst);
		console.warn(`  ✗ [${pad}] ${beat.id} REJECTED TOO_SHORT (${srcDur}s < ${minClipSec}s minimum for ${beatTargetSec.toFixed(2)}s beat)`);
		return;
	}

	const audioOk = hasAudioStream(src);
	if (isFilmNative && !audioOk) {
		console.warn(`  ! [${pad}] ${beat.id} WARNING: clip has no native audio stream (dialogue/foley may be muted)`);
	}

	fs.copyFileSync(src, dst);
	beat.flowVideo = `flow/${epSlug}/${fileName}`;
	beat.flowDurationSec = srcDur;
	synced += 1;
	console.log(`  ✓ [${pad}] ${beat.id} -> flow/${epSlug}/${fileName} (${srcDur}s${audioOk ? ', audio=ok' : ', audio=none'})`);
});

fs.writeFileSync(epPath, `${JSON.stringify(ep, null, 2)}\n`, 'utf8');
console.log(`Synced ${synced}/${totalFlow} Flow clips for ${epSlug}.`);
syncEpisodes();
