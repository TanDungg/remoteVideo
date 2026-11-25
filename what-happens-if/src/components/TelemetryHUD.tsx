import type React from 'react';
import {Easing, interpolate, useCurrentFrame} from 'remotion';
import brandConfig from '../../brand.config.json';
import {bodyFont, numberFont} from '../fonts';
import type {HudTelemetry} from '../types';

type TelemetryHUDProps = {
	readonly telemetry: HudTelemetry | null;
	readonly durationFrames: number;
	readonly isShort: boolean;
};

const TONE_COLORS: Record<'cyan' | 'yellow' | 'coral', string> = {
	cyan: brandConfig.colors.cyan,
	yellow: brandConfig.colors.yellow,
	coral: brandConfig.colors.coral,
};

const formatCount = (value: number, decimals: number): string => {
	if (decimals > 0) {
		return value.toFixed(decimals);
	}
	return Math.round(value).toLocaleString('en-US');
};

/** Live telemetry HUD synced to shot frames for Minute Zero-style escalation shots (9:16 & 16:9). */
export const TelemetryHUD: React.FC<TelemetryHUDProps> = ({
	telemetry,
	durationFrames,
	isShort,
}) => {
	const frame = useCurrentFrame();

	if (!telemetry) {
		return null;
	}

	const progress = interpolate(frame, [0, Math.max(1, durationFrames - 4)], [0, 1], {
		extrapolateLeft: 'clamp',
		extrapolateRight: 'clamp',
		easing: Easing.inOut(Easing.quad),
	});

	const rawValue = interpolate(
		progress,
		[0, 1],
		[telemetry.valueFrom, telemetry.valueTo],
	);
	const decimals = telemetry.decimals ?? 0;
	const formattedValue = telemetry.valueOverrideText
		? telemetry.valueOverrideText
		: formatCount(rawValue, decimals);

	const markerY =
		10 +
		interpolate(
			progress,
			[0, 1],
			[telemetry.radarProgressFrom, telemetry.radarProgressTo],
		) *
			44;
	const toneColor = TONE_COLORS[telemetry.badgeTone ?? 'cyan'];
	const radarSize = isShort ? 46 : 42;

	const hasSecondary = Boolean(telemetry.secondaryEyebrow);
	const secVal =
		telemetry.secondaryValueFrom !== null &&
		telemetry.secondaryValueFrom !== undefined &&
		telemetry.secondaryValueTo !== null &&
		telemetry.secondaryValueTo !== undefined
			? formatCount(
					interpolate(
						progress,
						[0, 1],
						[telemetry.secondaryValueFrom, telemetry.secondaryValueTo],
					),
					0,
				)
			: null;

	return (
		<>
			{/* Primary Readout (Top-Left below 3D Comic Headline) */}
			<div
				style={{
					position: 'absolute',
					top: isShort ? 348 : 262,
					left: isShort ? 34 : 44,
					display: 'flex',
					flexDirection: 'column',
					alignItems: 'flex-start',
					gap: 6,
					padding: isShort ? '12px 18px' : '12px 20px',
					borderRadius: 20,
					backgroundColor: 'rgba(15, 23, 42, 0.8)',
					border: '3.5px solid #020617',
					boxShadow:
						'0 7px 0 rgba(2, 6, 23, 0.9), inset 0 0 0 2px rgba(34, 211, 238, 0.35)',
					pointerEvents: 'none',
					maxWidth: isShort ? 460 : 540,
				}}
			>
				<svg width={radarSize} height={radarSize} viewBox="0 0 64 64">
					<circle
						cx="32"
						cy="32"
						r="24"
						fill="rgba(2, 6, 23, 0.55)"
						stroke="rgba(248, 250, 252, 0.75)"
						strokeWidth="2.5"
					/>
					<circle
						cx="32"
						cy="32"
						r="15"
						fill="none"
						stroke="rgba(248, 250, 252, 0.38)"
						strokeWidth="1.5"
					/>
					<circle
						cx="32"
						cy="32"
						r="6"
						fill="none"
						stroke="rgba(250, 204, 21, 0.65)"
						strokeWidth="1.5"
					/>
					<line
						x1="32"
						y1="6"
						x2="32"
						y2="58"
						stroke="rgba(248, 250, 252, 0.25)"
						strokeWidth="1.5"
					/>
					<line
						x1="6"
						y1="32"
						x2="58"
						y2="32"
						stroke="rgba(248, 250, 252, 0.25)"
						strokeWidth="1.5"
					/>
					<circle
						cx="32"
						cy={markerY}
						r="4.5"
						fill={brandConfig.colors.yellow}
						stroke="#020617"
						strokeWidth="1.5"
					/>
				</svg>

				<div
					style={{
						fontFamily: bodyFont.fontFamily,
						fontSize: isShort ? 16 : 14,
						fontWeight: 700,
						letterSpacing: '0.12em',
						textTransform: 'uppercase',
						color: 'rgba(226, 232, 240, 0.85)',
					}}
				>
					{telemetry.eyebrow}
				</div>

				<div
					style={{
						fontFamily: numberFont.fontFamily,
						fontSize: telemetry.valueOverrideText
							? isShort
								? 34
								: 38
							: isShort
								? 48
								: 44,
						fontWeight: 700,
						lineHeight: 1.02,
						fontVariantNumeric: 'tabular-nums',
						color: brandConfig.colors.white,
						textShadow: '0 3px 0 #020617',
						whiteSpace: 'nowrap',
					}}
				>
					{formattedValue}{' '}
					<span style={{fontSize: isShort ? 26 : 24, color: brandConfig.colors.yellow}}>
						{telemetry.unit}
					</span>
				</div>

				<div
					style={{
						fontFamily: bodyFont.fontFamily,
						fontSize: isShort ? 17 : 16,
						fontWeight: 800,
						letterSpacing: '0.07em',
						textTransform: 'uppercase',
						color: '#F8FAFC',
					}}
				>
					{telemetry.locationLabel}
				</div>

				<div
					style={{
						fontFamily: bodyFont.fontFamily,
						fontSize: isShort ? 15 : 14,
						fontWeight: 600,
						letterSpacing: '0.07em',
						textTransform: 'uppercase',
						color: 'rgba(148, 163, 184, 0.95)',
					}}
				>
					{telemetry.contextLabel}
				</div>

				{telemetry.nextLabel ? (
					<div
						style={{
							marginTop: 4,
							paddingTop: 6,
							borderTop: '1.5px solid rgba(248, 250, 252, 0.18)',
							width: '100%',
							fontFamily: bodyFont.fontFamily,
							fontSize: 13,
							fontWeight: 700,
							letterSpacing: '0.08em',
							textTransform: 'uppercase',
							color: brandConfig.colors.cyan,
						}}
					>
						{telemetry.nextLabel}
					</div>
				) : null}

				{telemetry.badgeLabel ? (
					<div
						style={{
							marginTop: 2,
							display: 'inline-flex',
							alignItems: 'center',
							gap: 8,
							padding: '5px 13px',
							borderRadius: 999,
							backgroundColor: 'rgba(2, 6, 23, 0.88)',
							border: `2px solid ${toneColor}`,
							fontFamily: bodyFont.fontFamily,
							fontSize: isShort ? 16 : 14,
							fontWeight: 800,
							letterSpacing: '0.09em',
							textTransform: 'uppercase',
							color: '#F8FAFC',
						}}
					>
						<span
							style={{
								width: 10,
								height: 10,
								borderRadius: 999,
								backgroundColor: toneColor,
							}}
						/>
						{telemetry.badgeLabel}
					</div>
				) : null}
			</div>

			{/* Secondary Clock / Time-Dilation Readout (Top-Right on 16:9 Flagship Episodes) */}
			{hasSecondary && !isShort ? (
				<div
					style={{
						position: 'absolute',
						top: 32,
						right: 44,
						display: 'flex',
						flexDirection: 'column',
						alignItems: 'flex-end',
						gap: 4,
						padding: '12px 20px',
						borderRadius: 20,
						backgroundColor: 'rgba(15, 23, 42, 0.82)',
						border: '3.5px solid #020617',
						boxShadow:
							'0 7px 0 rgba(2, 6, 23, 0.9), inset 0 0 0 2px rgba(250, 204, 21, 0.35)',
						pointerEvents: 'none',
					}}
				>
					<div
						style={{
							fontFamily: bodyFont.fontFamily,
							fontSize: 14,
							fontWeight: 700,
							letterSpacing: '0.12em',
							textTransform: 'uppercase',
							color: brandConfig.colors.cyan,
						}}
					>
						{telemetry.secondaryEyebrow}
					</div>
					{secVal ? (
						<div
							style={{
								fontFamily: numberFont.fontFamily,
								fontSize: 38,
								fontWeight: 700,
								lineHeight: 1,
								fontVariantNumeric: 'tabular-nums',
								color: brandConfig.colors.yellow,
								textShadow: '0 3px 0 #020617',
								whiteSpace: 'nowrap',
							}}
						>
							{secVal}{' '}
							{telemetry.secondaryUnit ? (
								<span style={{fontSize: 22, color: brandConfig.colors.white}}>
									{telemetry.secondaryUnit}
								</span>
							) : null}
						</div>
					) : null}
					{telemetry.secondarySubLabel ? (
						<div
							style={{
								fontFamily: bodyFont.fontFamily,
								fontSize: 13,
								fontWeight: 700,
								letterSpacing: '0.09em',
								textTransform: 'uppercase',
								color: 'rgba(148, 163, 184, 0.95)',
							}}
						>
							{telemetry.secondarySubLabel}
						</div>
					) : null}
				</div>
			) : null}
		</>
	);
};
