import {execFileSync} from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const projectRoot = path.resolve(__dirname, '..');

const args = process.argv.slice(2);
const epSlug = (args.find((a) => !a.startsWith('--')) ?? 'ep002').toLowerCase();
const epPath = path.join(projectRoot, 'episodes', `${epSlug}.json`);
if (!fs.existsSync(epPath)) {
	console.error(`Episode not found: ${epPath}`);
	process.exit(1);
}

const episode = JSON.parse(fs.readFileSync(epPath, 'utf8'));
const missing = [];
for (const beat of episode.beats ?? []) {
	if (!beat.flowVideo) {
		missing.push(`${beat.id} (missing flowVideo — run Google Flow Omni 1.2 first)`);
		continue;
	}
	const fullClip = path.join(projectRoot, 'public', beat.flowVideo);
	if (!fs.existsSync(fullClip)) {
		missing.push(`${beat.id} (file not found: ${fullClip})`);
	}
}

if (missing.length > 0) {
	console.error(`[BLOCKED] Refusing to render static-image Short for ${epSlug}. Missing Flow video clips:`);
	for (const m of missing) console.error(`  - ${m}`);
	process.exit(1);
}

const compositionId = `${epSlug.toUpperCase()}-${String(episode.episodeId || epSlug)}`;
const outDir = path.join('D:\\Làm Youtube\\You Just Invented\\Final');
fs.mkdirSync(outDir, {recursive: true});
const rawOut = path.join(projectRoot, 'out', `${epSlug}-raw.mp4`);
const finalOut = path.join(outDir, `${epSlug}-final-us.mp4`);
fs.mkdirSync(path.dirname(rawOut), {recursive: true});

execFileSync('bunx', ['remotion', 'render', compositionId, rawOut], {cwd: projectRoot, stdio: 'inherit'});
execFileSync(
	'ffmpeg',
	['-y', '-i', rawOut, '-c:v', 'copy', '-af', 'loudnorm=I=-16:TP=-1.5:LRA=11', '-c:a', 'aac', '-b:a', '192k', '-ar', '48000', finalOut],
	{stdio: 'inherit'},
);
console.log(`[DONE] Rendered 100%-video Short -> ${finalOut}`);
