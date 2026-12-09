import {Audio, Video} from '@remotion/media';
import React from 'react';
import {AbsoluteFill, Img, interpolate, Sequence, staticFile, useCurrentFrame} from 'remotion';
import {FONT_CAPTION, FONT_TITLE} from './fonts';
import type {BeatData, EpisodeData, EpisodeProps} from './types';

const FPS = 30;
const BEAT_PAD_SEC = 0.35;
const FADE_FRAMES = 8;

const getBeatDurationFrames = (
	beat: BeatData,
	beatDurations: Record<string, number>,
	audioMode: EpisodeData['audioMode'],
): number => {
	if (audioMode === 'film-native') {
		const clipSec = beat.flowDurationSec ?? beatDurations[beat.id] ?? beat.durationSec;
		return Math.max(90, Math.round(clipSec * FPS));
	}
	const rawSec = beatDurations[beat.id] ?? beat.durationSec;
	return Math.max(90, Math.round((rawSec + BEAT_PAD_SEC) * FPS));
};

export const getTotalDurationFrames = (
	episode: EpisodeData,
	beatDurations: Record<string, number>,
): number => {
	return episode.beats.reduce(
		(sum, beat) => sum + getBeatDurationFrames(beat, beatDurations, episode.audioMode),
		0,
	);
};

const splitClauses = (text: string): readonly string[] => {
	const raw = text
		.split(/(?<=[.,!?;:])\s+/)
		.map((s) => s.trim())
		.filter(Boolean);
	const merged: string[] = [];
	for (const part of raw) {
		const words = part.split(/\s+/);
		if (words.length <= 11) {
			merged.push(part);
		} else {
			const mid = Math.ceil(words.length / 2);
			merged.push(words.slice(0, mid).join(' '));
			merged.push(words.slice(mid).join(' '));
		}
	}
	return merged.length > 0 ? merged : [text];
};

const BeatCaption: React.FC<{
	readonly speaker: string | null;
	readonly text: string;
	readonly durationInFrames: number;
}> = ({speaker, text, durationInFrames}) => {
	const frame = useCurrentFrame();
	const clauses = splitClauses(text);
	const totalChars = Math.max(1, clauses.reduce((s, c) => s + c.length, 0));
	let acc = 0;
	let active = clauses[clauses.length - 1] ?? text;
	const progress = Math.min(0.999, Math.max(0, frame / Math.max(1, durationInFrames - 8)));
	for (const c of clauses) {
		const next = acc + c.length / totalChars;
		if (progress <= next) {
			active = c;
			break;
		}
		acc = next;
	}

	const opacity = interpolate(frame, [0, 6, durationInFrames - 8, durationInFrames], [0, 1, 1, 0], {
		extrapolateLeft: 'clamp',
		extrapolateRight: 'clamp',
	});

	return (
		<div
			style={{
				position: 'absolute',
				left: 64,
				right: 64,
				bottom: 296,
				opacity,
				display: 'flex',
				flexDirection: 'column',
				alignItems: 'center',
				pointerEvents: 'none',
			}}
		>
			{speaker !== null ? (
				<div
					style={{
						fontFamily: FONT_CAPTION,
						fontSize: 28,
						fontWeight: 700,
						letterSpacing: '0.18em',
						textTransform: 'uppercase',
						color: '#F2CE7E',
						marginBottom: 8,
						textShadow: '0 2px 10px rgba(0, 0, 0, 0.95), 0 4px 18px rgba(0, 0, 0, 0.85)',
					}}
				>
					{speaker}
				</div>
			) : null}
			<div
				style={{
					fontFamily: FONT_CAPTION,
					fontSize: 48,
					fontWeight: 600,
					lineHeight: 1.36,
					color: '#FFFDF8',
					textAlign: 'center',
					padding: '4px 14px',
					textShadow:
						'0 2px 6px rgba(0, 0, 0, 0.98), 0 6px 22px rgba(0, 0, 0, 0.92), 0 12px 36px rgba(0, 0, 0, 0.78)',
					maxWidth: 940,
				}}
			>
				{active}
			</div>
		</div>
	);
};

const SceneVisual: React.FC<{
	readonly beat: BeatData;
	readonly durationInFrames: number;
	readonly isFirst: boolean;
	readonly isLast: boolean;
	readonly audioMode: EpisodeData['audioMode'];
}> = ({beat, durationInFrames, isFirst, isLast, audioMode}) => {
	const frame = useCurrentFrame();
	const progress = Math.min(1, Math.max(0, frame / Math.max(1, durationInFrames - 1)));
	const fadeIn = isFirst ? 1 : interpolate(frame, [0, FADE_FRAMES], [0, 1], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'});
	const fadeOut = isLast
		? interpolate(frame, [durationInFrames - 16, durationInFrames], [1, 0], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'})
		: interpolate(frame, [durationInFrames - FADE_FRAMES, durationInFrames], [1, 0], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'});
	const opacity = Math.min(fadeIn, fadeOut);

	const scale =
		beat.zoomMode === 'zoom-out'
			? interpolate(progress, [0, 1], [1.09, 1.01])
			: interpolate(progress, [0, 1], [1.01, 1.09]);
	const translateX =
		beat.zoomMode === 'pan-left'
			? interpolate(progress, [0, 1], [22, -22])
			: beat.zoomMode === 'pan-right'
				? interpolate(progress, [0, 1], [-22, 22])
				: 0;

	if (beat.flowVideo !== null) {
		const isNativeFilm = audioMode === 'film-native';
		const targetSec = durationInFrames / FPS;
		const clipSec = beat.flowDurationSec ?? 8.0;
		const rate = isNativeFilm
			? 1
			: clipSec > 0.2 && targetSec > clipSec - 0.06
				? Math.max(0.78, (clipSec - 0.06) / targetSec)
				: 1;
		const videoScale = isNativeFilm
			? 1
			: beat.zoomMode === 'zoom-out'
				? interpolate(progress, [0, 1], [1.18, 1.14])
				: interpolate(progress, [0, 1], [1.14, 1.18]);
		const clipVolume = (f: number) => {
			if (!isNativeFilm) return 0;
			const fadeInVol = isFirst ? 1 : interpolate(f, [0, 6], [0, 1], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'});
			const fadeOutVol = interpolate(
				f,
				[Math.max(6, durationInFrames - 8), durationInFrames],
				[1, 0],
				{extrapolateLeft: 'clamp', extrapolateRight: 'clamp'},
			);
			return Math.min(fadeInVol, fadeOutVol);
		};
		return (
			<AbsoluteFill style={{opacity, overflow: 'hidden', backgroundColor: '#0B0908'}}>
				<Video
					src={staticFile(beat.flowVideo)}
					muted={!isNativeFilm}
					volume={clipVolume}
					playbackRate={rate}
					objectFit="cover"
					style={{
						width: '100%',
						height: '100%',
						transformOrigin: '50% 50%',
						transform: videoScale === 1 ? undefined : `scale(${videoScale})`,
					}}
				/>
			</AbsoluteFill>
		);
	}

	return (
		<AbsoluteFill style={{opacity, overflow: 'hidden', backgroundColor: '#0B0908'}}>
			{beat.shotImage !== null ? (
				<Img
					src={staticFile(beat.shotImage)}
					style={{
						width: '100%',
						height: '100%',
						objectFit: 'cover',
						transform: `scale(${scale}) translateX(${translateX}px)`,
					}}
				/>
			) : null}
		</AbsoluteFill>
	);
};

export const EpisodeReels: React.FC<EpisodeProps> = ({
	episodeSlug,
	episode,
	beatDurations,
	enableVoice,
}) => {
	const frame = useCurrentFrame();
	let cursor = 0;
	const timeline = episode.beats.map((beat, idx) => {
		const durationInFrames = getBeatDurationFrames(beat, beatDurations, episode.audioMode);
		const from = cursor;
		cursor += durationInFrames;
		return {beat, idx, from, durationInFrames};
	});
	const totalFrames = cursor;

	const headerOpacity = interpolate(frame, [0, 14, 84, 108], [0, 1, 1, 0], {
		extrapolateLeft: 'clamp',
		extrapolateRight: 'clamp',
	});
	const cliffOpacity = interpolate(
		frame,
		[totalFrames - 96, totalFrames - 76, totalFrames - 12, totalFrames],
		[0, 1, 1, 0],
		{extrapolateLeft: 'clamp', extrapolateRight: 'clamp'},
	);

	const isPureFilm = episode.audioMode === 'film-native';

	return (
		<AbsoluteFill style={{backgroundColor: '#0B0908'}}>
			{episode.ambientAudio !== null ? (
				<Audio
					src={staticFile(episode.ambientAudio)}
					loop
					volume={(f) => {
						const baseVol = isPureFilm ? 0.16 : 0.16;
						const fadeIn = interpolate(f, [0, 24], [0, 1], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'});
						const fadeOut = interpolate(
							f,
							[Math.max(24, totalFrames - 45), totalFrames],
							[1, 0],
							{extrapolateLeft: 'clamp', extrapolateRight: 'clamp'},
						);
						return baseVol * Math.min(fadeIn, fadeOut);
					}}
				/>
			) : null}

			{timeline.map(({beat, idx, from, durationInFrames}) => {
				const subtitleText = isPureFilm ? null : beat.narration;
				const subtitleSpeaker = null;
				return (
					<Sequence key={beat.id} from={from} durationInFrames={durationInFrames}>
						<SceneVisual
							beat={beat}
							durationInFrames={durationInFrames}
							isFirst={idx === 0}
							isLast={idx === timeline.length - 1}
							audioMode={episode.audioMode}
						/>
						{!isPureFilm ? (
							<AbsoluteFill
								style={{
									pointerEvents: 'none',
									background:
										'linear-gradient(180deg, rgba(10,8,6,0.42) 0%, rgba(10,8,6,0) 20%, rgba(10,8,6,0) 64%, rgba(10,8,6,0.72) 100%)',
								}}
							/>
						) : null}
						{subtitleText !== null ? (
							<BeatCaption
								speaker={subtitleSpeaker}
								text={subtitleText}
								durationInFrames={durationInFrames}
							/>
						) : null}
						{episode.audioMode === 'narrated' && enableVoice ? (
							<Audio src={staticFile(`voiceover/${episodeSlug}/${beat.id}.mp3`)} volume={1} />
						) : null}
					</Sequence>
				);
			})}

			{!isPureFilm && headerOpacity > 0.01 ? (
				<div
					style={{
						position: 'absolute',
						top: 152,
						left: 56,
						right: 56,
						opacity: headerOpacity,
						display: 'flex',
						flexDirection: 'column',
						alignItems: 'center',
						textAlign: 'center',
						pointerEvents: 'none',
					}}
				>
					<div
						style={{
							display: 'flex',
							alignItems: 'center',
							gap: 20,
							marginBottom: 18,
						}}
					>
						<div
							style={{
								width: 64,
								height: 2,
								background:
									'linear-gradient(90deg, rgba(255, 217, 102, 0) 0%, rgba(255, 217, 102, 0.95) 100%)',
							}}
						/>
						<div
							style={{
								fontFamily: FONT_CAPTION,
								fontSize: 30,
								fontWeight: 800,
								letterSpacing: '0.22em',
								color: '#FFD966',
								textShadow: '0 2px 16px rgba(0, 0, 0, 0.96)',
							}}
						>
							{episode.coverTopLine}
						</div>
						<div
							style={{
								width: 64,
								height: 2,
								background:
									'linear-gradient(90deg, rgba(255, 217, 102, 0.95) 0%, rgba(255, 217, 102, 0) 100%)',
							}}
						/>
					</div>
					<div
						style={{
							fontFamily: FONT_TITLE,
							fontSize: 72,
							fontWeight: 900,
							lineHeight: 1.18,
							letterSpacing: '-0.005em',
							fontVariantNumeric: 'lining-nums',
							whiteSpace: 'pre-line',
							color: '#FFFFFF',
							textShadow: '0 4px 0 rgba(0,0,0,0.92), 0 10px 30px rgba(0,0,0,0.94)',
							padding: '0 16px',
						}}
					>
						{episode.coverMainLine}
					</div>
				</div>
			) : null}

			{!isPureFilm && episode.cliffhangerLabel !== null && cliffOpacity > 0.01 ? (
				<div
					style={{
						position: 'absolute',
						top: 170,
						left: 60,
						right: 60,
						opacity: cliffOpacity,
						display: 'flex',
						justifyContent: 'center',
						pointerEvents: 'none',
					}}
				>
					<div
						style={{
							fontFamily: FONT_CAPTION,
							fontSize: 30,
							fontWeight: 700,
							letterSpacing: '0.18em',
							color: '#F3CF7A',
							backgroundColor: 'rgba(10, 8, 6, 0.72)',
							borderTop: '1.5px solid rgba(235, 198, 116, 0.7)',
							borderBottom: '1.5px solid rgba(235, 198, 116, 0.7)',
							padding: '14px 36px',
							boxShadow: '0 10px 30px rgba(0,0,0,0.65)',
							textShadow: '0 2px 10px rgba(0,0,0,0.9)',
						}}
					>
						{episode.cliffhangerLabel}
					</div>
				</div>
			) : null}

			{!isPureFilm ? (
				<div
					style={{
						position: 'absolute',
						top: 66,
						left: 0,
						right: 0,
						textAlign: 'center',
						fontFamily: FONT_CAPTION,
						fontSize: 20,
						fontWeight: 600,
						letterSpacing: '0.32em',
						textTransform: 'uppercase',
						color: 'rgba(250, 240, 220, 0.62)',
						textShadow: '0 2px 12px rgba(0,0,0,0.9)',
						pointerEvents: 'none',
					}}
				>
					Chuyện Nhà Đèn Vàng
				</div>
			) : null}
		</AbsoluteFill>
	);
};
