import React, { useMemo } from 'react';
import { createPortal } from '@react-three/fiber';
import * as THREE from 'three';
import { RigView } from '../blender/rig';
import { E, clamp, rng, seg } from '../kit/math';
import { ARMS, ArmPose, armTrack, blendArm, v } from '../kit/moves';
import { BodySpec, FootSpec, faceTimeline, lookAt, makeRemap } from '../kit/rig';
import { CastView, ClipDef, Shot } from '../kit/stage';
import { Confetti, bodyOf, camDef, footAt, fxHits, pelvisY, placer, stance } from '../jokes/kit';
import { Halo, Puff, Puffs, picture } from '../jokes/look';
import { GUARD, ORANGE, Octagon, Pyro, RED, RED_D, mixFoot } from './octagon';

// mma-3-3d · Flying Knee (Amaan). Squared up in the cage under the lights,
// two shuffle steps in, a crouch, then he launches, HAAA! (32), a flying
// knee straight at the lens. The screen cracks: K.O.! (44). Cut wide (60):
// he drops back into the cage, lands (65), both fists up as the pyro goes
// (71), a hop (80), and waves you "night night" with a wink (91). Card 100.
// Same beats as the cartoon mma-3.

const STEP0 = 10;
const CROUCH = 28;
const TAKE = 32;
const HIT = 44;
const CUT = 60;
const LAND = 65;
const RAISE = 71;
const HOP = 80;
const WAVE = 91;
const CARD = 100;

const Z0 = -0.7;
const Z1 = -0.1;
const PY = pelvisY(1.0) - 0.04;
/** a pelvis height (rig units) as a real height */
const real = (y: number) => 1.023 + (y - pelvisY(1.023)) * 1.527;
/** where his pelvis flies: from the crouch, up and out at the lens */
const FLY_TO = v(0, PY + 0.05, 1.8);

// ---------------------------------------------------------------- poses
const KNEE_ARMS: ArmPose = { at: [0.3, 0.86, 0.36], axis: [0, 1, 0.3], pole: [1, -0.2, -0.4], shape: 'fist' };
const CROUCH_ARMS: ArmPose = { at: [0.28, 0.42, 0.2], axis: [0, 1, 0], pole: [1, -0.6, -0.2], shape: 'fist' };
const WAVE_A: ArmPose = { at: [0.5, 0.92, 0.18], axis: [0, 0.2, 1], pole: [1, -0.6, -0.2], shape: 'open', palm: [0, 0, 1] };
const WAVE_B: ArmPose = { at: [0.28, 0.98, 0.2], axis: [0, 0.2, 1], pole: [1, -0.6, -0.2], shape: 'open', palm: [0, 0, 1] };
const armL = armTrack([[0, GUARD], [CROUCH - 6, CROUCH_ARMS, 6], [TAKE, KNEE_ARMS, 5], [CUT, ARMS.up], [LAND - 1, ARMS.wide, 3], [RAISE - 3, ARMS.up, 4], [WAVE - 3, ARMS.hips, 5]]);
const armRBase = armTrack([[0, GUARD], [CROUCH - 6, CROUCH_ARMS, 6], [TAKE, KNEE_ARMS, 5], [CUT, ARMS.up], [LAND - 1, ARMS.wide, 3], [RAISE - 3, ARMS.up, 4], [WAVE - 3, WAVE_A, 5]]);
const armR = (t: number) => (t < WAVE + 2 ? armRBase(t) : blendArm(WAVE_A, WAVE_B, 0.5 - 0.5 * Math.cos((t - WAVE - 2) * 0.5)));
const face = faceTimeline(
  [[0, 'cocky'], [STEP0, 'focus'], [CROUCH - 2, 'grit'], [TAKE, 'strain'], [HIT, 'grit'], [CUT, 'wow'], [LAND, 'strain'], [RAISE - 2, 'wow'], [RAISE + 4, 'happy'], [WAVE - 2, 'cocky'], [CARD + 6, 'grin']],
  { blinks: [6, 22, 84, 116, 130], wink: { t: WAVE + 4, side: 'L' } },
);

// ---------------------------------------------------------------- him
const shot1 = (t: number): BodySpec => {
  const tt = t < HIT ? t : HIT + (t - HIT) * 0.04; // all but frozen in the air once the knee lands
  const walkK = E.inOut(seg(tt, STEP0, STEP0 + 16));
  const zc = Z0 + (Z1 - Z0) * walkK;
  const bounce = tt < STEP0 ? Math.abs(Math.sin(tt * 0.45)) * 0.035 : 0;
  const crouch = E.inOut(seg(tt, CROUCH - 6, CROUCH)) * (1 - E.in(seg(tt, TAKE - 2, TAKE + 1)));
  const fly = seg(tt, TAKE, HIT);
  const flyE = 0.25 * E.inOut(fly) + 0.75 * fly;
  const base = v(0, PY + bounce - 0.2 * crouch, zc);
  const arc = 0.24 * Math.sin(Math.PI * Math.min(1, fly * 1.25));
  const pelvis = fly > 0 ? base.clone().lerp(FLY_TO, flyE).add(v(0, arc, 0)) : base;
  // two shuffle steps: the lead foot slides in, the back foot follows
  const stepL = E.inOut(seg(tt, STEP0, STEP0 + 8));
  const stepR = E.inOut(seg(tt, STEP0 + 8, STEP0 + 16));
  const st0 = stance(0, Z0, 0, 0.19);
  const st1 = stance(0, Z1, 0, 0.19);
  const liftL = 0.05 * Math.sin(Math.PI * stepL);
  const liftR = 0.05 * Math.sin(Math.PI * stepR);
  let L: FootSpec = { ...mixFoot(st0.L, st1.L, stepL), at: st0.L.at.clone().lerp(st1.L.at, stepL).add(v(0, liftL, 0.04)) };
  let R: FootSpec = { ...mixFoot(st0.R, st1.R, stepR, -1), at: st0.R.at.clone().lerp(st1.R.at, stepR).add(v(0, liftR, -0.04)) };
  if (fly > 0) {
    // in the air: the right knee driven up at the lens, the left leg trailing, toes pointed
    const k = E.out(seg(tt, TAKE, TAKE + 5));
    const P = placer(pelvis.x, pelvis.z, 0);
    const hy = real(pelvis.y);
    const kneeFoot = footAt(P(-0.1, hy - 0.3, 0.22), -0.1, 0.8);
    const trail = footAt(P(0.12, hy - 0.78, -0.4), 0.1, 1.1);
    R = mixFoot(R, kneeFoot, k, -1);
    L = mixFoot(L, trail, k);
  }
  const fc = face(t);
  fc.gaze = [0, 0];
  return bodyOf({
    pelvis,
    torso: [0.08 + 0.35 * crouch - 0.22 * E.out(seg(tt, TAKE, TAKE + 6)), 0, 0],
    armL: armL(tt),
    armR: armR(tt),
    feet: { L, R },
    head: [0.08 + 0.15 * crouch + 0.2 * E.out(seg(tt, TAKE, TAKE + 6)), 0, 0],
    face: fc,
    shrug: 0.3,
  });
};

/** shot 2: he drops into the cage from above, lands, celebrates */
const shot2 = (t: number, camAz: number): BodySpec => {
  const fall = E.in(seg(t, CUT, LAND));
  const land = Math.exp(-Math.max(0, t - LAND) / 3.5) * (t >= LAND ? 1 : 0);
  const up = E.inOut(seg(t, LAND + 1, RAISE));
  const hop = t >= HOP && t < HOP + 10 ? Math.sin(Math.PI * seg(t, HOP, HOP + 10)) : 0;
  const hopPrep = Math.exp(-Math.abs(t - HOP + 1) / 1.5) * 0.06;
  const st = stance(0, 0, 0, 0.2);
  const air = t < LAND;
  const y = air ? PY + 1.7 * (1 - fall) : PY - 0.22 * land * (1 - up) - 0.12 * (1 - up) * (t < LAND + 2 ? 1 : 0) - hopPrep + 0.32 * hop;
  const pelvis = v(0, y, 0);
  let L: FootSpec = st.L;
  let R: FootSpec = st.R;
  if (air) {
    // tucked: knees up under him
    const P = placer(0, 0, 0);
    L = footAt(P(0.17, real(y) - 0.55, 0.12), 0.12, 0.4);
    R = footAt(P(-0.17, real(y) - 0.55, 0.12), -0.12, 0.4);
  } else if (hop > 0) {
    L = { ...st.L, at: st.L.at.clone().add(v(0, 0.3 * hop, 0)), pitch: 0.4 * hop };
    R = { ...st.R, at: st.R.at.clone().add(v(0, 0.3 * hop, 0)), pitch: 0.4 * hop };
  }
  const la = lookAt(camAz, 0.6 + 0.4 * E.inOut(seg(t, WAVE - 4, WAVE)));
  const fc = face(t);
  fc.gaze = la.gaze;
  return bodyOf({
    pelvis,
    torso: [air ? 0.25 : 0.32 * land * (1 - up) + 0.05 - 0.06 * hop, la.yaw * 0.3, 0],
    armL: armL(t),
    armR: armR(t),
    feet: { L, R },
    head: [air ? 0.15 : 0.04 - 0.08 * hop, la.yaw, t > WAVE ? 0.08 : 0],
    face: fc,
    shrug: 0.25,
  });
};

const amaan = (t: number, camAz: number) => (t < CUT ? shot1(t) : shot2(t, camAz));

// ---------------------------------------------------------------- the cracked lens
const CRACK_C = { x: 460, y: 1640 };
const crackTex = () =>
  picture('fk-crack', 540, 1174, (c, w, h, r) => {
    c.clearRect(0, 0, w, h);
    const cx = (CRACK_C.x / 1080) * w;
    const cy = (CRACK_C.y / 2348) * h;
    const line = (pts: [number, number][], lw: number) => {
      c.beginPath();
      pts.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
      c.strokeStyle = 'rgba(20,20,30,0.55)';
      c.lineWidth = lw + 2.5;
      c.stroke();
      c.strokeStyle = 'rgba(255,255,255,0.95)';
      c.lineWidth = lw;
      c.stroke();
    };
    // the spokes, each a jagged line out to the edge, with a few branches
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2 + (r() - 0.5) * 0.3;
      const pts: [number, number][] = [[cx, cy]];
      let x = cx;
      let y = cy;
      let aa = a;
      for (let s = 0; s < 14; s++) {
        aa += (r() - 0.5) * 0.35;
        const len = 25 + r() * 55;
        x += Math.cos(aa) * len;
        y += Math.sin(aa) * len;
        pts.push([x, y]);
        if (r() < 0.25) {
          const b = aa + (r() < 0.5 ? 0.7 : -0.7);
          line([[x, y], [x + Math.cos(b) * (30 + r() * 50), y + Math.sin(b) * (30 + r() * 50)]], 1.2);
        }
      }
      line(pts, 2.2 - i * 0.05);
    }
    // rings round the impact
    for (let ring = 0; ring < 3; ring++) {
      const R = 26 + ring * 36 + r() * 10;
      const pts: [number, number][] = [];
      for (let i = 0; i <= 22; i++) {
        const a = (i / 22) * Math.PI * 2;
        const rr = R * (0.85 + r() * 0.3);
        pts.push([cx + Math.cos(a) * rr, cy + Math.sin(a) * rr]);
      }
      line(pts, 1.4);
    }
    const g = c.createRadialGradient(cx, cy, 0, cx, cy, 40);
    g.addColorStop(0, 'rgba(255,255,255,0.95)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    c.fillStyle = g;
    c.beginPath();
    c.arc(cx, cy, 40, 0, Math.PI * 2);
    c.fill();
  });
const K = 3.5265 / 2348;
const CrackOverlay: React.FC<{ shot: Shot; scene: THREE.Scene }> = ({ shot: { f }, scene }) => {
  const mats = useMemo(
    () => ({
      crack: new THREE.MeshBasicMaterial({ map: crackTex(), transparent: true, depthTest: false, depthWrite: false, toneMapped: false }),
      white: new THREE.MeshBasicMaterial({ color: new THREE.Color(2.2, 2.2, 2.4), transparent: true, depthTest: false, depthWrite: false, toneMapped: false }),
    }),
    [],
  );
  const on = f > HIT && f < CUT;
  mats.crack.opacity = on ? clamp(1 - seg(f, CUT - 3, CUT)) : 0;
  mats.white.opacity = f === HIT ? 0.35 : f === HIT + 1 ? 0.15 : f === CUT ? 0.3 : 0;
  // the glass shakes with the hit
  const sh = on ? Math.exp(-(f - HIT) / 4) * 0.02 : 0;
  return createPortal(
    <>
      {mats.white.opacity > 0.001 && (
        <mesh material={mats.white} renderOrder={-30} position={[0, 0, -1]} scale={[8, 8, 1]}>
          <planeGeometry />
        </mesh>
      )}
      {mats.crack.opacity > 0.001 && (
        <mesh material={mats.crack} renderOrder={-31} position={[sh * Math.sin(f * 3), sh * Math.cos(f * 2.3), 0]} scale={[1080 * K, 2348 * K, 1]}>
          <planeGeometry />
        </mesh>
      )}
    </>,
    scene,
  );
};

// ---------------------------------------------------------------- props
type Props = { f: number };
const KneeProps: React.FC<{ shot: Shot; props: Props; rig?: RigView; cast?: CastView[] }> = ({ props: { f } }) => {
  const dust: Puff[] = useMemo(() => {
    const r = rng(41);
    return [0, 1, 2, 3].map((i) => ({ at: v((i - 1.5) * 0.25, 0.05, 0.05 * r()), f0: LAND, dir: v((i - 1.5) * 1.2, 0.25, 0.4), life: 20, size: 0.14, grow: 2.6, alpha: 0.35, n: 5, rise: 0.12, seed: 940 + i }));
  }, []);
  const take: Puff[] = useMemo(() => [{ at: v(0, 0.05, Z1), f0: TAKE, dir: v(0, 0.2, -0.8), life: 16, size: 0.12, grow: 2.4, alpha: 0.3, n: 6, rise: 0.1, seed: 950 }], []);
  return (
    <>
      <Puffs f={f} puffs={f < CUT ? take : dust} tint={[1.05, 1.0, 0.98]} />
      {f >= LAND && f < LAND + 6 && <Halo p={[0, 0.08, 0]} s={0.9 * (1 - (f - LAND) / 6)} c="#FFF2DA" i={0.6} id="fk-land" />}
      {[-1, 1].map((s) => (
        <React.Fragment key={s}>
          <Pyro f={f} f0={RAISE} at={[s * 1.25, 0, -2.7]} />
          <Pyro f={f} f0={RAISE + 3} at={[s * 2.1, 0, -2.2]} c="#FF8A3A" />
        </React.Fragment>
      ))}
      {f >= RAISE && <Confetti f={f} f0={RAISE} at={[0, 4.4, 0.2]} n={120} spread={2.6} up={1.0} seed={101} />}
      {f >= CARD - 2 && <Confetti f={f} f0={CARD - 2} at={[0, 3.6, 0.8]} n={60} spread={2.0} up={1.2} seed={103} />}
    </>
  );
};

const KneeSet: React.FC<{ f: number }> = ({ f }) => {
  const won = f >= CUT;
  const fl = (f0: number) => (f >= f0 && f < f0 + 8 ? 1 - (f - f0) / 8 : 0);
  return (
    <Octagon
      f={f}
      flash={0.5 * fl(HIT) + 0.6 * fl(RAISE) + (f > RAISE ? 0.12 * Math.max(0, Math.sin(f * 0.6)) : 0)}
      jumbo={won ? { text: 'K.O.', sub: 'AMAAN WINS', color: '#FFD064', flash: fl(RAISE) } : { text: 'AMAAN', sub: 'ROUND 3', color: ORANGE }}
      jumboAt={[0, 3.2, -3.3]}
      jumboS={0.85}
    />
  );
};

export const flyingKnee: ClipDef<Props> = {
  id: 'mma-3-3d',
  set: 'custom',
  Set: KneeSet,
  envAt: [0.8, 2.2, -1.2],
  remap: makeRemap(),
  character: 'blender',
  camera: camDef(
    {
      // shot 1: low and square on, rising to meet the knee; shot 2 (from CUT): wide and high
      az: [[0, -6], [CROUCH, -3], [TAKE, 0], [HIT, 0], [CUT - 1, 0], [CUT, 12], [LAND, 8], [RAISE, 4], [WAVE, 0], [135, -4]],
      y: [[0, 1.15], [CROUCH, 1.05], [TAKE, 1.2], [TAKE + 6, 1.35], [HIT, 1.25], [CUT - 1, 1.25], [CUT, 1.9], [LAND, 1.5], [RAISE, 1.4], [135, 1.4]],
      dist: [[0, 3.9], [STEP0 + 16, 3.6], [TAKE, 3.6], [TAKE + 6, 3.4], [HIT, 3.05], [CUT - 1, 3.03], [CUT, 5.6], [LAND, 4.8], [RAISE, 4.3], [WAVE, 3.8], [135, 4.0]],
      ty: [[0, 1.15], [CROUCH, 1.05], [TAKE, 1.2], [TAKE + 6, 1.4], [HIT, 1.32], [CUT - 1, 1.32], [CUT, 1.6], [LAND, 1.1], [RAISE, 1.3], [135, 1.25]],
      tx: [[0, 0], [TAKE, 0], [HIT, -0.1], [CUT - 1, -0.1], [CUT, 0], [135, 0]],
      tz: [[0, -0.3], [HIT, 0], [CUT - 1, 0], [CUT, 0], [135, 0]],
      fov: [[0, 40], [TAKE, 40], [HIT, 46], [CUT - 1, 46], [CUT, 40], [135, 40]],
    },
    [[TAKE, 0.2], [HIT, 1.2], [LAND, 0.7], [RAISE, 0.4]],
    [HIT, LAND, RAISE],
  ),
  cuts: [CUT],
  state: (shot: Shot) => ({ body: amaan(shot.t, shot.cam.az), props: { f: shot.f } }),
  Props: KneeProps,
  Overlay: CrackOverlay,
  words: [
    { f: TAKE, text: 'HAAA!', x: 300, y: 420, size: 130, rot: -8, color: '#FFFFFF', dur: 11 },
    { f: HIT + 1, text: 'K.O.!', x: 560, y: 1050, size: 300, rot: -6, color: RED, dur: CUT - HIT - 1 },
    { f: WAVE, text: 'NIGHT NIGHT!', x: 540, y: 1450, size: 120, rot: -5, color: '#FFD064', dur: 22 },
  ],
  shorts: true,
  skirtStiff: 0.92,
  hands: '#FF5A52',
  cardLift: 0.12,
  card: { kind: 'ribbon', title: 'FLYING KNEE', start: CARD, color: RED, dark: RED_D, pts: '+1.5' },
  fx: fxHits([[HIT, 0.7], [LAND, 0.3], [RAISE, 0.4]], { bloom: 0.8 }),
};
