import type React from 'react';
import {useId} from 'react';
import {AbsoluteFill, Img, interpolate, staticFile, useCurrentFrame} from 'remotion';
import brandConfig from '../../brand.config.json';
import type {WorldEventState} from '../character-engine';
import type {SceneData, ShotData} from '../types';

type CartoonEnvironmentProps = {
	readonly scene: SceneData;
	readonly shot: ShotData;
	readonly shotFrames: number;
	readonly worldEvents: readonly WorldEventState[];
	readonly isShort: boolean;
	readonly dangerTint: number;
	readonly useAiBackdrop: boolean;
};

const {cyan, yellow, coral, white} = brandConfig.colors;
const ink = '#020617';

const SPARKLE_STARS = [
	{x: 92, y: 120, s: 10, phase: 0},
	{x: 240, y: 82, s: 7, phase: 1.1},
	{x: 860, y: 108, s: 11, phase: 2.3},
	{x: 985, y: 185, s: 8, phase: 0.6},
	{x: 138, y: 295, s: 7, phase: 1.9},
	{x: 942, y: 390, s: 9, phase: 2.8},
	{x: 84, y: 840, s: 8, phase: 0.9},
	{x: 970, y: 890, s: 10, phase: 1.7},
];

const Starbursts: React.FC<{readonly frame: number; readonly opacity?: number}> = ({
	frame,
	opacity = 0.9,
}) => (
	<g opacity={opacity}>
		{SPARKLE_STARS.map((st, idx) => {
			const pulse = 0.55 + ((Math.sin(frame * 0.14 + st.phase) + 1) * 0.5) * 0.45;
			const r = st.s * pulse;
			return (
				<g key={idx} transform={`translate(${st.x}, ${st.y})`}>
					<path
						d={`M 0 ${-r} Q 0 0 ${r} 0 Q 0 0 0 ${r} Q 0 0 ${-r} 0 Q 0 0 0 ${-r} Z`}
						fill={idx % 3 === 0 ? yellow : white}
						opacity={0.75 * pulse}
					/>
				</g>
			);
		})}
	</g>
);

const CartoonCloud: React.FC<{
	readonly x: number;
	readonly y: number;
	readonly scale: number;
	readonly tint?: string;
}> = ({x, y, scale, tint = '#E0F2FE'}) => (
	<g transform={`translate(${x}, ${y}) scale(${scale})`}>
		<path
			d="M -68 20 Q -84 20 -84 4 Q -84 -14 -64 -16 Q -56 -40 -26 -42 Q 4 -44 18 -22 Q 44 -28 60 -10 Q 80 -6 80 12 Q 80 22 64 22 Z"
			fill={tint}
			stroke={ink}
			strokeWidth="4.5"
			strokeLinejoin="round"
		/>
		<path
			d="M -70 16 L 68 16"
			stroke="#93C5FD"
			strokeWidth="6"
			strokeLinecap="round"
			opacity="0.55"
		/>
	</g>
);

export const CartoonEnvironment: React.FC<CartoonEnvironmentProps> = ({
	scene,
	shot,
	shotFrames,
	worldEvents,
	isShort,
	dangerTint,
	useAiBackdrop,
}) => {
	const frame = useCurrentFrame();
	const wsUid = useId().replace(/:/g, '');
	const text =
		`${scene.id} ${scene.chapter} ${shot.layout} ${shot.visualIdea} ${shot.onScreenText ?? ''}`.toLowerCase();
	const sceneContext =
		`${scene.headline} ${scene.narration} ${scene.chapter}`.toLowerCase();

	if (!isShort) {
		const isWideOutro =
			shot.layout === 'outro-twist' ||
			text.includes('solar halo') ||
			text.includes('sun shines');
		const isWideCoast =
			!isWideOutro &&
			/(ocean|tide|tidal|wave|coast|port|fisher|bay|wetland|megawave|intertidal|waterline)/.test(
				`${text} ${sceneContext}`,
			);
		const isWideMeadow =
			!isWideOutro &&
			!isWideCoast &&
			/(owl|mouse|hunter|nocturnal|moonlit|airglow|tree|town|wildlife|phases|calendar)/.test(
				`${text} ${sceneContext}`,
			);
		const wideDrift = (frame * 1.1) % 320;
		const wideStars = [
			{x: 110, y: 85, s: 9, p: 0.2},
			{x: 340, y: 145, s: 7, p: 1.4},
			{x: 610, y: 74, s: 10, p: 2.1},
			{x: 890, y: 120, s: 8, p: 0.7},
			{x: 1180, y: 68, s: 11, p: 1.9},
			{x: 1470, y: 130, s: 8, p: 2.8},
			{x: 1760, y: 92, s: 10, p: 0.4},
			{x: 240, y: 310, s: 7, p: 2.3},
			{x: 1620, y: 290, s: 8, p: 1.1},
		];

		if (useAiBackdrop) {
			const widePlate =
				isWideCoast || isWideOutro
					? 'backgrounds/cartoon/wide-coast-night.jpg'
					: isWideMeadow
						? 'backgrounds/cartoon/wide-meadow-night.jpg'
						: 'backgrounds/cartoon/wide-space-terrace.jpg';
			const wideBreath = 1.045 + Math.sin(frame * 0.035) * 0.008;
			const widePanX = Math.sin(frame * 0.024) * 10;

			return (
				<AbsoluteFill style={{overflow: 'visible', backgroundColor: '#04091A'}}>
					<Img
						src={staticFile(widePlate)}
						style={{
							position: 'absolute',
							left: -86,
							top: isWideCoast || isWideOutro ? -52 : -38,
							width: 2092,
							height: 1177,
							objectFit: 'cover',
							transformOrigin: '50% 78%',
							transform: `translateX(${widePanX}px) scale(${wideBreath})`,
						}}
					/>

					{isWideOutro ? (
						<div
							style={{
								position: 'absolute',
								inset: -120,
								background:
									'radial-gradient(ellipse 960px 640px at 24% 54%, rgba(250, 204, 21, 0.24), transparent 72%)',
							}}
						/>
					) : null}

					<div
						style={{
							position: 'absolute',
							left: -140,
							right: -140,
							top: -120,
							height: 440,
							background:
								'linear-gradient(180deg, rgba(2, 6, 23, 0.42) 0%, rgba(2, 6, 23, 0.14) 65%, rgba(2, 6, 23, 0) 100%)',
						}}
					/>

					<svg
						width="100%"
						height="100%"
						viewBox="0 0 1920 1080"
						preserveAspectRatio="xMidYMid slice"
						style={{position: 'absolute', inset: 0, overflow: 'visible'}}
					>
						{wideStars.map((st, i) => {
							const pulse = 0.5 + ((Math.sin(frame * 0.14 + st.p) + 1) * 0.5) * 0.5;
							const r = st.s * 0.85 * pulse;
							return (
								<path
									key={i}
									transform={`translate(${st.x - widePanX * 0.45}, ${st.y})`}
									d={`M 0 ${-r} Q 0 0 ${r} 0 Q 0 0 0 ${r} Q 0 0 ${-r} 0 Q 0 0 0 ${-r} Z`}
									fill={i % 3 === 0 ? yellow : white}
									opacity={0.72 * pulse}
								/>
							);
						})}

						{/* Multi-plane foreground depth particles: fireflies on meadow, surf glints on coast, cosmic dust on terrace */}
						{[0, 1, 2, 3, 4, 5, 6].map((i) => {
							const baseX = 150 + i * 265;
							const fx = baseX + Math.sin(frame * 0.055 + i * 1.4) * 26 + widePanX * 1.35;
							const fy = isWideMeadow
								? 735 + Math.cos(frame * 0.065 + i * 1.9) * 58 + (i % 2) * 48
								: isWideCoast || isWideOutro
									? 705 + (i % 3) * 34 + Math.sin(frame * 0.09 + i) * 8
									: 620 + Math.cos(frame * 0.05 + i * 1.7) * 65;
							const glow = 0.32 + ((Math.sin(frame * 0.13 + i * 1.2) + 1) * 0.5) * 0.52;
							return (
								<g key={`fg-${i}`} opacity={glow}>
									<circle
										cx={fx}
										cy={fy}
										r={isWideMeadow ? 8 : 6}
										fill={isWideMeadow ? '#34D399' : cyan}
										opacity="0.26"
									/>
									<circle
										cx={fx}
										cy={fy}
										r={isWideMeadow ? 3.2 : 2.6}
										fill={isWideMeadow ? '#A7F3D0' : '#E0F2FE'}
									/>
								</g>
							);
						})}
					</svg>

					{dangerTint > 0 ? (
						<AbsoluteFill
							style={{
								backgroundColor: coral,
								opacity: dangerTint * 0.65,
							}}
						/>
					) : null}
				</AbsoluteFill>
			);
		}

		return (
			<AbsoluteFill style={{overflow: 'visible', backgroundColor: '#050B1D'}}>
				<svg
					width="100%"
					height="100%"
					viewBox="0 0 1920 1080"
					preserveAspectRatio="xMidYMid slice"
					style={{position: 'absolute', inset: 0, overflow: 'visible'}}
				>
					<defs>
						<linearGradient id={`${wsUid}-sky`} x1="0" y1="0" x2="0" y2="1">
							<stop offset="0%" stopColor="#04091A" />
							<stop offset="58%" stopColor={isWideCoast ? '#0D2A54' : isWideMeadow ? '#0A223E' : '#0B1A3D'} />
							<stop offset="100%" stopColor={isWideCoast ? '#0E4E75' : isWideMeadow ? '#0F3B4C' : '#132854'} />
						</linearGradient>
						<linearGradient id={`${wsUid}-twilight`} x1="0" y1="0" x2="1" y2="0">
							<stop offset="0%" stopColor="#0E7490" stopOpacity="0.45" />
							<stop offset="45%" stopColor="#0C4A6E" stopOpacity="0.25" />
							<stop offset="70%" stopColor="#050B1D" stopOpacity="0.88" />
							<stop offset="100%" stopColor="#050B1D" stopOpacity="0.96" />
						</linearGradient>
						<linearGradient id={`${wsUid}-ocean`} x1="0" y1="0" x2="0" y2="1">
							<stop offset="0%" stopColor="#0369A1" />
							<stop offset="100%" stopColor="#0891B2" />
						</linearGradient>
						<linearGradient id={`${wsUid}-sand`} x1="0" y1="0" x2="0" y2="1">
							<stop offset="0%" stopColor="#FBB855" />
							<stop offset="48%" stopColor="#EA9426" />
							<stop offset="100%" stopColor="#B45309" />
						</linearGradient>
						<linearGradient id={`${wsUid}-meadow`} x1="0" y1="0" x2="0" y2="1">
							<stop offset="0%" stopColor="#14532D" />
							<stop offset="55%" stopColor="#0F3B26" />
							<stop offset="100%" stopColor="#062016" />
						</linearGradient>
						<linearGradient id={`${wsUid}-deck`} x1="0" y1="0" x2="0" y2="1">
							<stop offset="0%" stopColor="#1E293B" />
							<stop offset="40%" stopColor="#0F172A" />
							<stop offset="100%" stopColor="#020617" />
						</linearGradient>
					</defs>

					<rect x="-220" y="-140" width="2360" height="1360" fill={`url(#${wsUid}-sky)`} />
					{isWideOutro ? (
						<rect x="-220" y="-140" width="2360" height="1060" fill={`url(#${wsUid}-twilight)`} />
					) : null}

					{/* Subtle orbital sky arcs + twinkling cartoon starbursts */}
					<path d="M -80 220 Q 540 -40 1240 140" fill="none" stroke={cyan} strokeWidth="2.5" opacity="0.2" />
					<path d="M 1180 -40 Q 1580 120 2020 260" fill="none" stroke={yellow} strokeWidth="2.5" opacity="0.18" />
					{wideStars.map((st, i) => {
						const pulse = 0.55 + ((Math.sin(frame * 0.14 + st.p) + 1) * 0.5) * 0.45;
						const r = st.s * pulse;
						return (
							<path
								key={i}
								transform={`translate(${st.x}, ${st.y})`}
								d={`M 0 ${-r} Q 0 0 ${r} 0 Q 0 0 0 ${r} Q 0 0 ${-r} 0 Q 0 0 0 ${-r} Z`}
								fill={i % 3 === 0 ? yellow : white}
								opacity={0.78 * pulse}
							/>
						);
					})}

					{isWideCoast || isWideOutro ? (
						<g>
							<CartoonCloud x={180 + wideDrift * 0.35} y={480} scale={1.2} tint="#BAE6FD" />
							<CartoonCloud x={1740 - wideDrift * 0.28} y={440} scale={1.35} tint="#E0F2FE" />
							<rect x="-220" y="665" width="2360" height="190" fill={`url(#${wsUid}-ocean)`} stroke={ink} strokeWidth="5" />
							{[0, 1, 2, 3].map((row) => {
								const wy = 694 + row * 36;
								const sx = Math.sin(frame * 0.14 + row) * 28;
								return (
									<path
										key={row}
										d={`M ${-260 + sx} ${wy} Q 140 ${wy - 14} 420 ${wy} T 1060 ${wy} T 1700 ${wy} T 2300 ${wy}`}
										fill="none"
										stroke={row % 2 === 0 ? '#E0F2FE' : cyan}
										strokeWidth={row === 0 ? 5 : 4}
										strokeLinecap="round"
										opacity={0.78 - row * 0.12}
									/>
								);
							})}
							<path
								d="M -220 842 Q 480 822 960 838 Q 1480 852 2140 832 L 2140 1220 L -220 1220 Z"
								fill={`url(#${wsUid}-sand)`}
								stroke={ink}
								strokeWidth="6"
							/>
							<path d="M -220 842 Q 480 822 960 838 Q 1480 852 2140 832" fill="none" stroke="#FEF3C7" strokeWidth="7" opacity="0.7" />
							{/* Subtle coastal sand ripples for foreground depth without distracting triangles */}
							<path d="M 120 965 Q 340 946 560 968" fill="none" stroke="#FCD36A" strokeWidth="6" strokeLinecap="round" opacity="0.45" />
							<path d="M 1340 955 Q 1580 936 1800 962" fill="none" stroke="#FCD36A" strokeWidth="6" strokeLinecap="round" opacity="0.45" />
							<path d="M 680 1015 Q 960 996 1240 1018" fill="none" stroke="#C26A11" strokeWidth="7" strokeLinecap="round" opacity="0.32" />
						</g>
					) : isWideMeadow ? (
						<g>
							{/* Atmospheric green-cyan night airglow horizon */}
							<path d="M -180 650 Q 480 560 960 620 T 2120 600 L 2120 850 L -180 850 Z" fill="#14B8A6" opacity="0.16" />
							{/* Distant layered rolling hills */}
							<path d="M -200 845 Q 260 725 680 800 Q 1120 710 1560 795 Q 1840 735 2120 830 L 2120 900 L -200 900 Z" fill="#0F2942" stroke={ink} strokeWidth="5" />
							{/* Side silhouetted cartoon pines cleanly framing edges */}
							{[60, 145, 1770, 1855].map((tx, idx) => (
								<polygon
									key={idx}
									points={`${tx},695 ${tx - 46},832 ${tx + 46},832`}
									fill="#06281E"
									stroke={ink}
									strokeWidth="4.5"
									strokeLinejoin="round"
								/>
							))}
							{/* Grassy night meadow ground anchored under mascot shoes */}
							<path d="M -220 844 Q 520 826 960 840 Q 1460 854 2140 836 L 2140 1220 L -220 1220 Z" fill={`url(#${wsUid}-meadow)`} stroke={ink} strokeWidth="6" />
							<path d="M -220 844 Q 520 826 960 840 Q 1460 854 2140 836" fill="none" stroke="#34D399" strokeWidth="5" opacity="0.48" />
						</g>
					) : (
						<g>
							{/* Cosmic deep-space nebula glow + sleek observatory deck floor anchored at y=848 */}
							<ellipse cx="1440" cy="420" rx="460" ry="210" fill={cyan} opacity="0.08" />
							<ellipse cx="440" cy="340" rx="340" ry="160" fill={yellow} opacity="0.06" />
							<circle cx="290" cy="210" r="18" fill={cyan} opacity="0.18" />
							<circle cx="1580" cy="180" r="24" fill={yellow} opacity="0.14" />
							<rect x="-220" y="846" width="2360" height="360" fill={`url(#${wsUid}-deck)`} stroke={ink} strokeWidth="6" />
							<line x1="-220" y1="846" x2="2140" y2="846" stroke={cyan} strokeWidth="4.5" opacity="0.78" />
							{[-120, 160, 440, 720, 1000, 1280, 1560, 1840, 2120].map((gx, i) => (
								<line
									key={i}
									x1={960 + (gx - 960) * 0.65}
									y1="850"
									x2={gx}
									y2="1120"
									stroke={cyan}
									strokeWidth="2.5"
									opacity="0.18"
								/>
							))}
						</g>
					)}
				</svg>

				{dangerTint > 0 ? (
					<AbsoluteFill
						style={{
							backgroundColor: coral,
							opacity: dangerTint * 0.65,
						}}
					/>
				) : null}
			</AbsoluteFill>
		);
	}
	const isBedroomHook =
		text.includes('window') ||
		text.includes('curtain') ||
		(shot.layout === 'hook-title' &&
			!text.includes('moon') &&
			!text.includes('ocean') &&
			!text.includes('tide'));
	const bedRe = /\b(bed|beds|bedtime|bedtimes|sleep twice)\b/;
	const isBedroomSleep =
		!isBedroomHook && (bedRe.test(text) || bedRe.test(sceneContext));
	const isDayNightOutdoor =
		text.includes('daylight') ||
		text.includes('12 hours') ||
		text.includes('24h to 12h') ||
		text.includes('solar day');
	const isChoiceFinale = shot.layout === 'outro-twist';
	const useTwilightSplit =
		isChoiceFinale &&
		(scene.narration.toLowerCase().includes('sunrise') ||
			sceneContext.includes('sun'));

	const dayNightEv = worldEvents.find((e) => e.event.type === 'day_night_transition');
	const dayCycle = dayNightEv
		? ((frame / Math.max(24, shotFrames - 4)) * 2) % 2
		: isDayNightOutdoor
			? 0.25
			: 1.5;
	const dayMix = Math.max(0, Math.min(1, 1 - Math.abs(dayCycle - 0.5) * 1.6));

	const sunBeamAlpha = isBedroomHook
		? interpolate(frame, [0, 16], [0.08, 0.24], {
				extrapolateLeft: 'clamp',
				extrapolateRight: 'clamp',
			})
		: 0.14;
	const cloudDrift = (frame * 1.4) % 260;

	if (useAiBackdrop) {
		const isBedroom = isBedroomHook || isBedroomSleep;
		const platePath = isBedroomSleep
			? 'backgrounds/cartoon/bedroom-midnight.jpg'
			: isBedroomHook
				? 'backgrounds/cartoon/bedroom-dawn.jpg'
				: useTwilightSplit
					? 'backgrounds/cartoon/coast-twilight-split.jpg'
					: 'backgrounds/cartoon/coast-daylight.jpg';
		const breathScale = 1.05 + Math.sin(frame * 0.036) * 0.008;
		const shortPanX = Math.sin(frame * 0.026) * 8;
		const imgTop = isBedroom ? -235 : useTwilightSplit ? -265 : -335;

		return (
			<AbsoluteFill
				style={{
					overflow: 'visible',
					backgroundColor: isBedroom ? '#060C1E' : '#C87D20',
				}}
			>
				{/* High-Depth 2.5D Illustrated Cartoon Environment Plate */}
				<Img
					src={staticFile(platePath)}
					style={{
						position: 'absolute',
						left: -106,
						top: imgTop,
						width: 1292,
						height: 2296,
						objectFit: 'cover',
						transformOrigin: '50% 74%',
						transform: `translateX(${shortPanX}px) scale(${breathScale})`,
					}}
				/>

				{/* Dynamic dawn-to-night cycle overlay on 12H outdoor scenes */}
				{isDayNightOutdoor ? (
					<div
						style={{
							position: 'absolute',
							left: -180,
							right: -180,
							top: -220,
							height: 1580,
							background:
								'linear-gradient(180deg, rgba(14, 116, 144, 0.36) 0%, rgba(245, 158, 11, 0.28) 70%, transparent 100%)',
							opacity: dayMix * 0.7,
						}}
					/>
				) : null}

				{/* Top readability scrim keeping 3D comic headlines razor sharp */}
				<div
					style={{
						position: 'absolute',
						left: -180,
						right: -180,
						top: -220,
						height: 640,
						background:
							'linear-gradient(180deg, rgba(2, 6, 23, 0.44) 0%, rgba(2, 6, 23, 0.12) 68%, rgba(2, 6, 23, 0) 100%)',
					}}
				/>

				{/* Live multi-plane SVG atmospheric particles & volumetric motes for cinematic depth */}
				<svg
					width="100%"
					height="100%"
					viewBox="0 0 1080 1920"
					preserveAspectRatio="xMidYMid slice"
					style={{position: 'absolute', inset: 0, overflow: 'visible'}}
				>
					{!isBedroom ? (
						<g>
							<Starbursts frame={frame} opacity={isDayNightOutdoor ? 0.38 + (1 - dayMix) * 0.52 : 0.8} />
							{[0, 1, 2, 3, 4].map((i) => {
								const sx = 180 + i * 185 + Math.sin(frame * 0.08 + i) * 22 + shortPanX * 1.25;
								const sy = 1185 + (i % 3) * 62 + Math.cos(frame * 0.09 + i) * 10;
								const alpha = 0.25 + ((Math.sin(frame * 0.15 + i * 1.3) + 1) * 0.5) * 0.48;
								return (
									<g key={`surf-${i}`} opacity={alpha}>
										<circle cx={sx} cy={sy} r="7" fill={cyan} opacity="0.24" />
										<circle cx={sx} cy={sy} r="2.8" fill="#E0F2FE" />
									</g>
								);
							})}
						</g>
					) : (
						<g>
							{[0, 1, 2, 3, 4, 5, 6].map((i) => {
								const mx = 175 + i * 124 + Math.sin(frame * 0.07 + i * 1.1) * 24 + shortPanX * 1.3;
								const my = 760 + ((i * 89 + frame * 1.05) % 560);
								const moteAlpha = 0.34 + ((Math.sin(frame * 0.13 + i) + 1) * 0.5) * 0.44;
								return (
									<g key={i} opacity={moteAlpha}>
										<circle
											cx={mx}
											cy={my}
											r={7 + (i % 2) * 2}
											fill={isBedroomSleep ? '#38BDF8' : '#FDE047'}
											opacity="0.22"
										/>
										<circle
											cx={mx}
											cy={my}
											r={2.8 + (i % 2)}
											fill={isBedroomSleep ? '#E0F2FE' : '#FEF9C3'}
										/>
									</g>
								);
							})}
						</g>
					)}
				</svg>

				{dangerTint > 0 ? (
					<AbsoluteFill
						style={{
							backgroundColor: coral,
							opacity: dangerTint * 0.65,
						}}
					/>
				) : null}
			</AbsoluteFill>
		);
	}

	return (
		<AbsoluteFill style={{overflow: 'visible', backgroundColor: '#09142B'}}>
			<svg
				width="100%"
				height="100%"
				viewBox="0 0 1080 1920"
				preserveAspectRatio="xMidYMid slice"
				style={{position: 'absolute', inset: 0, overflow: 'visible'}}
			>
				<defs>
					<linearGradient id="sky-night" x1="0" y1="0" x2="0" y2="1">
						<stop offset="0%" stopColor="#050B1D" />
						<stop offset="55%" stopColor="#0D2147" />
						<stop offset="100%" stopColor="#163566" />
					</linearGradient>
					<linearGradient id="sky-dawn" x1="0" y1="0" x2="0" y2="1">
						<stop offset="0%" stopColor="#082F49" />
						<stop offset="55%" stopColor="#0E7490" />
						<stop offset="100%" stopColor="#F59E0B" stopOpacity="0.48" />
					</linearGradient>
					<linearGradient id="wood-floor" x1="0" y1="0" x2="0" y2="1">
						<stop offset="0%" stopColor="#D97706" />
						<stop offset="32%" stopColor="#B45309" />
						<stop offset="100%" stopColor="#78350F" />
					</linearGradient>
					<linearGradient id="sand-shore" x1="0" y1="0" x2="0" y2="1">
						<stop offset="0%" stopColor="#FBBF24" />
						<stop offset="45%" stopColor="#D97706" />
						<stop offset="100%" stopColor="#92400E" />
					</linearGradient>
					<linearGradient id="ocean-band" x1="0" y1="0" x2="0" y2="1">
						<stop offset="0%" stopColor="#0369A1" />
						<stop offset="100%" stopColor="#0891B2" />
					</linearGradient>
					<linearGradient id="sun-beam" x1="0.5" y1="0" x2="0.5" y2="1">
						<stop offset="0%" stopColor={yellow} stopOpacity="0" />
						<stop offset="22%" stopColor={yellow} stopOpacity="0.4" />
						<stop offset="100%" stopColor={yellow} stopOpacity="0" />
					</linearGradient>
					<linearGradient id="sky-split" x1="0" y1="0" x2="1" y2="0">
						<stop offset="0%" stopColor="#0E7490" stopOpacity="0.48" />
						<stop offset="44%" stopColor="#082F49" stopOpacity="0.34" />
						<stop offset="56%" stopColor="#050B1D" stopOpacity="0.88" />
						<stop offset="100%" stopColor="#050B1D" stopOpacity="0.96" />
					</linearGradient>
				</defs>

				{/* Sky base gradient (overscanned beyond viewport for camera pans/zooms) */}
				<rect x="-180" y="-220" width="1440" height="2360" fill="url(#sky-night)" />
				{isDayNightOutdoor ? (
					<rect x="-180" y="-220" width="1440" height="2360" fill="url(#sky-dawn)" opacity={0.22 + dayMix * 0.65} />
				) : isChoiceFinale ? (
					<rect x="-180" y="-220" width="1440" height="1720" fill="url(#sky-split)" />
				) : null}

				{/* Shooting stars & faint orbital arcs in upper sky */}
				<path
					d="M -40 160 Q 170 40 340 -20"
					fill="none"
					stroke={cyan}
					strokeWidth="3"
					opacity="0.24"
				/>
				<path
					d="M 800 -20 Q 980 120 1120 280"
					fill="none"
					stroke={yellow}
					strokeWidth="3"
					opacity="0.2"
				/>
				<Starbursts frame={frame} opacity={isDayNightOutdoor ? 0.35 + (1 - dayMix) * 0.65 : 0.92} />

				{/* Bedroom Architecture OR Outdoor Horizon Stage */}
				{isBedroomHook || isBedroomSleep ? (
					<g>
						{/* Stylized interior bedroom wall wainscot */}
						<rect
							x="-180"
							y="860"
							width="1440"
							height="560"
							fill="#111C38"
							opacity="0.72"
						/>
						<line
							x1="-180"
							y1="1030"
							x2="1260"
							y2="1030"
							stroke="#1E3A5F"
							strokeWidth="8"
						/>
						{/* Subtle framed star picture on left bedroom wall */}
						{!shot.visualIdea.toLowerCase().includes('around') ? (
							<g transform="translate(88, 920)" opacity="0.65">
								<rect
									x="0"
									y="0"
									width="116"
									height="84"
									rx="10"
									fill="#0B132B"
									stroke={ink}
									strokeWidth="4.5"
								/>
								<circle cx="40" cy="40" r="14" fill={yellow} />
								<circle cx="82" cy="28" r="4" fill={white} />
								<circle cx="88" cy="56" r="3" fill={cyan} />
							</g>
						) : null}

						{/* Volumetric sunrise light rays streaming down to the floor */}
						{isBedroomHook ? (
							<polygon
								points="210,660 850,660 990,1460 90,1460"
								fill="url(#sun-beam)"
								opacity={sunBeamAlpha}
							/>
						) : null}

						{/* Floating golden dust motes in sunbeam */}
						{[0, 1, 2, 3, 4, 5].map((i) => {
							const mx = 220 + i * 125 + Math.sin(frame * 0.08 + i) * 18;
							const my = 860 + ((i * 87 + frame * 1.3) % 520);
							return (
								<circle
									key={i}
									cx={mx}
									cy={my}
									r={3.5 + (i % 2) * 1.5}
									fill={yellow}
									opacity={0.42 + Math.sin(frame * 0.12 + i) * 0.25}
								/>
							);
						})}

						{/* Warm Cartoon Wooden Bedroom Floor (anchors Mascot feet squarely around y=1410) */}
						<rect
							x="-180"
							y="1396"
							width="1440"
							height="760"
							fill="url(#wood-floor)"
							stroke={ink}
							strokeWidth="6"
						/>
						{/* Perspective floorboard lines */}
						{[-280, -80, 140, 380, 620, 860, 1100, 1340].map((fx, i) => (
							<line
								key={i}
								x1={540 + (fx - 540) * 0.58}
								y1="1400"
								x2={fx}
								y2="1920"
								stroke="#78350F"
								strokeWidth="4"
								opacity="0.7"
							/>
						))}
						{/* Cozy Cyan + Gold Bedroom Rug directly under character */}
						<ellipse
							cx="540"
							cy="1450"
							rx="270"
							ry="44"
							fill="#0E7490"
							stroke={ink}
							strokeWidth="5"
						/>
						<ellipse
							cx="540"
							cy="1448"
							rx="240"
							ry="34"
							fill="none"
							stroke={yellow}
							strokeWidth="4"
							strokeDasharray="16 10"
							opacity="0.85"
						/>
					</g>
				) : (
					<g>
						{/* Puffy cartoon drifting clouds */}
						<CartoonCloud x={140 + cloudDrift * 0.5} y={840} scale={1.1} tint="#BAE6FD" />
						<CartoonCloud x={880 - cloudDrift * 0.35} y={760} scale={1.25} tint="#E0F2FE" />

						{/* Distant deep ocean horizon shimmering under sun/stars */}
						<rect
							x="-180"
							y="1240"
							width="1440"
							height="200"
							fill="url(#ocean-band)"
							stroke={ink}
							strokeWidth="5"
						/>
						{/* Animated whitecap waves on ocean horizon */}
						{[0, 1, 2, 3].map((row) => {
							const y = 1272 + row * 34;
							const sx = Math.sin(frame * 0.14 + row) * 24;
							return (
								<path
									key={row}
									d={`M ${-220 + sx} ${y} Q 120 ${y - 16} 320 ${y} T 720 ${y} T 1320 ${y}`}
									fill="none"
									stroke={row % 2 === 0 ? '#E0F2FE' : cyan}
									strokeWidth={row === 0 ? 5 : 4}
									strokeLinecap="round"
									opacity={0.75 - row * 0.12}
								/>
							);
						})}

						{/* Warm Coastal Sand Foreground (matches reference image warm beach tone!) */}
						<path
							d="M -180 1405 Q 320 1372 640 1396 Q 900 1414 1260 1388 L 1260 2140 L -180 2140 Z"
							fill="url(#sand-shore)"
							stroke={ink}
							strokeWidth="6"
						/>
						<path
							d="M -180 1405 Q 320 1372 640 1396 Q 900 1414 1260 1388"
							fill="none"
							stroke="#FEF3C7"
							strokeWidth="8"
							opacity="0.65"
						/>
					</g>
				)}

				{/* Foreground Corner Silhouettes (Rocks + Grass tufts below subtitle area on outdoor beach scenes) */}
				{!(isBedroomHook || isBedroomSleep) ? (
					<g transform="translate(0, 0)">
						<path
							d="M -10 1890 Q 45 1780 120 1835 Q 165 1860 190 1925 L -10 1925 Z"
							fill="#334155"
							stroke={ink}
							strokeWidth="5.5"
						/>
						<path
							d="M 15 1860 Q 45 1790 22 1745 Q 60 1795 75 1845 Q 108 1790 112 1760 Q 112 1815 95 1875 Z"
							fill="#22C55E"
							stroke={ink}
							strokeWidth="4.5"
							strokeLinejoin="round"
						/>
						<path
							d="M 1090 1895 Q 1015 1790 935 1850 Q 895 1885 885 1925 L 1090 1925 Z"
							fill="#334155"
							stroke={ink}
							strokeWidth="5.5"
						/>
						<path
							d="M 1055 1875 Q 1020 1790 1052 1748 Q 1002 1800 990 1852 Q 958 1798 960 1766 Q 960 1825 978 1885 Z"
							fill="#22C55E"
							stroke={ink}
							strokeWidth="4.5"
							strokeLinejoin="round"
						/>
					</g>
				) : null}
			</svg>

			{dangerTint > 0 ? (
				<AbsoluteFill
					style={{
						backgroundColor: coral,
						opacity: dangerTint * 0.65,
					}}
				/>
			) : null}
		</AbsoluteFill>
	);
};
