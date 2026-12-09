import {loadFont as loadBeVietnam} from '@remotion/google-fonts/BeVietnamPro';
import {loadFont as loadPlayfair} from '@remotion/google-fonts/PlayfairDisplay';

const beVietnam = loadBeVietnam('normal', {
	weights: ['600', '700', '800'],
	subsets: ['vietnamese', 'latin'],
});
const playfair = loadPlayfair('normal', {
	weights: ['800', '900'],
	subsets: ['vietnamese', 'latin', 'latin-ext'],
});

export const FONT_CAPTION = beVietnam.fontFamily;
export const FONT_TITLE = playfair.fontFamily;
