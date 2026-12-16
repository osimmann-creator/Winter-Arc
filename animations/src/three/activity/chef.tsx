import React from 'react';
import * as THREE from 'three';
import { RigView } from '../blender/rig';
import { E, clamp, seg } from '../kit/math';
import { ARMS, ArmPose, armTrack, v } from '../kit/moves';
import { BodySpec, Pose, faceTimeline, lookAt, makeRemap } from '../kit/rig';
import { CastView, ClipDef, Shot } from '../kit/stage';
import { Confetti, bodyOf, camDef, fxHits, pelvisY, stance } from '../jokes/kit';
import { Halo } from '../jokes/look';
import { OnHead } from '../jokes/wear';
import { ChefHat, Court, JGREEN, JGREEN_D, NET_H, NET_Z, PBall, Paddle, gripQ } from './court';

// jickle-2-3d · Chef's Kiss. The non-volley zone is called the kitchen, so:
// the chef's hat drops onto his head (10) and his half of the kitchen is
// tiled. Three soft dinks with his free hand held out fancy (20, 40, 60);
// the third is a drop shot that clips the tape (70) and rolls along it while
// he bites his knuckle... and dies on our side, DEAD BALL! (82). A fist
// pump, then a chef's kiss (90), MWAH! (96). Card 104. Same beats as the
// cartoon jickle-2.

const HAT = 10;
const C1 = 20;
const C2 = 40;
const C3 = 60;
const TAPE = 70;
const DROP = 82;
const KISS = 90;
const OPEN = 96;
const CARD = 104;

const Z = -0.2; // just behind his kitchen line
const PY = pelvisY(1.0) - 0.09;

// ---------------------------------------------------------------- the ball
const HITS = [C1, C2, C3];
// where his paddle meets each dink: low, out in front, a little to his right
const CONTACT = [v(-0.17, 0.5, Z + 0.72), v(-0.15, 0.48, Z + 0.74), v(-0.17, 0.5, Z + 0.72)];
const TAPE_P = v(-0.5, NET_H + 0.06, NET_Z);
type Leg = { f0: number; f1: number; a: THREE.Vector3; b: THREE.Vector3; arc: number };
const LEGS: Leg[] = [
  { f0: C1 - 11, f1: C1, a: v(-1.3, 0.35, 6.2), b: CONTACT[0], arc: 0.7 },
  { f0: C1, f1: C1 + 11, a: CONTACT[0], b: v(1.3, 0.05, 5.0), arc: 0.6 },
  { f0: C2 - 11, f1: C2, a: v(1.6, 0.35, 6.2), b: CONTACT[1], arc: 0.7 },
  { f0: C2, f1: C2 + 11, a: CONTACT[1], b: v(-1.5, 0.05, 5.0), arc: 0.6 },
  { f0: C3 - 11, f1: C3, a: v(-0.7, 0.35, 6.2), b: CONTACT[2], arc: 0.8 },
  { f0: C3, f1: TAPE, a: CONTACT[2], b: TAPE_P, arc: 0.5 },
];
const ballAt = (f: number): THREE.Vector3 | null => {
  for (const l of LEGS) {
    if (f >= l.f0 && f < l.f1) {
      const u = (f - l.f0) / (l.f1 - l.f0);
      const p = l.a.clone().lerp(l.b, u);
      p.y += l.arc * 4 * u * (1 - u);
      return p;
    }
  }
  if (f >= TAPE && f < DROP) {
    // rolling along the tape, teetering
    const u = (f - TAPE) / (DROP - TAPE);
    const hop = Math.abs(Math.sin(u * Math.PI * 2.5)) * 0.07 * (1 - u);
    return v(-0.5 + 1.05 * E.out(u), NET_H + 0.06 + hop, NET_Z + 0.02 * Math.sin(u * 9));
  }
  if (f >= DROP && f < DROP + 30) {
    // drops off on our side and dies
    const u = (f - DROP) / 30;
    const fall = Math.min(1, (f - DROP) / 7);
    const y = fall < 1 ? NET_H + 0.06 - (NET_H + 0.02) * fall * fall : 0.04 + 0.05 * Math.abs(Math.sin((f - DROP - 7) * 0.7)) * Math.exp(-(f - DROP - 7) / 4);
    return v(0.55 + 0.1 * u, y, NET_Z + 0.06 + 0.25 * Math.min(1, u * 2));
  }
  return null;
};

// ---------------------------------------------------------------- him
const READY: ArmPose = { at: [0.26, 0.1, 0.42], axis: [0, 1, 0], pole: [1, -0.6, -0.1], shape: 'fist' };
const DINK: ArmPose = { at: [0.22, -0.16, 0.5], axis: [0, 1, 0], pole: [1, -0.7, 0], shape: 'fist' };
const PADDLE_DOWN: ArmPose = { at: [0.34, -0.2, 0.2], axis: [0, 1, 0], pole: [1, -0.3, -0.4], shape: 'fist' };
// the free hand held out fancy, palm up
const FANCY: ArmPose = { at: [0.5, 0.3, 0.22], axis: [0, 0.3, 1], pole: [0.6, -1, -0.2], shape: 'open', palm: [0, 1, 0.2] };
const KNUCKLE: ArmPose = { at: [0.04, 0.66, 0.3], axis: [0, 1, 0], pole: [1, -0.6, 0], shape: 'fist' };
const KISS_P: ArmPose = { at: [-0.02, 0.66, 0.32], axis: [-0.2, 1, 0.2], pole: [1, -0.6, 0], shape: 'grip' };
const OPEN_P: ArmPose = { at: [0.5, 0.8, 0.42], axis: [0.4, 0.6, 1], pole: [1, -0.5, 0], shape: 'open', palm: [0, 0.2, 1] };

const armR = armTrack([
  [0, READY],
  ...HITS.flatMap((h): [number, ArmPose, number][] => [[h - 6, DINK, 6], [h + 2, READY, 8]]),
  [TAPE - 4, READY],
  [DROP + 2, PADDLE_DOWN, 6],
]);
const armL = armTrack([[0, ARMS.hang], [HAT + 4, FANCY, 8], [TAPE - 3, KNUCKLE, 5], [DROP + 1, ARMS.flexBig, 4], [KISS - 6, KISS_P, 5], [OPEN - 1, OPEN_P, 3], [CARD + 10, ARMS.hips, 10]]);
const face = faceTimeline(
  [[0, 'wow'], [HAT + 2, 'smile'], [C1 - 2, 'cocky'], [TAPE - 2, 'panic'], [DROP + 2, 'grin'], [KISS - 3, 'kiss'], [OPEN, 'happy'], [OPEN + 10, 'cocky']],
  { blinks: [16, 36, 56, 112, 126] },
);

const amaan = (t: number, camAz: number): BodySpec => {
  const look = lookAt(camAz, 1);
  const b = ballAt(Math.floor(t));
  const fc = face(t);
  // lil bounce on the toes between dinks, a crouch while it teeters
  const bob = t < TAPE - 4 ? Math.max(0, Math.sin(t / 3.2)) * 0.025 : 0;
  const nerv = E.inOut(seg(t, TAPE - 2, TAPE + 3)) * (1 - E.out(seg(t, DROP, DROP + 3)));
  const yes = E.back(seg(t, DROP, DROP + 4));
  const dip = HITS.reduce((a, h) => a + Math.sin(Math.PI * seg(t, h - 6, h + 6)), 0);
  const st = stance(0, Z, 0, 0.24);
  let headP = 0.05;
  let headY = look.yaw;
  if (b && t < DROP + 4) {
    const d = b.clone().sub(v(0, 1.7, Z));
    headY = Math.atan2(d.x, d.z) * 0.7;
    headP = clamp(-Math.atan2(d.y, Math.hypot(d.x, d.z)) * 0.8, -0.3, 0.6);
    fc.gaze = [clamp(d.x * 0.3, -0.5, 0.5), 0.1];
  }
  const kissK = E.inOut(seg(t, KISS - 6, KISS - 1)) * (1 - E.out(seg(t, OPEN - 1, OPEN + 2)));
  return bodyOf({
    pelvis: v(0, PY - 0.04 * dip - 0.06 * nerv + 0.03 * yes + bob, Z),
    torso: [0.12 + 0.08 * dip + 0.12 * nerv - 0.1 * yes, 0.05 * Math.sin(t * 0.1), 0],
    armL: armL(t),
    armR: armR(t),
    feet: st,
    head: [headP + 0.1 * kissK - 0.08 * yes, headY * (1 - kissK), -0.1 * kissK],
    face: fc,
    shrug: 0.2 + 0.25 * nerv,
  });
};

// ---------------------------------------------------------------- props
type Props = { f: number; t: number };
const ChefProps: React.FC<{ shot: Shot; pose: Pose; props: Props; rig?: RigView; cast?: CastView[] }> = ({ pose, props: { f }, rig }) => {
  const hand = rig?.sockets.R;
  const dinkK = HITS.reduce((a, h) => a + Math.sin(Math.PI * seg(f, h - 6, h + 4)), 0);
  const q = gripQ(pose.R, 1.0 - 0.6 * dinkK - 1.2 * seg(f, DROP, DROP + 6), v(0, 0.3, 1));
  const b = ballAt(f);
  const drop = E.out(seg(f, 2, HAT));
  const wob = Math.sin(seg(f, HAT, HAT + 14) * Math.PI * 3) * 0.12 * (1 - seg(f, HAT, HAT + 14));
  return (
    <>
      {hand && (
        <group position={hand.pos} quaternion={q}>
          <Paddle />
        </group>
      )}
      <OnHead head={rig?.head} at={[0, 1.6 * (1 - drop), 0]} rot={[wob, 0, wob * 0.5]}>
        <group scale={0.8}>
          <ChefHat />
        </group>
      </OnHead>
      {b && <PBall p={b} spin={f * 0.5} />}
      {b && <mesh position={[b.x, 0.012, b.z]} rotation={[-Math.PI / 2, 0, 0]} scale={0.035}>
        <circleGeometry args={[1, 16]} />
        <meshBasicMaterial color="#000000" transparent opacity={0.22 * clamp(1 - b.y / 2)} depthWrite={false} />
      </mesh>}
      {f >= HAT && f < HAT + 8 && rig?.head && <Halo p={rig.head.pos.clone().add(v(0, 0.35, 0))} s={0.6 * (1 - (f - HAT) / 8)} c="#FFFFFF" i={1.2} id="jk-hatpop" />}
      {f >= KISS && f < KISS + 14 && rig?.head && <Halo p={rig.head.pos.clone().add(v(0.12, 0, 0.2))} s={0.25 * Math.sin(Math.PI * (f - KISS) / 14)} c="#FFC0D8" i={1.3} id="jk-kiss" />}
      {f >= OPEN && <Confetti f={f} f0={OPEN} at={[0, 4.0, Z + 0.6]} n={100} spread={2.4} up={1.0} seed={151} />}
    </>
  );
};

export const chefsKiss: ClipDef<Props> = {
  id: 'jickle-2-3d',
  set: 'custom',
  Set: ({ f }) => <Court f={f} theme="day" tiles netSign="THE KITCHEN" />,
  envAt: [0, 1.6, 1.5],
  remap: makeRemap(),
  character: 'blender',
  camera: camDef(
    {
      az: [[0, -6], [C3, 0], [TAPE + 2, 6], [DROP + 2, 4], [KISS, 0], [135, -4]],
      y: [[0, 1.45], [HAT + 2, 1.5], [TAPE - 4, 1.4], [TAPE + 3, 1.08], [DROP + 2, 1.08], [KISS - 2, 1.6], [135, 1.6]],
      dist: [[0, 3.5], [HAT + 2, 3.2], [C1 - 2, 3.6], [C3, 3.7], [TAPE + 3, 1.9], [DROP + 2, 2.0], [KISS - 2, 2.9], [OPEN + 6, 3.2], [135, 3.4]],
      ty: [[0, 1.55], [HAT + 2, 1.75], [C1 - 2, 1.25], [C3, 1.15], [TAPE + 3, 0.92], [DROP + 2, 0.92], [KISS - 2, 1.78], [OPEN + 6, 1.65], [135, 1.6]],
      tx: [[0, 0], [TAPE - 2, 0], [TAPE + 3, 0.05], [DROP + 2, 0.4], [KISS - 2, 0.05], [135, 0]],
      tz: [[0, Z], [C3, Z + 0.3], [TAPE + 3, NET_Z - 0.6], [DROP + 2, NET_Z - 0.6], [KISS - 2, Z], [135, Z]],
      fov: [[0, 40], [135, 40]],
    },
    [[DROP + 2, 0.3], [OPEN, 0.2]],
    [DROP + 2],
  ),
  state: (shot: Shot) => ({ body: amaan(shot.t, shot.cam.az), props: { f: shot.f, t: shot.t } }),
  Props: ChefProps,
  words: [
    { f: HAT, text: "CHEF'S HAT", x: 540, y: 380, size: 110, rot: -4, color: '#FFFFFF', dur: 9 },
    { f: C1, text: 'dink', x: 260, y: 1520, size: 80, rot: -8, color: '#FFFFFF', dur: 10 },
    { f: C2, text: 'dink', x: 260, y: 1520, size: 80, rot: 8, color: '#FFFFFF', dur: 10 },
    { f: C3, text: 'dink...', x: 260, y: 1520, size: 80, rot: -6, color: '#FFFFFF', dur: 10 },
    { f: TAPE + 2, text: '...', x: 800, y: 1180, size: 170, rot: 0, color: '#FFFFFF', dur: DROP - TAPE - 1 },
    { f: DROP + 3, text: 'DEAD BALL!', x: 540, y: 1960, size: 120, rot: -5, color: '#FFD064', dur: 10 },
    { f: OPEN, text: 'MWAH!', x: 280, y: 560, size: 150, rot: -8, color: '#FF8FB0', dur: 18 },
  ],
  shorts: true,
  skirtStiff: 0.9,
  cardLift: 0.12,
  card: { kind: 'ribbon', title: "CHEF'S KISS", start: CARD, color: JGREEN, dark: JGREEN_D, pts: '+0.5' },
  fx: fxHits([[DROP + 2, 0.3], [OPEN, 0.2]], { bloom: 0.6 }),
};
