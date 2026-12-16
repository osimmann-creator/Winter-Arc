import React from 'react';
import * as THREE from 'three';
import { RigView } from '../blender/rig';
import { E, clamp, seg } from '../kit/math';
import { ARMS, ArmPose, armTrack, v } from '../kit/moves';
import { BodySpec, Pose, faceTimeline, lookAt, makeRemap } from '../kit/rig';
import { CastView, ClipDef, Shot } from '../kit/stage';
import { Confetti, bodyOf, camDef, fxHits, pelvisY, stance } from '../jokes/kit';
import { Halo, Puff, Puffs } from '../jokes/look';
import { BALL_C, Court, JGREEN, JGREEN_D, PBall, Paddle, gripQ } from './court';
import { LensCrack, toFrame } from './lens';

// jickle-1-3d · Jickle King. Day at the club, seen from our side of the net.
// We lob him (8); he backs up and lines it up, left hand pointing at the ball
// while it hangs (24-38). Overhead smash, POP! (40): the ball comes straight
// at us and cracks the lens, CRACK! (50). The paddle smokes; he holds it up
// and blows on it (72), wink (96). Card 84. Same beats as the cartoon jickle-1.

const LOB = 8;
const BACK = 16;
const POINT = 24;
const COCK = 32;
const HIT = 40;
const CRACK = 50;
const HOLD = 60;
const BLOW = 72;
const CARD = 84;
const WINK = 98;

const Z0 = -0.35;
const Z1 = -0.75;
const PY = pelvisY(1.0) - 0.07;

// ---------------------------------------------------------------- the ball
const START = v(-1.3, 0.8, 7.6);
const CONTACT = v(-0.34, 2.5, Z1 + 0.22);
/** the lob: a slow arc that hangs at the top (the slow-mo), down onto his paddle at HIT */
const ballAt = (f: number) => {
  const u = seg(f, LOB, HIT);
  // spend the middle of the flight near the apex
  const w = u < 0.5 ? 0.5 * Math.pow(2 * u, 0.75) : 1 - 0.5 * Math.pow(2 * (1 - u), 1.6);
  const p = START.clone().lerp(CONTACT, w);
  p.y += 2.4 * Math.sin(Math.PI * w);
  return p;
};

// ---------------------------------------------------------------- him
const READY: ArmPose = { at: [0.26, 0.1, 0.42], axis: [0, 1, 0], pole: [1, -0.6, -0.1], shape: 'fist' };
const READY_L: ArmPose = { at: [0.24, 0.22, 0.38], axis: [0, 1, 0], pole: [1, -0.6, 0], shape: 'open', palm: [-0.5, 0, 0.5] };
const TROPHY: ArmPose = { at: [0.34, 0.74, -0.16], axis: [0, 1, 0], pole: [0.6, 0.5, -0.7], shape: 'fist' };
const SCRATCH: ArmPose = { at: [0.14, 0.52, -0.34], axis: [0, -1, 0], pole: [0.6, 0.9, -0.3], shape: 'fist' };
const SMASH: ArmPose = { at: [0.14, 1.24, 0.3], axis: [0, 1, 0.4], pole: [1, 0, -0.3], shape: 'fist' };
const FOLLOW: ArmPose = { at: [-0.26, -0.05, 0.4], axis: [-0.4, -1, 0.2], pole: [1, -0.3, 0], shape: 'fist' };
const AIM_L: ArmPose = { at: [0.3, 1.12, 0.38], axis: [0, 0.4, 1], pole: [1, -0.3, 0], shape: 'point', palm: [-1, 0, 0] };
const TUCK_L: ArmPose = { at: [0.1, 0.22, 0.26], axis: [0, 1, 0], pole: [1, -0.6, 0], shape: 'fist' };
// paddle held up in front of his face to blow on it
const SHOW: ArmPose = { at: [0.46, 0.34, 0.26], axis: [0, 1, 0], pole: [1, -0.5, -0.2], shape: 'fist' };

const armR = armTrack([[0, READY], [POINT - 2, TROPHY, 8], [COCK + 2, SCRATCH, 4], [HIT - 3, SMASH, 3], [HIT + 1, FOLLOW, 6], [HOLD - 6, SHOW, 8]]);
const armL = armTrack([[0, READY_L], [POINT - 4, AIM_L, 6], [HIT - 3, TUCK_L, 5], [HOLD - 4, ARMS.hips, 8]]);
const face = faceTimeline(
  [[0, 'focus'], [POINT, 'focus'], [HIT - 3, 'grit'], [HIT, 'pop'], [HIT + 6, 'cocky'], [CRACK, 'wow'], [CRACK + 6, 'grin'], [BLOW - 2, 'kiss'], [BLOW + 16, 'cocky'], [WINK - 4, 'grin']],
  { blinks: [6, 58, 116, 128], wink: { t: WINK, side: 'L' } },
);

const amaan = (t: number, camAz: number, ball: THREE.Vector3): BodySpec => {
  // back up two steps, then a little hop into the smash
  const z = Z0 + (Z1 - Z0) * E.inOut(seg(t, BACK, POINT + 4));
  const side = E.inOut(seg(t, POINT - 4, POINT + 4)) * (1 - E.inOut(seg(t, HIT - 1, HIT + 5)));
  const unwind = E.out(seg(t, HIT - 2, HIT + 4)) * (1 - E.inOut(seg(t, HOLD - 6, HOLD + 4)));
  const hop = Math.sin(Math.PI * seg(t, HIT - 5, HIT + 5));
  const load = Math.sin(Math.PI * seg(t, COCK - 4, HIT - 4));
  const shuffle = 0.05 * Math.abs(Math.sin(Math.PI * seg(t, BACK, POINT + 4) * 3));
  const yaw = -0.75 * side + 0.25 * unwind;
  const st = stance(0, z, -0.55 * side + 0.1 * unwind, 0.22);
  const lift = 0.1 * hop;
  st.L.at.y += lift + shuffle * 0.4;
  st.R.at.y += lift * 1.3;
  // watch the ball until it's gone, then the camera
  const look = lookAt(camAz, 1);
  const toBall = ball.clone().sub(v(0, 1.7, z));
  const ballYaw = Math.atan2(toBall.x, toBall.z) - yaw;
  const ballPitch = -Math.atan2(toBall.y, Math.hypot(toBall.x, toBall.z));
  const watch = t < HIT + 2 ? 1 : 1 - E.inOut(seg(t, HIT + 6, HIT + 12));
  const blowK = E.inOut(seg(t, BLOW - 5, BLOW)) * (1 - E.inOut(seg(t, BLOW + 16, BLOW + 22)));
  const fc = face(t);
  if (blowK > 0.5) fc.gaze = [-0.5, 0.1];
  else if (watch > 0.5) fc.gaze = [0, 0.4];
  else fc.gaze = look.gaze;
  return bodyOf({
    pelvis: v(0, PY + lift - 0.05 * load + 0.01 * Math.sin(t * 0.2) + shuffle * 0.3, z),
    torso: [0.08 - 0.14 * load + 0.22 * seg(t, HIT, HIT + 4) * (1 - seg(t, HIT + 8, HIT + 16)), yaw, 0.12 * load],
    armL: armL(t),
    armR: armR(t),
    feet: st,
    head: [clamp(ballPitch * 0.8, -0.7, 0.3) * watch + 0.05 * (1 - watch), clamp(ballYaw, -1.2, 1.2) * watch + (look.yaw - yaw) * (1 - watch) * 0.8 * (1 - blowK) - 0.55 * blowK, 0.06 * blowK],
    face: fc,
    shrug: 0.2 + 0.1 * load,
  });
};

// ---------------------------------------------------------------- props
const STEAM: Puff[] = Array.from({ length: 12 }).map((_, i) => ({
  at: v(0, 0, 0),
  f0: CRACK + 6 + i * 5,
  dir: v(0.02 * Math.sin(i * 1.7), 0.32, 0.03),
  life: 26,
  size: 0.07,
  grow: 0.3,
  alpha: 0.75,
  n: 3,
  rise: 0.25,
  seed: 30 + i,
}));

type Props = { f: number; t: number };
const KingProps: React.FC<{ shot: Shot; pose: Pose; props: Props; rig?: RigView; cast?: CastView[] }> = ({ shot, pose, props: { f }, rig }) => {
  const hand = rig?.sockets.R ? { pos: rig.sockets.R.pos, q: gripQ(pose.R, f < HOLD - 6 ? 1.1 : 1.6, f >= HOLD - 6 ? shot.cam.pos.clone().sub(rig.sockets.R.pos) : v(0, 0.2, 1)) } : undefined;
  const hot = 0.45 * E.out(seg(f, HIT, HIT + 3)) * (1 - E.inOut(seg(f, BLOW + 6, BLOW + 26)));
  // the blade's centre, for the steam
  const blade = hand ? v(0.2, 0, 0).applyQuaternion(hand.q).add(hand.pos) : v(0, 1.6, Z1);
  // the ball: the lob, then off the paddle straight at the lens
  let ball: THREE.Vector3 | null = null;
  let fast = 0;
  if (f >= LOB && f < HIT) ball = ballAt(f);
  else if (f >= HIT && f < CRACK) {
    const u = (f - HIT) / (CRACK - HIT);
    const lens = shot.cam.pos.clone().add(shot.cam.target.clone().sub(shot.cam.pos).normalize().multiplyScalar(0.12));
    ball = CONTACT.clone().lerp(lens, Math.pow(u, 1.5));
    fast = 1;
  }
  const steam = STEAM.map((p) => ({ ...p, at: blade.clone().add(v(0, 0.08, 0)), dir: f > BLOW ? v(0.22, 0.2, -0.1) : p.dir }));
  return (
    <>
      {hand && (
        <group position={hand.pos} quaternion={hand.q}>
          <Paddle hot={hot} />
        </group>
      )}
      {ball && <PBall p={ball} spin={f * (fast ? 1.4 : 0.35)} glowK={fast * 1.2} s={fast ? 1 + 2.5 * seg(f, HIT, CRACK) : 1} />}
      {ball && fast > 0 && (
        <>
          <Halo p={ball} s={0.12 + 0.15 * (f - HIT) / 10} c="#FFB040" i={1.3} id="jk-fire" />
          {[1, 2, 3].map((k) => (
            <Halo key={k} p={ball!.clone().lerp(CONTACT, 0.1 * k)} s={0.1} c="#FF8A30" i={0.9 - 0.2 * k} id={`jk-trail${k}`} />
          ))}
        </>
      )}
      {f >= HIT && f < HIT + 6 && <Halo p={CONTACT} s={0.9 * (1 - (f - HIT) / 6)} c="#FFE08A" i={1.6} id="jk-pop" />}
      {f >= CRACK && <Puffs f={f} puffs={steam} tint={[0.85, 0.85, 0.9]} />}
      {f >= CARD + 2 && <Confetti f={f} f0={CARD + 2} at={[0, 4.4, Z1 + 0.5]} n={110} spread={2.6} up={1.0} seed={141} />}
    </>
  );
};

const KingOverlay: React.FC<{ shot: Shot; scene: THREE.Scene }> = ({ shot, scene }) => {
  const at = toFrame(shot.cam, CONTACT);
  return <LensCrack f={shot.f} scene={scene} at={[clamp(at[0], 200, 880), clamp(at[1], 500, 1800)]} f0={CRACK} f1={CARD + 14} flash={0.4} seed={21} />;
};

export const jickleKing: ClipDef<Props> = {
  id: 'jickle-1-3d',
  set: 'custom',
  Set: ({ f }) => <Court f={f} theme="day" />,
  envAt: [0, 1.6, 1.5],
  remap: makeRemap(),
  character: 'blender',
  camera: camDef(
    {
      az: [[0, -8], [POINT, -3], [HIT, 0], [CRACK + 8, 0], [CARD, 4], [135, 6]],
      y: [[0, 1.5], [POINT, 1.35], [HIT - 4, 1.3], [CRACK + 6, 1.3], [HOLD + 4, 1.55], [135, 1.55]],
      dist: [[0, 4.6], [POINT, 4.2], [HIT - 4, 3.9], [HIT + 2, 3.9], [CRACK + 6, 4.0], [HOLD + 4, 3.2], [135, 3.3]],
      ty: [[0, 1.25], [POINT, 1.65], [HIT - 4, 1.9], [HIT + 2, 1.85], [CRACK + 6, 1.65], [HOLD + 4, 1.5], [135, 1.45]],
      tx: [[0, 0.05], [HIT, 0.15], [HOLD, 0.05], [135, 0]],
      tz: [[0, Z0], [POINT, Z1], [135, Z1]],
      fov: [[0, 40], [HIT - 4, 38], [CRACK + 6, 40], [135, 40]],
    },
    [[HIT, 0.4], [CRACK, 0.9]],
    [HIT, CRACK],
  ),
  state: (shot: Shot) => ({ body: amaan(shot.t, shot.cam.az, ballAt(Math.min(shot.t, HIT))), props: { f: shot.f, t: shot.t } }),
  Props: KingProps,
  Overlay: KingOverlay,
  words: [
    { f: HIT, text: 'POP!', x: 790, y: 560, size: 170, rot: -10, color: '#FFD064', dur: 12 },
    { f: CRACK, text: 'CRACK!', x: 380, y: 640, size: 200, rot: -6, color: '#FFFFFF', dur: 26 },
  ],
  shorts: true,
  skirtStiff: 0.9,
  cardLift: 0.12,
  card: { kind: 'ribbon', title: 'JICKLE KING', start: CARD, color: JGREEN, dark: JGREEN_D, pts: '+0.5' },
  fx: fxHits([[HIT, 0.3], [CRACK, 0.6]], { bloom: 0.7 }),
};

export const _k = { BALL_C };
