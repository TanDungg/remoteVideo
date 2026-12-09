import {execFile} from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {resolveStorageRoot} from './lib/paths.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PROJECT_ROOT = path.resolve(__dirname, '..');
const SECRETS_DIR = path.join(PROJECT_ROOT, '.youtube-secrets');
const CLIENT_SECRET_PATH = path.join(SECRETS_DIR, 'client_secret.json');
const TOKEN_PATH = path.join(SECRETS_DIR, 'token.json');
const brand = JSON.parse(fs.readFileSync(path.join(PROJECT_ROOT, 'brand.config.json'), 'utf8'));
const FINAL_ROOT = path.join(resolveStorageRoot(PROJECT_ROOT, brand), 'Final');
const OAUTH_PORT = 8789;
const REDIRECT_URI = `http://127.0.0.1:${OAUTH_PORT}/oauth2callback`;
const SCOPES = [
	'https://www.googleapis.com/auth/youtube.upload',
	'https://www.googleapis.com/auth/youtube.readonly',
	'https://www.googleapis.com/auth/youtube.force-ssl',
];

function loadClientCredentials() {
	if (!fs.existsSync(CLIENT_SECRET_PATH)) {
		throw new Error(
			`Missing OAuth credentials file:\n  ${CLIENT_SECRET_PATH}\nDownload your Desktop OAuth JSON from Google Cloud Console and save it there.`,
		);
	}
	const raw = JSON.parse(fs.readFileSync(CLIENT_SECRET_PATH, 'utf8'));
	const cfg = raw.installed || raw.web;
	if (!cfg?.client_id || !cfg?.client_secret) {
		throw new Error(`Invalid client_secret.json format at ${CLIENT_SECRET_PATH}`);
	}
	return cfg;
}

async function refreshAccessToken(cfg, tokenData) {
	if (!tokenData.refresh_token) {
		throw new Error('Missing refresh_token. Please run: bun run yt auth');
	}
	const body = new URLSearchParams({
		client_id: cfg.client_id,
		client_secret: cfg.client_secret,
		refresh_token: tokenData.refresh_token,
		grant_type: 'refresh_token',
	});
	const res = await fetch('https://oauth2.googleapis.com/token', {
		method: 'POST',
		headers: {'Content-Type': 'application/x-www-form-urlencoded'},
		body,
	});
	const json = await res.json();
	if (!res.ok) {
		throw new Error(`Token refresh failed (${res.status}): ${JSON.stringify(json)}`);
	}
	const updated = {
		...tokenData,
		access_token: json.access_token,
		expires_at: Date.now() + (json.expires_in - 60) * 1000,
	};
	fs.writeFileSync(TOKEN_PATH, `${JSON.stringify(updated, null, 2)}\n`, 'utf8');
	return updated.access_token;
}

async function getAccessToken() {
	const cfg = loadClientCredentials();
	if (!fs.existsSync(TOKEN_PATH)) {
		throw new Error('Not signed in yet. Run: bun run yt auth');
	}
	const tokenData = JSON.parse(fs.readFileSync(TOKEN_PATH, 'utf8'));
	if (tokenData.access_token && tokenData.expires_at && Date.now() < tokenData.expires_at) {
		return tokenData.access_token;
	}
	return await refreshAccessToken(cfg, tokenData);
}

async function ytApi(endpoint, {method = 'GET', token, body = null, headers = {}} = {}) {
	const url = endpoint.startsWith('http')
		? endpoint
		: `https://www.googleapis.com/youtube/v3/${endpoint}`;
	const res = await fetch(url, {
		method,
		headers: {
			Authorization: `Bearer ${token}`,
			...(body ? {'Content-Type': 'application/json'} : {}),
			...headers,
		},
		body: body ? JSON.stringify(body) : undefined,
	});
	const text = await res.text();
	let data = null;
	try {
		data = text ? JSON.parse(text) : null;
	} catch {
		data = text;
	}
	if (!res.ok) {
		throw new Error(`YouTube API ${method} ${endpoint} failed (${res.status}): ${typeof data === 'string' ? data : JSON.stringify(data)}`);
	}
	return data;
}

function parsePublishInfo(mdPath) {
	if (!fs.existsSync(mdPath)) {
		throw new Error(`PUBLISH_INFO.md not found: ${mdPath}`);
	}
	const text = fs.readFileSync(mdPath, 'utf8');
	const extractBlock = (label) => {
		const re = new RegExp(`\\*\\*${label}\\*\\*[\\r\\n]+\\\`\\\`\\\`text[\\r\\n]+([\\s\\S]*?)[\\r\\n]+\\\`\\\`\\\``, 'i');
		const m = text.match(re);
		return m ? m[1].trim() : null;
	};
	const title = extractBlock('Title');
	const description = extractBlock('Description');
	const tagsRaw = extractBlock('Tags');
	const pinnedComment = extractBlock('Pinned Comment');
	if (!title || !description) {
		throw new Error(`Could not parse Title/Description code blocks from ${mdPath}`);
	}
	const tags = tagsRaw
		? tagsRaw
				.split(',')
				.map((t) => t.trim())
				.filter(Boolean)
		: [];
	return {title, description, tags, pinnedComment};
}

async function cmdAuth() {
	const cfg = loadClientCredentials();
	fs.mkdirSync(SECRETS_DIR, {recursive: true});

	const authUrl = new URL('https://accounts.google.com/o/oauth2/v2/auth');
	authUrl.searchParams.set('client_id', cfg.client_id);
	authUrl.searchParams.set('redirect_uri', REDIRECT_URI);
	authUrl.searchParams.set('response_type', 'code');
	authUrl.searchParams.set('scope', SCOPES.join(' '));
	authUrl.searchParams.set('access_type', 'offline');
	authUrl.searchParams.set('prompt', 'select_account consent');

	const code = await new Promise((resolve, reject) => {
		const server = http.createServer((req, res) => {
			const reqUrl = new URL(req.url || '/', `http://127.0.0.1:${OAUTH_PORT}`);
			if (reqUrl.pathname !== '/oauth2callback') {
				res.writeHead(404);
				res.end('Not found');
				return;
			}
			const err = reqUrl.searchParams.get('error');
			const authCode = reqUrl.searchParams.get('code');
			if (err || !authCode) {
				res.writeHead(400, {'Content-Type': 'text/html; charset=utf-8'});
				res.end(`<h2>Authorization failed: ${err || 'missing code'}</h2>`);
				server.close();
				reject(new Error(`OAuth failed: ${err || 'missing code'}`));
				return;
			}
			res.writeHead(200, {'Content-Type': 'text/html; charset=utf-8'});
			res.end('<h2>YouTube connected! You can close this tab and return to your terminal.</h2>');
			server.close();
			resolve(authCode);
		});
		server.listen(OAUTH_PORT, '127.0.0.1', () => {
			console.log('\nOpen this URL in your browser to sign in and authorize your YouTube channel:\n');
			console.log(authUrl.toString());
			console.log('\nWaiting for Google OAuth callback on http://127.0.0.1:8789 ...\n');
			if (process.platform === 'win32') {
				execFile('powershell', ['-NoProfile', '-Command', `Start-Process '${authUrl.toString()}'`], () => {});
			}
		});
		server.on('error', reject);
	});

	const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
		method: 'POST',
		headers: {'Content-Type': 'application/x-www-form-urlencoded'},
		body: new URLSearchParams({
			code,
			client_id: cfg.client_id,
			client_secret: cfg.client_secret,
			redirect_uri: REDIRECT_URI,
			grant_type: 'authorization_code',
		}),
	});
	const tokenJson = await tokenRes.json();
	if (!tokenRes.ok) {
		throw new Error(`Token exchange failed (${tokenRes.status}): ${JSON.stringify(tokenJson)}`);
	}
	const saved = {
		access_token: tokenJson.access_token,
		refresh_token: tokenJson.refresh_token,
		expires_at: Date.now() + (tokenJson.expires_in - 60) * 1000,
		scope: tokenJson.scope,
	};
	fs.writeFileSync(TOKEN_PATH, `${JSON.stringify(saved, null, 2)}\n`, 'utf8');
	console.log(`Saved OAuth token -> ${TOKEN_PATH}`);
	await cmdStatus();
}

async function cmdStatus() {
	const token = await getAccessToken();
	const ch = await ytApi('channels?part=snippet,statistics,contentDetails&mine=true', {token});
	const item = ch.items?.[0];
	if (!item) {
		console.log('No YouTube channel found on this Google account.');
		return;
	}
	console.log(`\nChannel: ${item.snippet.title} (${item.snippet.customUrl || item.id})`);
	console.log(
		`Stats:   ${item.statistics.subscriberCount} subs | ${item.statistics.viewCount} views | ${item.statistics.videoCount} videos\n`,
	);

	const uploadsId = item.contentDetails?.relatedPlaylists?.uploads;
	if (!uploadsId) return;
	const pl = await ytApi(`playlistItems?part=contentDetails&playlistId=${uploadsId}&maxResults=10`, {token});
	const ids = (pl.items || []).map((x) => x.contentDetails?.videoId).filter(Boolean);
	if (ids.length === 0) {
		console.log('No uploaded videos yet.');
		return;
	}
	const vids = await ytApi(`videos?part=snippet,status,statistics&id=${ids.join(',')}`, {token});
	for (const v of vids.items || []) {
		const sched = v.status.publishAt ? ` (scheduled: ${v.status.publishAt})` : '';
		console.log(
			`- [${v.id}] ${v.status.privacyStatus}${sched} | ${v.statistics.viewCount || 0} views | ${v.statistics.likeCount || 0} likes | ${v.snippet.title}`,
		);
	}
}

async function uploadThumbnail(token, videoId, thumbPath) {
	if (!fs.existsSync(thumbPath)) {
		console.log(`  Note: thumbnail not found at ${thumbPath}, skipping.`);
		return false;
	}
	const buf = fs.readFileSync(thumbPath);
	const mime = thumbPath.toLowerCase().endsWith('.png') ? 'image/png' : 'image/jpeg';
	const res = await fetch(
		`https://www.googleapis.com/upload/youtube/v3/thumbnails/set?videoId=${encodeURIComponent(videoId)}&uploadType=media`,
		{
			method: 'POST',
			headers: {
				Authorization: `Bearer ${token}`,
				'Content-Type': mime,
				'Content-Length': String(buf.length),
			},
			body: buf,
		},
	);
	const text = await res.text();
	if (!res.ok) {
		throw new Error(`Thumbnail upload failed (${res.status}): ${text}`);
	}
	console.log(`  Thumbnail uploaded -> ${path.basename(thumbPath)} (${(buf.length / 1024).toFixed(0)} KB)`);
	return true;
}

function resolveThumbPath(epDir) {
	const wide = path.join(epDir, 'thumbnail-16x9.jpg');
	if (fs.existsSync(wide)) return {thumbPath: wide, is16x9: true};
	return {thumbPath: path.join(epDir, 'thumbnail-9x16.jpg'), is16x9: false};
}

function resolveFinalVideoPath(epDir, epSlug) {
	const wideMp4 = path.join(epDir, `${epSlug}-final.mp4`);
	if (fs.existsSync(wideMp4)) return {videoPath: wideMp4, is16x9: true};
	return {videoPath: path.join(epDir, `${epSlug}-final-us.mp4`), is16x9: false};
}

async function applyLocalizations(token, videoId, locPath) {
	if (!fs.existsSync(locPath)) return 0;
	const localizations = JSON.parse(fs.readFileSync(locPath, 'utf8'));
	const langs = Object.keys(localizations);
	if (langs.length === 0) return 0;
	const cur = await ytApi(`videos?part=snippet,localizations&id=${encodeURIComponent(videoId)}`, {token});
	const item = cur.items?.[0];
	if (!item?.snippet) {
		throw new Error(`Could not fetch snippet for localization of ${videoId}`);
	}
	await ytApi('videos?part=snippet,localizations', {
		method: 'PUT',
		token,
		body: {
			id: videoId,
			snippet: {
				title: item.snippet.title,
				description: item.snippet.description,
				tags: item.snippet.tags || [],
				categoryId: item.snippet.categoryId || '28',
				defaultLanguage: item.snippet.defaultLanguage || 'en-US',
				defaultAudioLanguage: item.snippet.defaultAudioLanguage || 'en-US',
			},
			localizations: {
				...(item.localizations || {}),
				...localizations,
			},
		},
	});
	console.log(`  Applied ${langs.length} language localizations (${langs.join(', ')})`);
	return langs.length;
}

async function cmdThumb(args) {
	const [videoId, epSlug] = args;
	if (!videoId || !epSlug) {
		throw new Error('Usage: bun run yt thumb <videoId> <ep001>');
	}
	const {thumbPath} = resolveThumbPath(path.join(FINAL_ROOT, epSlug.toLowerCase()));
	const token = await getAccessToken();
	await uploadThumbnail(token, videoId, thumbPath);
}

async function cmdLocalize(args) {
	const [videoId, epSlug] = args;
	if (!videoId || !epSlug) {
		throw new Error('Usage: bun run yt localize <videoId> <ep001>');
	}
	const locPath = path.join(FINAL_ROOT, epSlug.toLowerCase(), 'localizations.json');
	if (!fs.existsSync(locPath)) {
		throw new Error(`localizations.json not found: ${locPath}`);
	}
	const token = await getAccessToken();
	await applyLocalizations(token, videoId, locPath);
}

async function cmdSetPrivacy(videoIds, targetPrivacy) {
	if (videoIds.length === 0) {
		throw new Error(`Usage: bun run yt ${targetPrivacy === 'private' ? 'private' : 'unlist'} <videoId1> [videoId2 ...]`);
	}
	const token = await getAccessToken();
	for (const id of videoIds) {
		const res = await ytApi(`videos?part=status,snippet&id=${encodeURIComponent(id)}`, {token});
		const item = res.items?.[0];
		if (!item) {
			console.log(`  Skipping missing video ${id}`);
			continue;
		}
		await ytApi('videos?part=status', {
			method: 'PUT',
			token,
			body: {
				id,
				status: {
					privacyStatus: targetPrivacy,
					embeddable: item.status?.embeddable ?? true,
					publicStatsViewable: item.status?.publicStatsViewable ?? true,
					selfDeclaredMadeForKids: item.status?.selfDeclaredMadeForKids ?? false,
				},
			},
		});
		console.log(`  Set ${targetPrivacy} [${id}] ${item.snippet?.title}`);
	}
}

async function cmdRebrand() {
	const token = await getAccessToken();
	const ch = await ytApi('channels?part=brandingSettings,snippet&mine=true', {token});
	const item = ch.items?.[0];
	if (!item) {
		throw new Error('No YouTube channel found on this Google account.');
	}
	const description = [
		'Ever wondered HOW mega-engineering projects, underwater tunnels, offshore airports, and impossible machines actually work?',
		'',
		'We break down modern civil, mechanical, aerospace, and industrial engineering with crystal-clear visuals, interactive diagrams, and real physics—no engineering degree required.',
		'',
		'What you will discover here:',
		'- Underwater highways & deep-sea tunnels',
		'- Offshore megastructures & record-breaking bridges',
		'- Extreme machines, propulsion & energy infrastructure',
		'- Real engineering constraints behind seemingly impossible builds',
		'',
		'Subscribe for deep-dive visual engineering documentaries.',
	].join('\n');
	const keywords =
		'"how it works" "engineering explained" "megaprojects" "mega engineering" "industrial technology" "machines and mechanisms" "engineering documentary" "cómo funciona" "ingeniería explicada" "Technik erklärt" "Ingenieurwesen" "comment ça marche" "ingénierie expliquée" "come funziona" "como funciona" "engenharia explicada" "công trình siêu hạng"';

	const updated = await ytApi('channels?part=brandingSettings', {
		method: 'PUT',
		token,
		body: {
			id: item.id,
			brandingSettings: {
				...(item.brandingSettings || {}),
				channel: {
					...(item.brandingSettings?.channel || {}),
					description,
					keywords,
					defaultLanguage: 'en',
				},
			},
		},
	});
	console.log(`Updated channel branding for [${updated.id}]: defaultLanguage=en, description & 18-market keywords applied.`);
}

async function cmdUpload(args) {
	const epSlug = (args[0] || '').toLowerCase();
	if (!epSlug) {
		throw new Error('Usage: bun run yt upload <ep001> [--privacy private|unlisted|public] [--schedule ISO_UTC] [--comment]');
	}
	let privacy = 'private';
	let publishAt = null;
	let postComment = false;
	for (let i = 1; i < args.length; i++) {
		if (args[i] === '--privacy' && args[i + 1]) privacy = args[++i];
		else if (args[i] === '--schedule' && args[i + 1]) publishAt = args[++i];
		else if (args[i] === '--comment') postComment = true;
	}
	if (publishAt) {
		privacy = 'private';
	}

	const epDir = path.join(FINAL_ROOT, epSlug);
	const {videoPath, is16x9: videoIs16x9} = resolveFinalVideoPath(epDir, epSlug);
	const {thumbPath, is16x9: thumbIs16x9} = resolveThumbPath(epDir);
	const isWide = videoIs16x9 || thumbIs16x9;
	const mdPath = path.join(epDir, 'PUBLISH_INFO.md');
	if (!fs.existsSync(videoPath)) {
		throw new Error(`Final MP4 not found: ${videoPath}`);
	}
	const meta = parsePublishInfo(mdPath);
	const videoStat = fs.statSync(videoPath);
	const token = await getAccessToken();

	console.log(`Uploading ${epSlug} (${(videoStat.size / 1024 / 1024).toFixed(2)} MB)...`);
	console.log(`  Title:   ${meta.title}`);
	console.log(`  Privacy: ${privacy}${publishAt ? ` (publishAt=${publishAt})` : ''}`);

	const payload = {
		snippet: {
			title: meta.title,
			description: meta.description,
			tags: meta.tags,
			categoryId: '28',
			defaultLanguage: 'en-US',
			defaultAudioLanguage: 'en-US',
		},
		status: {
			privacyStatus: privacy,
			embeddable: true,
			publicStatsViewable: true,
			selfDeclaredMadeForKids: false,
			...(publishAt ? {publishAt} : {}),
		},
	};

	const initRes = await fetch(
		'https://www.googleapis.com/upload/youtube/v3/videos?uploadType=resumable&part=snippet,status',
		{
			method: 'POST',
			headers: {
				Authorization: `Bearer ${token}`,
				'Content-Type': 'application/json; charset=UTF-8',
				'X-Upload-Content-Length': String(videoStat.size),
				'X-Upload-Content-Type': 'video/mp4',
			},
			body: JSON.stringify(payload),
		},
	);
	if (!initRes.ok) {
		throw new Error(`Upload init failed (${initRes.status}): ${await initRes.text()}`);
	}
	const uploadUrl = initRes.headers.get('location');
	if (!uploadUrl) {
		throw new Error('YouTube API did not return resumable upload Location header.');
	}

	const fileBuffer = fs.readFileSync(videoPath);
	const putRes = await fetch(uploadUrl, {
		method: 'PUT',
		headers: {
			'Content-Type': 'video/mp4',
			'Content-Length': String(fileBuffer.length),
		},
		body: fileBuffer,
	});
	const uploaded = await putRes.json();
	if (!putRes.ok) {
		throw new Error(`Video binary upload failed (${putRes.status}): ${JSON.stringify(uploaded)}`);
	}
	const watchUrl = isWide ? `https://www.youtube.com/watch?v=${uploaded.id}` : `https://youtube.com/shorts/${uploaded.id}`;
	console.log(`\nUploaded successfully!`);
	console.log(`  Video ID:   ${uploaded.id}`);
	console.log(`  Status:     ${uploaded.status?.privacyStatus}${uploaded.status?.publishAt ? ` (publishAt=${uploaded.status.publishAt})` : ''}`);
	console.log(`  Studio URL: https://studio.youtube.com/video/${uploaded.id}/edit`);
	console.log(`  Watch URL:  ${watchUrl}`);

	if (fs.existsSync(thumbPath)) {
		for (let w = 0; w < 24; w++) {
			await new Promise((r) => setTimeout(r, 5000));
			try {
				const st = await ytApi(`videos?part=processingDetails&id=${encodeURIComponent(uploaded.id)}`, {token});
				const procStatus = st.items?.[0]?.processingDetails?.processingStatus;
				if (procStatus === 'succeeded' || procStatus === 'failed' || procStatus === 'terminated') {
					console.log(`  YouTube processing finished (${procStatus}) after ${(w + 1) * 5}s.`);
					break;
				}
			} catch {
				// ignore transient poll errors
			}
		}
		try {
			await uploadThumbnail(token, uploaded.id, thumbPath);
		} catch (err) {
			console.log(`  Note: thumbnail could not be attached automatically: ${err.message}`);
		}
	}

	const locPath = path.join(epDir, 'localizations.json');
	if (fs.existsSync(locPath)) {
		try {
			await applyLocalizations(token, uploaded.id, locPath);
		} catch (err) {
			console.log(`  Note: localizations failed: ${err.message}`);
		}
	}

	if (postComment && meta.pinnedComment) {
		try {
			await ytApi('commentThreads?part=snippet', {
				method: 'POST',
				token,
				body: {
					snippet: {
						videoId: uploaded.id,
						topLevelComment: {snippet: {textOriginal: meta.pinnedComment}},
					},
				},
			});
			console.log(`  Posted top comment from PUBLISH_INFO.md.`);
		} catch (err) {
			console.log(`  Note: could not auto-post comment (video may still be private/processing): ${err.message}`);
		}
	}
}

async function cmdUpdate(args) {
	const videoId = args[0];
	const epSlug = (args[1] || '').toLowerCase();
	if (!videoId || !epSlug) {
		throw new Error('Usage: bun run yt update <videoId> <ep001> [--privacy private|unlisted|public] [--schedule ISO_UTC]');
	}
	let privacy = 'private';
	let publishAt = null;
	for (let i = 2; i < args.length; i++) {
		if (args[i] === '--privacy' && args[i + 1]) privacy = args[++i];
		else if (args[i] === '--schedule' && args[i + 1]) publishAt = args[++i];
	}
	if (publishAt) {
		privacy = 'private';
	}
	const mdPath = path.join(FINAL_ROOT, epSlug, 'PUBLISH_INFO.md');
	const meta = parsePublishInfo(mdPath);
	const token = await getAccessToken();
	const updated = await ytApi('videos?part=snippet,status', {
		method: 'PUT',
		token,
		body: {
			id: videoId,
			snippet: {
				title: meta.title,
				description: meta.description,
				tags: meta.tags,
				categoryId: '28',
				defaultLanguage: 'en-US',
				defaultAudioLanguage: 'en-US',
			},
			status: {
				privacyStatus: privacy,
				embeddable: true,
				publicStatsViewable: true,
				selfDeclaredMadeForKids: false,
				...(publishAt ? {publishAt} : {}),
			},
		},
	});
	console.log(`Updated ${epSlug} [${updated.id}]`);
	console.log(`  Title:  ${updated.snippet?.title}`);
	console.log(`  Status: ${updated.status?.privacyStatus}${updated.status?.publishAt ? ` (publishAt=${updated.status.publishAt})` : ''}`);
}

async function cmdComments(args) {
	const videoId = args[0];
	if (!videoId) throw new Error('Usage: bun run yt comments <videoId>');
	const token = await getAccessToken();
	const data = await ytApi(
		`commentThreads?part=snippet&videoId=${encodeURIComponent(videoId)}&maxResults=20&order=time`,
		{token},
	);
	for (const item of data.items || []) {
		const c = item.snippet.topLevelComment.snippet;
		console.log(`- [${item.id}] ${c.authorDisplayName}: ${c.textDisplay}`);
	}
}

async function main() {
	const [cmd, ...rest] = process.argv.slice(2);
	if (cmd === 'auth') return await cmdAuth();
	if (cmd === 'status') return await cmdStatus();
	if (cmd === 'upload') return await cmdUpload(rest);
	if (cmd === 'update') return await cmdUpdate(rest);
	if (cmd === 'thumb') return await cmdThumb(rest);
	if (cmd === 'localize') return await cmdLocalize(rest);
	if (cmd === 'unlist') return await cmdSetPrivacy(rest, 'unlisted');
	if (cmd === 'private') return await cmdSetPrivacy(rest, 'private');
	if (cmd === 'rebrand') return await cmdRebrand();
	if (cmd === 'comments') return await cmdComments(rest);
	console.log(
		[
			'Usage:',
			'  bun run yt auth',
			'  bun run yt status',
			'  bun run yt rebrand',
			'  bun run yt unlist <videoId1> [videoId2 ...]',
			'  bun run yt private <videoId1> [videoId2 ...]',
			'  bun run yt upload <ep001> [--privacy private|unlisted|public] [--schedule 2026-12-10T16:00:00Z] [--comment]',
			'  bun run yt update <videoId> <ep001> [--privacy private|unlisted|public] [--schedule 2026-12-10T16:00:00Z]',
			'  bun run yt localize <videoId> <ep001>',
			'  bun run yt thumb <videoId> <ep001>',
			'  bun run yt comments <videoId>',
		].join('\n'),
	);
}

main().catch((err) => {
	console.error('[yt] ERROR:', err.message);
	process.exit(1);
});
