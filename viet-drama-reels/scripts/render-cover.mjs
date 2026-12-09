import {execFileSync} from 'node:child_process';
import fs from 'node:fs';
import {createRequire} from 'node:module';
import path from 'node:path';
import {fileURLToPath, pathToFileURL} from 'node:url';
import {resolveChromeExe, resolveStorageRoot} from './lib/paths.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const projectRoot = path.resolve(__dirname, '..');
const require = createRequire(import.meta.url);

const epSlug = (process.argv[2] ?? 'ep01').toLowerCase();
const epPath = path.join(projectRoot, 'episodes', `${epSlug}.json`);
if (!fs.existsSync(epPath)) {
	console.error(`Episode not found: ${epPath}`);
	process.exit(1);
}

const brand = JSON.parse(fs.readFileSync(path.join(projectRoot, 'brand.config.json'), 'utf8'));
const ep = JSON.parse(fs.readFileSync(epPath, 'utf8'));

const imgRel = ep.coverImage || ep.beats?.[ep.beats.length - 1]?.shotImage || ep.beats?.[0]?.shotImage;
const imgAbs = path.join(projectRoot, 'public', imgRel);
if (!fs.existsSync(imgAbs)) {
	console.error(`Cover background image not found: ${imgAbs}`);
	process.exit(1);
}

const outDir = path.join(resolveStorageRoot(projectRoot, brand), ep.seriesId, 'Final', epSlug);
fs.mkdirSync(outDir, {recursive: true});
const htmlPath = path.join(outDir, `${epSlug}_cover.html`);
const pngPath = path.join(outDir, `${epSlug}_cover.png`);
const jpgPath = path.join(outDir, `${epSlug}_cover.jpg`);
const profDir = path.join(projectRoot, 'out', 'chrome-cover-prof');
const fontCacheDir = path.join(projectRoot, 'out', 'font-cache');
fs.mkdirSync(profDir, {recursive: true});
fs.mkdirSync(fontCacheDir, {recursive: true});

const loadEmbeddedFontCss = async (pkgName, cssFamily, weights, style = 'normal') => {
	const mod = require(`@remotion/google-fonts/${pkgName}`);
	const info = mod.getInfo();
	const subsets = ['vietnamese', 'latin-ext', 'latin'];
	const rules = [];
	const safeSlug = pkgName.toLowerCase();

	for (const weight of weights) {
		const weightFonts = info.fonts?.[style]?.[weight];
		if (!weightFonts) continue;
		for (const subset of subsets) {
			const url = weightFonts[subset];
			const range = info.unicodeRanges?.[subset];
			if (!url || !range) continue;
			const cachePath = path.join(fontCacheDir, `${safeSlug}-${style}-${weight}-${subset}.woff2`);
			let buf;
			if (fs.existsSync(cachePath)) {
				buf = fs.readFileSync(cachePath);
			} else {
				const res = await fetch(url);
				if (!res.ok) {
					throw new Error(`Failed to fetch font ${url}: ${res.status} ${res.statusText}`);
				}
				buf = Buffer.from(await res.arrayBuffer());
				fs.writeFileSync(cachePath, buf);
			}
			rules.push(`@font-face {
  font-family: '${cssFamily}';
  font-style: ${style};
  font-weight: ${weight};
  font-display: block;
  src: url("data:font/woff2;base64,${buf.toString('base64')}") format('woff2');
  unicode-range: ${range};
}`);
		}
	}
	return rules.join('\n');
};

const splitTwoLines = (text) => {
	const raw = String(text || '').trim();
	if (raw.includes('\n')) {
		const parts = raw.split('\n').map((s) => s.trim().replace(/\s+/g, ' ')).filter(Boolean);
		return [parts[0] || '', parts.slice(1).join(' ')];
	}
	const clean = raw.replace(/\s+/g, ' ');
	const words = clean.split(' ').filter(Boolean);
	if (words.length <= 2) return [clean, ''];
	let bestIdx = 1;
	let bestDiff = Infinity;
	for (let i = 1; i < words.length; i++) {
		const left = words.slice(0, i).join(' ');
		const right = words.slice(i).join(' ');
		const diff = Math.abs(left.length - right.length);
		if (diff < bestDiff) {
			bestDiff = diff;
			bestIdx = i;
		}
	}
	return [words.slice(0, bestIdx).join(' '), words.slice(bestIdx).join(' ')];
};

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

const fontCss = [
	await loadEmbeddedFontCss('PlayfairDisplay', 'Playfair Display', ['800', '900'], 'normal'),
	await loadEmbeddedFontCss('BeVietnamPro', 'Be Vietnam Pro', ['600', '700', '800'], 'normal'),
].join('\n');

const [line1Raw, line2Raw] = splitTwoLines(ep.coverMainLine);
const line1 = line1Raw.toUpperCase();
const line2 = line2Raw.toUpperCase();

const isRed = ep.coverAccentColor === 'red';
const topLabelText = String(ep.coverTopLine || 'TẬP 1')
	.replace(/[\-–—]+$/g, '')
	.trim()
	.toUpperCase();
const seriesTitleText = String(ep.seriesTitle || '').trim().toUpperCase();
const brandNameText = String(brand.channelName || 'Chuyện Nhà Đèn Vàng').trim().toUpperCase();

// ONE single massive unified size across both lines and all 5 episodes
const uniformTitleSize = 112;

const accentColorStart = isRed ? '#FFA8A2' : '#FFF9B8';
const accentColorMid = isRed ? '#FF3846' : '#FFD420';
const accentColorEnd = isRed ? '#DE0E1F' : '#FFA000';
const eyebrowColor = isRed ? '#FF7D82' : '#FFD966';
const line2Glow = isRed
	? 'drop-shadow(0 0 30px rgba(255, 42, 56, 0.62))'
	: 'drop-shadow(0 0 30px rgba(255, 200, 28, 0.56))';
const ambientGlow = isRed ? 'rgba(255, 36, 50, 0.30)' : 'rgba(255, 196, 30, 0.28)';

const html = `<!doctype html>
<html lang="vi">
<head>
<meta charset="utf-8">
<style>
${fontCss}
  * { box-sizing: border-box; margin: 0; padding: 0; }
  html, body { width: 1080px; height: 1920px; overflow: hidden; background: #080605; }
  .wrap {
    position: relative;
    width: 1080px;
    height: 1920px;
    overflow: hidden;
    background: #080605;
  }
  .photo-wrap {
    position: absolute;
    inset: 0;
    overflow: hidden;
  }
  .photo {
    width: 1080px;
    height: 1920px;
    object-fit: cover;
    transform-origin: 50% 42%;
    transform: translateY(-76px) scale(1.09);
    filter: contrast(1.08) saturate(1.08) brightness(1.01);
  }
  .top-scrim {
    position: absolute;
    top: 0;
    left: 0;
    right: 0;
    height: 260px;
    background: linear-gradient(180deg, rgba(8, 6, 5, 0.78) 0%, rgba(8, 6, 5, 0.28) 55%, rgba(8, 6, 5, 0) 100%);
  }
  .bottom-scrim {
    position: absolute;
    inset: 0;
    background: linear-gradient(180deg,
      rgba(9, 7, 5, 0) 0%,
      rgba(9, 7, 5, 0) 46%,
      rgba(9, 7, 5, 0.48) 59%,
      rgba(7, 5, 4, 0.88) 72%,
      rgba(6, 4, 4, 0.96) 86%,
      #050404 100%);
  }
  .ambient-glow {
    position: absolute;
    left: 20px;
    right: 20px;
    bottom: 110px;
    height: 460px;
    background: radial-gradient(ellipse 76% 58% at 50% 56%, ${ambientGlow} 0%, rgba(0, 0, 0, 0) 76%);
    pointer-events: none;
  }
  .top-credit {
    position: absolute;
    top: 66px;
    left: 48px;
    right: 48px;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 12px;
    text-align: center;
  }
  .brand-kicker {
    font-family: 'Be Vietnam Pro', sans-serif;
    font-weight: 700;
    font-size: 30px;
    letter-spacing: 0.30em;
    color: rgba(255, 248, 232, 0.94);
    text-shadow: 0 3px 16px rgba(0, 0, 0, 0.95);
  }
  .brand-rule {
    width: 108px;
    height: 2.5px;
    background: linear-gradient(90deg, rgba(255, 217, 102, 0) 0%, rgba(255, 217, 102, 0.95) 50%, rgba(255, 217, 102, 0) 100%);
  }
  .lockup {
    position: absolute;
    left: 16px;
    right: 16px;
    bottom: 126px;
    display: flex;
    flex-direction: column;
    align-items: center;
    text-align: center;
  }
  .eyebrow {
    display: flex;
    align-items: center;
    gap: 24px;
    margin-bottom: 24px;
  }
  .eyebrow-line {
    width: 88px;
    height: 2.5px;
    background: linear-gradient(90deg, rgba(255, 217, 102, 0) 0%, ${eyebrowColor} 100%);
  }
  .eyebrow-line.right {
    background: linear-gradient(90deg, ${eyebrowColor} 0%, rgba(255, 217, 102, 0) 100%);
  }
  .eyebrow-text {
    font-family: 'Be Vietnam Pro', sans-serif;
    font-weight: 800;
    font-size: 40px;
    letter-spacing: 0.18em;
    color: ${eyebrowColor};
    text-shadow: 0 3px 18px rgba(0, 0, 0, 0.96), 0 0 22px ${ambientGlow};
  }
  .title-block {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 8px;
    width: 100%;
  }
  .title-line-1 {
    font-family: 'Playfair Display', Georgia, serif;
    font-weight: 900;
    font-size: ${uniformTitleSize}px;
    line-height: 1.16;
    letter-spacing: -0.01em;
    font-variant-numeric: lining-nums;
    font-feature-settings: "lnum" 1;
    color: #FFFFFF;
    text-shadow:
      0 4px 0 rgba(0, 0, 0, 0.92),
      0 10px 26px rgba(0, 0, 0, 0.94),
      0 0 26px rgba(255, 255, 255, 0.22);
    white-space: nowrap;
  }
  .title-line-2-wrap {
    position: relative;
    display: inline-block;
    filter: ${line2Glow};
  }
  .title-line-2-shadow {
    position: absolute;
    inset: 0;
    font-family: 'Playfair Display', Georgia, serif;
    font-weight: 900;
    font-size: ${uniformTitleSize}px;
    line-height: 1.38;
    padding: 0.18em 0.06em 0.06em;
    margin: -0.18em -0.06em -0.06em;
    letter-spacing: -0.01em;
    font-variant-numeric: lining-nums;
    font-feature-settings: "lnum" 1;
    color: transparent;
    text-shadow:
      0 5px 0 rgba(0, 0, 0, 0.94),
      0 12px 32px rgba(0, 0, 0, 0.96);
    white-space: nowrap;
    pointer-events: none;
  }
  .title-line-2 {
    position: relative;
    font-family: 'Playfair Display', Georgia, serif;
    font-weight: 900;
    font-size: ${uniformTitleSize}px;
    line-height: 1.38;
    padding: 0.18em 0.06em 0.06em;
    margin: -0.18em -0.06em -0.06em;
    letter-spacing: -0.01em;
    font-variant-numeric: lining-nums;
    font-feature-settings: "lnum" 1;
    background: linear-gradient(180deg, ${accentColorStart} 14%, ${accentColorMid} 54%, ${accentColorEnd} 95%);
    -webkit-background-clip: text;
    background-clip: text;
    color: transparent;
    white-space: nowrap;
  }
  .series-sub {
    margin-top: 26px;
    font-family: 'Be Vietnam Pro', sans-serif;
    font-weight: 700;
    font-size: 28px;
    letter-spacing: 0.18em;
    color: rgba(255, 248, 234, 0.88);
    text-shadow: 0 3px 16px rgba(0, 0, 0, 0.95);
  }
</style>
</head>
<body>
  <div class="wrap">
    <div class="photo-wrap">
      <img class="photo" src="${pathToFileURL(imgAbs).href}" alt="">
    </div>
    <div class="top-scrim"></div>
    <div class="bottom-scrim"></div>
    <div class="ambient-glow"></div>

    <div class="top-credit">
      <div class="brand-kicker">${esc(brandNameText)}</div>
      <div class="brand-rule"></div>
    </div>

    <div class="lockup">
      <div class="eyebrow">
        <div class="eyebrow-line"></div>
        <div class="eyebrow-text">${esc(topLabelText)} · PHIM NGẮN</div>
        <div class="eyebrow-line right"></div>
      </div>
      <div class="title-block">
        <div class="title-line-1">${esc(line1)}</div>
        ${line2 ? `<div class="title-line-2-wrap"><div class="title-line-2-shadow" aria-hidden="true">${esc(line2)}</div><div class="title-line-2">${esc(line2)}</div></div>` : ''}
      </div>
      ${seriesTitleText ? `<div class="series-sub">${esc(seriesTitleText)}</div>` : ''}
    </div>
  </div>
</body>
</html>`;

fs.writeFileSync(htmlPath, html, 'utf8');
execFileSync(
	resolveChromeExe(),
	[
		'--headless=new',
		`--user-data-dir=${profDir}`,
		'--hide-scrollbars',
		'--window-size=1080,1920',
		'--virtual-time-budget=3000',
		`--screenshot=${pngPath}`,
		pathToFileURL(htmlPath).href,
	],
	{stdio: 'inherit'},
);

execFileSync('ffmpeg', ['-y', '-i', pngPath, '-q:v', '2', jpgPath], {stdio: 'ignore'});
try {
	fs.unlinkSync(pngPath);
	fs.unlinkSync(htmlPath);
} catch {}
console.log(`[DONE] Rendered 1080x1920 cover (cinema-serif 112px Playfair 900) -> ${jpgPath}`);
