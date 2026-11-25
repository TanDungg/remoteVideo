import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const projectRoot = path.resolve(__dirname, '..');

const ALLOWED_LAYOUTS = new Set([
	'hook-title',
	'narrator-explain',
	'stat-counter',
	'split-compare',
	'warning-alert',
	'timeline-flow',
	'outro-twist',
]);
const ALLOWED_POSES = new Set([
	'idle',
	'curious',
	'explaining',
	'pointing',
	'running',
	'exhausted',
	'bracing',
	'mindblown',
]);
const ALLOWED_EMOTIONS = new Set([
	'neutral',
	'curious',
	'shocked',
	'tired',
	'happy',
]);
const ALLOWED_SFX = new Set([
	'none',
	'whoosh',
	'whip',
	'ding',
	'page-turn',
	'vine-boom',
]);
const ALLOWED_ACTIONS = new Set([
	'look_at',
	'look_left',
	'look_right',
	'point_to',
	'rub_eyes',
	'yawn',
	'shake_head',
	'nod',
	'shrug',
	'jump',
	'jump_back',
	'walk_to',
	'run',
	'sit_down',
	'stand_up',
	'lie_down',
	'grab',
	'push',
	'pull',
	'recoil',
	'wave',
	'track_object',
]);
const ALLOWED_WORLD_EVENTS = new Set([
	'sunrise_cycle',
	'clock_transform',
	'number_counter',
	'day_night_transition',
	'object_appear',
	'object_disappear',
	'object_move',
	'tidal_bulge_change',
]);

const suggestAction = (raw) => {
	const clean = String(raw ?? '').toLowerCase();
	if (clean.includes('rub') || clean.includes('eye')) return 'rub_eyes';
	if (clean.includes('back') && clean.includes('jump')) return 'jump_back';
	if (clean.includes('shake')) return 'shake_head';
	if (clean.includes('point')) return 'point_to';
	if (clean.includes('track') || clean.includes('follow')) return 'track_object';
	if (clean.includes('sleep') || clean.includes('yawn')) return 'yawn';
	return 'look_at';
};

const normalizeText = (s) => String(s ?? '').replace(/\s+/g, ' ').trim();
const countWords = (s) => normalizeText(s).split(' ').filter(Boolean).length;

export const validateEpisodeFile = (filePath) => {
	const absPath = path.resolve(projectRoot, filePath);
	const raw = JSON.parse(fs.readFileSync(absPath, 'utf8'));
	const errors = [];
	const warnings = [];

	const version = raw.schemaVersion ?? '1.0';
	if (version !== '1.0' && version !== '2.0' && version !== '2.1') {
		errors.push(`Unsupported schemaVersion "${version}". Expected "1.0", "2.0", or "2.1".`);
	}
	if (!raw.videoTitle || typeof raw.videoTitle !== 'string') {
		errors.push('Missing string videoTitle.');
	}
	if (raw.aspectRatio !== '16:9' && raw.aspectRatio !== '9:16') {
		errors.push(`Invalid aspectRatio "${raw.aspectRatio}". Must be "16:9" or "9:16".`);
	}
	if (!Array.isArray(raw.scenes) || raw.scenes.length === 0) {
		errors.push('Episode must have a non-empty scenes array.');
	}

	const isShort = raw.aspectRatio === '9:16';
	const sceneIds = new Set();
	let totalWords = 0;
	let totalShots = 0;

	if (Array.isArray(raw.scenes)) {
		for (const scene of raw.scenes) {
			if (!scene.id || sceneIds.has(scene.id)) {
				errors.push(`Duplicate or empty scene.id "${scene.id}".`);
			}
			sceneIds.add(scene.id);

			if ('durationSeconds' in scene || 'durationFrames' in scene) {
				errors.push(`Scene "${scene.id}" must not contain fixed durationSeconds/durationFrames.`);
			}
			if (!ALLOWED_LAYOUTS.has(scene.layout)) {
				errors.push(`Scene "${scene.id}" has unsupported layout "${scene.layout}".`);
			}
			if (!ALLOWED_POSES.has(scene.characterPose)) {
				errors.push(`Scene "${scene.id}" has unsupported characterPose "${scene.characterPose}".`);
			}
			if (!ALLOWED_EMOTIONS.has(scene.characterEmotion)) {
				errors.push(`Scene "${scene.id}" has unsupported characterEmotion "${scene.characterEmotion}".`);
			}
			if (!ALLOWED_SFX.has(scene.sfx)) {
				errors.push(`Scene "${scene.id}" has unsupported sfx "${scene.sfx}".`);
			}

			totalWords += countWords(scene.narration);

			if (version === '2.0' || version === '2.1') {
				if (!Array.isArray(scene.shots) || scene.shots.length === 0) {
					errors.push(`Scene "${scene.id}" requires non-empty shots[] in schemaVersion ${version}.`);
					continue;
				}
				const shotIds = new Set();
				for (const shot of scene.shots) {
					totalShots += 1;
					if (!shot.shotId || shotIds.has(shot.shotId)) {
						errors.push(`Scene "${scene.id}" has duplicate or empty shotId "${shot.shotId}".`);
					}
					shotIds.add(shot.shotId);
					if ('durationSeconds' in shot || 'durationFrames' in shot) {
						errors.push(`Shot "${scene.id}/${shot.shotId}" must not contain durationSeconds/durationFrames.`);
					}
					for (const reqField of [
						'narrationSegment',
						'visualPurpose',
						'visualIdea',
						'characterAction',
						'cameraDirection',
						'transitionToNext',
					]) {
						if (!shot[reqField] || typeof shot[reqField] !== 'string') {
							errors.push(`Shot "${scene.id}/${shot.shotId}" missing non-empty "${reqField}".`);
						}
					}
					if (!('onScreenText' in shot) || (shot.onScreenText !== null && typeof shot.onScreenText !== 'string')) {
						errors.push(`Shot "${scene.id}/${shot.shotId}" requires string or null onScreenText.`);
					}
					if (!ALLOWED_LAYOUTS.has(shot.layout)) {
						errors.push(`Shot "${scene.id}/${shot.shotId}" has unsupported layout "${shot.layout}".`);
					}
					if (!ALLOWED_POSES.has(shot.characterPose)) {
						errors.push(`Shot "${scene.id}/${shot.shotId}" has unsupported characterPose "${shot.characterPose}".`);
					}
					if (!ALLOWED_EMOTIONS.has(shot.characterEmotion)) {
						errors.push(`Shot "${scene.id}/${shot.shotId}" has unsupported characterEmotion "${shot.characterEmotion}".`);
					}
					if (version === '2.1' && !shot.characterAnimation) {
						errors.push(`Shot "${scene.id}/${shot.shotId}" missing characterAnimation required under schemaVersion 2.1.`);
					}
					if (shot.characterAnimation) {
						if (!Array.isArray(shot.characterAnimation.actions) || shot.characterAnimation.actions.length === 0) {
							errors.push(`Shot "${shot.shotId}" characterAnimation must contain at least one action.`);
						} else {
							for (const act of shot.characterAnimation.actions) {
								if (!ALLOWED_ACTIONS.has(act.type)) {
									errors.push(
										`[REVIEW REQUIRED] Shot "${shot.shotId}" uses unsupported action "${act.type}". Suggested: "${suggestAction(act.type)}".`,
									);
								}
							}
						}
					}
					if (Array.isArray(shot.worldEvents)) {
						for (const ev of shot.worldEvents) {
							if (!ALLOWED_WORLD_EVENTS.has(ev.type)) {
								errors.push(`Shot "${shot.shotId}" uses unsupported worldEvent "${ev.type}".`);
							}
						}
					}
				}

				const stitched = normalizeText(
					scene.shots.map((s) => normalizeText(s.narrationSegment)).join(' '),
				);
				const full = normalizeText(scene.narration);
				if (stitched !== full) {
					errors.push(
						`Scene "${scene.id}" shots narrationSegments do not exactly reconstruct narration.\n  Expected: ${full}\n  Got:      ${stitched}`,
					);
				}
			}
		}

		// Section 10 Retention & Visual Progression Quality Gate (V2.1)
		if (version === '2.1') {
			const firstShot = raw.scenes[0]?.shots?.[0];
			if (!firstShot) {
				errors.push('Quality Gate FAIL: Missing scene-01 opening shot.');
			} else {
				const hasEvent =
					Array.isArray(firstShot.worldEvents) && firstShot.worldEvents.length > 0;
				const firstAct = firstShot.characterAnimation?.actions?.[0];
				if (!firstAct) {
					errors.push('Quality Gate FAIL: Opening shot has no immediate character action.');
				}
				if (!hasEvent && !firstShot.visualIdea) {
					errors.push('Quality Gate FAIL: Opening shot lacks a Frame-1 visual event.');
				}
			}

			let runLen = 1;
			for (let i = 1; i < raw.scenes.length; i++) {
				if (raw.scenes[i].layout === raw.scenes[i - 1].layout) {
					runLen += 1;
					if (runLen >= 4) {
						warnings.push(
							`Quality Gate WARN: ${runLen} consecutive scenes share layout "${raw.scenes[i].layout}" (through ${raw.scenes[i].id}) — verify distinct visual treatment.`,
						);
					}
				} else {
					runLen = 1;
				}
			}

			const slug = path.basename(absPath, '.json').toLowerCase();
			if (/^ep\d+$/.test(slug)) {
				const capPath = path.join(projectRoot, 'src', 'generated', `${slug}-captions.ts`);
				const voiceDir = path.join(projectRoot, 'public', 'voiceover', slug);
				if (!fs.existsSync(capPath)) {
					warnings.push(`Missing word alignment module src/generated/${slug}-captions.ts (run gen:voice).`);
				}
				if (!fs.existsSync(voiceDir)) {
					warnings.push(`Missing audio directory public/voiceover/${slug} (run gen:voice).`);
				}
			}
		}
	}

	const estSeconds = Math.round((totalWords / 155) * 60);
	if (isShort) {
		if (raw.scenes.length < 4 || raw.scenes.length > 6) {
			warnings.push(`Short has ${raw.scenes.length} scenes (recommended 4-6).`);
		}
		if (estSeconds > 29) {
			warnings.push(`Estimated voice duration ~${estSeconds}s approaches/exceeds 30s Shorts limit.`);
		}
	} else {
		if (raw.scenes.length < 22 || raw.scenes.length > 35) {
			warnings.push(`Long episode has ${raw.scenes.length} scenes (target 22-35).`);
		}
		if ((version === '2.0' || version === '2.1') && totalShots < 40) {
			warnings.push(`Long schemaVersion ${version} episode has ${totalShots} shots (typical 4-min episode has 50-70).`);
		}
	}

	return {
		file: path.relative(projectRoot, absPath),
		schemaVersion: version,
		aspectRatio: raw.aspectRatio,
		scenes: raw.scenes?.length ?? 0,
		shots: totalShots,
		words: totalWords,
		estimatedVoiceSec: estSeconds,
		errors,
		warnings,
		gatePassed: errors.length === 0,
	};
};

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(__filename)) {
	const args = process.argv.slice(2);
	const targets =
		args.length > 0 && !args.includes('--all')
			? args
			: fs
					.readdirSync(path.join(projectRoot, 'episodes'))
					.filter((f) => f.endsWith('.json'))
					.sort()
					.map((f) => path.join('episodes', f));

	let hasErrors = false;
	for (const t of targets) {
		const res = validateEpisodeFile(t);
		console.log(
			`[${res.errors.length === 0 ? 'PASS' : 'FAIL'}] ${res.file} | v${res.schemaVersion} | ${res.aspectRatio} | ${res.scenes} scenes | ${res.shots} shots | ${res.words} words (~${res.estimatedVoiceSec}s)`,
		);
		for (const w of res.warnings) {
			console.warn(`  WARN: ${w}`);
		}
		for (const e of res.errors) {
			console.error(`  ERR:  ${e}`);
			hasErrors = true;
		}
	}
	process.exit(hasErrors ? 1 : 0);
}
