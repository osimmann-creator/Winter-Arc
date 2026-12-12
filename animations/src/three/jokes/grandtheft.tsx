import React from 'react';
import * as THREE from 'three';
import { RigView } from '../blender/rig';
import { E, Key, keys, seg } from '../kit/math';
import { ArmPose, armTrack, blendArm, v } from '../kit/moves';
import { BodySpec, FootSpec, faceTimeline, kneePole, makeRemap } from '../kit/rig';
import { CastView, ClipDef, Shot } from '../kit/stage';
import { ARM, Car, bodyOf, camDef, footAt, fxHits, mixV, pelvisY, reach, swingArms, walk } from './kit';
import { DayStreet } from './sets';

// joke-grandtheft-3d · Grand Theft #1. A yellow convertible with #1 on the
// door waits at the curb. A guy sprints in (4-30), YOINKs the driver out
// over the door (30), opens it (36) and hops in while the driver lands on
// his backside in the road (46); VROOOM, the car is gone (48-66). HEY!! (84),
// says the driver, shaking his fist. Card at 120.

const YOINK = 30;
const DOOR = 36;
const LANDS = 46;
const GO = 48;
const HEY = 84;
const CARD = 120;
const Y = -0.14; // the road
const S = 1.45; // the car, scaled up to fit two big guys (car-local sizes below are times S)
const SEAT: [number, number, number] = [-0.05 * S, Y + 0.62 * S, 0.25 * S]; // the cushion's top
const FLOOR = Y + 0.48 * S;
const PEDAL = 0.42 * S; // where the feet rest, under the wheel
/** seated legs: knees rise, so they stay inside the car instead of splaying out through the door */
const kneeUp = (side: 1 | -1) => new THREE.Vector3(side * 0.22, 1, 0.35).normalize().applyAxisAngle(new THREE.Vector3(0, 1, 0), HEAD);
const upFoot = (f: FootSpec, side: 1 | -1): FootSpec => ({ ...f, pole: kneeUp(side) });
const HEAD = Math.PI / 2; // the car points to +x
const carX = (f: number) => (f < GO ? 0 : 10 * seg(f, GO, 66) ** 2);
/** hands on the wheel, wherever the car is */
const wheel = (dx: number, side: number) => v(0.42 * S + dx, Y + 0.8 * S, (0.25 - side * 0.13) * S);
const seated = (dx: number, tilt = 0) => ({
  pelvis: v(SEAT[0] + dx, pelvisY(SEAT[1] + 0.07), SEAT[2]),
  feet: { L: upFoot(footAt(v(PEDAL + dx, FLOOR + 0.077, SEAT[2] - 0.15), HEAD + 0.1), 1), R: upFoot(footAt(v(PEDAL + dx, FLOOR + 0.077, SEAT[2] + 0.15), HEAD - 0.1), -1) },
  torso: [-0.12 + tilt, HEAD, 0] as [number, number, number],
});

// ---------------------------------------------------------------- the thief (main)
const RUN = { t0: 4, t1: YOINK - 2, from: [-4.2, 1.05] as [number, number], to: [-0.3, 1.25] as [number, number], step: 4, run: true };
const thiefFace = faceTimeline([[0, 'grit'], [YOINK, 'pop'], [33, 'cocky'], [44, 'grin'], [GO, 'cocky']], { blinks: [20, 58] });
const grab: ArmPose = { at: [0.28, 0.62, 0.55], axis: [0, 1, 0], pole: [1, -0.6, 0], shape: 'fist' };
const pull: ArmPose = { at: [0.3, 0.38, 0.32], axis: [0, 1, 0], pole: [1, -0.4, -0.4], shape: 'fist' };
const thiefArm = armTrack([[0, ARM.hang], [YOINK - 5, grab, 4], [YOINK + 1, pull, 3], [DOOR - 2, ARM.forward, 3], [40, ARM.wide, 4]]);
const hop = (t: number) => E.sine(seg(t, 38, LANDS));
const thief = (t: number): BodySpec => {
  if (t < 38) {
    const w = walk(t, RUN);
    const arms = swingArms(w.phase, w.speed, true);
    const k = seg(t, YOINK - 6, YOINK - 2);
    const lean = 0.2 * w.speed - 0.25 * seg(t, YOINK, YOINK + 4) * (1 - seg(t, DOOR - 2, DOOR + 2));
    return bodyOf({ pelvis: w.pelvis, torso: [lean, w.yaw - 0.4 * k, 0], armL: blendArm(arms.L, thiefArm(t), k), armR: blendArm(arms.R, thiefArm(t), k), feet: w.feet, head: [0, 0.3 * k, 0], face: thiefFace(t) });
  }
  // up over the sill and down into the seat, then off with the car
  const dx = carX(t);
  const s = seated(dx);
  const k = hop(t);
  const stand = v(-0.3, pelvisY(1.02), 1.25);
  const arc = Math.sin(Math.PI * k) * 0.22;
  const pelvis = mixV(stand, s.pelvis, k).add(v(0, arc / 1.5, 0));
  const lift = Math.sin(Math.PI * k) * 0.5;
  const feet = k < 1 ? { L: { ...footAt(mixV(v(-0.2, 0.077, 0.92 + 0.2), v(PEDAL, FLOOR + 0.077, SEAT[2] - 0.15), k).add(v(0, lift, 0)), HEAD), pole: kneePole(1, HEAD).lerp(kneeUp(1), k).normalize() }, R: { ...footAt(mixV(v(-0.38, 0.077, 1.12 + 0.2), v(PEDAL, FLOOR + 0.077, SEAT[2] + 0.15), k).add(v(0, lift * 0.8, 0)), HEAD), pole: kneePole(-1, HEAD).lerp(kneeUp(-1), k).normalize() } } : s.feet;
  const b = bodyOf({ pelvis, torso: [0.1 * (1 - k) + s.torso[0] * k - 0.15 * seg(t, GO, GO + 4), HEAD, 0], armL: ARM.forward, armR: ARM.forward, feet, head: [0, 0, 0], face: thiefFace(t), shrug: 0.12 });
  reach(b, 'L', wheel(dx, 1), seg(t, 43, 47), 'grip');
  reach(b, 'R', wheel(dx, -1), seg(t, 43, 47), 'grip');
  return b;
};

// ---------------------------------------------------------------- the driver (cast)
const driverFace = faceTimeline([[0, 'happy'], [26, 'wow'], [YOINK, 'panic'], [LANDS, 'wince'], [56, 'wow'], [HEY - 4, 'grit'], [100, 'grit']], { blinks: [12, 60, 104] });
const shake = (t: number): ArmPose => ({ ...ARM.shake, at: [0.3, 0.72 + 0.06 * Math.sin(t * 1.3), 0.42] });
// (feet: his left foot sits at +x once he faces us, so the legs don't cross)
// his flight: seat -> over the door -> sat in the road, turning to face us
const flyK: Key[] = [[YOINK, 0], [LANDS, 1, E.sine]];
const DOWN = v(-1.15, pelvisY(0.0), 1.95);
const STAND = v(-1.15, pelvisY(Y + 1.02), 1.95);
const driver = (t: number): BodySpec => {
  if (t < YOINK) {
    const s = seated(0);
    const look = seg(t, 24, 29);
    const b = bodyOf({ pelvis: s.pelvis, torso: s.torso, armL: ARM.forward, armR: ARM.forward, feet: s.feet, head: [0, -0.9 * look, 0], face: driverFace(t) });
    reach(b, 'L', wheel(0, 1), 1, 'grip');
    reach(b, 'R', wheel(0, -1), 1, 'grip');
    return b;
  }
  const k = keys(flyK, t);
  const s = seated(0);
  const up = E.sine(seg(t, 62, 74)); // back on his feet
  const pelvis = mixV(mixV(s.pelvis, DOWN, k), STAND, up).add(v(0, (Math.sin(Math.PI * k) * 0.75) / 1.5, 0));
  const yaw = HEAD * (1 - k) + (t > LANDS ? -0.25 * seg(t, HEY - 8, HEY) : 0);
  const thud = t >= LANDS ? Math.exp(-(t - LANDS) / 3) * Math.sin((t - LANDS) * 1.2) : 0;
  pelvis.y += thud * 0.02;
  const out = (side: number) => mixV(mixV(v(PEDAL, FLOOR + 0.077, SEAT[2] + side * 0.15), v(DOWN.x - side * 0.17 * Math.cos(yaw), Y + 0.08, DOWN.z + 0.62), k), v(DOWN.x - side * 0.16, Y + 0.077, DOWN.z + 0.06), up).add(v(0, Math.sin(Math.PI * k) * 0.55, 0));
  const flail = blendArm(ARM.wide, ARM.panic, 0.5 + 0.5 * Math.sin(t * 1.4));
  const b = bodyOf({
    pelvis,
    torso: [-0.5 * Math.sin(Math.PI * k) - 0.32 * seg(t, LANDS - 2, LANDS) * (1 - up) + 0.2 * seg(t, HEY - 10, HEY) * up, yaw, 0.3 * Math.sin(Math.PI * k)],
    armL: t < LANDS ? flail : ARM.hang,
    armR: t < LANDS ? flail : t > HEY - 6 ? shake(t) : ARM.hang,
    feet: { L: footAt(out(-1), yaw + 0.2, k > 0.98 ? -0.6 * (1 - up) : 0), R: footAt(out(1), yaw - 0.2, k > 0.98 ? -0.6 * (1 - up) : 0) },
    head: [-0.1, t > LANDS ? 0.55 * seg(t, 52, 60) : 0, 0],
    face: driverFace(t),
  });
  // propped on his hands once he lands
  if (t > LANDS - 1) {
    const prop = seg(t, LANDS - 1, LANDS + 2) * (1 - seg(t, 58, 64));
    reach(b, 'L', v(DOWN.x + 0.26, Y + 0.02, DOWN.z - 0.32), prop, 'open');
    if (t < HEY - 6) reach(b, 'R', v(DOWN.x - 0.26, Y + 0.02, DOWN.z - 0.32), prop, 'open');
  }
  return b;
};

type Props = { f: number };
const TheftProps: React.FC<{ shot: Shot; props: Props; rig?: RigView; cast?: CastView[] }> = ({ props: { f } }) => {
  const x = carX(f);
  const door = seg(f, DOOR - 2, DOOR + 2) * (1 - seg(f, LANDS - 1, LANDS + 2));
  return (
    <group position={[x, Y, 0]} scale={S}>
      <Car c="#F5C030" c2="#7A2A2A" label="#1" door={door} spin={x / (0.21 * S)} f={f} />
    </group>
  );
};

export const grandTheft: ClipDef<Props> = {
  id: 'joke-grandtheft-3d',
  set: 'custom',
  Set: () => <DayStreet wallZ={-4.6} seed={13} />,
  envAt: [0, 1.3, 2.0],
  remap: makeRemap(),
  character: 'blender',
  cast: [({ t }) => driver(t)],
  camera: camDef(
    {
      az: [[0, -36], [YOINK, -30], [LANDS, -26], [66, -18], [HEY, -36], [165, -40]],
      y: [[0, 1.6], [LANDS, 1.45], [HEY, 1.2], [165, 1.25]],
      dist: [[0, 6.4], [YOINK, 5.8], [LANDS, 5.6], [66, 6.0], [HEY, 4.8], [165, 5.2]],
      ty: [[0, 0.95], [LANDS, 0.8], [74, 0.8], [HEY, 0.85], [165, 0.9]],
      tx: [[0, -0.7], [YOINK, -0.35], [LANDS, -0.55], [60, 0.5], [76, -0.9], [165, -1.0]],
      tz: [[0, 0.7], [LANDS, 1.0], [HEY, 1.7], [165, 1.75]],
      fov: [[0, 44], [66, 44], [HEY, 40], [165, 40]],
    },
    [[YOINK, 0.6], [LANDS, 0.9], [GO, 0.4], [HEY, 0.3]],
  ),
  state: ({ t, f }: Shot) => ({ body: thief(t), props: { f } }),
  Props: TheftProps,
  bursts: [
    { burst: { t0: GO, n: 60, speed: 1.4, up: 0.15, drag: 3, life: 22, size: 0.09, grow: 2.8, alpha: 0.35, floor: true, tint: [1.4, 1.35, 1.3] }, at: () => [v(-1.2, Y + 0.05, 0.4), v(-1.2, Y + 0.05, -0.4)] },
    { burst: { t0: LANDS, n: 40, speed: 1.0, up: 0.1, drag: 3, life: 18, size: 0.07, grow: 2.4, alpha: 0.3, floor: true, tint: [1.4, 1.35, 1.3] }, at: () => [v(DOWN.x, Y + 0.03, DOWN.z)] },
  ],
  words: [
    { f: YOINK, text: 'YOINK!', x: 330, y: 980, size: 150, rot: -10 },
    { f: GO, text: 'VROOOM!', x: 760, y: 1250, size: 150, rot: 6, color: '#FFD064' },
    { f: HEY, text: 'HEY!!', x: 360, y: 1020, size: 170, rot: -8 },
  ],
  shorts: true,
  cardLift: 0.12,
  card: { kind: 'ribbon', title: 'GRAND THEFT #1', start: CARD, pts: '#1', unit: '', caption: 'FIRST PLACE: STOLEN', color: '#E39A2E', dark: '#A8661A', light: '#FFE7C2' },
  fx: fxHits([[YOINK, 0.6], [LANDS, 0.8]]),
};
