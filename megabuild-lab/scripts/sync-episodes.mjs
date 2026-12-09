import {execFileSync} from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const projectRoot = path.resolve(__dirname, '..');

const probeBeatDuration = (mp3Path, narration) => {
	if (fs.existsSync(mp3Path)) {
		try {
			const out = execFileSync(
				'ffprobe',
				['-v', 'error', '-show_entries', 'format=duration', '-of', 'default=noprint_wrappers=1:nokey=1', mp3Path],
				{encoding: 'utf8'},
			).trim();
			const sec = Number.parseFloat(out);
			if (Number.isFinite(sec) && sec > 0.5) return Math.round(sec * 100) / 100;
		} catch {}
	}
	const words = String(narration || '').trim().split(/\s+/).filter(Boolean).length;
	return Math.max(3.6, Math.round((words / 2.8) * 100) / 100);
};

export const syncEpisodes = () => {
	const episodesDir = path.join(projectRoot, 'episodes');
	const generatedDir = path.join(projectRoot, 'src', 'generated');
	fs.mkdirSync(generatedDir, {recursive: true});

	const files = fs
		.readdirSync(episodesDir)
		.filter((f) => /^ep\d+\.json$/i.test(f))
		.sort();

	const episodes = files.map((file) => {
		const slug = path.basename(file, '.json').toLowerCase();
		const data = JSON.parse(fs.readFileSync(path.join(episodesDir, file), 'utf8'));
		const beatDurations = {};
		for (const beat of data.beats ?? []) {
			const mp3Path = path.join(projectRoot, 'public', 'voiceover', slug, `${beat.id}.mp3`);
			beatDurations[beat.id] = probeBeatDuration(mp3Path, beat.narration);
		}
		return {
			slug,
			file,
			compositionId: `${slug.toUpperCase()}-${String(data.episodeId || slug)}`,
			beatDurations,
		};
	});

	const regLines = [
		"import type {EpisodeData} from '../types';",
		...episodes.map((ep) => `import ${ep.slug}Json from '../../episodes/${ep.file}';`),
		'',
		'export type RegisteredEpisode = {',
		'  readonly slug: string;',
		'  readonly compositionId: string;',
		'  readonly episode: EpisodeData;',
		'  readonly beatDurations: Record<string, number>;',
		'};',
		'',
		'export const REGISTERED_EPISODES: readonly RegisteredEpisode[] = [',
		...episodes.map(
			(ep) =>
				`  {\n    slug: '${ep.slug}',\n    compositionId: '${ep.compositionId}',\n    episode: ${ep.slug}Json as unknown as EpisodeData,\n    beatDurations: ${JSON.stringify(ep.beatDurations)},\n  },`,
		),
		'];',
		'',
	];
	fs.writeFileSync(path.join(generatedDir, 'episodes-registry.ts'), regLines.join('\n'), 'utf8');

	const capSlugs = fs
		.readdirSync(generatedDir)
		.filter((f) => /^ep\d+-captions\.ts$/i.test(f))
		.map((f) => f.replace(/-captions\.ts$/i, ''))
		.sort();

	const capLines = [
		"import type {WordCaption} from '../types';",
		...capSlugs.map((s) => `import {${s}Captions} from './${s}-captions';`),
		'',
		'export type BeatCaptionMap = Record<string, readonly WordCaption[]>;',
		'',
		'export const EPISODE_CAPTIONS_BY_SLUG: Record<string, BeatCaptionMap> = {',
		...capSlugs.map((s) => `  '${s}': ${s}Captions,`),
		'};',
		'',
	];
	fs.writeFileSync(path.join(generatedDir, 'captions-index.ts'), capLines.join('\n'), 'utf8');
	console.log(`Synced ${episodes.length} episodes and ${capSlugs.length} caption maps.`);
};

if (process.argv[1] && path.resolve(process.argv[1]) === __filename) {
	syncEpisodes();
}
