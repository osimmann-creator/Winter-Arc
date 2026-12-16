import React from 'react';
import * as THREE from 'three';
import { RigView } from '../blender/rig';
import { E, clamp, keys, rng, seg } from '../kit/math';
import { ARMS, ArmPose, armTrack, v } from '../kit/moves';
import { BodySpec, Pose, faceTimeline, lookAt, makeRemap } from '../kit/rig';
import { CastView, ClipDef, Shot } from '../kit/stage';
import { Box, Confetti, Cyl, Sign, bodyOf, camDef, fxHits, pelvisY, reach, stance } from '../jokes/kit';
import { Halo, Puff, Puffs } from '../jokes/look';
import { Court, JGREEN, JGREEN_D, PBall, Paddle, Pickle, dirQ, gripQ } from './court';

// jickle-4-3d · Jickled! Day at the club, match point at 10-0. Underhand serve
// (16), an ace right past our ear, ACE! (27). The flip scoreboard behind him
// turns to 11-0 (31). Winning 11-0 is getting pickled: JICKLED! (39) and it
// rains pickles. He catches one (60) and takes a big crunchy bite, CRUNCH! (70).
// Card 98. Same beats as the cartoon jickle-4.

const DROP = 9;
const HIT = 16;
const PASS = 27;
const FLIP = 31;
const JICKLED = 39;
const CATCH = 60;
const BITE = 70;
const CARD = 98;
const WINK = 112;

const X0 = 0;
const Z0 = -0.6;
const PY = pelvisY(1.0) - 0.05;
const BOARD = v(X0 + 0.8, 2.5, Z0 - 2.4);

// ---------------------------------------------------------------- the ball
const RELEASE = v(X0 + 0.24, 1.12, Z0 + 0.46);
const CONTACT = v(X0 + 0.06, 0.72, Z0 + 0.52);
/** before the serve; after it the ball flies at the camera (see props) */
const ballPre = (f: number) => {
  if (f < DROP) return RELEASE.clone();
  const u = seg(f, DROP, HIT);
  const p = RELEASE.clone().lerp(CONTACT, u);
  p.y = RELEASE.y + 0.12 * Math.sin(Math.PI * u * 0.6) - (RELEASE.y - CONTACT.y) * u * u;
  return p;
};

// ---------------------------------------------------------------- the pickle he catches
const CATCH_P = v(X0 + 0.34, 2.18, Z0 + 0.22);
const MOUTH = v(X0 + 0.01, 1.7, Z0 + 0.14);
const fallAt = (f: number, at: THREE.Vector3, f1: number, h = 5) => {
  const u = seg(f, f1 - 26, f1);
  return at.clone().add(v(0.4 * (1 - u), h * (1 - u * u), -0.3 * (1 - u)));
};

// ---------------------------------------------------------------- him
const SET_L: ArmPose = { at: [0.22, 0.28, 0.42], axis: [0, 0, 1], pole: [1, -0.6, -0.2], shape: 'open', palm: [0, 1, 0] };
const SET_R: ArmPose = { at: [0.34, -0.18, -0.16], axis: [0, -0.4, -1], pole: [1, 0.2, -0.3], shape: 'fist' };
const FOLLOW_R: ArmPose = { at: [0.5, 0.4, 0.4], axis: [0, 1, 0.3], pole: [1, -0.4, -0.2], shape: 'fist' };
const CATCH_L: ArmPose = { at: [0.36, 1.2, 0.24], axis: [0, 1, 0], pole: [1, -0.3, -0.2], shape: 'open', palm: [0, -0.3, 1] };
const HOLD_L: ArmPose = { at: [0.2, 0.42, 0.36], axis: [0, 1, 0.2], pole: [1, -0.6, -0.1], shape: 'grip', palm: [-1, 0, 0] };

const armR = armTrack([[0, SET_R], [HIT - 4, SET_R], [HIT + 1, FOLLOW_R, 5], [FLIP - 2, ARMS.hips, 8], [JICKLED, ARMS.up, 4], [CATCH - 8, ARMS.hips, 8]]);
const armL = armTrack([[0, SET_L], [DROP + 1, ARMS.hips, 9], [JICKLED, ARMS.up, 4], [CATCH - 8, CATCH_L, 6], [CATCH + 2, HOLD_L, 7]]);
const face = faceTimeline(
  [[0, 'focus'], [HIT - 3, 'grit'], [HIT + 3, 'cocky'], [PASS - 2, 'wow'], [FLIP + 2, 'grin'], [JICKLED, 'happy'], [CATCH - 7, 'wow'], [CATCH + 3, 'grin'], [BITE - 2, 'pop'], [BITE + 3, 'happy'], [BITE + 22, 'grin'], [WINK - 3, 'cocky']],
  { blinks: [5, 52, 92, 126], wink: { t: WINK, side: 'L' } },
);

const amaan = (t: number, camAz: number): BodySpec => {
  const dance = t > JICKLED + 2 && t < CATCH - 8 ? Math.sin(((t - JICKLED - 2) / (CATCH - 10 - JICKLED)) * Math.PI) : 0;
  const bounce = dance * Math.abs(Math.sin((t - JICKLED) / 3.2)) * 0.05;
  const sway = dance * Math.sin((t - JICKLED) / 6.4);
  const swing = Math.sin(Math.PI * seg(t, HIT - 4, HIT + 4));
  const chew = t > BITE + 2 ? Math.max(0, Math.sin((t - BITE) / 2.2)) * (1 - seg(t, BITE + 24, BITE + 32)) : 0;
  const st = stance(X0, Z0, 0, 0.21);
  // where he looks: the ball, the scoreboard, us, the falling pickle, us
  const board = BOARD.clone().sub(v(X0, 1.7, Z0));
  const boardYaw = Math.atan2(board.x, board.z);
  const boardPitch = -Math.atan2(board.y, Math.hypot(board.x, board.z));
  const atBoard = E.inOut(seg(t, PASS + 1, FLIP - 1)) * (1 - E.inOut(seg(t, JICKLED - 2, JICKLED + 3)));
  const up = E.inOut(seg(t, CATCH - 12, CATCH - 6)) * (1 - E.inOut(seg(t, CATCH + 1, CATCH + 6)));
  const atBall = 1 - E.inOut(seg(t, HIT + 2, HIT + 6));
  const look = lookAt(camAz, 1);
  const fc = face(t);
  fc.gaze = atBoard > 0.5 ? [0.5, 0.5] : up > 0.5 ? [0.2, 0.7] : atBall > 0.5 ? [0, -0.4] : look.gaze;
  const watching = Math.max(atBoard, up, atBall);
  const b = bodyOf({
    pelvis: v(X0 + 0.03 * sway, PY - 0.04 * swing + bounce + 0.006 * Math.sin(t * 0.2), Z0),
    torso: [0.1 + 0.12 * swing - 0.06 * dance + 0.06 * E.inOut(seg(t, BITE - 6, BITE)) * (1 - seg(t, BITE + 6, BITE + 14)), 0.18 * swing + 0.5 * atBoard, 0.08 * sway],
    armL: armL(t),
    armR: armR(t),
    feet: st,
    head: [
      0.38 * atBall + boardPitch * 0.7 * atBoard - 0.5 * up + 0.04 * chew,
      Math.min(boardYaw - 0.5, 1.15) * atBoard + 0.25 * up + look.yaw * (1 - watching),
      0.08 * sway,
    ],
    face: fc,
    shrug: 0.2 + 0.1 * dance,
  });
  if (chew > 0.5) b.face.mouth = 'o';
  b.face.mouthScale *= 1 - 0.25 * chew;
  // ball in his left hand until he drops it; the paddle meets it
  const hold = 1 - E.inOut(seg(t, DROP - 1, DROP + 3));
  if (t < DROP + 3) reach(b, 'L', RELEASE.clone().add(v(0, -0.05, 0)), hold * E.inOut(seg(t, 0, 3) + 1), 'open');
  const hitK = clamp(1 - Math.abs(t - HIT) / 4);
  if (hitK > 0) reach(b, 'R', CONTACT.clone().add(v(-0.1, -0.05, -0.16)), E.inOut(hitK), 'fist');
  // the catch, and the pickle up to his mouth
  const catchK = clamp(1 - Math.abs(t - CATCH) / 4);
  if (catchK > 0) reach(b, 'L', CATCH_P.clone().add(v(0, -0.12, 0)), E.inOut(catchK), 'grip');
  const biteK = keys([[BITE - 9, 0], [BITE - 1, 1, E.inOut], [BITE + 6, 1], [BITE + 16, 0, E.inOut]], t);
  if (biteK > 0) reach(b, 'L', MOUTH.clone().add(v(0.05, -0.2, 0.12)), biteK, 'grip');
  return b;
};

// ---------------------------------------------------------------- the pickle storm
type Drop = { x: number; z: number; f1: number; spin: number; yaw: number; s: number };
const STORM: Drop[] = (() => {
  const r = rng(43);
  const out: Drop[] = [];
  while (out.length < 64) {
    const x = X0 - 2.6 + r() * 5.2;
    const z = Z0 - 2.6 + r() * 5.4;
    if (Math.hypot(x - X0, z - Z0) < 0.55) continue;
    out.push({ x, z, f1: JICKLED + 6 + Math.floor(r() * 40), spin: (r() - 0.5) * 0.7, yaw: r() * 6.28, s: 0.8 + r() * 0.4 });
  }
  return out;
})();
const StormPickle: React.FC<{ f: number; d: Drop }> = ({ f, d }) => {
  const f0 = d.f1 - 24;
  if (f < f0) return null;
  if (f < d.f1) {
    const u = (f - f0) / 24;
    return (
      <group position={[d.x + 0.3 * (1 - u), 0.06 + 6 * (1 - u * u), d.z]} rotation={[f * d.spin, d.yaw, f * d.spin * 0.7]}>
        <Pickle s={d.s} />
      </group>
    );
  }
  // a little hop, then it lies on its side
  const k = f - d.f1;
  const hop = 0.12 * d.s * Math.abs(Math.sin(Math.min(k, 8) * 0.4)) * Math.exp(-k / 4);
  const lie = E.out(seg(f, d.f1, d.f1 + 6));
  return (
    <group position={[d.x, 0.035 * d.s + hop, d.z]} rotation={[0, d.yaw, (Math.PI / 2) * lie + d.f1 * d.spin * (1 - lie)]}>
      <Pickle s={d.s} />
    </group>
  );
};

// ---------------------------------------------------------------- the flip scoreboard
const Scoreboard: React.FC<{ f: number }> = ({ f }) => {
  const flip = Math.PI * E.inOut(seg(f, FLIP - 2, FLIP + 4));
  return (
    <group position={BOARD}>
      {[-0.5, 0.5].map((x) => (
        <Cyl key={x} p={[x, -1.25, -0.06]} r={0.05} h={2.5} c="#2B2F38" o={{ m: 0.6, r: 0.4 }} />
      ))}
      <Box p={[0, 0, -0.06]} s={[1.3, 0.98, 0.08]} c="#1E5A3C" r={0.03} />
      <Sign p={[0, 0.62, -0.04]} w={1.3} h={0.24} text="MATCH POINT" bg="#FFD064" fg="#2A2A30" depth={0.03} />
      <Sign p={[-0.31, 0.32, 0]} w={0.52} h={0.14} text="AMAAN" bg="#1E5A3C" fg="#FFFFFF" depth={0} border={null} />
      <Sign p={[0.31, 0.32, 0]} w={0.52} h={0.14} text="YOU" bg="#1E5A3C" fg="#FFFFFF" depth={0} border={null} />
      {/* his score flips over on its top hinge */}
      <group position={[-0.31, 0.2, 0.01]} rotation={[flip, 0, 0]}>
        <group position={[0, -0.24, 0]}>
          <Sign w={0.48} h={0.46} text="10" bg="#FAF6EC" fg="#1F2430" depth={0} border={null} />
        </group>
        <group position={[0, 0.24, -0.002]} rotation={[Math.PI, 0, 0]}>
          <Sign w={0.48} h={0.46} text="11" bg="#FAF6EC" fg="#1F2430" depth={0} border={null} />
        </group>
      </group>
      <group position={[0.31, -0.04, 0.01]}>
        <Sign w={0.48} h={0.46} text="0" bg="#FAF6EC" fg="#1F2430" depth={0} border={null} />
      </group>
      {f >= FLIP + 3 && f < FLIP + 12 && <Halo p={[-0.31, -0.04, 0.2]} s={0.9 * (1 - (f - FLIP - 3) / 9)} c="#FFF2B0" i={1.4} id="jd-flip" />}
    </group>
  );
};

const CRUMBS: Puff[] = Array.from({ length: 6 }).map((_, i) => ({
  at: MOUTH.clone().add(v(0.04, -0.04, 0.12)),
  f0: BITE + i,
  dir: v(0.3 * Math.sin(i * 2.1), 0.15 - 0.08 * i, 0.35),
  life: 12,
  size: 0.025,
  grow: 0.2,
  alpha: 0.9,
  n: 4,
  rise: -0.4,
  seed: 90 + i,
}));

// ---------------------------------------------------------------- props
type Props = { f: number };
const JickledProps: React.FC<{ shot: Shot; pose: Pose; props: Props; rig?: RigView; cast?: CastView[] }> = ({ shot, pose, props: { f }, rig }) => {
  const R = rig?.sockets.R;
  const L = rig?.sockets.L;
  let paddle: { pos: THREE.Vector3; q: THREE.Quaternion } | undefined;
  if (R) {
    const q = gripQ(pose.R, 0.9);
    const aim = dirQ(CONTACT.clone().sub(R.pos), v(0, 0.3, 1));
    const k = clamp(1 - Math.abs(f - HIT) / 4);
    paddle = { pos: R.pos, q: q.slerp(aim, E.inOut(k)) };
  }
  // the ball: in his hand, dropped, hit, then right past our ear
  let ball: THREE.Vector3 | null = null;
  let fast = 0;
  if (f < HIT) ball = f < DROP && L ? L.pos.clone().add(v(0, 0.05, 0.02)) : ballPre(f);
  else if (f < PASS + 1) {
    const u = seg(f, HIT, PASS);
    const ear = shot.cam.pos.clone().add(v(-0.32, 0.1, -0.35));
    ball = CONTACT.clone().lerp(ear, Math.pow(u, 1.2));
    ball.y += 0.9 * Math.sin(Math.PI * u);
    fast = 1;
  }
  // the pickle he catches: falling, then in his hand
  let pickle: { pos: THREE.Vector3; q: THREE.Quaternion } | null = null;
  if (f >= CATCH - 26 && f < CATCH) pickle = { pos: fallAt(f, CATCH_P, CATCH), q: new THREE.Quaternion().setFromEuler(new THREE.Euler(f * 0.35, 0.4, f * 0.2)) };
  else if (f >= CATCH && L) {
    const toMouth = MOUTH.clone().sub(L.pos);
    const along = pose.L.grip.clone().sub(pose.L.elbow).normalize().add(v(0, 1.2, 0));
    const dir = along.lerp(toMouth.normalize(), E.inOut(seg(f, BITE - 8, BITE - 2)) * (1 - E.inOut(seg(f, BITE + 8, BITE + 16)))).normalize();
    pickle = { pos: L.pos.clone().add(dir.clone().multiplyScalar(0.06)), q: new THREE.Quaternion().setFromUnitVectors(v(0, 1, 0), dir) };
  }
  return (
    <>
      <Scoreboard f={f} />
      {paddle && (
        <group position={paddle.pos} quaternion={paddle.q}>
          <Paddle hot={0} />
        </group>
      )}
      {ball && <PBall p={ball} spin={f * (fast ? 1.2 : 0.2)} glowK={fast * 0.6} />}
      {ball && fast > 0 && [1, 2, 3].map((k) => <Halo key={k} p={ball!.clone().lerp(CONTACT, 0.06 * k)} s={0.07} c="#FFF2C0" i={0.8 - 0.2 * k} id={`jd-trail${k}`} />)}
      {pickle && (
        <group position={pickle.pos} quaternion={pickle.q}>
          <Pickle s={1} bite={f >= BITE ? 1 : 0} />
        </group>
      )}
      {STORM.map((d, i) => (
        <StormPickle key={i} f={f} d={d} />
      ))}
      {f >= BITE && <Puffs f={f} puffs={CRUMBS} tint={[0.85, 1, 0.6]} />}
      {f >= JICKLED && <Confetti f={f} f0={JICKLED} at={[X0, 4.4, Z0 + 0.4]} n={90} spread={2.4} up={1.0} seed={147} />}
    </>
  );
};

export const jickleJickled: ClipDef<Props> = {
  id: 'jickle-4-3d',
  set: 'custom',
  Set: ({ f }) => <Court f={f} theme="day" />,
  envAt: [0, 1.6, 1],
  remap: makeRemap(),
  character: 'blender',
  camera: camDef(
    {
      az: [[0, -6], [HIT, -3], [PASS, 0], [JICKLED, 2], [CATCH, 0], [135, 0]],
      y: [[0, 1.35], [HIT, 1.25], [FLIP, 1.4], [JICKLED + 4, 1.15], [CATCH, 1.45], [BITE, 1.62], [135, 1.6]],
      dist: [[0, 3.9], [HIT, 3.6], [PASS, 3.7], [FLIP, 5.6], [JICKLED + 6, 5.6], [CATCH - 6, 4.0], [BITE - 4, 2.7], [BITE + 10, 2.6], [135, 2.9]],
      ty: [[0, 1.15], [HIT, 1.05], [PASS, 1.3], [FLIP, 1.85], [JICKLED + 6, 1.7], [CATCH - 6, 1.75], [BITE - 4, 1.62], [135, 1.6]],
      tx: [[0, X0 + 0.1], [PASS, X0 + 0.05], [FLIP, X0 + 0.25], [JICKLED + 6, X0 + 0.15], [CATCH, X0 + 0.1], [135, X0]],
      tz: [[0, Z0], [FLIP, Z0 - 0.6], [JICKLED + 6, Z0 - 0.2], [CATCH, Z0], [135, Z0]],
      fov: [[0, 40], [135, 40]],
    },
    [[PASS, 0.5], [FLIP + 2, 0.3], [BITE, 0.4]],
    [PASS, JICKLED, BITE],
  ),
  state: (shot: Shot) => ({ body: amaan(shot.t, shot.cam.az), props: { f: shot.f } }),
  Props: JickledProps,
  words: [
    { f: PASS - 3, text: 'ACE!', x: 300, y: 620, size: 190, rot: -10, color: '#FFFFFF', dur: 12 },
    { f: JICKLED, text: 'JICKLED!', x: 540, y: 400, size: 190, rot: -5, color: '#8BE07A', dur: 30 },
    { f: BITE, text: 'CRUNCH!', x: 790, y: 1180, size: 120, rot: 8, color: '#C9F08A', dur: 16 },
  ],
  shorts: true,
  skirtStiff: 0.9,
  cardLift: 0.12,
  card: { kind: 'ribbon', title: 'JICKLED!', start: CARD, color: JGREEN, dark: JGREEN_D, pts: '+0.5', caption: '11 - 0' },
  fx: fxHits([[PASS, 0.4], [JICKLED, 0.3], [BITE, 0.3]], { bloom: 0.7 }),
};
