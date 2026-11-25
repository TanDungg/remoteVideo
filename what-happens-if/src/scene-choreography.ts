import type {Caption} from '@remotion/captions';
import {Easing, interpolate} from 'remotion';
import {getKeywordFrame} from './timing-helpers';
import type {SceneData, ShotData} from './types';

export type MascotMotion =
	| 'none'
	| 'jump-launch'
	| 'hero-moon-leap'
	| 'fall-land'
	| 'hop-settle'
	| 'check-watch'
	| 'sleep-nod'
	| 'lean-inspect'
	| 'spin-balance'
	| 'push-brace'
	| 'rub-eyes-startle'
	| 'point-up'
	| 'follow-arc'
	| 'yawn-confused'
	| 'shrug-both'
	| 'present-to-viewer';

export type MascotProp = 'none' | 'phone' | 'backpack' | 'watch-glow';

export type LongStageMode =
	| 'hero-simulation'
	| 'mascot-left'
	| 'mascot-right-interact'
	| 'zoom-focus'
	| 'split-arena'
	| 'outro-stage';

export type SceneChoreography = {
	readonly stageMode: LongStageMode;
	readonly motion: MascotMotion;
	readonly prop: MascotProp;
	readonly facing: 'left' | 'right';
	readonly lookX: number;
	readonly lookY: number;
	readonly triggerFrame: number;
};

const INTERNAL_CHAPTER_NAMES = new Set([
	'hook',
	'setup',
	'consequence',
	'twist',
	'outro',
	'twist and outro',
	'intro',
	'conclusion',
	'cta',
]);

/** Returns only intentional audience-facing chapter titles; hides internal storyboard labels. */
export const formatAudienceChapterTitle = (chapter: string): string | null => {
	const cleaned = chapter.trim();
	if (!cleaned) {
		return null;
	}
	if (INTERNAL_CHAPTER_NAMES.has(cleaned.toLowerCase())) {
		return null;
	}
	return cleaned;
};

/** Shared hero lunar jump curve for EP001 opening (0..8 crouch anticipation -> 8..48 floaty leap -> land). */
export const getHeroOpeningJump = (frame: number) => {
	const crouchEnd = 8;
	const landFrame = 48;

	if (frame < crouchEnd) {
		const crouch = interpolate(frame, [0, crouchEnd], [0.22, 0.94], {
			extrapolateLeft: 'clamp',
			extrapolateRight: 'clamp',
			easing: Easing.inOut(Easing.quad),
		});
		return {crouch, jumpY: 0, arcT: 0, landFrame};
	}

	if (frame <= landFrame) {
		const rawT = interpolate(frame, [crouchEnd, landFrame], [0, 1], {
			extrapolateLeft: 'clamp',
			extrapolateRight: 'clamp',
		});
		// Exponent < 1 widens apex hang time for low-gravity lunar feel
		const shapedArc = Math.sin(rawT * Math.PI) ** 0.7;
		return {
			crouch: 0,
			jumpY: -365 * shapedArc,
			arcT: rawT,
			landFrame,
		};
	}

	return {crouch: 0, jumpY: 0, arcT: 1, landFrame};
};

const KEYWORDS_BY_MOTION: Record<MascotMotion, readonly string[]> = {
	none: [],
	'jump-launch': ['jump'],
	'hero-moon-leap': ['six', 'higher', 'jump'],
	'fall-land': ['spacesuit', 'deadly', 'vacuum'],
	'hop-settle': ['float', 'away', 'grounded'],
	'check-watch': ['watch', 'phone', 'second', 'seconds', 'birthday'],
	'sleep-nod': ['sleep', 'tired', 'energy', 'recover'],
	'lean-inspect': ['clock', 'curious', 'weigh', 'scale'],
	'spin-balance': ['faster', 'twice', 'thirty-three', 'sixteen', 'handle'],
	'push-brace': ['collide', 'disaster', 'hurricane', 'doubles'],
	'rub-eyes-startle': ['twice', 'second'],
	'point-up': ['twelve', 'shrinks'],
	'follow-arc': ['darkness', 'night', 'twenty-four', 'twice'],
	'yawn-confused': ['adjust', 'cannot'],
	'shrug-both': ['necessarily', 'bedtimes'],
	'present-to-viewer': ['watch', 'full'],
};

/** Derives expressive character performance & stage framing from scene metadata and real audio captions. */
export const getSceneChoreography = ({
	episodeSlug,
	scene,
	sceneIndex,
	captions,
	fps,
}: {
	readonly episodeSlug: string;
	readonly scene: SceneData;
	readonly sceneIndex: number;
	readonly captions: readonly Caption[];
	readonly fps: number;
}): SceneChoreography => {
	const idea = (scene.visualConfig.customVisualIdea ?? '').toLowerCase();
	const narr = scene.narration.toLowerCase();

	let motion: MascotMotion = 'lean-inspect';
	let prop: MascotProp = 'none';
	let stageMode: LongStageMode = 'mascot-left';
	let facing: 'left' | 'right' = 'right';
	let lookX = 3;
	let lookY = -1;

	if (episodeSlug === 'ep001') {
		if (scene.id === 'scene-01') {
			motion = 'jump-launch';
			lookX = 4;
			lookY = -6;
		} else if (scene.id === 'scene-02') {
			motion = 'lean-inspect';
			lookX = 2;
			lookY = -6;
		} else if (scene.id === 'scene-03') {
			motion = 'hero-moon-leap';
			lookX = 3;
			lookY = -5;
		} else if (scene.id === 'scene-04') {
			motion = 'fall-land';
			lookX = 2;
			lookY = 4;
		} else if (scene.id === 'scene-05') {
			motion = 'lean-inspect';
			lookX = 2;
			lookY = -4;
		}
	} else {
		if (scene.layout === 'outro-twist') {
			stageMode = 'outro-stage';
			motion = 'lean-inspect';
			lookX = 5;
			lookY = -1;
		} else if (scene.layout === 'split-compare' && scene.id !== 'scene-10') {
			stageMode = 'split-arena';
		} else if (
			idea.includes('two short arcs') ||
			idea.includes('cross section') ||
			idea.includes('co-rotating') ||
			idea.includes('top-down rotating') ||
			idea.includes('orbital') ||
			idea.includes('3340') ||
			idea.includes('1670') ||
			idea.includes('365 to 730') ||
			scene.id === 'scene-10' ||
			scene.id === 'scene-11'
		) {
			stageMode = 'hero-simulation';
		} else if (
			idea.includes('warning') ||
			idea.includes('storm') ||
			idea.includes('myth') ||
			scene.layout === 'warning-alert' ||
			idea.includes('diverse ecosystem')
		) {
			stageMode = 'zoom-focus';
		} else if (
			sceneIndex % 2 === 1 ||
			idea.includes('scale beneath') ||
			idea.includes('phone') ||
			idea.includes('brain-shaped') ||
			idea.includes('stopwatch')
		) {
			stageMode = 'mascot-right-interact';
			facing = 'left';
			lookX = -4;
		}

		if (idea.includes('phone')) {
			motion = 'check-watch';
			prop = 'phone';
			lookX = 5;
			lookY = 4;
		} else if (narr.includes('watch') || idea.includes('stopwatch')) {
			motion = 'check-watch';
			prop = 'watch-glow';
			lookX = 4;
			lookY = -4;
		} else if (idea.includes('backpack') || scene.characterEmotion === 'tired') {
			motion = 'sleep-nod';
			prop = idea.includes('backpack') ? 'backpack' : 'none';
			lookY = 3;
		} else if (idea.includes('scale beneath')) {
			motion = 'hop-settle';
			lookY = 5;
		} else if (idea.includes('hops') || narr.includes('float away')) {
			motion = 'hop-settle';
			lookX = 4;
			lookY = -2;
		} else if (
			idea.includes('spins faster') ||
			idea.includes('3340') ||
			idea.includes('1670')
		) {
			motion = 'spin-balance';
			lookY = -3;
		} else if (
			scene.characterPose === 'bracing' ||
			scene.layout === 'warning-alert'
		) {
			motion = 'push-brace';
		} else if (scene.characterPose === 'curious' && narr.includes('sunrise')) {
			motion = 'check-watch';
			prop = 'watch-glow';
			lookX = 4;
			lookY = -6;
		}
	}

	const keywords = KEYWORDS_BY_MOTION[motion];
	const triggerFrame =
		keywords.length > 0
			? getKeywordFrame({
					captions,
					keywords,
					fps,
					fallbackFrame: 16,
				})
			: 16;

	return {
		stageMode,
		motion,
		prop,
		facing,
		lookX,
		lookY,
		triggerFrame,
	};
};

export type CameraMotionTransform = {
	readonly scale: number;
	readonly translateX: number;
	readonly translateY: number;
};

/** Parses semantic cameraDirection string into deterministic continuous transform over the shot window. */
export const getShotCameraTransform = ({
	cameraDirection,
	frame,
	shotFrames,
	followOffsetY,
}: {
	readonly cameraDirection: string;
	readonly frame: number;
	readonly shotFrames: number;
	readonly followOffsetY: number | null;
}): CameraMotionTransform => {
	const dir = cameraDirection.toLowerCase();
	const safeLen = Math.max(12, shotFrames);
	const progress = interpolate(frame, [0, safeLen], [0, 1], {
		extrapolateLeft: 'clamp',
		extrapolateRight: 'clamp',
		easing: Easing.out(Easing.quad),
	});

	let scale = 1;
	let translateX = 0;
	let translateY = 0;

	if (
		dir.includes('start on the character') &&
		(dir.includes('pull back') || dir.includes('reveal'))
	) {
		const pullT = interpolate(progress, [0.28, 0.84], [0, 1], {
			extrapolateLeft: 'clamp',
			extrapolateRight: 'clamp',
			easing: Easing.out(Easing.cubic),
		});
		scale = interpolate(pullT, [0, 1], [1.14, 1]);
		translateY = interpolate(pullT, [0, 1], [-58, 0]);
	} else if (
		dir.includes('zoom-in') ||
		dir.includes('zoom in') ||
		dir.includes('zoom toward') ||
		dir.includes('push-in') ||
		dir.includes('push in') ||
		dir.includes('close-up') ||
		dir.includes('close up') ||
		dir.includes('focus')
	) {
		scale = interpolate(progress, [0, 1], [1, 1.065]);
	} else if (
		dir.includes('zoom-out') ||
		dir.includes('zoom out') ||
		dir.includes('pull-out') ||
		dir.includes('pull out') ||
		dir.includes('pull back') ||
		dir.includes('wide shot') ||
		dir.includes('reveal')
	) {
		scale = interpolate(progress, [0, 1], [1.065, 1]);
	}

	if (dir.includes('pan-left') || dir.includes('pan left')) {
		translateX = interpolate(progress, [0, 1], [14, -14]);
	} else if (dir.includes('pan-right') || dir.includes('pan right')) {
		translateX = interpolate(progress, [0, 1], [-14, 14]);
	}

	if (dir.includes('tilt-up') || dir.includes('tilt up') || dir.includes('rise')) {
		translateY = interpolate(progress, [0, 1], [14, -8]);
	} else if (dir.includes('tilt-down') || dir.includes('tilt down')) {
		translateY = interpolate(progress, [0, 1], [-10, 12]);
	}

	if (dir.includes('follow') || dir.includes('track')) {
		translateY += -(followOffsetY ?? 0) * 0.35;
	}

	if (dir.includes('shake') || dir.includes('impact')) {
		const decay = interpolate(frame, [0, 14], [1, 0], {
			extrapolateLeft: 'clamp',
			extrapolateRight: 'clamp',
		});
		translateX += Math.sin(frame * 2.2) * 5 * decay;
		translateY += Math.cos(frame * 2.8) * 4 * decay;
	}

	return {scale, translateX, translateY};
};

/** Derives shot-level character motion, prop, gaze, and non-repetitive framing for Schema 2.0 episodes. */
export const getShotChoreography = ({
	shot,
	shotIndex,
	sceneIndex,
	shotFrames,
	shotStartFrame,
	captions,
	fps,
	sceneTriggerFallback,
}: {
	readonly shot: ShotData;
	readonly shotIndex: number;
	readonly sceneIndex: number;
	readonly shotFrames: number;
	readonly shotStartFrame: number;
	readonly captions: readonly Caption[];
	readonly fps: number;
	readonly sceneTriggerFallback: number | null;
}): SceneChoreography => {
	const actionText = shot.characterAction.toLowerCase();
	const visualText = shot.visualIdea.toLowerCase();
	const camText = shot.cameraDirection.toLowerCase();

	let motion: MascotMotion = 'lean-inspect';
	if (
		actionText.includes('rub') ||
		actionText.includes('jumps backward') ||
		actionText.includes('recoils')
	) {
		motion = 'rub-eyes-startle';
	} else if (
		actionText.includes('points at the two options') ||
		actionText.includes('toward the viewer')
	) {
		motion = 'present-to-viewer';
	} else if (
		actionText.includes('both options') ||
		actionText.includes('shrugs')
	) {
		motion = 'shrug-both';
	} else if (actionText.includes('yawn')) {
		motion = 'yawn-confused';
	} else if (
		actionText.includes('back and forth') ||
		actionText.includes('one bed to the other') ||
		actionText.includes('turn to follow') ||
		actionText.includes('turns to follow')
	) {
		motion = 'follow-arc';
	} else if (
		actionText.includes('points') &&
		(camText.includes('above') || visualText.includes('counter'))
	) {
		motion = 'point-up';
	} else if (actionText.includes('giant leap') || actionText.includes('high jump')) {
		motion = 'hero-moon-leap';
	} else if (
		actionText.includes('jump') ||
		actionText.includes('leap') ||
		actionText.includes('bounce') ||
		actionText.includes('hop')
	) {
		motion = 'hop-settle';
	} else if (
		actionText.includes('fall') ||
		actionText.includes('drop') ||
		actionText.includes('plummet') ||
		actionText.includes('land')
	) {
		motion = 'fall-land';
	} else if (
		shot.characterEmotion === 'tired' ||
		shot.characterPose === 'exhausted' ||
		actionText.includes('sleep') ||
		actionText.includes('drowsy')
	) {
		motion = 'sleep-nod';
	} else if (
		actionText.includes('watch') ||
		actionText.includes('phone') ||
		actionText.includes('check time') ||
		actionText.includes('timer')
	) {
		motion = 'check-watch';
	} else if (
		actionText.includes('spin') ||
		actionText.includes('sway') ||
		actionText.includes('balance') ||
		actionText.includes('wind') ||
		actionText.includes('float')
	) {
		motion = 'spin-balance';
	} else if (
		shot.characterPose === 'bracing' ||
		shot.layout === 'warning-alert' ||
		actionText.includes('push') ||
		actionText.includes('brace') ||
		actionText.includes('recoil')
	) {
		motion = 'push-brace';
	}

	let prop: MascotProp = 'none';
	if (actionText.includes('phone')) {
		prop = 'phone';
	} else if (actionText.includes('backpack') || actionText.includes('school')) {
		prop = 'backpack';
	} else if (actionText.includes('watch') || actionText.includes('wrist')) {
		prop = 'watch-glow';
	}

	let stageMode: LongStageMode = 'mascot-left';
	if (shot.layout === 'outro-twist') {
		stageMode = 'outro-stage';
	} else if (shot.layout === 'split-compare') {
		stageMode = 'split-arena';
	} else if (
		shot.layout === 'warning-alert' ||
		camText.includes('zoom-in') ||
		camText.includes('push') ||
		camText.includes('close')
	) {
		stageMode = 'zoom-focus';
	} else if (shot.layout === 'hook-title' || shot.layout === 'timeline-flow') {
		stageMode = shotIndex % 2 === 0 ? 'hero-simulation' : 'mascot-right-interact';
	} else if ((sceneIndex + shotIndex) % 2 === 1) {
		stageMode = 'mascot-right-interact';
	}

	const facing: 'left' | 'right' = stageMode === 'mascot-right-interact' ? 'left' : 'right';
	const lookX = facing === 'left' ? -4 : 4;
	const lookY =
		motion === 'point-up'
			? -6
			: actionText.includes('up') ||
				  visualText.includes('sky') ||
				  visualText.includes('orbit') ||
				  visualText.includes('sun')
				? -5
				: -1;

	const shotLower = shot.narrationSegment.toLowerCase();
	const cues = KEYWORDS_BY_MOTION[motion].filter((k) => shotLower.includes(k));
	const globalCue =
		cues.length > 0 && captions.length > 0
			? getKeywordFrame({
					captions,
					keywords: cues,
					fps,
					fallbackFrame: shotStartFrame + (sceneTriggerFallback ?? Math.round(shotFrames * 0.4)),
				})
			: shotStartFrame + (sceneTriggerFallback ?? Math.round(shotFrames * 0.35));
	const triggerFrame = Math.max(
		4,
		Math.min(shotFrames - 8, globalCue - shotStartFrame),
	);

	return {
		stageMode,
		motion,
		prop,
		facing,
		lookX,
		lookY,
		triggerFrame,
	};
};
