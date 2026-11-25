import type {WordCaption} from '../types';
import {ep001Captions} from './ep001-captions';
import {ep002Captions} from './ep002-captions';

export type BeatCaptionMap = Record<string, readonly WordCaption[]>;

export const EPISODE_CAPTIONS_BY_SLUG: Record<string, BeatCaptionMap> = {
  'ep001': ep001Captions,
  'ep002': ep002Captions,
};
