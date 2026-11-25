import {type CalculateMetadataFunction, Composition, staticFile} from 'remotion';
import brandConfig from '../brand.config.json';
import {EpisodeVideo} from './EpisodeVideo';
import {REGISTERED_EPISODES} from './generated/episodes-registry';
import {getAudioDuration} from './get-audio-duration';
import {computeSceneFrames, getSceneTransitionSpec} from './timing-helpers';
import {type EpisodeData, type EpisodeProps, episodePropsSchema} from './types';

const FPS = brandConfig.fps;

const computeFallbackDurations = (episode: EpisodeData) => {
	const sceneDurations: Record<string, number> = {};
	const voiceDurations: Record<string, number> = {};
	let total = 0;

	episode.scenes.forEach((scene, index) => {
		const isLast = index === episode.scenes.length - 1;
		const vFrames = 140;
		const spec = getSceneTransitionSpec(episode.scenes, index);
		const sFrames = computeSceneFrames({
			voiceFrames: vFrames,
			transitionOutFrames: spec.frames,
			isLast,
		});
		voiceDurations[scene.id] = vFrames;
		sceneDurations[scene.id] = sFrames;
		total += sFrames - spec.frames;
	});

	return {sceneDurations, voiceDurations, total};
};

const calculateEpisodeMetadata: CalculateMetadataFunction<EpisodeProps> = async ({
	props,
}) => {
	const {episodeSlug, episode, enableVoice, voiceoverExt} = props;
	const dims =
		episode.aspectRatio === '16:9'
			? {width: brandConfig.long.width, height: brandConfig.long.height}
			: {width: brandConfig.short.width, height: brandConfig.short.height};

	if (!enableVoice) {
		const fb = computeFallbackDurations(episode);
		return {
			...dims,
			durationInFrames: fb.total,
			props: {
				...props,
				sceneDurations: fb.sceneDurations,
				voiceDurations: fb.voiceDurations,
			},
		};
	}

	try {
		const durationsSec = await Promise.all(
			episode.scenes.map((scene) =>
				getAudioDuration(
					staticFile(`voiceover/${episodeSlug}/${scene.id}.${voiceoverExt}`),
				),
			),
		);

		const sceneDurations: Record<string, number> = {};
		const voiceDurations: Record<string, number> = {};
		let total = 0;

		episode.scenes.forEach((scene, index) => {
			const isLast = index === episode.scenes.length - 1;
			const vFrames = Math.ceil(durationsSec[index] * FPS);
			const spec = getSceneTransitionSpec(episode.scenes, index);
			const sFrames = computeSceneFrames({
				voiceFrames: vFrames,
				transitionOutFrames: spec.frames,
				isLast,
			});
			voiceDurations[scene.id] = vFrames;
			sceneDurations[scene.id] = sFrames;
			total += sFrames - spec.frames;
		});

		return {
			...dims,
			durationInFrames: total,
			props: {
				...props,
				sceneDurations,
				voiceDurations,
			},
		};
	} catch {
		const fb = computeFallbackDurations(episode);
		return {
			...dims,
			durationInFrames: fb.total,
			props: {
				...props,
				sceneDurations: fb.sceneDurations,
				voiceDurations: fb.voiceDurations,
			},
		};
	}
};

export const RemotionRoot: React.FC = () => {
	return (
		<>
			{REGISTERED_EPISODES.map(({slug, compositionId, episode}) => {
				const fallback = computeFallbackDurations(episode);
				const dims =
					episode.aspectRatio === '16:9'
						? {width: brandConfig.long.width, height: brandConfig.long.height}
						: {width: brandConfig.short.width, height: brandConfig.short.height};

				return (
					<Composition
						key={compositionId}
						id={compositionId}
						component={EpisodeVideo}
						durationInFrames={fallback.total}
						fps={FPS}
						width={dims.width}
						height={dims.height}
						schema={episodePropsSchema}
						calculateMetadata={calculateEpisodeMetadata}
						defaultProps={{
							episodeSlug: slug,
							episode,
							enableVoice: true,
							enableSfx: true,
							debugMode: false,
							voiceoverExt: 'mp3',
							sceneDurations: fallback.sceneDurations,
							voiceDurations: fallback.voiceDurations,
						}}
					/>
				);
			})}
		</>
	);
};
