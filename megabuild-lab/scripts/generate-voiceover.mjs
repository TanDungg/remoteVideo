import {execFileSync} from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {syncEpisodes} from './sync-episodes.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const projectRoot = path.resolve(__dirname, '..');

const loadEnv = () => {
	const envPath = path.join(projectRoot, '.env');
	if (!fs.existsSync(envPath)) return;
	for (const line of fs.readFileSync(envPath, 'utf8').split(/\r?\n/)) {
		const t = line.trim();
		if (!t || t.startsWith('#') || !t.includes('=')) continue;
		const i = t.indexOf('=');
		const k = t.slice(0, i).trim();
		let v = t.slice(i + 1).trim();
		if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) v = v.slice(1, -1);
		if (k && !(k in process.env)) process.env[k] = v;
	}
};

const getKeys = () => {
	const out = [];
	const push = (k) => { const t = k?.trim(); if (t && !out.includes(t)) out.push(t); };
	for (const k of (process.env.ELEVENLABS_API_KEYS ?? '').split(',')) push(k);
	push(process.env.ELEVENLABS_API_KEY);
	push(process.env.ELEVENLABS_API_KEY_2);
	return out;
};

const alignFromEleven = (alignment) => {
	const chars = alignment?.characters ?? [];
	const starts = alignment?.character_start_times_seconds ?? [];
	const ends = alignment?.character_end_times_seconds ?? [];
	const out = [];
	let cur = '';
	let s = -1;
	let e = 0;
	for (let i = 0; i < chars.length; i++) {
		const ch = chars[i];
		if (/\s/.test(ch)) {
			if (cur) { out.push({text: cur, startMs: Math.round(s * 1000), endMs: Math.round(e * 1000), timestampMs: Math.round(s * 1000), confidence: 1}); cur = ''; s = -1; }
		} else {
			if (s < 0) s = starts[i] ?? e;
			cur += ch;
			e = ends[i] ?? s + 0.08;
		}
	}
	if (cur) out.push({text: cur, startMs: Math.round(s * 1000), endMs: Math.round(e * 1000), timestampMs: Math.round(s * 1000), confidence: 1});
	return out;
};

const estimateWords = (text, durationSec) => {
	const words = text.trim().split(/\s+/).filter(Boolean);
	const totalMs = Math.max(400, Math.round(durationSec * 1000));
	const step = totalMs / Math.max(1, words.length);
	return words.map((w, idx) => ({
		text: w,
		startMs: Math.round(idx * step),
		endMs: Math.round((idx + 1) * step),
		timestampMs: Math.round(idx * step),
		confidence: 0.7,
	}));
};

const probeDuration = (file) => {
	const out = execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'default=noprint_wrappers=1:nokey=1', file], {encoding: 'utf8'}).trim();
	return Number.parseFloat(out) || 3.0;
};

const normalizeMp3 = (inFile, outFile) => {
	execFileSync('ffmpeg', [
		'-y', '-v', 'error', '-i', inFile,
		'-af', 'loudnorm=I=-16:TP=-1.5:LRA=11',
		'-c:a', 'libmp3lame', '-b:a', '192k', outFile,
	]);
};

async function synthBeat(text, outMp3, keys, voiceId, edgeVoice, speechSpeed, edgeRate) {
	const rawFile = outMp3.replace(/\.mp3$/i, '.raw.mp3');
	for (const key of keys) {
		try {
			const r = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${voiceId}/with-timestamps`, {
				method: 'POST',
				headers: {'xi-api-key': key, 'Content-Type': 'application/json'},
				body: JSON.stringify({
					text,
					model_id: 'eleven_flash_v2_5',
					voice_settings: {stability: 0.42, similarity_boost: 0.78, speed: speechSpeed},
				}),
			});
			if (r.ok) {
				const j = await r.json();
				fs.writeFileSync(rawFile, Buffer.from(j.audio_base64, 'base64'));
				normalizeMp3(rawFile, outMp3);
				fs.unlinkSync(rawFile);
				return {provider: 'elevenlabs', words: alignFromEleven(j.alignment)};
			}
		} catch {}
	}
	// Edge-tts fallback (free en-US)
	execFileSync('python', ['-m', 'edge_tts', '--voice', edgeVoice, `--rate=${edgeRate}`, '--text', text, '--write-media', rawFile]);
	normalizeMp3(rawFile, outMp3);
	fs.unlinkSync(rawFile);
	const dur = probeDuration(outMp3);
	return {provider: 'edge-tts', words: estimateWords(text, dur)};
}

loadEnv();
const epArg = process.argv.slice(2).find((a) => a.startsWith('--episode='))?.slice('--episode='.length) || 'episodes/ep001.json';
const epPath = path.resolve(projectRoot, epArg);
const slug = path.basename(epPath, '.json').toLowerCase();
const episode = JSON.parse(fs.readFileSync(epPath, 'utf8'));
const brand = JSON.parse(fs.readFileSync(path.join(projectRoot, 'brand.config.json'), 'utf8'));
const isDocumentary = episode.format === 'documentary' || episode.aspectRatio === '16:9';
const speechSpeed = isDocumentary ? 1.0 : 1.08;
const edgeRate = isDocumentary ? '+0%' : '+8%';
const edgeVoice = isDocumentary ? 'en-US-AndrewNeural' : brand.voice.edgeVoice;

const voiceDir = path.join(projectRoot, 'public', 'voiceover', slug);
const genDir = path.join(projectRoot, 'src', 'generated');
fs.mkdirSync(voiceDir, {recursive: true});
fs.mkdirSync(genDir, {recursive: true});

const keys = getKeys();
const capMap = {};
for (const beat of episode.beats) {
	const outMp3 = path.join(voiceDir, `${beat.id}.mp3`);
	const res = await synthBeat(beat.narration, outMp3, keys, brand.voice.elevenLabsVoiceId, edgeVoice, speechSpeed, edgeRate);
	const dur = probeDuration(outMp3);
	capMap[beat.id] = res.words;
	console.log(`  ✓ ${beat.id}.mp3 (${res.provider}, ${dur.toFixed(2)}s, ${res.words.length} words)`);
}

fs.writeFileSync(
	path.join(genDir, `${slug}-captions.ts`),
	`import type {WordCaption} from '../types';\n\nexport const ${slug}Captions: Record<string, readonly WordCaption[]> = ${JSON.stringify(capMap, null, 2)};\n`,
	'utf8',
);
syncEpisodes();
