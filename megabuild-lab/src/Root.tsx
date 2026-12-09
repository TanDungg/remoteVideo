import React from 'react';
import {Composition} from 'remotion';
import {EpisodeDocumentary} from './EpisodeDocumentary';
import {EpisodeShort} from './EpisodeShort';
import {REGISTERED_EPISODES} from './generated/episodes-registry';
import {episodePropsSchema} from './types';

export const RemotionRoot: React.FC = () => {
	return (
		<>
			{REGISTERED_EPISODES.map((ep) => {
				const totalFrames = ep.episode.beats.reduce(
					(sum, b) => sum + Math.max(90, Math.round(((ep.beatDurations[b.id] ?? b.durationSec) + 0.35) * 30)),
					0,
				);
				const isDoc = ep.episode.format === 'documentary' || ep.episode.aspectRatio === '16:9';
				return (
					<Composition
						key={ep.compositionId}
						id={ep.compositionId}
						component={isDoc ? EpisodeDocumentary : EpisodeShort}
						durationInFrames={Math.max(90, totalFrames)}
						fps={30}
						width={isDoc ? 1920 : 1080}
						height={isDoc ? 1080 : 1920}
						schema={episodePropsSchema}
						defaultProps={{
							episodeSlug: ep.slug,
							episode: ep.episode,
							voiceoverExt: 'mp3',
							beatDurations: ep.beatDurations,
							enableVoice: true,
						}}
					/>
				);
			})}
		</>
	);
};
