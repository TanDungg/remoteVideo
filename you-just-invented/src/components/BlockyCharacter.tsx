import '@react-three/fiber';
import React from 'react';

export type CharacterAction = 'idle' | 'walk' | 'stack' | 'point' | 'panic' | 'wave' | 'sit' | 'swing';

type BlockyCharacterProps = {
	readonly variant: 'you' | 'kyle';
	readonly action: CharacterAction;
	readonly frame: number;
	readonly fps: number;
	readonly position: readonly [number, number, number];
	readonly rotationY: number;
	readonly scale: number;
};

export const BlockyCharacter: React.FC<BlockyCharacterProps> = ({
	variant,
	action,
	frame,
	fps,
	position,
	rotationY,
	scale,
}) => {
	const t = frame / fps;
	const shirtColor = variant === 'you' ? '#F97316' : '#16A34A';
	const pantsColor = variant === 'you' ? '#2563EB' : '#A16207';
	const skinColor = variant === 'you' ? '#FDBA74' : '#FED7AA';
	const shoeColor = variant === 'you' ? '#1E293B' : '#F8FAFC';

	let leftArmX = 0;
	let rightArmX = 0;
	let leftArmZ = 0.08;
	let rightArmZ = -0.08;
	let leftLegX = 0;
	let rightLegX = 0;
	let bodyY = 0;
	let torsoTiltX = 0;
	let torsoTiltZ = 0;
	let headYaw = 0;

	if (action === 'walk') {
		const stride = Math.sin(t * 9);
		leftLegX = stride * 0.55;
		rightLegX = -stride * 0.55;
		leftArmX = -stride * 0.5;
		rightArmX = stride * 0.5;
		bodyY = Math.abs(stride) * 0.06;
	} else if (action === 'stack') {
		const lift = Math.sin(t * 5) * 0.45 + 0.7;
		leftArmX = -lift;
		rightArmX = -lift;
		torsoTiltX = 0.12 * Math.sin(t * 5);
	} else if (action === 'point') {
		rightArmX = -1.15;
		rightArmZ = -0.2;
		leftArmX = 0.15;
		headYaw = Math.sin(t * 3) * 0.12;
	} else if (action === 'panic') {
		const flail = Math.sin(t * 14);
		leftArmX = -2.3 + flail * 0.4;
		rightArmX = -2.3 - flail * 0.4;
		leftArmZ = 0.45;
		rightArmZ = -0.45;
		leftLegX = flail * 0.35;
		rightLegX = -flail * 0.35;
		bodyY = Math.abs(flail) * 0.14;
		torsoTiltZ = flail * 0.1;
	} else if (action === 'wave') {
		rightArmX = -2.55;
		rightArmZ = -0.35 + Math.sin(t * 10) * 0.25;
		leftArmX = 0.1;
		headYaw = Math.sin(t * 4) * 0.18;
	} else if (action === 'sit') {
		leftLegX = -1.35;
		rightLegX = -1.35;
		bodyY = -0.28 + Math.sin(t * 3.5) * 0.04;
		leftArmX = -0.4 + Math.sin(t * 4) * 0.18;
		rightArmX = -0.4 - Math.sin(t * 4) * 0.18;
	} else if (action === 'swing') {
		leftLegX = -1.1 + Math.sin(t * 6) * 0.25;
		rightLegX = -1.1 + Math.sin(t * 6) * 0.25;
		leftArmX = -1.8;
		rightArmX = -1.8;
		torsoTiltZ = Math.sin(t * 6) * 0.28;
		bodyY = -0.2;
	} else {
		bodyY = Math.sin(t * 3) * 0.03;
		leftArmX = Math.sin(t * 2.4) * 0.08;
		rightArmX = -Math.sin(t * 2.4) * 0.08;
	}

	return (
		<group position={[position[0], position[1] + bodyY, position[2]]} rotation={[0, rotationY, 0]} scale={scale}>
			<group position={[0, 1.05, 0]} rotation={[torsoTiltX, 0, torsoTiltZ]}>
				{/* Torso */}
				<mesh position={[0, 0.32, 0]} castShadow>
					<boxGeometry args={[0.68, 0.78, 0.38]} />
					<meshStandardMaterial color={shirtColor} roughness={0.65} />
				</mesh>

				{/* Head */}
				<group position={[0, 0.98, 0]} rotation={[0, headYaw, 0]}>
					<mesh castShadow>
						<boxGeometry args={[0.52, 0.52, 0.52]} />
						<meshStandardMaterial color={skinColor} roughness={0.7} />
					</mesh>
					{/* Eyes */}
					<mesh position={[-0.12, 0.04, 0.27]}>
						<boxGeometry args={[0.08, 0.1, 0.03]} />
						<meshStandardMaterial color="#0F172A" />
					</mesh>
					<mesh position={[0.12, 0.04, 0.27]}>
						<boxGeometry args={[0.08, 0.1, 0.03]} />
						<meshStandardMaterial color="#0F172A" />
					</mesh>
					{/* Hat */}
					{variant === 'you' ? (
						<group position={[0, 0.28, 0]}>
							<mesh castShadow>
								<boxGeometry args={[0.6, 0.22, 0.6]} />
								<meshStandardMaterial color="#FACC15" roughness={0.35} />
							</mesh>
							<mesh position={[0, -0.07, 0.12]}>
								<boxGeometry args={[0.64, 0.06, 0.74]} />
								<meshStandardMaterial color="#EAB308" roughness={0.35} />
							</mesh>
						</group>
					) : (
						<group position={[0, 0.27, 0]}>
							<mesh castShadow>
								<boxGeometry args={[0.56, 0.18, 0.56]} />
								<meshStandardMaterial color="#EF4444" roughness={0.45} />
							</mesh>
							<mesh position={[0, -0.05, -0.22]}>
								<boxGeometry args={[0.52, 0.05, 0.32]} />
								<meshStandardMaterial color="#DC2626" roughness={0.45} />
							</mesh>
						</group>
					)}
				</group>

				{/* Left Arm */}
				<group position={[-0.47, 0.6, 0]} rotation={[leftArmX, 0, leftArmZ]}>
					<mesh position={[0, -0.25, 0]} castShadow>
						<boxGeometry args={[0.22, 0.58, 0.24]} />
						<meshStandardMaterial color={shirtColor} roughness={0.65} />
					</mesh>
					<mesh position={[0, -0.58, 0]}>
						<boxGeometry args={[0.2, 0.16, 0.22]} />
						<meshStandardMaterial color={skinColor} roughness={0.7} />
					</mesh>
				</group>

				{/* Right Arm */}
				<group position={[0.47, 0.6, 0]} rotation={[rightArmX, 0, rightArmZ]}>
					<mesh position={[0, -0.25, 0]} castShadow>
						<boxGeometry args={[0.22, 0.58, 0.24]} />
						<meshStandardMaterial color={shirtColor} roughness={0.65} />
					</mesh>
					<mesh position={[0, -0.58, 0]}>
						<boxGeometry args={[0.2, 0.16, 0.22]} />
						<meshStandardMaterial color={skinColor} roughness={0.7} />
					</mesh>
				</group>
			</group>

			{/* Left Leg */}
			<group position={[-0.17, 0.95, 0]} rotation={[leftLegX, 0, 0]}>
				<mesh position={[0, -0.4, 0]} castShadow>
					<boxGeometry args={[0.28, 0.78, 0.3]} />
					<meshStandardMaterial color={pantsColor} roughness={0.8} />
				</mesh>
				<mesh position={[0, -0.84, 0.05]}>
					<boxGeometry args={[0.3, 0.16, 0.38]} />
					<meshStandardMaterial color={shoeColor} roughness={0.6} />
				</mesh>
			</group>

			{/* Right Leg */}
			<group position={[0.17, 0.95, 0]} rotation={[rightLegX, 0, 0]}>
				<mesh position={[0, -0.4, 0]} castShadow>
					<boxGeometry args={[0.28, 0.78, 0.3]} />
					<meshStandardMaterial color={pantsColor} roughness={0.8} />
				</mesh>
				<mesh position={[0, -0.84, 0.05]}>
					<boxGeometry args={[0.3, 0.16, 0.38]} />
					<meshStandardMaterial color={shoeColor} roughness={0.6} />
				</mesh>
			</group>
		</group>
	);
};
