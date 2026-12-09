import type {EpisodeData} from '../types';
import ep001Json from '../../episodes/ep001.json';
import ep002Json from '../../episodes/ep002.json';
import ep003Json from '../../episodes/ep003.json';
import ep004Json from '../../episodes/ep004.json';
import ep005Json from '../../episodes/ep005.json';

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
    episode: ep001Json as unknown as EpisodeData,
    beatDurations: {"beat-01":21.91,"beat-02":22.08,"beat-03":17.81,"beat-04":21.29,"beat-05":18.41,"beat-06":21.29,"beat-07":23.52,"beat-08":19.9,"beat-09":21.02,"beat-10":20.45,"beat-11":21.24,"beat-12":19.2},
  },
  {
    slug: 'ep002',
    compositionId: 'EP002-ep002',
    episode: ep002Json as unknown as EpisodeData,
    beatDurations: {"beat-01":20.74,"beat-02":20.5,"beat-03":21.24,"beat-04":21.65,"beat-05":22.66,"beat-06":23.38,"beat-07":23.86,"beat-08":24.53,"beat-09":23.02,"beat-10":24.41,"beat-11":23.18,"beat-12":23.88},
  },
  {
    slug: 'ep003',
    compositionId: 'EP003-ep003',
    episode: ep003Json as unknown as EpisodeData,
    beatDurations: {"beat-01":21.58,"beat-02":20.98,"beat-03":20.74,"beat-04":24.48,"beat-05":23.28,"beat-06":22.18,"beat-07":20.57,"beat-08":23.66,"beat-09":22.39,"beat-10":24.02,"beat-11":23.5,"beat-12":23.06},
  },
  {
    slug: 'ep004',
    compositionId: 'EP004-ep004',
    episode: ep004Json as unknown as EpisodeData,
    beatDurations: {"beat-01":22.58,"beat-02":20.88,"beat-03":21.5,"beat-04":22.58,"beat-05":22.2,"beat-06":22.18,"beat-07":24.53,"beat-08":24.22,"beat-09":27.24,"beat-10":24.84,"beat-11":23.66,"beat-12":25.49},
  },
  {
    slug: 'ep005',
    compositionId: 'EP005-ep005',
    episode: ep005Json as unknown as EpisodeData,
    beatDurations: {"beat-01":21.74,"beat-02":22.99,"beat-03":22.78,"beat-04":22.3,"beat-05":24.62,"beat-06":23.69,"beat-07":25.18,"beat-08":27.58,"beat-09":24.14,"beat-10":24.46,"beat-11":23.33,"beat-12":23.28},
  },
];
