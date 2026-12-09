import React from 'react';
import {AbsoluteFill} from 'remotion';
import {captionFont} from '../fonts';
import type {WordCaption} from '../types';

type WordCaptionsProps = {
	readonly captions: readonly WordCaption[];
	readonly currentMs: number;
};

type CaptionChunk = {
	readonly words: readonly {readonly text: string; readonly globalIndex: number}[];
};

const CLAUSE_END_RE = /[.,!?;:—–-]$/;
const STRIP_PUNCT_RE = /[.,;:—–-]+$/g;
const INTERNAL_CLAUSE_SPLIT_RE = /[—–]+|\.\.\.|(?<=[A-Za-z])[.,!?;:](?=[A-Za-z])/;

export const WordCaptions: React.FC<WordCaptionsProps> = ({captions: rawCaptions, currentMs}) => {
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
	if (captions.length === 0) return null;

	const chunks: CaptionChunk[] = [];
	let current: {text: string; globalIndex: number}[] = [];

	for (let i = 0; i < captions.length; i++) {
		const raw = captions[i].text.trim();
		if (!raw) continue;
		const display = raw.replace(STRIP_PUNCT_RE, '') || raw;
		current.push({text: display, globalIndex: i});

		const endsClause = CLAUSE_END_RE.test(raw);
		const prevGapLarge = i + 1 < captions.length && captions[i + 1].startMs - captions[i].endMs > 280;
		const charCount = current.reduce((sum, w) => sum + w.text.length, 0);
		if (endsClause || prevGapLarge || current.length >= 3 || charCount >= 16) {
			chunks.push({words: current});
			current = [];
		}
	}
	if (current.length > 0) {
		chunks.push({words: current});
	}

	let activeIndex = captions.findIndex((c) => currentMs >= c.startMs && currentMs <= c.endMs);
	if (activeIndex < 0) {
		const nextIdx = captions.findIndex((c) => currentMs < c.startMs);
		activeIndex = nextIdx < 0 ? captions.length - 1 : Math.max(0, nextIdx - 1);
	}

	const activeChunk =
		chunks.find((ch) => ch.words.some((w) => w.globalIndex === activeIndex)) ??
		chunks.find((ch) => ch.words[ch.words.length - 1].globalIndex >= activeIndex) ??
		chunks[chunks.length - 1];

	if (!activeChunk) return null;

	return (
		<AbsoluteFill style={{pointerEvents: 'none', justifyContent: 'flex-end', alignItems: 'center', paddingBottom: 320}}>
			<div
				style={{
					display: 'flex',
					flexWrap: 'wrap',
					justifyContent: 'center',
					columnGap: '26px',
					rowGap: '12px',
					maxWidth: 940,
					padding: '0 32px',
				}}
			>
				{activeChunk.words.map((word) => {
					const isCurrent = word.globalIndex === activeIndex;
					return (
						<span
							key={word.globalIndex}
							style={{
								fontFamily: captionFont.fontFamily,
								fontSize: 82,
								lineHeight: 1.05,
								textTransform: 'uppercase',
								color: isCurrent ? '#FACC15' : '#FFFFFF',
								transform: isCurrent ? 'scale(1.08)' : 'scale(1)',
								WebkitTextStroke: '10px #000000',
								paintOrder: 'stroke fill',
								textShadow: '0 6px 0 #000000, 0 12px 24px rgba(0,0,0,0.65)',
							}}
						>
							{word.text}
						</span>
					);
				})}
			</div>
		</AbsoluteFill>
	);
};
