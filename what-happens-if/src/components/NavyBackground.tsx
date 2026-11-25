import type React from 'react';
import {AbsoluteFill, useCurrentFrame} from 'remotion';
import brandConfig from '../../brand.config.json';

type NavyBackgroundProps = {
	readonly showStars?: boolean;
	readonly dangerTint?: number;
};

const STARS = [
	{x: 110, y: 140, r: 2.2, phase: 0},
	{x: 260, y: 95, r: 1.6, phase: 1.2},
	{x: 420, y: 190, r: 2.5, phase: 2.4},
	{x: 680, y: 120, r: 1.8, phase: 0.7},
	{x: 860, y: 175, r: 2.4, phase: 3.1},
	{x: 960, y: 310, r: 1.5, phase: 1.9},
	{x: 150, y: 420, r: 1.8, phase: 2.8},
	{x: 910, y: 510, r: 2.1, phase: 0.4},
	{x: 210, y: 690, r: 1.7, phase: 1.5},
	{x: 820, y: 780, r: 2.3, phase: 2.2},
	{x: 140, y: 980, r: 2.0, phase: 0.9},
	{x: 940, y: 1090, r: 1.6, phase: 2.6},
];

export const NavyBackground: React.FC<NavyBackgroundProps> = ({
	showStars = true,
	dangerTint = 0,
}) => {
	const frame = useCurrentFrame();

	return (
		<AbsoluteFill
			style={{
				backgroundColor: brandConfig.colors.navy,
				backgroundImage:
					'radial-gradient(circle at 50% 34%, #1E293B 0%, #0F172A 72%)',
				overflow: 'hidden',
			}}
		>
			{dangerTint > 0 ? (
				<AbsoluteFill
					style={{
						backgroundColor: brandConfig.colors.coral,
						opacity: dangerTint,
					}}
				/>
			) : null}

			{/* Subtle science grid */}
			<svg
				width="100%"
				height="100%"
				viewBox="0 0 1080 1920"
				preserveAspectRatio="xMidYMid slice"
				style={{position: 'absolute', inset: 0, opacity: 0.09}}
			>
				<defs>
					<pattern
						id="whi-dot-grid"
						width="56"
						height="56"
						patternUnits="userSpaceOnUse"
					>
						<circle cx="28" cy="28" r="2" fill={brandConfig.colors.cyan} />
					</pattern>
				</defs>
				<rect width="1080" height="1920" fill="url(#whi-dot-grid)" />
			</svg>

			{showStars ? (
				<svg
					width="100%"
					height="100%"
					viewBox="0 0 1080 1920"
					preserveAspectRatio="xMidYMid slice"
					style={{position: 'absolute', inset: 0}}
				>
					{STARS.map((s, idx) => {
						const twinkle = 0.35 + ((Math.sin(frame * 0.1 + s.phase) + 1) * 0.5) * 0.55;
						return (
							<circle
								key={idx}
								cx={s.x}
								cy={s.y}
								r={s.r}
								fill={brandConfig.colors.white}
								opacity={twinkle}
							/>
						);
					})}
				</svg>
			) : null}
		</AbsoluteFill>
	);
};
