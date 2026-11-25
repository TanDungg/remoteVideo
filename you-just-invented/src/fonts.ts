import {loadFont as loadAnton} from '@remotion/google-fonts/Anton';
import {loadFont as loadInter} from '@remotion/google-fonts/Inter';
import {loadFont as loadSpaceGrotesk} from '@remotion/google-fonts/SpaceGrotesk';

export const captionFont = loadAnton('normal', {weights: ['400'], subsets: ['latin']});
export const bodyFont = loadInter('normal', {weights: ['600', '700', '800'], subsets: ['latin']});
export const metricFont = loadSpaceGrotesk('normal', {weights: ['700'], subsets: ['latin']});
