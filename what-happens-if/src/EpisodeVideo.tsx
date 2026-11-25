import {TransitionSeries, linearTiming} from '@remotion/transitions';
import {fade} from '@remotion/transitions/fade';
import {slide} from '@remotion/transitions/slide';
import type React from 'react';
import {Fragment} from 'react';
import {AbsoluteFill, interpolate, useCurrentFrame, useVideoConfig} from 'remotion';
import brandConfig from '../brand.config.json';
import {SceneRenderer} from './components/SceneRenderer';
import {getSceneTransitionSpec} from './timing-helpers';
import type {EpisodeProps} from './types';

const TopProgressBar: React.FC = () => {
	const frame = useCurrentFrame();
	const {durationInFrames} = useVideoConfig();

	const widthPercent = interpolate(
		frame,
		[0, Math.max(1, durationInFrames - 1)],
		[0, 100],
		{
			extrapolateLeft: 'clamp',
			extrapolateRight: 'clamp',
		},
	);

	return (
		<div
			style={{
				position: 'absolute',
				top: 0,
				left: 0,
				right: 0,
				height: 8,
				backgroundColor: 'rgba(248, 250, 252, 0.14)',
			}}
		>
			<div
				style={{
					height: '100%',
					width: `${widthPercent}%`,
					backgroundColor: brandConfig.colors.cyan,
				}}
			/>
		</div>
	);
};

export const EpisodeVideo: React.FC<EpisodeProps> = ({
	episodeSlug,
	episode,
	enableVoice,
	enableSfx,
	debugMode,
	voiceoverExt,
	sceneDurations,
	voiceDurations,
}) => {
	const isShort = episode.aspectRatio === '9:16';

	return (
		<AbsoluteFill style={{backgroundColor: brandConfig.colors.navy}}>
			<TransitionSeries>
				{episode.scenes.map((scene, index) => {
					const duration = sceneDurations[scene.id] ?? 120;
					const voiceFrames = voiceDurations[scene.id] ?? 95;
					const transitionSpec = getSceneTransitionSpec(episode.scenes, index);

					return (
						<Fragment key={scene.id}>
							<TransitionSeries.Sequence
								name={debugMode ? `${scene.id} · ${scene.chapter}` : scene.chapter}
								durationInFrames={duration}
							>
								<SceneRenderer
									scene={scene}
									sceneIndex={index}
									sceneFrames={duration}
									episodeSlug={episodeSlug}
									isShort={isShort}
									voiceFrames={voiceFrames}
									enableVoice={enableVoice}
									enableSfx={enableSfx}
									debugMode={debugMode}
									voiceoverExt={voiceoverExt}
									isLastScene={index === episode.scenes.length - 1}
								/>
							</TransitionSeries.Sequence>
							{transitionSpec.frames > 0 ? (
								transitionSpec.kind === 'slide-left' ? (
									<TransitionSeries.Transition
										presentation={slide({direction: 'from-right'})}
										timing={linearTiming({durationInFrames: transitionSpec.frames})}
									/>
								) : transitionSpec.kind === 'slide-up' ? (
									<TransitionSeries.Transition
										presentation={slide({direction: 'from-bottom'})}
										timing={linearTiming({durationInFrames: transitionSpec.frames})}
									/>
								) : (
									<TransitionSeries.Transition
										presentation={fade()}
										timing={linearTiming({durationInFrames: transitionSpec.frames})}
									/>
								)
							) : null}
						</Fragment>
					);
				})}
			</TransitionSeries>

			<TopProgressBar />
		</AbsoluteFill>
	);
};
