import type React from 'react';
import {useId} from 'react';
import {Easing, interpolate, spring, useCurrentFrame, useVideoConfig} from 'remotion';
import brandConfig from '../../../brand.config.json';
import type {WorldEventState} from '../../character-engine';
import {bodyFont, headlineFont, numberFont} from '../../fonts';
import type {SceneData, ShotData} from '../../types';

const {navy, cyan, yellow, coral, white} = brandConfig.colors;
const ink = '#020617';

const CartoonSun: React.FC<{
	readonly cx: number;
	readonly cy: number;
	readonly r: number;
	readonly rotDeg: number;
	readonly glowOpacity: number;
	readonly rayCount: number;
}> = ({cx, cy, r, rotDeg, glowOpacity, rayCount}) => (
	<g transform={`translate(${cx}, ${cy})`}>
		<circle cx="0" cy="0" r={r * 1.72} fill={yellow} opacity={glowOpacity} />
		<g transform={`rotate(${rotDeg})`}>
			{Array.from({length: rayCount}).map((_, i) => {
				const a = (i / rayCount) * 360;
				return (
					<polygon
						key={i}
						points={`${-r * 0.28},${-r * 0.92} 0,${-r * 1.48} ${r * 0.28},${-r * 0.92}`}
						fill="#F59E0B"
						stroke={ink}
						strokeWidth={Math.max(2, r * 0.14)}
						strokeLinejoin="round"
						transform={`rotate(${a})`}
					/>
				);
			})}
		</g>
		<circle cx="0" cy="0" r={r} fill={yellow} stroke={ink} strokeWidth={Math.max(3, r * 0.18)} />
		<path
			d={`M ${-r * 0.85} 0 A ${r * 0.85} ${r * 0.85} 0 0 0 ${r * 0.85} 0 A ${r * 0.9} ${r * 0.65} 0 0 1 ${-r * 0.85} 0 Z`}
			fill="#F59E0B"
			opacity="0.48"
		/>
		<ellipse
			cx={-r * 0.26}
			cy={-r * 0.3}
			rx={r * 0.32}
			ry={r * 0.16}
			transform={`rotate(-25, ${-r * 0.26}, ${-r * 0.3})`}
			fill="#FEF9C3"
			opacity="0.92"
		/>
	</g>
);

const CartoonMoon: React.FC<{
	readonly cx: number;
	readonly cy: number;
	readonly r: number;
	readonly strokeAccent: string;
}> = ({cx, cy, r, strokeAccent}) => (
	<g transform={`translate(${cx}, ${cy})`}>
		<circle cx="0" cy="0" r={r * 1.24} fill={cyan} opacity="0.16" />
		<circle cx="0" cy="0" r={r} fill={white} stroke={ink} strokeWidth={Math.max(3.5, r * 0.18)} />
		<circle cx="0" cy="0" r={r * 0.92} fill="none" stroke={strokeAccent} strokeWidth={Math.max(1.5, r * 0.08)} opacity="0.7" />
		<path
			d={`M ${-r * 0.8} 0 A ${r * 0.8} ${r * 0.8} 0 0 0 ${r * 0.8} 0 A ${r * 0.88} ${r * 0.6} 0 0 1 ${-r * 0.8} 0 Z`}
			fill="#CBD5E1"
			opacity="0.48"
		/>
		<circle cx={-r * 0.28} cy={-r * 0.22} r={r * 0.17} fill="#94A3B8" opacity="0.6" />
		<circle cx={r * 0.32} cy={r * 0.24} r={r * 0.22} fill="#94A3B8" opacity="0.55" />
		<circle cx={-r * 0.1} cy={r * 0.35} r={r * 0.11} fill="#94A3B8" opacity="0.5" />
	</g>
);

type ParsedRange = {
	readonly from: number;
	readonly to: number;
	readonly suffix: string;
};

const parseNumericRange = (shot: ShotData, scene: SceneData): ParsedRange => {
	const raw = `${shot.onScreenText ?? ''} ${shot.visualIdea}`;
	const pairMatch = raw.match(
		/(-?\d+(?:[.,]\d+)?)\s*(?:h|hr|hrs|x|%|°c|°f|km\/h|s)?\s*(?:->|→|to|-)\s*(-?\d+(?:[.,]\d+)?)\s*([a-zA-Z%°/]+)?/i,
	);
	if (pairMatch) {
		const from = Number.parseFloat(pairMatch[1].replace(',', ''));
		const to = Number.parseFloat(pairMatch[2].replace(',', ''));
		const suffix = scene.visualConfig.statUnit ?? pairMatch[3] ?? '';
		if (!Number.isNaN(from) && !Number.isNaN(to)) {
			return {from, to, suffix};
		}
	}

	if (scene.visualConfig.statFrom !== null && scene.visualConfig.statTo !== null) {
		return {
			from: scene.visualConfig.statFrom,
			to: scene.visualConfig.statTo,
			suffix: scene.visualConfig.statUnit ?? '',
		};
	}

	const singleMatch = (shot.onScreenText ?? '').match(
		/([+-]?\d+(?:[.,]\d+)?)\s*([a-zA-Z%°×x]+)?/,
	);
	if (singleMatch) {
		const target = Number.parseFloat(singleMatch[1].replace(',', ''));
		if (!Number.isNaN(target)) {
			return {from: 0, to: target, suffix: singleMatch[2] ?? ''};
		}
	}

	return {from: 0, to: 100, suffix: '%'};
};

type ScienceMotif =
	| 'two-sunrises'
	| 'dual-clock-race'
	| 'moon-vanish-ocean'
	| 'moon-vanish-sky'
	| 'lunar-tides'
	| 'moonlight-night'
	| 'wildlife-night'
	| 'eclipse-geometry'
	| 'earth-tilt-wobble'
	| 'orbit-planet'
	| 'time-clock'
	| 'weather-wave'
	| 'motion-arc'
	| 'bio-energy'
	| 'science-lens';

const pickScienceMotif = (shot: ShotData): ScienceMotif => {
	const text =
		`${shot.visualIdea} ${shot.visualPurpose} ${shot.onScreenText ?? ''} ${shot.narrationSegment}`.toLowerCase();
	if (
		/(sunrise|sun rises|rises,\s*sets|twenty-four-hour indicator|two sunrise|window|curtain)/.test(
			text,
		)
	) {
		return 'two-sunrises';
	}
	if (/(overtakes|mismatched clock|solar clock.*body clock)/.test(text)) {
		return 'dual-clock-race';
	}
	if (
		!/gravity/.test(text) &&
		/(vanish|disappear|gone|vacant outline|no debris)/.test(text) &&
		/(ocean|beach|coast|waves)/.test(text)
	) {
		return 'moon-vanish-ocean';
	}
	if (!/gravity/.test(text) && /(vanish|disappear|vacant outline|empty sky|empty lunar orbit|debris)/.test(text)) {
		return 'moon-vanish-sky';
	}
	if (/(owl|mouse|predator|wildlife|crab|hunter|nocturnal)/.test(text)) {
		return 'wildlife-night';
	}
	if (/(eclipse|unobstructed sun|earth’s shadow|earth shadow)/.test(text)) {
		return 'eclipse-geometry';
	}
	if (/(tilt|gyroscope|wobble|axial|timescale|rotation.*braking|ice age|climate)/.test(text)) {
		return 'earth-tilt-wobble';
	}
	if (/(bulge|tide|tidal|solar tide|coastal|wetland|mangrove|port|megawave|dry-ocean)/.test(text)) {
		return 'lunar-tides';
	}
	if (/(moonlight|moonlit|airglow|stars still shine|moon phases|crescent)/.test(text)) {
		return 'moonlight-night';
	}
	if (/(earth|planet|moon|sun|orbit|gravity|space|star|vacuum|spin|rotation)/.test(text)) {
		return 'orbit-planet';
	}
	if (/(clock|watch|time|hour|second|day|year|calendar|timer|midnight)/.test(text)) {
		return 'time-clock';
	}
	if (/(wind|storm|weather|air|ocean|water|wave|rain|cloud|hurricane|atmosphere)/.test(text)) {
		return 'weather-wave';
	}
	if (/(jump|leap|speed|fast|launch|rocket|throw|fly|tangent|velocity|km\/h|mph)/.test(text)) {
		return 'motion-arc';
	}
	if (/(brain|sleep|body|heart|neuron|signal|plant|eye|heat|temperature|energy|cold|yawn)/.test(text)) {
		return 'bio-energy';
	}
	return 'science-lens';
};

const AnimatedScienceMotif: React.FC<{
	readonly motif: ScienceMotif;
	readonly shotFrames: number;
	readonly triggerFrame: number | null;
	readonly worldEvents: readonly WorldEventState[];
	readonly isShort: boolean;
}> = ({motif, shotFrames, triggerFrame, worldEvents, isShort}) => {
	const frame = useCurrentFrame();
	const motifUid = useId().replace(/:/g, '');
	const w = isShort ? 940 : 660;
	const h = isShort ? 345 : 300;
	const spinDeg = (frame / Math.max(24, shotFrames)) * 220;
	const pulse = 0.72 + ((Math.sin(frame * 0.2) + 1) * 0.5) * 0.28;
	const t = (frame % 64) / 64;

	if (motif === 'two-sunrises') {
		const hasCurtainPullEvent = worldEvents.some((ev) => ev.event.target === 'curtain');
		const sunriseEv = worldEvents.find((ev) => ev.event.type === 'sunrise_cycle');
		const secondCue = sunriseEv
			? Math.max(12, Math.round((sunriseEv.startFrame + sunriseEv.endFrame) * 0.5))
			: Math.max(14, Math.min(shotFrames - 18, triggerFrame ?? Math.round(shotFrames * 0.38)));
		const isSecondActive = !hasCurtainPullEvent && frame >= secondCue;
		const arcU = hasCurtainPullEvent
			? interpolate(frame, [0, Math.max(20, shotFrames)], [0.12, 0.48], {
					extrapolateLeft: 'clamp',
					extrapolateRight: 'clamp',
				})
			: sunriseEv
				? isSecondActive
					? interpolate(sunriseEv.progress, [0.5, 1], [0, 0.75], {
							extrapolateLeft: 'clamp',
							extrapolateRight: 'clamp',
						})
					: interpolate(sunriseEv.progress, [0, 0.5], [0, 1], {
							extrapolateLeft: 'clamp',
							extrapolateRight: 'clamp',
						})
				: isSecondActive
					? interpolate(frame, [secondCue, Math.max(secondCue + 16, shotFrames - 8)], [0, 0.68], {
							extrapolateLeft: 'clamp',
							extrapolateRight: 'clamp',
						})
					: interpolate(frame, [0, secondCue], [0, 1], {
							extrapolateLeft: 'clamp',
							extrapolateRight: 'clamp',
						});
		const sunX = interpolate(arcU, [0, 1], isSecondActive ? [286, 442] : [76, 232]);
		const sunY = 178 - Math.sin(arcU * Math.PI) * 102;
		const nightPhase = !isSecondActive && !hasCurtainPullEvent && arcU > 0.72;
		const hoursShown = hasCurtainPullEvent
			? Math.max(1, Math.min(5, Math.round((frame / Math.max(20, shotFrames)) * 4) + 1))
			: Math.min(24, Math.round((frame / Math.max(24, shotFrames - 6)) * 24));
		const watchAngle = hasCurtainPullEvent
			? hoursShown * 15
			: (frame / Math.max(24, shotFrames - 6)) * 360;
		const curtainOpen = hasCurtainPullEvent
			? interpolate(frame, [0, 16], [0.22, 1], {
					extrapolateLeft: 'clamp',
					extrapolateRight: 'clamp',
					easing: Easing.out(Easing.cubic),
				})
			: 1;
		const curtainW = interpolate(curtainOpen, [0, 1], [54, 24]);

		const windowClipId = `win-${Math.round(isShort ? 1 : 0)}`;
		const winSky = nightPhase
			? '#071127'
			: isSecondActive
				? '#9A3412'
				: '#0C4A6E';
		const winGlow = nightPhase ? '#1E293B' : isSecondActive ? '#F59E0B' : '#0284C7';

		return (
			<svg width={w} height={h} viewBox="0 0 640 250" style={{overflow: 'visible'}}>
				<defs>
					<clipPath id={windowClipId}>
						<rect x="38" y="16" width="432" height="210" rx="18" />
					</clipPath>
				</defs>

				{/* Hard Comic Drop Shadow */}
				<rect x="34" y="20" width="440" height="218" rx="22" fill={ink} opacity="0.88" />
				{/* Bedroom Window Frame */}
				<rect x="34" y="12" width="440" height="218" rx="22" fill={winSky} stroke={ink} strokeWidth="7" />

				<g clipPath={`url(#${windowClipId})`}>
					<rect x="34" y="120" width="440" height="114" fill={winGlow} opacity="0.58" />
					{nightPhase ? (
						<g fill={white} opacity="0.92">
							<circle cx="110" cy="58" r="3.5" />
							<circle cx="195" cy="48" r="3" />
							<circle cx="330" cy="62" r="3.5" />
							<circle cx="408" cy="46" r="3" />
						</g>
					) : null}

					<path d="M 76 178 Q 154 42 232 178" fill="none" stroke={yellow} strokeWidth="4.5" strokeDasharray="8 8" opacity="0.8" />
					<path d="M 286 178 Q 364 42 442 178" fill="none" stroke={cyan} strokeWidth="4.5" strokeDasharray="8 8" opacity="0.85" />
					<line x1="38" y1="178" x2="470" y2="178" stroke={ink} strokeWidth="6" />
					<line x1="38" y1="178" x2="470" y2="178" stroke="#E2E8F0" strokeWidth="3" />

					<CartoonSun
						cx={sunX}
						cy={sunY}
						r={19}
						rotDeg={frame * 2.5}
						glowOpacity={isSecondActive ? 0.42 : 0.28}
						rayCount={10}
					/>

					<text
						x="174"
						y="210"
						textAnchor="middle"
						fill={yellow}
						stroke={ink}
						strokeWidth="4.5"
						paintOrder="stroke fill"
						fontFamily={numberFont.fontFamily}
						fontSize="24"
						fontWeight="800"
					>
						SUNRISE #1
					</text>
					<text
						x="334"
						y="210"
						textAnchor="middle"
						fill={isSecondActive ? cyan : '#94A3B8'}
						stroke={ink}
						strokeWidth="4.5"
						paintOrder="stroke fill"
						fontFamily={numberFont.fontFamily}
						fontSize="24"
						fontWeight="800"
					>
						SUNRISE #2
					</text>
				</g>

				{/* Window Inner Trim & Central Mullion */}
				<rect x="40" y="18" width="428" height="206" rx="16" fill="none" stroke={cyan} strokeWidth="3" opacity="0.7" />
				<line x1="254" y1="14" x2="254" y2="226" stroke={ink} strokeWidth="8" />
				<line x1="254" y1="14" x2="254" y2="226" stroke="#CBD5E1" strokeWidth="3.5" />

				{/* Window Sill */}
				<rect x="18" y="222" width="472" height="18" rx="8" fill="#1E293B" stroke={ink} strokeWidth="5.5" />
				<rect x="24" y="225" width="460" height="4" rx="2" fill={cyan} opacity="0.65" />

				{/* Comic Draped Curtains Sliding Open */}
				{[
					{x: 36, foldX: 36 + curtainW * 0.45},
					{x: 472 - curtainW, foldX: 472 - curtainW * 0.45},
				].map((c, ci) => (
					<g key={ci}>
						<rect
							x={c.x}
							y="16"
							width={curtainW}
							height="206"
							rx="10"
							fill="#0E7490"
							stroke={ink}
							strokeWidth="5"
						/>
						{curtainW > 32 ? (
							<line
								x1={c.foldX}
								y1="26"
								x2={c.foldX}
								y2="212"
								stroke="#083344"
								strokeWidth="5"
								strokeLinecap="round"
							/>
						) : null}
						<rect
							x={c.x + 2}
							y="124"
							width={Math.max(12, curtainW - 4)}
							height="10"
							rx="5"
							fill={yellow}
							stroke={ink}
							strokeWidth="2.5"
						/>
					</g>
				))}

				{/* Curtain Rod + Gold Finials */}
				<line x1="22" y1="12" x2="486" y2="12" stroke={ink} strokeWidth="9" strokeLinecap="round" />
				<line x1="22" y1="12" x2="486" y2="12" stroke="#E2E8F0" strokeWidth="4" strokeLinecap="round" />
				<circle cx="22" cy="12" r="8" fill={yellow} stroke={ink} strokeWidth="3.5" />
				<circle cx="486" cy="12" r="8" fill={yellow} stroke={ink} strokeWidth="3.5" />

				{/* 24-Hour Comic Pocket Watch Indicator */}
				<g transform="translate(560, 114)">
					<circle cx="0" cy="-64" r="10" fill="none" stroke={ink} strokeWidth="7" />
					<circle cx="0" cy="-64" r="10" fill="none" stroke={yellow} strokeWidth="3.5" />
					<circle cx="0" cy="8" r="56" fill={ink} opacity="0.88" />
					<circle cx="0" cy="0" r="56" fill="#0F172A" stroke={ink} strokeWidth="8" />
					<circle cx="0" cy="0" r="50" fill="none" stroke={cyan} strokeWidth="4" />
					{[0, 90, 180, 270].map((deg) => (
						<line
							key={deg}
							x1="0"
							y1="-44"
							x2="0"
							y2="-36"
							stroke={white}
							strokeWidth="3.5"
							strokeLinecap="round"
							transform={`rotate(${deg})`}
						/>
					))}
					<g transform={`rotate(${watchAngle})`}>
						<line x1="0" y1="4" x2="0" y2="-36" stroke={ink} strokeWidth="9" strokeLinecap="round" />
						<line x1="0" y1="4" x2="0" y2="-36" stroke={yellow} strokeWidth="5" strokeLinecap="round" />
					</g>
					<circle cx="0" cy="0" r="6.5" fill={white} stroke={ink} strokeWidth="3" />
					<text
						x="0"
						y="86"
						textAnchor="middle"
						fill={cyan}
						stroke={ink}
						strokeWidth="4.5"
						letterSpacing="1"
						paintOrder="stroke fill"
						fontFamily={numberFont.fontFamily}
						fontSize="28"
						fontWeight="800"
					>
						{hoursShown}H / 24H
					</text>
				</g>
			</svg>
		);
	}

	if (motif === 'dual-clock-race') {
		// Fast 12H solar dial visibly overtakes & laps slower ~24H biological dial
		const fastDeg = frame * 13;
		const slowDeg = frame * 5.2;
		return (
			<svg width={w} height={h} viewBox="-12 0 664 250" style={{overflow: 'visible'}}>
				<circle cx="320" cy="132" r="96" fill={ink} opacity="0.88" />
				<circle cx="320" cy="124" r="96" fill="#0F172A" stroke={ink} strokeWidth="8" />
				<circle cx="320" cy="124" r="89" fill="none" stroke={cyan} strokeWidth="4.5" />
				<circle cx="320" cy="124" r="72" fill="none" stroke={yellow} strokeWidth="4" strokeDasharray="10 8" opacity="0.8" />
				<path d="M 398 58 A 104 104 0 0 1 420 156" fill="none" stroke={ink} strokeWidth="9" strokeLinecap="round" />
				<path d="M 398 58 A 104 104 0 0 1 420 156" fill="none" stroke={yellow} strokeWidth="5" strokeLinecap="round" />
				<polygon points="418,162 406,144 430,146" fill={yellow} stroke={ink} strokeWidth="3" strokeLinejoin="round" />

				<g transform={`translate(320, 124) rotate(${slowDeg})`}>
					<line x1="0" y1="0" x2="0" y2="-56" stroke={ink} strokeWidth="12" strokeLinecap="round" />
					<line x1="0" y1="0" x2="0" y2="-56" stroke={cyan} strokeWidth="7" strokeLinecap="round" />
				</g>
				<g transform={`translate(320, 124) rotate(${fastDeg})`}>
					<line x1="0" y1="0" x2="0" y2="-82" stroke={ink} strokeWidth="10" strokeLinecap="round" />
					<line x1="0" y1="0" x2="0" y2="-82" stroke={yellow} strokeWidth="5.5" strokeLinecap="round" />
				</g>
				<circle cx="320" cy="124" r="9" fill={white} stroke={ink} strokeWidth="3.5" />

				<text x="108" y="114" textAnchor="middle" fill={yellow} stroke={ink} strokeWidth="6.5" paintOrder="stroke fill" fontFamily={numberFont.fontFamily} fontSize="31" fontWeight="800">
					SOLAR: 12H
				</text>
				<text x="108" y="148" textAnchor="middle" fill={yellow} stroke={ink} strokeWidth="5" paintOrder="stroke fill" fontFamily={numberFont.fontFamily} fontSize="24" fontWeight="800">
					LAPS FASTER
				</text>

				<text x="534" y="114" textAnchor="middle" fill={cyan} stroke={ink} strokeWidth="6.5" paintOrder="stroke fill" fontFamily={numberFont.fontFamily} fontSize="31" fontWeight="800">
					BODY: ~24H
				</text>
				<text x="534" y="148" textAnchor="middle" fill={coral} stroke={ink} strokeWidth="5" paintOrder="stroke fill" fontFamily={numberFont.fontFamily} fontSize="24" fontWeight="800">
					CANNOT KEEP UP
				</text>
			</svg>
		);
	}

	if (motif === 'moon-vanish-ocean' || motif === 'moon-vanish-sky') {
		const vanishEv = worldEvents.find((ev) => ev.event.type === 'object_disappear');
		const vp = vanishEv
			? vanishEv.progress
			: interpolate(frame, [0, 16], [0.14, 1], {
					extrapolateLeft: 'clamp',
					extrapolateRight: 'clamp',
				});
		const moonOpacity = Math.max(0, 1 - vp * 1.15);
		const moonScale = interpolate(vp, [0, 1], [1, 0.55]);
		const rippleR = 40 + vp * 64;
		const waveShift = (frame * 5) % 80;
		const showOcean = motif === 'moon-vanish-ocean';
		const panelClipId = `${motifUid}-vanish-panel`;
		return (
			<svg width={w} height={h} viewBox="0 0 640 250" style={{overflow: 'visible'}}>
				<defs>
					<clipPath id={panelClipId}>
						<rect x="28" y="14" width="584" height="222" rx="24" />
					</clipPath>
				</defs>
				<rect x="24" y="18" width="592" height="230" rx="28" fill={ink} opacity="0.88" />
				<rect x="24" y="10" width="592" height="230" rx="28" fill="#091124" stroke={ink} strokeWidth="7" />
				<g clipPath={`url(#${panelClipId})`}>
					<g fill={white} opacity={0.55 + vp * 0.35}>
						<circle cx="96" cy="48" r="3.2" />
						<circle cx="176" cy="84" r="2.6" />
						<circle cx="242" cy="42" r="3.2" />
						<circle cx="496" cy="54" r="3.2" />
						<circle cx="556" cy="96" r="2.8" />
					</g>
					{/* Vanishing Moon (immediate Frame-0 wipe with empty orbital ring, zero explosion) */}
					<circle cx={showOcean ? 420 : 454} cy={showOcean ? 84 : 78} r={rippleR} fill="none" stroke={cyan} strokeWidth="3.5" opacity={Math.max(0, 1 - vp) * 0.75} />
					<circle cx={showOcean ? 420 : 454} cy={showOcean ? 84 : 78} r="36" fill="none" stroke="#64748B" strokeWidth="4" strokeDasharray="8 8" />
					<g transform={`translate(${showOcean ? 420 : 454}, ${showOcean ? 84 : 78}) scale(${moonScale})`} opacity={moonOpacity}>
						<CartoonMoon cx={0} cy={0} r={34} strokeAccent={cyan} />
					</g>
					<text
						x={showOcean ? 420 : 454}
						y={showOcean ? 148 : 144}
						textAnchor="middle"
						fill={vp > 0.6 ? coral : cyan}
						stroke={ink}
						strokeWidth="5.5"
						paintOrder="stroke fill"
						fontFamily={numberFont.fontFamily}
						fontSize="23"
						fontWeight="800"
					>
						{vp > 0.65 ? 'MOON VANISHED' : 'MOON VANISHING...'}
					</text>

					{showOcean ? (
						<>
							<path
								d={`M 24 186 Q 116 ${174 + Math.sin(frame * 0.2) * 5} 196 186 T 356 186 T 516 186 T 616 186 L 616 242 L 24 242 Z`}
								fill="#0369A1"
								stroke={ink}
								strokeWidth="6"
							/>
							<path
								d={`M 24 186 Q 116 ${174 + Math.sin(frame * 0.2) * 5} 196 186 T 356 186 T 516 186 T 616 186`}
								fill="none"
								stroke="#7DD3FC"
								strokeWidth="4"
							/>
							<path
								d={`M 24 206 Q 130 ${196 + Math.cos(frame * 0.22) * 5} 230 206 T 430 206 T 616 206`}
								fill="none"
								stroke={cyan}
								strokeWidth="3.5"
								strokeDashoffset={-waveShift}
							/>
							<text
								x="175"
								y="222"
								textAnchor="middle"
								fill={yellow}
								stroke={ink}
								strokeWidth="5"
								paintOrder="stroke fill"
								fontFamily={numberFont.fontFamily}
								fontSize="22"
								fontWeight="800"
							>
								OCEAN RESPONDS...
							</text>
						</>
					) : (
						<>
							<ellipse cx="185" cy="144" rx="122" ry="38" fill="none" stroke={yellow} strokeWidth="3.5" strokeDasharray="10 10" opacity="0.72" />
							<circle cx="185" cy="144" r="30" fill="#2563EB" stroke={ink} strokeWidth="5.5" />
							<ellipse cx="174" cy="135" rx="11" ry="7" fill="#22C55E" />
							<ellipse cx="198" cy="153" rx="12" ry="7.5" fill="#22C55E" />
							<CartoonSun cx={98} cy={144} r={15} rotDeg={frame * 1.6} glowOpacity={0.35} rayCount={8} />
							<text
								x="208"
								y="220"
								textAnchor="middle"
								fill={cyan}
								stroke={ink}
								strokeWidth="5"
								paintOrder="stroke fill"
								fontFamily={numberFont.fontFamily}
								fontSize="21"
								fontWeight="800"
							>
								EARTH ORBIT INTACT · NO DEBRIS
							</text>
						</>
					)}
				</g>
				<rect x="28" y="14" width="584" height="222" rx="24" fill="none" stroke={cyan} strokeWidth="3" />
			</svg>
		);
	}

	if (motif === 'lunar-tides') {
		const tideEv = worldEvents.find((ev) => ev.event.type === 'tidal_bulge_change');
		const isShrinking =
			tideEv && (tideEv.event.toValue ?? 1.4) < (tideEv.event.fromValue ?? 1.2);
		const p = tideEv ? tideEv.progress : 0;
		const bulgeRx = tideEv
			? interpolate(p, [0, 1], [
					82 * (tideEv.event.fromValue ?? 1.15),
					82 * (tideEv.event.toValue ?? 1.4),
				])
			: 108;
		const moonFade = isShrinking
			? interpolate(p, [0, 0.75], [1, 0.14], {
					extrapolateLeft: 'clamp',
					extrapolateRight: 'clamp',
				})
			: 1;
		return (
			<svg width={w} height={h} viewBox="0 0 640 250" style={{overflow: 'visible'}}>
				<rect x="24" y="18" width="592" height="230" rx="28" fill={ink} opacity="0.88" />
				<rect x="24" y="10" width="592" height="230" rx="28" fill="#0F172A" stroke={ink} strokeWidth="7" />
				<rect x="28" y="14" width="584" height="222" rx="24" fill="none" stroke={cyan} strokeWidth="3" />
				{/* Sun tidal source (remains constant) */}
				<CartoonSun cx={96} cy={120} r={28} rotDeg={frame * 1.4} glowOpacity={0.34} rayCount={10} />
				<line x1="142" y1="120" x2="198" y2="120" stroke={ink} strokeWidth="9" strokeLinecap="round" />
				<line x1="142" y1="120" x2="198" y2="120" stroke={yellow} strokeWidth="5" strokeLinecap="round" />
				<polygon points="204,120 186,110 186,130" fill={yellow} stroke={ink} strokeWidth="2.5" strokeLinejoin="round" />
				<text x="96" y="180" textAnchor="middle" fill={yellow} stroke={ink} strokeWidth="4.5" paintOrder="stroke fill" fontFamily={numberFont.fontFamily} fontSize="22" fontWeight="800">
					SOLAR TIDE
				</text>

				{/* Earth + dynamic ocean shell bulge */}
				<ellipse cx="320" cy="120" rx={bulgeRx} ry="64" fill="rgba(34, 211, 238, 0.28)" stroke={ink} strokeWidth="8" />
				<ellipse cx="320" cy="120" rx={bulgeRx} ry="64" fill="none" stroke={cyan} strokeWidth="4" />
				<circle cx="320" cy="120" r="46" fill="#2563EB" stroke={ink} strokeWidth="6" />
				<ellipse cx="306" cy="108" rx="16" ry="10" fill="#22C55E" stroke={ink} strokeWidth="2.5" />
				<ellipse cx="336" cy="132" rx="18" ry="11" fill="#22C55E" stroke={ink} strokeWidth="2.5" />

				{/* Moon tidal source (fades only when lunar pull removes) */}
				<g opacity={moonFade}>
					<CartoonMoon cx={536} cy={120} r={25} strokeAccent={cyan} />
					<line x1="496" y1="120" x2="438" y2="120" stroke={ink} strokeWidth="9.5" strokeLinecap="round" />
					<line x1="496" y1="120" x2="438" y2="120" stroke={cyan} strokeWidth="5.5" strokeLinecap="round" />
					<polygon points="432,120 450,110 450,130" fill={cyan} stroke={ink} strokeWidth="2.5" strokeLinejoin="round" />
				</g>
				<circle cx="536" cy="120" r="28" fill="none" stroke="#64748B" strokeWidth="2.5" strokeDasharray="6 6" />
				<text x="536" y="180" textAnchor="middle" fill="#E2E8F0" stroke={ink} strokeWidth="4.5" paintOrder="stroke fill" fontFamily={numberFont.fontFamily} fontSize="22" fontWeight="800">
					{moonFade < 0.35 ? 'NO MOON' : 'LUNAR TIDE'}
				</text>
				<text x="320" y="224" textAnchor="middle" fill={cyan} stroke={ink} strokeWidth="4.5" paintOrder="stroke fill" fontFamily={numberFont.fontFamily} fontSize="22" fontWeight="800">
					SCHEMATIC (NOT TO SCALE) · SOLAR TIDES REMAIN
				</text>
			</svg>
		);
	}

	if (motif === 'moonlight-night') {
		const shift = Math.min(1, Math.max(0, interpolate(frame, [4, 28], [0, 1], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'})));
		return (
			<svg width={w} height={h} viewBox="0 0 640 250" style={{overflow: 'visible'}}>
				<rect x="24" y="18" width="286" height="230" rx="22" fill={ink} opacity="0.88" />
				<rect x="330" y="18" width="286" height="230" rx="22" fill={ink} opacity="0.88" />
				<rect x="24" y="10" width="286" height="230" rx="22" fill="#0E2A47" stroke={ink} strokeWidth="7" />
				<rect x="28" y="14" width="278" height="222" rx="18" fill="none" stroke={yellow} strokeWidth="3" />
				<rect x="330" y="10" width="286" height="230" rx="22" fill="#070C18" stroke={ink} strokeWidth="7" />
				<rect x="334" y="14" width="278" height="222" rx="18" fill="none" stroke={cyan} strokeWidth="3" />
				<CartoonMoon cx={102} cy={64} r={24} strokeAccent={yellow} />
				<line x1="124" y1="86" x2="215" y2="180" stroke={yellow} strokeWidth="3.5" strokeDasharray="6 6" opacity="0.65" />
				<path d="M 195 186 L 210 132 L 225 186 Z" fill="#1E293B" stroke={ink} strokeWidth="4" strokeLinejoin="round" />
				<ellipse cx="235" cy="188" rx="34" ry="8" fill={ink} opacity="0.72" />
				<text x="167" y="222" textAnchor="middle" fill={yellow} stroke={ink} strokeWidth="4.5" paintOrder="stroke fill" fontFamily={numberFont.fontFamily} fontSize="22" fontWeight="800">
					FULL MOON SHADOWS
				</text>

				<path d="M 350 134 Q 473 108 596 134" fill="none" stroke="rgba(34, 211, 238, 0.45)" strokeWidth="8" />
				<circle cx="384" cy="48" r="3.5" fill={white} />
				<circle cx="448" cy="66" r="4" fill={yellow} />
				<circle cx="520" cy="44" r="3.5" fill={white} />
				<circle cx="564" cy="78" r="3" fill={cyan} />
				<g opacity={0.55 + shift * 0.45}>
					<rect x="372" y="156" width="26" height="36" fill="#1E293B" stroke={ink} strokeWidth="3.5" />
					<rect x="406" y="142" width="32" height="50" fill="#1E293B" stroke={ink} strokeWidth="3.5" />
					<circle cx="385" cy="168" r="3" fill={yellow} />
					<circle cx="422" cy="156" r="3" fill={yellow} />
				</g>
				<text x="473" y="222" textAnchor="middle" fill={cyan} stroke={ink} strokeWidth="4.5" paintOrder="stroke fill" fontFamily={numberFont.fontFamily} fontSize="22" fontWeight="800">
					STARS + AIRGLOW + LIGHTS
				</text>
			</svg>
		);
	}

	if (motif === 'wildlife-night') {
		const luxPct = Math.round(interpolate(frame, [0, shotFrames * 0.7], [100, 18], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'}));
		return (
			<svg width={w} height={h} viewBox="0 0 640 250" style={{overflow: 'visible'}}>
				<rect x="24" y="18" width="592" height="230" rx="28" fill={ink} opacity="0.88" />
				<rect x="24" y="10" width="592" height="230" rx="28" fill="#0B1324" stroke={ink} strokeWidth="7" />
				<rect x="28" y="14" width="584" height="222" rx="24" fill="none" stroke={cyan} strokeWidth="3" />
				{/* Stylized cartoon owl perched left */}
				<ellipse cx="165" cy="108" rx="34" ry="44" fill="#334155" stroke={ink} strokeWidth="6" />
				<ellipse cx="165" cy="108" rx="31" ry="41" fill="none" stroke={cyan} strokeWidth="2.5" />
				<circle cx="152" cy="92" r="9.5" fill={yellow} stroke={ink} strokeWidth="2.5" />
				<circle cx="178" cy="92" r="9.5" fill={yellow} stroke={ink} strokeWidth="2.5" />
				<circle cx="153" cy="92" r="3.5" fill={ink} />
				<circle cx="177" cy="92" r="3.5" fill={ink} />
				<polygon points="165,98 159,110 171,110" fill={yellow} stroke={ink} strokeWidth="2" />
				<line x1="100" y1="154" x2="245" y2="154" stroke={ink} strokeWidth="10" strokeLinecap="round" />
				<line x1="100" y1="154" x2="245" y2="154" stroke="#64748B" strokeWidth="5.5" strokeLinecap="round" />
				{/* Stylized mouse silhouette right */}
				<ellipse cx="475" cy="182" rx="28" ry="16" fill="#94A3B8" stroke={ink} strokeWidth="4.5" />
				<circle cx="452" cy="176" r="10.5" fill="#94A3B8" stroke={ink} strokeWidth="4" />
				<circle cx="448" cy="174" r="2.5" fill={ink} />
				<path d="M 503 182 Q 535 168 545 186" fill="none" stroke={ink} strokeWidth="6" strokeLinecap="round" />
				<path d="M 503 182 Q 535 168 545 186" fill="none" stroke="#94A3B8" strokeWidth="3" strokeLinecap="round" />
				{/* Moonlight intensity slider */}
				<rect x="256" y="62" width="320" height="20" rx="10" fill="#1E293B" stroke={ink} strokeWidth="4" />
				<rect x="260" y="66" width={Math.max(24, (312 * luxPct) / 100)} height="12" rx="6" fill={yellow} />
				<text x="416" y="44" textAnchor="middle" fill={cyan} stroke={ink} strokeWidth="4" paintOrder="stroke fill" fontFamily={numberFont.fontFamily} fontSize="17" fontWeight="800">
					MOONLIGHT INTENSITY · SHIFTS BEHAVIOR
				</text>
			</svg>
		);
	}

	if (motif === 'eclipse-geometry') {
		return (
			<svg width={w} height={h} viewBox="0 0 640 250" style={{overflow: 'visible'}}>
				<rect x="24" y="18" width="286" height="230" rx="22" fill={ink} opacity="0.88" />
				<rect x="330" y="18" width="286" height="230" rx="22" fill={ink} opacity="0.88" />
				<rect x="24" y="10" width="286" height="230" rx="22" fill="#1E293B" stroke={ink} strokeWidth="7" />
				<rect x="28" y="14" width="278" height="222" rx="18" fill="none" stroke={yellow} strokeWidth="3" />
				<rect x="330" y="10" width="286" height="230" rx="22" fill="#0A1120" stroke={ink} strokeWidth="7" />
				<rect x="334" y="14" width="278" height="222" rx="18" fill="none" stroke={cyan} strokeWidth="3" />
				<CartoonSun cx={90} cy={112} r={28} rotDeg={frame * 1.2} glowOpacity={0.28} rayCount={8} />
				<circle cx="175" cy="112" r="16" fill="#0F172A" stroke={white} strokeWidth="3.5" />
				<polygon points="175,96 264,104 264,120 175,128" fill="#020617" opacity="0.7" />
				<circle cx="264" cy="112" r="22" fill="#2563EB" stroke={ink} strokeWidth="4.5" />
				<text x="167" y="218" textAnchor="middle" fill={yellow} stroke={ink} strokeWidth="4.5" paintOrder="stroke fill" fontFamily={numberFont.fontFamily} fontSize="22" fontWeight="800">
					BEFORE: ECLIPSES
				</text>

				<CartoonSun cx={473} cy={108} r={34} rotDeg={frame * 1.5} glowOpacity={0.35} rayCount={10} />
				<circle cx="473" cy="108" r="56" fill="none" stroke={yellow} strokeWidth="3" strokeDasharray="8 8" opacity="0.55" />
				<text x="473" y="218" textAnchor="middle" fill={cyan} stroke={ink} strokeWidth="4.5" paintOrder="stroke fill" fontFamily={numberFont.fontFamily} fontSize="22" fontWeight="800">
					AFTER: NO BLOCKING MOON
				</text>
			</svg>
		);
	}

	if (motif === 'earth-tilt-wobble') {
		const tiltDeg = 23.5 + Math.sin(frame * 0.16) * 14;
		return (
			<svg width={w} height={h} viewBox="0 0 640 250" style={{overflow: 'visible'}}>
				<rect x="24" y="18" width="592" height="230" rx="28" fill={ink} opacity="0.88" />
				<rect x="24" y="10" width="592" height="230" rx="28" fill="#0F172A" stroke={ink} strokeWidth="7" />
				<rect x="28" y="14" width="584" height="222" rx="24" fill="none" stroke={yellow} strokeWidth="3" />
				<g transform={`translate(245, 118) rotate(${tiltDeg})`}>
					<circle cx="0" cy="0" r="54" fill="#2563EB" stroke={ink} strokeWidth="6" />
					<circle cx="0" cy="0" r="50" fill="none" stroke={cyan} strokeWidth="3" />
					<ellipse cx="-14" cy="-16" rx="20" ry="12" fill="#22C55E" stroke={ink} strokeWidth="2.5" />
					<ellipse cx="18" cy="18" rx="22" ry="14" fill="#22C55E" stroke={ink} strokeWidth="2.5" />
					<line x1="0" y1="-84" x2="0" y2="84" stroke={ink} strokeWidth="9" strokeLinecap="round" />
					<line x1="0" y1="-84" x2="0" y2="84" stroke={yellow} strokeWidth="5" strokeLinecap="round" />
				</g>
				<path d="M 190 44 Q 245 20 300 44" fill="none" stroke={coral} strokeWidth="4" strokeDasharray="6 6" />
				<rect x="358" y="64" width="234" height="106" rx="18" fill="#1E293B" stroke={ink} strokeWidth="5.5" />
				<rect x="361" y="67" width="228" height="100" rx="15" fill="none" stroke={cyan} strokeWidth="2.5" />
				<text x="475" y="104" textAnchor="middle" fill={yellow} stroke={ink} strokeWidth="4.5" paintOrder="stroke fill" fontFamily={numberFont.fontFamily} fontSize="26" fontWeight="800">
					SLOW WOBBLE
				</text>
				<text x="475" y="138" textAnchor="middle" fill={cyan} fontFamily={numberFont.fontFamily} fontSize="20" fontWeight="700">
					LONG TIMESCALES
				</text>
				<text x="320" y="226" textAnchor="middle" fill="#CBD5E1" stroke={ink} strokeWidth="4" paintOrder="stroke fill" fontFamily={numberFont.fontFamily} fontSize="22" fontWeight="800">
					MILLIONS OF YEARS · NOT TOMORROW
				</text>
			</svg>
		);
	}

	if (motif === 'orbit-planet') {
		const orbitX = Math.cos(frame * 0.08) * 145;
		const orbitY = Math.sin(frame * 0.08) * 56;
		const planetClipId = `${motifUid}-planet`;
		return (
			<svg width={w} height={h} viewBox="0 0 620 260" style={{overflow: 'visible'}}>
				<ellipse cx="310" cy="130" rx="155" ry="62" fill="none" stroke="rgba(34, 211, 238, 0.55)" strokeWidth="4" strokeDasharray="10 10" />
				<circle cx="310" cy="130" r="76" fill={cyan} opacity={0.14 * pulse} />
				<circle cx="310" cy="130" r="60" fill="#2563EB" stroke={ink} strokeWidth="7" />
				<circle cx="310" cy="130" r="56" fill="none" stroke={cyan} strokeWidth="3.5" />
				<clipPath id={planetClipId}>
					<circle cx="310" cy="130" r="53" />
				</clipPath>
				<g clipPath={`url(#${planetClipId})`}>
					<g transform={`translate(${(spinDeg % 140) - 70}, 0)`}>
						<ellipse cx="290" cy="115" rx="28" ry="18" fill="#22C55E" stroke={ink} strokeWidth="2.5" />
						<ellipse cx="332" cy="146" rx="34" ry="20" fill="#22C55E" stroke={ink} strokeWidth="2.5" />
						<ellipse cx="425" cy="122" rx="28" ry="18" fill="#22C55E" stroke={ink} strokeWidth="2.5" />
					</g>
				</g>
				<circle cx={310 + orbitX} cy={130 + orbitY} r="17" fill={yellow} stroke={ink} strokeWidth="4.5" />
			</svg>
		);
	}

	if (motif === 'time-clock') {
		const minuteAngle = frame * 7;
		const hourAngle = frame * 1.4;
		return (
			<svg width={w} height={h} viewBox="0 0 620 260" style={{overflow: 'visible'}}>
				<circle cx="310" cy="138" r="96" fill={ink} opacity="0.88" />
				<circle cx="310" cy="130" r="96" fill="#0F172A" stroke={ink} strokeWidth="8" />
				<circle cx="310" cy="130" r="90" fill="none" stroke={cyan} strokeWidth="4.5" />
				<circle cx="310" cy="130" r="110" fill="none" stroke={yellow} strokeWidth="3" strokeDasharray="10 14" opacity={pulse * 0.75} />
				{Array.from({length: 12}).map((_, idx) => {
					const angle = (idx * Math.PI) / 6;
					const x1 = 310 + Math.cos(angle) * 74;
					const y1 = 130 + Math.sin(angle) * 74;
					const x2 = 310 + Math.cos(angle) * 86;
					const y2 = 130 + Math.sin(angle) * 86;
					return <line key={idx} x1={x1} y1={y1} x2={x2} y2={y2} stroke="#94A3B8" strokeWidth="4" strokeLinecap="round" />;
				})}
				<g transform={`translate(310, 130) rotate(${hourAngle})`}>
					<line x1="0" y1="0" x2="0" y2="-48" stroke={ink} strokeWidth="11" strokeLinecap="round" />
					<line x1="0" y1="0" x2="0" y2="-48" stroke={yellow} strokeWidth="6.5" strokeLinecap="round" />
				</g>
				<g transform={`translate(310, 130) rotate(${minuteAngle})`}>
					<line x1="0" y1="0" x2="0" y2="-70" stroke={ink} strokeWidth="9" strokeLinecap="round" />
					<line x1="0" y1="0" x2="0" y2="-70" stroke={white} strokeWidth="4.5" strokeLinecap="round" />
				</g>
				<circle cx="310" cy="130" r="9" fill={yellow} stroke={ink} strokeWidth="3.5" />
			</svg>
		);
	}

	if (motif === 'weather-wave') {
		const shiftX = (frame * 6) % 120;
		return (
			<svg width={w} height={h} viewBox="0 0 620 260">
				{[-44, 0, 44].map((dy, idx) => (
					<g key={idx}>
						<path
							d={`M ${60 + shiftX * 0.2} ${130 + dy} Q 185 ${94 + dy} 310 ${130 + dy} T 560 ${130 + dy}`}
							fill="none"
							stroke={ink}
							strokeWidth={idx === 1 ? 13 : 10}
							strokeLinecap="round"
							strokeDasharray="18 14"
							strokeDashoffset={-shiftX}
						/>
						<path
							d={`M ${60 + shiftX * 0.2} ${130 + dy} Q 185 ${94 + dy} 310 ${130 + dy} T 560 ${130 + dy}`}
							fill="none"
							stroke={idx === 1 ? yellow : cyan}
							strokeWidth={idx === 1 ? 8 : 5.5}
							strokeLinecap="round"
							strokeDasharray="18 14"
							strokeDashoffset={-shiftX}
						/>
					</g>
				))}
				<polygon points="555,130 528,112 528,148" fill={yellow} stroke={ink} strokeWidth="4" strokeLinejoin="round" />
			</svg>
		);
	}

	if (motif === 'motion-arc') {
		const px = interpolate(t, [0, 1], [95, 525]);
		const py = 212 - Math.sin(t * Math.PI) * 145;
		return (
			<svg width={w} height={h} viewBox="0 0 620 260">
				<line x1="65" y1="216" x2="555" y2="216" stroke={ink} strokeWidth="9" strokeLinecap="round" />
				<line x1="65" y1="216" x2="555" y2="216" stroke="#64748B" strokeWidth="4" strokeLinecap="round" />
				<path d="M 95 212 Q 310 -35 525 212" fill="none" stroke={cyan} strokeWidth="5.5" strokeDasharray="12 10" />
				<circle cx={px} cy={py} r="22" fill={yellow} opacity="0.28" />
				<circle cx={px} cy={py} r="13" fill={yellow} stroke={ink} strokeWidth="4.5" />
				<line x1={px} y1={py} x2={px + 38} y2={py - 12} stroke={coral} strokeWidth="5.5" strokeLinecap="round" />
			</svg>
		);
	}

	if (motif === 'bio-energy') {
		const phase = frame * 0.22;
		const points = Array.from({length: 19}).map((_, i) => {
			const x = 90 + i * 24;
			const amp = i > 5 && i < 13 ? 52 : 12;
			const y = 130 + Math.sin(i * 0.85 - phase) * amp;
			return `${x},${y.toFixed(1)}`;
		});
		return (
			<svg width={w} height={h} viewBox="0 0 620 260">
				<rect x="65" y="42" width="490" height="192" rx="30" fill={ink} opacity="0.88" />
				<rect x="65" y="34" width="490" height="192" rx="30" fill="#0F172A" stroke={ink} strokeWidth="7" />
				<rect x="69" y="38" width="482" height="184" rx="26" fill="none" stroke={cyan} strokeWidth="3" />
				<polyline
					fill="none"
					stroke={ink}
					strokeWidth="11"
					strokeLinecap="round"
					strokeLinejoin="round"
					points={points.join(' ')}
				/>
				<polyline
					fill="none"
					stroke={cyan}
					strokeWidth="6"
					strokeLinecap="round"
					strokeLinejoin="round"
					points={points.join(' ')}
				/>
				<circle cx="310" cy="130" r={16 * pulse} fill={yellow} stroke={ink} strokeWidth="3.5" opacity="0.92" />
			</svg>
		);
	}

	return (
		<svg width={w} height={h} viewBox="0 0 620 260">
			<circle cx="310" cy="136" r="94" fill={ink} opacity="0.55" />
			<circle cx="310" cy="130" r="94" fill="#0F172A" stroke={ink} strokeWidth="6" />
			<circle cx="310" cy="130" r="90" fill="none" stroke="rgba(34, 211, 238, 0.45)" strokeWidth="3.5" />
			<circle cx="310" cy="130" r="64" fill="none" stroke={yellow} strokeWidth="4.5" strokeDasharray="14 10" transform={`rotate(${spinDeg}, 310, 130)`} />
			<circle cx="310" cy="130" r="24" fill={cyan} stroke={ink} strokeWidth="4.5" opacity={pulse} />
		</svg>
	);
};

const renderCompareCardGraphic = (label: string, accent: string, frame: number) => {
	const low = label.toLowerCase();
	if (low.includes('moonless') || low.includes('moon gone') || low.includes('first night')) {
		return (
			<svg width="164" height="164" viewBox="0 0 120 120">
				<circle cx="60" cy="60" r="46" fill="#0B1324" stroke={ink} strokeWidth="7" />
				<circle cx="60" cy="60" r="42" fill="none" stroke={accent} strokeWidth="3.5" strokeDasharray="8 8" />
				<circle cx="38" cy="40" r="3.5" fill={white} />
				<circle cx="82" cy="48" r="4" fill={yellow} />
				<circle cx="58" cy="84" r="3.5" fill={cyan} />
			</svg>
		);
	}
	if (low.includes('full-moon') || low.includes('moonlight') || low.includes('lunar')) {
		return (
			<svg width="164" height="164" viewBox="0 0 120 120">
				<CartoonMoon cx={60} cy={60} r={40} strokeAccent={accent} />
			</svg>
		);
	}
	if (low.includes('tide') || low.includes('ocean') || low.includes('wave')) {
		return (
			<svg width="164" height="164" viewBox="0 0 120 120">
				<path d="M 14 58 Q 37 32 60 58 T 106 58" fill="none" stroke={ink} strokeWidth="13" strokeLinecap="round" />
				<path d="M 14 58 Q 37 32 60 58 T 106 58" fill="none" stroke={accent} strokeWidth="8" strokeLinecap="round" />
				<path d="M 14 82 Q 37 56 60 82 T 106 82" fill="none" stroke={ink} strokeWidth="10" strokeLinecap="round" />
				<path d="M 14 82 Q 37 56 60 82 T 106 82" fill="none" stroke={white} strokeWidth="5.5" strokeLinecap="round" opacity="0.88" />
			</svg>
		);
	}
	if (low.includes('eclipse')) {
		return (
			<svg width="164" height="164" viewBox="0 0 120 120">
				<CartoonSun cx={60} cy={60} r={32} rotDeg={frame * 1.1} glowOpacity={0.34} rayCount={8} />
				<circle cx="64" cy="60" r="24" fill="#0F172A" stroke={white} strokeWidth="3.5" />
			</svg>
		);
	}
	if (
		low.includes('open sun') ||
		low.includes('sun remains') ||
		low.includes('solar') ||
		low.includes('sun steady') ||
		low.includes('sunlight') ||
		low.includes('sunrise') ||
		low === 'sun'
	) {
		return (
			<svg width="164" height="164" viewBox="0 0 120 120">
				<CartoonSun cx={60} cy={60} r={30} rotDeg={frame * 1.4} glowOpacity={0.34} rayCount={10} />
			</svg>
		);
	}
	if (low.includes('earth intact') || low.includes('bay') || low.includes('coast')) {
		return (
			<svg width="164" height="164" viewBox="0 0 120 120">
				<circle cx="60" cy="60" r="42" fill="#2563EB" stroke={ink} strokeWidth="7" />
				<circle cx="60" cy="60" r="39" fill="none" stroke={accent} strokeWidth="3.5" />
				<ellipse cx="48" cy="50" rx="14" ry="9" fill="#22C55E" stroke={ink} strokeWidth="2.5" />
				<ellipse cx="70" cy="72" rx="16" ry="10" fill="#22C55E" stroke={ink} strokeWidth="2.5" />
			</svg>
		);
	}
	if (low.includes('future')) {
		return (
			<svg width="164" height="164" viewBox="0 0 120 120">
				<g transform={`translate(60, 60) rotate(${24 + Math.sin(frame * 0.16) * 10})`}>
					<circle cx="0" cy="0" r="34" fill="#2563EB" stroke={ink} strokeWidth="6" />
					<circle cx="0" cy="0" r="31" fill="none" stroke={accent} strokeWidth="3" />
					<line x1="0" y1="-50" x2="0" y2="50" stroke={yellow} strokeWidth="5" strokeLinecap="round" />
				</g>
			</svg>
		);
	}
	if (
		low.includes('12h') ||
		low.includes('24h') ||
		low.includes('sun:') ||
		low.includes('body') ||
		low.includes('clock') ||
		low.includes('brain')
	) {
		const speed = low.includes('12h') ? 10 : 5;
		return (
			<svg width="164" height="164" viewBox="0 0 120 120">
				<circle cx="60" cy="64" r="48" fill={ink} opacity="0.88" />
				<circle cx="60" cy="60" r="48" fill="#0F172A" stroke={ink} strokeWidth="7" />
				<circle cx="60" cy="60" r="43" fill="none" stroke={accent} strokeWidth="4.5" />
				<circle cx="60" cy="60" r="54" fill="none" stroke={accent} strokeWidth="2.5" strokeDasharray="8 10" opacity="0.5" />
				<g transform={`translate(60, 60) rotate(${frame * speed})`}>
					<line x1="0" y1="4" x2="0" y2="-32" stroke={ink} strokeWidth="9" strokeLinecap="round" />
					<line x1="0" y1="4" x2="0" y2="-32" stroke={white} strokeWidth="5" strokeLinecap="round" />
				</g>
				<circle cx="60" cy="60" r="7" fill={accent} stroke={ink} strokeWidth="3" />
			</svg>
		);
	}
	if (low.includes('sleep') || low.includes('bed')) {
		const isSplit = low.includes('split');
		return (
			<svg width="210" height="78" viewBox="0 0 210 78">
				<rect x="12" y="24" width="186" height="30" rx="15" fill="rgba(15, 23, 42, 0.75)" stroke={accent} strokeWidth="3.5" />
				{isSplit ? (
					<>
						<rect x="22" y="30" width="66" height="18" rx="9" fill={accent} />
						<rect x="122" y="30" width="66" height="18" rx="9" fill={accent} />
					</>
				) : (
					<rect x="22" y="30" width="166" height="18" rx="9" fill={accent} />
				)}
			</svg>
		);
	}
	return null;
};

export const ShotVisual: React.FC<{
	readonly shot: ShotData;
	readonly scene: SceneData;
	readonly shotFrames: number;
	readonly triggerFrame: number | null;
	readonly worldEvents: readonly WorldEventState[];
	readonly isShort: boolean;
	readonly isLastScene: boolean;
	readonly isLastShot: boolean;
}> = ({
	shot,
	scene,
	shotFrames,
	triggerFrame,
	worldEvents,
	isShort,
	isLastScene,
	isLastShot,
}) => {
	const frame = useCurrentFrame();
	const {fps} = useVideoConfig();
	const clipUid = useId().replace(/:/g, '');

	const cleanLabel = (shot.onScreenText ?? '').trim().replace(/\s*->\s*/g, ' → ');
	const visualIdeaLower = shot.visualIdea.toLowerCase();

	if (shot.layout === 'stat-counter') {
		const numEv = worldEvents.find(
			(ev) => ev.event.type === 'number_counter' || ev.event.type === 'clock_transform',
		);
		const parsed = parseNumericRange(shot, scene);
		const from = numEv?.event.fromValue ?? parsed.from;
		const to = numEv?.event.toValue ?? parsed.to;
		const suffix = numEv?.event.unit ?? parsed.suffix;
		const holdStart = Math.max(4, (triggerFrame ?? Math.round(shotFrames * 0.25)) - 12);
		const holdEnd = Math.max(holdStart + 16, Math.round(shotFrames * 0.74));
		const progress = numEv
			? numEv.progress
			: interpolate(frame, [holdStart, holdEnd], [0, 1], {
					extrapolateLeft: 'clamp',
					extrapolateRight: 'clamp',
					easing: Easing.out(Easing.cubic),
				});
		const val = interpolate(progress, [0, 1], [from, to]);
		const decimals = Number.isInteger(from) && Number.isInteger(to) ? 0 : 2;
		const displayVal =
			decimals === 0 ? Math.round(val).toLocaleString('en-US') : val.toFixed(decimals);
		const barWidth = Math.max(8, Math.round(progress * 100));
		const showRotatingEarth = visualIdeaLower.includes('earth');
		const earthSpin = (frame * 3.5) % 120;
		const earthClipId = `${clipUid}-earth`;

		return (
			<div
				style={{
					width: '100%',
					backgroundColor: '#0F172A',
					border: `4.5px solid ${ink}`,
					borderRadius: 32,
					padding: isShort ? '30px 32px' : '28px 38px',
					display: 'flex',
					flexDirection: 'column',
					alignItems: 'center',
					gap: 16,
					boxShadow: `0 9px 0 ${ink}, inset 0 0 0 3.5px ${cyan}`,
				}}
			>
				{cleanLabel ? (
					<div
						style={{
							fontFamily: numberFont.fontFamily,
							fontSize: isShort ? 38 : 30,
							fontWeight: 700,
							color: cyan,
							letterSpacing: '0.08em',
							textTransform: 'uppercase',
							textShadow: `0 2px 0 ${ink}`,
						}}
					>
						{cleanLabel}
					</div>
				) : null}
				<div style={{display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 32}}>
					{showRotatingEarth ? (
						<svg width={isShort ? 156 : 128} height={isShort ? 156 : 128} viewBox="0 0 128 128">
							<circle cx="64" cy="64" r="52" fill="#2563EB" stroke={ink} strokeWidth="7" />
							<circle cx="64" cy="64" r="49" fill="none" stroke={yellow} strokeWidth="3.5" />
							<clipPath id={earthClipId}>
								<circle cx="64" cy="64" r="47" />
							</clipPath>
							<g clipPath={`url(#${earthClipId})`}>
								<g transform={`translate(${earthSpin - 60}, 0)`}>
									<ellipse cx="42" cy="48" rx="22" ry="15" fill="#22C55E" stroke={ink} strokeWidth="2.5" />
									<ellipse cx="88" cy="76" rx="26" ry="17" fill="#22C55E" stroke={ink} strokeWidth="2.5" />
									<ellipse cx="162" cy="48" rx="22" ry="15" fill="#22C55E" stroke={ink} strokeWidth="2.5" />
								</g>
							</g>
							<path d="M 18 32 A 58 58 0 0 1 110 32" fill="none" stroke={ink} strokeWidth="6.5" strokeLinecap="round" />
							<path d="M 18 32 A 58 58 0 0 1 110 32" fill="none" stroke={cyan} strokeWidth="3.5" strokeLinecap="round" />
							<polygon points="114,35 102,34 109,24" fill={cyan} stroke={ink} strokeWidth="2" />
						</svg>
					) : null}
					<div style={{display: 'flex', alignItems: 'baseline', gap: 16}}>
						<span
							style={{
								fontFamily: numberFont.fontFamily,
								fontSize: isShort ? 136 : 116,
								fontWeight: 700,
								color: yellow,
								lineHeight: 1,
								WebkitTextStroke: `6px ${ink}`,
								paintOrder: 'stroke fill',
								textShadow: `0 7px 0 ${ink}`,
							}}
						>
							{displayVal}
						</span>
						{suffix ? (
							<span
								style={{
									fontFamily: numberFont.fontFamily,
									fontSize: isShort ? 54 : 46,
									fontWeight: 700,
									color: white,
									WebkitTextStroke: `4px ${ink}`,
									paintOrder: 'stroke fill',
									textShadow: `0 4px 0 ${ink}`,
								}}
							>
								{suffix}
							</span>
						) : null}
					</div>
				</div>
				<div
					style={{
						width: '90%',
						height: 24,
						borderRadius: 999,
						backgroundColor: '#1E293B',
						border: `3.5px solid ${ink}`,
						overflow: 'hidden',
					}}
				>
					<div style={{width: `${barWidth}%`, height: '100%', borderRadius: 999, backgroundColor: progress >= 0.99 ? yellow : cyan}} />
				</div>
			</div>
		);
	}

	if (shot.layout === 'split-compare') {
		const parts = cleanLabel.split(/\s+(?:vs\.?|vs|\||\/|→|->)\s+/i).filter(Boolean);
		const hasInlineSplit = parts.length >= 2;
		const leftTitle = hasInlineSplit ? parts[0] : (scene.visualConfig.leftLabel ?? 'BEFORE');
		const rightTitle = hasInlineSplit ? parts[1] : (scene.visualConfig.rightLabel ?? 'AFTER');
		const bannerBadge = !hasInlineSplit && cleanLabel ? cleanLabel : null;
		const showCenterQuestion = visualIdeaLower.includes('question mark');
		const leftLift = Math.sin(frame * 0.14) * 4;
		const rightLift = Math.sin(frame * 0.14 + Math.PI) * 6;

		return (
			<div style={{width: '100%', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 16}}>
				<div style={{width: '100%', position: 'relative', display: 'flex', gap: 18, alignItems: 'stretch'}}>
					{[
						{title: leftTitle, accent: yellow, offset: leftLift},
						{title: rightTitle, accent: cyan, offset: rightLift},
					].map((item, idx) => {
						const graphic = renderCompareCardGraphic(item.title, item.accent, frame);
						return (
							<div
								key={idx}
								style={{
									flex: 1,
									minHeight: isShort ? 285 : 300,
									backgroundColor: '#0F172A',
									border: `4.5px solid ${ink}`,
									boxShadow: `0 8px 0 ${ink}, inset 0 0 0 3.5px ${item.accent}`,
									borderRadius: 30,
									padding: '22px 16px',
									display: 'flex',
									flexDirection: 'column',
									alignItems: 'center',
									justifyContent: 'center',
									gap: 14,
								}}
							>
								{graphic}
								<div
									style={{
										fontFamily: headlineFont.fontFamily,
										fontSize: isShort ? 54 : 50,
										color: item.accent,
										WebkitTextStroke: `5px ${ink}`,
										paintOrder: 'stroke fill',
										textShadow: `0 4px 0 ${ink}`,
										textAlign: 'center',
										lineHeight: 1.06,
										textTransform: 'uppercase',
										translate: `0px ${item.offset}px`,
									}}
								>
									{item.title}
								</div>
							</div>
						);
					})}
					{showCenterQuestion ? (
						<div
							style={{
								position: 'absolute',
								left: '50%',
								top: '50%',
								translate: '-50% -50%',
								width: 78,
								height: 78,
								borderRadius: 999,
								backgroundColor: yellow,
								border: `5px solid ${navy}`,
								display: 'flex',
								alignItems: 'center',
								justifyContent: 'center',
								fontFamily: headlineFont.fontFamily,
								fontSize: 52,
								color: navy,
								boxShadow: '0 8px 24px rgba(2, 6, 23, 0.65)',
							}}
						>
							?
						</div>
					) : null}
				</div>
				{bannerBadge ? (
					<div
						style={{
							backgroundColor: '#0F172A',
							border: `4px solid ${ink}`,
							boxShadow: `0 7px 0 ${ink}, inset 0 0 0 3px ${cyan}`,
							borderRadius: 999,
							padding: '11px 34px',
							fontFamily: numberFont.fontFamily,
							fontSize: isShort ? 40 : 32,
							fontWeight: 700,
							color: yellow,
							textShadow: `0 2px 0 ${ink}`,
							letterSpacing: '0.06em',
							textTransform: 'uppercase',
						}}
					>
						{bannerBadge}
					</div>
				) : null}
			</div>
		);
	}

	if (shot.layout === 'warning-alert') {
		const stamp = spring({frame, fps, config: {damping: 12, stiffness: 220}});
		const pulse = 0.88 + ((Math.sin(frame * 0.28) + 1) * 0.5) * 0.12;
		const alertText = cleanLabel || scene.headline;
		const isAroundMascot =
			isShort &&
			visualIdeaLower.includes('around') &&
			visualIdeaLower.includes('bed');

		const isMegawaveMyth =
			visualIdeaLower.includes('megawave') ||
			visualIdeaLower.includes('crossed out') ||
			visualIdeaLower.includes('giant wave') ||
			visualIdeaLower.includes('dry-ocean');
		const isOrbitAlert =
			visualIdeaLower.includes('giant walls') ||
			visualIdeaLower.includes('earth visibly intact');

		return (
			<div
				style={{
					width: '100%',
					backgroundColor: '#3B0718',
					border: `5px solid ${ink}`,
					boxShadow: `0 9px 0 ${ink}, inset 0 0 0 4px ${coral}`,
					borderRadius: 32,
					padding: isAroundMascot ? '26px 28px' : '28px 32px',
					display: 'flex',
					flexDirection: 'column',
					alignItems: 'center',
					gap: 14,
					opacity: pulse,
					scale: String(interpolate(stamp, [0, 1], [1.14, 1])),
				}}
			>
				{isMegawaveMyth ? (
					<svg width={isShort ? 360 : 420} height={isShort ? 130 : 140} viewBox="0 0 360 130">
						<path d="M 30 98 Q 95 28 150 94 Q 190 38 235 98 L 330 98" fill="none" stroke={ink} strokeWidth="10" strokeLinecap="round" />
						<path d="M 30 98 Q 95 28 150 94 Q 190 38 235 98 L 330 98" fill="none" stroke={cyan} strokeWidth="6" strokeLinecap="round" opacity="0.85" />
						<circle cx="180" cy="65" r="46" fill="none" stroke={ink} strokeWidth="12" />
						<circle cx="180" cy="65" r="46" fill="none" stroke={coral} strokeWidth="7" />
						<line x1="146" y1="31" x2="214" y2="99" stroke={ink} strokeWidth="11" strokeLinecap="round" />
						<line x1="146" y1="31" x2="214" y2="99" stroke={coral} strokeWidth="6.5" strokeLinecap="round" />
					</svg>
				) : isOrbitAlert ? (
					<svg width={isShort ? 360 : 420} height={isShort ? 130 : 140} viewBox="0 0 360 130">
						<circle cx="180" cy="65" r="42" fill="#2563EB" stroke={ink} strokeWidth="7" />
						<circle cx="180" cy="65" r="39" fill="none" stroke={cyan} strokeWidth="3" />
						<ellipse cx="166" cy="54" rx="14" ry="9" fill="#22C55E" stroke={ink} strokeWidth="2.5" />
						<ellipse cx="192" cy="76" rx="16" ry="10" fill="#22C55E" stroke={ink} strokeWidth="2.5" />
						<circle cx="105" cy="65" r="24" fill="none" stroke={yellow} strokeWidth="3.5" strokeDasharray="6 6" />
						<text x="105" y="75" textAnchor="middle" fill={yellow} stroke={ink} strokeWidth="4" paintOrder="stroke fill" fontFamily={headlineFont.fontFamily} fontSize="34">?</text>
					</svg>
				) : null}
				<div
					style={{
						fontFamily: headlineFont.fontFamily,
						fontSize: isShort ? 74 : 64,
						color: white,
						WebkitTextStroke: isShort ? `6px ${ink}` : `5px ${ink}`,
						paintOrder: 'stroke fill',
						textShadow: `0 5px 0 ${ink}`,
						textTransform: 'uppercase',
						textAlign: 'center',
						letterSpacing: '0.03em',
					}}
				>
					{alertText}
				</div>
			</div>
		);
	}

	if (shot.layout === 'timeline-flow') {
		const stepsRaw = cleanLabel
			.split(/\s*(?:->|→|\||·|\.)\s*/)
			.map((s) => s.trim())
			.filter(Boolean);
		const steps =
			stepsRaw.length >= 2 ? stepsRaw.slice(0, 4) : ['TRIGGER', 'CHAIN REACTION', 'RESULT'];
		const activeStep = Math.min(
			steps.length - 1,
			Math.floor((frame / Math.max(12, shotFrames * 0.85)) * steps.length),
		);

		const isHorizonCycle =
			visualIdeaLower.includes('horizon') ||
			visualIdeaLower.includes('daylight') ||
			visualIdeaLower.includes('darkness');

		if (isHorizonCycle) {
			const cycle = (frame / Math.max(20, shotFrames - 4)) % 1;
			const isDay = cycle < 0.45 || cycle > 0.82;
			const sunPos = interpolate(cycle, [0, 0.48], [0, 1], {
				extrapolateLeft: 'clamp',
				extrapolateRight: 'clamp',
			});
			const sunX = interpolate(sunPos, [0, 1], [95, 545]);
			const sunY = 175 - Math.sin(sunPos * Math.PI) * 118;

			const horizonClipId = `${clipUid}-horizon`;

			return (
				<div style={{width: '100%', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 16}}>
					<svg width={isShort ? 940 : 660} height={isShort ? 295 : 265} viewBox="0 0 640 230" style={{overflow: 'visible'}}>
						<defs>
							<clipPath id={horizonClipId}>
								<rect x="24" y="16" width="592" height="156" rx="22" />
							</clipPath>
						</defs>
						<rect x="20" y="20" width="600" height="196" rx="28" fill={ink} opacity="0.88" />
						<rect x="20" y="12" width="600" height="196" rx="28" fill={isDay ? '#0E4D7C' : '#090F1E'} stroke={ink} strokeWidth="7" />
						<g clipPath={`url(#${horizonClipId})`}>
							<path d="M 95 175 Q 320 0 545 175" fill="none" stroke={yellow} strokeWidth="4" strokeDasharray="8 8" opacity="0.68" />
							{!isDay ? (
								<g fill={white} opacity="0.9">
									<circle cx="150" cy="64" r="3.5" />
									<circle cx="290" cy="48" r="4" />
									<circle cx="430" cy="70" r="3" />
									<circle cx="515" cy="52" r="3.5" />
								</g>
							) : (
								<CartoonSun cx={sunX} cy={sunY} r={22} rotDeg={frame * 2} glowOpacity={0.35} rayCount={10} />
							)}
						</g>
						<rect x="26" y="18" width="588" height="184" rx="22" fill="none" stroke={isDay ? cyan : '#64748B'} strokeWidth="3" />
						<rect x="22" y="172" width="596" height="34" rx="12" fill="#0F172A" stroke={ink} strokeWidth="4" />
						<line x1="22" y1="172" x2="618" y2="172" stroke={cyan} strokeWidth="3.5" />
						<text x="320" y="196" textAnchor="middle" fill={isDay ? yellow : cyan} stroke={ink} strokeWidth="4.5" paintOrder="stroke fill" fontFamily={numberFont.fontFamily} fontSize="25" fontWeight="800">
							{isDay ? '12H DAYLIGHT → SUNSET' : 'RAPID DARKNESS RETURNS'}
						</text>
					</svg>
					<div style={{display: 'flex', width: '100%', gap: 12}}>
						{steps.map((step, i) => {
							const active = i === activeStep;
							return (
								<div
									key={i}
									style={{
										flex: 1,
										backgroundColor: '#0F172A',
										border: `4px solid ${ink}`,
										boxShadow: `0 7px 0 ${ink}, inset 0 0 0 3px ${active ? yellow : '#334155'}`,
										borderRadius: 20,
										padding: '15px 12px',
										textAlign: 'center',
										fontFamily: numberFont.fontFamily,
										fontSize: isShort ? 34 : 26,
										fontWeight: 700,
										color: active ? yellow : '#94A3B8',
										textShadow: `0 2px 0 ${ink}`,
									}}
								>
									{step}
								</div>
							);
						})}
					</div>
				</div>
			);
		}

		return (
			<div style={{width: '100%', display: 'flex', flexDirection: isShort ? 'column' : 'row', alignItems: 'center', gap: 14}}>
				{steps.map((step, i) => {
					const active = i <= activeStep;
					const accent = active ? (i === steps.length - 1 ? yellow : cyan) : '#334155';
					return (
						<div
							key={i}
							style={{
								flex: 1,
								width: isShort ? '100%' : 'auto',
								backgroundColor: '#0F172A',
								border: `4px solid ${ink}`,
								boxShadow: `0 7px 0 ${ink}, inset 0 0 0 3px ${accent}`,
								borderRadius: 24,
								padding: isShort ? '16px 20px' : '22px 18px',
								display: 'flex',
								flexDirection: isShort ? 'row' : 'column',
								alignItems: 'center',
								justifyContent: 'center',
								gap: 12,
							}}
						>
							<div style={{fontFamily: numberFont.fontFamily, fontSize: 24, fontWeight: 700, color: active ? cyan : '#64748B'}}>
								{i + 1}
							</div>
							<div style={{fontFamily: bodyFont.fontFamily, fontSize: isShort ? 32 : 28, fontWeight: 800, color: active ? white : '#64748B', textAlign: 'center', textTransform: 'uppercase'}}>
								{step}
							</div>
						</div>
					);
				})}
			</div>
		);
	}

	if (shot.layout === 'outro-twist' && isLastScene) {
		const isOppositeSides = isShort && visualIdeaLower.includes('opposite sides');
		const appearEv = worldEvents.find((ev) => ev.event.type === 'object_appear');
		const endcardFrames = Math.min(36, Math.max(24, Math.round(shotFrames * 0.42)));
		const endcardStart = appearEv
			? Math.min(appearEv.startFrame, Math.max(0, shotFrames - 30))
			: Math.max(0, shotFrames - endcardFrames);

		if (isOppositeSides) {
			const wordmarkIn =
				frame >= endcardStart
					? spring({
							frame: frame - endcardStart,
							fps,
							config: {damping: 16, stiffness: 200},
						})
					: 0;
			return (
				<div style={{display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 14, minHeight: 160, justifyContent: 'center'}}>
					<div
						style={{
							opacity: wordmarkIn,
							scale: String(interpolate(wordmarkIn, [0, 1], [0.92, 1])),
							backgroundColor: '#0F172A',
							border: `4.5px solid ${ink}`,
							boxShadow: `0 8px 0 ${ink}, inset 0 0 0 3.5px ${cyan}`,
							borderRadius: 999,
							padding: '16px 36px',
							display: 'flex',
							alignItems: 'center',
							gap: 18,
						}}
					>
						<span style={{fontFamily: headlineFont.fontFamily, fontSize: 48, color: white, textShadow: `0 3px 0 ${ink}`}}>
							WHAT HAPPENS <span style={{color: cyan}}>IF</span>
						</span>
						<span style={{backgroundColor: yellow, color: navy, border: `3px solid ${ink}`, fontFamily: numberFont.fontFamily, fontSize: 28, fontWeight: 800, padding: '8px 22px', borderRadius: 999}}>
							WATCH FULL EPISODE
						</span>
					</div>
				</div>
			);
		}

		if (frame >= endcardStart && isLastShot) {
			const pop = spring({
				frame: frame - endcardStart,
				fps,
				config: {damping: 14, stiffness: 210},
			});
			return (
				<div
					style={{
						width: '100%',
						backgroundColor: '#0F172A',
						border: `4.5px solid ${ink}`,
						boxShadow: `0 9px 0 ${ink}, inset 0 0 0 3.5px ${cyan}`,
						borderRadius: 28,
						padding: '28px 34px',
						display: 'flex',
						flexDirection: 'column',
						alignItems: 'center',
						gap: 12,
						opacity: pop,
						scale: String(interpolate(pop, [0, 1], [0.92, 1])),
					}}
				>
					<div style={{fontFamily: headlineFont.fontFamily, fontSize: isShort ? 78 : 70, color: white, lineHeight: 1, textShadow: `0 5px 0 ${ink}`}}>
						WHAT HAPPENS <span style={{color: cyan}}>IF</span>
					</div>
					<div style={{fontFamily: bodyFont.fontFamily, fontSize: isShort ? 34 : 28, fontWeight: 700, color: '#CBD5E1'}}>
						{brandConfig.tagline}
					</div>
					<div style={{marginTop: 4, backgroundColor: yellow, color: navy, border: `3.5px solid ${ink}`, fontFamily: numberFont.fontFamily, fontSize: isShort ? 34 : 28, fontWeight: 800, padding: '10px 38px', borderRadius: 999}}>
						{scene.narration.toLowerCase().includes('full episode') ? 'WATCH FULL EPISODE' : 'SUBSCRIBE'}
					</div>
				</div>
			);
		}

		const leftChoice = scene.visualConfig.leftLabel ?? 'SUNRISE';
		const rightChoice = scene.visualConfig.rightLabel ?? 'BODY CLOCK';
		return (
			<div style={{width: '100%', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 16}}>
				<div style={{width: '100%', display: 'flex', gap: 20}}>
					{[
						{label: leftChoice, accent: yellow},
						{label: rightChoice, accent: cyan},
					].map((item, idx) => {
						const choiceGraphic = renderCompareCardGraphic(item.label, item.accent, frame);
						return (
							<div
								key={idx}
								style={{
									flex: 1,
									backgroundColor: '#0F172A',
									border: `4.5px solid ${ink}`,
									boxShadow: `0 8px 0 ${ink}, inset 0 0 0 3.5px ${item.accent}`,
									borderRadius: 26,
									padding: '24px 18px',
									display: 'flex',
									flexDirection: 'column',
									alignItems: 'center',
									gap: 12,
								}}
							>
								{choiceGraphic ?? (
									<svg width="78" height="78" viewBox="0 0 64 64">
										{idx === 0 ? (
											<CartoonSun cx={32} cy={32} r={16} rotDeg={frame * 1.4} glowOpacity={0.3} rayCount={8} />
										) : (
											<>
												<circle cx="32" cy="32" r="22" fill="#1E293B" stroke={ink} strokeWidth="5" />
												<circle cx="32" cy="32" r="19" fill="none" stroke={cyan} strokeWidth="3" />
												<line x1="32" y1="32" x2="32" y2="17" stroke={white} strokeWidth="4" strokeLinecap="round" />
												<line x1="32" y1="32" x2="43" y2="32" stroke={cyan} strokeWidth="4" strokeLinecap="round" />
											</>
										)}
									</svg>
								)}
								<div style={{fontFamily: headlineFont.fontFamily, fontSize: isShort ? 48 : 44, color: item.accent, WebkitTextStroke: `4px ${ink}`, paintOrder: 'stroke fill', textShadow: `0 4px 0 ${ink}`, textTransform: 'uppercase'}}>
									{item.label}
								</div>
							</div>
						);
					})}
				</div>
			</div>
		);
	}

	const motif = pickScienceMotif(shot);
	return (
		<div style={{width: '100%', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 14}}>
			<AnimatedScienceMotif
				motif={motif}
				shotFrames={shotFrames}
				triggerFrame={triggerFrame}
				worldEvents={worldEvents}
				isShort={isShort}
			/>
			{cleanLabel ? (
				<div
					style={{
						backgroundColor: '#0F172A',
						border: `4px solid ${ink}`,
						boxShadow: `0 7px 0 ${ink}, inset 0 0 0 3px ${cyan}`,
						borderRadius: 999,
						padding: '11px 32px',
						fontFamily: numberFont.fontFamily,
						fontSize: isShort ? 40 : 32,
						fontWeight: 700,
						color: yellow,
						textShadow: `0 2px 0 ${ink}`,
						letterSpacing: '0.06em',
						textTransform: 'uppercase',
						textAlign: 'center',
					}}
				>
					{cleanLabel}
				</div>
			) : null}
		</div>
	);
};
