import type {Caption} from '@remotion/captions';
import {fitText} from '@remotion/layout-utils';
import type React from 'react';
import {interpolate, spring, useCurrentFrame, useVideoConfig} from 'remotion';
import brandConfig from '../../brand.config.json';
import {bodyFont} from '../fonts';
import {ALL_EPISODE_CAPTIONS} from '../generated/captions-registry';
import {VOICE_LEAD_IN_FRAMES} from '../timing-helpers';

const COMBINE_TOKENS_MS = 740;
const CLAUSE_END_RE = /[.,!?;:—–-]$/;
const STRIP_PUNCT_RE = /[.,;:—–-]+$/g;
const INTERNAL_CLAUSE_SPLIT_RE = /[—–]+|\.\.\.|(?<=[A-Za-z])[.,!?;:](?=[A-Za-z])/;

type ClauseToken = {
	readonly text: string;
	readonly fromMs: number;
	readonly toMs: number;
};

type ClausePage = {
	readonly startMs: number;
	readonly text: string;
	readonly tokens: readonly ClauseToken[];
};

const buildClausePages = (rawCaptions: readonly Caption[]): ClausePage[] => {
	const captions: {text: string; startMs: number; endMs: number}[] = [];
	for (const cap of rawCaptions) {
		const raw = cap.text.trim();
		if (!raw) continue;
		const parts = raw.split(INTERNAL_CLAUSE_SPLIT_RE).filter(Boolean);
		if (parts.length <= 1) {
			captions.push({text: raw, startMs: cap.startMs, endMs: cap.endMs});
			continue;
		}
		const totalChars = Math.max(1, parts.reduce((sum, p) => sum + p.length, 0));
		const totalDur = Math.max(1, cap.endMs - cap.startMs);
		let cursor = cap.startMs;
		for (let p = 0; p < parts.length; p++) {
			const isLast = p === parts.length - 1;
			const nextEnd = isLast ? cap.endMs : cursor + Math.round((parts[p].length / totalChars) * totalDur);
			captions.push({
				text: isLast ? parts[p] : `${parts[p]}—`,
				startMs: cursor,
				endMs: nextEnd,
			});
			cursor = nextEnd;
		}
	}

	const pages: ClausePage[] = [];
	let currentTokens: ClauseToken[] = [];
	let pageStart = 0;

	const flush = () => {
		if (currentTokens.length === 0) return;
		pages.push({
			startMs: pageStart,
			text: currentTokens.map((t) => t.text).join(' '),
			tokens: currentTokens,
		});
		currentTokens = [];
	};

	for (let i = 0; i < captions.length; i++) {
		const raw = captions[i].text;
		const cleanText = raw.replace(STRIP_PUNCT_RE, '') || raw;
		if (currentTokens.length === 0) {
			pageStart = captions[i].startMs;
		}
		currentTokens.push({
			text: cleanText,
			fromMs: captions[i].startMs,
			toMs: captions[i].endMs,
		});

		const endsClause = CLAUSE_END_RE.test(raw);
		const elapsedMs = captions[i].endMs - pageStart;
		const nextGapMs = i + 1 < captions.length ? captions[i + 1].startMs - captions[i].endMs : 0;
		const charLen = currentTokens.reduce((s, t) => s + t.text.length, 0);
		if (endsClause || elapsedMs >= COMBINE_TOKENS_MS || nextGapMs > 280 || currentTokens.length >= 3 || charLen >= 18) {
			flush();
		}
	}
	flush();
	return pages;
};

const buildFallbackCaptions = (
	text: string,
	voiceFrames: number,
	fps: number,
): Caption[] => {
	const words = text.trim().split(/\s+/).filter(Boolean);
	const totalMs = Math.max(800, ((voiceFrames - 8) / fps) * 1000);
	const totalChars = words.reduce((sum, w) => sum + w.length, 0);
	let cursorMs = 55;

	return words.map((word, index) => {
		const share = (Math.max(1, word.length) / Math.max(1, totalChars)) * totalMs;
		const startMs = Math.round(cursorMs);
		const endMs = Math.round(cursorMs + share);
		cursorMs += share;
		return {
			text: index === 0 ? word : ` ${word}`,
			startMs,
			endMs,
			timestampMs: Math.round((startMs + endMs) / 2),
			confidence: null,
		};
	});
};

const captionsMatchText = (
	captions: readonly Caption[],
	text: string,
): boolean => {
	const clean = (s: string) =>
		s
			.replace(/[—-]/g, ' ')
			.replace(/\s+/g, ' ')
			.trim()
			.toLowerCase();
	return clean(captions.map((c) => c.text).join('')) === clean(text);
};

export const resolveSceneCaptions = (
	episodeSlug: string,
	sceneId: string,
	narration: string,
	voiceFrames: number,
	fps: number,
): readonly Caption[] => {
	const precomputed = ALL_EPISODE_CAPTIONS[episodeSlug]?.[sceneId];
	if (precomputed && captionsMatchText(precomputed, narration)) {
		return precomputed;
	}
	return buildFallbackCaptions(narration, voiceFrames, fps);
};

export const isSpeakingAtFrame = (
	captions: readonly Caption[],
	frame: number,
	fps: number,
	enabled: boolean,
): boolean => {
	if (!enabled) {
		return true;
	}
	const timeInMs = ((frame - VOICE_LEAD_IN_FRAMES) / fps) * 1000;
	if (timeInMs < 0) {
		return false;
	}
	return captions.some((c) => {
		const activeEnd = Math.min(c.endMs, c.startMs + 480);
		return timeInMs >= c.startMs && timeInMs <= activeEnd;
	});
};

type SubtitleBarProps = {
	readonly episodeSlug: string;
	readonly sceneId: string;
	readonly narration: string;
	readonly voiceFrames: number;
	readonly isShort: boolean;
	readonly cartoonStyle: boolean;
	readonly bottomOffset: number | null;
};

export const SubtitleBar: React.FC<SubtitleBarProps> = ({
	episodeSlug,
	sceneId,
	narration,
	voiceFrames,
	isShort,
	cartoonStyle,
	bottomOffset,
}) => {
	const frame = useCurrentFrame();
	const {fps} = useVideoConfig();

	if (!brandConfig.subtitles.enabled) {
		return null;
	}

	const captions = resolveSceneCaptions(
		episodeSlug,
		sceneId,
		narration,
		voiceFrames,
		fps,
	);
	const pages = buildClausePages(captions);

	if (pages.length === 0) {
		return null;
	}

	const timeInMs = ((frame - VOICE_LEAD_IN_FRAMES) / fps) * 1000;
	let currentPage = pages[0];
	let pageIndex = 0;

	for (let i = 0; i < pages.length; i++) {
		if (timeInMs >= pages[i].startMs) {
			currentPage = pages[i];
			pageIndex = i;
		}
	}

	const pageStartFrame =
		VOICE_LEAD_IN_FRAMES + Math.round((currentPage.startMs / 1000) * fps);
	const localFrame = Math.max(0, frame - pageStartFrame);
	const enterProgress = spring({
		frame: localFrame,
		fps,
		config: {damping: 20, stiffness: 260},
		durationInFrames: 5,
	});

	const upperPageText = currentPage.text.trim().toUpperCase();
	const lineWidthBudget = isShort ? 880 : 1340;
	const fitted = fitText({
		fontFamily: bodyFont.fontFamily,
		fontWeight: 800,
		letterSpacing: '0.03em',
		textTransform: 'uppercase',
		text: upperPageText,
		withinWidth: lineWidthBudget * 1.85,
	});
	const fontSize = isShort
		? Math.min(68, Math.max(50, fitted.fontSize))
		: Math.min(54, Math.max(40, fitted.fontSize));

	const yOffset = interpolate(enterProgress, [0, 1], [12, 0]);
	const scale = interpolate(enterProgress, [0, 1], [0.95, 1]);

	return (
		<div
			key={pageIndex}
			style={{
				position: 'absolute',
				left: isShort ? 48 : 150,
				right: isShort ? 88 : 150,
				bottom: bottomOffset ?? (isShort ? 250 : 48),
				display: 'flex',
				justifyContent: 'center',
				alignItems: 'center',
				translate: `0px ${yOffset}px`,
				scale: String(scale),
			}}
		>
			<div
				style={{
					backgroundColor: cartoonStyle ? '#0F172A' : 'rgba(15, 23, 42, 0.94)',
					border: cartoonStyle
						? '4.5px solid #020617'
						: '3.5px solid rgba(34, 211, 238, 0.48)',
					borderRadius: 28,
					padding: isShort ? '18px 34px' : '16px 34px',
					boxShadow: cartoonStyle
						? '0 8px 0 #020617, inset 0 0 0 3.5px #22D3EE'
						: '0 16px 40px rgba(2, 6, 23, 0.65)',
					fontFamily: bodyFont.fontFamily,
					fontWeight: cartoonStyle ? 800 : 700,
					fontSize,
					lineHeight: 1.2,
					letterSpacing: '0.03em',
					textTransform: 'uppercase',
					textAlign: 'center',
					display: 'flex',
					flexWrap: 'wrap',
					justifyContent: 'center',
					columnGap: isShort ? 18 : 22,
					rowGap: 6,
					maxWidth: isShort ? 940 : 1540,
				}}
			>
				{currentPage.tokens.map((token, idx) => {
					const isActive = timeInMs >= token.fromMs && timeInMs < token.toMs;
					return (
						<span
							key={`${token.fromMs}-${idx}`}
							style={{
								display: 'inline-block',
								color: isActive
									? brandConfig.subtitles.highlightColor
									: brandConfig.colors.white,
								fontWeight: cartoonStyle ? 900 : isActive ? 800 : 700,
								WebkitTextStroke: cartoonStyle ? '7px #020617' : undefined,
								paintOrder: cartoonStyle ? 'stroke fill' : undefined,
								textShadow: cartoonStyle ? '0 3px 0 #020617' : undefined,
								scale: isActive ? (cartoonStyle ? '1.05' : '1.03') : '1',
							}}
						>
							{token.text.trim().toUpperCase()}
						</span>
					);
				})}
			</div>
		</div>
	);
};
