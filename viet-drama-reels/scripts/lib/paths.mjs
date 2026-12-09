import fs from 'node:fs';
import path from 'node:path';

/**
 * Resolve where Flow packs, downloaded clips, and final rendered videos are stored.
 * Priority:
 *   1. process.env.STORAGE_ROOT
 *   2. brand.storageRoot (only if that path or its drive/root exists on this OS)
 *   3. <projectRoot>/storage (portable fallback for any new machine)
 */
export function resolveStorageRoot(projectRoot, brand) {
	if (process.env.STORAGE_ROOT && process.env.STORAGE_ROOT.trim()) {
		return path.resolve(process.env.STORAGE_ROOT.trim());
	}
	const configured = brand?.storageRoot;
	if (configured) {
		const isWinAbs = /^[A-Za-z]:[\\/]/.test(configured);
		if (isWinAbs) {
			if (process.platform === 'win32') {
				const driveRoot = configured.slice(0, 3);
				if (fs.existsSync(driveRoot)) {
					return configured;
				}
			}
		} else if (path.isAbsolute(configured)) {
			const parentRoot = path.parse(configured).root;
			if (fs.existsSync(parentRoot)) {
				return configured;
			}
		} else {
			return path.resolve(projectRoot, configured);
		}
	}
	const fallback = path.join(projectRoot, 'storage');
	console.log(`[paths] storageRoot "${configured || ''}" unavailable on this machine -> using ${fallback}`);
	return fallback;
}

/**
 * Auto-detect Google Chrome / Chromium executable across Windows, macOS, and Linux.
 */
export function resolveChromeExe() {
	if (process.env.CHROME_EXE && fs.existsSync(process.env.CHROME_EXE)) {
		return process.env.CHROME_EXE;
	}
	const candidates =
		process.platform === 'win32'
			? [
					'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
					'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
					process.env.LOCALAPPDATA
						? path.join(process.env.LOCALAPPDATA, 'Google', 'Chrome', 'Application', 'chrome.exe')
						: '',
				]
			: process.platform === 'darwin'
				? ['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome']
				: ['/usr/bin/google-chrome', '/usr/bin/google-chrome-stable', '/usr/bin/chromium', '/usr/bin/chromium-browser'];

	for (const candidate of candidates) {
		if (candidate && fs.existsSync(candidate)) {
			return candidate;
		}
	}
	throw new Error('Google Chrome executable not found. Install Chrome or set CHROME_EXE env var.');
}

/**
 * Resolve the dedicated Chrome profile directory used for Google Flow upload/download scripts.
 */
export function resolveChromeProfileDir(projectRoot) {
	if (process.env.FLOW_CHROME_PROFILE && process.env.FLOW_CHROME_PROFILE.trim()) {
		return path.resolve(process.env.FLOW_CHROME_PROFILE.trim());
	}
	const sharedSibling = path.resolve(projectRoot, '..', 'what-happens-if', '.chrome-agent-profile');
	if (fs.existsSync(sharedSibling)) {
		return sharedSibling;
	}
	return path.join(projectRoot, '.chrome-agent-profile');
}
