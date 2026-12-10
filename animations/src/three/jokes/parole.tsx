import React from 'react';
import { RigView } from '../blender/rig';
import { noise1, seg } from '../kit/math';
import { armTrack, blendArm, v } from '../kit/moves';
import { Pose, faceTimeline, lookAt, makeRemap } from '../kit/rig';
import { ClipDef, Shot } from '../kit/stage';
import { ARM, Ball, Box, Cyl, Ground, Lights, Sign, Sky, Tree, bodyOf, camDef, fxHits, mat, pelvisY, reach, stance, swingArms, walk } from './kit';

// joke-parole-3d · Out on Parole. Points Penitentiary on a sunny day: he
// waits behind the gate's bars (0-26), the buzzer goes (BZZZT 26), the bars
// slide away (30-44) and he walks out into the sunshine (46+, a step every
// 7, FREE! at 56) with an ankle monitor blinking every 12 frames (BEEP 70
// and 96). Card at 120.

const BUZZ = 26;
const SLIDE = [30, 44];
const OUT = 46;
const FREE = 56;
const CARD = 120;
const WALL_Z = -0.9;
const Z0 = -1.45;
const W = { t0: OUT, t1: 118, from: [0, Z0] as [number, number], to: [0, 1.5] as [number, number], step: 7 };

const face = faceTimeline([[0, 'wince'], [BUZZ, 'pop'], [29, 'wow'], [40, 'happy'], [FREE, 'grin'], [90, 'smile'], [110, 'grin']], { blinks: [12, 38, 80, 104] });
const cheer = armTrack([[0, ARM.cheer], [92, ARM.hang, 10]]);

const body = (t: number, camAz: number) => {
  const w = walk(t, W);
  const arms = swingArms(w.phase, w.speed);
  const up = seg(t, FREE - 3, FREE + 3) * (1 - seg(t, 88, 98));
  const armL = blendArm(arms.L, cheer(t), up);
  const armR = blendArm(arms.R, cheer(t), up);
  const la = lookAt(camAz, 1);
  const fc = face(t);
  fc.gaze = t < BUZZ ? [0, -0.12] : t < OUT ? [0.25, 0.1] : la.gaze;
  const b = bodyOf({
    pelvis: t < OUT ? v(0, pelvisY(1.02) + Math.sin(t * 0.2) * 0.003, Z0) : w.pelvis,
    torso: [t < BUZZ ? 0.08 : -0.03, w.yaw + (t > BUZZ && t < OUT ? 0.1 * Math.sin(Math.PI * seg(t, 30, 46)) : 0), 0],
    armL: t < BUZZ + 3 ? ARM.hang : armL,
    armR: t < BUZZ + 3 ? ARM.hang : armR,
    feet: t < OUT ? stance(0, Z0, 0, 0.18) : w.feet,
    head: [t < BUZZ ? 0.12 : -0.02, (t > BUZZ && t < OUT ? 0.4 * Math.sin(Math.PI * seg(t, 28, 44)) : 0) + noise1(t * 0.05, 5) * 0.03, 0],
    face: fc,
    shrug: t < BUZZ ? 0.25 : 0.1,
  });
  // hands on the bars until the buzzer
  const grip = 1 - seg(t, BUZZ + 1, BUZZ + 5);
  if (grip > 0) {
    reach(b, 'L', v(0.17, 1.32 + 0.01 * Math.sin(t * 0.3), WALL_Z - 0.32), grip, 'grip');
    reach(b, 'R', v(-0.17, 1.3, WALL_Z - 0.32), grip, 'grip');
  }
  return b;
};

// ---------------------------------------------------------------- props and set
type Props = { f: number };
const ParoleProps: React.FC<{ shot: Shot; pose: Pose; props: Props; rig?: RigView }> = ({ pose, props: { f } }) => {
  const slide = seg(f, SLIDE[0], SLIDE[1]);
  const buzz = f >= BUZZ && f < BUZZ + 6 ? 1 : 0;
  // the monitor's red light: a short blink every 12 frames once he walks, and the big BEEPs
  const beep = (f >= 70 && f < 74) || (f >= 96 && f < 100);
  const blink = f >= OUT && (f - OUT) % 12 < 3;
  const ank = pose.R.ankle;
  return (
    <>
      {/* the sliding gate */}
      <group position={[-1.55 * slide, 0, WALL_Z - 0.3]}>
        <Box p={[0, 2.22, 0]} s={[1.5, 0.08, 0.08]} c="#4A4E5A" r={0.02} o={{ m: 0.6, r: 0.4 }} />
        <Box p={[0, 0.06, 0]} s={[1.5, 0.08, 0.08]} c="#4A4E5A" r={0.02} o={{ m: 0.6, r: 0.4 }} />
        {Array.from({ length: 8 }, (_, i) => (
          <Cyl key={i} p={[-0.66 + i * 0.19, 1.14, 0]} r={0.022} h={2.16} c="#5A5E6A" o={{ m: 0.75, r: 0.35 }} n={10} />
        ))}
      </group>
      <Ball p={[0.98, 2.5, WALL_Z + 0.27]} r={0.09} c="#FF3B3B" o={{ e: '#FF2020', ei: buzz ? 5 : 0.3 }} shadow={false} />
      <pointLight position={[0.98, 2.4, WALL_Z + 0.6]} color="#FF3030" intensity={buzz * 10} distance={4} />
      {/* the ankle monitor */}
      <group position={[ank.x, ank.y + 0.06, ank.z + 0.005]}>
        <Box s={[0.13, 0.03, 0.13]} c="#2B2A33" r={0.01} />
        <Box p={[0, 0.0, 0.07]} s={[0.07, 0.06, 0.04]} c="#1E1D24" r={0.012} />
        <Ball p={[0, 0.012, 0.092]} r={0.009} c="#FF3030" o={{ e: '#FF1A1A', ei: beep ? 9 : blink ? 4 : 0.2 }} shadow={false} />
      </group>
      <pointLight position={[ank.x, ank.y + 0.08, ank.z + 0.15]} color="#FF2020" intensity={beep ? 1.6 : 0} distance={1} />
    </>
  );
};

const Set: React.FC<{ f: number }> = () => {
  const stone = mat('#9A9AA6', { r: 0.92 });
  const seg3 = (x: number, w: number) => <Box p={[x, 1.6, WALL_Z]} s={[w, 3.2, 0.55]} c="#9A9AA6" r={0.04} material={stone} />;
  return (
    <>
      <color attach="background" args={['#9FD3F5']} />
      <fog attach="fog" args={['#D2EAF8', 12, 34]} />
      <Sky top="#5FA8E8" mid="#BFE3F5" low="#DDEFF7" />
      <Lights sun={[0.5, 0.78, 0.55]} sunC="#FFF0D6" sunI={3.6} sky="#CFE6FF" ground="#6E8A55" hemiI={1.25} />
      <Ground c="#7CC46A" r={0.95} />
      {/* the path out, from the gate to the camera */}
      <mesh position={[0, 0.004, 1.8]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow material={mat('#D9C29A', { r: 0.95 })}>
        <planeGeometry args={[1.5, 5.4]} />
      </mesh>
      {/* the yard behind the gate */}
      <mesh position={[0, 0.003, WALL_Z - 2]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow material={mat('#A9A49C', { r: 0.95 })}>
        <planeGeometry args={[12, 4]} />
      </mesh>
      {seg3(-4.25, 7)}
      {seg3(4.25, 7)}
      <Box p={[0, 2.75, WALL_Z]} s={[1.6, 0.9, 0.55]} c="#9A9AA6" material={stone} />
      {/* coping and stone courses */}
      <Box p={[0, 3.25, WALL_Z]} s={[16, 0.12, 0.7]} c="#7E7E8A" r={0.03} />
      {Array.from({ length: 5 }, (_, i) =>
        [-1, 1].map((sd) => <Box key={`${i}${sd}`} p={[sd * 4.4, 0.55 + i * 0.6, WALL_Z + 0.282]} s={[7.2, 0.025, 0.012]} c="#84848F" r={0.004} shadow={false} />),
      )}
      <Sign p={[0, 2.74, WALL_Z + 0.3]} w={1.5} h={0.62} text="POINTS|PENITENTIARY" bg="#E9E2D0" fg="#3A3A46" radius={18} />
      {/* a watchtower and some trees */}
      <group position={[-3.6, 0, WALL_Z - 2.6]}>
        <Box p={[0, 2.6, 0]} s={[1.0, 5.2, 1.0]} c="#8A8A96" r={0.04} material={stone} />
        <Box p={[0, 5.5, 0]} s={[1.5, 0.7, 1.5]} c="#6E6E7A" r={0.04} />
        <Box p={[0, 5.5, 0.76]} s={[1.0, 0.36, 0.02]} c="#2A3046" r={0.01} />
        <mesh position={[0, 6.15, 0]} castShadow material={mat('#5A4A4A', { r: 0.8 })}>
          <coneGeometry args={[1.15, 0.6, 4]} />
        </mesh>
      </group>
      <Tree p={[2.6, 0, 1.2]} s={1.3} c="#3F8F4F" />
      <Tree p={[-2.8, 0, 2.2]} s={1.1} c="#3F8F4F" />
      <Tree p={[3.6, 0, -3.5]} s={1.6} c="#3F8F4F" />
    </>
  );
};

export const parole: ClipDef<Props> = {
  id: 'joke-parole-3d',
  set: 'custom',
  Set,
  envAt: [0, 1.4, 1.5],
  remap: makeRemap(),
  character: 'blender',
  camera: camDef(
    {
      az: [[0, 0], [BUZZ, 4], [OUT, 8], [118, -6], [165, -8]],
      y: [[0, 1.55], [OUT, 1.45], [118, 1.2], [165, 1.25]],
      dist: [[0, 2.9], [BUZZ, 3.1], [OUT, 3.9], [118, 4.6], [165, 5.0]],
      ty: [[0, 1.5], [OUT, 1.35], [118, 1.15], [165, 1.2]],
      tz: [[0, Z0], [OUT, Z0 + 0.2], [118, 1.4], [165, 1.5]],
    },
    [[BUZZ, 0.3], [SLIDE[1], 0.5], [FREE, 0.2]],
  ),
  state: ({ t, f, cam }: Shot) => ({ body: body(t, cam.az), props: { f } }),
  Props: ParoleProps,
  words: [
    { f: BUZZ, text: 'BZZZT!', x: 780, y: 760, size: 120, rot: 8, color: '#FFD064' },
    { f: FREE, text: 'FREE!', x: 300, y: 980, size: 170, rot: -8, color: '#9BF0B8' },
  ],
  shorts: true,
  cardLift: 0.12,
  card: { kind: 'ribbon', title: 'OUT ON PAROLE', start: CARD, pts: '1', unit: 'LOG', caption: 'STILL ELIMINATED', color: '#45B87A', dark: '#2A7D52', light: '#D3F5E2' },
  fx: fxHits([[SLIDE[1], 0.4], [FREE, 0.5]], { bloom: 0.9 }),
};
