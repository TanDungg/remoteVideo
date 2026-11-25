import {Audio} from '@remotion/media';
import type {Caption} from '@remotion/captions';
import {Highlight} from '@remotion/rough-notation';
import type React from 'react';
import {
	AbsoluteFill,
	Easing,
	Img,
	OffthreadVideo,
	Sequence,
	interpolate,
	staticFile,
	useCurrentFrame,
	useVideoConfig,
} from 'remotion';
import brandConfig from '../../brand.config.json';
import {evaluateShotPerformance} from '../character-engine';
import {headlineFont, numberFont} from '../fonts';
import {
	formatAudienceChapterTitle,
	getHeroOpeningJump,
	getSceneChoreography,
	getShotCameraTransform,
	getShotChoreography,
} from '../scene-choreography';
import {
	VOICE_LEAD_IN_FRAMES,
	type ShotWindow,
	alignShotsToAudio,
} from '../timing-helpers';
import type {SceneData, SfxType} from '../types';
import {CartoonEnvironment} from './CartoonEnvironment';
import {Mascot} from './Mascot';
import {NavyBackground} from './NavyBackground';
import {isSpeakingAtFrame, resolveSceneCaptions, SubtitleBar} from './SubtitleBar';
import {TelemetryHUD} from './TelemetryHUD';
import {Ep002SceneVisual} from './visuals/Ep002Visuals';
import {
	GenericSceneVisual,
	GravityMeterVisual,
	HookMoonVisual,
	JumpCompareVisual,
	LunarGroundHorizon,
	OutroBrandCard,
	WarningSpacesuitBanner,
} from './visuals/EpisodeVisuals';
import {ShotVisual} from './visuals/ShotVisual';

const SFX_URLS: Record<Exclude<SfxType, 'none'>, string> = {
	whoosh: 'https://remotion.media/whoosh.wav',
	whip: 'https://remotion.media/whip.wav',
	ding: 'https://remotion.media/ding.wav',
	'page-turn': 'https://remotion.media/page-turn.wav',
	'vine-boom': 'https://remotion.media/vine-boom.wav',
};

const renderHighlightedHeadline = ({
	headline,
	highlightText,
	highlightColor,
	progress,
	cartoonStyle,
}: {
	headline: string;
	highlightText: string;
	highlightColor: string;
	progress: number;
	cartoonStyle: boolean;
}) => {
	const idx = highlightText
		? headline.toLowerCase().indexOf(highlightText.toLowerCase())
		: -1;

	if (idx === -1) {
		return <span>{headline}</span>;
	}

	const before = headline.slice(0, idx);
	const match = headline.slice(idx, idx + highlightText.length);
	const after = headline.slice(idx + highlightText.length);

	const coveredRatio = Math.min(1, Math.max(0, progress * 2));

	if (cartoonStyle) {
		return (
			<>
				{before}
				<span
					style={{
						display: 'inline-block',
						color: highlightColor,
						scale: String(0.96 + coveredRatio * 0.04),
						filter: `drop-shadow(0 0 ${Math.round(8 * coveredRatio)}px ${highlightColor}55)`,
					}}
				>
					{match}
				</span>
				{after}
			</>
		);
	}

	return (
		<>
			{before}
			<Highlight color={highlightColor} progress={progress}>
				<span
					style={{
						position: 'relative',
						display: 'inline-block',
						padding: '0 8px',
					}}
				>
					<span style={{color: brandConfig.colors.white}}>{match}</span>
					<span
						aria-hidden="true"
						style={{
							position: 'absolute',
							inset: 0,
							padding: '0 8px',
							color: brandConfig.colors.navy,
							clipPath: `inset(0 ${(1 - coveredRatio) * 100}% 0 0)`,
						}}
					>
						{match}
					</span>
				</span>
			</Highlight>
			{after}
		</>
	);
};

type SceneHeaderProps = {
	readonly kicker: string;
	readonly headline: string;
	readonly highlightText: string;
	readonly highlightColor: string;
	readonly highlightProgress: number;
	readonly isWarning: boolean;
	readonly isShort: boolean;
	readonly fontSize: number;
	readonly alignCenter: boolean;
	readonly cartoonStyle: boolean;
};

const SceneHeader: React.FC<SceneHeaderProps> = ({
	kicker,
	headline,
	highlightText,
	highlightColor,
	highlightProgress,
	isWarning,
	isShort,
	fontSize,
	alignCenter,
	cartoonStyle,
}) => (
	<>
		{kicker ? (
			<div
				style={{
					backgroundColor: cartoonStyle
						? isWarning
							? brandConfig.colors.coral
							: '#0F172A'
						: isWarning
							? brandConfig.colors.coral
							: 'rgba(34, 211, 238, 0.18)',
					border: cartoonStyle
						? '4px solid #020617'
						: `2.5px solid ${
								isWarning ? brandConfig.colors.coral : brandConfig.colors.cyan
							}`,
					boxShadow: cartoonStyle
						? isWarning
							? '0 7px 0 #020617'
							: '0 7px 0 #020617, inset 0 0 0 3px #22D3EE'
						: undefined,
					color: cartoonStyle
						? isWarning
							? '#020617'
							: brandConfig.colors.cyan
						: isWarning
							? brandConfig.colors.navy
							: brandConfig.colors.cyan,
					fontFamily: numberFont.fontFamily,
					fontSize: isShort ? 42 : 34,
					fontWeight: 700,
					letterSpacing: '0.08em',
					textTransform: 'uppercase',
					padding: isShort ? '10px 34px' : '9px 26px',
					borderRadius: 999,
				}}
			>
				{kicker}
			</div>
		) : null}
		<h2
			style={{
				margin: 0,
				fontFamily: headlineFont.fontFamily,
				fontSize,
				fontWeight: 400,
				lineHeight: cartoonStyle ? 1.02 : 1.04,
				letterSpacing: cartoonStyle ? '0.03em' : '0.02em',
				color: brandConfig.colors.white,
				WebkitTextStroke: cartoonStyle
					? isShort
						? '13px #020617'
						: '9px #020617'
					: undefined,
				paintOrder: cartoonStyle ? 'stroke fill' : undefined,
				textShadow: cartoonStyle
					? isShort
						? '0 8px 0 #020617, 0 18px 26px rgba(2, 6, 23, 0.7)'
						: '0 6px 0 #020617, 0 14px 20px rgba(2, 6, 23, 0.7)'
					: undefined,
				textTransform: 'uppercase',
				textAlign: alignCenter ? 'center' : 'left',
			}}
		>
			{renderHighlightedHeadline({
				headline,
				highlightText,
				highlightColor,
				progress: highlightProgress,
				cartoonStyle,
			})}
		</h2>
	</>
);

type SemanticShotStageProps = {
	readonly shotWindow: ShotWindow;
	readonly totalShots: number;
	readonly scene: SceneData;
	readonly sceneIndex: number;
	readonly episodeSlug: string;
	readonly captions: readonly Caption[];
	readonly isShort: boolean;
	readonly enableVoice: boolean;
	readonly debugMode: boolean;
	readonly isLastScene: boolean;
	readonly audienceChapter: string | null;
};

const SemanticShotStage: React.FC<SemanticShotStageProps> = ({
	shotWindow,
	totalShots,
	scene,
	sceneIndex,
	episodeSlug,
	captions,
	isShort,
	enableVoice,
	debugMode,
	isLastScene,
	audienceChapter,
}) => {
	const frame = useCurrentFrame();
	const {fps} = useVideoConfig();
	const {shot, shotIndex, durationFrames, transitionInKind, transitionInFrames} =
		shotWindow;
	const globalSceneFrame = shotWindow.startFrame + frame;
	const isTalking = isSpeakingAtFrame(captions, globalSceneFrame, fps, enableVoice);
	const isWarning = shot.layout === 'warning-alert';
	const highlightColor = isWarning
		? brandConfig.colors.coral
		: brandConfig.colors.yellow;

	const shotChoreo = getShotChoreography({
		shot,
		shotIndex,
		sceneIndex,
		shotFrames: durationFrames,
		shotStartFrame: shotWindow.startFrame,
		captions,
		fps,
		sceneTriggerFallback: Math.round(durationFrames * 0.32),
	});

	const perf = shot.characterAnimation
		? evaluateShotPerformance({
				shot,
				scene,
				shotIndex,
				shotStartFrame: shotWindow.startFrame,
				shotFrames: durationFrames,
				frame,
				captions,
				fps,
				isShort,
				stageModeOverride: isShort
					? 'center'
					: shotChoreo.stageMode === 'mascot-right-interact'
						? 'right'
						: 'left',
			})
		: null;
	const rigState = perf?.rig ?? null;
	const worldEvents = perf?.worldEvents ?? [];
	const mascotShiftX = isShort && perf ? perf.anchorX - 540 : 0;

	const actionLower = shot.characterAction.toLowerCase();
	const ideaLower = shot.visualIdea.toLowerCase();
	const isOpeningShortJump =
		isShort &&
		sceneIndex === 0 &&
		shotIndex === 0 &&
		(shotChoreo.motion === 'jump-launch' ||
			shotChoreo.motion === 'hero-moon-leap' ||
			actionLower.includes('biggest jump') ||
			actionLower.includes('moon leap'));
	const heroJump = isOpeningShortJump ? getHeroOpeningJump(frame) : null;

	const showFlankingBeds =
		isShort && ideaLower.includes('around') && ideaLower.includes('bed');
	const showOppositeSunBody =
		isShort && ideaLower.includes('opposite sides');

	const cam = getShotCameraTransform({
		cameraDirection: shot.cameraDirection,
		frame,
		shotFrames: durationFrames,
		followOffsetY: heroJump ? heroJump.jumpY : null,
	});

	const enterT =
		transitionInFrames > 0
			? interpolate(frame, [0, transitionInFrames], [0, 1], {
					extrapolateLeft: 'clamp',
					extrapolateRight: 'clamp',
					easing: Easing.out(Easing.cubic),
				})
			: 1;
	const enterOpacity = transitionInKind === 'fade' ? enterT : 1;
	const enterX =
		transitionInKind === 'slide-left' ? interpolate(enterT, [0, 1], [64, 0]) : 0;
	const enterY =
		transitionInKind === 'slide-up' ? interpolate(enterT, [0, 1], [48, 0]) : 0;
	const enterScale =
		transitionInKind === 'morph' ? interpolate(enterT, [0, 1], [0.92, 1]) : 1;

	const highlightProgress =
		shotIndex === 0
			? interpolate(globalSceneFrame, [0, 14], [0.22, 1], {
					extrapolateLeft: 'clamp',
					extrapolateRight: 'clamp',
				})
			: 1;

	const headlineScale =
		sceneIndex === 0 && shotIndex === 0
			? 1
			: shotIndex === 0
				? interpolate(globalSceneFrame, [0, 12], [0.94, 1], {
						extrapolateLeft: 'clamp',
						extrapolateRight: 'clamp',
						easing: Easing.spring({damping: 15, stiffness: 200}),
					})
				: 1;

	const isFlippedRight =
		!isShort && shotChoreo.stageMode === 'mascot-right-interact';
	const isFlowShot = Boolean(shot.flowVideo || shot.shotImage);
	const shotDurationSec = Math.max(0.5, durationFrames / fps);
	const flowPlaybackRate =
		shot.flowVideo && shot.flowVideoDurationSec && shot.flowVideoDurationSec < shotDurationSec
			? Math.max(0.65, (shot.flowVideoDurationSec * 0.96) / shotDurationSec)
			: 1;

	return (
		<AbsoluteFill
			style={{
				overflow: 'hidden',
				opacity: enterOpacity,
				translate: `${enterX}px ${enterY}px`,
				scale: String(enterScale),
			}}
		>
			{isFlowShot ? (
				<>
					<AbsoluteFill style={{backgroundColor: '#040818'}}>
						{shot.flowVideo ? (
							<OffthreadVideo
								src={staticFile(shot.flowVideo)}
								muted
								playbackRate={flowPlaybackRate}
								style={{
									position: 'absolute',
									left: isShort ? -30 : -24,
									top: isShort ? -58 : -20,
									width: isShort ? 1140 : 1968,
									height: isShort ? 2010 : 1116,
									objectFit: 'cover',
								}}
							/>
						) : shot.shotImage ? (
							<Img
								src={staticFile(shot.shotImage)}
								style={{
									position: 'absolute',
									left: isShort ? -36 : -28,
									top: isShort ? -62 : -24,
									width: isShort ? 1152 : 1976,
									height: isShort ? 2020 : 1122,
									objectFit: 'cover',
									transformOrigin: '50% 56%',
									translate: `${cam.translateX * 0.5}px ${cam.translateY * 0.42}px`,
									scale: String(1.02 + (cam.scale - 1) * 0.6),
								}}
							/>
						) : null}

						{/* Top readability scrim blending sky cleanly behind 3D comic headlines */}
						<div
							style={{
								position: 'absolute',
								left: -40,
								right: -40,
								top: -30,
								height: isShort ? 520 : 340,
								background:
									'linear-gradient(180deg, #040818 0%, #040818 32%, rgba(4, 8, 24, 0.68) 64%, rgba(4, 8, 24, 0) 100%)',
							}}
						/>

						{/* Subtle bottom readability vignette behind subtitle bar */}
						<div
							style={{
								position: 'absolute',
								left: -40,
								right: -40,
								bottom: -30,
								height: isShort ? 360 : 210,
								background:
									'linear-gradient(0deg, rgba(2, 6, 23, 0.58) 0%, rgba(2, 6, 23, 0.18) 55%, rgba(2, 6, 23, 0) 100%)',
							}}
						/>
					</AbsoluteFill>

					<div
						style={{
							position: 'absolute',
							top: 32,
							left: 40,
							fontFamily: numberFont.fontFamily,
							fontSize: 26,
							fontWeight: 700,
							letterSpacing: '0.1em',
							color: 'rgba(248, 250, 252, 0.76)',
							textShadow: '0 2px 0 #020617',
						}}
					>
						WHAT HAPPENS <span style={{color: '#22D3EE'}}>IF</span>
					</div>

					<div
						style={{
							position: 'absolute',
							top: shotIndex === 0 ? 78 : 86,
							left: 44,
							right: 44,
							display: 'flex',
							flexDirection: 'column',
							alignItems: isShort ? 'center' : 'flex-start',
							textAlign: isShort ? 'center' : 'left',
							gap: 14,
							scale: String(headlineScale),
						}}
					>
						{shotIndex === 0 ? (
							<SceneHeader
								kicker={scene.kicker}
								headline={scene.headline}
								highlightText={scene.highlightText}
								highlightColor={highlightColor}
								highlightProgress={highlightProgress}
								isWarning={isWarning}
								isShort={isShort}
								fontSize={isShort ? 98 : 80}
								alignCenter={isShort}
								cartoonStyle={true}
							/>
						) : shot.onScreenText ? (
							<SceneHeader
								kicker={scene.kicker}
								headline={shot.onScreenText.replace(/\|/g, ' · ')}
								highlightText=""
								highlightColor={highlightColor}
								highlightProgress={1}
								isWarning={isWarning}
								isShort={isShort}
								fontSize={isShort ? 84 : 68}
								alignCenter={isShort}
								cartoonStyle={true}
							/>
						) : null}
					</div>

					<TelemetryHUD
						telemetry={shot.hudTelemetry ?? null}
						durationFrames={durationFrames}
						isShort={isShort}
					/>
				</>
			) : isShort ? (
				<>
					<AbsoluteFill
						style={{
							translate: `${cam.translateX}px ${cam.translateY}px`,
							scale: String(cam.scale),
							transformOrigin: '50% 62%',
						}}
					>
						<CartoonEnvironment
							scene={scene}
							shot={shot}
							shotFrames={durationFrames}
							worldEvents={worldEvents}
							isShort={isShort}
							dangerTint={isWarning ? 0.08 : 0}
							useAiBackdrop={episodeSlug === 'ep003' || episodeSlug === 'ep005'}
						/>

						{showFlankingBeds ? (
							<>
								{[
									{side: 'left', label: 'SUNRISE #1', border: brandConfig.colors.yellow},
									{side: 'right', label: 'SUNRISE #2', border: brandConfig.colors.cyan},
								].map((item, idx) => (
									<div
										key={item.side}
										style={{
											position: 'absolute',
											[item.side]: 24,
											bottom: 585,
											width: 288,
											backgroundColor: '#0F172A',
											border: '4.5px solid #020617',
											boxShadow: `0 8px 0 #020617, inset 0 0 0 3.5px ${item.border}`,
											borderRadius: 26,
											padding: '18px 12px',
											display: 'flex',
											flexDirection: 'column',
											alignItems: 'center',
											gap: 10,
										}}
									>
										<svg width="164" height="106" viewBox="0 0 132 90">
											<circle cx="66" cy="22" r="15" fill={brandConfig.colors.yellow} stroke="#020617" strokeWidth="3.5" />
											<rect x="18" y="48" width="96" height="22" rx="7" fill="#1E293B" stroke="#020617" strokeWidth="5" />
											<rect x="18" y="48" width="96" height="22" rx="7" fill="none" stroke={item.border} strokeWidth="2.5" />
											<rect x="24" y="38" width="28" height="12" rx="5" fill={brandConfig.colors.white} stroke="#020617" strokeWidth="3" />
											<line x1="18" y1="70" x2="18" y2="82" stroke="#020617" strokeWidth="7" strokeLinecap="round" />
											<line x1="18" y1="70" x2="18" y2="82" stroke={item.border} strokeWidth="3.5" strokeLinecap="round" />
											<line x1="114" y1="70" x2="114" y2="82" stroke="#020617" strokeWidth="7" strokeLinecap="round" />
											<line x1="114" y1="70" x2="114" y2="82" stroke={item.border} strokeWidth="3.5" strokeLinecap="round" />
										</svg>
										<div style={{fontFamily: numberFont.fontFamily, fontSize: 25, fontWeight: 700, color: item.border, whiteSpace: 'nowrap', textShadow: '0 2px 0 #020617'}}>
											BED #{idx + 1} · {item.label}
										</div>
									</div>
								))}
							</>
						) : null}

						{showOppositeSunBody ? (
							<>
								{[
									{
										side: 'left',
										label: scene.visualConfig.leftLabel ?? 'SUNRISE',
										color: brandConfig.colors.yellow,
										isSun: true,
									},
									{
										side: 'right',
										label: scene.visualConfig.rightLabel ?? 'BODY CLOCK',
										color: brandConfig.colors.cyan,
										isSun: false,
									},
								].map((item) => (
									<div
										key={item.side}
										style={{
											position: 'absolute',
											[item.side]: 24,
											bottom: 585,
											width: 288,
											backgroundColor: '#0F172A',
											border: '4.5px solid #020617',
											boxShadow: `0 8px 0 #020617, inset 0 0 0 3.5px ${item.color}`,
											borderRadius: 26,
											padding: '22px 12px',
											display: 'flex',
											flexDirection: 'column',
											alignItems: 'center',
											gap: 12,
										}}
									>
										<svg width="104" height="104" viewBox="0 0 64 64">
											{item.label.toLowerCase().includes('moon') ? (
												<>
													<circle cx="32" cy="32" r="22" fill={brandConfig.colors.white} stroke="#020617" strokeWidth="4.5" />
													<circle cx="24" cy="24" r="4" fill="#94A3B8" />
													<circle cx="38" cy="36" r="5" fill="#94A3B8" />
												</>
											) : item.label.toLowerCase().includes('tide') || item.label.toLowerCase().includes('ocean') || item.label.toLowerCase().includes('wave') ? (
												<>
													<path d="M 8 36 Q 20 22 32 36 T 56 36" fill="none" stroke="#020617" strokeWidth="9.5" strokeLinecap="round" />
													<path d="M 8 36 Q 20 22 32 36 T 56 36" fill="none" stroke={item.color} strokeWidth="5.5" strokeLinecap="round" />
													<path d="M 8 48 Q 20 34 32 48 T 56 48" fill="none" stroke={brandConfig.colors.white} strokeWidth="4" strokeLinecap="round" opacity="0.85" />
												</>
											) : item.isSun ? (
												<>
													<circle cx="32" cy="32" r="21" fill={brandConfig.colors.yellow} stroke="#020617" strokeWidth="4.5" />
													<circle cx="26" cy="26" r="6" fill="#FEF08A" opacity="0.7" />
												</>
											) : (
												<>
													<circle cx="32" cy="32" r="24" fill="#1E293B" stroke="#020617" strokeWidth="5" />
													<circle cx="32" cy="32" r="21" fill="none" stroke={brandConfig.colors.cyan} strokeWidth="3.5" />
													<line x1="32" y1="32" x2="32" y2="16" stroke={brandConfig.colors.white} strokeWidth="4" strokeLinecap="round" />
													<line x1="32" y1="32" x2="44" y2="32" stroke={brandConfig.colors.cyan} strokeWidth="4" strokeLinecap="round" />
												</>
											)}
										</svg>
										<div style={{fontFamily: numberFont.fontFamily, fontSize: 34, fontWeight: 700, color: item.color, textTransform: 'uppercase', textShadow: '0 2px 0 #020617'}}>
											{item.label}
										</div>
									</div>
								))}
							</>
						) : null}

						<div
							style={{
								position: 'absolute',
								left: 0,
								right: 0,
								bottom: 445,
								display: 'flex',
								justifyContent: 'center',
								translate: `${mascotShiftX}px 0px`,
							}}
						>
							<Mascot
								pose={shot.characterPose}
								emotion={shot.characterEmotion}
								isTalking={isTalking}
								facing={shotChoreo.facing}
								size={isOpeningShortJump ? 535 : 515}
								motion={isOpeningShortJump ? 'jump-launch' : shotChoreo.motion}
								prop={shotChoreo.prop}
								triggerFrame={shotChoreo.triggerFrame}
								lookX={shotChoreo.lookX}
								lookY={shotChoreo.lookY}
								spacesuitOutline={false}
								rigState={rigState}
							/>
						</div>
					</AbsoluteFill>

					<div
						style={{
							position: 'absolute',
							top: 32,
							left: 40,
							fontFamily: numberFont.fontFamily,
							fontSize: 26,
							fontWeight: 700,
							letterSpacing: '0.1em',
							color: 'rgba(248, 250, 252, 0.72)',
							textShadow: '0 2px 0 #020617',
						}}
					>
						WHAT HAPPENS <span style={{color: '#22D3EE'}}>IF</span>
					</div>

					<div
						style={{
							position: 'absolute',
							top: shotIndex === 0 ? 84 : 94,
							left: 44,
							right: 44,
							display: 'flex',
							flexDirection: 'column',
							alignItems: 'center',
							textAlign: 'center',
							gap: 14,
							scale: String(headlineScale),
						}}
					>
						{shotIndex === 0 ? (
							<SceneHeader
								kicker={scene.kicker}
								headline={scene.headline}
								highlightText={scene.highlightText}
								highlightColor={highlightColor}
								highlightProgress={highlightProgress}
								isWarning={isWarning}
								isShort={true}
								fontSize={102}
								alignCenter={true}
								cartoonStyle={true}
							/>
						) : scene.kicker ? (
							<div
								style={{
									backgroundColor: isWarning ? brandConfig.colors.coral : '#0F172A',
									border: '4px solid #020617',
									boxShadow: isWarning
										? '0 7px 0 #020617'
										: '0 7px 0 #020617, inset 0 0 0 3px #22D3EE',
									color: isWarning ? '#020617' : brandConfig.colors.cyan,
									fontFamily: numberFont.fontFamily,
									fontSize: 38,
									fontWeight: 700,
									letterSpacing: '0.08em',
									textTransform: 'uppercase',
									padding: '10px 32px',
									borderRadius: 999,
								}}
							>
								{scene.kicker}
							</div>
						) : null}
						<div style={{width: '100%', marginTop: 8}}>
							<ShotVisual
								shot={shot}
								scene={scene}
								shotFrames={durationFrames}
								triggerFrame={shotChoreo.triggerFrame}
								worldEvents={worldEvents}
								isShort={true}
								isLastScene={isLastScene}
								isLastShot={shotIndex === totalShots - 1}
							/>
						</div>
					</div>
				</>
			) : (
				<AbsoluteFill
					style={{
						translate: `${cam.translateX}px ${cam.translateY}px`,
						scale: String(cam.scale),
						transformOrigin: '50% 62%',
					}}
				>
					<CartoonEnvironment
						scene={scene}
						shot={shot}
						shotFrames={durationFrames}
						worldEvents={worldEvents}
						isShort={false}
						dangerTint={isWarning ? 0.08 : 0}
						useAiBackdrop={episodeSlug === 'ep004'}
					/>
					<div
						style={{
							position: 'absolute',
							inset: 0,
							padding: '62px 86px 144px 86px',
							display: 'flex',
							flexDirection: isFlippedRight ? 'row-reverse' : 'row',
							alignItems: 'center',
							gap: 48,
						}}
					>
						<div
							style={{
								width: shotChoreo.stageMode === 'zoom-focus' ? '26%' : '30%',
								height: '100%',
								display: 'flex',
								flexDirection: 'column',
								alignItems: 'center',
								justifyContent: 'space-between',
								paddingTop: 6,
								paddingBottom: 12,
							}}
						>
							{audienceChapter ? (
								<div
									style={{
										alignSelf: isFlippedRight ? 'flex-end' : 'flex-start',
										backgroundColor: '#0F172A',
										border: '3.5px solid #020617',
										boxShadow: '0 6px 0 #020617, inset 0 0 0 2.5px rgba(34, 211, 238, 0.5)',
										borderRadius: 999,
										padding: '7px 20px',
										fontFamily: numberFont.fontFamily,
										fontSize: 22,
										fontWeight: 700,
										letterSpacing: '0.08em',
										color: '#E2E8F0',
										textTransform: 'uppercase',
									}}
								>
									{audienceChapter}
								</div>
							) : (
								<div style={{height: 44}} />
							)}
							<Mascot
								pose={shot.characterPose}
								emotion={shot.characterEmotion}
								isTalking={isTalking}
								facing={shotChoreo.facing}
								size={shotChoreo.stageMode === 'zoom-focus' ? 430 : 465}
								motion={shotChoreo.motion}
								prop={shotChoreo.prop}
								triggerFrame={shotChoreo.triggerFrame}
								lookX={shotChoreo.lookX}
								lookY={shotChoreo.lookY}
								spacesuitOutline={false}
								rigState={rigState}
							/>
						</div>

						<div
							style={{
								width: shotChoreo.stageMode === 'zoom-focus' ? '74%' : '70%',
								display: 'flex',
								flexDirection: 'column',
								alignItems: 'flex-start',
								gap: 18,
							}}
						>
							<SceneHeader
								kicker={scene.kicker}
								headline={scene.headline}
								highlightText={scene.highlightText}
								highlightColor={highlightColor}
								highlightProgress={highlightProgress}
								isWarning={isWarning}
								isShort={false}
								fontSize={shotIndex === 0 ? 84 : 74}
								alignCenter={false}
								cartoonStyle={true}
							/>
							<div style={{width: '100%'}}>
								<ShotVisual
									shot={shot}
									scene={scene}
									shotFrames={durationFrames}
									triggerFrame={shotChoreo.triggerFrame}
									worldEvents={worldEvents}
									isShort={false}
									isLastScene={isLastScene}
									isLastShot={shotIndex === totalShots - 1}
								/>
							</div>
						</div>
					</div>
				</AbsoluteFill>
			)}

			{perf && perf.unsupportedActions.length > 0 ? (
				<div
					style={{
						position: 'absolute',
						top: 66,
						left: 36,
						right: 36,
						backgroundColor: 'rgba(153, 27, 27, 0.94)',
						border: '3px solid #FB7185',
						borderRadius: 16,
						padding: '12px 18px',
						fontFamily: numberFont.fontFamily,
						fontSize: 22,
						fontWeight: 700,
						color: '#F8FAFC',
						zIndex: 50,
					}}
				>
					[REVIEW REQUIRED] Unsupported action &ldquo;{perf.unsupportedActions[0].actionType}&rdquo; in {perf.unsupportedActions[0].shotId} — Suggested: &ldquo;{perf.unsupportedActions[0].suggestedAction}&rdquo;
				</div>
			) : null}

			{debugMode ? (
				<>
					{rigState?.activeTargetCoord ? (
						<div
							style={{
								position: 'absolute',
								left: rigState.activeTargetCoord.x - 18,
								top: rigState.activeTargetCoord.y - 18,
								width: 36,
								height: 36,
								borderRadius: 999,
								border: '3px solid #FACC15',
								backgroundColor: 'rgba(250, 204, 21, 0.22)',
								pointerEvents: 'none',
							}}
						/>
					) : null}
					<div
						style={{
							position: 'absolute',
							top: 18,
							right: 22,
							backgroundColor: 'rgba(2, 6, 23, 0.9)',
							border: '1.5px solid #22D3EE',
							borderRadius: 8,
							padding: '8px 14px',
							fontFamily: numberFont.fontFamily,
							fontSize: 17,
							fontWeight: 700,
							color: '#22D3EE',
							maxWidth: isShort ? 780 : 1200,
						}}
					>
						{shot.shotId.toUpperCase()} · ACT: {rigState ? rigState.activeActionType : shotChoreo.motion}
						{rigState?.activeTargetId ? ` -> ${rigState.activeTargetId}` : ''} · STATE: {rigState ? rigState.postureLabel : shot.characterPose} · F:{frame}/{durationFrames}
					</div>
				</>
			) : null}
		</AbsoluteFill>
	);
};

type SceneRendererProps = {
	readonly scene: SceneData;
	readonly sceneIndex: number;
	readonly sceneFrames: number;
	readonly episodeSlug: string;
	readonly isShort: boolean;
	readonly voiceFrames: number;
	readonly enableVoice: boolean;
	readonly enableSfx: boolean;
	readonly debugMode: boolean;
	readonly voiceoverExt: 'wav' | 'mp3';
	readonly isLastScene: boolean;
};

export const SceneRenderer: React.FC<SceneRendererProps> = ({
	scene,
	sceneIndex,
	sceneFrames,
	episodeSlug,
	isShort,
	voiceFrames,
	enableVoice,
	enableSfx,
	debugMode,
	voiceoverExt,
	isLastScene,
}) => {
	const frame = useCurrentFrame();
	const {fps} = useVideoConfig();

	const captions = resolveSceneCaptions(
		episodeSlug,
		scene.id,
		scene.narration,
		voiceFrames,
		fps,
	);
	const isTalking = isSpeakingAtFrame(captions, frame, fps, enableVoice);
	const choreo = getSceneChoreography({
		episodeSlug,
		scene,
		sceneIndex,
		captions,
		fps,
	});

	const headlineScale = interpolate(frame, [0, 12], [0.92, 1], {
		extrapolateLeft: 'clamp',
		extrapolateRight: 'clamp',
		easing: Easing.spring({damping: 15, stiffness: 200}),
	});

	const highlightProgress = interpolate(frame, [0, 16], [0, 1], {
		extrapolateLeft: 'clamp',
		extrapolateRight: 'clamp',
	});

	const isEp001 = episodeSlug === 'ep001';
	const isHeroMoonOpening = isEp001 && scene.id === 'scene-01';
	const heroJump = isHeroMoonOpening ? getHeroOpeningJump(frame) : null;

	// Camera pan gently tracks upward with the giant lunar jump and settles on touchdown
	const camFollowY = heroJump ? -heroJump.jumpY * 0.42 : 0;
	const camFollowScale = heroJump ? 1 - (heroJump.jumpY / -365) * 0.04 : 1;

	const shots = scene.shots ?? [];
	const hasSemanticShots = shots.length > 0;
	const shotWindows = hasSemanticShots
		? alignShotsToAudio({
				shots,
				captions,
				sceneFrames,
				fps,
			})
		: [];

	const activeShotWindow = hasSemanticShots
		? (shotWindows.find((w) => frame >= w.startFrame && frame < w.endFrame) ??
			shotWindows[shotWindows.length - 1])
		: null;

	const isWarning = activeShotWindow
		? activeShotWindow.shot.layout === 'warning-alert'
		: scene.layout === 'warning-alert';
	const dangerTint = isWarning
		? 0.05 + ((Math.sin(frame * 0.25) + 1) * 0.5) * 0.07
		: 0;

	const highlightColor = isWarning
		? brandConfig.colors.coral
		: brandConfig.colors.yellow;

	const sfxSrc = scene.sfx !== 'none' ? SFX_URLS[scene.sfx] : null;
	const sfxFrom = scene.sfx === 'ding' ? 14 : 2;
	// Compensate for dual-mono (+3 dB) center summing so final stereo MP4 stays at ~-16 LUFS / <= -1.5 dBTP
	const voiceVolume = 0.76;
	const sfxVolume = scene.sfx === 'vine-boom' ? 0.1 : 0.12;

	const zoomScale =
		!isShort && choreo.stageMode === 'zoom-focus'
			? interpolate(frame, [0, Math.max(40, voiceFrames)], [1, 1.045], {
					extrapolateLeft: 'clamp',
					extrapolateRight: 'clamp',
					easing: Easing.out(Easing.quad),
				})
			: 1;

	const audienceChapter = formatAudienceChapterTitle(scene.chapter);

	const renderHeader = (fontSize: number, alignCenter: boolean) => (
		<SceneHeader
			kicker={scene.kicker}
			headline={scene.headline}
			highlightText={scene.highlightText}
			highlightColor={highlightColor}
			highlightProgress={highlightProgress}
			isWarning={isWarning}
			isShort={isShort}
			fontSize={fontSize}
			alignCenter={alignCenter}
			cartoonStyle={false}
		/>
	);

	const renderVisual = () => {
		if (!isEp001) {
			return (
				<Ep002SceneVisual
					scene={scene}
					captions={captions}
					stageMode={choreo.stageMode}
					totalSceneFrames={sceneFrames}
				/>
			);
		}
		if (scene.layout === 'hook-title') {
			return <HookMoonVisual />;
		}
		if (
			scene.layout === 'stat-counter' &&
			scene.visualConfig.statFrom !== null &&
			scene.visualConfig.statTo !== null
		) {
			return (
				<GravityMeterVisual
					statFrom={scene.visualConfig.statFrom}
					statTo={scene.visualConfig.statTo}
					statUnit={scene.visualConfig.statUnit ?? ''}
					triggerFrame={choreo.triggerFrame}
				/>
			);
		}
		if (scene.layout === 'split-compare') {
			return (
				<JumpCompareVisual
					leftLabel={scene.visualConfig.leftLabel ?? 'Before'}
					rightLabel={scene.visualConfig.rightLabel ?? 'After'}
				/>
			);
		}
		if (scene.layout === 'warning-alert') {
			return <WarningSpacesuitBanner triggerFrame={choreo.triggerFrame} />;
		}
		if (scene.layout === 'outro-twist') {
			return <OutroBrandCard totalSceneFrames={sceneFrames} />;
		}
		return <GenericSceneVisual scene={scene} />;
	};

	const isFlippedRight = !isShort && choreo.stageMode === 'mascot-right-interact';

	return (
		<AbsoluteFill>
			<NavyBackground showStars dangerTint={dangerTint} />

			{enableSfx && sfxSrc ? (
				<Audio from={sfxFrom} src={sfxSrc} volume={sfxVolume} />
			) : null}

			{enableVoice ? (
				<Audio
					from={VOICE_LEAD_IN_FRAMES}
					src={staticFile(`voiceover/${episodeSlug}/${scene.id}.${voiceoverExt}`)}
					volume={voiceVolume}
				/>
			) : null}

			{hasSemanticShots ? (
				shotWindows.map((shotWindow) => (
					<Sequence
						key={shotWindow.shot.shotId}
						from={shotWindow.startFrame}
						durationInFrames={shotWindow.durationFrames}
						layout="none"
					>
						<SemanticShotStage
							shotWindow={shotWindow}
							totalShots={shotWindows.length}
							scene={scene}
							sceneIndex={sceneIndex}
							episodeSlug={episodeSlug}
							captions={captions}
							isShort={isShort}
							enableVoice={enableVoice}
							debugMode={debugMode}
							isLastScene={isLastScene}
							audienceChapter={audienceChapter}
						/>
					</Sequence>
				))
			) : isShort ? (
				<>
					{/* Subtle persistent top-corner brand watermark on EP001 Shorts */}
					<div
						style={{
							position: 'absolute',
							top: 34,
							left: 40,
							fontFamily: numberFont.fontFamily,
							fontSize: 22,
							fontWeight: 700,
							letterSpacing: '0.1em',
							color: 'rgba(248, 250, 252, 0.45)',
						}}
					>
						WHAT HAPPENS <span style={{color: 'rgba(34, 211, 238, 0.72)'}}>IF</span>
					</div>

					{/* Camera-follow world layer for opening jump + lunar ground & hero Mascot */}
					<AbsoluteFill
						style={{
							translate: `0px ${camFollowY}px`,
							scale: String(camFollowScale),
							transformOrigin: '50% 65%',
						}}
					>
						{isEp001 &&
						(scene.id === 'scene-01' ||
							scene.id === 'scene-04' ||
							scene.id === 'scene-05') ? (
							<LunarGroundHorizon />
						) : null}

						<div
							style={{
								position: 'absolute',
								left: 0,
								right: 0,
								bottom: 438,
								display: 'flex',
								justifyContent: 'center',
							}}
						>
							<Mascot
								pose={scene.characterPose}
								emotion={scene.characterEmotion}
								isTalking={isTalking}
								facing={choreo.facing}
								size={isHeroMoonOpening ? 405 : 375}
								motion={choreo.motion}
								prop={choreo.prop}
								triggerFrame={choreo.triggerFrame}
								lookX={choreo.lookX}
								lookY={choreo.lookY}
								spacesuitOutline={isEp001 && scene.layout === 'warning-alert'}
								rigState={null}
							/>
						</div>
					</AbsoluteFill>

					{/* Stable Header + Supporting Infographic above camera layer */}
					<div
						style={{
							position: 'absolute',
							top: 125,
							left: 64,
							right: 64,
							display: 'flex',
							flexDirection: 'column',
							alignItems: 'center',
							textAlign: 'center',
							gap: 16,
							scale: String(headlineScale),
						}}
					>
						{renderHeader(96, true)}
						<div style={{width: '100%', marginTop: 10}}>{renderVisual()}</div>
					</div>
				</>
			) : (
				/* Long-form 16:9 dynamic choreography staging */
				<div
					style={{
						position: 'absolute',
						inset: 0,
						padding: '62px 86px 144px 86px',
						display: 'flex',
						flexDirection: isFlippedRight ? 'row-reverse' : 'row',
						alignItems: 'center',
						gap: 48,
						scale: String(zoomScale),
					}}
				>
					<div
						style={{
							width: choreo.stageMode === 'zoom-focus' ? '26%' : '30%',
							height: '100%',
							display: 'flex',
							flexDirection: 'column',
							alignItems: 'center',
							justifyContent: 'space-between',
							paddingTop: 6,
							paddingBottom: 12,
						}}
					>
						{audienceChapter ? (
							<div
								style={{
									alignSelf: isFlippedRight ? 'flex-end' : 'flex-start',
									backgroundColor: 'rgba(15, 23, 42, 0.8)',
									border: '2px solid rgba(148, 163, 184, 0.3)',
									borderRadius: 999,
									padding: '7px 20px',
									fontFamily: numberFont.fontFamily,
									fontSize: 22,
									fontWeight: 700,
									letterSpacing: '0.08em',
									color: '#CBD5E1',
									textTransform: 'uppercase',
								}}
							>
								{audienceChapter}
							</div>
						) : (
							<div style={{height: 44}} />
						)}
						<Mascot
							pose={scene.characterPose}
							emotion={scene.characterEmotion}
							isTalking={isTalking}
							facing={choreo.facing}
							size={choreo.stageMode === 'zoom-focus' ? 390 : 455}
							motion={choreo.motion}
							prop={choreo.prop}
							triggerFrame={choreo.triggerFrame}
							lookX={choreo.lookX}
							lookY={choreo.lookY}
							spacesuitOutline={false}
							rigState={null}
						/>
					</div>

					<div
						style={{
							width: choreo.stageMode === 'zoom-focus' ? '74%' : '70%',
							display: 'flex',
							flexDirection: 'column',
							alignItems: 'flex-start',
							gap: 18,
						}}
					>
						{renderHeader(82, false)}
						<div style={{width: '100%'}}>{renderVisual()}</div>
					</div>
				</div>
			)}

			{!hasSemanticShots && debugMode ? (
				<div
					style={{
						position: 'absolute',
						top: 18,
						right: 22,
						backgroundColor: 'rgba(2, 6, 23, 0.88)',
						border: '1.5px solid #22D3EE',
						borderRadius: 8,
						padding: '6px 12px',
						fontFamily: numberFont.fontFamily,
						fontSize: 18,
						fontWeight: 700,
						color: '#22D3EE',
					}}
				>
					{scene.id.toUpperCase()} · {scene.chapter} · {scene.layout} · {choreo.stageMode} · {choreo.motion}
				</div>
			) : null}

			<SubtitleBar
				episodeSlug={episodeSlug}
				sceneId={scene.id}
				narration={scene.narration}
				voiceFrames={voiceFrames}
				isShort={isShort}
				cartoonStyle={hasSemanticShots}
				bottomOffset={
					isShort && shots.some((sh) => Boolean(sh.flowVideo || sh.shotImage))
						? 148
						: null
				}
			/>
		</AbsoluteFill>
	);
};
