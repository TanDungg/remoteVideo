import type {Caption} from '@remotion/captions';
import type {SceneData, ShotData} from './types';

export const VOICE_LEAD_IN_FRAMES = 2;
export const SCENE_TAIL_FRAMES = 2;
export const FINAL_OUTRO_TAIL_FRAMES = 4;
export const CHAPTER_TRANSITION_FRAMES = 8;
export const BEAT_FADE_FRAMES = 4;

export type SceneTransitionKind = 'cut' | 'fade' | 'slide-left' | 'slide-up';
export type ShotTransitionKind = SceneTransitionKind | 'morph';

export type SceneTransitionSpec = {
	readonly frames: number;
	readonly kind: SceneTransitionKind;
};

export type ShotWindow = {
	readonly shot: ShotData;
	readonly shotIndex: number;
	readonly startFrame: number;
	readonly endFrame: number;
	readonly durationFrames: number;
	readonly transitionInKind: ShotTransitionKind;
	readonly transitionInFrames: number;
};

/** Determines organic cut vs transition timing from story structure (never slideshow-y). */
export const getSceneTransitionSpec = (
	scenes: readonly SceneData[],
	index: number,
): SceneTransitionSpec => {
	if (index >= scenes.length - 1) {
		return {frames: 0, kind: 'cut'};
	}
	const current = scenes[index];
	const next = scenes[index + 1];

	if (next.chapter !== current.chapter) {
		return {
			frames: CHAPTER_TRANSITION_FRAMES,
			kind: next.layout === 'warning-alert' ? 'slide-up' : 'slide-left',
		};
	}

	if (next.sfx === 'whoosh' || next.sfx === 'whip') {
		return {
			frames: BEAT_FADE_FRAMES,
			kind: 'fade',
		};
	}

	return {frames: 0, kind: 'cut'};
};

/** Computes total scene frames so voice tails are never clipped across cuts/transitions. */
export const computeSceneFrames = ({
	voiceFrames,
	transitionOutFrames,
	isLast,
}: {
	readonly voiceFrames: number;
	readonly transitionOutFrames: number;
	readonly isLast: boolean;
}): number => {
	const tail = isLast ? FINAL_OUTRO_TAIL_FRAMES : SCENE_TAIL_FRAMES;
	return VOICE_LEAD_IN_FRAMES + voiceFrames + tail + transitionOutFrames;
};

/** Finds the video frame when the narrator begins speaking any of the target keywords. */
export const getKeywordFrame = ({
	captions,
	keywords,
	fps,
	fallbackFrame,
}: {
	readonly captions: readonly Caption[];
	readonly keywords: readonly string[];
	readonly fps: number;
	readonly fallbackFrame: number;
}): number => {
	const normalizedTargets = keywords.map((k) => k.toLowerCase());
	for (const cap of captions) {
		const word = cap.text.toLowerCase();
		if (normalizedTargets.some((k) => word.includes(k))) {
			return VOICE_LEAD_IN_FRAMES + Math.round((cap.startMs / 1000) * fps);
		}
	}
	return fallbackFrame;
};

const parseShotTransition = (
	raw: string,
): {readonly kind: ShotTransitionKind; readonly frames: number} => {
	const lower = raw.trim().toLowerCase();
	if (!lower || (lower.includes('cut') && !lower.includes('match')) || lower === 'none') {
		return {kind: 'cut', frames: 0};
	}
	if (
		lower.includes('morph') ||
		lower.includes('match') ||
		lower.includes('zoom') ||
		lower.includes('transform')
	) {
		return {kind: 'morph', frames: 5};
	}
	if (lower.includes('slide-up') || lower.includes('up') || lower.includes('tilt')) {
		return {kind: 'slide-up', frames: 6};
	}
	if (lower.includes('slide') || lower.includes('whip') || lower.includes('pan')) {
		return {kind: 'slide-left', frames: 6};
	}
	if (lower.includes('fade') || lower.includes('dissolve')) {
		return {kind: 'fade', frames: 5};
	}
	return {kind: 'cut', frames: 0};
};

const tokenizeSpokenWords = (text: string): string[] =>
	text
		.trim()
		.split(/\s+/)
		.filter((word) => word.length > 0 && word !== '—' && word !== '-');

/** Aligns semantic shots to word-level voiceover caption timestamps with continuous coverage. */
export const alignShotsToAudio = ({
	shots,
	captions,
	sceneFrames,
	fps,
}: {
	readonly shots: readonly ShotData[];
	readonly captions: readonly Caption[];
	readonly sceneFrames: number;
	readonly fps: number;
}): ShotWindow[] => {
	if (shots.length === 0) {
		return [];
	}

	if (shots.length === 1) {
		return [
			{
				shot: shots[0],
				shotIndex: 0,
				startFrame: 0,
				endFrame: sceneFrames,
				durationFrames: sceneFrames,
				transitionInKind: 'cut',
				transitionInFrames: 0,
			},
		];
	}

	const wordCounts = shots.map((s) => Math.max(1, tokenizeSpokenWords(s.narrationSegment).length));
	const totalWords = wordCounts.reduce((sum, count) => sum + count, 0);
	const charCounts = shots.map((s) => Math.max(1, s.narrationSegment.trim().length));
	const totalChars = charCounts.reduce((sum, len) => sum + len, 0);
	const minShotFrames = Math.max(4, Math.min(10, Math.floor(sceneFrames / (shots.length * 2))));

	const windows: ShotWindow[] = [];
	let startFrame = 0;
	let cumWords = 0;
	let cumChars = 0;

	for (let i = 0; i < shots.length; i++) {
		cumWords += wordCounts[i];
		cumChars += charCounts[i];

		let endFrame = sceneFrames;
		if (i < shots.length - 1) {
			const remainingShots = shots.length - 1 - i;
			let rawEndFrame: number;

			if (captions.length > 0) {
				const mappedLastIdx = Math.min(
					captions.length - 1,
					Math.max(0, Math.round((cumWords / totalWords) * captions.length) - 1),
				);
				const nextIdx = Math.min(captions.length - 1, mappedLastIdx + 1);
				const lastWord = captions[mappedLastIdx];
				const nextWord = captions[nextIdx];
				const boundaryMs =
					nextIdx > mappedLastIdx
						? Math.round((lastWord.endMs + nextWord.startMs) / 2)
						: lastWord.endMs;
				rawEndFrame = VOICE_LEAD_IN_FRAMES + Math.round((boundaryMs / 1000) * fps);
			} else {
				rawEndFrame = Math.round((cumChars / totalChars) * sceneFrames);
			}

			const minAllowed = startFrame + minShotFrames;
			const maxAllowed = sceneFrames - remainingShots * minShotFrames;
			endFrame = Math.min(maxAllowed, Math.max(minAllowed, rawEndFrame));
		}

		const incoming =
			i === 0 ? {kind: 'cut' as ShotTransitionKind, frames: 0} : parseShotTransition(shots[i - 1].transitionToNext);

		windows.push({
			shot: shots[i],
			shotIndex: i,
			startFrame,
			endFrame,
			durationFrames: Math.max(1, endFrame - startFrame),
			transitionInKind: incoming.kind,
			transitionInFrames: incoming.frames,
		});

		startFrame = endFrame;
	}

	return windows;
};
