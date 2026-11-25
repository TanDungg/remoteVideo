import {z} from 'zod';

export const layoutSchema = z.enum([
	'hook-title',
	'narrator-explain',
	'stat-counter',
	'split-compare',
	'warning-alert',
	'timeline-flow',
	'outro-twist',
]);

export const poseSchema = z.enum([
	'idle',
	'curious',
	'explaining',
	'pointing',
	'running',
	'exhausted',
	'bracing',
	'mindblown',
]);

export const emotionSchema = z.enum([
	'neutral',
	'curious',
	'shocked',
	'tired',
	'happy',
]);

export const sfxSchema = z.enum([
	'none',
	'whoosh',
	'whip',
	'ding',
	'page-turn',
	'vine-boom',
]);

export const SUPPORTED_CHARACTER_ACTIONS = [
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
] as const;

export const SUPPORTED_WORLD_EVENTS = [
	'sunrise_cycle',
	'clock_transform',
	'number_counter',
	'day_night_transition',
	'object_appear',
	'object_disappear',
	'object_move',
	'tidal_bulge_change',
] as const;

export type SupportedCharacterAction = (typeof SUPPORTED_CHARACTER_ACTIONS)[number];
export type SupportedWorldEvent = (typeof SUPPORTED_WORLD_EVENTS)[number];

const SUPPORTED_ACTION_SET = new Set<string>(SUPPORTED_CHARACTER_ACTIONS);

const editDistance = (a: string, b: string): number => {
	const m = a.length;
	const n = b.length;
	const dp: number[] = Array.from({length: n + 1}, (_, j) => j);
	for (let i = 1; i <= m; i++) {
		let prev = dp[0];
		dp[0] = i;
		for (let j = 1; j <= n; j++) {
			const tmp = dp[j];
			dp[j] =
				a[i - 1] === b[j - 1] ? prev : 1 + Math.min(prev, dp[j], dp[j - 1]);
			prev = tmp;
		}
	}
	return dp[n];
};

export const suggestSupportedAction = (
	rawType: string,
): SupportedCharacterAction => {
	const clean = rawType.trim().toLowerCase().replace(/[\s-]+/g, '_');
	if (clean.includes('eye') || clean.includes('rub')) {
		return 'rub_eyes';
	}
	if (clean.includes('sleep') || clean.includes('tired')) {
		return 'yawn';
	}
	if (clean.includes('back') && clean.includes('jump')) {
		return 'jump_back';
	}
	if (clean.includes('shake') || clean.includes('no')) {
		return 'shake_head';
	}
	if (clean.includes('point')) {
		return 'point_to';
	}
	if (clean.includes('follow') || clean.includes('track')) {
		return 'track_object';
	}
	if (clean.includes('look') || clean.includes('watch')) {
		return 'look_at';
	}
	let best: SupportedCharacterAction = 'look_at';
	let bestScore = Number.POSITIVE_INFINITY;
	for (const candidate of SUPPORTED_CHARACTER_ACTIONS) {
		const score = editDistance(clean, candidate);
		if (score < bestScore) {
			bestScore = score;
			best = candidate;
		}
	}
	return best;
};

export const isSupportedCharacterAction = (
	rawType: string,
): rawType is SupportedCharacterAction => SUPPORTED_ACTION_SET.has(rawType);

export const visualConfigSchema = z.object({
	statFrom: z.number().nullable(),
	statTo: z.number().nullable(),
	statUnit: z.string().nullable(),
	leftLabel: z.string().nullable(),
	rightLabel: z.string().nullable(),
	customVisualIdea: z.string().nullable(),
});

export const characterStartPositionSchema = z.object({
	x: z.number(),
	y: z.number(),
	facing: z.enum(['left', 'right']),
	posture: z.enum(['standing', 'sitting', 'lying', 'crouching']).optional(),
});

export const characterActionItemSchema = z.object({
	type: z.string().min(1),
	target: z.string().nullable(),
	syncToText: z.string().nullable(),
	motion: z.string().nullable(),
	intensity: z.number().min(0.1).max(2).nullable(),
});

export const characterAnimationSchema = z.object({
	rig: z.enum(['stick-v2']),
	startPosition: characterStartPositionSchema.nullable(),
	actions: z.array(characterActionItemSchema).min(1),
});

export const worldEventSchema = z.object({
	id: z.string().min(1),
	type: z.string().min(1),
	target: z.string().nullable(),
	syncToText: z.string().nullable(),
	fromValue: z.number().nullable(),
	toValue: z.number().nullable(),
	unit: z.string().nullable(),
	label: z.string().nullable(),
});

export const hudTelemetrySchema = z.object({
	eyebrow: z.string().min(1),
	valueFrom: z.number(),
	valueTo: z.number(),
	unit: z.string(),
	decimals: z.number().int().min(0).max(3).nullable(),
	valueOverrideText: z.string().nullable().optional(),
	locationLabel: z.string().min(1),
	contextLabel: z.string().min(1),
	nextLabel: z.string().nullable().optional(),
	badgeLabel: z.string().nullable(),
	badgeTone: z.enum(['cyan', 'yellow', 'coral']).nullable(),
	radarProgressFrom: z.number().min(0).max(1),
	radarProgressTo: z.number().min(0).max(1),
	secondaryEyebrow: z.string().nullable().optional(),
	secondaryValueFrom: z.number().nullable().optional(),
	secondaryValueTo: z.number().nullable().optional(),
	secondaryUnit: z.string().nullable().optional(),
	secondarySubLabel: z.string().nullable().optional(),
});

const normalizeNarrationText = (text: string): string =>
	text.replace(/\s+/g, ' ').trim();

export const shotSchema = z
	.object({
		shotId: z.string().min(1),
		narrationSegment: z.string().min(1),
		visualPurpose: z.string().min(1),
		layout: layoutSchema,
		onScreenText: z.string().nullable(),
		visualIdea: z.string().min(1),
		characterPose: poseSchema,
		characterEmotion: emotionSchema,
		characterAction: z.string().min(1),
		cameraDirection: z.string().min(1),
		transitionToNext: z.string().min(1),
		shotImage: z.string().nullable().optional(),
		flowVideo: z.string().nullable().optional(),
		flowVideoDurationSec: z.number().positive().nullable().optional(),
		flowPrompt: z.string().nullable().optional(),
		flowSkip: z.boolean().nullable().optional(),
		hudTelemetry: hudTelemetrySchema.nullable().optional(),
		characterAnimation: characterAnimationSchema.optional(),
		worldEvents: z.array(worldEventSchema).optional(),
	})
	.strict();

export const sceneSchema = z
	.object({
		id: z.string().min(1),
		chapter: z.string().min(1),
		layout: layoutSchema,
		kicker: z.string(),
		headline: z.string().min(1),
		highlightText: z.string(),
		narration: z.string().min(1),
		characterPose: poseSchema,
		characterEmotion: emotionSchema,
		sfx: sfxSchema,
		visualConfig: visualConfigSchema,
		shots: z.array(shotSchema).optional(),
		worldEvents: z.array(worldEventSchema).optional(),
	})
	.strict();

export const episodeSchema = z
	.object({
		schemaVersion: z.enum(['1.0', '2.0', '2.1']).optional(),
		renderMode: z.enum(['rig', 'flow']).optional(),
		videoTitle: z.string().min(1),
		aspectRatio: z.enum(['9:16', '16:9']),
		targetMinutes: z.number().positive(),
		scenes: z.array(sceneSchema).min(1),
	})
	.strict()
	.superRefine((episode, ctx) => {
		if (episode.schemaVersion !== '2.0' && episode.schemaVersion !== '2.1') {
			return;
		}

		episode.scenes.forEach((scene, sceneIdx) => {
			if (!scene.shots || scene.shots.length === 0) {
				ctx.addIssue({
					code: z.ZodIssueCode.custom,
					path: ['scenes', sceneIdx, 'shots'],
					message: `Scene "${scene.id}" must define at least one semantic shot under schemaVersion "${episode.schemaVersion}".`,
				});
				return;
			}

			const joined = normalizeNarrationText(
				scene.shots.map((shot) => shot.narrationSegment.trim()).join(' '),
			);
			const expected = normalizeNarrationText(scene.narration);

			if (joined !== expected) {
				ctx.addIssue({
					code: z.ZodIssueCode.custom,
					path: ['scenes', sceneIdx, 'shots'],
					message: `Scene "${scene.id}" shots narrationSegments joined with spaces do not reproduce scene.narration verbatim.`,
				});
			}

			if (episode.schemaVersion === '2.1') {
				scene.shots.forEach((shot, shotIdx) => {
					if (!shot.characterAnimation) {
						ctx.addIssue({
							code: z.ZodIssueCode.custom,
							path: ['scenes', sceneIdx, 'shots', shotIdx, 'characterAnimation'],
							message: `Shot "${shot.shotId}" must define characterAnimation under schemaVersion "2.1".`,
						});
					}
				});
			}
		});
	});

export const episodePropsSchema = z.object({
	episodeSlug: z.string(),
	episode: episodeSchema,
	enableVoice: z.boolean(),
	enableSfx: z.boolean(),
	debugMode: z.boolean(),
	voiceoverExt: z.enum(['wav', 'mp3']),
	sceneDurations: z.record(z.string(), z.number()),
	voiceDurations: z.record(z.string(), z.number()),
});

export type LayoutType = z.infer<typeof layoutSchema>;
export type CharacterPose = z.infer<typeof poseSchema>;
export type CharacterEmotion = z.infer<typeof emotionSchema>;
export type SfxType = z.infer<typeof sfxSchema>;
export type VisualConfig = z.infer<typeof visualConfigSchema>;
export type CharacterStartPosition = z.infer<typeof characterStartPositionSchema>;
export type CharacterActionItem = z.infer<typeof characterActionItemSchema>;
export type CharacterAnimationSpec = z.infer<typeof characterAnimationSchema>;
export type WorldEventSpec = z.infer<typeof worldEventSchema>;
export type HudTelemetry = z.infer<typeof hudTelemetrySchema>;
export type ShotData = z.infer<typeof shotSchema>;
export type SceneData = z.infer<typeof sceneSchema>;
export type EpisodeData = z.infer<typeof episodeSchema>;
export type EpisodeProps = z.infer<typeof episodePropsSchema>;
