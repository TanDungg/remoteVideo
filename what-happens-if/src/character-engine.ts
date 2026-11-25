import type {Caption} from '@remotion/captions';
import {Easing, interpolate} from 'remotion';
import {VOICE_LEAD_IN_FRAMES} from './timing-helpers';
import {
	type CharacterActionItem,
	type CharacterEmotion,
	type CharacterPose,
	type SceneData,
	type ShotData,
	type SupportedCharacterAction,
	type WorldEventSpec,
	isSupportedCharacterAction,
	suggestSupportedAction,
} from './types';

export type TargetCoord = {
	readonly id: string;
	readonly x: number;
	readonly y: number;
	readonly label: string;
};

export type RigState = {
	readonly bodyX: number;
	readonly bodyY: number;
	readonly bodyScaleX: number;
	readonly bodyScaleY: number;
	readonly facing: 'left' | 'right';
	readonly hipDropY: number;
	readonly torsoTilt: number;
	readonly shoulderShiftY: number;
	readonly headX: number;
	readonly headY: number;
	readonly headTilt: number;
	readonly headShakeX: number;
	readonly headNodY: number;
	readonly eyeGazeX: number;
	readonly eyeGazeY: number;
	readonly eyeScaleY: number;
	readonly mouthMode: 'auto' | 'yawn' | 'shocked-o' | 'neutral' | 'happy';
	readonly faceSymmetric: boolean;
	readonly leftUpperArm: number;
	readonly leftForearm: number;
	readonly rightUpperArm: number;
	readonly rightForearm: number;
	readonly leftThigh: number;
	readonly leftShin: number;
	readonly rightThigh: number;
	readonly rightShin: number;
	readonly postureLabel: string;
	readonly activeActionType: string;
	readonly activeTargetId: string | null;
	readonly activeTargetCoord: TargetCoord | null;
	readonly dustProgress: number;
	readonly showZzz: boolean;
	readonly showShockLines: boolean;
};

export type ScheduledAction = {
	readonly action: CharacterActionItem;
	readonly index: number;
	readonly startFrame: number;
	readonly endFrame: number;
	readonly isSupported: boolean;
	readonly suggestedAction: SupportedCharacterAction | null;
};

export type UnsupportedActionReport = {
	readonly shotId: string;
	readonly actionType: string;
	readonly suggestedAction: SupportedCharacterAction;
};

export type WorldEventState = {
	readonly event: WorldEventSpec;
	readonly progress: number;
	readonly startFrame: number;
	readonly endFrame: number;
	readonly active: boolean;
};

export type ShotPerformance = {
	readonly rig: RigState;
	readonly scheduledActions: readonly ScheduledAction[];
	readonly worldEvents: readonly WorldEventState[];
	readonly targets: Record<string, TargetCoord>;
	readonly anchorX: number;
	readonly anchorBottomY: number;
	readonly mascotSize: number;
	readonly stageMode: 'left' | 'right' | 'center';
	readonly unsupportedActions: readonly UnsupportedActionReport[];
};

const normalizeWordToken = (text: string): string =>
	text.toLowerCase().replace(/[^a-z0-9]/g, '');

export const findPhraseWindow = ({
	captions,
	phrase,
	fps,
	shotStartFrame,
	shotFrames,
	fallbackStartRatio,
	fallbackEndRatio,
}: {
	readonly captions: readonly Caption[];
	readonly phrase: string | null;
	readonly fps: number;
	readonly shotStartFrame: number;
	readonly shotFrames: number;
	readonly fallbackStartRatio: number;
	readonly fallbackEndRatio: number;
}): {readonly startFrame: number; readonly endFrame: number} => {
	const safeStart = Math.round(shotFrames * fallbackStartRatio);
	const safeEnd = Math.max(safeStart + 10, Math.round(shotFrames * fallbackEndRatio));

	if (!phrase || captions.length === 0) {
		return {startFrame: safeStart, endFrame: safeEnd};
	}

	const targetWords = phrase
		.split(/\s+/)
		.map(normalizeWordToken)
		.filter(Boolean);
	if (targetWords.length === 0) {
		return {startFrame: safeStart, endFrame: safeEnd};
	}

	const capWords = captions.map((c) => normalizeWordToken(c.text));

	// Prefer match inside the current shot frame interval
	let bestMatchIdx = -1;
	for (let i = 0; i <= capWords.length - targetWords.length; i++) {
		let ok = true;
		for (let j = 0; j < targetWords.length; j++) {
			if (
				capWords[i + j] !== targetWords[j] &&
				!capWords[i + j].includes(targetWords[j])
			) {
				ok = false;
				break;
			}
		}
		if (!ok) {
			continue;
		}
		const localStart =
			VOICE_LEAD_IN_FRAMES +
			Math.round((captions[i].startMs / 1000) * fps) -
			shotStartFrame;
		if (localStart >= -6 && localStart <= shotFrames) {
			bestMatchIdx = i;
			break;
		}
		if (bestMatchIdx === -1) {
			bestMatchIdx = i;
		}
	}

	if (bestMatchIdx === -1) {
		return {startFrame: safeStart, endFrame: safeEnd};
	}

	const firstCap = captions[bestMatchIdx];
	const lastCap = captions[bestMatchIdx + targetWords.length - 1];
	const rawStart =
		VOICE_LEAD_IN_FRAMES +
		Math.round((firstCap.startMs / 1000) * fps) -
		shotStartFrame;
	const rawEnd =
		VOICE_LEAD_IN_FRAMES +
		Math.round((lastCap.endMs / 1000) * fps) -
		shotStartFrame;

	const startFrame = Math.max(0, Math.min(shotFrames - 10, rawStart));
	const endFrame = Math.max(
		startFrame + 12,
		Math.min(shotFrames, Math.max(rawEnd + 4, startFrame + 16)),
	);
	return {startFrame, endFrame};
};

export const evaluateWorldEvents = ({
	events,
	captions,
	fps,
	shotStartFrame,
	shotFrames,
	frame,
}: {
	readonly events: readonly WorldEventSpec[];
	readonly captions: readonly Caption[];
	readonly fps: number;
	readonly shotStartFrame: number;
	readonly shotFrames: number;
	readonly frame: number;
}): readonly WorldEventState[] => {
	return events.map((event, idx) => {
		const count = events.length;
		const defStart = idx === 0 ? 0 : idx / count;
		const defEnd = Math.min(1, (idx + 1) / count + 0.15);
		const win = findPhraseWindow({
			captions,
			phrase: event.syncToText,
			fps,
			shotStartFrame,
			shotFrames,
			fallbackStartRatio: defStart,
			fallbackEndRatio: defEnd,
		});
		// Ensure opening hook world event is visible right from Frame 0 without dead delay
		const startFrame = idx === 0 && win.startFrame <= 14 ? 0 : win.startFrame;
		const endFrame = Math.max(startFrame + 14, win.endFrame);
		const rawProgress = interpolate(frame, [startFrame, endFrame], [0, 1], {
			extrapolateLeft: 'clamp',
			extrapolateRight: 'clamp',
			easing: Easing.out(Easing.cubic),
		});
		const progress =
			idx === 0 && startFrame === 0 && event.type === 'object_disappear'
				? Math.max(0.12, rawProgress)
				: rawProgress;
		return {
			event,
			progress,
			startFrame,
			endFrame,
			active: frame >= startFrame,
		};
	});
};

export const resolveSceneTargets = ({
	shot,
	scene,
	shotIndex,
	isShort,
	frame,
	shotFrames,
	worldEvents,
	stageMode,
}: {
	readonly shot: ShotData;
	readonly scene: SceneData | null;
	readonly shotIndex: number;
	readonly isShort: boolean;
	readonly frame: number;
	readonly shotFrames: number;
	readonly worldEvents: readonly WorldEventState[];
	readonly stageMode: 'left' | 'right' | 'center' | null;
}): Record<string, TargetCoord> => {
	const stageW = isShort ? 1080 : 1920;
	const hasTwoLineHeadline = shotIndex === 0 && (scene?.headline.length ?? 0) > 20;
	const visualTopY = isShort
		? shotIndex === 0
			? hasTwoLineHeadline
				? 400
				: 292
			: 175
		: 340;
	// When mascot stands on the right in 16:9, the visual stage sits on the left
	const visualCenterX = isShort ? 540 : stageMode === 'right' ? 680 : 1220;

	const sunriseEvent = worldEvents.find((w) => w.event.type === 'sunrise_cycle');
	const dayNightEvent = worldEvents.find(
		(w) => w.event.type === 'day_night_transition',
	);

	// Dynamic sun position tracks sunrise_cycle or day_night_transition arc in screen coordinates
	let sunX = visualCenterX;
	let sunY = visualTopY + 150;
	if (sunriseEvent) {
		const p = sunriseEvent.progress;
		const isSecond = p >= 0.5;
		const u = isSecond ? (p - 0.5) * 2 : p * 2;
		sunX = isShort
			? interpolate(u, [0, 1], isSecond ? [493, 708] : [203, 419])
			: visualCenterX - 140 + u * 280;
		sunY = visualTopY + 245 - Math.sin(u * Math.PI) * 140;
	} else if (dayNightEvent) {
		const u = (frame / Math.max(20, shotFrames - 4)) % 1;
		const dayU = Math.min(1, u / 0.5);
		sunX = isShort
			? interpolate(dayU, [0, 1], [195, 885])
			: visualCenterX - 240 + dayU * 480;
		sunY = visualTopY + 230 - Math.sin(dayU * Math.PI) * 148;
	}

	const baseTargets: Record<string, TargetCoord> = isShort
		? {
				window: {id: 'window', x: 449, y: visualTopY + 167, label: 'WINDOW'},
				curtain: {id: 'curtain', x: 245, y: visualTopY + 150, label: 'CURTAIN'},
				sun: {id: 'sun', x: sunX, y: sunY, label: 'SUN'},
				moon: {id: 'moon', x: 645, y: visualTopY + 110, label: 'MOON'},
				sky: {id: 'sky', x: 540, y: visualTopY + 115, label: 'SKY'},
				horizon: {id: 'horizon', x: 540, y: visualTopY + 205, label: 'HORIZON'},
				ocean: {id: 'ocean', x: 540, y: visualTopY + 255, label: 'OCEAN'},
				waves: {id: 'waves', x: 540, y: visualTopY + 255, label: 'WAVES'},
				counter: {id: 'counter', x: 560, y: visualTopY + 150, label: 'COUNTER'},
				earth: {id: 'earth', x: 320, y: visualTopY + 168, label: 'EARTH'},
				clock_12h: {id: 'clock_12h', x: 290, y: visualTopY + 165, label: '12H CLOCK'},
				clock_24h: {
					id: 'clock_24h',
					x: shot.visualIdea.toLowerCase().includes('window')
						? 871
						: shot.visualIdea.toLowerCase().includes('overtakes')
							? 540
							: 790,
					y: visualTopY + 160,
					label: '24H CLOCK',
				},
				bed_left: {id: 'bed_left', x: 168, y: 1232, label: 'BED #1'},
				bed_right: {id: 'bed_right', x: 912, y: 1232, label: 'BED #2'},
				sleep_one: {id: 'sleep_one', x: 290, y: visualTopY + 165, label: 'ONE SLEEP'},
				sleep_split: {id: 'sleep_split', x: 790, y: visualTopY + 165, label: 'SPLIT SLEEP'},
				sunrise_option: {id: 'sunrise_option', x: 168, y: 1232, label: 'SUNRISE'},
				body_clock_option: {id: 'body_clock_option', x: 912, y: 1232, label: 'BODY CLOCK'},
				full_episode_cta: {id: 'full_episode_cta', x: 540, y: visualTopY + 115, label: 'FULL EPISODE'},
				tide_graph: {id: 'tide_graph', x: 540, y: visualTopY + 170, label: 'TIDE GRAPH'},
				owl: {id: 'owl', x: 330, y: visualTopY + 145, label: 'OWL'},
				mouse: {id: 'mouse', x: 690, y: visualTopY + 215, label: 'MOUSE'},
				calendar: {id: 'calendar', x: 540, y: visualTopY + 165, label: 'CALENDAR'},
				eclipse: {id: 'eclipse', x: 540, y: visualTopY + 160, label: 'ECLIPSE'},
				gyroscope: {id: 'gyroscope', x: 540, y: visualTopY + 165, label: 'AXIAL TILT'},
				coast: {id: 'coast', x: 540, y: visualTopY + 220, label: 'COAST'},
				port: {id: 'port', x: 540, y: visualTopY + 185, label: 'PORT'},
				viewer: {id: 'viewer', x: 540, y: 1030, label: 'VIEWER'},
			}
		: {
				window: {id: 'window', x: visualCenterX - 30, y: 490, label: 'WINDOW'},
				curtain: {id: 'curtain', x: visualCenterX - 180, y: 470, label: 'CURTAIN'},
				sun: {id: 'sun', x: sunX, y: sunY, label: 'SUN'},
				moon: {id: 'moon', x: visualCenterX + 140, y: 440, label: 'MOON'},
				sky: {id: 'sky', x: visualCenterX, y: 440, label: 'SKY'},
				horizon: {id: 'horizon', x: visualCenterX, y: 540, label: 'HORIZON'},
				ocean: {id: 'ocean', x: visualCenterX, y: 600, label: 'OCEAN'},
				waves: {id: 'waves', x: visualCenterX, y: 600, label: 'WAVES'},
				counter: {id: 'counter', x: visualCenterX + 60, y: 520, label: 'COUNTER'},
				earth: {id: 'earth', x: visualCenterX - 120, y: 520, label: 'EARTH'},
				clock_12h: {id: 'clock_12h', x: visualCenterX - 240, y: 520, label: '12H CLOCK'},
				clock_24h: {id: 'clock_24h', x: visualCenterX + 240, y: 520, label: '24H CLOCK'},
				bed_left: {id: 'bed_left', x: visualCenterX - 240, y: 540, label: 'BED #1'},
				bed_right: {id: 'bed_right', x: visualCenterX + 240, y: 540, label: 'BED #2'},
				sleep_one: {id: 'sleep_one', x: visualCenterX - 240, y: 540, label: 'ONE SLEEP'},
				sleep_split: {id: 'sleep_split', x: visualCenterX + 240, y: 540, label: 'SPLIT SLEEP'},
				sunrise_option: {id: 'sunrise_option', x: visualCenterX - 240, y: 540, label: 'SUNRISE'},
				body_clock_option: {id: 'body_clock_option', x: visualCenterX + 240, y: 540, label: 'BODY CLOCK'},
				full_episode_cta: {id: 'full_episode_cta', x: visualCenterX, y: 540, label: 'FULL EPISODE'},
				tide_graph: {id: 'tide_graph', x: visualCenterX, y: 540, label: 'TIDE GRAPH'},
				owl: {id: 'owl', x: visualCenterX - 170, y: 495, label: 'OWL'},
				mouse: {id: 'mouse', x: visualCenterX + 160, y: 590, label: 'MOUSE'},
				calendar: {id: 'calendar', x: visualCenterX, y: 530, label: 'CALENDAR'},
				eclipse: {id: 'eclipse', x: visualCenterX, y: 525, label: 'ECLIPSE'},
				gyroscope: {id: 'gyroscope', x: visualCenterX, y: 520, label: 'AXIAL TILT'},
				coast: {id: 'coast', x: visualCenterX, y: 575, label: 'COAST'},
				port: {id: 'port', x: visualCenterX, y: 555, label: 'PORT'},
				viewer: {id: 'viewer', x: stageW * 0.5, y: 480, label: 'VIEWER'},
			};

	return baseTargets;
};

const getBasePostureAngles = (pose: CharacterPose, frame: number) => {
	const slow = Math.sin(frame * 0.13);
	const wave = Math.sin(frame * 0.2);

	switch (pose) {
		case 'curious':
			return {
				torsoTilt: -3 + slow * 2,
				headTilt: -8 + slow * 2.5,
				leftUpperArm: 16 + slow * 2.5,
				leftForearm: -20,
				rightUpperArm: -34 + wave * 3,
				rightForearm: -122 + wave * 4,
				leftThigh: 11,
				leftShin: 3,
				rightThigh: -12,
				rightShin: 4,
			};
		case 'explaining':
			return {
				torsoTilt: 3 + slow * 2,
				headTilt: wave * 3.5,
				leftUpperArm: 16 + slow * 4,
				leftForearm: -32 + wave * 5,
				rightUpperArm: -40 - wave * 8,
				rightForearm: -56 - wave * 8,
				leftThigh: 12,
				leftShin: 3,
				rightThigh: -12,
				rightShin: 3,
			};
		case 'pointing':
			return {
				torsoTilt: 4 + slow * 1.5,
				headTilt: -4 + slow * 2,
				leftUpperArm: 16 + slow * 3,
				leftForearm: -20,
				rightUpperArm: -116 + wave * 5,
				rightForearm: -14,
				leftThigh: 13,
				leftShin: 3,
				rightThigh: -13,
				rightShin: 3,
			};
		case 'running':
			return {
				torsoTilt: 14,
				headTilt: -6,
				leftUpperArm: Math.sin(frame * 0.6) * 44,
				leftForearm: -64,
				rightUpperArm: -Math.sin(frame * 0.6) * 44,
				rightForearm: -64,
				leftThigh: Math.sin(frame * 0.6) * 40,
				leftShin: 24,
				rightThigh: -Math.sin(frame * 0.6) * 40,
				rightShin: 24,
			};
		case 'exhausted':
			return {
				torsoTilt: 15 + slow * 2.5,
				headTilt: 14 + slow * 4,
				leftUpperArm: 10 + slow * 2,
				leftForearm: -16,
				rightUpperArm: -13 - slow * 2,
				rightForearm: -18,
				leftThigh: 15,
				leftShin: 8,
				rightThigh: -14,
				rightShin: 10,
			};
		case 'bracing':
			return {
				torsoTilt: -8 + slow * 2,
				headTilt: -5 + slow * 2,
				leftUpperArm: -16 + slow * 3,
				leftForearm: -98,
				rightUpperArm: -44 - slow * 3,
				rightForearm: -88,
				leftThigh: 18,
				leftShin: 6,
				rightThigh: -20,
				rightShin: 10,
			};
		case 'mindblown':
			return {
				torsoTilt: -5 + slow * 2,
				headTilt: -7 + slow * 2.5,
				leftUpperArm: -28 + slow * 3,
				leftForearm: -104,
				rightUpperArm: -62 - slow * 3,
				rightForearm: -88,
				leftThigh: 14,
				leftShin: 4,
				rightThigh: -15,
				rightShin: 5,
			};
		default:
			return {
				torsoTilt: slow * 2,
				headTilt: slow * 2,
				leftUpperArm: 15 + slow * 3,
				leftForearm: -20,
				rightUpperArm: -14 - slow * 3,
				rightForearm: -22,
				leftThigh: 10,
				leftShin: 3,
				rightThigh: -11,
				rightShin: 4,
			};
	}
};

const aimVectorAngles = ({
	shoulderWorldX,
	shoulderWorldY,
	targetX,
	targetY,
	flipX,
}: {
	readonly shoulderWorldX: number;
	readonly shoulderWorldY: number;
	readonly targetX: number;
	readonly targetY: number;
	readonly flipX: number;
}) => {
	const dx = targetX - shoulderWorldX;
	const dy = targetY - shoulderWorldY;
	const localDx = dx * flipX;
	let theta = (Math.atan2(-localDx, dy) * 180) / Math.PI;
	const useLeftArm = localDx < -18;

	// Avoid aiming straight through the white circle head vertically
	if (Math.abs(theta) > 154) {
		theta = useLeftArm ? 142 : -142;
	}

	const upper = theta + (useLeftArm ? -8 : 8);
	const forearm = useLeftArm ? 16 : -16;
	return {useLeftArm, upper, forearm};
};

const aimGazeAngles = ({
	headWorldX,
	headWorldY,
	targetX,
	targetY,
	flipX,
}: {
	readonly headWorldX: number;
	readonly headWorldY: number;
	readonly targetX: number;
	readonly targetY: number;
	readonly flipX: number;
}) => {
	const dx = (targetX - headWorldX) * flipX;
	const dy = targetY - headWorldY;
	const dist = Math.max(1, Math.hypot(dx, dy));
	const gazeX = Math.max(-9, Math.min(8, (dx / dist) * 10));
	const gazeY = Math.max(-7, Math.min(6, (dy / dist) * 8));
	const headTilt =
		Math.abs(dx) > Math.abs(dy) * 1.4
			? Math.max(-14, Math.min(14, (dx / dist) * 11))
			: Math.max(-18, Math.min(18, (dy / dist) * 18));
	const headShiftX = Math.max(-8, Math.min(8, (dx / dist) * 8));
	return {gazeX, gazeY, headTilt, headShiftX};
};

const scheduleActionsForShot = ({
	shot,
	captions,
	fps,
	shotStartFrame,
	shotFrames,
}: {
	readonly shot: ShotData;
	readonly captions: readonly Caption[];
	readonly fps: number;
	readonly shotStartFrame: number;
	readonly shotFrames: number;
}): {
	readonly scheduled: readonly ScheduledAction[];
	readonly unsupported: readonly UnsupportedActionReport[];
} => {
	const specActions = shot.characterAnimation?.actions ?? [];
	const scheduled: ScheduledAction[] = [];
	const unsupported: UnsupportedActionReport[] = [];

	if (specActions.length === 0) {
		return {scheduled, unsupported};
	}

	const count = specActions.length;
	const rawWins = specActions.map((action, i) =>
		findPhraseWindow({
			captions,
			phrase: action.syncToText,
			fps,
			shotStartFrame,
			shotFrames,
			fallbackStartRatio: i / count,
			fallbackEndRatio: (i + 1) / count,
		}),
	);

	const starts: number[] = [];
	let prevStart = 0;
	for (let i = 0; i < count; i++) {
		const action = specActions[i];
		const isImpulsive =
			action.type === 'jump_back' ||
			action.type === 'recoil' ||
			action.type === 'jump';
		const startFrame =
			i === 0
				? isImpulsive && rawWins[i].startFrame > 10
					? Math.min(shotFrames - 12, rawWins[i].startFrame)
					: 0
				: Math.max(
						prevStart + 10,
						Math.min(shotFrames - (count - i) * 10, rawWins[i].startFrame),
					);
		starts.push(startFrame);
		prevStart = startFrame;
	}

	for (let i = 0; i < count; i++) {
		const action = specActions[i];
		const startFrame = starts[i];
		const nextStart = i < count - 1 ? starts[i + 1] : shotFrames;
		const isBounded =
			action.type === 'jump_back' ||
			action.type === 'recoil' ||
			action.type === 'jump' ||
			action.type === 'shrug' ||
			action.type === 'shake_head' ||
			action.type === 'nod' ||
			action.type === 'yawn' ||
			action.type === 'pull' ||
			action.type === 'push' ||
			action.type === 'grab';
		const endFrame =
			i === count - 1
				? isBounded
					? Math.max(startFrame + 16, Math.min(shotFrames, Math.max(rawWins[i].endFrame, startFrame + 28)))
					: shotFrames
				: isBounded
					? Math.min(nextStart, Math.max(startFrame + 14, Math.min(startFrame + 38, rawWins[i].endFrame)))
					: nextStart;

		const supported = isSupportedCharacterAction(action.type);
		const suggested = supported ? null : suggestSupportedAction(action.type);
		if (!supported && suggested) {
			unsupported.push({
				shotId: shot.shotId,
				actionType: action.type,
				suggestedAction: suggested,
			});
			console.warn(
				`[CharacterEngine] Unsupported action "${action.type}" in shot "${shot.shotId}". Suggested supported action: "${suggested}". Flagged for review.`,
			);
		}

		scheduled.push({
			action,
			index: i,
			startFrame,
			endFrame,
			isSupported: supported,
			suggestedAction: suggested,
		});
	}

	return {scheduled, unsupported};
};

/** Evaluates full 2D character rig kinematics + world events aligned cleanly to voiceover timing. */
export const evaluateShotPerformance = ({
	shot,
	scene,
	shotIndex,
	shotStartFrame,
	shotFrames,
	frame,
	captions,
	fps,
	isShort,
	stageModeOverride,
}: {
	readonly shot: ShotData;
	readonly scene: SceneData;
	readonly shotIndex: number;
	readonly shotStartFrame: number;
	readonly shotFrames: number;
	readonly frame: number;
	readonly captions: readonly Caption[];
	readonly fps: number;
	readonly isShort: boolean;
	readonly stageModeOverride: 'left' | 'right' | 'center' | null;
}): ShotPerformance => {
	const rawEvents = [...(shot.worldEvents ?? []), ...(scene.worldEvents ?? [])];
	const worldEvents = evaluateWorldEvents({
		events: rawEvents,
		captions,
		fps,
		shotStartFrame,
		shotFrames,
		frame,
	});

	const targets = resolveSceneTargets({
		shot,
		scene,
		shotIndex,
		isShort,
		frame,
		shotFrames,
		worldEvents,
		stageMode: stageModeOverride,
	});

	const stageW = isShort ? 1080 : 1920;
	const startPos = shot.characterAnimation?.startPosition ?? null;
	const stageMode: 'left' | 'right' | 'center' =
		stageModeOverride ?? (isShort ? 'center' : 'left');

	const defaultAnchorX = isShort
		? 540
		: stageMode === 'right'
			? 1580
			: 340;
	const anchorX =
		!isShort && startPos && Math.abs(startPos.x - 0.5) < 0.05
			? defaultAnchorX
			: startPos
				? startPos.x <= 1.5
					? startPos.x * stageW
					: defaultAnchorX + startPos.x
				: defaultAnchorX;
	const anchorBottomY = isShort ? 445 : 175;
	const mascotSize = isShort ? 515 : 445;

	const baseFacing: 'left' | 'right' = !isShort
		? stageMode === 'right'
			? 'left'
			: 'right'
		: (startPos?.facing ?? 'right');

	const {scheduled, unsupported} = scheduleActionsForShot({
		shot,
		captions,
		fps,
		shotStartFrame,
		shotFrames,
	});

	const basePose: CharacterPose = shot.characterPose;
	const emotion: CharacterEmotion = shot.characterEmotion;
	const startleItems = scheduled.filter(
		(s) =>
			s.action.type === 'jump_back' ||
			s.action.type === 'recoil' ||
			s.action.type === 'jump',
	);
	const firstStartle = startleItems[0] ?? null;
	const lastStartle = startleItems[startleItems.length - 1] ?? null;
	const isPreStartle = firstStartle !== null && frame < firstStartle.startFrame;
	const isPostStartle = lastStartle !== null && frame >= lastStartle.endFrame;
	const effectiveBasePose: CharacterPose =
		(basePose === 'mindblown' || basePose === 'bracing') &&
		(isPreStartle || isPostStartle || startleItems.length === 0)
			? 'idle'
			: basePose;
	const poseAngles = getBasePostureAngles(effectiveBasePose, frame);
	const slowIdle = Math.sin(frame * 0.13);

	let bodyX = 0;
	let bodyY = 0;
	let bodyScaleX = 1;
	let bodyScaleY = 1;
	const facing: 'left' | 'right' = baseFacing;
	const flipX = facing === 'left' ? -1 : 1;
	let hipDropY = 0;
	let torsoTilt = poseAngles.torsoTilt;
	let shoulderShiftY = 0;
	let headX = 0;
	let headY = 0;
	let headTilt = poseAngles.headTilt;
	let headShakeX = 0;
	let headNodY = 0;
	let eyeGazeX = 2;
	let eyeGazeY = 0;
	let eyeScaleY = emotion === 'tired' ? 0.5 : 1;
	let mouthMode: RigState['mouthMode'] = 'auto';
	let faceSymmetric = false;
	let leftUpperArm = poseAngles.leftUpperArm;
	let leftForearm = poseAngles.leftForearm;
	let rightUpperArm = poseAngles.rightUpperArm;
	let rightForearm = poseAngles.rightForearm;
	let leftThigh = poseAngles.leftThigh;
	let leftShin = poseAngles.leftShin;
	let rightThigh = poseAngles.rightThigh;
	let rightShin = poseAngles.rightShin;
	let dustProgress = 0;
	let showZzz = false;
	let showShockLines =
		basePose === 'mindblown' && !isPreStartle && !isPostStartle && startleItems.length > 0;
	let postureLabel: string = startPos?.posture ?? 'standing';

	// Estimate Mascot shoulder & head world coordinates for exact geometric IK/gaze aiming
	const svgH = (mascotSize * 440) / 360;
	const svgTopY = (isShort ? 1920 : 1080) - anchorBottomY - svgH;
	const shoulderWorldY = svgTopY + (176 / 440) * svgH;
	const headWorldY = svgTopY + (114 / 440) * svgH;

	const currentIdx = Math.max(
		0,
		scheduled.findIndex((s) => frame >= s.startFrame && frame < s.endFrame),
	);
	const activeItem =
		scheduled[currentIdx] ??
		(frame >= (scheduled[scheduled.length - 1]?.endFrame ?? 0)
			? scheduled[scheduled.length - 1]
			: scheduled[0]);

	// Accumulate persistent root displacement & posture continuity from earlier completed actions
	let cumBodyX = 0;
	let cumHipDrop = startPos?.posture === 'sitting' ? 52 : 0;

	for (const item of scheduled) {
		if (!item.isSupported) {
			continue;
		}
		const act = item.action;
		const intensity = act.intensity ?? 1;
		const len = Math.max(12, item.endFrame - item.startFrame);
		const localF = frame - item.startFrame;

		// Completed prior actions contribute continuous displacement / posture state
		if (frame >= item.endFrame) {
			if (act.type === 'jump_back' || act.type === 'recoil') {
				cumBodyX -= (act.type === 'jump_back' ? 48 : 26) * intensity;
			} else if (act.type === 'walk_to' || act.type === 'run') {
				const t = act.target ? targets[act.target] : null;
				if (t) {
					const stopX = t.x > anchorX ? t.x - 160 : t.x + 160;
					cumBodyX = Math.max(-180, Math.min(180, stopX - anchorX));
				}
			} else if (act.type === 'sit_down') {
				cumHipDrop = 52;
				postureLabel = 'sitting';
			} else if (act.type === 'stand_up') {
				cumHipDrop = 0;
				postureLabel = 'standing';
			} else if (act.type === 'lie_down') {
				postureLabel = 'lying';
			}
			continue;
		}

		if (frame < item.startFrame) {
			continue;
		}

		const t = interpolate(localF, [0, len], [0, 1], {
			extrapolateLeft: 'clamp',
			extrapolateRight: 'clamp',
		});
		const easeIn = item.startFrame === 0 ? 1 : Math.min(1, localF / 6);
		const isLastItem = item.index === scheduled.length - 1;
		const easeOut =
			!isLastItem && localF > len - 5 ? Math.max(0, (len - localF) / 5) : 1;
		const env = Math.min(easeIn, easeOut);
		const targetCoord = act.target ? (targets[act.target] ?? null) : null;
		const shoulderWorldX = anchorX + cumBodyX;
		const headWorldX = anchorX + cumBodyX;

		switch (act.type) {
			case 'look_at':
			case 'track_object': {
				postureLabel = act.type === 'track_object' ? 'tracking' : 'looking';
				leftUpperArm = interpolate(env, [0, 1], [leftUpperArm, 15 + slowIdle * 3]);
				leftForearm = interpolate(env, [0, 1], [leftForearm, -20]);
				rightUpperArm = interpolate(env, [0, 1], [rightUpperArm, -14 - slowIdle * 3]);
				rightForearm = interpolate(env, [0, 1], [rightForearm, -24]);
				if (act.target === 'viewer') {
					faceSymmetric = true;
					headShakeX = 0;
					headTilt = Math.sin(frame * 0.14) * 2.5;
					eyeGazeX = 0;
					eyeGazeY = 0;
					eyeScaleY = 1;
					mouthMode = emotion === 'happy' ? 'happy' : 'auto';
				} else if (targetCoord) {
					const aim = aimGazeAngles({
						headWorldX,
						headWorldY,
						targetX: targetCoord.x,
						targetY: targetCoord.y,
						flipX,
					});
					const blend =
						act.type === 'track_object'
							? item.startFrame === 0
								? 1
								: Math.min(1, localF / 4)
							: env;
					eyeGazeX = interpolate(blend, [0, 1], [eyeGazeX, aim.gazeX]);
					eyeGazeY = interpolate(blend, [0, 1], [eyeGazeY, aim.gazeY]);
					headTilt = interpolate(blend, [0, 1], [headTilt, aim.headTilt]);
					headShakeX = interpolate(blend, [0, 1], [0, aim.headShiftX]);
					if (act.type === 'track_object') {
						torsoTilt = interpolate(blend, [0, 1], [torsoTilt, aim.headShiftX * 0.55]);
					}
				}
				break;
			}
			case 'look_left': {
				postureLabel = 'looking left';
				const hold = t < 0.78 ? (item.startFrame === 0 ? 1 : Math.min(1, localF / 5)) : easeOut;
				const aim = targetCoord
					? aimGazeAngles({
							headWorldX,
							headWorldY,
							targetX: targetCoord.x,
							targetY: targetCoord.y,
							flipX,
						})
					: null;
				eyeGazeX = -10 * hold;
				eyeGazeY = (aim ? Math.max(-5, Math.min(5, aim.gazeY * 1.4)) : 1) * hold;
				headShakeX = -10 * hold;
				headTilt = -11 * hold * intensity;
				torsoTilt = -5 * hold;
				leftUpperArm = interpolate(hold, [0, 1], [leftUpperArm, 42]);
				leftForearm = interpolate(hold, [0, 1], [leftForearm, 46]);
				rightUpperArm = interpolate(hold, [0, 1], [rightUpperArm, -15]);
				rightForearm = interpolate(hold, [0, 1], [rightForearm, -22]);
				break;
			}
			case 'look_right': {
				postureLabel = 'looking right';
				const hold = t < 0.78 ? (item.startFrame === 0 ? 1 : Math.min(1, localF / 5)) : easeOut;
				const aim = targetCoord
					? aimGazeAngles({
							headWorldX,
							headWorldY,
							targetX: targetCoord.x,
							targetY: targetCoord.y,
							flipX,
						})
					: null;
				eyeGazeX = 9 * hold;
				eyeGazeY = (aim ? Math.max(-5, Math.min(5, aim.gazeY * 1.4)) : 1) * hold;
				headShakeX = 8 * hold;
				headTilt = 11 * hold * intensity;
				torsoTilt = 5 * hold;
				leftUpperArm = interpolate(hold, [0, 1], [leftUpperArm, 15]);
				leftForearm = interpolate(hold, [0, 1], [leftForearm, -20]);
				rightUpperArm = interpolate(hold, [0, 1], [rightUpperArm, -42]);
				rightForearm = interpolate(hold, [0, 1], [rightForearm, -46]);
				break;
			}
			case 'point_to': {
				postureLabel = targetCoord ? `pointing -> ${targetCoord.id}` : 'pointing';
				if (targetCoord) {
					const armAim = aimVectorAngles({
						shoulderWorldX,
						shoulderWorldY,
						targetX: targetCoord.x,
						targetY: targetCoord.y,
						flipX,
					});
					const gazeAim = aimGazeAngles({
						headWorldX,
						headWorldY,
						targetX: targetCoord.x,
						targetY: targetCoord.y,
						flipX,
					});
					const gesturePulse = Math.sin(frame * 0.25) * 4;
					if (armAim.useLeftArm) {
						leftUpperArm = interpolate(env, [0, 1], [leftUpperArm, armAim.upper + gesturePulse]);
						leftForearm = interpolate(env, [0, 1], [leftForearm, armAim.forearm]);
						rightUpperArm = interpolate(env, [0, 1], [rightUpperArm, -14]);
						rightForearm = interpolate(env, [0, 1], [rightForearm, -22]);
					} else {
						rightUpperArm = interpolate(env, [0, 1], [rightUpperArm, armAim.upper + gesturePulse]);
						rightForearm = interpolate(env, [0, 1], [rightForearm, armAim.forearm]);
						leftUpperArm = interpolate(env, [0, 1], [leftUpperArm, 16]);
						leftForearm = interpolate(env, [0, 1], [leftForearm, -20]);
					}
					torsoTilt = interpolate(env, [0, 1], [torsoTilt, (targetCoord.x - shoulderWorldX) > 0 ? 5 : -5]);
					eyeGazeX = interpolate(env, [0, 1], [eyeGazeX, gazeAim.gazeX]);
					eyeGazeY = interpolate(env, [0, 1], [eyeGazeY, gazeAim.gazeY]);
					headTilt = interpolate(env, [0, 1], [headTilt, gazeAim.headTilt * 0.85]);
					headShakeX = interpolate(env, [0, 1], [0, gazeAim.headShiftX]);
				}
				break;
			}
			case 'rub_eyes': {
				postureLabel = 'rubbing eyes';
				const rubOsc = Math.sin(localF * 0.72) * 14 * intensity;
				rightUpperArm = interpolate(env, [0, 1], [rightUpperArm, -116]);
				rightForearm = interpolate(env, [0, 1], [rightForearm, -86 + rubOsc]);
				leftUpperArm = 16;
				leftForearm = -20;
				headTilt = 8 * env + rubOsc * 0.14;
				torsoTilt = 4 * env;
				eyeScaleY = interpolate(env, [0, 1], [1, 0.25]);
				mouthMode = 'neutral';
				showShockLines = false;
				break;
			}
			case 'yawn': {
				postureLabel = 'yawning';
				const phase = interpolate(localF, [0, len], [0, 1], {
					extrapolateLeft: 'clamp',
					extrapolateRight: 'clamp',
				});
				const openCurve = Math.sin(phase * Math.PI);
				headTilt = -16 * openCurve * intensity;
				torsoTilt = -7 * openCurve * intensity;
				shoulderShiftY = -6 * openCurve;
				leftUpperArm = interpolate(openCurve, [0, 1], [14, 132]);
				leftForearm = interpolate(openCurve, [0, 1], [-18, 22]);
				rightUpperArm = interpolate(openCurve, [0, 1], [-14, -132]);
				rightForearm = interpolate(openCurve, [0, 1], [-20, -22]);
				eyeScaleY = 0.22;
				mouthMode = openCurve > 0.22 ? 'yawn' : 'neutral';
				showZzz = phase > 0.5;
				break;
			}
			case 'shake_head': {
				postureLabel = 'shaking head';
				const cycles = Math.sin(t * Math.PI * 3.5) * Math.sin(t * Math.PI);
				headShakeX = cycles * 12 * intensity;
				headTilt = -cycles * 9 * intensity;
				eyeGazeX = -cycles * 5;
				torsoTilt = cycles * 3;
				leftUpperArm = 16;
				leftForearm = -22;
				rightUpperArm = -44;
				rightForearm = -66;
				mouthMode = 'neutral';
				break;
			}
			case 'nod': {
				postureLabel = 'nodding';
				const nodCycle = Math.sin(t * Math.PI * 4) * Math.sin(t * Math.PI);
				headNodY = nodCycle * 7 * intensity;
				headTilt = nodCycle * 10 * intensity;
				leftUpperArm = interpolate(env, [0, 1], [leftUpperArm, 16]);
				leftForearm = interpolate(env, [0, 1], [leftForearm, -22]);
				rightUpperArm = interpolate(env, [0, 1], [rightUpperArm, -30]);
				rightForearm = interpolate(env, [0, 1], [rightForearm, -48]);
				break;
			}
			case 'shrug': {
				postureLabel = 'shrugging';
				const lift = Math.sin(Math.min(1, t * 1.1) * Math.PI);
				shoulderShiftY = -10 * lift * intensity;
				leftUpperArm = interpolate(lift, [0, 1], [16, 28]);
				leftForearm = interpolate(lift, [0, 1], [-20, 88]);
				rightUpperArm = interpolate(lift, [0, 1], [-15, -28]);
				rightForearm = interpolate(lift, [0, 1], [-22, -88]);
				headTilt = 10 * lift * Math.sin(localF * 0.14);
				torsoTilt = 3 * lift;
				mouthMode = emotion === 'happy' ? 'happy' : 'neutral';
				break;
			}
			case 'jump': {
				postureLabel = 'jumping';
				if (t < 0.18) {
					const c = t / 0.18;
					hipDropY = 26 * c;
					bodyScaleY = 1 - 0.08 * c;
					bodyScaleX = 1 + 0.07 * c;
					leftUpperArm = interpolate(c, [0, 1], [16, 38]);
					leftForearm = -24;
					rightUpperArm = interpolate(c, [0, 1], [-14, 32]);
					rightForearm = -24;
					leftThigh = -34 * c;
					leftShin = 64 * c;
					rightThigh = -26 * c;
					rightShin = 60 * c;
				} else if (t <= 0.78) {
					const airT = (t - 0.18) / 0.6;
					bodyY = -Math.sin(airT * Math.PI) * 165 * intensity;
					leftUpperArm = -126;
					leftForearm = -22;
					rightUpperArm = -146;
					rightForearm = -18;
					leftThigh = 26;
					leftShin = 34;
					rightThigh = -24;
					rightShin = 32;
					showShockLines = basePose === 'mindblown';
				} else {
					const landT = (t - 0.78) / 0.22;
					const bounce = Math.sin(landT * Math.PI);
					hipDropY = 18 * bounce;
					bodyScaleY = 1 - 0.07 * bounce;
					bodyScaleX = 1 + 0.06 * bounce;
					leftUpperArm = interpolate(landT, [0, 1], [-48, 16]);
					leftForearm = interpolate(landT, [0, 1], [-58, -20]);
					rightUpperArm = interpolate(landT, [0, 1], [-72, -16]);
					rightForearm = interpolate(landT, [0, 1], [-52, -22]);
					dustProgress = landT;
				}
				break;
			}
			case 'jump_back':
			case 'recoil': {
				const isJumpBack = act.type === 'jump_back';
				postureLabel = isJumpBack ? 'jumping back' : 'recoiling';
				const dist = (isJumpBack ? -48 : -26) * intensity;
				const jumpH = (isJumpBack ? -44 : -14) * intensity;
				if (t < 0.16) {
					const c = t / 0.16;
					hipDropY = 18 * c;
					torsoTilt = 8 * c;
					bodyScaleY = 1 - 0.06 * c;
					bodyScaleX = 1 + 0.06 * c;
					leftUpperArm = interpolate(c, [0, 1], [15, -12]);
					leftForearm = interpolate(c, [0, 1], [-20, -64]);
					rightUpperArm = interpolate(c, [0, 1], [-14, -36]);
					rightForearm = interpolate(c, [0, 1], [-22, -62]);
				} else if (t <= 0.72) {
					const air = (t - 0.16) / 0.56;
					bodyX = dist * interpolate(air, [0, 1], [0, 1], {easing: Easing.out(Easing.cubic)});
					bodyY = Math.sin(air * Math.PI) * jumpH;
					headX = -5 * intensity;
					headY = -2;
					torsoTilt = -14 * intensity;
					headTilt = -9;
					if (isJumpBack) {
						leftUpperArm = -28;
						leftForearm = -104;
						rightUpperArm = -62;
						rightForearm = -88;
					} else {
						leftUpperArm = -16;
						leftForearm = -98;
						rightUpperArm = -46;
						rightForearm = -88;
					}
					leftThigh = 22;
					leftShin = 24;
					rightThigh = -24;
					rightShin = 26;
					eyeScaleY = 1.05;
					mouthMode = 'shocked-o';
					showShockLines = true;
				} else {
					const set = (t - 0.72) / 0.28;
					bodyX = dist;
					const bounce = Math.sin(set * Math.PI);
					hipDropY = 14 * bounce;
					torsoTilt = interpolate(set, [0, 1], [-8, 0]);
					leftUpperArm = interpolate(set, [0, 1], [isJumpBack ? -20 : -12, 15]);
					leftForearm = interpolate(set, [0, 1], [isJumpBack ? -82 : -72, -20]);
					rightUpperArm = interpolate(set, [0, 1], [isJumpBack ? -48 : -38, -15]);
					rightForearm = interpolate(set, [0, 1], [isJumpBack ? -72 : -68, -24]);
					dustProgress = set;
					mouthMode = 'shocked-o';
					showShockLines = set < 0.65;
				}
				break;
			}
			case 'walk_to':
			case 'run': {
				const isRun = act.type === 'run';
				postureLabel = isRun ? 'running' : 'walking';
				const freq = isRun ? 0.62 : 0.34;
				const stride = Math.sin(localF * freq) * (isRun ? 44 : 26);
				leftThigh = stride;
				rightThigh = -stride;
				leftShin = Math.max(4, -stride * 0.8 + 14);
				rightShin = Math.max(4, stride * 0.8 + 14);
				leftUpperArm = -stride * 0.9;
				leftForearm = isRun ? -62 : -28;
				rightUpperArm = stride * 0.9;
				rightForearm = isRun ? -62 : -28;
				torsoTilt = isRun ? 16 : 6;
				bodyY = -Math.abs(Math.sin(localF * freq)) * (isRun ? 10 : 5);
				if (targetCoord) {
					const stopX = targetCoord.x > anchorX ? targetCoord.x - 160 : targetCoord.x + 160;
					const delta = Math.max(-180, Math.min(180, stopX - anchorX));
					bodyX = delta * Math.min(1, t * 1.15);
				}
				break;
			}
			case 'sit_down': {
				postureLabel = 'sitting';
				const s = Math.min(1, t * 1.5);
				hipDropY = 52 * s;
				leftUpperArm = interpolate(s, [0, 1], [16, 12]);
				leftForearm = interpolate(s, [0, 1], [-20, -54]);
				rightUpperArm = interpolate(s, [0, 1], [-14, -18]);
				rightForearm = interpolate(s, [0, 1], [-22, -52]);
				leftThigh = -82 * s;
				leftShin = 82 * s;
				rightThigh = -76 * s;
				rightShin = 78 * s;
				torsoTilt = 4 * s;
				break;
			}
			case 'stand_up': {
				postureLabel = 'standing';
				const s = Math.min(1, t * 1.5);
				cumHipDrop = 52 * (1 - s);
				leftUpperArm = 16;
				leftForearm = -20;
				rightUpperArm = -14;
				rightForearm = -22;
				leftThigh = interpolate(s, [0, 1], [-80, 11]);
				leftShin = interpolate(s, [0, 1], [80, 3]);
				rightThigh = interpolate(s, [0, 1], [-76, -12]);
				rightShin = interpolate(s, [0, 1], [76, 4]);
				break;
			}
			case 'lie_down': {
				postureLabel = 'lying';
				const s = Math.min(1, t * 1.4);
				torsoTilt = -84 * s;
				hipDropY = 74 * s;
				leftUpperArm = 14;
				leftForearm = -16;
				rightUpperArm = -14;
				rightForearm = -16;
				break;
			}
			case 'grab':
			case 'push':
			case 'pull': {
				postureLabel = act.type;
				const reachT =
					act.type === 'pull'
						? Math.sin(Math.min(1, t * 0.95) * Math.PI * 0.85)
						: Math.sin(Math.min(1, t * 1.1) * Math.PI);
				if (act.type === 'pull' && act.target === 'curtain') {
					leftUpperArm = interpolate(env, [0, 1], [16, 138 - reachT * 34]);
					leftForearm = interpolate(env, [0, 1], [-20, 22 + reachT * 16]);
					rightUpperArm = interpolate(env, [0, 1], [-14, -138 + reachT * 34]);
					rightForearm = interpolate(env, [0, 1], [-22, -22 - reachT * 16]);
					eyeGazeX = 0;
					eyeGazeY = -4;
					headTilt = -10 * env;
				} else if (targetCoord) {
					const arm = aimVectorAngles({
						shoulderWorldX,
						shoulderWorldY,
						targetX: targetCoord.x,
						targetY: targetCoord.y,
						flipX,
					});
					const gaze = aimGazeAngles({
						headWorldX,
						headWorldY,
						targetX: targetCoord.x,
						targetY: targetCoord.y,
						flipX,
					});
					if (arm.useLeftArm) {
						leftUpperArm = arm.upper;
						leftForearm = act.type === 'pull' ? 42 * reachT : arm.forearm * 0.4;
						rightUpperArm = -14;
						rightForearm = -22;
					} else {
						rightUpperArm = arm.upper;
						rightForearm = act.type === 'pull' ? -42 * reachT : arm.forearm * 0.4;
						leftUpperArm = 16;
						leftForearm = -20;
					}
					eyeGazeX = gaze.gazeX;
					eyeGazeY = gaze.gazeY;
				} else {
					rightUpperArm = -78;
					rightForearm = -24;
					leftUpperArm = -64;
					leftForearm = -24;
				}
				torsoTilt = act.type === 'push' ? 16 * env : act.type === 'pull' ? -10 * env : 8 * env;
				bodyX = act.type === 'pull' ? -14 * reachT * intensity : act.type === 'push' ? 12 * reachT : 0;
				leftThigh = 18;
				leftShin = 4;
				rightThigh = -18;
				rightShin = 4;
				break;
			}
			case 'wave': {
				postureLabel = 'waving';
				const osc = Math.sin(localF * 0.45) * 24;
				leftUpperArm = 16;
				leftForearm = -20;
				rightUpperArm = interpolate(env, [0, 1], [rightUpperArm, -134]);
				rightForearm = interpolate(env, [0, 1], [rightForearm, -24 + osc]);
				headTilt = -6 * env;
				mouthMode = 'happy';
				break;
			}
		}
	}

	bodyX += cumBodyX;
	hipDropY += cumHipDrop;

	return {
		rig: {
			bodyX,
			bodyY,
			bodyScaleX,
			bodyScaleY,
			facing,
			hipDropY,
			torsoTilt,
			shoulderShiftY,
			headX,
			headY,
			headTilt,
			headShakeX,
			headNodY,
			eyeGazeX,
			eyeGazeY,
			eyeScaleY,
			mouthMode,
			faceSymmetric,
			leftUpperArm,
			leftForearm,
			rightUpperArm,
			rightForearm,
			leftThigh,
			leftShin,
			rightThigh,
			rightShin,
			postureLabel,
			activeActionType: activeItem?.action.type ?? basePose,
			activeTargetId: activeItem?.action.target ?? null,
			activeTargetCoord:
				activeItem?.action.target && targets[activeItem.action.target]
					? targets[activeItem.action.target]
					: null,
			dustProgress,
			showZzz,
			showShockLines,
		},
		scheduledActions: scheduled,
		worldEvents,
		targets,
		anchorX,
		anchorBottomY,
		mascotSize,
		stageMode,
		unsupportedActions: unsupported,
	};
};
