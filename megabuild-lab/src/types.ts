import {z} from 'zod';

export const sceneModeSchema = z.enum([
	'neighbor-bricks',
	'groundwater-cutaway',
	'deep-piles',
	'steel-curtain',
	'core-skylobby',
	'damper-watertank',
	'reveal-101',
	'flow-media',
]);

export const calloutPillSchema = z.object({
	text: z.string().min(1),
	tone: z.enum(['dark', 'alert', 'highlight']).default('dark'),
	xPct: z.number().min(0).max(100),
	yPct: z.number().min(0).max(100),
	targetXPct: z.number().min(0).max(100).nullable(),
	targetYPct: z.number().min(0).max(100).nullable(),
});

export const measurementLineSchema = z.object({
	label: z.string().min(1),
	x1Pct: z.number().min(0).max(100),
	y1Pct: z.number().min(0).max(100),
	x2Pct: z.number().min(0).max(100),
	y2Pct: z.number().min(0).max(100),
});

export const statBadgeSchema = z.object({
	value: z.string().min(1),
	label: z.string().min(1),
});

export const diagramItemSchema = z.object({
	label: z.string().min(1),
	value: z.number(),
	unit: z.string(),
	highlight: z.boolean().default(false),
});

export const diagramDataSchema = z.object({
	title: z.string().min(1),
	items: z.array(diagramItemSchema).min(1),
});

export const beatSchema = z.object({
	id: z.string().min(1),
	label: z.string().min(1),
	narration: z.string().min(1),
	sceneMode: sceneModeSchema.default('flow-media'),
	durationSec: z.number().int().min(3).max(120).default(8),
	imagePrompt: z.string().nullable().default(null),
	flowPrompt: z.string().nullable().default(null),
	shotImage: z.string().nullable().default(null),
	flowVideo: z.string().nullable().default(null),
	flowDurationSec: z.number().nullable().default(null),
	inventionTerm: z.string().nullable(),
	calloutPills: z.array(calloutPillSchema).default([]),
	measurementLine: measurementLineSchema.nullable().default(null),
	sfx: z.enum(['none', 'whoosh', 'ding', 'vine-boom', 'page-turn']).default('none'),
	kyleGag: z.string().nullable().default(null),
	chapterTitle: z.string().nullable().default(null),
	statBadge: statBadgeSchema.nullable().default(null),
	diagramType: z.enum(['none', 'pressure-depth', 'comparison-bar']).default('none'),
	diagramData: diagramDataSchema.nullable().default(null),
});

export const episodeSchema = z.object({
	episodeId: z.string().min(1),
	title: z.string().min(1),
	inventionName: z.string().min(1),
	format: z.enum(['short', 'documentary']).default('short'),
	renderMode: z.enum(['flow', 'threejs']).default('flow'),
	flowModel: z.string().default('Omni 1.2'),
	aspectRatio: z.enum(['9:16', '16:9']).default('16:9'),
	beats: z.array(beatSchema).min(3),
});

export type SceneMode = z.infer<typeof sceneModeSchema>;
export type CalloutPill = z.infer<typeof calloutPillSchema>;
export type MeasurementLine = z.infer<typeof measurementLineSchema>;
export type StatBadge = z.infer<typeof statBadgeSchema>;
export type DiagramItem = z.infer<typeof diagramItemSchema>;
export type DiagramData = z.infer<typeof diagramDataSchema>;
export type BeatData = z.infer<typeof beatSchema>;
export type EpisodeData = z.infer<typeof episodeSchema>;

export const wordCaptionSchema = z.object({
	text: z.string(),
	startMs: z.number(),
	endMs: z.number(),
	timestampMs: z.number().nullable(),
	confidence: z.number().nullable(),
});

export type WordCaption = z.infer<typeof wordCaptionSchema>;

export const episodePropsSchema = z.object({
	episodeSlug: z.string(),
	episode: episodeSchema,
	voiceoverExt: z.enum(['mp3', 'wav']).default('mp3'),
	beatDurations: z.record(z.string(), z.number()),
	enableVoice: z.boolean().default(true),
});

export type EpisodeProps = z.infer<typeof episodePropsSchema>;
