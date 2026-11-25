import React from 'react';
import {AbsoluteFill, spring} from 'remotion';
import {bodyFont, metricFont} from '../fonts';
import type {BeatData} from '../types';

type CalloutHUDProps = {
	readonly beat: BeatData;
	readonly beatFrame: number;
	readonly fps: number;
	readonly globalProgress: number;
};

const pillColors = {
	dark: {bg: 'rgba(15, 23, 42, 0.90)', fg: '#FFFFFF', border: 'rgba(255, 255, 255, 0.35)'},
	highlight: {bg: '#FACC15', fg: '#0F172A', border: '#FEF08A'},
	alert: {bg: '#DC2626', fg: '#FFFFFF', border: '#FCA5A5'},
} as const;

export const CalloutHUD: React.FC<CalloutHUDProps> = ({beat, beatFrame, fps, globalProgress}) => {
	const termScale = spring({frame: Math.max(0, beatFrame - 8), fps, config: {damping: 12}});

	return (
		<AbsoluteFill style={{pointerEvents: 'none'}}>
			{/* Top progress bar */}
			<div style={{position: 'absolute', top: 0, left: 0, width: '100%', height: 8, backgroundColor: 'rgba(15,23,42,0.35)'}}>
				<div style={{width: `${Math.round(globalProgress * 1000) / 10}%`, height: '100%', backgroundColor: '#FACC15'}} />
			</div>

			{/* Top series badge */}
			<div
				style={{
					position: 'absolute',
					top: 64,
					left: '50%',
					transform: 'translateX(-50%)',
					padding: '10px 24px',
					borderRadius: 999,
					backgroundColor: 'rgba(15, 23, 42, 0.88)',
					border: '2px solid rgba(255, 255, 255, 0.25)',
					color: '#F8FAFC',
					fontFamily: metricFont.fontFamily,
					fontSize: 20,
					letterSpacing: 1.4,
					textTransform: 'uppercase',
					whiteSpace: 'nowrap',
				}}
			>
				YOU JUST INVENTED · {beat.label}
			</div>

			{/* Engineering discovery banner */}
			{beat.inventionTerm !== null ? (
				<div
					style={{
						position: 'absolute',
						top: 136,
						left: '50%',
						transform: `translateX(-50%) scale(${0.7 + 0.3 * termScale})`,
						opacity: termScale,
						padding: '14px 32px',
						borderRadius: 18,
						backgroundColor: '#FACC15',
						border: '4px solid #0F172A',
						boxShadow: '0 10px 28px rgba(0, 0, 0, 0.35)',
						color: '#0F172A',
						fontFamily: metricFont.fontFamily,
						fontSize: 34,
						fontWeight: 700,
						textTransform: 'uppercase',
						whiteSpace: 'nowrap',
					}}
				>
					{beat.inventionTerm}
				</div>
			) : null}

			{/* SVG pointer lines & dashed measurement dimension line */}
			<svg viewBox="0 0 1080 1920" style={{position: 'absolute', inset: 0, width: '100%', height: '100%'}}>
				{beat.calloutPills.map((pill, idx) => {
					if (pill.targetXPct === null || pill.targetYPct === null) return null;
					const lineAppear = spring({frame: Math.max(0, beatFrame - idx * 6), fps, config: {damping: 14}});
					const x1 = pill.xPct * 10.8;
					const y1 = pill.yPct * 19.2;
					const x2 = pill.targetXPct * 10.8;
					const y2 = pill.targetYPct * 19.2;
					return (
						<g key={idx} opacity={lineAppear}>
							<line x1={x1} y1={y1} x2={x2} y2={y2} stroke="#FFFFFF" strokeWidth={5} strokeLinecap="round" />
							<circle cx={x2} cy={y2} r={11} fill="#FACC15" stroke="#0F172A" strokeWidth={4} />
						</g>
					);
				})}
				{beat.measurementLine !== null ? (
					<g>
						<line
							x1={beat.measurementLine.x1Pct * 10.8}
							y1={beat.measurementLine.y1Pct * 19.2}
							x2={beat.measurementLine.x2Pct * 10.8}
							y2={beat.measurementLine.y2Pct * 19.2}
							stroke="#FACC15"
							strokeWidth={6}
							strokeDasharray="16 12"
						/>
						<circle cx={beat.measurementLine.x1Pct * 10.8} cy={beat.measurementLine.y1Pct * 19.2} r={9} fill="#FACC15" />
						<circle cx={beat.measurementLine.x2Pct * 10.8} cy={beat.measurementLine.y2Pct * 19.2} r={9} fill="#FACC15" />
					</g>
				) : null}
			</svg>

			{/* Floating label pills */}
			{beat.calloutPills.map((pill, idx) => {
				const pop = spring({frame: Math.max(0, beatFrame - idx * 6), fps, config: {damping: 12}});
				const col = pillColors[pill.tone];
				return (
					<div
						key={idx}
						style={{
							position: 'absolute',
							left: `${pill.xPct}%`,
							top: `${pill.yPct}%`,
							transform: `translate(-50%, -50%) scale(${0.65 + 0.35 * pop})`,
							opacity: pop,
							backgroundColor: col.bg,
							color: col.fg,
							border: `3px solid ${col.border}`,
							borderRadius: 16,
							padding: '10px 20px',
							fontFamily: bodyFont.fontFamily,
							fontWeight: 800,
							fontSize: 25,
							letterSpacing: 0.6,
							textTransform: 'uppercase',
							whiteSpace: 'nowrap',
							boxShadow: '0 8px 22px rgba(15, 23, 42, 0.42)',
						}}
					>
						{pill.text}
					</div>
				);
			})}

			{/* Measurement label badge */}
			{beat.measurementLine !== null ? (
				<div
					style={{
						position: 'absolute',
						left: `${(beat.measurementLine.x1Pct + beat.measurementLine.x2Pct) / 2}%`,
						top: `${(beat.measurementLine.y1Pct + beat.measurementLine.y2Pct) / 2}%`,
						transform: 'translate(-50%, -50%)',
						backgroundColor: '#0F172A',
						color: '#FACC15',
						border: '2px solid #FACC15',
						borderRadius: 10,
						padding: '6px 14px',
						fontFamily: metricFont.fontFamily,
						fontSize: 22,
						fontWeight: 700,
						whiteSpace: 'nowrap',
					}}
				>
					{beat.measurementLine.label}
				</div>
			) : null}
		</AbsoluteFill>
	);
};
