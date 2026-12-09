import React from 'react';
import * as THREE from 'three';
import { RigView } from '../blender/rig';
import { cameraAt } from '../kit/camera';
import { Arcs, GlowSprite, Strike, Streak, Thunderbolt } from '../kit/Lightning';
import { E, Key, clamp, keys, noise1, seg } from '../kit/math';
import { ArmPose, armTrack, handFrom, v } from '../kit/moves';
import { alongX } from '../kit/props';
import { BodySpec, Pose, SK, faceTimeline, lookAt, makeRemap } from '../kit/rig';
import { ClipDef, Shot, hit } from '../kit/stage';

// gym-11-3d · Zeus Mode, made for the Blender Flexander, in the temple hall at
// night. Thunder grumbles (14, 28) while he stands head bowed; he raises his
// right fist (24-44) and the bolt hits it (46). He catches it, studies it
// (54), winds up (62-70) and hurls it at the camera (72): it arrives with a
// white-out (77), and he is left in a double-biceps pose with sparks still
// crackling on his arms. Card at 90.

const STRIKE = 46;
const RELEASE = 72;
const LAND = 77;
const CARD = 90;
const UP = v(0, 1, 0);

// ---------------------------------------------------------------- choreography
// arm poses are written for the left arm (+x); the right arm mirrors them
const A: Record<string, ArmPose> = {
  fist: { at: [0.34, -0.26, 0.05], axis: [0, 0, 1], pole: [1, 0.2, -0.5], shape: 'fist' },
  spread: { at: [0.5, -0.12, 0.04], axis: [0, 0, 1], pole: [1, 0.1, -0.4], shape: 'fist' },
  out: { at: [1.04, 0.42, 0.03], axis: [0, 0, 1], pole: [0.3, -1, -0.1], shape: 'fist' },
  rise: { at: [0.9, 1.0, 0.03], axis: [0, 0, 1], pole: [0.5, -1, -0.1], shape: 'fist' },
  up: { at: [0.5, 1.22, 0.03], axis: [1, 0, 0.15], pole: [1, 0, -0.4], shape: 'fist' },
  hold: { at: [0.5, 1.22, 0.03], axis: [1, 0, 0.15], pole: [1, 0, -0.4], shape: 'grip' },
  cock: { at: [0.36, 0.98, -0.2], axis: [1, 0.1, 0.4], pole: [1, 0.3, -0.8], shape: 'grip' },
  throw: { at: [0.22, 1.1, 0.62], axis: [1, 0, 0.2], pole: [0.8, -0.2, 0.4], shape: 'open', palm: [0, -0.3, 1] },
  follow: { at: [0.1, 0.1, 0.5], axis: [1, 0, 0.2], pole: [1, -0.3, 0.2], shape: 'open', palm: [0, -1, 0.2] },
  flare: { at: [0.84, 0.5, 0.06], axis: [0, 0, 1], pole: [0.3, -1, -0.1], shape: 'fist' },
  // out to the side in torso space: with his torso turned away in the wind-up it points straight at the camera
  aim: { at: [0.7, 0.55, 0.5], axis: [0, 1, 0], pole: [1, -0.4, 0], shape: 'point' },
  hips: { at: [0.25, 0.03, 0.1], axis: [0, 1, 0], pole: [1, 0.15, -0.4], shape: 'fist' },
};
// armTrack blends from the START of each entry for its blend frames, so every entry must start
// after the previous blend has finished (start + blend <= next start) or the arm jumps.
const armR = armTrack([
  [0, A.fist],
  [14, A.spread, 10],
  [24, A.out, 10],
  [34, A.rise, 8],
  [42, A.up, 4],
  [STRIKE, A.hold, 2],
  [62, A.cock, 9],
  [RELEASE, A.throw, 3],
  [76, A.follow, 5],
  [82, 'flexBig', 7],
  [93, 'flex', 8],
]);
const armL = armTrack([
  [0, A.fist],
  [20, A.spread, 10],
  [32, A.out, 10],
  [43, A.flare, 3],
  [50, A.spread, 6],
  [57, A.aim, 7],
  [74, A.hips, 5],
  [82, 'flexBig', 7],
  [93, 'flex', 8],
]);

const face = faceTimeline(
  [[0, 'focus'], [12, 'grit'], [26, 'strain'], [40, 'strain'], [STRIKE - 1, 'pop'], [STRIKE + 2, 'wow'], [54, 'cocky'], [62, 'grit'], [68, 'strain'], [RELEASE, 'strain'], [LAND, 'wow'], [82, 'grit'], [88, 'grin'], [104, 'smile']],
  { blinks: [20, 58, 112], bob: 108 },
);

const dipKeys: Key[] = [[0, 0], [20, -0.02], [STRIKE - 1, 0], [STRIKE + 1, -0.05, E.out], [56, -0.03], [64, -0.05, E.sine], [70, -0.06], [RELEASE + 2, -0.07, E.out], [80, -0.04], [85, 0]];
const pzKeys: Key[] = [[0, 0], [60, 0], [68, -0.04, E.sine], [RELEASE + 3, 0.1, E.out], [81, 0.02], [86, 0]];
const pitchKeys: Key[] = [[0, 0.14], [22, 0.12], [36, -0.04], [STRIKE - 1, -0.12], [STRIKE + 2, -0.2, E.out], [54, -0.02], [66, -0.1], [RELEASE, 0.3, E.out], [78, 0.34], [84, -0.04], [92, -0.02]];
const yawKeys: Key[] = [[0, 0], [50, 0], [56, -0.22], [66, -0.78, E.sine], [RELEASE, 0.15, E.out], [77, 0.52], [84, 0.02], [92, 0]];
const rollKeys: Key[] = [[0, 0], [60, 0], [68, 0.07], [RELEASE + 2, -0.05], [84, 0]];
const shrugKeys: Key[] = [[0, 0.05], [24, 0.15], [STRIKE, 0.65, E.out], [58, 0.35], [RELEASE, 0.5], [84, 0.5], [100, 0.35]];
const headP: Key[] = [[0, 0.4], [18, 0.38], [30, -0.18], [42, -0.55], [STRIKE + 3, -0.45], [54, 0.08], [60, 0.02], [RELEASE, 0.0], [78, 0.1], [84, -0.05], [92, 0]];
const headY: Key[] = [[0, 0], [50, 0], [54, -0.3], [58, -0.1], [66, 0.72, E.sine], [RELEASE, -0.1, E.out], [78, -0.3], [86, 0]];

// a short step: the skirt cloth only moves aside for the thighs, so a long lunge would push a leg through it
const settle = (t: number) => 1 - E.sine(seg(t, 77, 85));
const footL = (t: number) => {
  const step = E.sine(seg(t, 62, 70));
  const lift = Math.sin(Math.PI * seg(t, 62, 70)) * 0.06;
  const z = 0.24 * step * settle(t);
  return { at: v(0.2 + 0.03 * step * settle(t), SK.ankleH + lift, z), yaw: 0.12 - 0.2 * step * settle(t), pitch: Math.asin(clamp(lift / 0.11, 0, 0.9)) };
};
const footR = (t: number) => {
  const heel = 0.06 * E.out(seg(t, RELEASE - 2, RELEASE + 4)) * (1 - seg(t, 79, 85)) + 0.015 * E.sine(seg(t, 56, 66)) * (1 - seg(t, 72, 74));
  const back = -0.05 * E.sine(seg(t, 60, 68)) * settle(t);
  return { at: v(-0.2, SK.ankleH + heel, back), yaw: -0.12 - 0.4 * E.sine(seg(t, 64, 74)) * settle(t), pitch: Math.asin(clamp(heel / 0.11, 0, 0.9)) };
};

const body = (t: number, camAz = 0): BodySpec => {
  const breathe = Math.sin(t * 0.3) * 0.004;
  const pelvis = v(0, SK.standY + breathe + keys(dipKeys, t), keys(pzKeys, t));
  const torso: [number, number, number] = [keys(pitchKeys, t), keys(yawKeys, t), keys(rollKeys, t)];
  const look = E.sine(seg(t, 58, 64)) * (1 - E.sine(seg(t, 74, 78))) + E.sine(seg(t, 84, 90));
  const la = lookAt(camAz, look);
  const fc = face(t);
  fc.gaze = look > 0.2 ? la.gaze : t > 50 && t < 58 ? [-0.15, -0.3] : [0, 0];
  return {
    pelvis,
    torso,
    shrug: keys(shrugKeys, t),
    hands: { L: handFrom(pelvis, torso, armL(t), 1), R: handFrom(pelvis, torso, armR(t), -1) },
    feet: { L: footL(t), R: footR(t) },
    head: [keys(headP, t), keys(headY, t) * (1 - look) + la.yaw * look + noise1(t * 0.05, 3) * 0.02, 0],
    face: fc,
  };
};

// ---------------------------------------------------------------- the bolt in flight
type Props = { f: number; t: number };

const STRIKE_K = [1, 0.9, 1, 0.55, 0.85, 0.35, 0.2, 0.08];
const camAt = (f: number) => cameraAt(zeusMode.camera, f);

/** The thunderbolt after he lets go of it: a straight run at the camera that speeds up. */
const flightAt = (t: number, start: { pos: THREE.Vector3; q: THREE.Quaternion }) => {
  const to = camAt(LAND).pos.clone().add(v(0.02, -0.04, 0));
  const u = Math.pow(clamp((t - RELEASE) / (LAND - RELEASE)), 1.5);
  const pos = start.pos.clone().lerp(to, u);
  pos.y += 0.1 * Math.sin(Math.PI * u) * (1 - u);
  const dir = to.clone().sub(start.pos).normalize();
  const q = alongX(dir).multiply(new THREE.Quaternion().setFromAxisAngle(v(1, 0, 0), (t - RELEASE) * 0.9));
  return { pos, q };
};

const ZeusProps: React.FC<{ shot: Shot; pose: Pose; props: Props; rig?: RigView }> = ({ shot, pose, props, rig }) => {
  const { f } = props;
  const cam = shot.cam.pos;
  const hand = rig ? rig.sockets.R : { pos: pose.R.grip, q: alongX(pose.R.axis) };
  const fist = hand.pos;
  const age = f - STRIKE;
  const held = f >= STRIKE && f < RELEASE;
  const flying = f >= RELEASE && f <= LAND;
  const start = rig?.samples.get(RELEASE)?.R ?? hand;

  // the bolt from the sky, and the shimmer around his fist
  const kStrike = age >= 0 && age < STRIKE_K.length ? STRIKE_K[Math.floor(age)] : 0;
  const top = v(fist.x + 0.5, 9.5, fist.z - 0.5);
  const crackle = (f >= STRIKE + 2 && f < RELEASE) || (f > LAND + 1 && f < CARD + 30);
  const arms = [pose.L.elbow, pose.R.elbow, pose.L.grip, pose.R.grip, pose.R.shoulder, pose.L.shoulder];
  const chest = pose.pelvis.clone().add(v(0, 0.45, 0.1).applyQuaternion(pose.torsoQ));
  const anchors = f < RELEASE ? [fist, pose.R.elbow, pose.R.shoulder, chest] : [...arms, chest];

  // the thrown bolt and its wake
  const fl = flying ? flightAt(f, start) : null;
  const wake = flying ? [0, 0.5, 1, 1.5, 2, 2.5].map((i) => flightAt(Math.max(RELEASE, f - i), start).pos).reverse() : [];

  // the white-out when it reaches the lens
  const flash = clamp(hit(f, LAND, 1.4) * 1.4);
  const qCam = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().lookAt(shot.cam.pos, shot.cam.target, UP));
  const front = shot.cam.target.clone().sub(shot.cam.pos).normalize();

  // light on his body: the strike, the held bolt, the throw (always mounted: a light appearing mid-clip recompiles every material)
  const light = 55 * hit(f, STRIKE, 2.0) + (held ? 9 + 3 * noise1(f * 0.8, 51) : 0) + 20 * hit(f, RELEASE, 1.8) + 5 * (f > LAND ? 1 : 0) * (crackle ? 1 : 0);
  const lightAt = flying && fl ? fl.pos : fist.clone().add(v(0.05, 0.25, 0.35));

  return (
    <>
      {kStrike > 0 && <Strike from={top} to={fist} cam={cam} seed={11} k={kStrike} flicker={Math.floor(age)} />}
      {f >= STRIKE && f < RELEASE && <GlowSprite at={fist} size={0.55 * (0.5 + kStrike) + 0.25} k={0.35 + 0.6 * kStrike} />}
      {f > STRIKE && f < RELEASE && <Thunderbolt pos={hand.pos} q={hand.q} f={f} scale={E.out(seg(age, 0.5, 3.5))} glow={1 + 1.2 * hit(f, STRIKE, 3)} />}
      {fl && <Thunderbolt pos={fl.pos} q={fl.q} f={f} scale={1 + 0.8 * seg(f, RELEASE + 2, LAND)} glow={1.1} />}
      {flying && <Streak pts={wake} cam={cam} k={0.8} width={0.1} />}
      {crackle && <Arcs anchors={anchors} cam={cam} f={f} n={f < RELEASE ? 5 : 6} reach={0.28} k={f < RELEASE ? 1 : 0.8 * (1 - seg(f, CARD + 16, CARD + 30))} />}
      <pointLight position={lightAt} intensity={light} distance={8} decay={1.6} color="#B8D2FF" />
      <mesh position={shot.cam.pos.clone().addScaledVector(front, 0.45)} quaternion={qCam} renderOrder={100}>
        <planeGeometry args={[3, 6]} />
        <meshBasicMaterial color={new THREE.Color(3.2, 3.6, 4.6)} transparent opacity={flash} depthTest={false} depthWrite={false} />
      </mesh>
    </>
  );
};

export const zeusMode: ClipDef<Props> = {
  id: 'gym-11-3d',
  set: 'templeNight',
  remap: makeRemap(),
  character: 'blender',
  rigSamples: [RELEASE],
  camera: {
    keys: {
      az: [[0, 16], [30, 8], [44, 10], [STRIKE, 12], [54, 6], [66, -12], [RELEASE - 1, -4], [LAND, -2], [LAND + 2, 24], [100, 12], [135, 8]],
      y: [[0, 0.5], [30, 0.5], [44, 0.42], [STRIKE, 0.5], [54, 1.2], [66, 1.3], [RELEASE, 1.2], [LAND, 1.15], [LAND + 2, 0.8], [100, 0.95], [135, 1.0]],
      dist: [[0, 3.9], [30, 3.3], [44, 5.0], [STRIKE, 5.0], [54, 3.0], [66, 3.5], [RELEASE, 3.3], [LAND, 3.2], [LAND + 2, 5.6], [100, 5.9], [135, 6.2]],
      ty: [[0, 1.2], [30, 1.35], [44, 1.9], [STRIKE, 1.85], [54, 1.5], [66, 1.5], [RELEASE, 1.5], [LAND, 1.5], [LAND + 2, 1.5], [100, 1.6], [135, 1.62]],
      tx: [[0, 0], [135, 0]],
      tz: [[0, 0.05], [135, 0]],
      fov: [[0, 36], [44, 40], [STRIKE, 42], [54, 38], [LAND, 40], [LAND + 2, 36], [135, 34]],
    },
    hits: [[STRIKE, 1.5], [RELEASE, 0.35], [LAND, 1.1], [CARD + 1, 0.2]],
    punch: [STRIKE, LAND],
  },
  state: ({ t, f, cam }: Shot) => ({ body: body(t, cam.az), props: { f, t } }),
  Props: ZeusProps,
  bursts: [
    { burst: { t0: STRIKE, n: 70, speed: 2.4, up: 0.06, drag: 3, life: 24, size: 0.08, grow: 2.6, alpha: 0.4, floor: true, tint: [1.3, 1.5, 2.1] }, at: (p) => [p.L.ankle, p.R.ankle, v(0, 0.02, 0.2)].map((a) => v(a.x, 0.02, a.z)) },
    { burst: { t0: STRIKE, n: 60, speed: 2.0, up: 0.25, drag: 2.6, life: 16, size: 0.022, grow: 0.7, alpha: 0.9, tint: [3.0, 3.8, 5.6] }, at: (p) => [p.R.grip] },
    { burst: { t0: RELEASE, n: 40, speed: 1.8, up: 0.1, drag: 3, life: 14, size: 0.02, grow: 0.7, alpha: 0.9, tint: [3.0, 3.8, 5.6] }, at: (p) => [p.R.grip] },
    { burst: { t0: 84, n: 30, speed: 1.0, up: 0.2, drag: 3, life: 16, size: 0.018, grow: 0.7, alpha: 0.8, tint: [3.0, 3.8, 5.6] }, at: (p) => [p.L.elbow, p.R.elbow] },
  ],
  glints: (_s, pose) => [
    { f: STRIKE + 6, at: pose.pelvis.clone().add(v(0, 0.07, 0.19).applyQuaternion(pose.torsoQ)), size: 0.3 },
    { f: STRIKE + 9, at: pose.R.grip.clone().add(v(0.06, 0.1, 0.1)), size: 0.4 },
    { f: 86, at: pose.R.shoulder.clone().add(v(-0.1, 0.08, 0.12)), size: 0.32 },
    { f: 94, at: pose.pelvis.clone().add(v(0, 0.07, 0.19).applyQuaternion(pose.torsoQ)), size: 0.28 },
  ],
  card: { kind: 'ribbon', title: 'ZEUS MODE', start: CARD, color: '#F2853A', dark: '#B4521C', pts: '+1.5' },
  fx: (f) => {
    const strike = hit(f, STRIKE, 2.4);
    const land = hit(f, LAND, 2.4);
    const far = 0.8 * hit(f, 14, 2.2) + 1.6 * hit(f, 28, 2.4);
    return {
      bloom: 0.95 + 1.0 * strike + 2.0 * land + 0.25 * seg(f, STRIKE, STRIKE + 6) * (1 - seg(f, RELEASE, RELEASE + 3)),
      aberration: 1.0 * strike + 1.5 * land,
      exposure: 1 + 0.6 * strike + 3.6 * hit(f, LAND, 1.3),
      sun: 1 + far + 3.5 * strike + 4 * land,
    };
  },
};
