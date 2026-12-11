import React from 'react';
import * as THREE from 'three';
import { Socket } from '../blender/rig';
import { V3 } from '../kit/moves';
import { Ball, Box, Cyl, mat } from './kit';

// Things worn on the Blender Flexander's head. The head bone sits at the top
// of the neck: +y runs up through the skull (the top of his hair is 0.16
// above it), +z out of his face (the eyes are 0.09 in front of it).

/** A group that follows the head bone, offset in the head's own frame. */
export const OnHead: React.FC<{ head?: Socket; at?: V3; rot?: V3; children: React.ReactNode }> = ({ head, at = [0, 0, 0], rot = [0, 0, 0], children }) =>
  head ? (
    <group position={head.pos} quaternion={head.q}>
      <group position={at} rotation={rot}>
        {children}
      </group>
    </group>
  ) : null;

/** A baseball cap: crown, button and a brim out front. */
export const Cap: React.FC<{ c?: string; dark?: string }> = ({ c = '#2F66E6', dark = '#1C46A8' }) => (
  <group>
    <mesh castShadow scale={[1, 0.74, 1.08]} material={mat(c, { r: 0.7 })}>
      <sphereGeometry args={[0.118, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2]} />
    </mesh>
    <Ball p={[0, 0.088, 0]} r={0.014} c={dark} />
    <Cyl p={[0, 0.004, 0.115]} r={0.09} h={0.012} c={dark} rot={[0.08, 0, 0]} n={20} />
    <Cyl p={[0, 0.004, 0]} r={0.12} h={0.016} c={dark} n={24} />
  </group>
);

/** A tall black top hat with a band. */
export const TopHat: React.FC<{ band?: string }> = ({ band = '#C9242E' }) => (
  <group>
    <Cyl p={[0, 0.006, 0]} r={0.17} h={0.014} c="#1E1A22" n={28} o={{ r: 0.5 }} />
    <Cyl p={[0, 0.13, 0]} r={0.105} r2={0.112} h={0.25} c="#1E1A22" n={28} o={{ r: 0.45 }} />
    <Cyl p={[0, 0.04, 0]} r={0.108} h={0.045} c={band} n={28} />
  </group>
);

/** Black shades: two lenses and a bridge, worn over the eyes. */
export const Shades: React.FC = () => {
  const lens = mat('#0C0A10', { r: 0.08, m: 0.6 });
  return (
    <group>
      {[-1, 1].map((s) => (
        <mesh key={s} position={[s * 0.034, 0, 0]} material={lens} castShadow>
          <boxGeometry args={[0.055, 0.032, 0.008]} />
        </mesh>
      ))}
      <Box p={[0, 0.008, 0]} s={[0.12, 0.008, 0.006]} c="#0C0A10" r={0.002} />
    </group>
  );
};

/** A gold medal on a ribbon, hanging from a point (the ribbon runs up to his neck). */
export const Medal: React.FC<{ ribbon?: string }> = ({ ribbon = '#C9242E' }) => (
  <group>
    <Box p={[-0.028, 0.08, -0.004]} s={[0.032, 0.16, 0.006]} c={ribbon} r={0.002} rot={[0, 0, 0.32]} />
    <Box p={[0.028, 0.08, -0.004]} s={[0.032, 0.16, 0.006]} c={ribbon} r={0.002} rot={[0, 0, -0.32]} />
    <Cyl p={[0, 0, 0]} r={0.052} h={0.014} c="#F5C84A" rot={[Math.PI / 2, 0, 0]} o={{ m: 0.9, r: 0.25, e: '#7A4A08', ei: 0.4 }} n={28} />
    <mesh position={[0, 0, 0.0085]} material={mat('#FFE38A', { m: 0.9, r: 0.2 })}>
      <circleGeometry args={[0.034, 5]} />
    </mesh>
  </group>
);

export const qFrom = (head: Socket | undefined) => head?.q ?? new THREE.Quaternion();

/** A knit beanie with a turned-up cuff and a bobble on top. */
export const Beanie: React.FC<{ c?: string; dark?: string }> = ({ c = '#2FA36B', dark = '#1F7A4D' }) => {
  const knit = mat(c, { r: 0.95 });
  return (
    <group>
      <mesh castShadow scale={[1.12, 1.02, 1.18]} material={knit}>
        <sphereGeometry args={[0.124, 28, 14, 0, Math.PI * 2, 0, Math.PI * 0.56]} />
      </mesh>
      <mesh position={[0, -0.006, 0]} rotation={[Math.PI / 2, 0, 0]} scale={[1.12, 1.18, 1]} castShadow material={mat(dark, { r: 0.95 })}>
        <torusGeometry args={[0.122, 0.022, 10, 32]} />
      </mesh>
      <Ball p={[0, 0.138, 0]} r={0.036} c={dark} o={{ r: 1 }} />
    </group>
  );
};
