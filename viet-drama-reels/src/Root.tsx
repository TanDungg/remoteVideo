import React from 'react';
import {Composition} from 'remotion';
import {EpisodeReels, getTotalDurationFrames} from './EpisodeReels';
import {REGISTERED_EPISODES} from './generated/episodes-registry';

export const RemotionRoot: React.FC = () => {
	return (
		<>
			{REGISTERED_EPISODES.map((reg) => {
				const totalFrames = getTotalDurationFrames(reg.episode, reg.beatDurations);
				return (
					<Composition
						key={reg.compositionId}
						id={reg.compositionId}
						component={EpisodeReels}
						durationInFrames={totalFrames}
						fps={30}
						width={1080}
						height={1920}
						defaultProps={{
							episodeSlug: reg.slug,
							episode: reg.episode,
							beatDurations: reg.beatDurations,
							enableVoice: true,
						}}
					/>
				);
			})}
		</>
	);
};
