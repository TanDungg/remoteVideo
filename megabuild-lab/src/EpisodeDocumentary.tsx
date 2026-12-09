import {Audio, Video} from '@remotion/media';
import React from 'react';
import {AbsoluteFill, Img, interpolate, Series, spring, staticFile, useCurrentFrame, useVideoConfig} from 'remotion';
import {bodyFont, captionFont, metricFont} from './fonts';
import {EPISODE_CAPTIONS_BY_SLUG} from './generated/captions-index';
import type {BeatData, DiagramData, EpisodeProps} from './types';

const SFX_URLS: Record<string, string> = {
	whoosh: 'https://remotion.media/whoosh.wav',
	ding: 'https://remotion.media/ding.wav',
	'vine-boom': 'https://remotion.media/vine-boom.wav',
	'page-turn': 'https://remotion.media/page-turn.wav',
};

const BlueprintBackdrop: React.FC<{readonly frame: number}> = ({frame}) => {
	const shiftX = (frame * 0.4) % 80;
	return (
		<AbsoluteFill
			style={{
				background: 'radial-gradient(circle at 35% 30%, #102A4C 0%, #071226 55%, #030712 100%)',
			}}
		>
			<div
				style={{
					position: 'absolute',
					inset: -80,
					backgroundImage:
						'linear-gradient(rgba(14,165,233,0.12) 1px, transparent 1px), linear-gradient(90deg, rgba(14,165,233,0.12) 1px, transparent 1px)',
					backgroundSize: '80px 80px',
					transform: `translateX(${-shiftX}px)`,
				}}
			/>
		</AbsoluteFill>
	);
};

const DocBackdrop: React.FC<{
	readonly beat: BeatData;
	readonly beatFrame: number;
	readonly beatDurationInFrames: number;
	readonly beatIndex: number;
}> = ({beat, beatFrame, beatDurationInFrames, beatIndex}) => {
	const progress = Math.min(1, Math.max(0, beatFrame / Math.max(1, beatDurationInFrames - 1)));
	const panDir = beatIndex % 2 === 0 ? 1 : -1;
	const scale = interpolate(progress, [0, 1], [1.01, 1.07]);
	const translateX = interpolate(progress, [0, 1], [-18 * panDir, 18 * panDir]);

	if (beat.flowVideo !== null) {
		const targetSec = beatDurationInFrames / 30;
		const clipSec = beat.flowDurationSec ?? targetSec;
		const rate = clipSec > 0.2 && targetSec > clipSec - 0.04 ? Math.max(0.58, (clipSec - 0.04) / targetSec) : 1;
		return (
			<AbsoluteFill style={{overflow: 'hidden', backgroundColor: '#060B18'}}>
				<Video
					src={staticFile(beat.flowVideo)}
					muted
					loop
					playbackRate={rate}
					objectFit="cover"
					style={{width: '100%', height: '100%'}}
				/>
			</AbsoluteFill>
		);
	}

	if (beat.shotImage !== null) {
		return (
			<AbsoluteFill style={{overflow: 'hidden', backgroundColor: '#060B18'}}>
				<Img
					src={staticFile(beat.shotImage)}
					style={{
						width: '100%',
						height: '100%',
						objectFit: 'cover',
						transform: `scale(${scale}) translateX(${translateX}px)`,
					}}
				/>
			</AbsoluteFill>
		);
	}

	return <BlueprintBackdrop frame={beatFrame} />;
};

const ComparisonBarDiagram: React.FC<{
	readonly data: DiagramData;
	readonly frame: number;
	readonly fps: number;
}> = ({data, frame, fps}) => {
	const maxVal = Math.max(1, ...data.items.map((item) => item.value));
	const panelSpring = spring({frame, fps, config: {damping: 18, stiffness: 120}});
	const slideX = interpolate(panelSpring, [0, 1], [48, 0]);

	return (
		<div
			style={{
				position: 'absolute',
				right: 72,
				top: 140,
				width: 580,
				padding: '28px 32px',
				borderRadius: 20,
				background: 'rgba(6, 11, 24, 0.86)',
				border: '1px solid rgba(14, 165, 233, 0.42)',
				boxShadow: '0 24px 60px rgba(0, 0, 0, 0.55)',
				backdropFilter: 'blur(12px)',
				opacity: panelSpring,
				transform: `translateX(${slideX}px)`,
			}}
		>
			<div
				style={{
					fontFamily: metricFont.fontFamily,
					fontSize: 22,
					letterSpacing: '0.08em',
					textTransform: 'uppercase',
					color: '#38BDF8',
					marginBottom: 20,
				}}
			>
				{data.title}
			</div>
			<div style={{display: 'flex', flexDirection: 'column', gap: 16}}>
				{data.items.map((item, idx) => {
					const barSpring = spring({frame: Math.max(0, frame - idx * 5), fps, config: {damping: 16, stiffness: 110}});
					const pct = Math.min(100, Math.max(4, (item.value / maxVal) * 100 * barSpring));
					return (
						<div key={item.label} style={{display: 'flex', flexDirection: 'column', gap: 6}}>
							<div style={{display: 'flex', justifyContent: 'space-between', alignItems: 'baseline'}}>
								<span style={{fontFamily: bodyFont.fontFamily, fontSize: 20, fontWeight: 700, color: '#F8FAFC'}}>
									{item.label}
								</span>
								<span
									style={{
										fontFamily: metricFont.fontFamily,
										fontSize: 22,
										color: item.highlight ? '#FACC15' : '#94A3B8',
									}}
								>
									{item.value.toLocaleString('en-US')} {item.unit}
								</span>
							</div>
							<div style={{height: 14, borderRadius: 999, backgroundColor: 'rgba(148, 163, 184, 0.2)', overflow: 'hidden'}}>
								<div
									style={{
										width: `${pct}%`,
										height: '100%',
										borderRadius: 999,
										background: item.highlight
											? 'linear-gradient(90deg, #F59E0B 0%, #FACC15 100%)'
											: 'linear-gradient(90deg, #0284C7 0%, #38BDF8 100%)',
									}}
								/>
							</div>
						</div>
					);
				})}
			</div>
		</div>
	);
};

const PressureDepthDiagram: React.FC<{
	readonly data: DiagramData;
	readonly frame: number;
	readonly fps: number;
}> = ({data, frame, fps}) => {
	const panelSpring = spring({frame, fps, config: {damping: 18, stiffness: 120}});
	const slideX = interpolate(panelSpring, [0, 1], [48, 0]);

	return (
		<div
			style={{
				position: 'absolute',
				right: 72,
				top: 140,
				width: 540,
				padding: '28px 32px',
				borderRadius: 20,
				background: 'rgba(6, 11, 24, 0.88)',
				border: '1px solid rgba(239, 68, 68, 0.48)',
				boxShadow: '0 24px 60px rgba(0, 0, 0, 0.55)',
				backdropFilter: 'blur(12px)',
				opacity: panelSpring,
				transform: `translateX(${slideX}px)`,
			}}
		>
			<div
				style={{
					fontFamily: metricFont.fontFamily,
					fontSize: 22,
					letterSpacing: '0.08em',
					textTransform: 'uppercase',
					color: '#F87171',
					marginBottom: 18,
				}}
			>
				{data.title}
			</div>
			<div style={{display: 'flex', flexDirection: 'column', gap: 14}}>
				{data.items.map((item, idx) => {
					const stepSpring = spring({frame: Math.max(0, frame - idx * 6), fps, config: {damping: 15, stiffness: 115}});
					return (
						<div
							key={item.label}
							style={{
								display: 'flex',
								justifyContent: 'space-between',
								alignItems: 'center',
								padding: '12px 16px',
								borderRadius: 12,
								background: item.highlight ? 'rgba(239, 68, 68, 0.22)' : 'rgba(15, 23, 42, 0.85)',
								border: item.highlight ? '1px solid #EF4444' : '1px solid rgba(56, 189, 248, 0.25)',
								opacity: stepSpring,
							}}
						>
							<span style={{fontFamily: bodyFont.fontFamily, fontSize: 20, fontWeight: 700, color: '#F1F5F9'}}>
								{item.label}
							</span>
							<span
								style={{
									fontFamily: metricFont.fontFamily,
									fontSize: 24,
									color: item.highlight ? '#FACC15' : '#38BDF8',
								}}
							>
								{item.value.toLocaleString('en-US')} {item.unit}
							</span>
						</div>
					);
				})}
			</div>
		</div>
	);
};

export const EpisodeDocumentary: React.FC<EpisodeProps> = ({
	episodeSlug,
	episode,
	voiceoverExt,
	beatDurations,
	enableVoice,
}) => {
	const frame = useCurrentFrame();
	const {fps} = useVideoConfig();
	const captionMap = EPISODE_CAPTIONS_BY_SLUG[episodeSlug] ?? {};
	const beatFrames = episode.beats.map((b) => Math.max(90, Math.round(((beatDurations[b.id] ?? b.durationSec) + 0.35) * fps)));

	let cursor = 0;
	let activeBeatIdx = episode.beats.length - 1;
	let activeBeatStart = 0;
	for (let i = 0; i < episode.beats.length; i++) {
		if (frame < cursor + beatFrames[i]) {
			activeBeatIdx = i;
			activeBeatStart = cursor;
			break;
		}
		cursor += beatFrames[i];
	}

	const activeBeat = episode.beats[activeBeatIdx];
	const activeBeatFrame = Math.max(0, frame - activeBeatStart);
	const activeBeatMs = (activeBeatFrame / fps) * 1000;
	const activeCaptions = captionMap[activeBeat.id] ?? [];
	const diagramType = activeBeat.diagramType ?? 'none';
	const diagramData = activeBeat.diagramData ?? null;
	const chapterTitle = activeBeat.chapterTitle ?? null;
	const statBadge = activeBeat.statBadge ?? null;

	const hudSpring = spring({frame: activeBeatFrame, fps, config: {damping: 18, stiffness: 120}});
	const totalFrames = beatFrames.reduce((sum, f) => sum + f, 0);
	const overallProgress = Math.min(1, Math.max(0, frame / Math.max(1, totalFrames - 1)));
	const activeWordIdx = activeCaptions.findIndex((c) => activeBeatMs >= c.startMs && activeBeatMs <= c.endMs);
	let displayWordIdx = activeWordIdx;
	if (displayWordIdx < 0 && activeCaptions.length > 0) {
		for (let i = activeCaptions.length - 1; i >= 0; i--) {
			if (activeBeatMs >= activeCaptions[i].startMs) {
				displayWordIdx = i;
				break;
			}
		}
		if (displayWordIdx < 0) displayWordIdx = 0;
	}
	const windowStart = Math.max(0, displayWordIdx - (displayWordIdx % 8));
	const visibleWords = activeCaptions.slice(windowStart, windowStart + 8);
	const fadeInOpacity = interpolate(activeBeatFrame, [0, 8], [0.25, 1], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'});

	return (
		<AbsoluteFill style={{backgroundColor: '#060B18'}}>
			<AbsoluteFill style={{opacity: fadeInOpacity}}>
				<Series>
					{episode.beats.map((beat, idx) => (
						<Series.Sequence key={`doc-bg-${beat.id}`} durationInFrames={beatFrames[idx]}>
							<DocBackdrop
								beat={beat}
								beatFrame={idx === activeBeatIdx ? activeBeatFrame : 0}
								beatDurationInFrames={beatFrames[idx]}
								beatIndex={idx}
							/>
						</Series.Sequence>
					))}
				</Series>
			</AbsoluteFill>

			<AbsoluteFill
				style={{
					pointerEvents: 'none',
					background:
						'linear-gradient(180deg, rgba(6,11,24,0.34) 0%, rgba(6,11,24,0) 20%, rgba(6,11,24,0) 74%, rgba(6,11,24,0.72) 100%)',
				}}
			/>

			<div
				style={{
					position: 'absolute',
					top: 52,
					right: 68,
					padding: '10px 18px',
					borderRadius: 10,
					background: 'rgba(6, 11, 24, 0.56)',
					border: '1px solid rgba(255, 255, 255, 0.16)',
					fontFamily: metricFont.fontFamily,
					fontSize: 16,
					letterSpacing: '0.14em',
					color: 'rgba(248, 250, 252, 0.85)',
					textTransform: 'uppercase',
				}}
			>
				MEGABUILD LAB
			</div>

			{chapterTitle !== null ? (
				<div
					style={{
						position: 'absolute',
						top: 52,
						left: 68,
						display: 'flex',
						alignItems: 'center',
						gap: 16,
						padding: '12px 24px',
						borderRadius: 12,
						background: 'rgba(6, 11, 24, 0.82)',
						borderLeft: '6px solid #0EA5E9',
						boxShadow: '0 10px 30px rgba(0, 0, 0, 0.45)',
						opacity: hudSpring,
					}}
				>
					<span
						style={{
							fontFamily: metricFont.fontFamily,
							fontSize: 24,
							letterSpacing: '0.09em',
							textTransform: 'uppercase',
							color: '#F8FAFC',
						}}
					>
						{chapterTitle}
					</span>
				</div>
			) : null}

			{statBadge !== null ? (
				<div
					style={{
						position: 'absolute',
						left: 68,
						bottom: 164,
						padding: '18px 28px',
						borderRadius: 16,
						background: 'rgba(6, 11, 24, 0.86)',
						border: '1px solid rgba(250, 204, 21, 0.45)',
						boxShadow: '0 16px 40px rgba(0, 0, 0, 0.5)',
						opacity: hudSpring,
					}}
				>
					<div style={{fontFamily: captionFont.fontFamily, fontSize: 56, lineHeight: 1, color: '#FACC15'}}>
						{statBadge.value}
					</div>
					<div
						style={{
							fontFamily: bodyFont.fontFamily,
							fontSize: 18,
							fontWeight: 700,
							letterSpacing: '0.06em',
							textTransform: 'uppercase',
							color: '#E2E8F0',
							marginTop: 6,
						}}
					>
						{statBadge.label}
					</div>
				</div>
			) : null}

			{diagramType === 'comparison-bar' && diagramData !== null ? (
				<ComparisonBarDiagram data={diagramData} frame={activeBeatFrame} fps={fps} />
			) : null}

			{diagramType === 'pressure-depth' && diagramData !== null ? (
				<PressureDepthDiagram data={diagramData} frame={activeBeatFrame} fps={fps} />
			) : null}

			<div
				style={{
					position: 'absolute',
					left: 0,
					right: 0,
					bottom: 44,
					display: 'flex',
					justifyContent: 'center',
					padding: '0 120px',
					pointerEvents: 'none',
				}}
			>
				<div
					style={{
						padding: '12px 28px',
						borderRadius: 12,
						background: 'rgba(6, 11, 24, 0.78)',
						border: '1px solid rgba(255, 255, 255, 0.14)',
						maxWidth: 1500,
						textAlign: 'center',
					}}
				>
					{visibleWords.length > 0 ? (
						<span style={{fontFamily: bodyFont.fontFamily, fontSize: 32, fontWeight: 700, lineHeight: 1.35}}>
							{visibleWords.map((w, idx) => {
								const isCurrent = windowStart + idx === activeWordIdx;
								return (
									<span
										key={`${w.startMs}-${idx}`}
										style={{
											color: isCurrent ? '#FACC15' : '#F8FAFC',
											marginRight: 10,
										}}
									>
										{w.text}
									</span>
								);
							})}
						</span>
					) : (
						<span style={{fontFamily: bodyFont.fontFamily, fontSize: 30, fontWeight: 600, color: '#F8FAFC'}}>
							{activeBeat.narration}
						</span>
					)}
				</div>
			</div>

			<div
				style={{
					position: 'absolute',
					left: 0,
					right: 0,
					bottom: 0,
					height: 6,
					background: 'rgba(255, 255, 255, 0.14)',
				}}
			>
				<div
					style={{
						width: `${overallProgress * 100}%`,
						height: '100%',
						background: 'linear-gradient(90deg, #0EA5E9 0%, #FACC15 100%)',
					}}
				/>
			</div>

			{enableVoice ? (
				<Series>
					{episode.beats.map((beat, idx) => (
						<Series.Sequence key={`doc-vo-${beat.id}`} durationInFrames={beatFrames[idx]}>
							<Audio src={staticFile(`voiceover/${episodeSlug}/${beat.id}.${voiceoverExt}`)} />
							{beat.sfx !== 'none' && SFX_URLS[beat.sfx] ? <Audio src={SFX_URLS[beat.sfx]} volume={0.18} /> : null}
						</Series.Sequence>
					))}
				</Series>
			) : null}
		</AbsoluteFill>
	);
};
