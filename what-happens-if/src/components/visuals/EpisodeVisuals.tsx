import type React from 'react';
import {Easing, interpolate, spring, useCurrentFrame, useVideoConfig} from 'remotion';
import brandConfig from '../../../brand.config.json';
import {bodyFont, headlineFont, numberFont} from '../../fonts';
import type {SceneData} from '../../types';

const {navy, cyan, yellow, coral, white} = brandConfig.colors;

export const HookMoonVisual: React.FC = () => {
	const frame = useCurrentFrame();
	const earthFloat = Math.sin(frame * 0.08) * 8;

	return (
		<svg
			width="880"
			height="350"
			viewBox="0 0 880 350"
			style={{overflow: 'visible'}}
		>
			{/* Clean distant Earth in the lunar sky — no clutter distance text */}
			<g transform={`translate(675, ${118 + earthFloat})`}>
				<circle cx="0" cy="0" r="88" fill={cyan} opacity="0.14" />
				<circle cx="0" cy="0" r="70" fill="#2563EB" stroke={cyan} strokeWidth="4" />
				<clipPath id="mini-earth-clip">
					<circle cx="0" cy="0" r="67" />
				</clipPath>
				<g clipPath="url(#mini-earth-clip)">
					<ellipse cx="-20" cy="-16" rx="28" ry="20" fill="#22C55E" />
					<ellipse cx="24" cy="18" rx="32" ry="24" fill="#22C55E" />
					<ellipse cx="-28" cy="28" rx="18" ry="14" fill="#22C55E" />
					<path d="M -54 -32 Q -8 -42 36 -28" fill="none" stroke={white} strokeWidth="7" strokeLinecap="round" opacity="0.65" />
				</g>
				<text
					x="0"
					y="108"
					textAnchor="middle"
					fill={cyan}
					fontFamily={numberFont.fontFamily}
					fontSize="28"
					fontWeight="700"
					letterSpacing="2"
				>
					EARTH
				</text>
			</g>
		</svg>
	);
};

export const LunarGroundHorizon: React.FC = () => {
	return (
		<svg
			width="1080"
			height="320"
			viewBox="0 0 1080 320"
			style={{
				position: 'absolute',
				left: 0,
				right: 0,
				bottom: 225,
				pointerEvents: 'none',
			}}
		>
			<path
				d="M 0 108 Q 540 32 1080 108 L 1080 320 L 0 320 Z"
				fill="#1E293B"
				stroke="#334155"
				strokeWidth="4"
			/>
			<ellipse cx="200" cy="144" rx="68" ry="16" fill="#0F172A" opacity="0.55" />
			<ellipse cx="835" cy="154" rx="84" ry="20" fill="#0F172A" opacity="0.55" />
			<ellipse cx="520" cy="196" rx="46" ry="12" fill="#0F172A" opacity="0.45" />
		</svg>
	);
};

export const GravityMeterVisual: React.FC<{
	readonly statFrom: number;
	readonly statTo: number;
	readonly statUnit: string;
	readonly triggerFrame: number | null;
}> = ({statFrom, statTo, statUnit, triggerFrame}) => {
	const frame = useCurrentFrame();
	// Hold initial Earth 1.00 value first, drop cleanly during "about one sixth", then hold 0.17
	const dropStart = 20;
	const dropEnd = Math.max(dropStart + 24, (triggerFrame ?? 46) + 12);

	const progress = interpolate(frame, [dropStart, dropEnd], [0, 1], {
		extrapolateLeft: 'clamp',
		extrapolateRight: 'clamp',
		easing: Easing.out(Easing.cubic),
	});

	const currentVal = interpolate(progress, [0, 1], [statFrom, statTo]);
	const needleAngle = interpolate(progress, [0, 1], [65, -58]);

	return (
		<div
			style={{
				width: '100%',
				backgroundColor: 'rgba(30, 41, 59, 0.86)',
				border: '3px solid rgba(34, 211, 238, 0.4)',
				borderRadius: 34,
				padding: '24px 36px',
				boxShadow: '0 24px 50px rgba(2, 6, 23, 0.5)',
				display: 'flex',
				flexDirection: 'column',
				alignItems: 'center',
				gap: 12,
			}}
		>
			<svg width="640" height="252" viewBox="0 0 640 252">
				<path d="M 145 182 A 175 175 0 0 1 260 34" fill="none" stroke={cyan} strokeWidth="26" strokeLinecap="round" />
				<path d="M 278 28 A 175 175 0 0 1 376 30" fill="none" stroke={yellow} strokeWidth="26" />
				<path d="M 394 36 A 175 175 0 0 1 495 182" fill="none" stroke={coral} strokeWidth="26" strokeLinecap="round" />

				<g transform={`translate(320, 182) rotate(${needleAngle})`}>
					<line x1="0" y1="0" x2="0" y2="-142" stroke={white} strokeWidth="10" strokeLinecap="round" />
					<circle cx="0" cy="0" r="16" fill={yellow} stroke={navy} strokeWidth="4" />
				</g>

				<text x="155" y="236" fill={cyan} fontFamily={numberFont.fontFamily} fontSize="36" fontWeight="700" textAnchor="middle">
					MOON 1/6
				</text>
				<text x="485" y="236" fill={coral} fontFamily={numberFont.fontFamily} fontSize="36" fontWeight="700" textAnchor="middle">
					EARTH 1.0
				</text>
			</svg>

			<div style={{display: 'flex', alignItems: 'baseline', gap: 18}}>
				<span style={{fontFamily: numberFont.fontFamily, fontSize: 108, fontWeight: 700, color: yellow, lineHeight: 1}}>
					{currentVal.toFixed(2)}
				</span>
				<span style={{fontFamily: numberFont.fontFamily, fontSize: 48, fontWeight: 700, color: white}}>
					{statUnit}
				</span>
			</div>

			<div style={{display: 'flex', gap: 10, width: '100%', paddingTop: 4}}>
				{Array.from({length: 6}).map((_, i) => {
					const active = i === 0 || progress < 1 - i * 0.16;
					return (
						<div
							key={i}
							style={{
								flex: 1,
								height: 18,
								borderRadius: 999,
								backgroundColor:
									i === 0
										? cyan
										: active
											? 'rgba(250, 204, 21, 0.7)'
											: 'rgba(148, 163, 184, 0.2)',
							}}
						/>
					);
				})}
			</div>
		</div>
	);
};

export const JumpCompareVisual: React.FC<{
	readonly leftLabel: string;
	readonly rightLabel: string;
}> = ({leftLabel, rightLabel}) => {
	const frame = useCurrentFrame();

	const cycle = (frame % 95) / 95;
	const earthPhase = Math.min(1, cycle * 2.4);
	const earthHeight = Math.sin(earthPhase * Math.PI) * 44;

	const moonHeight = Math.sin(cycle * Math.PI) * 255;
	const moonX = interpolate(cycle, [0, 1], [0, 115]);
	const earthX = interpolate(earthPhase, [0, 1], [0, 42]);

	return (
		<div style={{width: '100%', display: 'flex', gap: 22}}>
			<div
				style={{
					flex: 1,
					backgroundColor: 'rgba(30, 41, 59, 0.86)',
					border: '2.5px solid rgba(251, 113, 133, 0.45)',
					borderRadius: 28,
					padding: '20px 18px',
					display: 'flex',
					flexDirection: 'column',
					alignItems: 'center',
				}}
			>
				<div style={{fontFamily: numberFont.fontFamily, fontSize: 42, fontWeight: 700, color: coral, marginBottom: 4}}>
					{leftLabel.toUpperCase()}
				</div>
				<svg width="320" height="310" viewBox="0 0 320 310">
					<line x1="20" y1="278" x2="300" y2="278" stroke="#475569" strokeWidth="5" strokeLinecap="round" />
					<path d="M 110 273 Q 135 218 160 273" fill="none" stroke={coral} strokeWidth="4" strokeDasharray="8 8" />
					<text x="212" y="248" textAnchor="start" fill={coral} fontFamily={numberFont.fontFamily} fontSize="42" fontWeight="700">
						1×
					</text>
					<g transform={`translate(${110 + earthX}, ${238 - earthHeight})`}>
						<circle cx="0" cy="-22" r="14" fill={white} />
						<line x1="0" y1="-8" x2="0" y2="20" stroke={white} strokeWidth="6" strokeLinecap="round" />
						<line x1="0" y1="2" x2="-14" y2="12" stroke={white} strokeWidth="5" strokeLinecap="round" />
						<line x1="0" y1="2" x2="14" y2="12" stroke={white} strokeWidth="5" strokeLinecap="round" />
						<line x1="0" y1="20" x2="-10" y2="36" stroke={white} strokeWidth="5" strokeLinecap="round" />
						<line x1="0" y1="20" x2="10" y2="36" stroke={white} strokeWidth="5" strokeLinecap="round" />
					</g>
				</svg>
			</div>

			<div
				style={{
					flex: 1,
					backgroundColor: 'rgba(30, 41, 59, 0.92)',
					border: `3px solid ${cyan}`,
					borderRadius: 28,
					padding: '20px 18px',
					display: 'flex',
					flexDirection: 'column',
					alignItems: 'center',
					boxShadow: '0 0 32px rgba(34, 211, 238, 0.18)',
				}}
			>
				<div style={{fontFamily: numberFont.fontFamily, fontSize: 42, fontWeight: 700, color: cyan, marginBottom: 4}}>
					{rightLabel.toUpperCase()}
				</div>
				<svg width="320" height="310" viewBox="0 0 320 310">
					<line x1="20" y1="278" x2="300" y2="278" stroke="#475569" strokeWidth="5" strokeLinecap="round" />
					<path d="M 85 273 Q 150 -145 215 273" fill="none" stroke={yellow} strokeWidth="5" strokeDasharray="10 10" />
					<line x1="276" y1="273" x2="276" y2="26" stroke={cyan} strokeWidth="4" />
					<polygon points="276,18 266,36 286,36" fill={cyan} />
					<text x="252" y="138" textAnchor="end" fill={yellow} fontFamily={numberFont.fontFamily} fontSize="48" fontWeight="700">
						~6×
					</text>
					<g transform={`translate(${85 + moonX}, ${238 - moonHeight})`}>
						<circle cx="0" cy="-22" r="14" fill={white} />
						<line x1="0" y1="-8" x2="0" y2="20" stroke={white} strokeWidth="6" strokeLinecap="round" />
						<line x1="0" y1="2" x2="-16" y2="-10" stroke={white} strokeWidth="5" strokeLinecap="round" />
						<line x1="0" y1="2" x2="16" y2="-10" stroke={white} strokeWidth="5" strokeLinecap="round" />
						<circle cx="15" cy="-9" r="4" fill={cyan} />
						<line x1="0" y1="20" x2="-10" y2="36" stroke={white} strokeWidth="5" strokeLinecap="round" />
						<line x1="0" y1="20" x2="10" y2="36" stroke={white} strokeWidth="5" strokeLinecap="round" />
					</g>
				</svg>
			</div>
		</div>
	);
};

export const WarningSpacesuitBanner: React.FC<{
	readonly triggerFrame: number | null;
}> = ({triggerFrame}) => {
	const frame = useCurrentFrame();
	const {fps} = useVideoConfig();
	const cue = Math.max(36, (triggerFrame ?? 62) - 4);
	const stampIn = spring({
		frame: Math.max(0, frame - cue),
		fps,
		config: {damping: 12, stiffness: 220},
	});
	const showSuitAlert = frame >= cue;
	const pulse = 0.78 + ((Math.sin(frame * 0.3) + 1) * 0.5) * 0.22;

	return (
		<div style={{width: '100%', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 20}}>
			<svg width="640" height="110" viewBox="0 0 640 110">
				<line x1="90" y1="12" x2="90" y2="80" stroke={yellow} strokeWidth="9" strokeDasharray="12 10" strokeLinecap="round" />
				<polygon points="90,104 68,72 112,72" fill={yellow} />
				<text x="140" y="70" fill={white} fontFamily={numberFont.fontFamily} fontSize="40" fontWeight="700">
					GRAVITY PULLS DOWN
				</text>
			</svg>

			{showSuitAlert ? (
				<div
					style={{
						backgroundColor: 'rgba(251, 113, 133, 0.2)',
						border: `3.5px solid ${coral}`,
						borderRadius: 24,
						padding: '20px 38px',
						display: 'flex',
						flexDirection: 'column',
						alignItems: 'center',
						gap: 8,
						opacity: pulse,
						scale: String(interpolate(stampIn, [0, 1], [1.22, 1])),
					}}
				>
					<div style={{display: 'flex', alignItems: 'center', gap: 14}}>
						<svg width="46" height="46" viewBox="0 0 42 42">
							<polygon points="21,4 39,36 3,36" fill="none" stroke={coral} strokeWidth="4" strokeLinejoin="round" />
							<line x1="21" y1="15" x2="21" y2="25" stroke={coral} strokeWidth="4" strokeLinecap="round" />
							<circle cx="21" cy="31" r="2.2" fill={coral} />
						</svg>
						<span style={{fontFamily: numberFont.fontFamily, fontSize: 42, fontWeight: 700, letterSpacing: '0.06em', color: coral}}>
							VACUUM HAZARD
						</span>
					</div>
					<span style={{fontFamily: numberFont.fontFamily, fontSize: 36, fontWeight: 700, letterSpacing: '0.08em', color: white}}>
						SPACESUIT REQUIRED
					</span>
				</div>
			) : null}
		</div>
	);
};

export const OutroBrandCard: React.FC<{
	readonly totalSceneFrames: number | null;
}> = ({totalSceneFrames}) => {
	const frame = useCurrentFrame();
	const {fps} = useVideoConfig();
	const orbitAngle = frame * 3;
	const sceneLen = totalSceneFrames ?? 112;
	// Dedicated Subscribe overlay lasts only ~1.25s (38 frames) at the tail of the Short
	const subscribeStart = Math.max(40, sceneLen - 38);
	const showEndcard = frame >= subscribeStart;
	const cardSpring = spring({
		frame: Math.max(0, frame - subscribeStart),
		fps,
		config: {damping: 14, stiffness: 210},
	});

	return (
		<div style={{display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 18, paddingTop: 10}}>
			{!showEndcard ? (
				<>
					<svg width="150" height="150" viewBox="0 0 110 110">
						<circle cx="55" cy="55" r="24" fill={cyan} />
						<g transform={`rotate(${orbitAngle}, 55, 55)`}>
							<ellipse cx="55" cy="55" rx="48" ry="18" fill="none" stroke={yellow} strokeWidth="4.5" />
							<circle cx="103" cy="55" r="6.5" fill={white} />
						</g>
					</svg>
					<div style={{fontFamily: numberFont.fontFamily, fontSize: 40, fontWeight: 700, color: yellow, letterSpacing: '0.06em'}}>
						EARTH · MOON · MARS?
					</div>
				</>
			) : (
				<div
					style={{
						width: '100%',
						backgroundColor: 'rgba(30, 41, 59, 0.94)',
						border: '3px solid rgba(34, 211, 238, 0.5)',
						borderRadius: 30,
						padding: '22px 32px',
						display: 'flex',
						flexDirection: 'column',
						alignItems: 'center',
						gap: 10,
						scale: String(interpolate(cardSpring, [0, 1], [0.9, 1])),
						opacity: cardSpring,
						boxShadow: '0 20px 44px rgba(2, 6, 23, 0.55)',
					}}
				>
					<div style={{fontFamily: headlineFont.fontFamily, fontSize: 66, letterSpacing: '0.02em', color: white, lineHeight: 1}}>
						WHAT HAPPENS <span style={{color: cyan}}>IF</span>
					</div>
					<div style={{fontFamily: bodyFont.fontFamily, fontSize: 30, fontWeight: 700, color: '#E2E8F0'}}>
						{brandConfig.tagline}
					</div>
					<div
						style={{
							marginTop: 4,
							backgroundColor: yellow,
							color: navy,
							fontFamily: numberFont.fontFamily,
							fontSize: 32,
							fontWeight: 700,
							padding: '10px 36px',
							borderRadius: 999,
						}}
					>
						SUBSCRIBE
					</div>
				</div>
			)}
		</div>
	);
};

export const GenericSceneVisual: React.FC<{readonly scene: SceneData}> = ({
	scene,
}) => {
	return (
		<div
			style={{
				width: '100%',
				backgroundColor: 'rgba(30, 41, 59, 0.82)',
				border: '2.5px solid rgba(34, 211, 238, 0.35)',
				borderRadius: 28,
				padding: '32px 36px',
				fontFamily: bodyFont.fontFamily,
				fontSize: 42,
				fontWeight: 600,
				color: white,
				lineHeight: 1.38,
				textAlign: 'center',
			}}
		>
			{scene.visualConfig.customVisualIdea ?? scene.headline}
		</div>
	);
};
