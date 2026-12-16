import React, { useMemo } from 'react';
import * as THREE from 'three';
import { RigView } from '../blender/rig';
import { E, Key, clamp, lerp, rng, seg } from '../kit/math';
import { ArmPose, blendArm, v } from '../kit/moves';
import { faceTimeline, lookAt, makeRemap } from '../kit/rig';
import { CastView, ClipDef, Shot } from '../kit/stage';
import { Box, Confetti, Cyl, Firework, Sign, camDef, fxHits } from '../jokes/kit';
import { Halo, Puff, Puffs, geo, glow, once, plain } from '../jokes/look';
import { Clouds, Hills, ParkTree, SunnyDay, Track, clouds, grassMat } from './park';
import { makeRunner } from './runner';

// run-3-3d · Torch Bearer. A stadium track at golden hour. He runs with a
// flaming torch held high (0-36), hits the turbo (ZOOOM! 42) and sprints
// flat out, the flame streaming back (44-78), skids to a stop (80-88), turns
// to the big cauldron on its plinth and thrusts the torch at it (91): a ball
// of fire arcs up and in, FWOOSH! (98), the cauldron roars alight and the
// fireworks go up (104, 110, 117) while he pumps his free fist. Card 106.
// Same beats, words and footsteps as the cartoon run-3.

const TURBO = 42;
const SKID = 80;
const SQUASH = 86;
const UP = 89;
const AIM = 91;
const IGNITE = 98;
const CARD = 106;

const BLUE = '#5C7CF0';
const BLUE_D = '#3550B8';

const FALLS = [8.0, 15.9, 23.6, 31.2, 38.6, 43.4, 46.4, 49.4, 52.4, 55.4, 58.4, 61.4, 64.4, 67.4, 70.4, 75.6, 82.9];
const SPEED: Key[] = [[0, 0.08], [36, 0.085], [TURBO, 0.3, E.in], [70, 0.32], [SKID, 0.1, E.out], [90, 0, E.out]];
const Z0 = -9.2;

const torchUp: ArmPose = { at: [0.2, 1.12, 0.12], axis: [0, 1, 0], pole: [1, -0.4, -0.4], shape: 'fist' };
const fistUp: ArmPose = { at: [0.32, 1.06, 0.14], axis: [0, 1, 0], pole: [1, -0.4, -0.4], shape: 'fist' };
const hip: ArmPose = { at: [0.36, -0.06, 0.12], axis: [0, 1, 0.3], pole: [1, -0.2, -0.6], shape: 'fist' };
// the torch thrust up and out to his right, at the cauldron behind him
const aim: ArmPose = { at: [0.6, 0.9, -0.02], axis: [1, 0.6, 0], pole: [0.4, -1, -0.2], shape: 'fist' };

const face = faceTimeline(
  [[0, 'focus'], [TURBO - 3, 'grit'], [TURBO + 2, 'strain'], [SKID, 'wow'], [UP - 1, 'grin'], [AIM, 'cocky'], [IGNITE - 1, 'focus'], [IGNITE + 1, 'pop'], [IGNITE + 6, 'grin'], [118, 'happy']],
  { blinks: [14, 30, 94, 124] },
);

const runner = makeRunner({
  falls: FALLS,
  speed: SPEED,
  from: [0, Z0],
  skid: SKID,
  squash: SQUASH,
  up: UP,
  end: { L: hip, R: torchUp },
  face,
  hook: (t, p, _r, shot) => {
    // the torch arm stays up the whole run, bobbing a little with the stride
    if (t < SKID + 2) {
      const bob = 0.03 * Math.sin(t * 0.8);
      const k = 1 - E.inOut(seg(t, SKID - 1, SKID + 2));
      p.armR = blendArm(p.armR, { ...torchUp, at: [torchUp.at[0], torchUp.at[1] + bob, torchUp.at[2]] }, k);
    } else if (t < UP + 1) {
      p.armR = blendArm(p.armR, torchUp, 1 - E.out(seg(t, UP - 2, UP + 1)));
    }
    // turn to the cauldron and thrust the torch at it
    const ka = E.inOut(seg(t, AIM - 3, AIM + 2)) * (1 - E.inOut(seg(t, IGNITE + 1, IGNITE + 5)));
    if (ka > 0.001) {
      p.armR = blendArm(p.armR, aim, ka);
      p.armL = blendArm(p.armL, { ...hip, at: [0.3, 0.2, 0.3] }, ka);
      p.torso = [lerp(p.torso[0], 0.02, ka), p.torso[1] - 0.45 * ka, p.torso[2] + 0.06 * ka];
      p.head = [lerp(p.head[0], -0.22, ka), -0.35 * ka, 0];
      p.face.gaze = [-0.3 * ka, 0.18 * ka];
    }
    // FWOOSH: both up, the free fist pumping
    const kv = clamp(E.back(seg(t, IGNITE + 1, IGNITE + 5)), 0, 1.1);
    if (kv > 0) {
      const pump = t > IGNITE + 8 ? Math.sin((t - IGNITE - 8) / 2.6) : 0;
      p.armR = blendArm(p.armR, torchUp, kv);
      p.armL = blendArm(p.armL, { ...fistUp, at: [fistUp.at[0], fistUp.at[1] + 0.08 * pump, fistUp.at[2]] }, kv);
      const la = lookAt(shot.cam.az, E.inOut(seg(t, IGNITE + 6, IGNITE + 12)));
      p.head = [lerp(-0.1, -0.06, kv), la.yaw * seg(t, IGNITE + 6, IGNITE + 12), 0];
      p.torso = [-0.06, 0.03 * pump, 0];
      if (t > IGNITE + 8) p.face.gaze = la.gaze;
      p.shrug = 0.2 + 0.04 * pump;
    }
    return p;
  },
});
const { zAt, run } = runner;
const STOP_Z = zAt(90);
/** the cauldron: back and to his right, on a tall stone plinth */
const CAUL = v(-2.6, 0, STOP_Z - 3.4);
const BOWL_Y = 2.55;
const BOWL = v(CAUL.x, BOWL_Y + 0.25, CAUL.z);

// ---------------------------------------------------------------- fire
const flameGeo = () =>
  geo('tb-flame', () => {
    const pts = [[0, 0], [0.5, 0.12], [0.62, 0.35], [0.5, 0.6], [0.26, 0.85], [0, 1]].map(([x, y]) => new THREE.Vector2(x, y));
    return new THREE.LatheGeometry(pts, 18);
  });
/** a flickering flame of tongues, s metres tall; lean bends it back (sprint wind) */
const Flame: React.FC<{ f: number; s: number; seed?: number; lean?: number; n?: number }> = ({ f, s, seed = 0, lean = 0, n = 4 }) => {
  const outer = glow('#FF8A2A', 2.6);
  const inner = glow('#FFE7A0', 4.2);
  return (
    <group rotation={[-lean, 0, 0]}>
      {Array.from({ length: n }, (_, i) => {
        const a = (i / n) * Math.PI * 2 + seed;
        const fl = 0.8 + 0.25 * Math.sin(f * 1.3 + i * 2.1 + seed) + 0.12 * Math.sin(f * 2.9 + i);
        const off = i === 0 ? 0 : 0.34 * s;
        return (
          <group key={i} position={[Math.cos(a) * off * 0.6, 0, Math.sin(a) * off * 0.6]} rotation={[0.12 * Math.sin(f * 0.9 + i), 0, 0.15 * Math.sin(f * 1.1 + i * 3)]} scale={[s * (i ? 0.32 : 0.42), s * fl * (i ? 0.75 : 1), s * (i ? 0.32 : 0.42)]}>
            <mesh geometry={flameGeo()} material={outer} />
            <mesh position={[0, 0.02, 0]} scale={[0.55, 0.6, 0.55]} geometry={flameGeo()} material={inner} />
          </group>
        );
      })}
    </group>
  );
};

/** the torch: a gold handle under his fist, a cup, and the flame */
const Torch: React.FC<{ f: number; lean: number }> = ({ f, lean }) => {
  const gold = plain('#D9A63A', { metalness: 0.85, roughness: 0.3 });
  return (
    <group>
      <mesh position={[0, 0.02, 0]} material={gold} castShadow geometry={geo('tb-handle', () => new THREE.CylinderGeometry(0.03, 0.02, 0.44, 14))} />
      <mesh position={[0, 0.27, 0]} material={gold} castShadow geometry={geo('tb-cup', () => new THREE.CylinderGeometry(0.075, 0.035, 0.1, 18, 1, true))} />
      <mesh position={[0, 0.235, 0]} material={plain('#3A2A1E')} geometry={geo('tb-coal', () => new THREE.CylinderGeometry(0.06, 0.06, 0.02, 14))} />
      <group position={[0, 0.27, 0]}>
        <Flame f={f} s={0.32} seed={1} lean={lean} />
      </group>
      <pointLight position={[0, 0.45, 0]} color="#FFA24A" intensity={1.6 + 0.3 * Math.sin(f * 1.7)} distance={4} decay={2} />
      <Halo p={[0, 0.4, 0]} s={0.7 + 0.06 * Math.sin(f * 1.3)} c="#FFB060" i={0.35} id="tbTorchHalo" />
    </group>
  );
};

const Cauldron: React.FC<{ f: number }> = ({ f }) => {
  const stone = plain('#D8CBB4', { roughness: 0.85 });
  const bronze = plain('#B8823A', { metalness: 0.8, roughness: 0.35, side: THREE.DoubleSide });
  const lit = seg(f, IGNITE, IGNITE + 10);
  const bowl = useMemo(() => {
    const pts = [[0.0, 0], [0.18, 0.02], [0.5, 0.16], [0.68, 0.38], [0.74, 0.5], [0.7, 0.52]].map(([x, y]) => new THREE.Vector2(x, y));
    return new THREE.LatheGeometry(pts, 40);
  }, []);
  return (
    <group position={[CAUL.x, 0, CAUL.z]}>
      <Box p={[0, 0.2, 0]} s={[1.5, 0.4, 1.5]} material={stone} r={0.04} />
      <Cyl p={[0, 1.2, 0]} r={0.42} r2={0.34} h={1.6} o={{ r: 0.85 }} c="#D8CBB4" n={8} />
      <Box p={[0, 2.08, 0]} s={[1.0, 0.16, 1.0]} material={stone} r={0.04} />
      <Cyl p={[0, 2.3, 0]} r={0.12} r2={0.22} h={0.3} c="#B8823A" o={{ m: 0.8, r: 0.35 }} />
      <mesh position={[0, BOWL_Y - 0.1, 0]} geometry={bowl} material={bronze} castShadow />
      {/* a blue band round the plinth */}
      <Cyl p={[0, 1.75, 0]} r={0.37} h={0.14} c={BLUE} n={8} />
      {lit > 0 && (
        <>
          <group position={[0, BOWL_Y + 0.25, 0]} scale={E.back(lit)}>
            <Flame f={f} s={1.3 + 0.4 * Math.max(0, 1 - seg(f, IGNITE, IGNITE + 14))} seed={4} n={7} />
          </group>
          <pointLight position={[0, BOWL_Y + 0.9, 0.3]} color="#FF9A3A" intensity={(14 + 30 * (1 - seg(f, IGNITE, IGNITE + 12))) * lit} distance={12} decay={2} />
          <Halo p={[0, BOWL_Y + 0.8, 0]} s={3.2 + 3 * (1 - seg(f, IGNITE, IGNITE + 14))} c="#FFB060" i={0.45 * lit} id="tbCaulHalo" />
        </>
      )}
    </group>
  );
};

/** embers streaming off the fire */
const EMBERS: Puff[] = (() => {
  const out: Puff[] = [];
  for (let f0 = IGNITE; f0 < 140; f0 += 2) out.push({ at: v(BOWL.x, BOWL_Y + 0.9, BOWL.z), f0, dir: v(0.1, 1.4, 0.2), life: 24, size: 0.03, grow: 0.4, alpha: 0.9, n: 3, rise: 1.0, seed: Math.round(f0 * 5) });
  return out;
})();
const DUST: Puff[] = (() => {
  const out: Puff[] = [];
  for (let f0 = SKID; f0 <= SQUASH + 2; f0 += 1.5) {
    const z = run(f0).ground.z;
    const fade = 1 - seg(f0, SKID + 2, SQUASH + 2);
    out.push({ at: v(0.16, 0.06, z + 0.4), f0, dir: v(0.5, 0.35, -0.9), life: 30, size: 0.24, grow: 2.2, alpha: 0.5 * fade + 0.1, n: 5, rise: 0.15, seed: Math.round(f0 * 3) });
    out.push({ at: v(-0.15, 0.06, z - 0.2), f0: f0 + 0.7, dir: v(-0.5, 0.3, -0.8), life: 26, size: 0.2, grow: 2.0, alpha: 0.38 * fade + 0.08, n: 4, rise: 0.12, seed: Math.round(f0 * 7) });
  }
  return out;
})();

const Streaks: React.FC<{ f: number }> = ({ f }) => {
  const list = useMemo(() => {
    const r = rng(31);
    return Array.from({ length: 22 }, () => ({ x: (r() < 0.5 ? -1 : 1) * (0.45 + r() * 1.1), y: 0.3 + r() * 1.7, o: r() * 4, len: 0.5 + r() * 0.7 }));
  }, []);
  const k = seg(f, TURBO, TURBO + 4) * (1 - seg(f, SKID - 4, SKID + 2));
  if (k <= 0) return null;
  const z = zAt(f);
  const m = once('tb-streak', () => new THREE.MeshBasicMaterial({ color: '#FFF1D8', transparent: true, opacity: 0.45, depthWrite: false, blending: THREE.AdditiveBlending }));
  return (
    <>
      {list.map((s, i) => {
        const p = (s.o + f * 0.55) % 4;
        const a = Math.sin((Math.PI * p) / 4) * k;
        return <mesh key={i} position={[s.x, s.y, z + 2.2 - p * 1.4]} material={m} scale={[0.012 * a + 0.0001, 0.012 * a + 0.0001, s.len]} geometry={geo('tb-streakGeo', () => new THREE.BoxGeometry(1, 1, 1))} />;
      })}
    </>
  );
};

type Props = { f: number };
const TorchProps: React.FC<{ shot: Shot; props: Props; rig?: RigView; cast?: CastView[] }> = ({ props: { f }, rig }) => {
  const hand = rig?.sockets.R?.pos;
  const head = rig?.head?.pos;
  const pace = run(Math.min(f, 90)).pace;
  // the torch points along the arm (hand away from the head), tipped up
  let q = new THREE.Quaternion();
  let tip = v(0, 2.5, zAt(f));
  if (hand && head) {
    const d = hand.clone().sub(head).add(v(0, 0.35, 0)).normalize();
    q = new THREE.Quaternion().setFromUnitVectors(v(0, 1, 0), d);
    tip = hand.clone().add(d.clone().multiplyScalar(0.42));
  }
  // the fireball: from the torch's tip up and over into the bowl
  const u = seg(f, AIM + 1, IGNITE);
  const ball = (k: number) => {
    const p = tip.clone().lerp(BOWL, k);
    p.y += 1.3 * Math.sin(Math.PI * k);
    return p;
  };
  return (
    <>
      {hand && (
        <group position={hand} quaternion={q}>
          <Torch f={f} lean={0.9 * pace} />
        </group>
      )}
      {u > 0 && u < 1 && (
        <>
          {[0.1, 0.2, 0.3].map((k, i) => (
            <mesh key={i} position={ball(Math.max(0, E.inOut(u) - k * 0.3))} scale={0.14 - i * 0.03} material={glow('#FF8A2A', 3 - i * 0.6)} geometry={geo('tb-ball', () => new THREE.SphereGeometry(1, 16, 12))} />
          ))}
          <mesh position={ball(E.inOut(u))} scale={0.1} material={glow('#FFF0C0', 4.5)} geometry={geo('tb-ball', () => new THREE.SphereGeometry(1, 16, 12))} />
          <pointLight position={ball(E.inOut(u))} color="#FF9A3A" intensity={6} distance={5} decay={2} />
          <Halo p={ball(E.inOut(u))} s={1.0} c="#FFB060" i={0.6} id="tbBallHalo" />
        </>
      )}
      <Cauldron f={f} />
      <Streaks f={f} />
      <Puffs f={f} puffs={DUST} tint={[1.05, 0.96, 0.86]} />
      <Puffs f={f} puffs={EMBERS} tint={[3.2, 1.6, 0.5]} additive />
      {[[IGNITE + 6, [CAUL.x - 1.8, 4.4, CAUL.z - 4], [1, 0.75, 0.3]], [IGNITE + 12, [CAUL.x + 2.2, 4.9, CAUL.z - 6], [0.6, 0.5, 1]], [IGNITE + 19, [CAUL.x + 0.2, 5.4, CAUL.z - 8], [1, 0.4, 0.5]]].map(([f0, at, c], i) =>
        f >= (f0 as number) ? <Firework key={i} f={f} f0={f0 as number} at={at as [number, number, number]} color={c as [number, number, number]} r={2.6} seed={60 + i} /> : null,
      )}
      {f >= IGNITE + 6 && <Confetti f={f} f0={IGNITE + 6} at={[0, 3.4, STOP_Z - 0.4]} n={90} spread={2.2} up={1.2} seed={9} />}
    </>
  );
};

// ---------------------------------------------------------------- the stadium at golden hour
const HILLS: [number, number, number, number, string][] = [[-12, -34, 10, 3.0, '#7FA85A'], [10, -36, 12, 3.4, '#76A054'], [0, -44, 18, 4.6, '#6C964E']];
const CLOUDS = clouds(14, 9, -40, 34);
const TREES = (() => {
  const r = rng(6);
  const out: { p: [number, number, number]; s: number; c: string }[] = [];
  for (let z = -30; z < 10; z += 3 + r() * 2) {
    for (const side of [-1, 1]) {
      if (r() < 0.3) continue;
      out.push({ p: [side * (9 + r() * 5), 0, z + r()], s: 1.2 + r() * 0.8, c: ['#5E9A48', '#6AA24E', '#54903F'][Math.floor(r() * 3)] });
    }
  }
  return out;
})();

/** tiered stands along the far side, with a row of flags along the top */
const Stands: React.FC<{ f: number }> = ({ f }) => {
  const seats = ['#3550B8', '#5C7CF0', '#3550B8'];
  return (
    <group position={[-6.4, 0, -6]}>
      {[0, 1, 2, 3].map((i) => (
        <Box key={i} p={[-i * 0.7, 0.2 + i * 0.3, 0]} s={[0.7, 0.4 + i * 0.6, 26]} c={i % 2 ? '#CFC6B6' : '#BDB3A2'} r={0.03} />
      ))}
      {[0, 1, 2, 3].map((i) => (
        <Box key={`s${i}`} p={[-i * 0.7 + 0.1, 0.45 + i * 0.6, 0]} s={[0.4, 0.12, 25.4]} c={seats[i % 3]} r={0.03} />
      ))}
      {Array.from({ length: 9 }, (_, i) => (
        <group key={i} position={[-2.6, 2.3, -12 + i * 3]}>
          <Cyl p={[0, 0.8, 0]} r={0.025} h={1.6} c="#E9E4DA" />
          <mesh position={[0, 1.4, 0.25]} rotation={[0, Math.PI / 2 + 0.2 * Math.sin(f * 0.2 + i), 0]} material={plain(i % 2 ? BLUE : '#FFD064', { roughness: 0.6, side: THREE.DoubleSide })} geometry={geo('tb-flag', () => new THREE.PlaneGeometry(0.5, 0.32))} />
        </group>
      ))}
    </group>
  );
};

const Set: React.FC<{ f: number }> = ({ f }) => (
  <>
    <SunnyDay span={15} sun={[6, 4.2, -8]} sunC="#FFC27A" sunI={3.0} sky={['#5B7FC8', '#F2B27A', '#FFD9A8']} fog={['#F3C99A', 22, 64]} hemi={['#FFD8B0', '#6A6A40', 0.95]} back={['#FFB070', 1.0]} />
    <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.01, -10]} material={grassMat(26, 'tb-grass', '#76A84E')} receiveShadow geometry={geo('tb-ground', () => new THREE.PlaneGeometry(90, 90))} />
    <Hills hills={HILLS} />
    <Clouds f={f} list={CLOUDS} c="#FFD9B8" i={0.85} />
    <Track z0={-30} z1={24} width={6.1} lanes={5} color="#C4583E" />
    {TREES.map((tr, i) => (
      <ParkTree key={i} p={tr.p} s={tr.s} c={tr.c} />
    ))}
    <Stands f={f} />
    <Sign p={[3.8, 0.42, zAt(26) + 0.6]} rot={[0, -Math.PI / 2 + 0.4, 0]} w={0.9} h={0.42} text="1 MI" bg="#FFFFFF" fg={BLUE_D} depth={0.04} />
    <Sign p={[3.8, 0.42, zAt(60) + 0.6]} rot={[0, -Math.PI / 2 + 0.4, 0]} w={0.9} h={0.42} text="2 MI" bg="#FFFFFF" fg={BLUE_D} depth={0.04} />
    {/* the low sun */}
    <mesh position={[22, 7, 44]} material={glow('#FFE2A8', 2.4)} geometry={geo('tb-sunDisc', () => new THREE.CircleGeometry(2.0, 32))} />
  </>
);

const TZ: [number, number][] = [0, 12, 24, 36, 44, 52, 60, 68, 76, 84, 92, 100, 135].map((f) => [f, zAt(Math.min(f, 90)) + 0.15]);

export const torch: ClipDef<Props> = {
  id: 'run-3-3d',
  set: 'custom',
  Set,
  envAt: [0, 1.4, 2],
  remap: makeRemap(),
  character: 'blender',
  camera: camDef(
    {
      az: [[0, 58], [36, 56], [50, 52], [70, 48], [82, 42], [92, 30], [135, 26]],
      y: [[0, 1.7], [60, 1.7], [84, 1.65], [96, 2.0], [135, 2.1]],
      dist: [[0, 5.0], [36, 5.2], [48, 6.0], [74, 5.8], [86, 5.8], [96, 7.6], [135, 7.9]],
      ty: [[0, 1.25], [84, 1.15], [96, 1.85], [135, 1.95]],
      tx: [[0, 0], [86, 0], [96, -1.0], [135, -1.0]],
      tz: TZ.map(([f, z]) => [f, f >= 96 ? z - 1.4 : z] as [number, number]),
      fov: [[0, 38], [135, 38]],
    },
    [[IGNITE, 0.6], [SKID, 0.25]],
    [IGNITE],
  ),
  state: (shot: Shot) => ({ body: runner.body(shot), props: { f: shot.f } }),
  Props: TorchProps as React.FC<{ shot: Shot; props: Props; rig?: RigView; cast?: CastView[] }>,
  words: [
    { f: TURBO, text: 'ZOOOM!', x: 300, y: 560, size: 160, rot: -12, color: '#FFD064', dur: 28 },
    { f: IGNITE, text: 'FWOOSH!', x: 600, y: 420, size: 170, rot: -8, color: '#FFB347', dur: 28 },
  ],
  shorts: true,
  cardLift: 0.12,
  card: { kind: 'ribbon', title: 'TORCH BEARER', start: CARD, color: BLUE, dark: BLUE_D, pts: '+1.5' },
  fx: fxHits([[IGNITE, 0.6], [SKID, 0.25]], { bloom: 0.8 }),
};
