import type {EpisodeData} from '../types';
import ep01Json from '../../episodes/ep01.json';
import ep02Json from '../../episodes/ep02.json';
import ep03Json from '../../episodes/ep03.json';
import ep04Json from '../../episodes/ep04.json';
import ep05Json from '../../episodes/ep05.json';

export type RegisteredEpisode = {
  readonly slug: string;
  readonly compositionId: string;
  readonly episode: EpisodeData;
  readonly beatDurations: Record<string, number>;
};

export const REGISTERED_EPISODES: readonly RegisteredEpisode[] = [
  {
    slug: 'ep01',
    compositionId: 'EP01-ep01',
    episode: ep01Json as unknown as EpisodeData,
    beatDurations: {"shot-01":8,"shot-02":8,"shot-03":8,"shot-04":8,"shot-05":8,"shot-06":8,"shot-07":8,"shot-08":8,"shot-09":8,"shot-10":8},
  },
  {
    slug: 'ep02',
    compositionId: 'EP02-ep02',
    episode: ep02Json as unknown as EpisodeData,
    beatDurations: {"shot-01":8,"shot-02":8,"shot-03":8,"shot-04":8,"shot-05":8,"shot-06":8,"shot-07":8,"shot-08":8,"shot-09":8,"shot-10":8},
  },
  {
    slug: 'ep03',
    compositionId: 'EP03-ep03',
    episode: ep03Json as unknown as EpisodeData,
    beatDurations: {"shot-01":8,"shot-02":8,"shot-03":8,"shot-04":8,"shot-05":8,"shot-06":8,"shot-07":8,"shot-08":8,"shot-09":8,"shot-10":8},
  },
  {
    slug: 'ep04',
    compositionId: 'EP04-ep04',
    episode: ep04Json as unknown as EpisodeData,
    beatDurations: {"shot-01":8,"shot-02":8,"shot-03":8,"shot-04":8,"shot-05":8,"shot-06":8,"shot-07":8,"shot-08":8,"shot-09":8,"shot-10":8},
  },
  {
    slug: 'ep05',
    compositionId: 'EP05-ep05',
    episode: ep05Json as unknown as EpisodeData,
    beatDurations: {"shot-01":8,"shot-02":8,"shot-03":8,"shot-04":8,"shot-05":8,"shot-06":8,"shot-07":8,"shot-08":8,"shot-09":8,"shot-10":8},
  },
];
