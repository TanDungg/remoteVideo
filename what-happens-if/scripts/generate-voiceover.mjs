import {execFileSync} from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {normalizeAudioClip} from './normalize-voiceover.mjs';
import {syncEpisodesAndCaptions} from './sync-episodes.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const projectRoot = path.resolve(__dirname, '..');
const brandConfigPath = path.join(projectRoot, 'brand.config.json');

const loadLocalEnv = () => {
	const envPath = path.join(projectRoot, '.env');
	if (!fs.existsSync(envPath)) {
		return;
	}
	const raw = fs.readFileSync(envPath, 'utf8');
	for (const line of raw.split(/\r?\n/)) {
		const trimmed = line.trim();
		if (!trimmed || trimmed.startsWith('#')) {
			continue;
		}
		const eqIdx = trimmed.indexOf('=');
		if (eqIdx <= 0) {
			continue;
		}
		const key = trimmed.slice(0, eqIdx).trim();
		let val = trimmed.slice(eqIdx + 1).trim();
		if (
			(val.startsWith('"') && val.endsWith('"')) ||
			(val.startsWith("'") && val.endsWith("'"))
		) {
			val = val.slice(1, -1);
		}
		if (key && !(key in process.env)) {
			process.env[key] = val;
		}
	}
};

const getElevenLabsKeys = () => {
	const list = [];
	const pushKey = (k) => {
		const trimmed = k?.trim();
		if (trimmed && !list.includes(trimmed)) {
			list.push(trimmed);
		}
	};
	for (const k of (process.env.ELEVENLABS_API_KEYS ?? '').split(',')) {
		pushKey(k);
	}
	pushKey(process.env.ELEVENLABS_API_KEY);
	pushKey(process.env.ELEVENLABS_API_KEY_2);
	return list;
};

const shouldFailoverKey = (status, errText) => {
	if (status === 401 || status === 402 || status === 429) {
		return true;
	}
	return /quota_exceeded|exceeds your quota|insufficient_credits|rate_limit/i.test(
		errText,
	);
};

const parseArgs = () => {
	const args = process.argv.slice(2);
	let episodeArg = 'episodes/ep001.json';
	let provider = 'windows';
	let voice = 'Microsoft David Desktop';
	let rate = -2;
	let sceneFilter = null;
	let skipExisting = false;

	for (const arg of args) {
		if (arg.startsWith('--episode=')) {
			episodeArg = arg.slice('--episode='.length);
		} else if (arg.startsWith('--provider=')) {
			provider = arg.slice('--provider='.length);
		} else if (arg.startsWith('--voice=')) {
			voice = arg.slice('--voice='.length);
		} else if (arg.startsWith('--rate=')) {
			rate = Number(arg.slice('--rate='.length));
		} else if (arg.startsWith('--scenes=')) {
			sceneFilter = new Set(
				arg
					.slice('--scenes='.length)
					.split(',')
					.map((s) => s.trim())
					.filter(Boolean),
			);
		} else if (arg === '--skip-existing') {
			skipExisting = true;
		}
	}

	return {episodeArg, provider, voice, rate, sceneFilter, skipExisting};
};

const normalizeForSpeech = (text) => {
	return text
		.replace(/\s*—\s*/g, ', ')
		.replace(/0\.17/g, '0.17')
		.trim();
};

const trimWavSilence = (wavPath, leadInMs = 55, tailMs = 120) => {
	const buf = fs.readFileSync(wavPath);
	const sampleRate = buf.readUInt32LE(24);
	const byteRate = buf.readUInt32LE(28);
	const blockAlign = buf.readUInt16LE(32);

	let dataOffset = 12;
	let dataSize = 0;
	while (dataOffset + 8 <= buf.length) {
		const chunkId = buf.toString('ascii', dataOffset, dataOffset + 4);
		const chunkSize = buf.readUInt32LE(dataOffset + 4);
		if (chunkId === 'data') {
			dataSize = chunkSize;
			dataOffset += 8;
			break;
		}
		dataOffset += 8 + chunkSize;
	}

	const totalSamples = Math.floor(dataSize / blockAlign);
	const threshold = 160;
	let firstActive = 0;
	let lastActive = totalSamples - 1;

	for (let s = 0; s < totalSamples; s++) {
		if (Math.abs(buf.readInt16LE(dataOffset + s * blockAlign)) > threshold) {
			firstActive = s;
			break;
		}
	}

	for (let s = totalSamples - 1; s >= firstActive; s--) {
		if (Math.abs(buf.readInt16LE(dataOffset + s * blockAlign)) > threshold) {
			lastActive = s;
			break;
		}
	}

	const leadSamples = Math.round((leadInMs / 1000) * sampleRate);
	const tailSamples = Math.round((tailMs / 1000) * sampleRate);
	const sliceStart = Math.max(0, firstActive - leadSamples);
	const sliceEnd = Math.min(totalSamples, lastActive + tailSamples);

	const pcmSlice = buf.subarray(
		dataOffset + sliceStart * blockAlign,
		dataOffset + sliceEnd * blockAlign,
	);
	const header = Buffer.from(buf.subarray(0, dataOffset));
	const newDataSize = pcmSlice.length;
	header.writeUInt32LE(dataOffset - 8 + newDataSize, 4);
	header.writeUInt32LE(newDataSize, dataOffset - 4);

	fs.writeFileSync(wavPath, Buffer.concat([header, pcmSlice]));

	return {
		actualLeadMs: Math.round(((firstActive - sliceStart) / sampleRate) * 1000),
		actualSpeechEndMs: Math.round(
			((lastActive - sliceStart) / sampleRate) * 1000,
		),
		totalDurationMs: Math.round((newDataSize / byteRate) * 1000),
	};
};

const buildAlignedCaptions = ({
	displayText,
	speechText,
	rawEvents,
	actualLeadMs,
	actualSpeechEndMs,
}) => {
	const rawDisplayWords = displayText
		.trim()
		.split(/\s+/)
		.filter((w) => w !== '—' && w !== '-');

	const uniqueEvents = [];
	for (const ev of rawEvents) {
		const prev = uniqueEvents[uniqueEvents.length - 1];
		if (prev && prev.pos === ev.pos && prev.len === ev.len) {
			continue;
		}
		uniqueEvents.push(ev);
	}

	const expandedEvents = [];
	for (let i = 0; i < uniqueEvents.length; i++) {
		const ev = uniqueEvents[i];
		const nextEv = uniqueEvents[i + 1];
		const sliceText = speechText.slice(ev.pos, ev.pos + ev.len).trim();
		const subParts = sliceText.split(/\s+/).filter(Boolean);
		if (subParts.length <= 1) {
			expandedEvents.push({text: sliceText, rawMs: ev.ms});
		} else {
			const spanEndMs = nextEv ? nextEv.ms : ev.ms + 340 * subParts.length;
			const totalChars = subParts.reduce((s, p) => s + p.length, 0);
			let cursorMs = ev.ms;
			for (const part of subParts) {
				expandedEvents.push({text: part, rawMs: cursorMs});
				cursorMs +=
					((spanEndMs - ev.ms) * Math.max(1, part.length)) /
					Math.max(1, totalChars);
			}
		}
	}

	const count = rawDisplayWords.length;
	const firstRawMs = expandedEvents[0]?.rawMs ?? 0;
	const lastRawMs = expandedEvents[expandedEvents.length - 1]?.rawMs ?? 1000;
	const estLastWordRawMs = 300;
	const rawSpan = Math.max(1, lastRawMs + estLastWordRawMs - firstRawMs);
	const targetSpan = Math.max(200, actualSpeechEndMs - actualLeadMs);

	const captions = [];
	for (let i = 0; i < count; i++) {
		const word = rawDisplayWords[i];
		const ev = expandedEvents[i];
		const nextEv = expandedEvents[i + 1];

		const rawStart = ev
			? ev.rawMs
			: firstRawMs + (i / Math.max(1, count)) * rawSpan;
		const rawEnd = nextEv
			? nextEv.rawMs
			: i === count - 1
				? lastRawMs + estLastWordRawMs
				: firstRawMs + ((i + 1) / Math.max(1, count)) * rawSpan;

		const startMs = Math.round(
			actualLeadMs + ((rawStart - firstRawMs) / rawSpan) * targetSpan,
		);
		const endMs = Math.max(
			startMs + 60,
			Math.round(actualLeadMs + ((rawEnd - firstRawMs) / rawSpan) * targetSpan),
		);

		captions.push({
			text: i === 0 ? word : ` ${word}`,
			startMs,
			endMs,
			timestampMs: Math.round((startMs + endMs) / 2),
			confidence: null,
		});
	}

	return captions;
};

const generateWithWindowsSapi = ({items, voice, rate, outputDir}) => {
	const eventsJsonPath = path.join(outputDir, '_sapi-events.tmp.json');
	const payload = JSON.stringify({
		voice,
		rate,
		eventsOut: eventsJsonPath,
		items: items.map((item) => ({
			key: item.id,
			path: item.outputPath,
			text: item.speechText,
		})),
	});
	const payloadB64 = Buffer.from(payload, 'utf8').toString('base64');

	const psScript = `
$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
Add-Type -AssemblyName System.Speech
$json = [System.Text.Encoding]::UTF8.GetString([Convert]::FromBase64String('${payloadB64}'))
$data = $json | ConvertFrom-Json
$synth = New-Object System.Speech.Synthesis.SpeechSynthesizer
try {
  $synth.SelectVoice($data.voice)
} catch {
  Write-Host "Voice '$($data.voice)' not found, using default voice."
}
$synth.Rate = [int]$data.rate
$synth.Volume = 100
$allEvents = @{}
foreach ($item in $data.items) {
  $list = [System.Collections.Generic.List[object]]::new()
  $handler = {
    param($s, $e)
    $list.Add([PSCustomObject]@{
      ms = [math]::Round($e.AudioPosition.TotalMilliseconds)
      pos = $e.CharacterPosition
      len = $e.CharacterCount
      text = $e.Text
    })
  }
  $synth.add_SpeakProgress($handler)
  $synth.SetOutputToWaveFile($item.path)
  $synth.Speak($item.text)
  $synth.SetOutputToNull()
  $synth.remove_SpeakProgress($handler)
  $allEvents[$item.key] = $list
}
$synth.Dispose()
$allEvents | ConvertTo-Json -Depth 5 | Set-Content -Path $data.eventsOut -Encoding UTF8
`;

	const encodedScript = Buffer.from(psScript, 'utf16le').toString('base64');
	execFileSync(
		'powershell.exe',
		['-NoProfile', '-NonInteractive', '-EncodedCommand', encodedScript],
		{stdio: 'inherit'},
	);

	const rawEventsByScene = JSON.parse(
		fs.readFileSync(eventsJsonPath, 'utf8').replace(/^\uFEFF/, ''),
	);
	fs.unlinkSync(eventsJsonPath);
	return rawEventsByScene;
};

const alignmentToCaptions = ({displayText, alignment}) => {
	const chars = alignment?.characters ?? [];
	const starts = alignment?.character_start_times_seconds ?? [];
	const ends = alignment?.character_end_times_seconds ?? [];
	const alignedWords = [];

	let curWord = '';
	let wordStartSec = null;
	let wordEndSec = 0;

	for (let i = 0; i < chars.length; i++) {
		const ch = chars[i];
		if (/\s/.test(ch)) {
			if (curWord.length > 0 && wordStartSec !== null) {
				alignedWords.push({
					startMs: Math.round(wordStartSec * 1000),
					endMs: Math.round(wordEndSec * 1000),
				});
			}
			curWord = '';
			wordStartSec = null;
		} else {
			if (wordStartSec === null) {
				wordStartSec = starts[i] ?? wordEndSec;
			}
			curWord += ch;
			wordEndSec = ends[i] ?? wordStartSec + 0.18;
		}
	}

	if (curWord.length > 0 && wordStartSec !== null) {
		alignedWords.push({
			startMs: Math.round(wordStartSec * 1000),
			endMs: Math.round(wordEndSec * 1000),
		});
	}

	const displayWords = displayText
		.trim()
		.split(/\s+/)
		.filter((w) => w !== '—' && w !== '-');
	const totalMs = Math.max(400, Math.round(wordEndSec * 1000));

	return displayWords.map((word, i) => {
		const timing = alignedWords[i];
		const startMs =
			timing?.startMs ?? Math.round((i / Math.max(1, displayWords.length)) * totalMs);
		const endMs = Math.max(
			startMs + 60,
			timing?.endMs ??
				Math.round(((i + 1) / Math.max(1, displayWords.length)) * totalMs),
		);
		return {
			text: i === 0 ? word : ` ${word}`,
			startMs,
			endMs,
			timestampMs: Math.round((startMs + endMs) / 2),
			confidence: null,
		};
	});
};

const readExistingCaptions = (captionsTsPath) => {
	if (!fs.existsSync(captionsTsPath)) {
		return {};
	}
	const raw = fs.readFileSync(captionsTsPath, 'utf8');
	const eqIdx = raw.indexOf('=');
	if (eqIdx < 0) {
		return {};
	}
	const jsonPart = raw.slice(eqIdx + 1).trim().replace(/;\s*$/, '');
	try {
		return JSON.parse(jsonPart);
	} catch {
		return {};
	}
};

const generateWithElevenLabs = async ({
	items,
	voiceId,
	captionsTsPath,
	initialCaptions,
	sceneFilter,
	skipExisting,
}) => {
	const apiKeys = getElevenLabsKeys();
	if (apiKeys.length === 0) {
		throw new Error(
			'Missing ELEVENLABS_API_KEYS or ELEVENLABS_API_KEY (set env var or what-happens-if/.env) for --provider=elevenlabs.',
		);
	}
	if (!voiceId || voiceId === 'REPLACE_WITH_YOUR_TTS_VOICE_ID') {
		throw new Error(
			'Please set voice.voiceId in brand.config.json before using --provider=elevenlabs.',
		);
	}

	const captionsMap = {...initialCaptions};
	let keyIdx = 0;

	for (const item of items) {
		if (sceneFilter && !sceneFilter.has(item.id)) {
			continue;
		}
		if (
			skipExisting &&
			fs.existsSync(item.outputPath) &&
			Array.isArray(captionsMap[item.id]) &&
			captionsMap[item.id].length > 0
		) {
			console.log(`  ↺ ${path.basename(item.outputPath)} (skipped, existing & aligned)`);
			continue;
		}
		let payload = null;

		while (keyIdx < apiKeys.length) {
			const res = await fetch(
				`https://api.elevenlabs.io/v1/text-to-speech/${voiceId}/with-timestamps`,
				{
					method: 'POST',
					headers: {
						'xi-api-key': apiKeys[keyIdx],
						'Content-Type': 'application/json',
					},
					body: JSON.stringify({
						text: item.speechText,
						model_id: 'eleven_multilingual_v2',
						voice_settings: {
							stability: 0.5,
							similarity_boost: 0.75,
							style: 0.35,
						},
					}),
				},
			);

			if (res.ok) {
				payload = await res.json();
				break;
			}

			const errText = await res.text();
			if (
				shouldFailoverKey(res.status, errText) &&
				keyIdx + 1 < apiKeys.length
			) {
				console.warn(
					`  ! Key #${keyIdx + 1} hit limit/error (${res.status}) on ${item.id}, switching to Key #${keyIdx + 2}...`,
				);
				keyIdx += 1;
				continue;
			}

			throw new Error(
				`ElevenLabs failed for ${item.id} (Key #${keyIdx + 1}): ${res.status} ${errText}`,
			);
		}

		fs.writeFileSync(
			item.outputPath,
			Buffer.from(payload.audio_base64, 'base64'),
		);
		const norm = normalizeAudioClip(item.outputPath);
		let caps = alignmentToCaptions({
			displayText: item.displayText,
			alignment: payload.alignment,
		});
		if (norm.trimStartMs > 0) {
			caps = caps.map((c) => {
				const s = Math.max(0, c.startMs - norm.trimStartMs);
				const e = Math.max(s + 40, c.endMs - norm.trimStartMs);
				return {...c, startMs: s, endMs: e, timestampMs: Math.round((s + e) / 2)};
			});
		}
		captionsMap[item.id] = caps;
		writeCaptionsModule(captionsTsPath, captionsMap);
		console.log(
			`  ✓ ${path.basename(item.outputPath)} (ElevenLabs Key #${keyIdx + 1}, normalized -16 LUFS, ${norm.newDurationSec.toFixed(2)}s)`,
		);
	}

	return captionsMap;
};

const writeCaptionsModule = (captionsTsPath, captionsMap) => {
	const content = `// Auto-generated by scripts/generate-voiceover.mjs
import type {Caption} from '@remotion/captions';

export const EPISODE_CAPTIONS: Record<string, Caption[]> = ${JSON.stringify(
		captionsMap,
		null,
		'\t',
	)};
`;
	fs.writeFileSync(captionsTsPath, content, 'utf8');
	console.log(`  ✓ ${path.relative(projectRoot, captionsTsPath)}`);
};

const main = async () => {
	loadLocalEnv();
	const {episodeArg, provider, voice, rate, sceneFilter, skipExisting} = parseArgs();
	const brandConfig = JSON.parse(fs.readFileSync(brandConfigPath, 'utf8'));
	const episodePath = path.resolve(projectRoot, episodeArg);
	const episodeSlug = path.basename(episodePath, path.extname(episodePath));
	const episode = JSON.parse(fs.readFileSync(episodePath, 'utf8'));

	const outputDir = path.join(projectRoot, 'public', 'voiceover', episodeSlug);
	const generatedDir = path.join(projectRoot, 'src', 'generated');
	const captionsTsPath = path.join(generatedDir, `${episodeSlug}-captions.ts`);

	fs.mkdirSync(outputDir, {recursive: true});
	fs.mkdirSync(generatedDir, {recursive: true});

	const ext = provider === 'elevenlabs' ? 'mp3' : 'wav';
	const items = episode.scenes.map((scene) => ({
		id: scene.id,
		displayText: scene.narration,
		speechText: normalizeForSpeech(scene.narration),
		outputPath: path.join(outputDir, `${scene.id}.${ext}`),
	}));

	console.log(
		`[${brandConfig.brand}] Generating ${items.length} voiceover files for ${episodeSlug} (${provider}, rate=${rate})...`,
	);

	if (provider === 'windows') {
		const rawEventsByScene = generateWithWindowsSapi({
			items,
			voice,
			rate,
			outputDir,
		});
		const captionsMap = {};
		let totalMs = 0;
		let totalWords = 0;

		for (const item of items) {
			const {actualLeadMs, actualSpeechEndMs, totalDurationMs} = trimWavSilence(
				item.outputPath,
			);
			const aligned = buildAlignedCaptions({
				displayText: item.displayText,
				speechText: item.speechText,
				rawEvents: rawEventsByScene[item.id] ?? [],
				actualLeadMs,
				actualSpeechEndMs,
			});
			captionsMap[item.id] = aligned;
			totalMs += totalDurationMs;
			totalWords += aligned.length;
			console.log(
				`  ✓ ${path.relative(projectRoot, item.outputPath)} (${(totalDurationMs / 1000).toFixed(2)}s, ${aligned.length} words)`,
			);
		}

		const actualWpm = Math.round((totalWords / (totalMs / 1000)) * 60);
		writeCaptionsModule(captionsTsPath, captionsMap);
		console.log(
			`Total audio: ${(totalMs / 1000).toFixed(2)}s | Words: ${totalWords} | Actual pace: ~${actualWpm} WPM (target ${brandConfig.voice.targetWPM} WPM)`,
		);
	} else if (provider === 'elevenlabs') {
		const existingCaptions = readExistingCaptions(captionsTsPath);
		const captionsMap = await generateWithElevenLabs({
			items,
			voiceId: brandConfig.voice.voiceId,
			captionsTsPath,
			initialCaptions: existingCaptions,
			sceneFilter,
			skipExisting,
		});
		writeCaptionsModule(captionsTsPath, captionsMap);
		console.log(
			'Tip: pass --props="{\\"voiceoverExt\\":\\"mp3\\"}" or set voiceoverExt: "mp3" in Root.tsx when previewing ElevenLabs audio.',
		);
	} else {
		throw new Error(`Unsupported provider: ${provider}`);
	}

	syncEpisodesAndCaptions();
};

main().catch((err) => {
	console.error(err);
	process.exit(1);
});
