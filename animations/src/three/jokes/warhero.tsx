import React from 'react';
import * as THREE from 'three';
import { RigView } from '../blender/rig';
import { E, seg } from '../kit/math';
import { ArmPose, armTrack, v } from '../kit/moves';
import { BodySpec, Pose, faceTimeline, makeRemap } from '../kit/rig';
import { CastView, ClipDef, Shot } from '../kit/stage';
import { ARM, Box, Confetti, Cyl, Sign, bodyOf, camDef, chestOf, footAt, fxHits, mat, pelvisY, reach, swingArms, walk } from './kit';
import { DayStreet } from './sets';
import { Medal } from './wear';

// joke-warhero-3d · War Hero. Under a WELCOME HOME banner, two of the crew
// march in (0-62, a step every 6) carrying Flexander high on their hands.
// They stop (62), a medal drops onto his chest (66-74, DING 75), confetti
// (78, 84) and three bounces (88, 98, 108). Card at 120.

const STOP = 62;
const MEDAL = [66, 74];
const BOUNCE = [88, 98, 108];
const CARD = 120;
const Z0 = -4.0;
const Z1 = 0.1;
const W = (x: number) => ({ t0: 0, t1: STOP, from: [x, Z0] as [number, number], to: [x, Z1] as [number, number], step: 6, lift: 0.06 });

/** a bounce: the carriers dip, then throw him up */
const bounce = (t: number) => BOUNCE.reduce((a, b) => a + (t >= b - 4 && t < b + 8 ? (t < b ? -0.4 * Math.sin((Math.PI * (t - b + 4)) / 8) : Math.sin((Math.PI * (t - b)) / 8)) : 0), 0);
const marchZ = (t: number) => walk(t, W(0)).pelvis.z;
const marchBob = (t: number) => {
  const w = walk(t, W(0));
  return 0.02 * Math.abs(Math.sin(Math.PI * w.phase)) * w.speed;
};
/** his pelvis, high on their hands (real height) */
const heroY = (t: number) => 2.12 + marchBob(t) + 0.16 * Math.max(0, bounce(t));

// ---------------------------------------------------------------- the carriers
const carrier = (x: number, side: 1 | -1) => {
  const face = faceTimeline([[0, 'grit'], [STOP, 'smile'], [76, 'grin'], [90, 'happy']], { blinks: [20 + side * 6, 70, 100] });
  return (t: number): BodySpec => {
    const w = walk(t, W(x));
    const dip = Math.min(0, bounce(t)) * 0.07 + Math.max(0, bounce(t)) * 0.02;
    const up: ArmPose = { ...ARM.up, shape: 'open' };
    const b = bodyOf({ pelvis: w.pelvis.clone().add(v(0, dip / 1.5, 0)), torso: [-0.04, w.yaw, 0.05 * side], armL: up, armR: up, feet: w.feet, head: [-0.12, 0.1 * side, 0], face: face(t), shrug: 0.4 });
    const z = marchZ(t);
    const hy = heroY(t) - 0.1;
    // the inner hand under his thigh, the outer under his back
    reach(b, side > 0 ? 'R' : 'L', v(side * 0.13, hy, z + 0.18), 1, 'open');
    reach(b, side > 0 ? 'L' : 'R', v(side * 0.3, hy + 0.04, z - 0.12), 1, 'open');
    return b;
  };
};
const right = carrier(0.44, 1);
const left = carrier(-0.44, -1);

// ---------------------------------------------------------------- the hero (main)
const heroFace = faceTimeline([[0, 'grin'], [40, 'happy'], [MEDAL[0], 'wow'], [MEDAL[1] + 1, 'pop'], [78, 'grin'], [100, 'happy'], [112, 'grin']], { blinks: [16, 50, 96] });
const wave = (t: number): ArmPose => ({ ...ARM.cheer, at: [0.5 + 0.08 * Math.sin(t * 0.45), 1.12, 0.14] });
const heroArmR = armTrack([[0, ARM.up], [MEDAL[0], ARM.hang, 6], [80, ARM.up, 5]]);
const hero = (t: number): BodySpec => {
  const z = marchZ(t);
  const pelvis = v(0, pelvisY(heroY(t)), z);
  const sway = Math.sin(t * 0.33) * 0.04;
  const kick = (side: number) => footAt(v(side * 0.14, heroY(t) - 0.7 + 0.05 * Math.sin(t * 0.5 + side), z + 0.5), side * 0.15, -0.3);
  return bodyOf({
    pelvis,
    torso: [-0.12, sway, -sway * 0.5],
    armL: t < MEDAL[0] || t > 80 ? wave(t) : ARM.hang,
    armR: heroArmR(t),
    feet: { L: kick(1), R: kick(-1) },
    head: [t > MEDAL[0] && t < 80 ? 0.35 * Math.sin(Math.PI * seg(t, MEDAL[0], 80)) : -0.06, sway, 0],
    face: heroFace(t),
    shrug: 0.15,
  });
};

// ---------------------------------------------------------------- props and set
type Props = { f: number };
const HeroProps: React.FC<{ shot: Shot; pose: Pose; props: Props; rig?: RigView; cast?: CastView[] }> = ({ pose, props: { f } }) => {
  const chest = chestOf(pose).add(v(0, -0.04, 0.17).applyQuaternion(pose.torsoQ));
  const k = E.in(seg(f, MEDAL[0], MEDAL[1]));
  const swing = f > MEDAL[1] ? Math.sin((f - MEDAL[1]) * 0.5) * 0.3 * Math.exp(-(f - MEDAL[1]) / 12) : 0;
  const at = f < MEDAL[1] ? chest.clone().add(v(0.4 * (1 - k), 2.4 * (1 - k), 0.2 * (1 - k))) : chest;
  const z = marchZ(f);
  return (
    <>
      {f >= MEDAL[0] && (
        <group position={at} quaternion={pose.torsoQ} rotation-z={swing} scale={1.6}>
          <group rotation={f < MEDAL[1] ? [k * 6, k * 4, 0] : [0, 0, swing]}>
            <Medal />
          </group>
        </group>
      )}
      <Confetti f={f} f0={78} at={[0, 3.4, z + 0.3]} up={1.2} spread={1.4} seed={3} />
      <Confetti f={f} f0={84} at={[0.2, 3.6, z]} up={1.4} spread={1.6} seed={8} />
    </>
  );
};

const flags = ['#EE5982', '#FFD064', '#4FC3F7', '#6CD98C', '#B45AC8', '#F2853A'];
const Set: React.FC<{ f: number }> = () => (
  <DayStreet wallZ={-6} road={false} seed={17} colors={['#F2A65A', '#9AD38C', '#7FB7E6', '#F27A8A']}>
    {/* the banner between two poles, and bunting across the street */}
    {[-1.95, 1.95].map((x) => (
      <Cyl key={x} p={[x, 1.85, -2.6]} r={0.05} h={3.7} c="#E8E2D6" o={{ m: 0.3, r: 0.4 }} />
    ))}
    <Sign p={[0, 3.25, -2.6]} w={3.6} h={0.7} text="WELCOME HOME" bg="#C9242E" fg="#FFF6E8" radius={20} />
    {Array.from({ length: 16 }, (_, i) => {
      const x = -3.2 + i * 0.42;
      const y = 3.95 - 0.35 * Math.sin((Math.PI * i) / 15);
      return (
        <mesh key={i} position={[x, y, -2.0]} rotation={[0, 0, Math.PI]} castShadow material={mat(flags[i % flags.length], { r: 0.7, side: THREE.DoubleSide })}>
          <circleGeometry args={[0.16, 3]} />
        </mesh>
      );
    })}
    <Box p={[2.6, 0.5, -1.2]} s={[0.8, 1.0, 0.8]} c="#E8E2D6" r={0.05} />
  </DayStreet>
);

export const warHero: ClipDef<Props> = {
  id: 'joke-warhero-3d',
  set: 'custom',
  Set,
  envAt: [0, 1.4, 1.6],
  remap: makeRemap(),
  character: 'blender',
  cast: [({ t }) => right(t), ({ t }) => left(t)],
  camera: camDef(
    {
      az: [[0, 14], [STOP, 6], [165, -6]],
      y: [[0, 1.7], [STOP, 1.8], [165, 1.85]],
      dist: [[0, 7.2], [STOP, 5.9], [MEDAL[1], 5.3], [165, 5.8]],
      ty: [[0, 1.85], [STOP, 1.95], [MEDAL[1], 2.15], [165, 2.0]],
      tz: [[0, Z0 + 0.6], [STOP, Z1], [165, Z1]],
      fov: [[0, 40], [165, 40]],
    },
    [[MEDAL[1], 0.5], ...BOUNCE.map((b) => [b, 0.25] as [number, number])],
  ),
  state: ({ t, f }: Shot) => ({ body: hero(t), props: { f } }),
  Props: HeroProps,
  words: [{ f: 75, text: 'DING!', x: 780, y: 860, size: 150, rot: 8, color: '#FFD064' }],
  shorts: true,
  cardLift: 0.22,
  card: { kind: 'ribbon', title: 'WAR HERO', start: CARD, pts: '4', unit: 'PTS', caption: 'THE DROUGHT IS OVER', color: '#2F66E6', dark: '#1C46A8', light: '#D6E2FF' },
  fx: fxHits([[MEDAL[1], 0.7], [78, 0.4]], { bloom: 0.95 }),
};
void swingArms;
