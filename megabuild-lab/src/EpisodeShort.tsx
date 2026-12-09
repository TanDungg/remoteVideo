import {Audio, Video} from '@remotion/media';
import {ThreeCanvas} from '@remotion/three';
import React from 'react';
import {AbsoluteFill, Img, interpolate, Series, staticFile, useCurrentFrame, useVideoConfig} from 'remotion';
import {SkyscraperWorld} from './components/SkyscraperWorld';
import {WordCaptions} from './components/WordCaptions';
import {EPISODE_CAPTIONS_BY_SLUG} from './generated/captions-index';
import type {BeatData, EpisodeProps} from './types';

const SFX_URLS: Record<string, string> = {
	whoosh: 'https://remotion.media/whoosh.wav',
	ding: 'https://remotion.media/ding.wav',
	'vine-boom': 'https://remotion.media/vine-boom.wav',
	'page-turn': 'https://remotion.media/page-turn.wav',
};

const FlowMediaBackdrop: React.FC<{
	readonly beat: BeatData;
	readonly beatFrame: number;
	readonly beatDurationInFrames: number;
	readonly beatIndex: number;
}> = ({beat, beatFrame, beatDurationInFrames, beatIndex}) => {
	const progress = Math.min(1, Math.max(0, beatFrame / Math.max(1, beatDurationInFrames - 1)));
	const panDir = beatIndex % 2 === 0 ? 1 : -1;
	const scale = interpolate(progress, [0, 1], [1.02, 1.09]);
	const translateX = interpolate(progress, [0, 1], [-12 * panDir, 12 * panDir]);

	if (beat.flowVideo !== null) {
		const targetSec = beatDurationInFrames / 30;
		const clipSec = beat.flowDurationSec ?? targetSec;
		const rate = clipSec > 0.2 && targetSec > clipSec - 0.04 ? Math.max(0.82, (clipSec - 0.04) / targetSec) : 1;
		return (
			<AbsoluteFill style={{overflow: 'hidden', backgroundColor: '#0F172A'}}>
				<Video
					src={staticFile(beat.flowVideo)}
					muted
					playbackRate={rate}
					objectFit="cover"
					style={{width: '100%', height: '100%'}}
				/>
			</AbsoluteFill>
		);
	}

	if (beat.shotImage !== null) {
		return (
			<AbsoluteFill style={{overflow: 'hidden', backgroundColor: '#0F172A'}}>
				<Img
					src={staticFile(beat.shotImage)}
					style={{
						width: '100%',
						height: '100%',
						objectFit: 'cover',
						transform: `scale(${scale}) translateX(${translateX}px)`,
					}}
				/>
				<div
					style={{
						position: 'absolute',
						inset: 0,
						background:
							'linear-gradient(180deg, rgba(2,6,23,0.38) 0%, rgba(2,6,23,0) 22%, rgba(2,6,23,0) 68%, rgba(2,6,23,0.52) 100%)',
					}}
				/>
			</AbsoluteFill>
		);
	}

	return null;
};

export const EpisodeShort: React.FC<EpisodeProps> = ({episodeSlug, episode, voiceoverExt, beatDurations, enableVoice}) => {
	const frame = useCurrentFrame();
	const {fps, width, height} = useVideoConfig();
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
	const activeBeatDuration = beatFrames[activeBeatIdx];
	const activeCaptions = captionMap[activeBeat.id] ?? [];
	const useFlowMedia = episode.renderMode === 'flow' || activeBeat.flowVideo !== null || activeBeat.shotImage !== null;

	return (
		<AbsoluteFill style={{backgroundColor: useFlowMedia ? '#0F172A' : '#38BDF8'}}>
			{useFlowMedia ? (
				<Series>
					{episode.beats.map((beat, idx) => (
						<Series.Sequence key={`bg-${beat.id}`} durationInFrames={beatFrames[idx]}>
							<FlowMediaBackdrop
								beat={beat}
								beatFrame={idx === activeBeatIdx ? activeBeatFrame : 0}
								beatDurationInFrames={beatFrames[idx]}
								beatIndex={idx}
							/>
						</Series.Sequence>
					))}
				</Series>
			) : (
				<ThreeCanvas
					width={width}
					height={height}
					camera={{position: [0, 3.8, 20.5], fov: 44, near: 0.1, far: 200}}
					shadows
					style={{position: 'absolute', inset: 0}}
				>
					<SkyscraperWorld
						sceneMode={activeBeat.sceneMode}
						beatFrame={activeBeatFrame}
						beatDurationInFrames={activeBeatDuration}
						totalFrame={frame}
						fps={fps}
					/>
				</ThreeCanvas>
			)}

			<WordCaptions captions={activeCaptions} currentMs={(activeBeatFrame / fps) * 1000} />

			<Series>
				{episode.beats.map((beat, idx) => (
					<Series.Sequence key={beat.id} durationInFrames={beatFrames[idx]}>
						{enableVoice ? <Audio src={staticFile(`voiceover/${episodeSlug}/${beat.id}.${voiceoverExt}`)} volume={1} /> : null}
						{beat.sfx !== 'none' && SFX_URLS[beat.sfx] ? <Audio src={SFX_URLS[beat.sfx]} volume={0.32} /> : null}
					</Series.Sequence>
				))}
			</Series>
		</AbsoluteFill>
	);
};
