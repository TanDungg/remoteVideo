import '@react-three/fiber';
import React from 'react';
import {interpolate, spring} from 'remotion';
import type {SceneMode} from '../types';
import {BlockyCharacter} from './BlockyCharacter';

type SkyscraperWorldProps = {
	readonly sceneMode: SceneMode;
	readonly beatFrame: number;
	readonly beatDurationInFrames: number;
	readonly totalFrame: number;
	readonly fps: number;
};

const YardBase: React.FC<{readonly showBedrock: boolean; readonly showFence: boolean}> = ({showBedrock, showFence}) => {
	return (
		<group>
			{/* Grass lawn */}
			<mesh position={[0, -0.2, 0]} receiveShadow>
				<boxGeometry args={[18, 0.4, 10]} />
				<meshStandardMaterial color="#22C55E" roughness={0.85} />
			</mesh>
			{/* Topsoil cutaway */}
			<mesh position={[0, -2.0, 0]}>
				<boxGeometry args={[18, 3.2, 10]} />
				<meshStandardMaterial color="#92400E" roughness={0.9} />
			</mesh>
			{showBedrock ? (
				<mesh position={[0, -5.2, 0]}>
					<boxGeometry args={[18, 3.4, 10]} />
					<meshStandardMaterial color="#334155" roughness={0.95} />
				</mesh>
			) : null}
			{/* White suburban fence down center */}
			{showFence ? (
				<group position={[0, 0, 0]}>
					{[-3.2, -1.6, 0, 1.6, 3.2].map((z) => (
						<mesh key={z} position={[0, 0.95, z]} castShadow>
							<boxGeometry args={[0.18, 1.9, 0.22]} />
							<meshStandardMaterial color="#F1F5F9" roughness={0.5} />
						</mesh>
					))}
					<mesh position={[0, 0.65, 0]} castShadow>
						<boxGeometry args={[0.14, 0.22, 8]} />
						<meshStandardMaterial color="#E2E8F0" roughness={0.5} />
					</mesh>
					<mesh position={[0, 1.4, 0]} castShadow>
						<boxGeometry args={[0.14, 0.22, 8]} />
						<meshStandardMaterial color="#E2E8F0" roughness={0.5} />
					</mesh>
				</group>
			) : null}
		</group>
	);
};

const NeighborBricksScene: React.FC<{readonly beatFrame: number; readonly fps: number; readonly progress: number}> = ({
	beatFrame,
	fps,
	progress,
}) => {
	const collapseT = Math.max(0, (progress - 0.55) / 0.45);
	const tiltAngle = collapseT * collapseT * 1.15;
	const kyleBrickLift = spring({frame: Math.max(0, beatFrame - 18), fps, config: {damping: 12}});

	return (
		<group position={[0, -0.8, 0]}>
			<YardBase showBedrock={false} showFence />
			{/* YOUR unstable stack */}
			<group position={[-2.2, 0, 0]} rotation={[0, 0, tiltAngle]}>
				{[0, 1, 2, 3, 4, 5, 6].map((idx) => (
					<mesh
						key={idx}
						position={[idx % 2 === 0 ? 0.08 * collapseT : -0.1 * collapseT, 0.22 + idx * 0.44 + collapseT * idx * 0.05, 0]}
						castShadow
					>
						<boxGeometry args={[0.95, 0.4, 0.65]} />
						<meshStandardMaterial color={idx % 2 === 0 ? '#DC2626' : '#B91C1C'} roughness={0.7} />
					</mesh>
				))}
			</group>
			{/* YOU */}
			<BlockyCharacter
				variant="you"
				action={collapseT > 0.1 ? 'panic' : 'stack'}
				frame={beatFrame}
				fps={fps}
				position={[-3.4, 0, 0.6]}
				rotationY={0.45}
				scale={1.05}
			/>

			{/* KYLE stack + extra top brick */}
			<group position={[2.2, 0, 0]}>
				{[0, 1, 2, 3, 4, 5, 6].map((idx) => (
					<mesh key={idx} position={[0, 0.22 + idx * 0.44, 0]} castShadow>
						<boxGeometry args={[0.95, 0.4, 0.65]} />
						<meshStandardMaterial color="#EA580C" roughness={0.7} />
					</mesh>
				))}
				<mesh position={[0, 0.22 + 7 * 0.44 + (1 - kyleBrickLift) * 1.8, 0]} castShadow>
					<boxGeometry args={[0.95, 0.4, 0.65]} />
					<meshStandardMaterial color="#FACC15" roughness={0.4} />
				</mesh>
			</group>
			<BlockyCharacter
				variant="kyle"
				action="wave"
				frame={beatFrame}
				fps={fps}
				position={[3.4, 0, 0.6]}
				rotationY={-0.5}
				scale={1.05}
			/>
		</group>
	);
};

const GroundwaterScene: React.FC<{readonly beatFrame: number; readonly fps: number; readonly progress: number}> = ({
	beatFrame,
	fps,
	progress,
}) => {
	const waterDrop = interpolate(progress, [0.15, 0.75], [0, 1.4], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'});
	const footingRise = interpolate(progress, [0.5, 0.9], [0, 1], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'});
	const fishOffset = Math.sin((beatFrame / fps) * 3.2) * 0.55;

	return (
		<group position={[0, 0.6, 0]}>
			<YardBase showBedrock={false} showFence={false} />
			{/* YOUR drained pit + concrete footing */}
			<mesh position={[-3.0, -1.6 - waterDrop * 0.4, 1.8]}>
				<boxGeometry args={[3.4, Math.max(0.25, 1.8 - waterDrop), 3.2]} />
				<meshStandardMaterial color="#0284C7" transparent opacity={0.62} />
			</mesh>
			{footingRise > 0.05 ? (
				<mesh position={[-3.0, -2.1 + footingRise * 0.45, 0.4]} castShadow>
					<boxGeometry args={[2.8, 0.85, 2.6]} />
					<meshStandardMaterial color="#94A3B8" roughness={0.85} />
				</mesh>
			) : null}
			{/* Dewatering pump + pipe */}
			<group position={[-4.9, 0.5, 0.2]}>
				<mesh castShadow>
					<boxGeometry args={[1.0, 0.9, 0.8]} />
					<meshStandardMaterial color="#EAB308" roughness={0.4} />
				</mesh>
				<mesh position={[0.9, -0.7, 0]}>
					<cylinderGeometry args={[0.14, 0.14, 2.2, 8]} />
					<meshStandardMaterial color="#64748B" metalness={0.5} />
				</mesh>
			</group>
			<BlockyCharacter
				variant="you"
				action="point"
				frame={beatFrame}
				fps={fps}
				position={[-1.4, 0, 0.7]}
				rotationY={-0.3}
				scale={1.0}
			/>

			{/* KYLE flooded pond + swimming voxel fish */}
			<mesh position={[3.0, -0.75, 0.6]}>
				<boxGeometry args={[3.6, 2.4, 3.6]} />
				<meshStandardMaterial color="#0EA5E9" transparent opacity={0.74} />
			</mesh>
			<mesh position={[2.8 + fishOffset, -0.2, 2.0]}>
				<boxGeometry args={[0.42, 0.22, 0.18]} />
				<meshStandardMaterial color="#FB923C" />
			</mesh>
			<BlockyCharacter
				variant="kyle"
				action="sit"
				frame={beatFrame}
				fps={fps}
				position={[3.0, -0.55, 0.4]}
				rotationY={-0.25}
				scale={1.0}
			/>
		</group>
	);
};

const DeepPilesScene: React.FC<{readonly beatFrame: number; readonly fps: number; readonly progress: number}> = ({
	beatFrame,
	fps,
	progress,
}) => {
	const pileDepth = interpolate(progress, [0.1, 0.65], [0.2, 1], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'});
	const kyleTilt = -interpolate(progress, [0.25, 0.85], [0, 0.36], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'});

	return (
		<group position={[0, 1.6, 0]}>
			<YardBase showBedrock showFence={false} />
			{/* YOUR steel piles reaching bedrock */}
			{[-3.9, -2.5].map((x) =>
				[-0.5, 0.8].map((z) => (
					<mesh key={`${x}-${z}`} position={[x, -2.4 * pileDepth, z]} castShadow>
						<cylinderGeometry args={[0.2, 0.2, 5.2 * pileDepth, 8]} />
						<meshStandardMaterial color="#475569" metalness={0.7} roughness={0.35} />
					</mesh>
				)),
			)}
			<mesh position={[-3.2, 0.35, 0.15]} castShadow>
				<boxGeometry args={[2.5, 0.65, 2.4]} />
				<meshStandardMaterial color="#CBD5E1" roughness={0.75} />
			</mesh>
			<BlockyCharacter
				variant="you"
				action="point"
				frame={beatFrame}
				fps={fps}
				position={[-1.5, 0, 0.9]}
				rotationY={-0.4}
				scale={0.95}
			/>

			{/* KYLE short wooden stakes tilting */}
			<group position={[3.0, 0.1, 0.2]} rotation={[0, 0, kyleTilt]}>
				{[-0.6, 0.6].map((x) => (
					<mesh key={x} position={[x, -1.0, 0]} castShadow>
						<cylinderGeometry args={[0.14, 0.14, 2.0, 6]} />
						<meshStandardMaterial color="#A16207" roughness={0.9} />
					</mesh>
				))}
				<mesh position={[0, 0.95, 0]} castShadow>
					<boxGeometry args={[2.1, 1.8, 1.9]} />
					<meshStandardMaterial color="#D97706" roughness={0.8} />
				</mesh>
				<BlockyCharacter
					variant="kyle"
					action="panic"
					frame={beatFrame}
					fps={fps}
					position={[0.2, 1.85, 0.3]}
					rotationY={-0.3}
					scale={0.85}
				/>
			</group>
		</group>
	);
};

const SteelCurtainScene: React.FC<{readonly beatFrame: number; readonly fps: number; readonly progress: number}> = ({
	beatFrame,
	fps,
	progress,
}) => {
	const stories = Math.min(8, Math.max(2, Math.floor(progress * 9) + 2));
	const kyleFlyY = interpolate(progress, [0.35, 1], [0, 5.5], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'});
	const curtainWave = Math.sin((beatFrame / fps) * 8) * 0.22;

	return (
		<group position={[0, -2.5, 0]}>
			<YardBase showBedrock={false} showFence />
			{/* YOUR steel frame + glass curtain wall */}
			<group position={[-2.9, 0, 0]}>
				{Array.from({length: stories}).map((_, idx) => (
					<group key={idx} position={[0, idx * 1.15, 0]}>
						{/* Steel frame columns */}
						{[-1.1, 1.1].map((cx) =>
							[-1.1, 1.1].map((cz) => (
								<mesh key={`${cx}-${cz}`} position={[cx, 0.58, cz]} castShadow>
									<boxGeometry args={[0.16, 1.15, 0.16]} />
									<meshStandardMaterial color="#1E293B" metalness={0.75} roughness={0.3} />
								</mesh>
							)),
						)}
						<mesh position={[0, 1.1, 0]}>
							<boxGeometry args={[2.35, 0.12, 2.35]} />
							<meshStandardMaterial color="#334155" metalness={0.6} />
						</mesh>
						{idx < stories - 1 ? (
							<mesh position={[0, 0.55, 1.12]}>
								<boxGeometry args={[2.05, 0.98, 0.08]} />
								<meshStandardMaterial color="#7DD3FC" transparent opacity={0.68} roughness={0.15} metalness={0.35} />
							</mesh>
						) : null}
					</group>
				))}
			</group>
			<BlockyCharacter
				variant="you"
				action="point"
				frame={beatFrame}
				fps={fps}
				position={[-4.5, 0, 1.2]}
				rotationY={0.5}
				scale={0.95}
			/>

			{/* KYLE flying with floral curtains */}
			<group position={[3.0, 2.2 + kyleFlyY, 0.2]} rotation={[0, 0, curtainWave]}>
				<mesh position={[-0.9, 1.1, 0]}>
					<boxGeometry args={[1.1, 2.1, 0.08]} />
					<meshStandardMaterial color="#EC4899" roughness={0.7} />
				</mesh>
				<mesh position={[0.9, 1.1, 0]}>
					<boxGeometry args={[1.1, 2.1, 0.08]} />
					<meshStandardMaterial color="#F472B6" roughness={0.7} />
				</mesh>
				<BlockyCharacter
					variant="kyle"
					action="panic"
					frame={beatFrame}
					fps={fps}
					position={[0, -0.6, 0.2]}
					rotationY={-0.3}
					scale={0.95}
				/>
			</group>
		</group>
	);
};

const CoreSkyLobbyScene: React.FC<{readonly beatFrame: number; readonly fps: number}> = ({beatFrame, fps}) => {
	const t = beatFrame / fps;
	const lowerElevY = ((Math.sin(t * 2.1) + 1) * 0.5) * 3.8 + 0.5;
	const upperElevY = ((Math.cos(t * 1.9) + 1) * 0.5) * 3.8 + 5.2;

	return (
		<group position={[0, -4.4, 0]}>
			<YardBase showBedrock={false} showFence={false} />
			{/* YOUR 50+ story cutaway tower with glowing central concrete core + sky lobby */}
			<group position={[-2.6, 0, 0]}>
				{/* Translucent shell */}
				<mesh position={[0, 5.0, -0.1]}>
					<boxGeometry args={[3.2, 10.0, 2.4]} />
					<meshStandardMaterial color="#BAE6FD" transparent opacity={0.34} />
				</mesh>
				{/* Concrete central core */}
				<mesh position={[0, 5.0, 0.05]} castShadow>
					<boxGeometry args={[0.95, 10.0, 0.95]} />
					<meshStandardMaterial color="#E2E8F0" roughness={0.5} />
				</mesh>
				{/* Transfer Sky Lobby floor */}
				<mesh position={[0, 4.9, 0.1]}>
					<boxGeometry args={[3.35, 0.36, 2.55]} />
					<meshStandardMaterial color="#FACC15" emissive="#CA8A04" emissiveIntensity={0.35} />
				</mesh>
				{/* Two split elevator cars */}
				<mesh position={[-0.7, lowerElevY, 0.7]}>
					<boxGeometry args={[0.42, 0.6, 0.42]} />
					<meshStandardMaterial color="#38BDF8" />
				</mesh>
				<mesh position={[0.7, upperElevY, 0.7]}>
					<boxGeometry args={[0.42, 0.6, 0.42]} />
					<meshStandardMaterial color="#F97316" />
				</mesh>
			</group>

			{/* KYLE grocery pulley */}
			<group position={[3.0, 0, 0.3]}>
				<mesh position={[0, 2.2, 0]} castShadow>
					<boxGeometry args={[1.6, 4.4, 1.6]} />
					<meshStandardMaterial color="#94A3B8" roughness={0.8} />
				</mesh>
				<mesh position={[-1.05, 1.5 + Math.sin(t * 3.5) * 1.0, 0.5]} castShadow>
					<boxGeometry args={[0.55, 0.45, 0.55]} />
					<meshStandardMaterial color="#B45309" />
				</mesh>
				<BlockyCharacter
					variant="kyle"
					action="stack"
					frame={beatFrame}
					fps={fps}
					position={[0, 4.4, 0.2]}
					rotationY={-0.35}
					scale={0.9}
				/>
			</group>
		</group>
	);
};

const DamperScene: React.FC<{readonly beatFrame: number; readonly fps: number}> = ({beatFrame, fps}) => {
	const t = beatFrame / fps;
	const sway = Math.sin(t * 4.5) * 0.05;
	const damperSwing = -Math.sin(t * 4.5) * 0.48;
	const windX = ((t * 10) % 14) - 7;

	return (
		<group position={[0, -4.6, 0]}>
			{/* Wind streaks */}
			{[-2, 1, 4].map((wy, idx) => (
				<mesh key={idx} position={[windX + idx * 1.4, 5.5 + wy * 0.4, 1.5]}>
					<boxGeometry args={[2.6, 0.08, 0.08]} />
					<meshStandardMaterial color="#FFFFFF" transparent opacity={0.75} />
				</mesh>
			))}

			{/* YOUR upper tower with Rooftop Water Tank + Tuned Mass Damper */}
			<group position={[-2.6, 0, 0]} rotation={[0, 0, sway]}>
				<mesh position={[0, 3.6, -0.2]}>
					<boxGeometry args={[3.4, 7.2, 2.6]} />
					<meshStandardMaterial color="#7DD3FC" transparent opacity={0.38} />
				</mesh>
				{/* Blue water tank */}
				<mesh position={[0, 7.8, 0]} castShadow>
					<cylinderGeometry args={[1.05, 1.05, 1.35, 14]} />
					<meshStandardMaterial color="#0284C7" roughness={0.35} />
				</mesh>
				{/* Tuned Mass Damper pendulum */}
				<group position={[0, 6.4, 0.2]} rotation={[0, 0, damperSwing]}>
					<mesh position={[0, -1.1, 0]}>
						<cylinderGeometry args={[0.07, 0.07, 2.2, 6]} />
						<meshStandardMaterial color="#334155" />
					</mesh>
					<mesh position={[0, -2.35, 0]} castShadow>
						<sphereGeometry args={[0.92, 16, 16]} />
						<meshStandardMaterial color="#F59E0B" metalness={0.7} roughness={0.25} />
					</mesh>
				</group>
			</group>

			{/* KYLE swinging in rooftop hammock */}
			<group position={[3.0, 0, 0]}>
				<mesh position={[0, 2.7, 0]} castShadow>
					<boxGeometry args={[2.6, 5.4, 2.2]} />
					<meshStandardMaterial color="#64748B" roughness={0.8} />
				</mesh>
				<mesh position={[0, 5.7, 0.2]} rotation={[0, 0, Math.sin(t * 6) * 0.35]}>
					<boxGeometry args={[1.9, 0.22, 0.9]} />
					<meshStandardMaterial color="#F43F5E" />
				</mesh>
				<BlockyCharacter
					variant="kyle"
					action="swing"
					frame={beatFrame}
					fps={fps}
					position={[0, 5.6, 0.2]}
					rotationY={-0.3}
					scale={0.9}
				/>
			</group>
		</group>
	);
};

const Reveal101Scene: React.FC<{readonly beatFrame: number; readonly fps: number; readonly progress: number}> = ({
	beatFrame,
	fps,
	progress,
}) => {
	const pullOut = interpolate(progress, [0, 0.65], [0.85, 0.66], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'});
	const crownSpin = (beatFrame / fps) * 0.6;

	return (
		<group position={[0, -4.2, 0]} scale={pullOut}>
			<YardBase showBedrock={false} showFence={false} />
			{/* Neighboring city backdrop towers */}
			{[
				[-5.6, 3.2, -3.5, '#475569'],
				[-1.2, 4.4, -4.4, '#64748B'],
				[5.5, 3.6, -3.2, '#475569'],
			].map(([bx, bh, bz, col], idx) => (
				<mesh key={idx} position={[Number(bx), Number(bh), Number(bz)]}>
					<boxGeometry args={[2.2, Number(bh) * 2, 2.2]} />
					<meshStandardMaterial color={String(col)} roughness={0.85} />
				</mesh>
			))}

			{/* YOUR 100-floor skyscraper */}
			<group position={[-2.2, 0, 0]}>
				<mesh position={[0, 5.2, 0]} castShadow>
					<boxGeometry args={[2.6, 10.4, 2.4]} />
					<meshStandardMaterial color="#0284C7" metalness={0.55} roughness={0.2} />
				</mesh>
				{/* Warm gold spire */}
				<mesh position={[0, 10.8, 0]} rotation={[0, crownSpin, 0]} castShadow>
					<boxGeometry args={[1.6, 0.9, 1.6]} />
					<meshStandardMaterial color="#FACC15" emissive="#CA8A04" emissiveIntensity={0.35} />
				</mesh>
			</group>

			{/* KYLE 101-floor tower (1 story taller!) */}
			<group position={[2.3, 0, 0]}>
				<mesh position={[0, 5.65, 0]} castShadow>
					<boxGeometry args={[2.3, 11.3, 2.2]} />
					<meshStandardMaterial color="#16A34A" metalness={0.4} roughness={0.35} />
				</mesh>
				<mesh position={[0, 11.45, 0]} castShadow>
					<boxGeometry args={[1.8, 0.55, 1.8]} />
					<meshStandardMaterial color="#EF4444" roughness={0.4} />
				</mesh>
				<BlockyCharacter
					variant="kyle"
					action="wave"
					frame={beatFrame}
					fps={fps}
					position={[0, 11.72, 0.35]}
					rotationY={-0.35}
					scale={0.82}
				/>
			</group>
		</group>
	);
};

export const SkyscraperWorld: React.FC<SkyscraperWorldProps> = ({
	sceneMode,
	beatFrame,
	beatDurationInFrames,
	totalFrame,
	fps,
}) => {
	const progress = Math.min(1, Math.max(0, beatFrame / Math.max(1, beatDurationInFrames)));
	const cloudDrift = ((totalFrame / fps) * 0.45) % 16;

	return (
		<>
			<color attach="background" args={['#38BDF8']} />
			<fog attach="fog" args={['#BAE6FD', 24, 52]} />
			<ambientLight intensity={0.85} />
			<hemisphereLight args={['#E0F2FE', '#334155', 0.6]} />
			<directionalLight position={[10, 18, 12]} intensity={1.45} castShadow />
			<directionalLight position={[-10, 6, -6]} intensity={0.4} color="#7DD3FC" />

			{/* Floating voxel clouds */}
			{[
				[-8 + cloudDrift, 9.5, -8],
				[-2 + cloudDrift * 0.6, 11.2, -10],
				[6 - cloudDrift * 0.5, 8.8, -9],
			].map(([cx, cy, cz], idx) => (
				<group key={idx} position={[cx, cy, cz]}>
					<mesh>
						<boxGeometry args={[2.8, 0.85, 1.4]} />
						<meshStandardMaterial color="#FFFFFF" roughness={0.95} />
					</mesh>
					<mesh position={[0.6, 0.55, 0]}>
						<boxGeometry args={[1.4, 0.65, 1.1]} />
						<meshStandardMaterial color="#F8FAFC" roughness={0.95} />
					</mesh>
				</group>
			))}

			{sceneMode === 'neighbor-bricks' ? <NeighborBricksScene beatFrame={beatFrame} fps={fps} progress={progress} /> : null}
			{sceneMode === 'groundwater-cutaway' ? (
				<GroundwaterScene beatFrame={beatFrame} fps={fps} progress={progress} />
			) : null}
			{sceneMode === 'deep-piles' ? <DeepPilesScene beatFrame={beatFrame} fps={fps} progress={progress} /> : null}
			{sceneMode === 'steel-curtain' ? (
				<SteelCurtainScene beatFrame={beatFrame} fps={fps} progress={progress} />
			) : null}
			{sceneMode === 'core-skylobby' ? <CoreSkyLobbyScene beatFrame={beatFrame} fps={fps} /> : null}
			{sceneMode === 'damper-watertank' ? <DamperScene beatFrame={beatFrame} fps={fps} /> : null}
			{sceneMode === 'reveal-101' ? <Reveal101Scene beatFrame={beatFrame} fps={fps} progress={progress} /> : null}
		</>
	);
};
