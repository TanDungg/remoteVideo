import React from 'react';
import {Composition} from 'remotion';
import {EpisodeShort} from './EpisodeShort';
import {REGISTERED_EPISODES} from './generated/episodes-registry';
import {episodePropsSchema} from './types';

export const RemotionRoot: React.FC = () => {
	return (
		<>
			{REGISTERED_EPISODES.map((ep) => {
				const totalSec = ep.episode.beats.reduce((sum, b) => sum + (ep.beatDurations[b.id] ?? 5) + 0.35, 0);
				return (
					<Composition
						key={ep.compositionId}
						id={ep.compositionId}
						component={EpisodeShort}
						durationInFrames={Math.max(90, Math.round(totalSec * 30))}
						fps={30}
						width={1080}
						height={1920}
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
