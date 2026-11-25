import {execFileSync} from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const projectRoot = path.resolve(__dirname, '..');

const args = process.argv.slice(2);
const epSlug = (args.find((a) => !a.startsWith('--')) ?? 'ep005').toLowerCase();

const episodeFile = path.join(projectRoot, 'episodes', `${epSlug}.json`);
if (!fs.existsSync(episodeFile)) {
	console.error(`Episode file not found: ${episodeFile}`);
	process.exit(1);
}

const publicFlowDir = path.join(projectRoot, 'public', 'flow', epSlug);
const externalClipsDir = path.join(
	'D:\\Làm Youtube\\What Happens If\\Flow',
	epSlug,
	'clips',
);
const dedicatedDownloadsDir =
	'D:\\SourceCodeFE\\Front-end\\remotion\\what-happens-if\\out\\flow-downloads';
fs.mkdirSync(publicFlowDir, {recursive: true});

const probeDurationSec = (videoPath) => {
	try {
		const out = execFileSync(
			'ffprobe',
			[
				'-v',
				'error',
				'-show_entries',
				'format=duration',
				'-of',
				'default=noprint_wrappers=1:nokey=1',
				videoPath,
			],
			{encoding: 'utf8'},
		).trim();
		const val = Number.parseFloat(out);
		return Number.isFinite(val) && val > 0 ? Number(val.toFixed(3)) : null;
	} catch {
		return null;
	}
};

const episode = JSON.parse(fs.readFileSync(episodeFile, 'utf8'));
const allShots = [];
for (const scene of episode.scenes) {
	for (const shot of scene.shots ?? []) {
		allShots.push(shot);
	}
}

const candidateDirs = [
	externalClipsDir,
	dedicatedDownloadsDir,
	publicFlowDir,
].filter((d) => fs.existsSync(d));
const availableFiles = [];
for (const dir of candidateDirs) {
	for (const name of fs.readdirSync(dir)) {
		if (name.toLowerCase().endsWith('.mp4')) {
			availableFiles.push({name, fullPath: path.join(dir, name), dir});
		}
	}
}

let matchedCount = 0;
allShots.forEach((shot, index) => {
	const prefix = String(index + 1).padStart(2, '0');
	const match =
		availableFiles.find((f) =>
			f.name.toLowerCase().includes(shot.shotId.toLowerCase()),
		) ??
		availableFiles.find((f) =>
			new RegExp(`^0?${index + 1}([_\\-\\s\\.]|$)`).test(f.name),
		) ??
		availableFiles.find((f) => f.name.startsWith(prefix));

	if (!match) {
		return;
	}

	const destPath = path.join(publicFlowDir, `${shot.shotId}.mp4`);
	if (path.resolve(match.fullPath) !== path.resolve(destPath)) {
		fs.copyFileSync(match.fullPath, destPath);
	}

	const dur = probeDurationSec(destPath);
	shot.flowVideo = `flow/${epSlug}/${shot.shotId}.mp4`;
	shot.flowVideoDurationSec = dur;
	matchedCount++;
	console.log(
		`[SYNC] ${prefix} ${shot.shotId} <= ${match.name} (${dur ? `${dur}s` : 'duration unknown'})`,
	);
});

fs.writeFileSync(episodeFile, `${JSON.stringify(episode, null, 2)}\n`, 'utf8');
console.log(
	`Synced ${matchedCount}/${allShots.length} Google Flow clips for ${epSlug.toUpperCase()}.`,
);
