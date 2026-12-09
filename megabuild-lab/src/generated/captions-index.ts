import type {WordCaption} from '../types';
import {ep001Captions} from './ep001-captions';
import {ep002Captions} from './ep002-captions';
import {ep003Captions} from './ep003-captions';
import {ep004Captions} from './ep004-captions';
import {ep005Captions} from './ep005-captions';

export type BeatCaptionMap = Record<string, readonly WordCaption[]>;

export const EPISODE_CAPTIONS_BY_SLUG: Record<string, BeatCaptionMap> = {
  'ep001': ep001Captions,
  'ep002': ep002Captions,
  'ep003': ep003Captions,
  'ep004': ep004Captions,
  'ep005': ep005Captions,
};
