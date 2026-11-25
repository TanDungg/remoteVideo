import type React from 'react';
import {useId} from 'react';
import {Easing, interpolate, spring, useCurrentFrame, useVideoConfig} from 'remotion';
import brandConfig from '../../brand.config.json';
import type {RigState} from '../character-engine';
import {
	getHeroOpeningJump,
	type MascotMotion,
	type MascotProp,
} from '../scene-choreography';
import type {CharacterEmotion, CharacterPose} from '../types';

type MascotProps = {
	readonly pose: CharacterPose;
	readonly emotion: CharacterEmotion;
	readonly isTalking: boolean;
	readonly facing: 'left' | 'right';
	readonly size: number;
	readonly motion: MascotMotion | null;
	readonly prop: MascotProp | null;
	readonly triggerFrame: number | null;
	readonly lookX: number | null;
	readonly lookY: number | null;
	readonly spacesuitOutline: boolean;
	readonly rigState: RigState | null;
};

type PoseConfig = {
	torsoTilt: number;
	headTilt: number;
	leftUpperArm: number;
	leftForearm: number;
	rightUpperArm: number;
	rightForearm: number;
	leftThigh: number;
	leftShin: number;
	rightThigh: number;
	rightShin: number;
};

const getBasePose = (pose: CharacterPose, frame: number): PoseConfig => {
	const wave = Math.sin(frame * 0.2);
	const fastCycle = Math.sin(frame * 0.62);
	const slowWave = Math.sin(frame * 0.13);

	switch (pose) {
		case 'idle':
			return {
				torsoTilt: slowWave * 2,
				headTilt: slowWave * 2.5,
				leftUpperArm: 22 + slowWave * 5,
				leftForearm: -14,
				rightUpperArm: -22 - slowWave * 5,
				rightForearm: 14,
				leftThigh: 10,
				leftShin: -2,
				rightThigh: -10,
				rightShin: 2,
			};
		case 'curious':
			return {
				torsoTilt: -4 + slowWave * 2.5,
				headTilt: -10 + slowWave * 3,
				leftUpperArm: 34,
				leftForearm: -92 + wave * 6,
				rightUpperArm: -28,
				rightForearm: -42,
				leftThigh: 12,
				leftShin: -4,
				rightThigh: -14,
				rightShin: 6,
			};
		case 'explaining':
			return {
				torsoTilt: 3 + slowWave * 2,
				headTilt: wave * 4,
				leftUpperArm: 46 + wave * 18,
				leftForearm: -56 + wave * 14,
				rightUpperArm: -58 - wave * 20,
				rightForearm: -46 - wave * 14,
				leftThigh: 14,
				leftShin: -2,
				rightThigh: -14,
				rightShin: 2,
			};
		case 'pointing':
			return {
				torsoTilt: 6 + slowWave * 2,
				headTilt: -6 + slowWave * 3,
				leftUpperArm: 30 + slowWave * 6,
				leftForearm: -22,
				rightUpperArm: -128 + wave * 7,
				rightForearm: -10,
				leftThigh: 16,
				leftShin: -4,
				rightThigh: -16,
				rightShin: 4,
			};
		case 'running':
			return {
				torsoTilt: 15,
				headTilt: -8 + fastCycle * 4,
				leftUpperArm: fastCycle * 48,
				leftForearm: -66,
				rightUpperArm: -fastCycle * 48,
				rightForearm: -66,
				leftThigh: fastCycle * 44,
				leftShin: Math.max(8, -fastCycle * 44 + 26),
				rightThigh: -fastCycle * 44,
				rightShin: Math.max(8, fastCycle * 44 + 26),
			};
		case 'exhausted':
			return {
				torsoTilt: 19 + slowWave * 3,
				headTilt: 17 + slowWave * 5,
				leftUpperArm: 18 + slowWave * 3,
				leftForearm: 12,
				rightUpperArm: -18 - slowWave * 3,
				rightForearm: -12,
				leftThigh: 18,
				leftShin: 8,
				rightThigh: -16,
				rightShin: 12,
			};
		case 'bracing':
			return {
				torsoTilt: -7 + wave * 3.5,
				headTilt: 8 + wave * 3.5,
				leftUpperArm: 56 + wave * 9,
				leftForearm: 24,
				rightUpperArm: -124 + wave * 8,
				rightForearm: -46,
				leftThigh: 24,
				leftShin: -10,
				rightThigh: -22,
				rightShin: 10,
			};
		case 'mindblown':
			return {
				torsoTilt: -5 + wave * 3,
				headTilt: -8 + wave * 4,
				leftUpperArm: 114 + wave * 9,
				leftForearm: 96,
				rightUpperArm: -114 - wave * 9,
				rightForearm: -96,
				leftThigh: 18,
				leftShin: -4,
				rightThigh: -18,
				rightShin: 4,
			};
	}
};

export const Mascot: React.FC<MascotProps> = ({
	pose,
	emotion,
	isTalking,
	facing,
	size,
	motion,
	prop,
	triggerFrame,
	lookX,
	lookY,
	spacesuitOutline,
	rigState,
}) => {
	const frame = useCurrentFrame();
	const {fps} = useVideoConfig();
	const svgUid = useId().replace(/:/g, '');

	const ivory = brandConfig.colors.white;
	const navy = brandConfig.colors.navy;
	const cyan = brandConfig.colors.cyan;
	const yellow = brandConfig.colors.yellow;
	const coral = brandConfig.colors.coral;

	const cfg = getBasePose(pose, frame);
	const cue = triggerFrame ?? 16;
	const activeMotion = motion ?? 'none';

	const enterSpring = spring({
		frame,
		fps,
		config: {damping: 14, stiffness: 170},
		durationInFrames: 14,
	});
	let offsetX =
		activeMotion === 'jump-launch' || activeMotion === 'rub-eyes-startle'
			? 0
			: interpolate(enterSpring, [0, 1], [-14, 0]);
	let offsetY = 0;
	let scaleX = 1;
	let scaleY = 1;
	let crouchAmount = 0;
	let dustProgress = 0;
	let showSuitPulse = false;
	let overrideLookX: number | null = null;
	let overrideLookY: number | null = null;
	let overrideEyeScaleY: number | null = null;
	let isYawning = false;
	let showSleepZzz = activeMotion === 'sleep-nod';
	let showShockLines = pose === 'mindblown';
	let forceCalmExpression = false;
	let faceViewerSym = false;

	if (activeMotion === 'jump-launch') {
		// Opening hero Moon jump executes cleanly within the first 1–2s (0..55 frames)
		const hero = getHeroOpeningJump(frame);
		crouchAmount = hero.crouch;
		offsetY = hero.jumpY;

		if (hero.crouch > 0) {
			scaleY = 1 - hero.crouch * 0.08;
			scaleX = 1 + hero.crouch * 0.07;
		} else if (frame <= hero.landFrame) {
			const speedFactor = Math.abs(Math.cos(hero.arcT * Math.PI));
			scaleY = 1 + speedFactor * 0.09;
			scaleX = 1 - speedFactor * 0.07;
			cfg.leftUpperArm = interpolate(hero.arcT, [0, 0.25, 0.75, 1], [35, -152, -142, -30]);
			cfg.rightUpperArm = interpolate(hero.arcT, [0, 0.25, 0.75, 1], [-35, 152, 142, 30]);
			cfg.leftThigh = 28;
			cfg.leftShin = 36;
			cfg.rightThigh = -24;
			cfg.rightShin = 32;
		} else {
			const settle = spring({
				frame: frame - hero.landFrame,
				fps,
				config: {damping: 10, stiffness: 220},
				durationInFrames: 16,
			});
			crouchAmount = interpolate(settle, [0, 0.45, 1], [0.55, 0.12, 0]);
			scaleY = interpolate(settle, [0, 0.45, 1], [0.9, 1.03, 1]);
			scaleX = interpolate(settle, [0, 0.45, 1], [1.09, 0.98, 1]);
			dustProgress = interpolate(frame - hero.landFrame, [0, 18], [0, 1], {
				extrapolateLeft: 'clamp',
				extrapolateRight: 'clamp',
			});
		}
	} else if (activeMotion === 'hero-moon-leap') {
		const peakY = -235;
		const crouchEnd = Math.max(8, cue - 4);
		const landFrame = crouchEnd + 46;

		if (frame < crouchEnd) {
			crouchAmount = interpolate(frame, [Math.max(0, crouchEnd - 14), crouchEnd], [0, 0.86], {
				extrapolateLeft: 'clamp',
				extrapolateRight: 'clamp',
				easing: Easing.inOut(Easing.quad),
			});
			scaleY = 1 - crouchAmount * 0.06;
			scaleX = 1 + crouchAmount * 0.06;
		} else if (frame <= landFrame) {
			const arcT = interpolate(frame, [crouchEnd, landFrame], [0, 1], {
				extrapolateLeft: 'clamp',
				extrapolateRight: 'clamp',
			});
			offsetY = Math.sin(arcT * Math.PI) ** 0.78 * peakY;
			cfg.leftUpperArm = -148;
			cfg.rightUpperArm = 148;
			cfg.leftThigh = 24;
			cfg.leftShin = 34;
			cfg.rightThigh = -22;
			cfg.rightShin = 30;
		} else {
			dustProgress = interpolate(frame - landFrame, [0, 16], [0, 1], {
				extrapolateLeft: 'clamp',
				extrapolateRight: 'clamp',
			});
		}
	} else if (activeMotion === 'fall-land') {
		const landFrame = 30;
		if (frame < landFrame) {
			const fallT = interpolate(frame, [0, landFrame], [0, 1], {
				extrapolateLeft: 'clamp',
				extrapolateRight: 'clamp',
				easing: Easing.in(Easing.quad),
			});
			offsetY = interpolate(fallT, [0, 1], [-220, 0]);
			cfg.leftUpperArm = -140 + Math.sin(frame * 0.7) * 28;
			cfg.rightUpperArm = 140 - Math.sin(frame * 0.7) * 28;
			cfg.leftThigh = Math.sin(frame * 0.6) * 28;
			cfg.rightThigh = -Math.sin(frame * 0.6) * 28;
		} else if (frame < landFrame + 14) {
			const compress = spring({
				frame: frame - landFrame,
				fps,
				config: {damping: 10, stiffness: 260},
			});
			crouchAmount = interpolate(compress, [0, 0.35, 1], [0.7, 0.12, 0]);
			scaleY = interpolate(compress, [0, 0.35, 1], [0.9, 1.03, 1]);
			scaleX = interpolate(compress, [0, 0.35, 1], [1.1, 0.98, 1]);
		}
		if (frame >= landFrame && frame < landFrame + 22) {
			dustProgress = interpolate(frame - landFrame, [0, 20], [0, 1], {
				extrapolateLeft: 'clamp',
				extrapolateRight: 'clamp',
			});
		}
		showSuitPulse = spacesuitOutline && frame >= Math.max(landFrame + 4, cue - 4);
	} else if (activeMotion === 'hop-settle') {
		const hopStart = Math.max(8, cue - 6);
		if (frame >= hopStart - 8 && frame < hopStart) {
			crouchAmount = interpolate(frame, [hopStart - 8, hopStart], [0, 0.65], {
				extrapolateLeft: 'clamp',
				extrapolateRight: 'clamp',
			});
		} else if (frame >= hopStart && frame < hopStart + 24) {
			const t = (frame - hopStart) / 24;
			offsetY = Math.sin(t * Math.PI) * -68;
			cfg.leftThigh = 20;
			cfg.leftShin = 26;
			cfg.rightThigh = -20;
			cfg.rightShin = 24;
		} else if (frame >= hopStart + 24 && frame < hopStart + 42) {
			const settle = spring({
				frame: frame - (hopStart + 24),
				fps,
				config: {damping: 12, stiffness: 240},
			});
			crouchAmount = interpolate(settle, [0, 0.4, 1], [0.42, 0.08, 0]);
			dustProgress = interpolate(frame - (hopStart + 24), [0, 18], [0, 1], {
				extrapolateLeft: 'clamp',
				extrapolateRight: 'clamp',
			});
		}
	} else if (activeMotion === 'check-watch') {
		const raise = spring({
			frame: Math.max(0, frame - 4),
			fps,
			config: {damping: 14, stiffness: 180},
		});
		cfg.rightUpperArm = interpolate(raise, [0, 1], [-28, -82]);
		cfg.rightForearm = interpolate(raise, [0, 1], [-20, -86]);
		cfg.headTilt = interpolate(raise, [0, 1], [-4, 10]) + Math.sin(frame * 0.14) * 3;
	} else if (activeMotion === 'sleep-nod') {
		const nodWave = Math.sin(frame * 0.14);
		cfg.torsoTilt = 20 + nodWave * 4;
		cfg.headTilt = 18 + Math.max(0, nodWave) * 14;
		offsetY = 6 + Math.sin(frame * 0.12) * 3;
	} else if (activeMotion === 'spin-balance') {
		const kick = frame >= cue ? Math.sin((frame - cue) * 0.25) : Math.sin(frame * 0.16);
		offsetX += kick * 12;
		cfg.torsoTilt = kick * 10;
		cfg.leftUpperArm = 46 + kick * 26;
		cfg.rightUpperArm = -46 + kick * 26;
	} else if (activeMotion === 'push-brace') {
		const pushT = spring({
			frame: Math.max(0, frame - Math.max(0, cue - 6)),
			fps,
			config: {damping: 13, stiffness: 200},
		});
		cfg.torsoTilt = interpolate(pushT, [0, 1], [cfg.torsoTilt, -12]);
		offsetX += interpolate(pushT, [0, 1], [0, -10]);
	} else if (activeMotion === 'lean-inspect') {
		const leanT = spring({
			frame: Math.max(0, frame - 6),
			fps,
			config: {damping: 16, stiffness: 160},
		});
		cfg.torsoTilt += interpolate(leanT, [0, 1], [-3, 5]);
	} else if (activeMotion === 'rub-eyes-startle') {
		const impact = Math.max(18, cue);
		if (frame < impact - 4) {
			// Rub sleepy eyes while watching sunrise #1
			const rubWave = Math.sin(frame * 0.72);
			cfg.torsoTilt = 6;
			cfg.headTilt = 10 + rubWave * 3;
			cfg.leftUpperArm = 26;
			cfg.leftForearm = -18;
			cfg.rightUpperArm = -114;
			cfg.rightForearm = -104 + rubWave * 16;
			overrideEyeScaleY = 0.34;
			overrideLookX = 4;
			overrideLookY = -2;
			showShockLines = false;
			forceCalmExpression = true;
		} else if (frame < impact) {
			crouchAmount = interpolate(frame, [impact - 4, impact], [0.1, 0.65], {
				extrapolateLeft: 'clamp',
				extrapolateRight: 'clamp',
			});
			showShockLines = false;
		} else if (frame <= impact + 20) {
			const t = (frame - impact) / 20;
			offsetX = interpolate(t, [0, 1], [0, -34]);
			offsetY = -Math.sin(t * Math.PI) * 34;
			cfg.torsoTilt = -12;
			cfg.headTilt = -10;
			cfg.leftUpperArm = 112;
			cfg.leftForearm = -42;
			cfg.rightUpperArm = -116;
			cfg.rightForearm = 38;
			cfg.leftThigh = 24;
			cfg.leftShin = 22;
			cfg.rightThigh = -26;
			cfg.rightShin = 26;
			overrideEyeScaleY = 1;
			overrideLookX = 6;
			overrideLookY = -5;
		} else {
			offsetX = -34;
			dustProgress = interpolate(frame - (impact + 20), [0, 16], [0, 1], {
				extrapolateLeft: 'clamp',
				extrapolateRight: 'clamp',
			});
			overrideLookX = 6;
			overrideLookY = -4;
		}
	} else if (activeMotion === 'point-up') {
		cfg.torsoTilt = -6;
		cfg.headTilt = -12;
		cfg.leftUpperArm = 26;
		cfg.leftForearm = -18;
		cfg.rightUpperArm = -132 + Math.sin(frame * 0.25) * 5;
		cfg.rightForearm = -18;
		overrideLookX = 2;
		overrideLookY = -7;
	} else if (activeMotion === 'follow-arc') {
		const sweep = Math.sin(frame * 0.14);
		cfg.headTilt = sweep * 12;
		cfg.torsoTilt = sweep * 5;
		overrideLookX = sweep * 7;
		overrideLookY = -2;
	} else if (activeMotion === 'yawn-confused') {
		const yawnStart = Math.max(10, Math.round(cue * 0.6));
		if (frame < yawnStart) {
			cfg.headTilt = -12;
			cfg.leftUpperArm = 36;
			cfg.leftForearm = -88;
			overrideEyeScaleY = 0.85;
		} else {
			const openT = Math.min(1, (frame - yawnStart) / 8);
			cfg.headTilt = interpolate(openT, [0, 1], [-8, -18]);
			cfg.leftUpperArm = 22;
			cfg.leftForearm = -16;
			isYawning = true;
			overrideEyeScaleY = 0.24;
			showSleepZzz = frame >= yawnStart + 10;
		}
	} else if (activeMotion === 'shrug-both') {
		const sway = Math.sin(frame * 0.16);
		cfg.torsoTilt = sway * 5;
		cfg.headTilt = -sway * 7;
		cfg.leftUpperArm = 72 + sway * 10;
		cfg.leftForearm = 54;
		cfg.rightUpperArm = -72 + sway * 10;
		cfg.rightForearm = -54;
		overrideLookX = sway * 5;
	} else if (activeMotion === 'present-to-viewer') {
		if (frame < cue) {
			const pointRight = frame >= cue * 0.45;
			cfg.leftUpperArm = pointRight ? 28 : 114;
			cfg.leftForearm = pointRight ? -20 : -24;
			cfg.rightUpperArm = pointRight ? -114 : -28;
			cfg.rightForearm = pointRight ? 24 : 20;
			cfg.headTilt = pointRight ? 6 : -6;
			overrideLookX = pointRight ? 6 : -6;
		} else {
			faceViewerSym = true;
			cfg.torsoTilt = 0;
			cfg.headTilt = Math.sin(frame * 0.16) * 3;
			cfg.leftUpperArm = 46 + Math.sin(frame * 0.2) * 8;
			cfg.leftForearm = -52;
			cfg.rightUpperArm = -46 - Math.sin(frame * 0.2) * 8;
			cfg.rightForearm = 52;
		}
	}

	if (crouchAmount > 0.05) {
		cfg.torsoTilt = 15 * crouchAmount;
		cfg.headTilt = -12 * crouchAmount;
		cfg.leftUpperArm = 40 * crouchAmount;
		cfg.leftForearm = 24 * crouchAmount;
		cfg.rightUpperArm = -40 * crouchAmount;
		cfg.rightForearm = -24 * crouchAmount;
		cfg.leftThigh = -34 * crouchAmount;
		cfg.leftShin = 66 * crouchAmount;
		cfg.rightThigh = -26 * crouchAmount;
		cfg.rightShin = 60 * crouchAmount;
	}

	const bobY =
		crouchAmount > 0.05
			? crouchAmount * 28
			: pose === 'running'
				? Math.abs(Math.sin(frame * 0.62)) * -10
				: Math.sin(frame * 0.15) * 3.5;

	const blinkCycle = frame % 74;
	const isBlinking = !faceViewerSym && blinkCycle >= 70;
	let eyeScaleY =
		overrideEyeScaleY !== null
			? overrideEyeScaleY
			: isBlinking
				? 0.12
				: emotion === 'tired' || activeMotion === 'sleep-nod'
					? 0.48
					: 1;

	const talkCycle = (Math.sin(frame * 0.72) + 1) * 0.5;
	const mouthOpen = isTalking ? 4 + talkCycle * 9 : 2;

	const hipX = 180;
	let hipY = 266 + bobY;
	const torsoLen = 104;
	let shoulderY = hipY - torsoLen;
	let shoulderShiftY = 0;
	let headOffsetX = 0;
	let headOffsetY = 0;
	const effectiveFacing = rigState ? rigState.facing : facing;
	const flipX = effectiveFacing === 'left' ? -1 : 1;

	const rawGazeX = ((overrideLookX ?? lookX ?? 2) as number) * flipX;
	let clampedGazeX = Math.max(-7, Math.min(7, rawGazeX));
	let clampedGazeY = Math.max(-7, Math.min(6, overrideLookY ?? lookY ?? 0));
	let headFeatureX = faceViewerSym ? 0 : 10;
	let mouthMode: RigState['mouthMode'] = isYawning
		? 'yawn'
		: forceCalmExpression
			? 'neutral'
			: 'auto';

	if (rigState) {
		offsetX = rigState.bodyX;
		offsetY = rigState.bodyY;
		scaleX = rigState.bodyScaleX;
		scaleY = rigState.bodyScaleY;
		hipY = 266 + rigState.hipDropY + (rigState.postureLabel === 'standing' ? Math.sin(frame * 0.15) * 2.5 : 0);
		shoulderY = hipY - torsoLen;
		shoulderShiftY = rigState.shoulderShiftY;
		cfg.torsoTilt = rigState.torsoTilt;
		cfg.headTilt = rigState.headTilt;
		cfg.leftUpperArm = rigState.leftUpperArm;
		cfg.leftForearm = rigState.leftForearm;
		cfg.rightUpperArm = rigState.rightUpperArm;
		cfg.rightForearm = rigState.rightForearm;
		cfg.leftThigh = rigState.leftThigh;
		cfg.leftShin = rigState.leftShin;
		cfg.rightThigh = rigState.rightThigh;
		cfg.rightShin = rigState.rightShin;
		headOffsetX = rigState.headX + rigState.headShakeX;
		headOffsetY = rigState.headY + rigState.headNodY;
		clampedGazeX = rigState.eyeGazeX;
		clampedGazeY = rigState.eyeGazeY;
		eyeScaleY = isBlinking && !rigState.faceSymmetric && rigState.mouthMode !== 'yawn'
			? 0.14
			: rigState.eyeScaleY;
		headFeatureX = rigState.faceSymmetric
			? 0
			: rigState.eyeGazeX < -3
				? Math.max(-4, 10 + rigState.eyeGazeX * 0.85)
				: 10;
		mouthMode = rigState.mouthMode;
		dustProgress = rigState.dustProgress;
		showSleepZzz = rigState.showZzz;
		showShockLines = rigState.showShockLines;
	}

	const cartoonStyle = rigState !== null;
	const ink = cartoonStyle ? '#020617' : navy;
	const browOffsetX = headFeatureX - 10;
	const shadowFactor = Math.max(0.28, 1 + offsetY / 380);
	const rightArmInFront = rigState?.postureLabel === 'rubbing eyes';

	const renderHandShape = (pass: 'outline' | 'fill') => {
		if (!cartoonStyle) {
			return null;
		}
		const fillColor = pass === 'outline' ? ink : ivory;
		return (
			<>
				<circle cx="-6" cy="49" r={pass === 'outline' ? 9.8 : 4.8} fill={fillColor} />
				<circle cx="0" cy="52.5" r={pass === 'outline' ? 12.6 : 7.6} fill={fillColor} />
				<circle cx="3.5" cy="57" r={pass === 'outline' ? 9.6 : 4.6} fill={fillColor} />
			</>
		);
	};

	const renderShoeShape = (pass: 'outline' | 'fill', toeX: number) => {
		if (!cartoonStyle) {
			return <line x1="0" y1="64" x2={toeX} y2="64" stroke={ivory} strokeWidth="12" strokeLinecap="round" />;
		}
		const pathD = `M -8 62 Q -8 53 0 53 L 8 56 Q ${toeX + 3} 57 ${toeX + 3} 65 Q ${toeX + 3} 68.5 ${toeX - 1} 68.5 L -5 68.5 Q -8 68.5 -8 62 Z`;
		if (pass === 'outline') {
			return <path d={pathD} fill={ink} stroke={ink} strokeWidth="9.5" strokeLinejoin="round" />;
		}
		return (
			<>
				<path d={pathD} fill={ivory} />
				<rect x="-6.5" y="64.5" width={toeX + 8.5} height="4" rx="2" fill={cyan} />
			</>
		);
	};

	const renderRightArm = (pass: 'outline' | 'fill') => {
		const armStroke = pass === 'outline' ? ink : ivory;
		const armWidth = pass === 'outline' ? 22 : 11;
		return (
			<g transform={`translate(${hipX}, ${shoulderY + 14 + shoulderShiftY}) rotate(${cfg.rightUpperArm})`}>
				<line x1="0" y1="0" x2="0" y2="54" stroke={armStroke} strokeWidth={armWidth} strokeLinecap="round" />
				<g transform={`translate(0, 54) rotate(${cfg.rightForearm})`}>
					{!cartoonStyle && rightArmInFront ? (
						<line x1="0" y1="24" x2="0" y2="50" stroke={navy} strokeWidth="15" strokeLinecap="round" />
					) : null}
					<line x1="0" y1="0" x2="0" y2="50" stroke={armStroke} strokeWidth={armWidth} strokeLinecap="round" />
					{renderHandShape(pass)}
					{pass === 'fill' ? (
						<>
							{prop === 'watch-glow' ? (
								<circle cx="0" cy="38" r={16 + Math.sin(frame * 0.25) * 4} fill="none" stroke={cyan} strokeWidth="3" opacity="0.7" />
							) : null}
							<rect x="-9.5" y="33" width="19" height="10" rx="5" fill={cyan} stroke={ink} strokeWidth={cartoonStyle ? 3.8 : 2.5} />
							{cartoonStyle ? (
								<rect x="-5.5" y="35" width="7" height="2.4" rx="1.2" fill="#FFFFFF" opacity="0.75" />
							) : null}
							{prop === 'phone' ? (
								<g transform="translate(8, 36) rotate(12)">
									<rect x="-12" y="-22" width="24" height="36" rx="5" fill={ink} stroke={cyan} strokeWidth="3" />
									<rect x="-8" y="-17" width="16" height="24" rx="2" fill={cyan} opacity="0.75" />
								</g>
							) : null}
						</>
					) : null}
				</g>
			</g>
		);
	};

	const renderLegPair = (pass: 'outline' | 'fill') => {
		const legStroke = pass === 'outline' ? ink : ivory;
		const legWidth = pass === 'outline' ? 23 : 12;
		return (
			<>
				<g transform={`translate(${hipX}, ${hipY}) rotate(${cfg.leftThigh})`}>
					<line x1="0" y1="0" x2="0" y2="64" stroke={legStroke} strokeWidth={legWidth} strokeLinecap="round" />
					<g transform={`translate(0, 64) rotate(${cfg.leftShin})`}>
						<line x1="0" y1="0" x2="0" y2="64" stroke={legStroke} strokeWidth={legWidth} strokeLinecap="round" />
						{renderShoeShape(pass, 16)}
					</g>
				</g>

				<g transform={`translate(${hipX}, ${hipY}) rotate(${cfg.rightThigh})`}>
					<line x1="0" y1="0" x2="0" y2="64" stroke={legStroke} strokeWidth={legWidth} strokeLinecap="round" />
					<g transform={`translate(0, 64) rotate(${cfg.rightShin})`}>
						<line x1="0" y1="0" x2="0" y2="64" stroke={legStroke} strokeWidth={legWidth} strokeLinecap="round" />
						{renderShoeShape(pass, 18)}
					</g>
				</g>
			</>
		);
	};

	const renderUpperTorsoLimbs = (pass: 'outline' | 'fill') => {
		const limbStroke = pass === 'outline' ? ink : ivory;
		const armWidth = pass === 'outline' ? 22 : 11;
		const torsoWidth = pass === 'outline' ? 24 : 13;
		return (
			<>
				<g transform={`translate(${hipX}, ${shoulderY + 14 + shoulderShiftY}) rotate(${cfg.leftUpperArm})`}>
					<line x1="0" y1="0" x2="0" y2="54" stroke={limbStroke} strokeWidth={armWidth} strokeLinecap="round" />
					<g transform={`translate(0, 54) rotate(${cfg.leftForearm})`}>
						<line x1="0" y1="0" x2="0" y2="50" stroke={limbStroke} strokeWidth={armWidth} strokeLinecap="round" />
						{renderHandShape(pass)}
					</g>
				</g>

				<line x1={hipX} y1={hipY} x2={hipX} y2={shoulderY} stroke={limbStroke} strokeWidth={torsoWidth} strokeLinecap="round" />

				{rightArmInFront ? null : renderRightArm(pass)}
			</>
		);
	};

	const headClipId = `${svgUid}-head`;
	const mouthClipId = `${svgUid}-mouth`;
	const shockMouthRy = isTalking ? 7.5 + talkCycle * 5.5 : cartoonStyle ? 12 : 10;
	const shockPulse = cartoonStyle ? 1 + Math.sin(frame * 0.42) * 0.07 : 1;

	return (
		<svg
			width={size}
			height={(size * 440) / 360}
			viewBox="0 0 360 440"
			style={{overflow: 'visible'}}
		>
			<ellipse
				cx={180 + offsetX * 0.6}
				cy="404"
				rx={(pose === 'running' ? 54 : 74) * shadowFactor}
				ry={13 * shadowFactor}
				fill="#020617"
				opacity={cartoonStyle ? 0.56 * shadowFactor : 0.45 * shadowFactor}
			/>

			{dustProgress > 0 && dustProgress < 1 ? (
				<g opacity={(1 - dustProgress) * 0.78}>
					<ellipse
						cx={146 - dustProgress * 46}
						cy="398"
						rx={14 + dustProgress * 22}
						ry={8 + dustProgress * 8}
						fill={cyan}
						stroke={cartoonStyle ? ink : 'none'}
						strokeWidth={cartoonStyle ? 3 : 0}
					/>
					<ellipse
						cx={214 + dustProgress * 46}
						cy="398"
						rx={14 + dustProgress * 22}
						ry={8 + dustProgress * 8}
						fill={cyan}
						stroke={cartoonStyle ? ink : 'none'}
						strokeWidth={cartoonStyle ? 3 : 0}
					/>
				</g>
			) : null}

			<g
				transform={`translate(${hipX + offsetX}, ${400 + offsetY}) scale(${scaleX * flipX}, ${scaleY}) translate(${-hipX}, -400)`}
			>
				{/* Pass 1 (cartoon ink outline) fuses legs, torso & arms before Pass 2 fill to eliminate joint seams */}
				{cartoonStyle ? (
					<>
						{renderLegPair('outline')}
						<g transform={`translate(${hipX}, ${hipY}) rotate(${cfg.torsoTilt}) translate(${-hipX}, ${-hipY})`}>
							{renderUpperTorsoLimbs('outline')}
						</g>
					</>
				) : null}

				{renderLegPair('fill')}

				<g transform={`translate(${hipX}, ${hipY}) rotate(${cfg.torsoTilt}) translate(${-hipX}, ${-hipY})`}>
					{spacesuitOutline ? (
						<g opacity={showSuitPulse ? 0.65 + ((Math.sin(frame * 0.45) + 1) * 0.5) * 0.35 : 0.32}>
							<circle cx={hipX} cy={shoulderY - 48} r="66" fill="none" stroke={coral} strokeWidth="5" strokeDasharray="12 8" />
							<rect x={hipX - 46} y={shoulderY - 4} width="92" height="136" rx="28" fill="none" stroke={coral} strokeWidth="5" strokeDasharray="12 8" />
						</g>
					) : null}

					{prop === 'backpack' ? (
						<g>
							<rect x={hipX - 36} y={shoulderY + 14} width="32" height="62" rx="12" fill="#1E293B" stroke={ink} strokeWidth={cartoonStyle ? 5 : 4.5} />
							<rect x={hipX - 36} y={shoulderY + 14} width="32" height="62" rx="12" fill="none" stroke={cyan} strokeWidth="2.5" />
							<line x1={hipX - 34} y1={shoulderY + 34} x2={hipX - 6} y2={shoulderY + 34} stroke={cyan} strokeWidth="3" />
						</g>
					) : null}

					{renderUpperTorsoLimbs('fill')}

					<g transform={`translate(${hipX + headOffsetX}, ${shoulderY - 48 + headOffsetY}) rotate(${cfg.headTilt})`}>
						{cartoonStyle ? (
							<defs>
								<clipPath id={headClipId}>
									<circle cx="0" cy="0" r="46" />
								</clipPath>
							</defs>
						) : null}

						<circle cx="0" cy="0" r="50" fill={ivory} />
						{cartoonStyle ? (
							<g clipPath={`url(#${headClipId})`}>
								<path
									d="M -52 2 A 50 50 0 1 0 52 2 A 54 44 0 0 1 -52 2 Z"
									fill="#CBD5E1"
									opacity="0.46"
								/>
								<ellipse
									cx="-13"
									cy="-32"
									rx="19"
									ry="7"
									transform="rotate(-18, -13, -32)"
									fill="#FFFFFF"
									opacity="0.9"
								/>
							</g>
						) : null}
						<circle cx="0" cy="0" r="50" fill="none" stroke={ink} strokeWidth={cartoonStyle ? 10.5 : 10} />

						<g transform={`translate(${headFeatureX + clampedGazeX}, ${-8 + clampedGazeY}) scale(1, ${eyeScaleY})`}>
							<ellipse cx="-13" cy="0" rx={cartoonStyle ? 6.8 : 5.5} ry={cartoonStyle ? 10.5 : 9} fill={ink} />
							<ellipse cx="14" cy="0" rx={cartoonStyle ? 6.8 : 5.5} ry={cartoonStyle ? 10.5 : 9} fill={ink} />
							{cartoonStyle && eyeScaleY > 0.45 ? (
								<>
									<circle cx="-11" cy="-4" r="2.7" fill="#FFFFFF" />
									<circle cx="16" cy="-4" r="2.7" fill="#FFFFFF" />
									<circle cx="-14.8" cy="3.2" r="1.2" fill="#FFFFFF" opacity="0.85" />
									<circle cx="12.2" cy="3.2" r="1.2" fill="#FFFFFF" opacity="0.85" />
								</>
							) : null}
						</g>

						{emotion === 'curious' && mouthMode !== 'yawn' ? (
							<g transform={`translate(${browOffsetX + clampedGazeX * 0.5}, ${clampedGazeY * 0.5})`} stroke={ink} strokeWidth={cartoonStyle ? 5 : 4.5} strokeLinecap="round" fill="none">
								<line x1="-11" y1="-22" x2="3" y2="-23" />
								<path d="M 15 -25 Q 24 -34 32 -23" />
							</g>
						) : null}
						{emotion === 'shocked' && mouthMode !== 'neutral' && mouthMode !== 'yawn' ? (
							<g transform={`translate(${browOffsetX + clampedGazeX * 0.4}, ${clampedGazeY * 0.4})`} stroke={ink} strokeWidth={cartoonStyle ? 5 : 4.5} strokeLinecap="round" fill="none">
								<path d="M -11 -24 Q -3 -33 5 -24" />
								<path d="M 15 -24 Q 24 -33 32 -24" />
							</g>
						) : null}
						{emotion === 'tired' ||
						mouthMode === 'yawn' ||
						(mouthMode === 'neutral' &&
							emotion !== 'curious' &&
							emotion !== 'shocked') ? (
							<g transform={`translate(${browOffsetX}, 0)`} stroke={ink} strokeWidth={cartoonStyle ? 4.5 : 4} strokeLinecap="round">
								<line x1="-11" y1="-22" x2="3" y2="-18" />
								<line x1="15" y1="-18" x2="29" y2="-22" />
							</g>
						) : null}

						{mouthMode === 'yawn' ? (
							cartoonStyle ? (
								<g>
									<defs>
										<clipPath id={mouthClipId}>
											<ellipse cx={headFeatureX + 2} cy="21" rx="11" ry="13.5" />
										</clipPath>
									</defs>
									<ellipse cx={headFeatureX + 2} cy="21" rx="11" ry="13.5" fill="#450A14" stroke={ink} strokeWidth="3.5" />
									<g clipPath={`url(#${mouthClipId})`}>
										<ellipse cx={headFeatureX + 2} cy="30" rx="8.5" ry="7" fill={coral} />
									</g>
								</g>
							) : (
								<ellipse cx={headFeatureX + 2} cy="21" rx="10" ry="12.5" fill={navy} />
							)
						) : mouthMode === 'neutral' ? (
							<line x1={headFeatureX - 8} y1="20" x2={headFeatureX + 11} y2="20" stroke={ink} strokeWidth={cartoonStyle ? 5 : 4.5} strokeLinecap="round" />
						) : mouthMode === 'shocked-o' || emotion === 'shocked' ? (
							cartoonStyle ? (
								<g>
									<defs>
										<clipPath id={mouthClipId}>
											<ellipse cx={headFeatureX + 2} cy="21" rx="10" ry={shockMouthRy} />
										</clipPath>
									</defs>
									<ellipse cx={headFeatureX + 2} cy="21" rx="10" ry={shockMouthRy} fill="#450A14" stroke={ink} strokeWidth="3.5" />
									<g clipPath={`url(#${mouthClipId})`}>
										<ellipse cx={headFeatureX + 2} cy={21 + shockMouthRy * 0.62} rx="8" ry={Math.max(4.5, shockMouthRy * 0.55)} fill={coral} />
									</g>
								</g>
							) : (
								<ellipse cx={headFeatureX + 2} cy="20" rx="8.5" ry={isTalking ? 7 + talkCycle * 5 : 10} fill={navy} />
							)
						) : emotion === 'tired' ? (
							<path d={`M ${headFeatureX - 11} 22 Q ${headFeatureX - 4} ${20 - talkCycle * 3} ${headFeatureX + 2} 22 T ${headFeatureX + 15} 22`} fill="none" stroke={ink} strokeWidth={cartoonStyle ? 5 : 4.5} strokeLinecap="round" />
						) : mouthMode === 'happy' || emotion === 'happy' ? (
							isTalking ? (
								cartoonStyle ? (
									<g>
										<defs>
											<clipPath id={mouthClipId}>
												<path d={`M ${headFeatureX - 14} 14 Q ${headFeatureX + 2} ${26 + mouthOpen} ${headFeatureX + 17} 14 Z`} />
											</clipPath>
										</defs>
										<path d={`M ${headFeatureX - 14} 14 Q ${headFeatureX + 2} ${26 + mouthOpen} ${headFeatureX + 17} 14 Z`} fill="#450A14" stroke={ink} strokeWidth="3.8" strokeLinejoin="round" />
										<g clipPath={`url(#${mouthClipId})`}>
											<ellipse cx={headFeatureX + 2} cy={22 + mouthOpen * 0.4} rx="9" ry="6" fill={coral} />
										</g>
									</g>
								) : (
									<path d={`M ${headFeatureX - 13} 14 Q ${headFeatureX + 2} ${24 + mouthOpen} ${headFeatureX + 16} 14 Z`} fill={navy} stroke={navy} strokeWidth="3.5" strokeLinejoin="round" />
								)
							) : (
								<path d={`M ${headFeatureX - 12} 15 Q ${headFeatureX + 2} 29 ${headFeatureX + 16} 15`} fill="none" stroke={ink} strokeWidth={cartoonStyle ? 5.5 : 5} strokeLinecap="round" />
							)
						) : isTalking ? (
							cartoonStyle ? (
								<ellipse cx={headFeatureX + 2} cy="20" rx="9.5" ry={Math.max(4, mouthOpen * 0.72)} fill="#450A14" stroke={ink} strokeWidth="3.2" />
							) : (
								<ellipse cx={headFeatureX + 2} cy="20" rx="9" ry={mouthOpen * 0.65} fill={navy} />
							)
						) : (
							<line x1={headFeatureX - 8} y1="20" x2={headFeatureX + 11} y2="20" stroke={ink} strokeWidth={cartoonStyle ? 5 : 4.5} strokeLinecap="round" />
						)}

						{pose === 'curious' && emotion === 'curious' ? (
							<text
								x="60"
								y="-36"
								fontSize={cartoonStyle ? '48' : '44'}
								fontWeight="900"
								fill={cyan}
								stroke={cartoonStyle ? ink : 'none'}
								strokeWidth={cartoonStyle ? 8 : 0}
								paintOrder="stroke fill"
								transform={`rotate(${Math.sin(frame * 0.2) * 8}, 60, -36)`}
							>
								?
							</text>
						) : null}

						{showSleepZzz ? (
							<text
								x="56"
								y={-34 - (frame % 40) * 0.7}
								fontSize={cartoonStyle ? '40' : '36'}
								fontWeight="900"
								fill={yellow}
								stroke={cartoonStyle ? ink : 'none'}
								strokeWidth={cartoonStyle ? 8 : 0}
								paintOrder="stroke fill"
								opacity={1 - (frame % 40) / 40}
							>
								Zzz
							</text>
						) : null}

						{showShockLines ? (
							cartoonStyle ? (
								<g transform={`scale(${shockPulse})`} stroke={ink} strokeWidth="4.5" strokeLinejoin="round">
									<polygon points="-58,-44 -79,-79 -63,-88 -47,-51" fill={coral} />
									<polygon points="-9,-62 -14,-100 14,-100 9,-62" fill={yellow} />
									<polygon points="47,-51 63,-88 79,-79 58,-44" fill={coral} />
								</g>
							) : (
								<g stroke={coral} strokeWidth="5.5" strokeLinecap="round">
									<line x1="-68" y1="-44" x2="-88" y2="-62" />
									<line x1="0" y1="-68" x2="0" y2="-92" />
									<line x1="68" y1="-44" x2="88" y2="-62" />
								</g>
							)
						) : null}
					</g>
					{rightArmInFront ? (
						cartoonStyle ? (
							<g>
								{renderRightArm('outline')}
								{renderRightArm('fill')}
							</g>
						) : (
							renderRightArm('fill')
						)
					) : null}
				</g>
			</g>
		</svg>
	);
};
