import React from 'react';
import * as THREE from 'three';
import { rng } from '../kit/math';
import { Ball, Box, Cyl, Ground, Lights, Row, Sky, Tree, mat } from './kit';

// The joke sets: a night street, a day street, a room and a snowfield. Each
// one is a small diorama in the cartoon clips' colours, lit like the gym
// clips (a key with soft shadows, sky fill, a rim), with fog for depth.

/** A street lamp with a warm bulb (and a real light, so it pools on the pavement). */
export const Lamp: React.FC<{ x: number; z: number; on?: number }> = ({ x, z, on = 1 }) => (
  <group position={[x, 0, z]}>
    <Cyl p={[0, 1.45, 0]} r={0.045} h={2.9} c="#2B2A3A" o={{ m: 0.6, r: 0.4 }} />
    <Box p={[0, 2.92, 0]} s={[0.36, 0.1, 0.36]} c="#2B2A3A" r={0.03} />
    <Ball p={[0, 2.8, 0]} r={0.12} c="#FFE2A0" o={{ e: '#FFC060', ei: 3 * on }} shadow={false} />
    <pointLight position={[0, 2.6, 0.1]} color="#FFC27A" intensity={7 * on} distance={7} decay={1.6} />
  </group>
);

export const NightStreet: React.FC<{ children?: React.ReactNode; wallZ?: number; colors?: string[]; seed?: number; lamp?: [number, number] | null; moon?: boolean }> = ({ children, wallZ = -2.4, colors = ['#7E3B36', '#6A3A4E', '#8A4A3A', '#58405E'], seed = 5, lamp = [-1.5, -0.7], moon = true }) => (
  <>
    <color attach="background" args={['#141433']} />
    <fog attach="fog" args={['#1A1A40', 9, 30]} />
    <Sky top="#0B0B26" mid="#2B2A63" low="#1A1A3A" stars={260} moon={moon ? [-9, 14, -28] : undefined} />
    <Lights sun={[-0.45, 0.8, 0.55]} sunC="#BFD0FF" sunI={1.5} sky="#5A64B8" ground="#2A1E2E" hemiI={0.9} rim="#8FA8FF" rimI={1.6} />
    {/* the road sits a curb below the pavement, whose top is y = 0 */}
    <Ground c="#3A3A4A" r={0.7} y={-0.14} />
    <Box p={[0, -0.07, wallZ + 2.1]} s={[16, 0.14, 4.4]} c="#7B7890" r={0.02} o={{ r: 0.8 }} />
    <Box p={[0, -0.06, wallZ + 4.3]} s={[16, 0.18, 0.18]} c="#A9A6BC" r={0.03} />
    <Row zRow={wallZ - 0.8} x0={-8} x1={8} colors={colors} seed={seed} hMin={4.4} hMax={6.4} win={{ rows: 5, cols: 3, lit: 0.5, c: '#2B3352' }} night />
    <Row zRow={wallZ - 6.5} x0={-12} x1={12} colors={['#2A2846', '#332E52', '#26304C']} seed={seed + 9} hMin={8} hMax={13} win={{ rows: 9, cols: 4, lit: 0.32, c: '#1E2440' }} night gap={0.5} />
    {lamp && <Lamp x={lamp[0]} z={lamp[1]} />}
    {children}
  </>
);

export const DayStreet: React.FC<{ children?: React.ReactNode; wallZ?: number; colors?: string[]; seed?: number; snow?: boolean; road?: boolean }> = ({ children, wallZ = -2.2, colors = ['#F2A65A', '#7FB7E6', '#F27A8A', '#9AD38C', '#C8A2E8', '#F5D06B'], seed = 7, snow = false, road = true }) => (
  <>
    <color attach="background" args={['#9FD3F5']} />
    <fog attach="fog" args={['#CFE8F8', 12, 34]} />
    <Sky top="#5FA8E8" mid="#BFE3F5" low="#DDEFF7" />
    <Lights sun={[0.55, 0.75, 0.5]} sunC="#FFF0D8" sunI={3.4} sky="#CFE6FF" ground={snow ? '#D8E4EE' : '#9A8A7A'} hemiI={1.25} rim="#FFF6E0" rimI={0.9} />
    {/* the pavement's top is y = 0; the road is a curb below it */}
    <Ground c={road ? (snow ? '#B8C4D0' : '#5A5866') : snow ? '#F4F8FC' : '#C9C3BA'} r={0.8} y={road ? -0.14 : 0} />
    <Box p={[0, -0.07, wallZ + (road ? 1.6 : 4)]} s={[18, 0.14, road ? 3.2 : 8]} c={snow ? '#F4F8FC' : '#C9C3BA'} r={0.02} o={{ r: 0.9 }} />
    {road && <Box p={[0, -0.06, wallZ + 3.2]} s={[18, 0.18, 0.18]} c="#E2DED6" r={0.03} />}
    <Row zRow={wallZ - 0.6} x0={-9} x1={9} colors={colors} seed={seed} hMin={2.6} hMax={3.8} win={{ rows: 2, cols: 3, c: '#9CCFF0', frame: '#FFF6E8' }} roof="gable" />
    <Row zRow={wallZ - 7} x0={-14} x1={14} colors={['#B9C9DA', '#C9D5E2', '#AFC1D4']} seed={seed + 9} hMin={6} hMax={10} win={{ rows: 7, cols: 4, c: '#DDEAF5', frame: '#E8EEF4' }} gap={0.6} />
    {children}
  </>
);

/** A room: floor, back wall with a window, a side wall, warm lamp light. */
export const Room: React.FC<{ children?: React.ReactNode; wall?: string; floor?: string; sky?: string; win?: [number, number] | null; night?: boolean; depth?: number; doorX?: number }> = ({ children, wall = '#F3D9C8', floor = '#B9875E', sky = '#BFE3F5', win = [1.2, 2.0], night = false, depth = 3.2, doorX }) => (
  <>
    <color attach="background" args={[wall]} />
    <Lights sun={[0.5, 0.85, 0.7]} sunC="#FFE6C8" sunI={2.2} sky="#FFF1E2" ground="#8A5A44" hemiI={1.3} rim="#FFD9B8" rimI={0.6} span={3.5} />
    <pointLight position={[-1.4, 2.3, 1.6]} color="#FFC48A" intensity={6} distance={8} decay={1.5} />
    <Ground c={floor} r={0.55} />
    {/* floorboards */}
    {Array.from({ length: 14 }, (_, i) => (
      <Box key={i} p={[-4.2 + i * 0.6, 0.004, depth / 2 - 1.2]} s={[0.012, 0.006, depth + 3]} c="#7A5638" r={0.002} shadow={false} />
    ))}
    {doorX === undefined ? (
      <Box p={[0, 1.6, -1.6]} s={[9, 3.2, 0.2]} c={wall} r={0.02} o={{ r: 0.9 }} />
    ) : (
      <>
        {/* the back wall with a doorway (0.96 wide, 2.2 high) and a dim hall behind it */}
        <Box p={[(doorX - 0.48 - 4.5) / 2, 1.6, -1.6]} s={[doorX - 0.48 + 4.5, 3.2, 0.2]} c={wall} r={0.02} o={{ r: 0.9 }} />
        <Box p={[(doorX + 0.48 + 4.5) / 2, 1.6, -1.6]} s={[4.5 - doorX - 0.48, 3.2, 0.2]} c={wall} r={0.02} o={{ r: 0.9 }} />
        <Box p={[doorX, 2.7, -1.6]} s={[0.96, 1.0, 0.2]} c={wall} r={0.02} o={{ r: 0.9 }} />
        <Box p={[doorX, 1.2, -2.6]} s={[1.6, 2.4, 1.8]} c="#4A3040" r={0.02} o={{ r: 0.95, side: THREE.BackSide }} />
        <Box p={[doorX, 2.25, -1.48]} s={[1.12, 0.1, 0.06]} c="#FFF6E8" r={0.01} />
        {[-1, 1].map((s) => (
          <Box key={s} p={[doorX + s * 0.53, 1.1, -1.48]} s={[0.08, 2.2, 0.06]} c="#FFF6E8" r={0.01} />
        ))}
      </>
    )}
    <Box p={[0, 0.08, -1.48]} s={[9, 0.16, 0.06]} c="#FFF6E8" r={0.01} />
    <Box p={[-3.2, 1.6, 0]} s={[0.2, 3.2, 6]} c={wall} r={0.02} o={{ r: 0.9 }} />
    {win && (
      <group position={[win[0], win[1], -1.49]}>
        <Box s={[1.3, 1.1, 0.06]} c="#FFF6E8" r={0.02} />
        <mesh position={[0, 0, 0.035]}>
          <planeGeometry args={[1.1, 0.9]} />
          <meshBasicMaterial color={night ? '#2B2A63' : new THREE.Color(sky).multiplyScalar(1.15)} toneMapped={!night} />
        </mesh>
        <Box p={[0, 0, 0.045]} s={[0.04, 0.9, 0.03]} c="#FFF6E8" r={0.01} shadow={false} />
        <Box p={[0, 0, 0.045]} s={[1.1, 0.04, 0.03]} c="#FFF6E8" r={0.01} shadow={false} />
      </group>
    )}
    {children}
  </>
);

/** A snowfield with drifts and snowy pines, day or night. */
export const Snowfield: React.FC<{ children?: React.ReactNode; night?: boolean; seed?: number; trees?: number }> = ({ children, night = false, seed = 4, trees = 9 }) => {
  const r = rng(seed);
  const pines = Array.from({ length: trees }, (_, i) => {
    const side = i % 2 ? 1 : -1;
    return { x: side * (1.8 + r() * 4.5), z: -1.5 - r() * 5, s: 0.9 + r() * 0.8 };
  });
  const drifts = Array.from({ length: 10 }, () => ({ x: (r() - 0.5) * 12, z: -0.5 - r() * 7, s: 0.6 + r() * 1.2 }));
  return (
    <>
      <color attach="background" args={[night ? '#101633' : '#BFDDF2']} />
      <fog attach="fog" args={[night ? '#18204A' : '#DDEBF6', 8, 26]} />
      <Sky top={night ? '#090E2A' : '#7DB9E8'} mid={night ? '#22306A' : '#D6ECF8'} low={night ? '#1A2450' : '#EAF4FA'} stars={night ? 240 : 0} />
      <Lights sun={night ? [-0.4, 0.85, 0.5] : [0.5, 0.7, 0.6]} sunC={night ? '#C8D8FF' : '#FFF2DE'} sunI={night ? 1.4 : 3.0} sky={night ? '#4A5AB0' : '#D8EEFF'} ground={night ? '#2A3050' : '#C8D6E2'} hemiI={night ? 0.95 : 1.3} rim={night ? '#9AB4FF' : '#FFFFFF'} rimI={1.1} />
      <Ground c="#F2F7FC" r={0.95} />
      {drifts.map((d, i) => (
        <mesh key={i} position={[d.x, -0.05, d.z]} scale={[d.s * 1.6, d.s * 0.35, d.s]} receiveShadow castShadow material={mat('#F6FAFE', { r: 0.95 })}>
          <sphereGeometry args={[0.6, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2]} />
        </mesh>
      ))}
      {pines.map((p, i) => (
        <Tree key={i} p={[p.x, 0, p.z]} s={p.s} snow c={night ? '#1F5A3E' : '#2F7A4F'} />
      ))}
      {children}
    </>
  );
};
