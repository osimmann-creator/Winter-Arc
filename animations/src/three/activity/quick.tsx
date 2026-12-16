import React, { useMemo } from 'react';
import * as THREE from 'three';
import { RigView } from '../blender/rig';
import { E, clamp, keys, rng, seg } from '../kit/math';
import { ARMS, ArmPose, armTrack, v } from '../kit/moves';
import { BodySpec, Pose, faceTimeline, lookAt, makeRemap } from '../kit/rig';
import { CastView, ClipDef, Shot } from '../kit/stage';
import { Confetti, bodyOf, camDef, fxHits, pelvisY, reach, stance } from '../jokes/kit';
import { Halo } from '../jokes/look';
import { Court, JGREEN, JGREEN_D, NET_Z, PBall, Paddle, dirQ, gripQ } from './court';

// jickle-5-3d · Quick Hands. Night court under the lights. A hands battle at
// the kitchen line that keeps getting faster (16-55), WHAP! WHAP!
// WHAPWHAPWHAP!, until his last flick is so fast the lights blow, POP! POP!
// (59). LIGHTS OUT. (62). One spotlight clunks on (67): paddle twirl (71),
// paddle to the heart and a little bow (84). Card 98.

const HITS = [16, 25, 33, 40, 46, 51, 55];
const POP = 59;
const DARK = 62;
const SPOT = 67;
const TWIRL = 71;
const BOW = 84;
const CARD = 98;
const WINK = 108;

const X0 = 0.05;
const Z = NET_Z - 2.13 - 0.2;
const PY = pelvisY(1.0);

// ---------------------------------------------------------------- the hands battle
/** -1: forehand (his right), +1: backhand (across his body) */
const sideKeys: [number, number, ((u: number) => number)?][] = [[0, -0.4]];
HITS.forEach((h, i) => {
  const s = i % 2 ? 1 : -1;
  sideKeys.push([h - 1, s, E.inOut], [h + 1, s]);
});
sideKeys.push([POP + 1, -1.3, E.out]);
const sideAt = (t: number) => keys(sideKeys, t);
const FH = { at: v(X0 - 0.42, 1.2, Z + 0.52), dir: v(-0.45, 1, 0.25).normalize() };
const BH = { at: v(X0 + 0.26, 1.24, Z + 0.5), dir: v(0.5, 1, 0.25).normalize() };
/** where the paddle's face is, and which way the paddle points */
const bladeAt = (t: number) => {
  const k = (sideAt(t) + 1) / 2;
  const flick = HITS.reduce((a, h) => a + Math.exp(-Math.abs(t - h) / 1.3), 0);
  const at = FH.at.clone().lerp(BH.at, clamp(k, -0.3, 1.3)).add(v(0, 0, 0.07 * flick));
  const dir = FH.dir.clone().lerp(BH.dir, clamp(k, 0, 1)).normalize();
  return { at, dir };
};
const battleK = (t: number) => E.inOut(seg(t, HITS[0] - 9, HITS[0] - 4)) * (1 - E.inOut(seg(t, POP + 1, POP + 6)));

// ---------------------------------------------------------------- the ball
const OPP = (i: number) => v(i % 2 ? 0.55 : -0.6, 0.95 + 0.1 * (i % 3), NET_Z + 1.7);
type Leg = { f0: number; f1: number; a: THREE.Vector3; b: THREE.Vector3 };
const LEGS: Leg[] = (() => {
  const out: Leg[] = [{ f0: 8, f1: HITS[0], a: OPP(0), b: bladeAt(HITS[0]).at }];
  HITS.forEach((h, i) => {
    const next = HITS[i + 1];
    if (next !== undefined) {
      const mid = (h + next) / 2;
      out.push({ f0: h, f1: mid, a: bladeAt(h).at, b: OPP(i + 1) }, { f0: mid, f1: next, a: OPP(i + 1), b: bladeAt(next).at });
    } else out.push({ f0: h, f1: h + 5, a: bladeAt(h).at, b: v(-1.6, 2.2, 8) });
  });
  return out;
})();
const ballAt = (f: number) => {
  for (const l of LEGS)
    if (f >= l.f0 && f < l.f1) {
      const u = (f - l.f0) / (l.f1 - l.f0);
      const p = l.a.clone().lerp(l.b, u);
      p.y += 0.25 * Math.sin(Math.PI * u);
      return p;
    }
  return null;
};

// ---------------------------------------------------------------- him
const READY_R: ArmPose = { at: [0.3, 0.3, 0.42], axis: [0, 1, 0.2], pole: [1, -0.6, -0.2], shape: 'fist' };
const READY_L: ArmPose = { at: [0.24, 0.3, 0.42], axis: [0, 1, 0.2], pole: [1, -0.6, -0.1], shape: 'open', palm: [-0.4, 0, 1] };
const FLICKED: ArmPose = { at: [0.5, 0.7, 0.3], axis: [0, 1, 0], pole: [1, -0.4, -0.3], shape: 'fist' };
const SHOCK_L: ArmPose = { at: [0.26, 0.62, 0.34], axis: [0, 1, 0], pole: [1, -0.7, 0], shape: 'open', palm: [0, 0, 1] };
const SHOW_R: ArmPose = { at: [0.46, 0.44, 0.3], axis: [0, 1, 0.1], pole: [1, -0.6, -0.1], shape: 'fist' };
const FLOURISH_L: ArmPose = { at: [0.62, -0.06, -0.12], axis: [1, -0.2, 0], pole: [0, -1, 0], shape: 'open', palm: [0, -0.3, -1] };

const armR = armTrack([[0, READY_R], [POP, FLICKED, 3], [SPOT, SHOW_R, 5]]);
const armL = armTrack([[0, READY_L], [DARK - 1, SHOCK_L, 4], [SPOT + 1, ARMS.hips, 6], [BOW - 4, FLOURISH_L, 8]]);
const face = faceTimeline(
  [[0, 'focus'], [HITS[0] - 2, 'grit'], [HITS[3], 'strain'], [POP - 2, 'grin'], [POP + 1, 'pop'], [DARK, 'wow'], [SPOT + 2, 'cocky'], [TWIRL + 10, 'grin'], [BOW, 'smile'], [WINK - 3, 'cocky']],
  { blinks: [6, 64, 96, 124], wink: { t: WINK, side: 'L' } },
);
const CHEST = v(X0 + 0.11, 1.36, Z + 0.19);

const amaan = (t: number, camAz: number): BodySpec => {
  const fight = battleK(t);
  const crouch = E.inOut(seg(t, HITS[0] - 10, HITS[0] - 4)) * (1 - E.inOut(seg(t, SPOT, SPOT + 4)));
  const bob = t < POP ? Math.max(0, Math.sin(t / 2.6)) * 0.02 * crouch : 0;
  const side = sideAt(t);
  const bow = E.inOut(seg(t, BOW - 3, BOW + 3)) * (1 - E.inOut(seg(t, CARD + 6, CARD + 14)));
  const look = lookAt(camAz, 1);
  const ball = ballAt(t);
  const fc = face(t);
  const dark = t >= POP + 1 && t < SPOT + 2;
  fc.gaze = dark ? [0.3 * Math.sin(t * 0.5), 0.5] : ball && t < POP ? [0, 0.1] : look.gaze;
  const b = bodyOf({
    pelvis: v(X0, PY - 0.09 * crouch + bob - 0.03 * bow, Z),
    torso: [0.04 + 0.2 * crouch + 0.5 * bow, -0.22 * side * fight, 0.03 * side * fight],
    armL: armL(t),
    armR: armR(t),
    feet: stance(X0, Z, 0, 0.2 + 0.08 * crouch),
    head: [-0.12 * crouch + (dark ? -0.35 : 0) + 0.35 * bow, dark ? 0.4 * Math.sin(t * 0.35) : look.yaw * (1 - fight) + 0.1 * side * fight, 0],
    face: fc,
    shrug: 0.25,
  });
  // the paddle hand during the battle
  if (fight > 0) {
    const bl = bladeAt(t);
    reach(b, 'R', bl.at.clone().sub(bl.dir.clone().multiplyScalar(0.22)), fight, 'fist');
  }
  // paddle to the heart
  const heart = E.inOut(seg(t, BOW - 6, BOW)) * (1 - E.inOut(seg(t, CARD + 6, CARD + 14)));
  if (heart > 0) reach(b, 'R', CHEST.clone().add(v(-0.08, -0.04 - 0.05 * bow, 0.06 + 0.12 * bow)), heart, 'fist');
  return b;
};

// ---------------------------------------------------------------- props
const SPARKS = (() => {
  const r = rng(77);
  return Array.from({ length: 26 }).map(() => ({ x: X0 - 2.2 + r() * 4.4, z: Z - 2.5 + r() * 3, f0: POP + Math.floor(r() * 6), vx: (r() - 0.5) * 0.05, life: 10 + Math.floor(r() * 10) }));
})();

const Spot: React.FC<{ k: number }> = ({ k }) => {
  const target = useMemo(() => new THREE.Object3D(), []);
  const cone = useMemo(() => new THREE.MeshBasicMaterial({ color: '#FFF1CF', transparent: true, opacity: 0.06, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }), []);
  target.position.set(X0, 0, Z);
  target.updateMatrixWorld();
  cone.opacity = 0.045 * k;
  const top = v(X0 + 0.3, 7.5, Z + 0.9);
  const h = top.clone().sub(v(X0, 0, Z));
  const q = new THREE.Quaternion().setFromUnitVectors(v(0, 1, 0), h.clone().normalize());
  return (
    <>
      <primitive object={target} />
      <spotLight position={top} target={target} angle={0.27} penumbra={0.35} color="#FFF4E0" intensity={420 * k} distance={0} decay={2} castShadow shadow-mapSize={[2048, 2048]} shadow-bias={-0.0004} />
      <mesh position={top.clone().add(v(X0, 0, Z)).multiplyScalar(0.5)} quaternion={q} material={cone}>
        <cylinderGeometry args={[0.12, h.length() * Math.tan(0.27), h.length(), 40, 1, true]} />
      </mesh>
      <Halo p={top} s={0.9 * k} c="#FFF6DA" i={1.3 * k} id="qh-spot" />
      {/* the pool of light on the court */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[X0, 0.012, Z]} material={cone}>
        <circleGeometry args={[1.7, 48]} />
      </mesh>
    </>
  );
};

type Props = { f: number };
const QuickProps: React.FC<{ shot: Shot; pose: Pose; props: Props; rig?: RigView; cast?: CastView[] }> = ({ pose, props: { f }, rig }) => {
  const R = rig?.sockets.R;
  let paddle: { pos: THREE.Vector3; q: THREE.Quaternion } | undefined;
  const speed = seg(f, HITS[1], HITS[6]);
  if (R) {
    let q = gripQ(pose.R, 1.0);
    const fight = battleK(f);
    if (fight > 0) q = q.slerp(dirQ(bladeAt(f).dir, v(0, 0, 1)), fight);
    // the twirl: two turns about the handle
    const spin = E.inOut(seg(f, TWIRL, TWIRL + 10)) * Math.PI * 4;
    if (spin > 0 && f < BOW - 4) {
      const ax = v(1, 0, 0).applyQuaternion(q);
      q = new THREE.Quaternion().setFromAxisAngle(ax, spin).multiply(q);
    }
    const heart = E.inOut(seg(f, BOW - 6, BOW));
    if (heart > 0) q = q.slerp(dirQ(v(1, -0.2, 0.15), v(0, 0.2, 1)), heart);
    paddle = { pos: R.pos, q };
  }
  const ball = f < POP ? ballAt(f) : null;
  const spot = f >= SPOT ? E.out(seg(f, SPOT, SPOT + 3)) * (0.85 + 0.15 * Math.min(1, (f - SPOT) / 2)) : 0;
  return (
    <>
      {paddle && (
        <group position={paddle.pos} quaternion={paddle.q}>
          <Paddle hot={f < POP + 4 ? 0.12 + 0.4 * speed : 0} />
        </group>
      )}
      {ball && <PBall p={ball} spin={f * 1.1} glowK={0.3 + 0.9 * speed} />}
      {ball &&
        [1, 2, 3].map((k) => {
          const back = ballAt(f - 0.4 * k);
          return back ? <Halo key={k} p={back} s={0.06 + 0.04 * speed} c="#D8F7A0" i={(0.5 + 0.5 * speed) * (1 - 0.25 * k)} id={`qh-trail${k}`} /> : null;
        })}
      {HITS.map((h, i) => (f >= h && f < h + 4 ? <Halo key={h} p={bladeAt(h).at} s={(0.25 + 0.05 * i) * (1 - (f - h) / 4)} c="#FFF2B0" i={1.3} id={`qh-hit${i}`} /> : null))}
      {/* the lights blow: sparks rain down */}
      {f >= POP &&
        SPARKS.map((s, i) => {
          const k = f - s.f0;
          if (k < 0 || k > s.life) return null;
          return <Halo key={i} p={[s.x + s.vx * k, 4.2 - 0.02 * k * k, s.z]} s={0.08} c="#FFD27A" i={1.2 * (1 - k / s.life)} id={`qh-spark${i}`} />;
        })}
      {spot > 0 && <Spot k={spot} />}
      {f >= CARD + 2 && <Confetti f={f} f0={CARD + 2} at={[X0, 4.2, Z + 0.4]} n={100} spread={2.2} up={1.0} seed={151} />}
    </>
  );
};

const lights = (f: number) => (f < POP ? 1 : f < POP + 3 ? 2.4 : 0);

export const jickleQuick: ClipDef<Props> = {
  id: 'jickle-5-3d',
  set: 'custom',
  Set: ({ f }) => <Court f={f} theme="night" lights={lights(f)} />,
  envAt: [0, 1.6, 1],
  remap: makeRemap(),
  character: 'blender',
  camera: camDef(
    {
      az: [[0, -5], [HITS[3], -1], [POP, 0], [135, 0]],
      y: [[0, 1.3], [HITS[6], 1.3], [POP + 2, 1.45], [SPOT, 1.7], [BOW, 1.65], [135, 1.6]],
      dist: [[0, 3.9], [HITS[0], 3.6], [HITS[6], 3.1], [POP + 2, 2.9], [DARK + 2, 3.0], [SPOT, 3.9], [BOW, 3.6], [135, 3.7]],
      ty: [[0, 1.15], [HITS[6], 1.2], [POP + 2, 1.4], [SPOT, 1.25], [BOW, 1.2], [135, 1.2]],
      tx: [[0, X0], [135, X0]],
      tz: [[0, Z], [135, Z]],
      fov: [[0, 40], [135, 40]],
    },
    [...HITS.map((h, i) => [h, 0.12 + 0.05 * i] as [number, number]), [POP, 0.9], [SPOT, 0.3]],
    [POP],
  ),
  state: (shot: Shot) => ({ body: amaan(shot.t, shot.cam.az), props: { f: shot.f } }),
  Props: QuickProps,
  words: [
    ...HITS.slice(0, 4).map((h, i) => ({ f: h, text: 'WHAP!', x: i % 2 ? 790 : 290, y: 760 - i * 40, size: 110 + i * 12, rot: i % 2 ? 10 : -10, color: '#FFFFFF', dur: 8 })),
    { f: HITS[4], text: 'WHAPWHAPWHAP!', x: 540, y: 420, size: 110, rot: -4, color: '#FFD064', dur: 12 },
    { f: POP, text: 'POP! POP!', x: 540, y: 300, size: 150, rot: 6, color: '#FFFFFF', dur: 10 },
    { f: DARK, text: 'LIGHTS OUT.', x: 540, y: 520, size: 140, rot: -4, color: '#FFFFFF', dur: 9 },
    { f: SPOT, text: 'CLUNK', x: 820, y: 300, size: 90, rot: 8, color: '#FFF6C9', dur: 10 },
  ],
  shorts: true,
  skirtStiff: 0.9,
  cardLift: 0.12,
  card: { kind: 'ribbon', title: 'QUICK HANDS', start: CARD, color: JGREEN, dark: JGREEN_D, pts: '+0.5' },
  fx: fxHits([...HITS.map((h, i) => [h, 0.1 + 0.04 * i] as [number, number]), [POP, 0.9], [SPOT, 0.3]], { bloom: 0.8 }),
};
