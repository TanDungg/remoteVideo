import {z} from 'zod';

export const sceneTypeSchema = z.enum(['flow-video', 'flow-3s', 'image-zoom']);
export const zoomModeSchema = z.enum(['zoom-in', 'zoom-out', 'pan-left', 'pan-right']);

export const beatSchema = z.object({
	id: z.string().min(1),
	sceneType: sceneTypeSchema,
	zoomMode: zoomModeSchema,
	durationSec: z.number().min(3).max(20),
	narration: z.string().min(1),
	dialogueSpeaker: z.string().nullable(),
	dialogueLine: z.string().nullable(),
	imagePrompt: z.string().min(1),
	refImages: z.array(z.string()).nullable(),
	flowPrompt: z.string().nullable(),
	shotImage: z.string().nullable(),
	endImage: z.string().nullable(),
	flowVideo: z.string().nullable(),
	flowDurationSec: z.number().nullable(),
});

export const episodeSchema = z.object({
	episodeId: z.string().min(1),
	seriesId: z.string().min(1),
	seriesTitle: z.string().min(1),
	episodeNumber: z.number().int().min(1),
	audioMode: z.enum(['film-native', 'narrated']),
	coverTopLine: z.string().min(1),
	coverMainLine: z.string().min(1),
	coverAccentColor: z.enum(['gold', 'gold-red', 'red']),
	coverImage: z.string().nullable(),
	cliffhangerLabel: z.string().nullable(),
	ambientAudio: z.string().nullable(),
	flowModel: z.string().min(1),
	aspectRatio: z.literal('9:16'),
	fbCaption: z.string().min(1),
	ytTitle: z.string().min(1),
	ytTags: z.array(z.string().min(1)).min(1),
	beats: z.array(beatSchema).min(3),
});

export type BeatData = z.infer<typeof beatSchema>;
export type EpisodeData = z.infer<typeof episodeSchema>;

export const episodePropsSchema = z.object({
	episodeSlug: z.string(),
	episode: episodeSchema,
	beatDurations: z.record(z.string(), z.number()),
	enableVoice: z.boolean(),
});

export type EpisodeProps = z.infer<typeof episodePropsSchema>;
