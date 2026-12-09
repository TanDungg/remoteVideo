import {execFileSync} from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {resolveStorageRoot} from './lib/paths.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const projectRoot = path.resolve(__dirname, '..');

const args = process.argv.slice(2);
const epSlug = (args.find((a) => !a.startsWith('--')) ?? 'ep001').toLowerCase();
const epPath = path.join(projectRoot, 'episodes', `${epSlug}.json`);
if (!fs.existsSync(epPath)) {
	console.error(`Episode not found: ${epPath}`);
	process.exit(1);
}

const brand = JSON.parse(fs.readFileSync(path.join(projectRoot, 'brand.config.json'), 'utf8'));
const publicFlowDir = path.join(projectRoot, 'public', 'flow', epSlug);
const externalDir = path.join(resolveStorageRoot(projectRoot, brand), 'Flow', epSlug, 'clips');
fs.mkdirSync(publicFlowDir, {recursive: true});

const probeDurationSec = (videoPath) => {
	try {
		const out = execFileSync(
			'ffprobe',
			['-v', 'error', '-show_entries', 'format=duration', '-of', 'default=noprint_wrappers=1:nokey=1', videoPath],
			{encoding: 'utf8'},
		).trim();
		const val = Number.parseFloat(out);
		return Number.isFinite(val) && val > 0 ? Number(val.toFixed(3)) : null;
	} catch {
		return null;
	}
};

const episode = JSON.parse(fs.readFileSync(epPath, 'utf8'));
const searchDirs = [externalDir, publicFlowDir].filter((d) => fs.existsSync(d));
const files = [];
for (const dir of searchDirs) {
	for (const name of fs.readdirSync(dir)) {
		if (name.toLowerCase().endsWith('.mp4')) {
			files.push({name, fullPath: path.join(dir, name), dir});
		}
	}
}

let matched = 0;
episode.beats.forEach((beat, idx) => {
	const pad = String(idx + 1).padStart(2, '0');
	const hit =
		files.find((f) => f.name.toLowerCase().includes(beat.id.toLowerCase())) ??
		files.find((f) => f.name.startsWith(`${pad}_`) || f.name.startsWith(`${pad}-`));
	if (!hit) {
		console.log(`- [${pad}] ${beat.id}: pending Flow clip (${beat.durationSec ?? 8}s Omni 1.2)`);
		return;
	}
	const targetName = `${pad}_${beat.id}.mp4`;
	const targetPath = path.join(publicFlowDir, targetName);
	if (path.resolve(hit.fullPath) !== path.resolve(targetPath)) {
		fs.copyFileSync(hit.fullPath, targetPath);
	}
	beat.flowVideo = `flow/${epSlug}/${targetName}`;
	beat.flowDurationSec = probeDurationSec(targetPath);
	matched += 1;
	console.log(`✓ [${pad}] ${beat.id} -> ${beat.flowVideo} (${beat.flowDurationSec ?? '?'}s)`);
});

fs.writeFileSync(epPath, JSON.stringify(episode, null, 2) + '\n', 'utf8');
console.log(`Synced ${matched}/${episode.beats.length} Flow clips for ${epSlug}.`);
