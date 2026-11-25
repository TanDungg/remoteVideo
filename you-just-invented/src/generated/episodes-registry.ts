import type {EpisodeData} from '../types';
import ep001Json from '../../episodes/ep001.json';
import ep002Json from '../../episodes/ep002.json';

export type RegisteredEpisode = {
  readonly slug: string;
  readonly compositionId: string;
  readonly episode: EpisodeData;
  readonly beatDurations: Record<string, number>;
};

export const REGISTERED_EPISODES: readonly RegisteredEpisode[] = [
  {
    slug: 'ep001',
    compositionId: 'EP001-ep001',
    episode: ep001Json as EpisodeData,
    beatDurations: {"beat-01":8.54,"beat-02":11.61,"beat-03":13.05,"beat-04":13.24,"beat-05":13.05,"beat-06":13.84,"beat-07":11.94},
  },
  {
    slug: 'ep002',
    compositionId: 'EP002-ep002',
    episode: ep002Json as EpisodeData,
    beatDurations: {"beat-01":4.88,"beat-02":3.67,"beat-03":8.31,"beat-04":4.37,"beat-05":5.25,"beat-06":6.46,"beat-07":3.3,"beat-08":9.15,"beat-09":3.07,"beat-10":7.24,"beat-11":3.02,"beat-12":7.48},
  },
];
