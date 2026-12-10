import React from 'react';
import * as THREE from 'three';
import { RigView } from '../blender/rig';
import { E, Key, keys, noise1, seg } from '../kit/math';
import { v } from '../kit/moves';
import { faceTimeline, lookAt, makeRemap } from '../kit/rig';
import { ClipDef, Shot } from '../kit/stage';
import { ARM, Ball, Box, Confetti, Cyl, Sign, bodyOf, camDef, fxHits, mat, pelvisY, reach, stance } from './kit';
import { Room } from './sets';

// joke-thanksgiving-3d · Thanksgiving. The attempt board drops in (2-13):
// ATTEMPT 3 OF 3, FORK 0.09 LB. Behind the feast he grips the fork in both
// hands like a max deadlift and strains (4-58: NNNGH 12, HNNNG 36, sweat
// flying 14/26/38/50), cleans it with a hop (58), presses it overhead (82):
// NEW PR! and confetti (86), three white lights (88/91/94). Card at 120.

const CLEAN = 58;
const PRESS = 82;
const PR = 86;
const LIGHTS = [88, 91, 94];
const SWEAT = [14, 26, 38, 50];
const CARD = 120;
const TABLE_Z = 0.62;
const TOP = 0.76;

// the fork's path (real metres): off the table, a slow grind to the chest, the hop, then overhead
const fy: Key[] = [[0, TOP + 0.015], [4, TOP + 0.015], [CLEAN - 2, 1.12, E.sine], [CLEAN + 2, 1.36, E.out], [CLEAN + 5, 1.3], [PRESS - 2, 1.3], [PRESS + 3, 2.0, E.out], [165, 2.02]];
const fz: Key[] = [[0, TABLE_Z - 0.3], [CLEAN - 2, 0.3], [CLEAN + 3, 0.26], [PRESS, 0.26], [PRESS + 3, 0.12]];
const forkAt = (t: number) => {
  const shake = t > 4 && t < PR ? 0.006 : 0.001;
  return v(noise1(t * 1.7, 3) * shake, keys(fy, t) + noise1(t * 2.1, 9) * shake, keys(fz, t));
};
const face = faceTimeline([[0, 'focus'], [4, 'strain'], [12, 'strain'], [20, 'wince'], [30, 'strain'], [CLEAN - 1, 'strain'], [CLEAN, 'pop'], [CLEAN + 4, 'grit'], [PRESS, 'strain'], [PR, 'grin'], [104, 'happy']], { blinks: [70, 108] });
const bend: Key[] = [[0, 0.5], [4, 0.5], [CLEAN - 2, 0.12, E.sine], [CLEAN, 0.02], [165, 0]];
const legs: Key[] = [[0, 0.9], [CLEAN - 4, 0.98], [CLEAN, 0.9, E.out], [CLEAN + 4, 1.0], [PRESS - 1, 0.97], [PRESS + 1, 0.95], [PRESS + 4, 1.01]];

const body = (t: number, camAz: number) => {
  const f = forkAt(t);
  const la = lookAt(camAz, 1);
  const fc = face(t);
  fc.gaze = t < CLEAN ? [0, -0.25] : t > PR ? la.gaze : [0, 0.05];
  const b = bodyOf({
    pelvis: v(0, pelvisY(keys(legs, t)), -0.1),
    torso: [keys(bend, t), 0, 0.02 * noise1(t * 0.5, 4)],
    armL: ARM.forward,
    armR: ARM.forward,
    feet: stance(0, -0.1, 0, 0.24),
    head: [t < CLEAN ? -0.25 : t < PRESS ? 0.05 : -0.3 * (1 - seg(t, PR + 6, PR + 16)), 0.04 * noise1(t * 1.4, 6) * (t < PR ? 1 : 0), 0],
    face: fc,
    shrug: t < PR ? 0.3 : 0.15,
  });
  reach(b, 'L', f.clone().add(v(0.045, 0, 0)), 1, 'grip');
  reach(b, 'R', f.clone().add(v(-0.045, 0, 0)), 1, 'grip');
  return b;
};

type Props = { f: number };
const Fork: React.FC = () => {
  const steel = mat('#D8DCE6', { m: 0.95, r: 0.18 });
  return (
    <group>
      <mesh material={steel} castShadow>
        <boxGeometry args={[0.14, 0.012, 0.022]} />
      </mesh>
      <mesh material={steel} position={[0.085, 0, 0]} castShadow>
        <boxGeometry args={[0.04, 0.01, 0.03]} />
      </mesh>
      {[-1.5, -0.5, 0.5, 1.5].map((i) => (
        <mesh key={i} material={steel} position={[0.135, 0, i * 0.009]} castShadow>
          <boxGeometry args={[0.06, 0.006, 0.004]} />
        </mesh>
      ))}
    </group>
  );
};
const ThanksProps: React.FC<{ shot: Shot; props: Props; rig?: RigView }> = ({ props: { f }, rig }) => {
  const at = forkAt(f);
  const head = rig?.head?.pos;
  const drop = (f0: number, side: number) => {
    const a = (f - f0) / 30;
    if (!head || a < 0 || a > 0.6) return null;
    return <Ball key={`${f0}${side}`} p={[head.x + side * (0.12 + 0.9 * a), head.y + 0.08 + 1.6 * a - 4.9 * a * a, head.z + 0.05 + 0.2 * a]} r={0.018} sy={1.4} c="#9FD8FF" o={{ r: 0.05, m: 0.1, e: '#4FA8E8', ei: 0.4 }} shadow={false} />;
  };
  return (
    <>
      <group position={at}>
        <Fork />
      </group>
      {SWEAT.flatMap((s) => [drop(s, 1), drop(s + 2, -1)])}
      <Confetti f={f} f0={PR} at={[0, 2.8, 0.3]} up={1.0} spread={1.5} seed={5} />
    </>
  );
};

const Set: React.FC<{ f: number }> = ({ f }) => {
  const boardY = keys([[0, 4.2], [2, 4.2], [13, 2.32, E.in], [16, 2.42, E.out], [19, 2.35]], f);
  return (
    <Room wall="#D9934F" floor="#A8784E" win={[-1.5, 1.85]} sky="#BFE3F5">
      {/* the attempt board on its chains, and the judges' lights */}
      <group position={[0.05, boardY, -1.42]}>
        {[-0.46, 0.46].map((x) => (
          <Cyl key={x} p={[x, 0.7, 0]} r={0.01} h={1.0} c="#8A8A96" o={{ m: 0.8, r: 0.3 }} />
        ))}
        <Sign w={1.2} h={0.5} text="ATTEMPT 3 OF 3|FORK  0.09 LB" bg="#2B1E2E" fg="#FFD064" radius={16} glow={0.25} />
      </group>
      <group position={[1.15, 1.55, -1.3]}>
        <Box s={[0.7, 0.26, 0.12]} c="#1E1A22" r={0.03} />
        {LIGHTS.map((l, i) => (
          <mesh key={l} position={[-0.22 + i * 0.22, 0, 0.065]} material={mat('#FFFFFF', { e: '#FFFFFF', ei: f >= l ? 4 : 0.05, r: 0.3 })}>
            <circleGeometry args={[0.075, 24]} />
          </mesh>
        ))}
      </group>
      {/* the feast */}
      <group position={[0, 0, TABLE_Z]}>
        <Box p={[0, TOP - 0.02, 0]} s={[1.7, 0.04, 0.9]} c="#FFF8EE" r={0.01} />
        <Box p={[0, (TOP - 0.03) / 2, 0]} s={[1.74, TOP - 0.03, 0.94]} c="#FFF1DE" r={0.03} o={{ r: 0.9 }} />
        <Cyl p={[0.45, TOP + 0.01, -0.12]} r={0.26} h={0.02} c="#E8E2D6" />
        <mesh position={[0.45, TOP + 0.12, -0.12]} scale={[1.25, 0.8, 1]} castShadow material={mat('#B5652A', { r: 0.45, m: 0.05 })}>
          <sphereGeometry args={[0.15, 24, 16]} />
        </mesh>
        {[-1, 1].map((s) => (
          <group key={s} position={[0.62, TOP + 0.1, -0.12 + s * 0.08]} rotation={[0, 0, -0.6]}>
            <Cyl r={0.025} h={0.14} c="#A65A24" />
            <Ball p={[0, 0.08, 0]} r={0.022} c="#FFF6E8" />
          </group>
        ))}
        <Cyl p={[-0.5, TOP + 0.03, -0.15]} r={0.16} h={0.05} c="#D9944A" />
        <Cyl p={[-0.5, TOP + 0.06, -0.15]} r={0.14} h={0.012} c="#E8A85A" />
        {[-0.45, 0.05].map((x) => (
          <Cyl key={x} p={[x, TOP + 0.005, 0.25]} r={0.13} h={0.01} c="#FFFFFF" />
        ))}
        <Cyl p={[0.2, TOP + 0.08, 0.22]} r={0.035} h={0.16} c="#F2E8DA" o={{ r: 0.1 }} />
        <Ball p={[-0.15, TOP + 0.05, -0.2]} r={0.05} c="#E8452C" />
        <Ball p={[-0.08, TOP + 0.05, -0.26]} r={0.045} c="#F2A53A" />
      </group>
    </Room>
  );
};

export const thanksgiving: ClipDef<Props> = {
  id: 'joke-thanksgiving-3d',
  set: 'custom',
  Set,
  envAt: [0, 1.3, 1.8],
  remap: makeRemap(),
  character: 'blender',
  camera: camDef(
    {
      az: [[0, 10], [CLEAN, 4], [PRESS, -4], [165, -8]],
      y: [[0, 1.35], [CLEAN, 1.45], [PR, 1.3], [165, 1.3]],
      dist: [[0, 4.2], [12, 3.6], [CLEAN, 3.4], [PRESS, 3.8], [PR, 4.4], [165, 4.7]],
      ty: [[0, 1.2], [12, 1.1], [CLEAN, 1.3], [PRESS, 1.45], [PR, 1.6], [165, 1.55]],
      tz: [[0, 0.1], [165, 0.1]],
    },
    [[13, 0.4], [CLEAN, 0.6], [PRESS, 0.7], [PR, 0.5]],
    [CLEAN, PR],
  ),
  state: ({ t, f, cam }: Shot) => ({ body: body(t, cam.az), props: { f } }),
  Props: ThanksProps,
  glints: () => [{ f: 95, at: new THREE.Vector3(0.08, 2.03, 0.12), size: 0.35 }],
  words: [
    { f: 12, text: 'NNNGH', x: 300, y: 980, size: 120, rot: -8 },
    { f: 36, text: 'HNNNG!', x: 780, y: 940, size: 130, rot: 8 },
    { f: PR, text: 'NEW PR!', x: 540, y: 1520, size: 200, rot: -5, color: '#FFD064', dur: 34 },
  ],
  shorts: true,
  cardLift: 0.08,
  card: { kind: 'ribbon', title: 'HAPPY THANKSGIVING', start: CARD, pts: '1', unit: 'FORK', caption: 'HEAVIEST THING HE LIFTED ALL WEEK', color: '#E07B39', dark: '#9C4A1C', light: '#FFE2C8' },
  fx: fxHits([[CLEAN, 0.5], [PRESS, 0.6], [PR, 0.9], ...LIGHTS.map((l) => [l, 0.25] as [number, number])], { bloom: 0.95 }),
};
