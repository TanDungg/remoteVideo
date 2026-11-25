import type {Caption} from '@remotion/captions';
import type React from 'react';
import {Easing, interpolate, spring, useCurrentFrame, useVideoConfig} from 'remotion';
import brandConfig from '../../../brand.config.json';
import {bodyFont, headlineFont, numberFont} from '../../fonts';
import type {LongStageMode} from '../../scene-choreography';
import {getKeywordFrame} from '../../timing-helpers';
import type {SceneData} from '../../types';

const {navy, cyan, yellow, coral, white} = brandConfig.colors;

const GREEN = '#22C55E';
const SLATE_CARD = 'rgba(30, 41, 59, 0.88)';
const SLATE_LINE = '#334155';

const PanelCard: React.FC<{
	readonly borderColor?: string;
	readonly openStage?: boolean;
	readonly children: React.ReactNode;
	readonly height?: number;
}> = ({
	borderColor = 'rgba(34, 211, 238, 0.42)',
	openStage = false,
	children,
	height = 435,
}) => {
	return (
		<div
			style={{
				width: '100%',
				height,
				backgroundColor: openStage ? 'transparent' : SLATE_CARD,
				border: openStage ? 'none' : `3px solid ${borderColor}`,
				borderRadius: 30,
				padding: openStage ? '8px 6px' : '22px 30px',
				boxShadow: openStage ? 'none' : '0 22px 48px rgba(2, 6, 23, 0.5)',
				display: 'flex',
				flexDirection: 'column',
				alignItems: 'center',
				justifyContent: 'center',
				gap: 14,
				boxSizing: 'border-box',
				overflow: 'visible',
			}}
		>
			{children}
		</div>
	);
};

const SplitCards: React.FC<{
	readonly leftTitle: string;
	readonly rightTitle: string;
	readonly leftAccent?: string;
	readonly rightAccent?: string;
	readonly leftContent: React.ReactNode;
	readonly rightContent: React.ReactNode;
}> = ({
	leftTitle,
	rightTitle,
	leftAccent = coral,
	rightAccent = cyan,
	leftContent,
	rightContent,
}) => {
	return (
		<div style={{width: '100%', height: 425, display: 'flex', gap: 24}}>
			{[
				{title: leftTitle, accent: leftAccent, body: leftContent},
				{title: rightTitle, accent: rightAccent, body: rightContent},
			].map((side) => (
				<div
					key={side.title}
					style={{
						flex: 1,
						backgroundColor: SLATE_CARD,
						border: `3px solid ${side.accent}`,
						borderRadius: 28,
						padding: '20px 22px',
						display: 'flex',
						flexDirection: 'column',
						alignItems: 'center',
						justifyContent: 'space-between',
					}}
				>
					<div
						style={{
							fontFamily: numberFont.fontFamily,
							fontSize: 34,
							fontWeight: 700,
							color: side.accent,
							textTransform: 'uppercase',
							letterSpacing: '0.04em',
						}}
					>
						{side.title}
					</div>
					<div style={{flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center'}}>
						{side.body}
					</div>
				</div>
			))}
		</div>
	);
};

const StylizedGlobe: React.FC<{
	readonly cx: number;
	readonly cy: number;
	readonly r: number;
	readonly spinPx: number;
	readonly idSuffix: string;
	readonly ringColor?: string | null;
	readonly showRider?: boolean;
}> = ({cx, cy, r, spinPx, idSuffix, ringColor = cyan, showRider = false}) => {
	const clipId = `globe-clip-${idSuffix}`;
	const shift = ((spinPx % (r * 2)) + r * 2) % (r * 2);

	return (
		<g transform={`translate(${cx}, ${cy})`}>
			<circle cx="0" cy="0" r={r + 14} fill={cyan} opacity="0.14" />
			<circle cx="0" cy="0" r={r} fill="#1D4ED8" stroke={ringColor ?? cyan} strokeWidth="4.5" />
			<clipPath id={clipId}>
				<circle cx="0" cy="0" r={r - 3} />
			</clipPath>
			<g clipPath={`url(#${clipId})`}>
				<g transform={`translate(${shift - r}, 0)`}>
					<ellipse cx={-r * 0.4} cy={-r * 0.28} rx={r * 0.36} ry={r * 0.24} fill={GREEN} />
					<ellipse cx={r * 0.35} cy={r * 0.2} rx={r * 0.42} ry={r * 0.28} fill={GREEN} />
					<ellipse cx={r * 1.45} cy={-r * 0.22} rx={r * 0.36} ry={r * 0.24} fill={GREEN} />
					<ellipse cx={-r * 1.2} cy={r * 0.28} rx={r * 0.32} ry={r * 0.22} fill={GREEN} />
				</g>
				{ringColor ? (
					<line x1={-r} y1="0" x2={r} y2="0" stroke={yellow} strokeWidth="3.5" strokeDasharray="10 8" opacity="0.8" />
				) : null}
			</g>
			{showRider ? (
				<g transform={`translate(${((spinPx * 1.4) % (r * 1.4)) - r * 0.7}, ${-14})`}>
					<circle cx="0" cy="-16" r="8" fill={white} stroke={navy} strokeWidth="2.5" />
					<line x1="0" y1="-8" x2="0" y2="8" stroke={white} strokeWidth="4" strokeLinecap="round" />
					<circle cx="5" cy="0" r="2.5" fill={cyan} />
				</g>
			) : null}
		</g>
	);
};

const ClockFace: React.FC<{
	readonly cx: number;
	readonly cy: number;
	readonly r: number;
	readonly angleDeg: number;
	readonly strokeColor: string;
	readonly centerText: string;
}> = ({cx, cy, r, angleDeg, strokeColor, centerText}) => {
	return (
		<g transform={`translate(${cx}, ${cy})`}>
			<circle cx="0" cy="0" r={r} fill="#0F172A" stroke={strokeColor} strokeWidth="6" />
			{Array.from({length: 12}).map((_, idx) => (
				<line
					key={idx}
					x1="0"
					y1={-r + 10}
					x2="0"
					y2={-r + 22}
					stroke={white}
					strokeWidth="3"
					transform={`rotate(${idx * 30})`}
					opacity="0.65"
				/>
			))}
			<line
				x1="0"
				y1="0"
				x2="0"
				y2={-r * 0.68}
				stroke={strokeColor}
				strokeWidth="7"
				strokeLinecap="round"
				transform={`rotate(${angleDeg})`}
			/>
			<circle cx="0" cy="0" r="8" fill={yellow} />
			<text x="0" y={r + 38} textAnchor="middle" fill={strokeColor} fontFamily={numberFont.fontFamily} fontSize="28" fontWeight="700">
				{centerText}
			</text>
		</g>
	);
};

export const Ep002SceneVisual: React.FC<{
	readonly scene: SceneData;
	readonly captions: readonly Caption[];
	readonly stageMode: LongStageMode;
	readonly totalSceneFrames: number | null;
}> = ({scene, captions, stageMode, totalSceneFrames}) => {
	const frame = useCurrentFrame();
	const {fps} = useVideoConfig();
	const isOpenStage = stageMode === 'hero-simulation';

	switch (scene.id) {
		case 'scene-01': {
			// Open sky storytelling: Sun sweeps across wide horizon TWICE while 24h watch sweeps once
			const cycle = (frame % 112) / 112;
			const isFirst = cycle < 0.5;
			const arcT = isFirst ? cycle * 2 : (cycle - 0.5) * 2;
			const sunX = isFirst ? 60 + arcT * 270 : 370 + arcT * 270;
			const sunY = 268 - Math.sin(arcT * Math.PI) * 180;
			const skyGlow = Math.sin(arcT * Math.PI);

			return (
				<PanelCard openStage={isOpenStage}>
					<svg width="980" height="360" viewBox="0 0 980 360" style={{overflow: 'visible'}}>
						{/* Ambient dawn horizon glow without heavy card box */}
						<ellipse cx="350" cy="268" rx="340" ry="170" fill={yellow} opacity={0.08 + skyGlow * 0.14} />
						<path d="M 60 268 Q 195 36 330 268" fill="none" stroke={yellow} strokeWidth="4.5" strokeDasharray="10 10" opacity="0.65" />
						<path d="M 370 268 Q 505 36 640 268" fill="none" stroke={cyan} strokeWidth="4.5" strokeDasharray="10 10" opacity="0.65" />
						<path d="M 10 282 Q 350 245 690 282" fill="none" stroke={cyan} strokeWidth="5" />
						<circle cx={sunX} cy={sunY} r="48" fill={yellow} opacity="0.22" />
						<circle cx={sunX} cy={sunY} r="30" fill={yellow} />
						<text x="195" y="330" textAnchor="middle" fill={yellow} fontFamily={numberFont.fontFamily} fontSize="28" fontWeight="700">
							SUNRISE #1
						</text>
						<text x="505" y="330" textAnchor="middle" fill={cyan} fontFamily={numberFont.fontFamily} fontSize="28" fontWeight="700">
							SUNRISE #2
						</text>
						<ClockFace cx={835} cy={156} r={104} angleDeg={frame * 5.2} strokeColor={cyan} centerText="24H WATCH = OK" />
					</svg>
				</PanelCard>
			);
		}

		case 'scene-02': {
			const skyCycle = (Math.sin(frame * 0.24) + 1) * 0.5;
			return (
				<SplitCards
					leftTitle="NORMAL TIME"
					rightTitle="SKY TIMELAPSE"
					leftAccent={cyan}
					rightAccent={yellow}
					leftContent={
						<svg width="420" height="270" viewBox="0 0 420 270">
							<ClockFace cx={210} cy={120} r={92} angleDeg={frame * 2.5} strokeColor={cyan} centerText="1 SEC = 1 SEC" />
						</svg>
					}
					rightContent={
						<svg width="420" height="270" viewBox="0 0 420 270">
							<rect x="55" y="18" width="310" height="204" rx="22" fill={skyCycle > 0.5 ? '#1D4ED8' : '#020617'} stroke={yellow} strokeWidth="5" />
							<circle cx={105 + skyCycle * 210} cy={168 - Math.sin(skyCycle * Math.PI) * 102} r="30" fill={skyCycle > 0.45 ? yellow : '#E2E8F0'} />
							<line x1="210" y1="18" x2="210" y2="222" stroke={SLATE_LINE} strokeWidth="6" />
							<line x1="55" y1="120" x2="365" y2="120" stroke={SLATE_LINE} strokeWidth="6" />
							<text x="210" y="258" textAnchor="middle" fill={yellow} fontFamily={numberFont.fontFamily} fontSize="28" fontWeight="700">
								2× FAST-FORWARD
							</text>
						</svg>
					}
				/>
			);
		}

		case 'scene-03': {
			const fBody = getKeywordFrame({captions, keywords: ['body'], fps, fallbackFrame: 42});
			const fWeather = getKeywordFrame({captions, keywords: ['weather'], fps, fallbackFrame: 60});
			const fLiving = getKeywordFrame({captions, keywords: ['living'], fps, fallbackFrame: 78});
			const cards = [
				{label: 'BODY CLOCK', since: fBody, color: cyan},
				{label: 'WEATHER', since: fWeather, color: yellow},
				{label: 'LIVING THINGS', since: fLiving, color: coral},
			];

			return (
				<PanelCard borderColor={coral}>
					<div style={{width: '100%', display: 'flex', alignItems: 'center', gap: 36}}>
						<svg width="260" height="290" viewBox="0 0 260 290">
							<StylizedGlobe cx={130} cy={130} r={96} spinPx={frame * 6} idSuffix="s03" ringColor={coral} />
							<text x="130" y="272" textAnchor="middle" fill={coral} fontFamily={numberFont.fontFamily} fontSize="32" fontWeight="700">
								12H EARTH
							</text>
						</svg>
						<div style={{flex: 1, display: 'flex', flexDirection: 'column', gap: 18}}>
							{cards.map((item) => {
								const s = spring({
									frame: Math.max(0, frame - item.since),
									fps,
									config: {damping: 12, stiffness: 200},
								});
								const visible = frame >= item.since;
								return (
									<div
										key={item.label}
										style={{
											opacity: visible ? 1 : 0.25,
											scale: visible ? String(interpolate(s, [0, 1], [0.92, 1])) : '1',
											backgroundColor: 'rgba(15, 23, 42, 0.85)',
											border: `3px solid ${item.color}`,
											borderRadius: 20,
											padding: '16px 26px',
											display: 'flex',
											justifyContent: 'space-between',
											alignItems: 'center',
										}}
									>
										<span style={{fontFamily: numberFont.fontFamily, fontSize: 34, fontWeight: 700, color: item.color}}>
											! {item.label}
										</span>
										<span style={{fontFamily: numberFont.fontFamily, fontSize: 28, fontWeight: 700, color: white}}>
											NEW RHYTHM
										</span>
									</div>
								);
							})}
						</div>
					</div>
				</PanelCard>
			);
		}

		case 'scene-04': {
			return (
				<PanelCard openStage={isOpenStage}>
					<svg width="960" height="350" viewBox="0 0 960 350">
						<circle cx="235" cy="175" r="144" fill="none" stroke={cyan} strokeWidth="6" strokeDasharray="16 12" />
						<circle cx="235" cy="175" r="122" fill="#1D4ED8" stroke={cyan} strokeWidth="5" />
						<circle cx="235" cy="175" r="94" fill="#15803D" />
						<circle cx="235" cy="175" r="54" fill="#EA580C" />
						<path d="M 150 38 Q 235 4 320 38" fill="none" stroke={yellow} strokeWidth="6.5" strokeLinecap="round" />
						<polygon points="332,44 306,46 318,26" fill={yellow} />

						<g transform="translate(465, 58)">
							{[
								{label: 'ATMOSPHERE', col: cyan, y: 36},
								{label: 'OCEANS', col: '#60A5FA', y: 122},
								{label: 'LAND & CRUST', col: yellow, y: 208},
							].map((row) => (
								<g key={row.label} transform={`translate(0, ${row.y})`}>
									<circle cx="14" cy="0" r="14" fill={row.col} />
									<text x="44" y="10" fill={row.col} fontFamily={numberFont.fontFamily} fontSize="36" fontWeight="700">
										{row.label}
									</text>
								</g>
							))}
							<text x="44" y="280" fill={white} fontFamily={numberFont.fontFamily} fontSize="28" fontWeight="700">
								~2× SMOOTH ROTATION
							</text>
						</g>
					</svg>
				</PanelCard>
			);
		}

		case 'scene-05': {
			return (
				<SplitCards
					leftTitle={scene.visualConfig.leftLabel ?? 'INSTANT SPIN-UP'}
					rightTitle={scene.visualConfig.rightLabel ?? 'STABLE NEW SPIN'}
					leftAccent={coral}
					rightAccent={GREEN}
					leftContent={
						<svg width="390" height="270" viewBox="0 0 390 270">
							<StylizedGlobe cx={195} cy={125} r={78} spinPx={frame * 15} idSuffix="s05l" ringColor={coral} />
							<path d="M 55 82 L 98 106 L 72 132" fill="none" stroke={coral} strokeWidth="6" strokeLinecap="round" />
							<path d="M 335 82 L 292 106 L 318 132" fill="none" stroke={coral} strokeWidth="6" strokeLinecap="round" />
							<text x="195" y="248" textAnchor="middle" fill={coral} fontFamily={numberFont.fontFamily} fontSize="32" fontWeight="700">
								✕ SKIPPED
							</text>
						</svg>
					}
					rightContent={
						<svg width="390" height="270" viewBox="0 0 390 270">
							<StylizedGlobe cx={195} cy={125} r={78} spinPx={frame * 3.5} idSuffix="s05r" ringColor={GREEN} />
							<path d="M 96 125 A 100 100 0 0 1 195 25" fill="none" stroke={GREEN} strokeWidth="6" strokeLinecap="round" />
							<polygon points="206,25 186,15 188,37" fill={GREEN} />
							<text x="195" y="248" textAnchor="middle" fill={GREEN} fontFamily={numberFont.fontFamily} fontSize="32" fontWeight="700">
								✓ STABLE TEST
							</text>
						</svg>
					}
				/>
			);
		}

		case 'scene-06':
		case 'scene-15':
		case 'scene-16':
		case 'scene-27': {
			// Counter Fix 5: HOLD initial value while narration speaks initial value, transition strictly at new-value keyword, HOLD final value!
			const from = scene.visualConfig.statFrom ?? 0;
			const to = scene.visualConfig.statTo ?? 100;
			const len = totalSceneFrames ?? 200;

			let transStart = 40;
			let transEnd = 90;

			if (scene.id === 'scene-06') {
				const cutFrame = getKeywordFrame({captions, keywords: ['cut', 'down'], fps, fallbackFrame: 164});
				const twelveFrame = getKeywordFrame({captions, keywords: ['twelve'], fps, fallbackFrame: 184});
				transStart = Math.max(20, cutFrame - 4);
				transEnd = Math.max(transStart + 18, twelveFrame + 4);
			} else if (scene.id === 'scene-15') {
				const moveFrame = getKeywordFrame({captions, keywords: ['moves', 'sixteen'], fps, fallbackFrame: 145});
				const seventyFrame = getKeywordFrame({captions, keywords: ['seventy', 'kilometers'], fps, fallbackFrame: 185});
				transStart = Math.max(20, moveFrame - 4);
				transEnd = Math.max(transStart + 24, seventyFrame + 2);
			} else if (scene.id === 'scene-16') {
				const appFrame = getKeywordFrame({captions, keywords: ['approach', 'thirty-three'], fps, fallbackFrame: 80});
				const fortyFrame = getKeywordFrame({captions, keywords: ['forty', 'kilometers'], fps, fallbackFrame: 120});
				transStart = Math.max(20, appFrame - 4);
				transEnd = Math.max(transStart + 22, fortyFrame + 2);
			} else if (scene.id === 'scene-27') {
				const sevenFrame = getKeywordFrame({captions, keywords: ['roughly', 'seven'], fps, fallbackFrame: 155});
				const thirtyFrame = getKeywordFrame({captions, keywords: ['thirty', 'solar'], fps, fallbackFrame: 188});
				transStart = Math.max(30, sevenFrame - 2);
				transEnd = Math.max(transStart + 22, thirtyFrame + 2);
			}

			const prog = interpolate(frame, [transStart, transEnd], [0, 1], {
				extrapolateLeft: 'clamp',
				extrapolateRight: 'clamp',
				easing: Easing.out(Easing.cubic),
			});
			const val = Math.round(interpolate(prog, [0, 1], [from, to]));
			const spinRate = scene.id === 'scene-16' || scene.id === 'scene-27' ? 8 : 3.5;
			const orbitDeg = (frame / Math.max(60, len)) * 360;

			const badgeText =
				scene.id === 'scene-06'
					? prog < 0.5
						? 'TODAY · SOLAR DAY'
						: 'ALTERNATE EARTH'
					: scene.id === 'scene-15'
						? 'EQUATOR SPEED TODAY'
						: scene.id === 'scene-16'
							? 'DOUBLE SPIN RATE'
							: '1 ORBIT AROUND SUN = 1 YEAR';

			const isHighSpeed = scene.id === 'scene-15' || scene.id === 'scene-16';
			const streakShift = (frame * 14) % 180;

			return (
				<PanelCard openStage={isOpenStage}>
					<div style={{position: 'relative', display: 'flex', alignItems: 'center', gap: 48, width: '100%', justifyContent: 'center'}}>
						{isHighSpeed ? (
							<svg width="360" height="320" viewBox="0 0 360 320" style={{position: 'absolute', left: 10, top: 0, pointerEvents: 'none', opacity: 0.42}}>
								{[55, 118, 212, 268].map((y, idx) => {
									const xEnd = 330 - ((streakShift + idx * 55) % 180);
									return (
										<line key={idx} x1={xEnd} y1={y} x2={Math.max(10, xEnd - 120)} y2={y} stroke={cyan} strokeWidth="5" strokeLinecap="round" />
									);
								})}
							</svg>
						) : null}

						<svg width="280" height="280" viewBox="0 0 260 260">
							{scene.id === 'scene-27' ? (
								/* Earth actually orbiting central Sun once across the year */
								<>
									<circle cx="130" cy="130" r="96" fill="none" stroke={cyan} strokeWidth="4" strokeDasharray="8 8" />
									<circle cx="130" cy="130" r="34" fill={yellow} />
									<text x="130" y="138" textAnchor="middle" fill={navy} fontFamily={numberFont.fontFamily} fontSize="22" fontWeight="700">
										SUN
									</text>
									<g transform={`rotate(${orbitDeg}, 130, 130)`}>
										<StylizedGlobe cx={226} cy={130} r={26} spinPx={frame * 5} idSuffix="s27o" ringColor={cyan} />
									</g>
								</>
							) : (
								<>
									<StylizedGlobe
										cx={130}
										cy={130}
										r={92}
										spinPx={frame * spinRate}
										idSuffix={scene.id}
										ringColor={yellow}
										showRider={isHighSpeed}
									/>
									{scene.id === 'scene-06' ? (
										<g transform={`rotate(${frame * (prog > 0.5 ? 5 : 2.5)}, 130, 130)`}>
											<circle cx="240" cy="130" r="14" fill={yellow} />
										</g>
									) : null}
								</>
							)}
						</svg>

						<div style={{display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: 10}}>
							<div style={{fontFamily: numberFont.fontFamily, fontSize: 32, fontWeight: 700, color: cyan}}>
								{badgeText}
							</div>
							<div style={{display: 'flex', alignItems: 'baseline', gap: 20}}>
								<span style={{fontFamily: numberFont.fontFamily, fontSize: 136, fontWeight: 700, color: yellow, lineHeight: 1}}>
									{val.toLocaleString('en-US')}
								</span>
								<span style={{fontFamily: numberFont.fontFamily, fontSize: 44, fontWeight: 700, color: white}}>
									{scene.visualConfig.statUnit}
								</span>
							</div>
							<div style={{fontFamily: numberFont.fontFamily, fontSize: 30, fontWeight: 700, color: '#CBD5E1'}}>
								{from.toLocaleString('en-US')} → {to.toLocaleString('en-US')} {scene.visualConfig.statUnit}
							</div>
						</div>
					</div>
				</PanelCard>
			);
		}

		case 'scene-07': {
			return (
				<PanelCard>
					<div style={{fontFamily: numberFont.fontFamily, fontSize: 32, fontWeight: 700, color: cyan}}>
						EQUATOR · EQUINOX
					</div>
					<svg width="860" height="270" viewBox="0 0 860 270">
						<g transform="translate(190, 135)">
							<path d="M 0 -105 A 105 105 0 0 0 0 105 Z" fill={yellow} />
							<path d="M 0 -105 A 105 105 0 0 1 0 105 Z" fill="#1E293B" stroke={cyan} strokeWidth="5" />
							<text x="-48" y="12" textAnchor="middle" fill={navy} fontFamily={numberFont.fontFamily} fontSize="38" fontWeight="700">
								6H
							</text>
							<text x="48" y="12" textAnchor="middle" fill={cyan} fontFamily={numberFont.fontFamily} fontSize="38" fontWeight="700">
								6H
							</text>
						</g>
						<g transform="translate(360, 54)">
							<text x="0" y="24" fill={yellow} fontFamily={numberFont.fontFamily} fontSize="32" fontWeight="700">
								DAYLIGHT: ~6H
							</text>
							<rect x="0" y="42" width="440" height="46" rx="14" fill={yellow} />
							<text x="0" y="142" fill={cyan} fontFamily={numberFont.fontFamily} fontSize="32" fontWeight="700">
								DARKNESS: ~6H
							</text>
							<rect x="0" y="160" width="440" height="46" rx="14" fill="#0F172A" stroke={cyan} strokeWidth="4" />
						</g>
					</svg>
				</PanelCard>
			);
		}

		case 'scene-08': {
			const ticks = Math.round(
				interpolate(frame, [10, 65], [12, 32], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'}),
			);
			return (
				<PanelCard>
					<svg width="980" height="330" viewBox="0 0 980 330">
						<ellipse cx="220" cy="165" rx="165" ry="115" fill="none" stroke={cyan} strokeWidth="5" strokeDasharray="10 8" />
						{Array.from({length: ticks}).map((_, i) => {
							const a = (i / ticks) * Math.PI * 2;
							return <circle key={i} cx={220 + Math.cos(a) * 165} cy={165 + Math.sin(a) * 115} r="6.5" fill={yellow} />;
						})}
						<circle cx="220" cy="165" r="38" fill={yellow} />
						<text x="220" y="174" textAnchor="middle" fill={navy} fontFamily={numberFont.fontFamily} fontSize="26" fontWeight="700">
							SUN
						</text>
						<g transform="translate(445, 92)">
							<text x="0" y="34" fill={cyan} fontFamily={numberFont.fontFamily} fontSize="38" fontWeight="700">
								1 ORBIT = 1 FULL YEAR
							</text>
							<text x="0" y="108" fill={yellow} fontFamily={numberFont.fontFamily} fontSize="38" fontWeight="700">
								~2× MORE SUNRISES
							</text>
						</g>
					</svg>
				</PanelCard>
			);
		}

		case 'scene-09': {
			// Open hologram stage floating right alongside the narrator Mascot
			const pulse = 1 + Math.sin(frame * 0.2) * 0.06;
			return (
				<PanelCard openStage>
					<svg width="960" height="340" viewBox="0 0 960 340">
						<circle cx="480" cy="170" r={126 * pulse} fill="rgba(34, 211, 238, 0.08)" stroke={cyan} strokeWidth="3" strokeDasharray="10 10" />
						<g transform={`translate(290, 170) scale(${pulse})`}>
							<path
								d="M -78 24 C -108 -44 -52 -118 12 -106 C 64 -118 108 -62 92 6 C 108 50 62 94 12 82 C -34 96 -86 70 -78 24 Z"
								fill="rgba(34, 211, 238, 0.22)"
								stroke={cyan}
								strokeWidth="6"
							/>
							<text x="6" y="14" textAnchor="middle" fill={white} fontFamily={numberFont.fontFamily} fontSize="42" fontWeight="700">
								~24H
							</text>
						</g>
						<line x1="400" y1="170" x2="535" y2="170" stroke={yellow} strokeWidth="4" strokeDasharray="10 8" />
						<ClockFace cx={660} cy={156} r={104} angleDeg={frame * 2.2} strokeColor={cyan} centerText="BODY CLOCK ~24H" />
					</svg>
				</PanelCard>
			);
		}

		case 'scene-10': {
			// Colliding intersecting clock rhythms (not static left/right cards!)
			const collideFrame = getKeywordFrame({captions, keywords: ['not', 'rewrite'], fps, fallbackFrame: 120});
			const shake = frame >= collideFrame ? Math.sin(frame * 0.9) * 5 : 0;
			return (
				<PanelCard openStage>
					<svg width="960" height="360" viewBox="0 0 960 360">
						<g transform={`translate(${345 + shake}, 170)`}>
							<ClockFace cx={0} cy={0} r={120} angleDeg={frame * 7.5} strokeColor={yellow} centerText="SOLAR DAY: 12H" />
						</g>
						<g transform={`translate(${615 - shake}, 170)`}>
							<ClockFace cx={0} cy={0} r={120} angleDeg={frame * 3.6} strokeColor={cyan} centerText="BODY CLOCK: ~24H" />
						</g>
						{/* Collision sparks between the two rings */}
						<g transform="translate(480, 170)" stroke={coral} strokeWidth="6" strokeLinecap="round">
							<line x1="0" y1="-65" x2="0" y2="-92" />
							<line x1="-24" y1="-48" x2="-42" y2="-70" />
							<line x1="24" y1="-48" x2="42" y2="-70" />
							<line x1="0" y1="65" x2="0" y2="92" />
						</g>
					</svg>
				</PanelCard>
			);
		}

		case 'scene-11': {
			// Open morning sky + schoolhouse path + low battery floating beside sleepy student Mascot
			const batteryWidth = 96;
			return (
				<PanelCard openStage>
					<svg width="980" height="350" viewBox="0 0 980 350">
						<ellipse cx="235" cy="145" rx="180" ry="120" fill={yellow} opacity="0.14" />
						<circle cx="215" cy="112" r="64" fill={yellow} />
						<rect x="100" y="156" width="230" height="140" rx="14" fill="#0F172A" stroke={cyan} strokeWidth="5" />
						<polygon points="82,162 215,96 348,162" fill="#1E293B" stroke={cyan} strokeWidth="5" />
						<text x="215" y="242" textAnchor="middle" fill={white} fontFamily={numberFont.fontFamily} fontSize="36" fontWeight="700">
							SCHOOL
						</text>

						<g transform="translate(415, 86)">
							<text x="0" y="34" fill={coral} fontFamily={numberFont.fontFamily} fontSize="40" fontWeight="700">
								SLEEP METER: LOW
							</text>
							<rect x="0" y="68" width="460" height="70" rx="18" fill="#0F172A" stroke={white} strokeWidth="5" />
							<rect x="12" y="80" width={batteryWidth} height="46" rx="10" fill={coral} />
							<text x="0" y="192" fill={yellow} fontFamily={numberFont.fontFamily} fontSize="32" fontWeight="700">
								STILL NEEDS SLEEP
							</text>
						</g>
					</svg>
				</PanelCard>
			);
		}

		case 'scene-12': {
			return (
				<SplitCards
					leftTitle={scene.visualConfig.leftLabel ?? 'SPLIT SLEEP'}
					rightTitle={scene.visualConfig.rightLabel ?? 'LONG SLEEP'}
					leftAccent={yellow}
					rightAccent={cyan}
					leftContent={
						<svg width="400" height="250" viewBox="0 0 400 250">
							<rect x="25" y="65" width="350" height="52" rx="14" fill="#0F172A" stroke={SLATE_LINE} strokeWidth="3" />
							<rect x="33" y="72" width="94" height="38" rx="9" fill={yellow} />
							<rect x="210" y="72" width="94" height="38" rx="9" fill={yellow} />
							<text x="200" y="176" textAnchor="middle" fill={yellow} fontFamily={numberFont.fontFamily} fontSize="32" fontWeight="700">
								TWO SHORT SLEEPS ?
							</text>
						</svg>
					}
					rightContent={
						<svg width="400" height="250" viewBox="0 0 400 250">
							<rect x="25" y="65" width="350" height="52" rx="14" fill="#0F172A" stroke={SLATE_LINE} strokeWidth="3" />
							<rect x="108" y="72" width="184" height="38" rx="9" fill={cyan} />
							<text x="200" y="176" textAnchor="middle" fill={cyan} fontFamily={numberFont.fontFamily} fontSize="32" fontWeight="700">
								ONE LONG BLOCK
							</text>
						</svg>
					}
				/>
			);
		}

		case 'scene-13': {
			const steps = [
				{title: 'BLACKOUT', sub: 'Dark bedrooms', color: cyan},
				{title: 'TIMED LIGHT', sub: 'Controlled lamps', color: yellow},
				{title: 'ROUTINE', sub: 'Fixed bedtime', color: GREEN},
			];
			return (
				<PanelCard>
					<div style={{width: '100%', display: 'flex', alignItems: 'center', gap: 18}}>
						{steps.map((step, i) => (
							<div key={step.title} style={{display: 'flex', alignItems: 'center', flex: 1, gap: 14}}>
								<div
									style={{
										flex: 1,
										height: 250,
										backgroundColor: '#0F172A',
										border: `3px solid ${step.color}`,
										borderRadius: 24,
										padding: 20,
										display: 'flex',
										flexDirection: 'column',
										alignItems: 'center',
										justifyContent: 'center',
										textAlign: 'center',
										gap: 12,
									}}
								>
									<div style={{fontFamily: numberFont.fontFamily, fontSize: 44, fontWeight: 700, color: step.color}}>
										0{i + 1}
									</div>
									<div style={{fontFamily: numberFont.fontFamily, fontSize: 32, fontWeight: 700, color: white}}>
										{step.title}
									</div>
									<div style={{fontFamily: bodyFont.fontFamily, fontSize: 28, fontWeight: 600, color: '#CBD5E1'}}>
										{step.sub}
									</div>
								</div>
								{i < steps.length - 1 ? (
									<span style={{fontFamily: numberFont.fontFamily, fontSize: 42, fontWeight: 700, color: yellow}}>
										→
									</span>
								) : null}
							</div>
						))}
					</div>
				</PanelCard>
			);
		}

		case 'scene-14': {
			const stampFrame = getKeywordFrame({captions, keywords: ['twice', 'not'], fps, fallbackFrame: 42});
			const slam = spring({
				frame: Math.max(0, frame - stampFrame),
				fps,
				config: {damping: 10, stiffness: 260},
			});
			const stamped = frame >= stampFrame;
			return (
				<PanelCard borderColor={coral}>
					<svg width="980" height="330" viewBox="0 0 980 330">
						<circle cx="130" cy="95" r="46" fill={yellow} />
						<text x="130" y="176" textAnchor="middle" fill={yellow} fontFamily={numberFont.fontFamily} fontSize="28" fontWeight="700">
							SUN #1
						</text>
						<circle cx="300" cy="95" r="46" fill={yellow} />
						<text x="300" y="176" textAnchor="middle" fill={yellow} fontFamily={numberFont.fontFamily} fontSize="28" fontWeight="700">
							SUN #2
						</text>

						<g transform="translate(425, 48)">
							<g opacity={stamped ? 1 : 0.25} transform={`scale(${stamped ? interpolate(slam, [0, 1], [1.28, 1]) : 1})`}>
								<text x="0" y="34" fill={coral} fontFamily={numberFont.fontFamily} fontSize="42" fontWeight="700">
									✕ NO 2× ENERGY
								</text>
							</g>
							<rect x="0" y="68" width="440" height="60" rx="16" fill="#0F172A" stroke={cyan} strokeWidth="4" />
							<rect x="10" y="78" width="220" height="40" rx="10" fill={cyan} />
							<text x="0" y="182" fill={white} fontFamily={numberFont.fontFamily} fontSize="30" fontWeight="700">
								SAME 24H RECOVERY
							</text>
						</g>
					</svg>
				</PanelCard>
			);
		}

		case 'scene-17': {
			const shift = (frame * 6) % 140;
			return (
				<PanelCard>
					<svg width="980" height="330" viewBox="0 0 980 330">
						<line x1="40" y1="260" x2="940" y2="260" stroke={cyan} strokeWidth="6" />
						<g transform={`translate(${shift}, 0)`}>
							{[150, 410, 670].map((x) => (
								<g key={x} transform={`translate(${x}, 182)`}>
									<rect x="-36" y="0" width="72" height="76" fill="#334155" stroke={white} strokeWidth="3" />
									<polygon points="-46,4 0,-34 46,4" fill={cyan} />
									<circle cx="-12" cy="-78" r="10" fill={yellow} />
									<line x1="-12" y1="-78" x2="48" y2="-78" stroke={yellow} strokeWidth="5" />
									<polygon points="58,-78 40,-88 40,-68" fill={yellow} />
								</g>
							))}
						</g>
						<text x="490" y="48" textAnchor="middle" fill={yellow} fontFamily={numberFont.fontFamily} fontSize="36" fontWeight="700">
							ALL MOVE TOGETHER (CO-ROTATING)
						</text>
					</svg>
				</PanelCard>
			);
		}

		case 'scene-18': {
			const weighFrame = getKeywordFrame({captions, keywords: ['less', 'weigh'], fps, fallbackFrame: 48});
			const needle = interpolate(frame, [10, Math.max(28, weighFrame + 12)], [0, -22], {
				extrapolateLeft: 'clamp',
				extrapolateRight: 'clamp',
			});
			return (
				<PanelCard>
					<svg width="940" height="330" viewBox="0 0 940 330">
						<rect x="75" y="155" width="240" height="92" rx="20" fill="#0F172A" stroke={cyan} strokeWidth="5" />
						<line x1="195" y1="215" x2="195" y2="168" stroke={yellow} strokeWidth="8" strokeLinecap="round" transform={`rotate(${needle}, 195, 215)`} />
						<text x="195" y="112" textAnchor="middle" fill={yellow} fontFamily={numberFont.fontFamily} fontSize="34" fontWeight="700">
							↑ SPIN EFFECT
						</text>
						<g transform="translate(385, 86)">
							<text x="0" y="34" fill={cyan} fontFamily={numberFont.fontFamily} fontSize="38" fontWeight="700">
								SLIGHTLY LOWER WEIGHT
							</text>
							<text x="0" y="96" fill={white} fontFamily={numberFont.fontFamily} fontSize="30" fontWeight="700">
								AT THE EQUATOR
							</text>
							<text x="0" y="150" fill="#94A3B8" fontFamily={numberFont.fontFamily} fontSize="26" fontWeight="700">
								FIXED-SHAPE MODEL
							</text>
						</g>
					</svg>
				</PanelCard>
			);
		}

		case 'scene-19': {
			const waveShift = Math.sin(frame * 0.22) * 20;
			return (
				<PanelCard openStage={isOpenStage}>
					<svg width="980" height="330" viewBox="0 0 980 330">
						<rect x="30" y="75" width="275" height="175" rx="22" fill={SLATE_CARD} stroke={GREEN} strokeWidth="4" />
						<text x="167" y="160" textAnchor="middle" fill={GREEN} fontFamily={numberFont.fontFamily} fontSize="34" fontWeight="700">
							STILL GROUNDED
						</text>

						<text x="342" y="176" fill={yellow} fontFamily={numberFont.fontFamily} fontSize="48" fontWeight="700">
							→
						</text>

						<rect x="410" y="55" width="540" height="215" rx="24" fill={SLATE_CARD} stroke={cyan} strokeWidth="4" />
						<path d={`M 455 ${122 + waveShift * 0.35} Q 585 ${80 - waveShift * 0.4} 715 122 T 905 122`} fill="none" stroke={cyan} strokeWidth="8" strokeLinecap="round" />
						<path d={`M 455 ${176 - waveShift * 0.35} Q 585 ${218 + waveShift * 0.4} 715 176 T 905 176`} fill="none" stroke={yellow} strokeWidth="8" strokeLinecap="round" />
						<text x="680" y="240" textAnchor="middle" fill={cyan} fontFamily={numberFont.fontFamily} fontSize="32" fontWeight="700">
							AIR & OCEANS SHIFT
						</text>
					</svg>
				</PanelCard>
			);
		}

		case 'scene-20': {
			// Real animated Coriolis top-down disk: spinning meridians + traveling projectile leaving curved track!
			const travel = (frame % 90) / 90;
			const diskRot = frame * 1.8;
			const projY = 48 + travel * 208;
			const curvedX = 185 + Math.sin(travel * Math.PI * 0.5) * 62;

			return (
				<PanelCard openStage={isOpenStage}>
					<svg width="980" height="350" viewBox="0 0 980 350">
						<g transform="translate(185, 170)">
							<circle cx="0" cy="0" r="142" fill="#1D4ED8" stroke={cyan} strokeWidth="5" />
							<g transform={`rotate(${diskRot})`}>
								<line x1="-140" y1="0" x2="140" y2="0" stroke="rgba(248,250,252,0.28)" strokeWidth="3" />
								<line x1="0" y1="-140" x2="0" y2="140" stroke="rgba(248,250,252,0.28)" strokeWidth="3" />
								<ellipse cx="-44" cy="-36" rx="34" ry="22" fill={GREEN} opacity="0.85" />
								<ellipse cx="48" cy="40" rx="38" ry="24" fill={GREEN} opacity="0.85" />
							</g>
							{/* Rotation direction indicator around rim */}
							<path d="M -98 -116 A 152 152 0 0 1 98 -116" fill="none" stroke={cyan} strokeWidth="4" strokeLinecap="round" />
							<polygon points="108,-108 88,-112 98,-128" fill={cyan} />
						</g>

						{/* Straight space trajectory */}
						<line x1="185" y1="48" x2="185" y2="275" stroke={white} strokeWidth="4" strokeDasharray="8 8" />
						<circle cx="185" cy={projY} r="9" fill={white} />

						{/* Apparant curved ground path */}
						<path d="M 185 48 Q 252 162 246 276" fill="none" stroke={yellow} strokeWidth="6.5" strokeLinecap="round" />
						<circle cx={curvedX} cy={projY} r="13" fill={yellow} stroke={navy} strokeWidth="3" />

						<g transform="translate(380, 100)">
							<text x="0" y="34" fill={white} fontFamily={numberFont.fontFamily} fontSize="34" fontWeight="700">
								--- STRAIGHT IN SPACE
							</text>
							<text x="0" y="106" fill={yellow} fontFamily={numberFont.fontFamily} fontSize="34" fontWeight="700">
								— CURVES ON SPINNING EARTH
							</text>
							<text x="0" y="176" fill={cyan} fontFamily={numberFont.fontFamily} fontSize="32" fontWeight="700">
								CORIOLIS EFFECT
							</text>
						</g>
					</svg>
				</PanelCard>
			);
		}

		case 'scene-21': {
			return (
				<SplitCards
					leftTitle={scene.visualConfig.leftLabel ?? 'TODAY'}
					rightTitle={scene.visualConfig.rightLabel ?? 'FASTER EARTH'}
					leftAccent={white}
					rightAccent={cyan}
					leftContent={
						<svg width="450" height="270" viewBox="0 0 450 270">
							<StylizedGlobe cx={225} cy={118} r={86} spinPx={frame * 2} idSuffix="s21l" ringColor={white} />
							<path d="M 185 75 Q 220 95 235 120" fill="none" stroke={yellow} strokeWidth="6" strokeLinecap="round" />
							<text x="225" y="248" textAnchor="middle" fill={white} fontFamily={numberFont.fontFamily} fontSize="28" fontWeight="700">
								NORMAL WINDS
							</text>
						</svg>
					}
					rightContent={
						<svg width="450" height="270" viewBox="0 0 450 270">
							<StylizedGlobe cx={225} cy={118} r={86} spinPx={frame * 6} idSuffix="s21r" ringColor={cyan} />
							<path d="M 170 70 Q 240 75 280 125" fill="none" stroke={yellow} strokeWidth="7" strokeLinecap="round" />
							<path d="M 170 162 Q 240 158 280 110" fill="none" stroke={cyan} strokeWidth="7" strokeLinecap="round" />
							<text x="225" y="248" textAnchor="middle" fill={cyan} fontFamily={numberFont.fontFamily} fontSize="28" fontWeight="700">
								STRONGER CURVE
							</text>
						</svg>
					}
				/>
			);
		}

		case 'scene-22': {
			const noFrame = getKeywordFrame({captions, keywords: ['no.', 'no'], fps, fallbackFrame: 56});
			const factors = [
				{name: 'HEAT', kw: ['heat']},
				{name: 'MOISTURE', kw: ['moisture']},
				{name: 'PRESSURE', kw: ['pressure']},
				{name: 'FLOW', kw: ['interacting', 'conditions']},
			];
			const stamp = spring({frame: Math.max(0, frame - noFrame), fps, config: {damping: 11, stiffness: 250}});
			return (
				<PanelCard borderColor={coral}>
					<div style={{display: 'flex', alignItems: 'center', gap: 24}}>
						<svg width="108" height="108" viewBox="0 0 100 100">
							<g transform={`translate(50, 50) rotate(${frame * 5})`}>
								<path d="M 0 -38 A 38 38 0 0 1 38 0" fill="none" stroke={coral} strokeWidth="7" strokeLinecap="round" />
								<path d="M 0 38 A 38 38 0 0 1 -38 0" fill="none" stroke={coral} strokeWidth="7" strokeLinecap="round" />
								<circle cx="0" cy="0" r="10" fill={yellow} />
							</g>
						</svg>
						<div
							style={{
								fontFamily: numberFont.fontFamily,
								fontSize: 40,
								fontWeight: 700,
								color: coral,
								opacity: frame >= noFrame ? 1 : 0.35,
								scale: String(frame >= noFrame ? interpolate(stamp, [0, 1], [1.24, 1]) : 1),
							}}
						>
							✕ NOT 2× HURRICANES
						</div>
					</div>
					<div style={{display: 'flex', gap: 18, width: '100%', paddingTop: 10}}>
						{factors.map((f) => {
							const fFrame = getKeywordFrame({captions, keywords: f.kw, fps, fallbackFrame: 95});
							const active = frame >= fFrame;
							return (
								<div
									key={f.name}
									style={{
										flex: 1,
										backgroundColor: active ? 'rgba(34, 211, 238, 0.16)' : '#0F172A',
										border: `3px solid ${active ? yellow : cyan}`,
										borderRadius: 18,
										padding: '20px 10px',
										textAlign: 'center',
										fontFamily: numberFont.fontFamily,
										fontSize: 30,
										fontWeight: 700,
										color: active ? yellow : cyan,
									}}
								>
									{f.name}
								</div>
							);
						})}
					</div>
				</PanelCard>
			);
		}

		case 'scene-23': {
			return (
				<PanelCard>
					<div style={{width: '100%', display: 'flex', alignItems: 'center', gap: 36}}>
						<svg width="360" height="270" viewBox="0 0 360 270">
							<rect x="24" y="24" width="312" height="216" rx="22" fill="#0F172A" stroke={cyan} strokeWidth="4" />
							<rect x="48" y="56" width="128" height="68" rx="14" fill="rgba(34, 211, 238, 0.35)" />
							<text x="112" y="100" textAnchor="middle" fill={cyan} fontFamily={numberFont.fontFamily} fontSize="30" fontWeight="700">
								WETTER?
							</text>
							<rect x="184" y="136" width="128" height="68" rx="14" fill="rgba(250, 204, 21, 0.3)" />
							<text x="248" y="180" textAnchor="middle" fill={yellow} fontFamily={numberFont.fontFamily} fontSize="30" fontWeight="700">
								DRIER?
							</text>
						</svg>
						<div style={{flex: 1, display: 'flex', flexDirection: 'column', gap: 16}}>
							<div style={{fontFamily: numberFont.fontFamily, fontSize: 40, fontWeight: 700, color: yellow}}>
								CLIMATE MODELS ?
							</div>
							<div style={{fontFamily: bodyFont.fontFamily, fontSize: 32, fontWeight: 700, color: white}}>
								Needs full simulations
							</div>
						</div>
					</div>
				</PanelCard>
			);
		}

		case 'scene-24': {
			const grow = interpolate(frame, [8, 90], [0.45, 1], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'});
			const pulse = ((Math.sin(frame * 0.22) + 1) * 0.5) * 8;
			return (
				<PanelCard>
					<svg width="980" height="330" viewBox="0 0 980 330">
						<g transform={`translate(220, 265) scale(${grow})`}>
							<line x1="0" y1="0" x2="0" y2="-135" stroke={GREEN} strokeWidth="10" strokeLinecap="round" />
							<ellipse cx="-32" cy="-65" rx="28" ry="12" fill={GREEN} transform="rotate(-28, -32, -65)" />
							<ellipse cx="32" cy="-82" rx="28" ry="12" fill={GREEN} transform="rotate(28, 32, -82)" />
							<circle cx="0" cy="-148" r={24 + pulse * 0.4} fill={yellow} />
							<circle cx="0" cy="-148" r="10" fill="#D97706" />
						</g>

						<g transform="translate(385, 62)">
							<text x="0" y="34" fill={GREEN} fontFamily={numberFont.fontFamily} fontSize="34" fontWeight="700">
								6H LIGHT / 6H DARK CYCLES
							</text>
							{Array.from({length: 4}).map((_, i) => (
								<rect key={i} x={i * 136} y="72" width="120" height="54" rx="12" fill={i % 2 === 0 ? yellow : '#0F172A'} stroke={i % 2 === 0 ? yellow : cyan} strokeWidth="3" />
							))}
							{Array.from({length: 4}).map((_, i) => (
								<text key={i} x={i * 136 + 60} y="108" textAnchor="middle" fill={i % 2 === 0 ? navy : cyan} fontFamily={numberFont.fontFamily} fontSize="24" fontWeight="700">
									{i % 2 === 0 ? '6H SUN' : '6H DARK'}
								</text>
							))}
							<text x="0" y="188" fill={white} fontFamily={numberFont.fontFamily} fontSize="30" fontWeight="700">
								GROWTH RHYTHMS SHIFT
							</text>
						</g>
					</svg>
				</PanelCard>
			);
		}

		case 'scene-25': {
			return (
				<SplitCards
					leftTitle={scene.visualConfig.leftLabel ?? 'DAWN SPECIES'}
					rightTitle={scene.visualConfig.rightLabel ?? 'NIGHT SPECIES'}
					leftAccent={yellow}
					rightAccent={cyan}
					leftContent={
						<svg width="390" height="250" viewBox="0 0 390 250">
							<g transform="translate(105, 118)">
								<ellipse cx="0" cy="0" rx="34" ry="22" fill={yellow} />
								<circle cx="28" cy="-14" r="16" fill={yellow} />
								<polygon points="42,-16 58,-10 42,-5" fill={coral} />
								<circle cx="32" cy="-16" r="3.5" fill={navy} />
							</g>
							<ClockFace cx={280} cy={112} r={70} angleDeg={frame * 6} strokeColor={coral} centerText="2× DAWN" />
						</svg>
					}
					rightContent={
						<svg width="390" height="250" viewBox="0 0 390 250">
							<g transform="translate(105, 118)">
								<ellipse cx="0" cy="6" rx="28" ry="38" fill={cyan} />
								<circle cx="0" cy="-26" r="22" fill={cyan} />
								<circle cx="-9" cy="-28" r="7" fill={white} />
								<circle cx="9" cy="-28" r="7" fill={white} />
								<circle cx="-9" cy="-28" r="3" fill={navy} />
								<circle cx="9" cy="-28" r="3" fill={navy} />
								<polygon points="-4,-21 4,-21 0,-14" fill={yellow} />
							</g>
							<ClockFace cx={280} cy={112} r={70} angleDeg={-frame * 5} strokeColor={coral} centerText="6H NIGHT" />
						</svg>
					}
				/>
			);
		}

		case 'scene-26': {
			const paths = [
				{name: 'OCEANS', status: '?', color: cyan},
				{name: 'FORESTS', status: '?', color: GREEN},
				{name: 'CROPS', status: '?', color: yellow},
			];
			return (
				<PanelCard>
					<div style={{fontFamily: numberFont.fontFamily, fontSize: 34, fontWeight: 700, color: white}}>
						ADAPTATION VARIES BY ECOSYSTEM
					</div>
					<div style={{display: 'flex', gap: 22, width: '100%'}}>
						{paths.map((p) => (
							<div
								key={p.name}
								style={{
									flex: 1,
									backgroundColor: '#0F172A',
									border: `3px solid ${p.color}`,
									borderRadius: 22,
									padding: '28px 18px',
									textAlign: 'center',
									display: 'flex',
									flexDirection: 'column',
									gap: 12,
								}}
							>
								<div style={{fontFamily: numberFont.fontFamily, fontSize: 34, fontWeight: 700, color: p.color}}>
									{p.name}
								</div>
								<div style={{fontFamily: numberFont.fontFamily, fontSize: 48, fontWeight: 700, color: white}}>
									{p.status}
								</div>
							</div>
						))}
					</div>
				</PanelCard>
			);
		}

		case 'scene-28': {
			return (
				<PanelCard>
					<div style={{display: 'flex', alignItems: 'center', gap: 48}}>
						<svg width="260" height="270" viewBox="0 0 260 270">
							<ClockFace cx={130} cy={120} r={96} angleDeg={frame * 2.5} strokeColor={yellow} centerText="SAME SECONDS" />
						</svg>
						<div style={{display: 'flex', flexDirection: 'column', gap: 16}}>
							<div style={{fontFamily: numberFont.fontFamily, fontSize: 40, fontWeight: 700, color: yellow}}>
								SAME 1-YEAR ORBIT
							</div>
							<div style={{fontFamily: numberFont.fontFamily, fontSize: 34, fontWeight: 700, color: white}}>
								BIRTHDAY UNCHANGED
							</div>
						</div>
					</div>
				</PanelCard>
			);
		}

		case 'scene-29': {
			return (
				<SplitCards
					leftTitle={scene.visualConfig.leftLabel ?? '24H SOCIAL CLOCK'}
					rightTitle={scene.visualConfig.rightLabel ?? '12H SOLAR CYCLE'}
					leftAccent={cyan}
					rightAccent={yellow}
					leftContent={
						<svg width="390" height="250" viewBox="0 0 390 250">
							<rect x="20" y="80" width="350" height="62" rx="14" fill={cyan} />
							<text x="195" y="122" textAnchor="middle" fill={navy} fontFamily={numberFont.fontFamily} fontSize="30" fontWeight="700">
								1 HUMAN DAY (24H)
							</text>
						</svg>
					}
					rightContent={
						<svg width="390" height="250" viewBox="0 0 390 250">
							<rect x="20" y="80" width="166" height="62" rx="14" fill={yellow} />
							<rect x="204" y="80" width="166" height="62" rx="14" fill={yellow} />
							<text x="103" y="122" textAnchor="middle" fill={navy} fontFamily={numberFont.fontFamily} fontSize="26" fontWeight="700">
								SUN #1
							</text>
							<text x="287" y="122" textAnchor="middle" fill={navy} fontFamily={numberFont.fontFamily} fontSize="26" fontWeight="700">
								SUN #2
							</text>
						</svg>
					}
				/>
			);
		}

		case 'scene-30': {
			const len = totalSceneFrames ?? 210;
			// Compact Subscribe overlay appears smoothly for the final ~1.8s (~54 frames)
			const ctaStart = Math.max(90, len - 54);
			const showEndcard = frame >= ctaStart;
			const endSpring = spring({
				frame: Math.max(0, frame - ctaStart),
				fps,
				config: {damping: 14, stiffness: 190},
			});

			return (
				<PanelCard height={440} openStage>
					<div style={{width: '100%', display: 'flex', gap: 28, alignItems: 'center'}}>
						<div style={{flex: 1, display: 'flex', flexDirection: 'column', gap: 18}}>
							<div
								style={{
									backgroundColor: SLATE_CARD,
									border: `3.5px solid ${yellow}`,
									borderRadius: 22,
									padding: '20px 26px',
									fontFamily: numberFont.fontFamily,
									fontSize: 34,
									fontWeight: 700,
									color: yellow,
								}}
							>
								☀ {scene.visualConfig.leftLabel ?? 'FOLLOW THE SUN'}
							</div>
							<div
								style={{
									backgroundColor: SLATE_CARD,
									border: `3.5px solid ${cyan}`,
									borderRadius: 22,
									padding: '20px 26px',
									fontFamily: numberFont.fontFamily,
									fontSize: 34,
									fontWeight: 700,
									color: cyan,
								}}
							>
								⏱ {scene.visualConfig.rightLabel ?? 'FOLLOW YOUR BODY'}
							</div>
						</div>

						{showEndcard ? (
							<div
								style={{
									flex: 1.15,
									backgroundColor: SLATE_CARD,
									border: '3px solid rgba(34, 211, 238, 0.5)',
									borderRadius: 28,
									padding: '24px 22px',
									display: 'flex',
									flexDirection: 'column',
									alignItems: 'center',
									gap: 12,
									opacity: endSpring,
									scale: String(interpolate(endSpring, [0, 1], [0.9, 1])),
								}}
							>
								<div style={{fontFamily: headlineFont.fontFamily, fontSize: 64, color: white, lineHeight: 1}}>
									WHAT HAPPENS <span style={{color: cyan}}>IF</span>
								</div>
								<div style={{fontFamily: bodyFont.fontFamily, fontSize: 28, fontWeight: 700, color: '#E2E8F0'}}>
									{brandConfig.tagline}
								</div>
								<div
									style={{
										backgroundColor: yellow,
										color: navy,
										fontFamily: numberFont.fontFamily,
										fontSize: 32,
										fontWeight: 700,
										padding: '10px 32px',
										borderRadius: 999,
									}}
								>
									SUBSCRIBE
								</div>
							</div>
						) : null}
					</div>
				</PanelCard>
			);
		}

		default:
			return (
				<PanelCard>
					<div style={{fontFamily: bodyFont.fontFamily, fontSize: 38, fontWeight: 600, color: white, textAlign: 'center'}}>
						{scene.visualConfig.customVisualIdea ?? scene.headline}
					</div>
				</PanelCard>
			);
	}
};
