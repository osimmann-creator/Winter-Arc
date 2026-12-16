import React from 'react';
import * as THREE from 'three';
import { RigView } from '../blender/rig';
import { E, clamp, keys, seg } from '../kit/math';
import { ARMS, ArmPose, armTrack, blendArm, v } from '../kit/moves';
import { BodySpec, FootSpec, Pose, faceTimeline, lookAt, makeRemap } from '../kit/rig';
import { CastView, ClipDef, Shot } from '../kit/stage';
import { Confetti, bodyOf, camDef, footAt, fxHits, pelvisY, reach, stance, swingArms, walk } from '../jokes/kit';
import { Halo, Puff, Puffs } from '../jokes/look';
import { Court, JGREEN, JGREEN_D, PBall, Paddle, dirQ, gripQ } from './court';
import { mixFoot } from './octagon';

// jickle-3-3d · The Erne. Beach court at sunset. The ball goes wide down the
// line; he sprints for it (4-24), launches past the sideline and around the
// net post, silhouetted against the low sun, and smashes it out of the air,
// ERNE! (33). BAM! as it lands in our court. He lands in the sand (42) and
// slides (to 54), paddle up on his shoulder (62), points at us: TOO EASY. (76).
// Wink, card 98. Same beats as the cartoon jickle-3.

const RUN0 = 4;
const TAKE = 24;
const HIT = 33;
const LAND = 42;
const SLIDE = 54;
const COOL = 62;
const POINT = 76;
const WINK = 90;
const CARD = 98;

const SUN: [number, number, number] = [1.8, 4.2, -38];

// ---------------------------------------------------------------- where he is
const RUN = { t0: RUN0, t1: TAKE + 5, from: [-0.6, -1.0] as [number, number], to: [3.2, 1.75] as [number, number], step: 5, run: true, width: 0.12 };
const TAKE_G = walk(TAKE, RUN).ground;
const LAND_G = { x: 4.55, z: 1.95 };
const SLID_G = { x: 5.1, z: 2.12 };
const JUMP = 0.85; // how high his pelvis goes (m)

const airU = (t: number) => seg(t, TAKE, LAND);
/** where he stands (or would stand) on the ground, x/z */
const groundAt = (t: number) => {
  if (t < TAKE) return walk(t, RUN).ground;
  if (t < LAND) {
    const u = airU(t);
    return { x: TAKE_G.x + (LAND_G.x - TAKE_G.x) * u, z: TAKE_G.z + (LAND_G.z - TAKE_G.z) * u };
  }
  const u = E.out(seg(t, LAND, SLIDE));
  return { x: LAND_G.x + (SLID_G.x - LAND_G.x) * u, z: LAND_G.z + (SLID_G.z - LAND_G.z) * u };
};
/** his pelvis height (real m) */
const hipH = (t: number) => {
  if (t >= TAKE && t < LAND) {
    const u = airU(t);
    return 0.99 + JUMP * 4 * u * (1 - u) - 0.1 * seg(t, LAND - 3, LAND);
  }
  if (t >= LAND) return keys([[LAND, 0.89], [LAND + 3, 0.7, E.out], [SLIDE, 0.74], [COOL + 2, 0.99, E.inOut]], t);
  return 0.99 - 0.07 * Math.sin(Math.PI * seg(t, TAKE - 4, TAKE));
};
const yawAt = (t: number) => keys([[0, 0.95], [TAKE - 2, 0.95], [TAKE + 3, 1.1, E.out], [HIT - 3, 0.45, E.inOut], [HIT + 3, 0.3], [LAND, 0.75, E.inOut], [SLIDE, 0.55], [COOL, -0.15, E.inOut], [135, -0.15]], t);

// ---------------------------------------------------------------- the ball
const BALL0 = 6;
const START = v(0.5, 1.0, 7.9);
const CONTACT = v(3.86, 2.8, 1.93);
const BOUNCE = v(1.55, 0.037, 4.5);
const GONE = v(-0.4, 1.7, 9.0);
const BOUNCE_F = HIT + 4;
const ballAt = (f: number): THREE.Vector3 | null => {
  if (f < BALL0) return null;
  if (f < HIT) {
    const u = seg(f, BALL0, HIT);
    const p = START.clone().lerp(CONTACT, u);
    p.y += 2.3 * Math.sin(Math.PI * u);
    return p;
  }
  if (f < BOUNCE_F) return CONTACT.clone().lerp(BOUNCE, seg(f, HIT, BOUNCE_F));
  if (f < HIT + 13) {
    const u = seg(f, BOUNCE_F, HIT + 13);
    const p = BOUNCE.clone().lerp(GONE, u);
    p.y = BOUNCE.y + (GONE.y - BOUNCE.y) * u + 0.8 * Math.sin(Math.PI * u * 0.8);
    return p;
  }
  return null;
};

// ---------------------------------------------------------------- him
const TROPHY: ArmPose = { at: [0.34, 0.74, -0.16], axis: [0, 1, 0], pole: [0.6, 0.5, -0.7], shape: 'fist' };
const SCRATCH: ArmPose = { at: [0.14, 0.52, -0.34], axis: [0, -1, 0], pole: [0.6, 0.9, -0.3], shape: 'fist' };
const SMASH: ArmPose = { at: [0.14, 1.2, 0.34], axis: [0, 1, 0.4], pole: [1, 0, -0.3], shape: 'fist' };
const FOLLOW: ArmPose = { at: [-0.22, -0.05, 0.42], axis: [-0.4, -1, 0.2], pole: [1, -0.3, 0], shape: 'fist' };
const AIM_L: ArmPose = { at: [0.34, 1.08, 0.36], axis: [0, 0.4, 1], pole: [1, -0.3, 0], shape: 'point', palm: [-1, 0, 0] };
const TUCK_L: ArmPose = { at: [0.18, -0.02, 0.3], axis: [0, 1, 0], pole: [1, -0.6, 0], shape: 'fist' };
const BAL_L: ArmPose = { at: [0.62, 0.3, 0.1], axis: [1, 0.2, 0], pole: [0, -1, -0.3], shape: 'open', palm: [0, -1, 0] };
const LOW_R: ArmPose = { at: [0.4, -0.12, 0.32], axis: [0.3, 0.2, 1], pole: [1, -0.4, -0.3], shape: 'fist' };
// paddle up on his right shoulder
const SHOULDER: ArmPose = { at: [0.2, 0.52, 0.2], axis: [0, 1, -0.3], pole: [0.6, -1, 0.4], shape: 'fist' };
// pointing straight down the lens
const POINT_AT: ArmPose = { at: [0.2, 0.56, 0.62], axis: [0, 0.1, 1], pole: [1, -0.6, 0], shape: 'point', palm: [-1, 0, 0] };

const armR = armTrack([[0, LOW_R], [TAKE - 2, TROPHY, 5], [HIT - 6, SCRATCH, 3], [HIT - 2, SMASH, 2], [HIT + 1, FOLLOW, 5], [LAND + 2, LOW_R, 8], [COOL - 6, SHOULDER, 7]]);
const armL = armTrack([[0, ARMS.hips], [TAKE - 2, AIM_L, 5], [HIT - 4, TUCK_L, 4], [HIT + 3, BAL_L, 6], [SLIDE, BAL_L], [COOL - 6, ARMS.hips, 7], [POINT - 4, POINT_AT, 4], [POINT + 16, ARMS.hips, 7]]);
const face = faceTimeline(
  [[0, 'focus'], [RUN0, 'grit'], [TAKE, 'grit'], [HIT - 3, 'strain'], [HIT, 'pop'], [HIT + 6, 'grin'], [LAND, 'wow'], [LAND + 5, 'grin'], [COOL - 2, 'cocky'], [POINT + 10, 'grin'], [WINK - 3, 'cocky'], [CARD + 6, 'smile']],
  { blinks: [2, 68, 110, 126], wink: { t: WINK, side: 'L' } },
);

/** feet in the air: lead knee tucked up in front, the other trailing behind */
const airFeet = (t: number, px: number, pz: number, h: number, yaw: number): { L: FootSpec; R: FootSpec } => {
  const fwd = { x: Math.sin(yaw), z: Math.cos(yaw) };
  const left = { x: Math.cos(yaw), z: -Math.sin(yaw) };
  const tuck = Math.sin(Math.PI * airU(t));
  const lead = v(px + fwd.x * 0.22 * tuck + left.x * 0.13, h - 0.88 + 0.38 * tuck, pz + fwd.z * 0.22 * tuck + left.z * 0.13);
  const trail = v(px - fwd.x * 0.3 * tuck - left.x * 0.13, h - 0.9 + 0.2 * tuck, pz - fwd.z * 0.3 * tuck - left.z * 0.13);
  return { L: footAt(lead, yaw + 0.1, -0.3 * tuck), R: footAt(trail, yaw - 0.1, 0.5 * tuck) };
};

const amaan = (t: number, camAz: number): BodySpec => {
  const g = groundAt(t);
  const h = hipH(t);
  const yaw = yawAt(t);
  const w = walk(Math.min(t, TAKE), RUN);
  // feet: running, flying, landing wide and sliding
  const run = w.feet;
  const air = airFeet(t, g.x, g.z, h, yaw);
  const wide = stance(g.x, g.z, yaw, 0.28);
  const off = E.inOut(seg(t, TAKE - 1, TAKE + 3));
  const down = E.inOut(seg(t, LAND - 3, LAND));
  const stand = stance(g.x, g.z, yaw, 0.28 - 0.08 * E.inOut(seg(t, SLIDE + 2, COOL + 2)));
  let L = mixFoot(run.L, air.L, off);
  let R = mixFoot(run.R, air.R, off, -1);
  L = mixFoot(L, t < SLIDE ? wide.L : stand.L, down);
  R = mixFoot(R, t < SLIDE ? wide.R : stand.R, down, -1);
  // arms: pumping on the run, then the smash
  const pump = swingArms(w.phase, w.speed, true);
  const k = E.inOut(seg(t, TAKE - 3, TAKE + 1));
  const aL = blendArm(pump.L, armL(t), t < RUN0 ? 1 : k);
  const aR = blendArm(pump.R, armR(t), t < RUN0 ? 1 : k);
  // torso: lean into the run; arch, then crunch through the smash
  const lean = 0.24 * w.speed * (1 - off);
  const arch = keys([[TAKE, 0], [HIT - 4, -0.22, E.out], [HIT + 2, 0.42, E.in], [LAND, 0.3], [LAND + 4, 0.38], [COOL, 0.08, E.inOut]], t);
  const coil = keys([[TAKE, 0], [HIT - 4, -0.42, E.out], [HIT + 2, 0.36, E.in], [LAND + 4, 0.1], [COOL, 0, E.inOut]], t);
  const roll = keys([[TAKE, 0], [HIT - 2, 0.16], [LAND, 0.08], [SLIDE, -0.06], [COOL, 0, E.inOut]], t);
  const pelvis = v(t < TAKE ? w.pelvis.x : g.x, t < TAKE ? w.pelvis.y + (pelvisY(h) - pelvisY(0.99)) : pelvisY(h), t < TAKE ? w.pelvis.z : g.z);
  // head: on the ball until it's gone, then us
  const ball = ballAt(Math.min(t, HIT + 2)) ?? CONTACT;
  const headP = v(pelvis.x, h + 0.75, pelvis.z);
  const toBall = ball.clone().sub(headP);
  const bodyYaw = yaw + coil;
  const ballYaw = Math.atan2(toBall.x, toBall.z) - bodyYaw;
  const ballPitch = -Math.atan2(toBall.y, Math.hypot(toBall.x, toBall.z));
  const watch = t < BALL0 + 2 ? E.inOut(seg(t, 0, BALL0 + 2)) : t < HIT + 3 ? 1 : 1 - E.inOut(seg(t, HIT + 3, HIT + 10));
  const look = lookAt(camAz, E.inOut(seg(t, SLIDE - 4, COOL)));
  const fc = face(t);
  fc.gaze = watch > 0.5 ? [0, 0.3] : look.gaze;
  const b = bodyOf({
    pelvis,
    torso: [lean + arch, coil, roll],
    armL: aL,
    armR: aR,
    feet: { L, R },
    head: [clamp(ballPitch * 0.7, -0.7, 0.35) * watch + 0.04 * (1 - watch), clamp(ballYaw, -1.1, 1.1) * watch + (look.yaw - bodyYaw) * (1 - watch) * 0.8, 0],
    face: fc,
    shrug: 0.2,
  });
  // the hand meets the ball at the top of the smash
  const swing = clamp(1 - Math.abs(t - (HIT - 0.5)) / 3.5);
  if (swing > 0) reach(b, 'R', CONTACT.clone().add(v(0.03, -0.22, -0.05)), E.inOut(swing), 'fist');
  return b;
};

// ---------------------------------------------------------------- props
/** sand kicked up where he lands and slides */
const SAND: Puff[] = Array.from({ length: 10 }).map((_, i) => {
  const f0 = LAND + i * 1.3;
  const g = groundAt(f0);
  return {
    at: v(g.x + 0.1 * Math.sin(i * 2.3), 0.05, g.z + 0.1 * Math.cos(i * 1.7)),
    f0: Math.round(f0),
    dir: v(0.35 + 0.15 * Math.sin(i), 0.5 - 0.03 * i, 0.08 * Math.cos(i * 1.3)),
    life: 22 - i,
    size: 0.11 - 0.005 * i,
    grow: 0.45,
    alpha: 0.85 - 0.04 * i,
    n: 5,
    rise: 0.15,
    seed: 70 + i,
  };
});

type Props = { f: number };
const ErneProps: React.FC<{ shot: Shot; pose: Pose; props: Props; rig?: RigView; cast?: CastView[] }> = ({ pose, props: { f }, rig }) => {
  const sock = rig?.sockets.R;
  let hand: { pos: THREE.Vector3; q: THREE.Quaternion } | undefined;
  if (sock) {
    const onShoulder = E.inOut(seg(f, COOL - 4, COOL + 2));
    const q = gripQ(pose.R, f < TAKE ? 0.9 : 0.5);
    const yaw = yawAt(f);
    const up = dirQ(v(-0.25, 1, -0.75).applyAxisAngle(v(0, 1, 0), yaw), v(0, 0, 1).applyAxisAngle(v(0, 1, 0), yaw));
    // at the smash the blade points up at the ball, face toward it
    const aim = dirQ(CONTACT.clone().sub(sock.pos), v(0, -0.2, 1));
    const smash = clamp(1 - Math.abs(f - (HIT - 0.5)) / 3.5);
    hand = { pos: sock.pos, q: q.slerp(aim, E.inOut(smash)).slerp(up, onShoulder) };
  }
  const ball = ballAt(f);
  const fast = f >= HIT ? 1 : 0;
  return (
    <>
      {hand && (
        <group position={hand.pos} quaternion={hand.q}>
          <Paddle hot={0.35 * Math.exp(-Math.max(0, f - HIT) / 5) * (f >= HIT ? 1 : 0)} />
        </group>
      )}
      {ball && <PBall p={ball} spin={f * (fast ? 1.4 : 0.4)} glowK={fast * 1.1} />}
      {ball && fast > 0 && (
        <>
          <Halo p={ball} s={0.14} c="#FFB040" i={1.2} id="je-fire" />
          {[1, 2, 3].map((k) => {
            const back = ballAt(f - 0.35 * k);
            return back ? <Halo key={k} p={back} s={0.11} c="#FF8A30" i={0.9 - 0.2 * k} id={`je-trail${k}`} /> : null;
          })}
        </>
      )}
      {f >= HIT && f < HIT + 6 && <Halo p={CONTACT} s={1.0 * (1 - (f - HIT) / 6)} c="#FFE08A" i={1.7} id="je-pop" />}
      {f >= BOUNCE_F && f < BOUNCE_F + 7 && <Halo p={BOUNCE.clone().add(v(0, 0.05, 0))} s={0.8 * (1 - (f - BOUNCE_F) / 7)} c="#FFF0C0" i={1.4} id="je-bam" />}
      {f >= LAND && <Puffs f={f} puffs={SAND} tint={[1, 0.86, 0.66]} />}
      {f >= CARD + 2 && <Confetti f={f} f0={CARD + 2} at={[SLID_G.x - 0.3, 4.2, SLID_G.z + 0.4]} n={110} spread={2.6} up={1.0} seed={143} />}
    </>
  );
};

export const jickleErne: ClipDef<Props> = {
  id: 'jickle-3-3d',
  set: 'custom',
  Set: ({ f }) => <Court f={f} theme="sunset" sunAt={SUN} />,
  envAt: [3, 1.6, 2],
  remap: makeRemap(),
  character: 'blender',
  camera: camDef(
    {
      az: [[0, -6], [TAKE, -2], [HIT, 4], [LAND + 4, 6], [COOL, 2], [135, 0]],
      y: [[0, 1.5], [TAKE, 1.5], [HIT, 1.7], [LAND + 4, 1.3], [COOL + 4, 1.45], [135, 1.5]],
      dist: [[0, 5.2], [TAKE, 4.6], [HIT, 4.3], [LAND + 4, 3.9], [COOL + 4, 3.3], [135, 3.4]],
      ty: [[0, 1.2], [TAKE, 1.5], [HIT, 2.05], [LAND + 4, 1.35], [COOL + 4, 1.5], [135, 1.45]],
      tx: [[0, -0.35], [TAKE, 2.3], [HIT, 3.4], [LAND, 4.4], [SLIDE, 4.95], [COOL + 4, 5.0], [135, 5.0]],
      tz: [[0, -0.8], [TAKE, 1.1], [HIT, 1.6], [SLIDE, 2.05], [135, 2.1]],
      fov: [[0, 40], [HIT - 4, 36], [HIT + 4, 38], [135, 40]],
    },
    [[HIT, 0.5], [LAND, 0.5]],
    [HIT, LAND],
  ),
  state: (shot: Shot) => ({ body: amaan(shot.t, shot.cam.az), props: { f: shot.f } }),
  Props: ErneProps,
  words: [
    { f: HIT, text: 'ERNE!', x: 540, y: 330, size: 200, rot: -5, color: '#FFD064', dur: 14 },
    { f: HIT + 5, text: 'BAM!', x: 300, y: 1650, size: 160, rot: 8, color: '#FFFFFF', dur: 12 },
    { f: POINT, text: 'TOO EASY.', x: 540, y: 310, size: 130, rot: -3, color: '#FFFFFF', dur: 20 },
  ],
  shorts: true,
  skirtStiff: 0.9,
  cardLift: 0.12,
  card: { kind: 'ribbon', title: 'THE ERNE', start: CARD, color: JGREEN, dark: JGREEN_D, pts: '+0.5' },
  fx: fxHits([[HIT, 0.5], [LAND, 0.3]], { bloom: 0.8 }),
};
