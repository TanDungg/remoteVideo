import {loadFont as loadHeadlineFont} from '@remotion/google-fonts/Anton';
import {loadFont as loadBodyFont} from '@remotion/google-fonts/Inter';
import {loadFont as loadNumberFont} from '@remotion/google-fonts/SpaceGrotesk';

export const headlineFont = loadHeadlineFont('normal', {
	weights: ['400'],
	subsets: ['latin'],
});

export const bodyFont = loadBodyFont('normal', {
	weights: ['400', '500', '600', '700', '800'],
	subsets: ['latin'],
});

export const numberFont = loadNumberFont('normal', {
	weights: ['500', '700'],
	subsets: ['latin'],
});
