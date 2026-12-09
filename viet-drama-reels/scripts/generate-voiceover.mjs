import {execFileSync} from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {syncEpisodes} from './sync-episodes.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const projectRoot = path.resolve(__dirname, '..');

const probeDuration = (file) => {
	const out = execFileSync(
		'ffprobe',
		['-v', 'error', '-show_entries', 'format=duration', '-of', 'default=noprint_wrappers=1:nokey=1', file],
		{encoding: 'utf8'},
	).trim();
	return Number.parseFloat(out) || 7.0;
};

const normalizeMp3 = (inFile, outFile, applyTempo = false) => {
	const af = applyTempo
		? 'atempo=0.96,loudnorm=I=-16:TP=-1.5:LRA=11'
		: 'loudnorm=I=-16:TP=-1.5:LRA=11';
	execFileSync('ffmpeg', [
		'-y', '-v', 'error', '-i', inFile,
		'-af', af,
		'-c:a', 'libmp3lame', '-b:a', '192k', outFile,
	]);
};

const rawArgs = process.argv.slice(2);
const posArg = rawArgs.find((a) => !a.startsWith('--')) ?? 'ep01';
const slug = posArg.replace(/\.json$/i, '').toLowerCase();
const epPath = path.join(projectRoot, 'episodes', `${slug}.json`);
if (!fs.existsSync(epPath)) {
	console.error(`Episode not found: ${epPath}`);
	process.exit(1);
}

const brand = JSON.parse(fs.readFileSync(path.join(projectRoot, 'brand.config.json'), 'utf8'));
const episode = JSON.parse(fs.readFileSync(epPath, 'utf8'));
const voiceDir = path.join(projectRoot, 'public', 'voiceover', slug);
fs.mkdirSync(voiceDir, {recursive: true});

let totalSec = 0;
const BEAT_PAD_SEC = 0.35;

for (const beat of episode.beats) {
	const outMp3 = path.join(voiceDir, `${beat.id}.mp3`);
	const rawFile = outMp3.replace(/\.mp3$/i, '.raw.mp3');
	const txtFile = outMp3.replace(/\.mp3$/i, '.txt');
	if (!fs.existsSync(outMp3) || rawArgs.includes('--force')) {
		fs.writeFileSync(txtFile, beat.narration, 'utf8');
		let ok = false;
		for (let attempt = 1; attempt <= 14; attempt++) {
			const tryRaw = outMp3.replace(/\.mp3$/i, `.a${attempt}.raw.mp3`);
			try {
				const args = [
					'-X', 'utf8', '-m', 'edge_tts',
					'--voice', brand.voice.edgeVoice,
					'--file', txtFile,
					'--write-media', tryRaw,
				];
				execFileSync('python', args, {timeout: 25_000});
				normalizeMp3(tryRaw, outMp3, true);
				try {
					if (fs.existsSync(tryRaw)) fs.unlinkSync(tryRaw);
				} catch {}
				ok = true;
				break;
			} catch (err) {
				try {
					if (fs.existsSync(tryRaw)) fs.unlinkSync(tryRaw);
				} catch {}
				if (attempt === 14) throw err;
				await new Promise((r) => setTimeout(r, Math.min(12000, 2500 * attempt)));
			}
		}
		await new Promise((r) => setTimeout(r, 2200));
		if (fs.existsSync(txtFile)) fs.unlinkSync(txtFile);
		if (!ok) throw new Error(`Failed TTS for ${beat.id}`);
	}
	const dur = probeDuration(outMp3);
	const beatTotalSec = dur + BEAT_PAD_SEC;
	const requiredFlowSec = beatTotalSec <= 8.2 ? 8 : beatTotalSec <= 10.2 ? 10 : 12;
	beat.durationSec = requiredFlowSec;
	totalSec += Math.max(3, Math.round((dur + BEAT_PAD_SEC) * 30) / 30);
	console.log(`  ✓ ${beat.id}.mp3 (${brand.voice.edgeVoice}, ${dur.toFixed(2)}s -> Flow target ${requiredFlowSec}s)`);
}

fs.writeFileSync(epPath, `${JSON.stringify(episode, null, 2)}\n`, 'utf8');
console.log(`\nTotal timeline duration for ${slug}: ${totalSec.toFixed(1)}s`);
syncEpisodes();
