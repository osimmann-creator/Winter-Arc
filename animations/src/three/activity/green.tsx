import React from 'react';
import * as THREE from 'three';
import { RigView } from '../blender/rig';
import { E, Key, lerp, rng, seg } from '../kit/math';
import { ArmPose, blendArm, v } from '../kit/moves';
import { faceTimeline, makeRemap } from '../kit/rig';
import { CastView, ClipDef, Shot } from '../kit/stage';
import { Box, Building, Car, Confetti, Cyl, Sign, camDef, fxHits } from '../jokes/kit';
import { Halo, Puff, Puffs, geo, plain } from '../jokes/look';
import { Clouds, SunnyDay, clouds } from './park';
import { makeRunner } from './runner';

// run-7-3d · Green Light. A city corner. He jogs on the spot at the curb while
// the cross traffic whooshes past, checks his watch, tap tap tap (4),
// C'MONNN... (14). The signal flips to WALK (28), he drops into a sprinter's
// crouch and launches, GO GO GO! (34), across the street and down the block.
// SKRRT! (70), a squash and a double thumbs-up (78), a wink. Card 92. Same
// beats, words and footsteps as the cartoon run-7.

const GO = 32;
const WALK = 28;
const SKID = 70;
const POSE = 78;
const CARD = 92;

const BLUE = '#5C7CF0';
const BLUE_D = '#3550B8';

const FALLS = [5.5, 11.0, 16.5, 22.0, 27.5, 33.0, 37.6, 40.7, 43.8, 46.9, 50.0, 53.1, 56.2, 59.3, 62.4, 65.5, 68.6, 72.4];
const SPEED: Key[] = [[0, 0], [GO + 1, 0], [GO + 5, 0.44, E.in], [SKID - 4, 0.42], [SKID + 6, 0.03, E.out], [SKID + 10, 0, E.out]];
const Z0 = -9;

/** fist out front, thumb up */
const THUMB: ArmPose = { at: [0.26, 0.46, 0.42], axis: [0, 1, 0], pole: [1, -0.6, 0], shape: 'fist' };
/** his left wrist up in front of his chest, to look at a watch */
const WATCH: ArmPose = { at: [0.04, 0.56, 0.36], axis: [-1, 0, 0.15], pole: [1, -0.7, 0], shape: 'fist' };
/** a sprinter's cock: one arm forward, one back */
const SET_F: ArmPose = { at: [0.22, 0.32, 0.4], axis: [0, 1, 0.3], pole: [1, -0.5, -0.2], shape: 'fist' };
const SET_B: ArmPose = { at: [0.3, 0.12, -0.34], axis: [0, -0.3, -1], pole: [1, -0.4, 0.3], shape: 'fist' };

const face = faceTimeline(
  [[0, 'focus'], [13, 'grit'], [WALK - 1, 'wow'], [GO - 2, 'pop'], [GO + 4, 'strain'], [SKID - 1, 'grit'], [POSE - 1, 'grin'], [94, 'cocky'], [108, 'grin']],
  { blinks: [8, 24, 100, 122] },
);

const runner = makeRunner({
  falls: FALLS,
  speed: SPEED,
  from: [0, Z0],
  skid: SKID,
  squash: POSE - 2,
  up: POSE,
  end: { L: THUMB, R: THUMB },
  face,
  hook: (t, p) => {
    // checking his watch, impatient
    const w = E.inOut(seg(t, 8, 12)) * (1 - E.inOut(seg(t, 22, 26)));
    if (w > 0.001) {
      p.armL = blendArm(p.armL, WATCH, w);
      p.head = [lerp(p.head[0], 0.38, w), lerp(p.head[1], 0.12, w), p.head[2]];
      p.face.gaze = [lerp(p.face.gaze[0], 0.1, w), lerp(p.face.gaze[1], -0.4, w)];
    }
    // eyes on the signal as it flips (on his left, ahead)
    const sg = E.inOut(seg(t, 25, 28)) * (1 - E.inOut(seg(t, GO - 2, GO)));
    if (sg > 0.001) {
      p.head = [lerp(p.head[0], -0.12, sg), lerp(p.head[1], 0.45, sg), p.head[2]];
      p.face.gaze = [lerp(p.face.gaze[0], 0.3, sg), lerp(p.face.gaze[1], 0.1, sg)];
    }
    // the sprinter's crouch, then the launch
    const c = E.out(seg(t, GO - 3, GO)) * (1 - E.inOut(seg(t, GO + 1, GO + 5)));
    if (c > 0.001) {
      p.pelvis = p.pelvis.clone().add(v(0, -0.14 * c, -0.05 * c));
      p.torso = [p.torso[0] + 0.42 * c, p.torso[1], p.torso[2]];
      p.head = [lerp(p.head[0], -0.3, c), lerp(p.head[1], 0, c), p.head[2]];
      p.armL = blendArm(p.armL, SET_B, c);
      p.armR = blendArm(p.armR, SET_F, c);
    }
    // a wink at the camera
    const wk = seg(t, 94, 97) * (1 - seg(t, 104, 107));
    if (wk > 0.001) p.head = [p.head[0], p.head[1], p.head[2] + 0.12 * wk];
    return p;
  },
});
const { zAt } = runner;
const STOP_Z = zAt(98);

// ---------------------------------------------------------------- the street
const ROAD0 = Z0 + 1.3;
const ROAD1 = Z0 + 9.3;
const SIG = v(0.95, 0, Z0 + 0.7);

/** the pedestrian signal: DON'T WALK in orange, then WALK in white (on both faces) */
const Signal: React.FC<{ f: number }> = ({ f }) => {
  const go = f >= WALK;
  const blink = go ? 1 : 0.85 + 0.15 * Math.sin(f * 0.5);
  const pop = go ? 1 + 0.25 * Math.sin(Math.PI * seg(f, WALK, WALK + 6)) : 1;
  return (
    <group position={SIG}>
      <Cyl p={[0, 1.4, 0]} r={0.06} r2={0.05} h={2.8} c="#2E3240" o={{ m: 0.6, r: 0.4 }} />
      <group position={[0, 2.25, 0]} scale={pop}>
        <Box s={[0.62, 0.5, 0.3]} c="#22252E" r={0.04} o={{ r: 0.5 }} />
        {[1, -1].map((s) => (
          <group key={s} position={[0, 0, s * 0.155]} rotation={[0, s > 0 ? 0 : Math.PI, 0]}>
            <Sign w={0.54} h={0.4} text={go ? 'WALK' : 'WAIT'} bg="#15161C" fg={go ? '#FFFFFF' : '#FF8A2A'} glow={go ? 1.6 : 1.4 * blink} depth={0} radius={8} />
          </group>
        ))}
        {/* a hood over each face */}
        {[1, -1].map((s) => (
          <Box key={s} p={[0, 0.27, s * 0.22]} s={[0.66, 0.04, 0.16]} c="#22252E" r={0.01} />
        ))}
      </group>
      <Halo p={[0, 2.25, 0.3]} s={go ? 1.6 : 1.0} c={go ? '#E8F4FF' : '#FF8A2A'} i={go ? 0.45 : 0.22 * blink} id="glSig" />
      {/* the button box */}
      <Box p={[0, 1.15, -0.07]} s={[0.14, 0.2, 0.08]} c="#E2C340" r={0.02} />
    </group>
  );
};

/** cross traffic: cars whoosh past along the cross street until the light turns */
const TRAFFIC = [
  { z: ROAD0 + 1.0, dir: 1, f0: -6, c: '#E2463E', v: 0.55 },
  { z: ROAD0 + 2.4, dir: -1, f0: 4, c: '#2F7BE6', v: 0.5 },
  { z: ROAD0 + 1.0, dir: 1, f0: 10, c: '#38A86A', v: 0.6 },
];
const Traffic: React.FC<{ f: number }> = ({ f }) => (
  <>
    {TRAFFIC.map((c, i) => {
      const x = c.dir * (-18 + c.v * (f - c.f0) * 2);
      if (Math.abs(x) > 26) return null;
      return (
        <group key={i} position={[x, 0, c.z]} rotation={[0, c.dir > 0 ? 0 : Math.PI, 0]}>
          <Car c={c.c} c2="#2B2A3A" f={f} spin={f * 0.9} />
        </group>
      );
    })}
  </>
);

const DUST: Puff[] = (() => {
  const out: Puff[] = [];
  // the launch: a burst behind his feet
  out.push({ at: v(0, 0.05, Z0 - 0.2), f0: GO + 1, dir: v(0, 0.3, -1), life: 26, size: 0.18, grow: 2.4, alpha: 0.4, n: 7, rise: 0.12, seed: 3 });
  FALLS.forEach((f0, i) => {
    if (f0 < GO + 3 || f0 > SKID) return;
    const g = runner.run(f0).ground;
    out.push({ at: v(g.x + (i % 2 ? -0.1 : 0.1), 0.04, g.z + 0.1), f0, dir: v(0, 0.3, -0.9), life: 18, size: 0.08, grow: 2.2, alpha: 0.3, n: 3, rise: 0.06, seed: 30 + i });
  });
  for (let f0 = SKID; f0 <= SKID + 8; f0 += 1.5) {
    const z = runner.run(f0).ground.z;
    const fade = 1 - seg(f0, SKID + 2, SKID + 8);
    out.push({ at: v(0.16, 0.06, z + 0.4), f0, dir: v(0.5, 0.35, -0.9), life: 28, size: 0.2, grow: 2.2, alpha: 0.28 * fade + 0.05, n: 5, rise: 0.15, seed: Math.round(f0 * 3) });
    out.push({ at: v(-0.15, 0.06, z - 0.2), f0: f0 + 0.7, dir: v(-0.5, 0.3, -0.8), life: 24, size: 0.16, grow: 2.0, alpha: 0.22 * fade + 0.04, n: 4, rise: 0.12, seed: Math.round(f0 * 7) });
  }
  return out;
})();

type Props = { f: number };
const GreenProps: React.FC<{ shot: Shot; props: Props; rig?: RigView; cast?: CastView[] }> = ({ props: { f } }) => (
  <>
    <Signal f={f} />
    <Traffic f={f} />
    <Puffs f={f} puffs={DUST} tint={[0.86, 0.86, 0.88]} />
    {f >= CARD - 2 && <Confetti f={f} f0={CARD - 2} at={[0, 3.4, STOP_Z - 0.4]} n={80} spread={2.2} up={1.2} seed={8} />}
  </>
);

const COLORS = ['#D9805A', '#7FB0D8', '#E7C27A', '#B07C9E', '#8EBF8C', '#E39A7E', '#A6B4C8'];
const blocks = (seed: number, z0: number, z1: number) => {
  const r = rng(seed);
  const out: { z: number; w: number; h: number; c: string; seed: number }[] = [];
  let z = z0;
  let i = 0;
  while (z < z1) {
    const w = 3.2 + r() * 2.6;
    if (z + w > z1 + 1) break;
    out.push({ z: z + w / 2, w, h: 7 + r() * 11, c: COLORS[(i + seed) % COLORS.length], seed: seed * 17 + i });
    z += w + 0.1;
    i++;
  }
  return out;
};
// buildings along his block (behind him), and along the next block (where he runs to)
const SIDES = [
  { x: -6.8, rot: Math.PI / 2, list: [...blocks(3, -46, ROAD0 - 0.6), ...blocks(5, ROAD1 + 0.6, 28)] },
  { x: 6.8, rot: -Math.PI / 2, list: [...blocks(8, -46, ROAD0 - 0.6), ...blocks(9, ROAD1 + 0.6, 28)] },
];
const CLOUDS = clouds(17, 7, -50, 26);

const Set: React.FC<{ f: number }> = ({ f }) => (
  <>
    <SunnyDay span={16} sun={[7, 11, 5]} sunI={2.8} fog={['#D8E6F2', 26, 70]} />
    {/* sidewalks: pale concrete, his corner and the far one */}
    <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.0, -12]} material={plain('#D3CEC6', { roughness: 0.9 })} receiveShadow geometry={geo('gl-walk', () => new THREE.PlaneGeometry(60, 90))} />
    {Array.from({ length: 30 }).map((_, i) => (
      <mesh key={i} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.002, -46 + i * 2.5]} material={plain('#BDB8B0', { roughness: 1 })} geometry={geo('gl-seam', () => new THREE.PlaneGeometry(12, 0.03))} />
    ))}
    {/* the cross street with its crosswalk and lane lines */}
    <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.006, (ROAD0 + ROAD1) / 2]} material={plain('#555A66', { roughness: 0.9 })} receiveShadow geometry={geo('gl-road', () => new THREE.PlaneGeometry(80, ROAD1 - ROAD0))} />
    {[-0.08, 0.08].map((d) => (
      <mesh key={d} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.01, (ROAD0 + ROAD1) / 2 + d]} material={plain('#F5C030', { roughness: 0.7 })} geometry={geo('gl-center', () => new THREE.PlaneGeometry(80, 0.08))} />
    ))}
    {Array.from({ length: 9 }).map((_, i) => (
      <mesh key={i} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.012, ROAD0 + 0.5 + i * 0.88]} material={plain('#F4F4F2', { roughness: 0.7 })} geometry={geo('gl-zebra', () => new THREE.PlaneGeometry(3.0, 0.48))} />
    ))}
    {[ROAD0, ROAD1].map((z) => (
      <Box key={z} p={[0, 0.06, z]} s={[80, 0.14, 0.14]} c="#A9A6A0" r={0.02} />
    ))}
    {/* buildings */}
    {SIDES.map((sd, j) =>
      sd.list.map((b, i) => (
        <group key={`${j}-${i}`} position={[sd.x, 0, b.z]} rotation={[0, sd.rot, 0]}>
          <Building x={0} z={0} w={b.w} h={b.h} d={2.6} c={b.c} win={{ rows: Math.round(b.h / 1.6), cols: 3, c: '#9CCBEA' }} seed={b.seed} />
        </group>
      )),
    )}
    {/* buildings across the cross street, seen behind the corner */}
    {[-1, 1].map((s) =>
      [0, 1, 2].map((i) => (
        <group key={`${s}${i}`} position={[s * (10 + i * 4.6), 0, ROAD0 - 2.2]}>
          <Building x={0} z={0} w={4.4} h={8 + ((i * 5 + (s > 0 ? 3 : 0)) % 9)} d={2.6} c={COLORS[(i + (s > 0 ? 2 : 4)) % COLORS.length]} win={{ rows: 5, cols: 3, c: '#9CCBEA' }} seed={40 + i + (s > 0 ? 9 : 0)} />
        </group>
      )),
    )}
    {/* trees in pits along the far block */}
    {[ROAD1 + 3, ROAD1 + 9, ROAD1 + 15].map((z, i) => (
      <group key={i} position={[i % 2 ? 4.2 : -4.2, 0, z]}>
        <Cyl p={[0, 1.0, 0]} r={0.1} r2={0.07} h={2.0} c="#6B4A32" o={{ r: 0.9 }} />
        <mesh position={[0, 2.5, 0]} castShadow material={plain('#4FA055', { roughness: 0.8 })} geometry={geo('gl-crown', () => new THREE.IcosahedronGeometry(1.0, 1))} />
      </group>
    ))}
    <Clouds f={f} list={CLOUDS} />
  </>
);

const TZ: [number, number][] = [0, 12, 24, 32, 36, 40, 48, 56, 64, 72, 80, 90, 100, 135].map((f) => [f, zAt(f) + 0.1]);

export const green: ClipDef<Props> = {
  id: 'run-7-3d',
  set: 'custom',
  Set,
  envAt: [0, 1.4, 2],
  remap: makeRemap(),
  character: 'blender',
  camera: camDef(
    {
      az: [[0, 28], [WALK - 4, 24], [GO, 20], [GO + 8, 22], [56, 26], [SKID, 30], [98, 26], [135, 22]],
      y: [[0, 2.1], [WALK - 2, 1.8], [GO - 2, 1.5], [GO + 4, 1.7], [60, 1.75], [SKID, 1.65], [96, 1.85], [135, 1.95]],
      dist: [[0, 6.8], [14, 6.4], [WALK - 2, 6.1], [GO, 4.8], [GO + 6, 5.6], [56, 6.2], [SKID, 5.6], [90, 5.2], [104, 5.9], [135, 6.2]],
      ty: [[0, 1.25], [WALK - 2, 1.35], [GO - 2, 1.05], [GO + 4, 1.15], [SKID, 1.0], [96, 1.08], [135, 1.08]],
      tx: [[0, 0.25], [WALK - 3, 0.45], [GO, 0.1], [GO + 8, 0], [135, 0]],
      tz: TZ,
      fov: [[0, 38], [135, 38]],
    },
    [[GO + 1, 0.35], [SKID, 0.25]],
    [GO + 1],
  ),
  state: (shot: Shot) => ({ body: runner.body(shot), props: { f: shot.f } }),
  Props: GreenProps as React.FC<{ shot: Shot; props: Props; rig?: RigView; cast?: CastView[] }>,
  words: [
    { f: 4, text: 'tap tap tap', x: 300, y: 760, size: 80, rot: -8, dur: 12 },
    { f: 14, text: "C'MONNN...", x: 330, y: 680, size: 100, rot: -6, dur: 14 },
    { f: WALK, text: 'WALK!', x: 760, y: 560, size: 110, rot: 8, dur: 10 },
    { f: GO + 2, text: 'GO GO GO!', x: 540, y: 520, size: 160, rot: -6, color: '#FFD064', dur: 20 },
    { f: SKID, text: 'SKRRT!', x: 800, y: 1300, size: 120, rot: 10, dur: 14 },
  ],
  shorts: true,
  cardLift: 0.12,
  card: { kind: 'ribbon', title: 'GREEN LIGHT', start: CARD, color: BLUE, dark: BLUE_D, pts: '+1.5' },
  fx: fxHits([[GO + 1, 0.35], [SKID, 0.25]], { bloom: 0.6 }),
};

