import React from 'react';
import * as THREE from 'three';
import { RigView } from '../blender/rig';
import { E, clamp, rng, seg } from '../kit/math';
import { ArmPose, blendArm, v } from '../kit/moves';
import { BodySpec, EXPR, FootSpec, faceTimeline, makeRemap } from '../kit/rig';
import { CastView, ClipDef, Shot } from '../kit/stage';
import { Box, Sign, Sky, bodyOf, camDef, fxHits, mat, stance, walk } from './kit';
import { FONTS, Glitter, Halo, Snowfall, bark, geo, metric, once, picture, snowMaps, snowSoft, surface } from './look';
import { Spruce } from './suburb';
import { Beanie, OnHead } from './wear';

// joke-nomap-3d · No Map. A bright, cold morning on a mountain trail: a
// trodden path through deep snow, spruces, white peaks, a trail sign with two
// boards that both say THIS WAY, and a snowman by the path. Dylan strolls past
// the snowman with Connor a step behind, both nose-down in a paper trail map
// (lap 1, 0-44), then past it again from the same side (lap 2, 46-92), then a
// third time (95-130), and they stop either side of it. The snowman has watched
// every lap and frowns at 112. Each holds his map in one hand and points the
// other way (138); "?" "?" (142/145). Card at 166; the clip runs 210 frames.

export const NOMAP_FRAMES = 210;
const POINT = 138;
const FROWN = 112;
const Q1 = 142;
const Q2 = 145;
const CARD = 166;

Object.assign(EXPR, {
  lost: { lid: 0.02, lidLow: 0.04, lidTilt: -0.22, browY: 0.03, browAng: -0.36, mouth: 'o', mouthScale: 0.72, blush: 0.12 },
  unsure: { lid: 0.1, lidLow: 0.12, lidTilt: -0.18, browY: 0.02, browAng: -0.26, mouth: 'grit', mouthScale: 0.8, blush: 0.15 },
});

// ---------------------------------------------------------------- the trail and the laps
const A: [number, number] = [-2.8, -0.35]; // where each lap comes in (out of shot, back left)
const B: [number, number] = [2.6, 2.35]; // where it leaves (out of shot, front right)
const DYLAN_STOP: [number, number] = [0.78, 1.12];
const CONNOR_STOP: [number, number] = [-0.74, 0.86];
const STEP = 7;
type Lap = { t0: number; t1: number; to: [number, number] };
const DYLAN_LAPS: Lap[] = [
  { t0: -4, t1: 44, to: B },
  { t0: 46, t1: 92, to: B },
  { t0: 95, t1: 130, to: DYLAN_STOP },
];
const CONNOR_LAPS: Lap[] = [
  { t0: 2, t1: 52, to: B },
  { t0: 54, t1: 100, to: B },
  { t0: 103, t1: 133, to: CONNOR_STOP },
];
const lapOf = (laps: Lap[], t: number) => {
  let l = laps[0];
  for (const x of laps) if (x.t0 <= t) l = x;
  return l;
};
const stepAt = (laps: Lap[], t: number) => {
  const l = lapOf(laps, t);
  return walk(t, { t0: l.t0, t1: l.t1, from: A, to: l.to, step: STEP, lift: 0.085, width: 0.12 });
};

/** a turn on the spot: the feet step round from where the walk left them to a square stance facing `yaw` */
const turnFeet = (from: { L: FootSpec; R: FootSpec }, to: { L: FootSpec; R: FootSpec }, k: number): { L: FootSpec; R: FootSpec } => {
  const one = (a: FootSpec, b: FootSpec, k0: number): FootSpec => {
    const u = E.sine(clamp((k - k0) / 0.6));
    const at = a.at.clone().lerp(b.at, u);
    at.y += Math.sin(Math.PI * u) * 0.05;
    return { at, yaw: a.yaw + (b.yaw - a.yaw) * u, pitch: 0 };
  };
  return { L: one(from.L, to.L, 0), R: one(from.R, to.R, 0.4) };
};

// pointing out to the side, and the other hand open, palm up: "that way?"
const reading: ArmPose = { at: [0.24, 0.3, 0.4], axis: [1, 0, 0.2], pole: [1, -0.6, -0.2], shape: 'grip', palm: [-0.6, 0.6, 0.3] };
const mapHand: ArmPose = { at: [0.24, 0.24, 0.4], axis: [1, 0, 0.2], pole: [1, -0.6, -0.2], shape: 'grip', palm: [-0.6, 0.6, 0.3] };
const pointOut: ArmPose = { at: [0.74, 0.46, 0.22], axis: [0.9, 0.2, 0.2], pole: [0.2, -1, -0.4], shape: 'point' };

const hiker = (who: 'dylan' | 'connor', t: number): BodySpec => {
  const laps = who === 'dylan' ? DYLAN_LAPS : CONNOR_LAPS;
  const stop = who === 'dylan' ? DYLAN_STOP : CONNOR_STOP;
  const last = laps[2];
  const w = stepAt(laps, t);
  // the map held open in both hands, bobbing a touch with each step
  const bob = 0.012 * Math.sin(w.phase * Math.PI * 2) * w.speed;
  const hold = { ...reading, at: [reading.at[0], reading.at[1] + bob, reading.at[2]] as [number, number, number] };
  const face = who === 'dylan'
    ? faceTimeline([[0, 'cocky'], [54, 'focus'], [100, 'unsure'], [POINT, 'lost']], { blinks: [24, 70, 118, 152] })(t)
    : faceTimeline([[0, 'happy'], [60, 'focus'], [106, 'unsure'], [POINT, 'lost']], { blinks: [18, 64, 128, 158] })(t);
  // strolling: eyes on the map, a glance up at the snowman as they pass it
  if (t < last.t1) {
    const pass = Math.max(0, 1 - Math.abs(w.ground.x + 0.1) / 1.2);
    const up = pass * (t > 45 ? 1 : 0.6);
    const glance = (who === 'dylan' ? -0.5 : -0.35) * up;
    return bodyOf({ pelvis: w.pelvis, torso: [0.06 * w.speed, w.yaw, 0], armL: hold, armR: hold, feet: w.feet, head: [0.3 * (1 - up), glance, 0], face });
  }
  // stopped: turn to face us, look at each other, then point opposite ways
  const yaw0 = w.yaw;
  const face0 = who === 'dylan' ? -0.25 : 0.25; // a little toward the snowman
  const k = E.sine(seg(t, last.t1, last.t1 + 6));
  const yaw = yaw0 + (face0 - yaw0) * k;
  const square = stance(stop[0], stop[1], face0, 0.15);
  const feet = turnFeet(w.feet, square, seg(t, last.t1, last.t1 + 6));
  const pt = E.out(seg(t, POINT - 3, POINT + 2));
  const side = who === 'dylan' ? 1 : -1; // Dylan points to his left (our right), Connor to his right (our left)
  // the map hand keeps it; the other lets go and points
  const settle = reading;
  const out = blendArm(settle, pointOut, pt);
  const open = blendArm(settle, mapHand, pt);
  const armL = side > 0 ? out : open;
  const armR = side > 0 ? open : out;
  // heads: at each other first (88), then the way they point (92), a shrug bob
  const atEach = who === 'dylan' ? -0.55 : 0.55;
  const headYaw = t < POINT - 2 ? atEach * E.sine(seg(t, last.t1, last.t1 + 5)) : atEach + (side * 0.75 - atEach) * pt;
  const shrug = 0.1 + 0.35 * Math.sin(Math.PI * seg(t, Q1 - 2, Q1 + 10));
  const pelvis = v(stop[0], w.pelvis.y, stop[1]).lerp(w.pelvis, 1 - k);
  pelvis.x = w.pelvis.x + (stop[0] - w.pelvis.x) * k;
  pelvis.z = w.pelvis.z + (stop[1] - w.pelvis.z) * k;
  return bodyOf({ pelvis, torso: [0.03, yaw + side * 0.18 * pt, -side * 0.04 * pt], armL, armR, feet, head: [-0.08 * pt, headYaw, side * 0.1 * pt], face, shrug });
};

// ---------------------------------------------------------------- the snowman: watches every lap, then frowns
const where = (laps: Lap[], t: number) => stepAt(laps, t).ground;
const snowmanLook = (t: number) => {
  // follow whoever is nearest the middle of the shot, then stare at us after the point
  const d = where(DYLAN_LAPS, t);
  const c = where(CONNOR_LAPS, t);
  const g = Math.abs(d.x) < Math.abs(c.x) + 0.6 ? d : c;
  const yaw = clamp(Math.atan2(g.x - 0, g.z - 0), -1.0, 1.0);
  return t > POINT + 4 ? yaw * (1 - E.sine(seg(t, POINT + 4, POINT + 10))) : yaw;
};
const SNOWMAN = v(0, 0, 0);
const SnowGuy: React.FC<{ f: number }> = ({ f }) => {
  const sn = snowSoft(16);
  const coal = mat('#141418', { r: 0.55 });
  const stick = mat('#5A3A22', { r: 0.9 });
  const yaw = snowmanLook(f);
  const frown = E.out(seg(f, FROWN, FROWN + 4));
  const curve = 0.05 - 0.1 * frown; // the mouth's bend: up at the ends (smile) to down (frown)
  return (
    <group position={SNOWMAN}>
      <mesh position={[0, 0.42, 0]} material={sn} castShadow receiveShadow>
        <sphereGeometry args={[0.48, 32, 20]} />
      </mesh>
      <mesh position={[0, 1.08, 0]} material={sn} castShadow receiveShadow>
        <sphereGeometry args={[0.34, 28, 18]} />
      </mesh>
      {[1.0, 1.15, 1.3].map((y, i) => (
        <mesh key={i} position={[0, y - 0.02, 0.33 - 0.02 * i]} material={coal}>
          <sphereGeometry args={[0.03, 10, 8]} />
        </mesh>
      ))}
      {/* stick arms, one up a little in a wave that drops when he frowns */}
      {[-1, 1].map((s) => (
        <group key={s} position={[s * 0.3, 1.14, 0]} rotation={[0, 0, s * (s > 0 ? 0.55 - 0.5 * frown : 0.25)]}>
          <mesh position={[s * 0.32, 0, 0]} rotation={[0, 0, Math.PI / 2]} material={stick} castShadow>
            <cylinderGeometry args={[0.014, 0.022, 0.66, 6]} />
          </mesh>
          <mesh position={[s * 0.52, 0.06, 0]} rotation={[0, 0, s * -0.6]} material={stick}>
            <cylinderGeometry args={[0.008, 0.012, 0.18, 5]} />
          </mesh>
        </group>
      ))}
      {/* the head turns to watch them go round */}
      <group position={[0, 1.62, 0]} rotation={[0, yaw, 0]}>
        <mesh material={sn} castShadow receiveShadow>
          <sphereGeometry args={[0.25, 28, 18]} />
        </mesh>
        {[-1, 1].map((s) => (
          <mesh key={s} position={[s * 0.085, 0.06, 0.225]} material={coal}>
            <sphereGeometry args={[0.026, 10, 8]} />
          </mesh>
        ))}
        {/* stick brows, flat, then down into a scowl */}
        {[-1, 1].map((s) => (
          <mesh key={s} position={[s * 0.085, 0.13 - 0.015 * frown, 0.215]} rotation={[0, 0, Math.PI / 2 + s * 0.42 * frown]} material={stick} scale={[1, 1, 1]}>
            <cylinderGeometry args={[0.009, 0.009, 0.1, 5]} />
          </mesh>
        ))}
        <mesh position={[0, 0.0, 0.25]} rotation={[Math.PI / 2, 0, 0]} material={mat('#E8792A', { r: 0.55 })} castShadow>
          <coneGeometry args={[0.03, 0.2, 12]} />
        </mesh>
        {[-2, -1, 0, 1, 2].map((i) => {
          const x = i * 0.04;
          const y = -0.09 + curve * (i * i) / 4 - curve * 0.5;
          const z = Math.sqrt(Math.max(0, 0.25 * 0.25 - x * x - y * y)) - 0.004;
          return (
            <mesh key={i} position={[x, y, z]} material={coal}>
              <sphereGeometry args={[0.017, 8, 6]} />
            </mesh>
          );
        })}
        {/* a knit hat */}
        <group position={[0, 0.13, -0.01]} rotation={[-0.12, 0, 0.08]}>
          <group scale={1.9}>
            <Beanie c="#E14A3B" dark="#A82E24" />
          </group>
        </group>
      </group>
      {/* the scarf */}
      <mesh position={[0, 1.38, 0]} rotation={[Math.PI / 2, 0, 0]} material={mat('#2F66E6', { r: 0.95 })} castShadow>
        <torusGeometry args={[0.24, 0.05, 10, 28]} />
      </mesh>
      <mesh position={[0.14, 1.22, 0.2]} rotation={[0.3, 0, 0.25]} material={mat('#2F66E6', { r: 0.95 })} castShadow>
        <boxGeometry args={[0.1, 0.3, 0.035]} />
      </mesh>
    </group>
  );
};

// ---------------------------------------------------------------- a trail sign: two boards, both THIS WAY
const TrailSign: React.FC<{ p: [number, number, number]; yaw: number }> = ({ p, yaw }) => {
  const wood = surface('nm-wood', bark(73), { bumpScale: 0.8, color: '#C9A27A' });
  return (
    <group position={p} rotation={[0, yaw, 0]}>
      <mesh position={[0, 1.0, 0]} material={wood} castShadow receiveShadow>
        <cylinderGeometry args={[0.055, 0.065, 2.0, 10]} />
      </mesh>
      {[
        [1.6, 1, 0.08],
        [1.28, -1, -0.1],
      ].map(([y, s, tilt], i) => (
        <group key={i} position={[s * 0.42, y, 0.07]} rotation={[0, 0, tilt]}>
          <Box s={[0.84, 0.22, 0.04]} c="#7A4E2E" r={0.01} />
          <mesh position={[s * 0.48, 0, 0]} rotation={[0, 0, -s * Math.PI / 2]} material={mat('#7A4E2E', { r: 0.8 })} castShadow>
            <cylinderGeometry args={[0, 0.11, 0.14, 3]} />
          </mesh>
          <Sign p={[0, 0, 0.022]} w={0.76} h={0.17} text="THIS WAY" bg="#7A4E2E" fg="#FFF3DC" depth={0} border={null} />
          <mesh position={[0, 0.125, 0]} scale={[1, 0.3, 0.5]} material={snowSoft(17)}>
            <sphereGeometry args={[0.42, 16, 6, 0, Math.PI * 2, 0, Math.PI / 2]} />
          </mesh>
        </group>
      ))}
      <mesh position={[0, 2.02, 0]} scale={[1, 0.5, 1]} material={snowSoft(17)}>
        <sphereGeometry args={[0.08, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2]} />
      </mesh>
    </group>
  );
};

// ---------------------------------------------------------------- the peaks
const mountainGeo = (r: number, h: number, seed: number, snowLine: number) =>
  geo(`nm-peak|${r}|${h}|${seed}`, () => {
    const g = new THREE.ConeGeometry(r, h, 56, 14, true).toNonIndexed();
    const p = g.attributes.position;
    const rand = rng(seed);
    const ph = [rand() * 6, rand() * 6, rand() * 6];
    const col: number[] = [];
    const rock = new THREE.Color('#5E6676');
    const rock2 = new THREE.Color('#7C8496');
    const snow = new THREE.Color('#F4F8FF');
    const shade = new THREE.Color('#C8D4E8');
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i);
      const y = p.getY(i);
      const z = p.getZ(i);
      const a = Math.atan2(z, x);
      const u = (y + h / 2) / h; // 0 at the foot, 1 at the top
      const ridge = 0.16 * Math.sin(a * 3 + ph[0]) + 0.09 * Math.sin(a * 7 + ph[1]) + 0.05 * Math.sin(a * 13 + ph[2]);
      const k = 1 + ridge * (0.3 + u);
      const top = u > 0.995 ? 1 : 1;
      p.setXYZ(i, x * k * top, y + h * 0.05 * Math.sin(a * 5 + ph[1]) * (1 - u), z * k * top);
      const line = snowLine + 0.1 * Math.sin(a * 6 + ph[2]) + 0.06 * Math.sin(a * 17);
      const c = u > line ? (Math.sin(a * 9 + ph[0]) > 0.3 ? shade : snow) : rand() > 0.5 ? rock : rock2;
      col.push(c.r, c.g, c.b);
    }
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    g.computeVertexNormals();
    return g;
  });
export const Peak: React.FC<{ p: [number, number, number]; r: number; h: number; seed: number; snow?: number }> = ({ p, r, h, seed, snow = 0.42 }) => (
  <mesh position={[p[0], p[1] + h / 2 - 0.5, p[2]]} geometry={mountainGeo(r, h, seed, snow)} material={once('nm-peakM', () => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, flatShading: true }))} />
);

const SUN = new THREE.Vector3(-0.5, 0.55, 0.67).normalize();
const PATH_DIR = (() => {
  const d = v(B[0] - A[0], 0, B[1] - A[1]);
  return d.normalize();
})();
const PATH_YAW = Math.atan2(PATH_DIR.x, PATH_DIR.z);

/** low lumps of snow on both sides of the trail, broken up so they never read as one long roll */
const DRIFTS: [number, number, number, number, number, number][] = (() => {
  const r = rng(29);
  const out: [number, number, number, number, number, number][] = [];
  const dx = B[0] - A[0];
  const dz = B[1] - A[1];
  const len = Math.hypot(dx, dz);
  for (let i = 0; i < 44; i++) {
    const s = i % 2 ? 1 : -1;
    const u = -1.0 + (i / 44) * 3.2 + r() * 0.06;
    const side = 0.78 + r() * 0.35;
    const x = A[0] + dx * u - (dz / len) * s * side;
    const z = A[1] + dz * u + (dx / len) * s * side;
    if (Math.hypot(x, z) < 0.85 || Math.hypot(x + 1.9, z - 1.5) < 0.9) continue; // clear of the snowman and the log
    out.push([x, z, 0.3 + r() * 0.45, 0.06 + r() * 0.1, 0.35 + r() * 0.6, PATH_YAW + (r() - 0.5) * 0.8]);
  }
  return out;
})();

const Set: React.FC<{ f: number }> = ({ f }) => {
  const snow = surface('nm-snowField', snowMaps(11), { bumpScale: 0.9 });
  const trod = surface('nm-trod', snowMaps(19), { bumpScale: 1.4, color: '#C4CEDC' });
  const r = rng(5);
  const pines: [number, number, number][] = [];
  // a stand of spruces behind, thinning toward the sides; a few big ones near us at the edges
  for (let i = 0; i < 34; i++) {
    const x = -14 + r() * 28;
    const z = -4 - r() * 14;
    if (Math.abs(x - 1.2) < 1.3 && z > -6) continue; // keep the sign clear
    pines.push([x, z, 1.4 + r() * 1.6 + (-z - 4) * 0.06]);
  }
  for (const [x, z, s] of [[-4.3, 1.4, 1.9], [4.7, -1.4, 2.1], [-4.6, -2.2, 2.4], [4.4, 3.4, 1.6], [-2.6, -3.2, 1.7], [2.9, -3.6, 1.8]] as [number, number, number][]) pines.push([x, z, s]);
  return (
    <>
      <color attach="background" args={['#BFD9F2']} />
      <fog attach="fog" args={['#D2E2F2', 22, 78]} />
      <Sky top="#3F86D8" mid="#A9CCEE" low="#DDEBF8" />
      <Halo p={SUN.clone().multiplyScalar(36)} s={14} c="#FFE6C0" i={0.45} id="nm-sun" />
      <directionalLight position={SUN.clone().multiplyScalar(16).add(v(0, 0, 0.6))} target-position={[0, 0.6, 0.6]} color="#FFEBD0" intensity={4.0} castShadow shadow-mapSize={[4096, 4096]} shadow-bias={-0.0004} shadow-normalBias={0.04} shadow-radius={3}>
        <orthographicCamera attach="shadow-camera" args={[-7, 7, 7, -7, 1, 40]} />
      </directionalLight>
      <hemisphereLight args={['#A4C4EE', '#E8F0FA', 0.8]} />
      <directionalLight position={[6, 4, -10]} color="#B8CCFF" intensity={0.8} />
      <directionalLight position={[2, 1.2, 9]} color="#F4F2FF" intensity={0.4} />
      {/* deep snow everywhere, and the trodden trail through it (walked round more than once) */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, -10]} geometry={geo('nm-field', () => metric(new THREE.PlaneGeometry(120, 90), 2.4))} material={snow} receiveShadow />
      <mesh rotation={[-Math.PI / 2, 0, -PATH_YAW + Math.PI]} position={[(A[0] + B[0]) / 2, 0.012, (A[1] + B[1]) / 2]} geometry={geo('nm-trail', () => metric(new THREE.PlaneGeometry(1.25, 34), 1.4))} material={trod} receiveShadow />
      {/* lumpy drifts along the trail's edges, where the snow was kicked aside */}
      {DRIFTS.map(([x, z, sx, sy, sz, yaw], i) => (
        <mesh key={i} position={[x, 0, z]} rotation={[0, yaw, 0]} scale={[sx, sy, sz]} material={snowSoft(18)} receiveShadow castShadow>
          <sphereGeometry args={[1, 20, 8, 0, Math.PI * 2, 0, Math.PI / 2]} />
        </mesh>
      ))}
      <Glitter f={f} n={1400} area={[-6, 6, -6, 5]} seed={52} tint={[8, 7.8, 7.4]} size={0.015} rate={0.3} />
      <SnowGuy f={f} />
      <TrailSign p={[1.45, 0, -0.9]} yaw={-0.25} />
      {pines.map(([x, z, s], i) => (
        <Spruce key={i} p={[x, 0, z]} s={s} rot={i * 0.9} />
      ))}
      {/* far: a white ridge of peaks, and rolling snowfields before it */}
      <Peak p={[-26, 0, -62]} r={20} h={26} seed={3} />
      <Peak p={[-4, 0, -68]} r={24} h={34} seed={7} snow={0.36} />
      <Peak p={[20, 0, -60]} r={18} h={24} seed={11} />
      <Peak p={[40, 0, -66]} r={20} h={22} seed={13} snow={0.48} />
      <Peak p={[-46, 0, -58]} r={18} h={20} seed={17} snow={0.5} />
      {[[-18, -34, 22, 5, 10], [10, -36, 26, 6, 10], [34, -32, 18, 4, 9]].map(([x, z, sx, sy, sz], i) => (
        <mesh key={i} position={[x, -0.3, z]} scale={[sx, sy, sz]} material={snowSoft(21)} receiveShadow>
          <sphereGeometry args={[1, 40, 12, 0, Math.PI * 2, 0, Math.PI / 2]} />
        </mesh>
      ))}
      {/* a stray log by the trail with a cap of snow */}
      <group position={[-1.9, 0.12, 1.5]} rotation={[0, 0.6, Math.PI / 2]}>
        <mesh material={surface('nm-log', bark(74), { bumpScale: 1 })} castShadow receiveShadow>
          <cylinderGeometry args={[0.14, 0.16, 1.5, 14]} />
        </mesh>
      </group>
      <Snowfall f={f} n={600} min={[-5, 0, -4]} size={[10, 5, 9]} fall={0.16} flake={[0.007, 0.015]} tint={[1.35, 1.36, 1.42]} alpha={0.8} wind={[0.12, 0.03]} seed={57} />
    </>
  );
};

// ---------------------------------------------------------------- the paper maps
const mapTex = () =>
  picture('nomap-map', 768, 512, (c, w, h, r) => {
    c.fillStyle = '#F3E9CF';
    c.fillRect(0, 0, w, h);
    // woods, a lake, contour lines
    c.fillStyle = '#B9D79A';
    for (let i = 0; i < 9; i++) {
      c.beginPath();
      c.ellipse(r() * w, r() * h, 50 + r() * 90, 30 + r() * 60, r() * 3, 0, Math.PI * 2);
      c.fill();
    }
    c.fillStyle = '#9FCBE8';
    c.beginPath();
    c.ellipse(w * 0.78, h * 0.28, 80, 46, 0.4, 0, Math.PI * 2);
    c.fill();
    c.strokeStyle = 'rgba(150,110,60,0.35)';
    c.lineWidth = 2;
    for (let i = 1; i < 6; i++) {
      c.beginPath();
      c.ellipse(w * 0.3, h * 0.62, 30 * i, 20 * i, 0.2, 0, Math.PI * 2);
      c.stroke();
    }
    // the trail: a red dashed loop that comes back to where it started
    c.strokeStyle = '#D7263D';
    c.lineWidth = 9;
    c.setLineDash([22, 14]);
    c.beginPath();
    c.ellipse(w * 0.5, h * 0.52, w * 0.3, h * 0.3, 0, 0, Math.PI * 2);
    c.stroke();
    c.setLineDash([]);
    c.fillStyle = '#D7263D';
    c.font = `64px ${FONTS.title}`;
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText('?', w * 0.5, h * 0.52);
    c.fillText('X', w * 0.2, h * 0.52);
    // fold lines
    c.strokeStyle = 'rgba(120,90,50,0.35)';
    c.lineWidth = 3;
    for (const x of [w / 3, (2 * w) / 3]) {
      c.beginPath();
      c.moveTo(x, 0);
      c.lineTo(x, h);
      c.stroke();
    }
    c.beginPath();
    c.moveTo(0, h / 2);
    c.lineTo(w, h / 2);
    c.stroke();
  });
const coverTex = () =>
  picture('nomap-cover', 768, 512, (c, w, h) => {
    c.fillStyle = '#E9DDBE';
    c.fillRect(0, 0, w, h);
    // seen from the back, so drawn mirrored
    c.translate(w, 0);
    c.scale(-1, 1);
    c.fillStyle = '#1FA3A0';
    c.fillRect(w / 3 + 14, 30, w / 3 - 28, h - 60);
    c.fillStyle = '#FFFFFF';
    c.font = `58px ${FONTS.title}`;
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText('TRAIL', w / 2, h * 0.4);
    c.fillText('MAP', w / 2, h * 0.56);
    c.fillStyle = 'rgba(80,60,30,0.5)';
    c.font = `26px ${FONTS.title}`;
    c.fillText('MT. WINTER', w / 2, h * 0.72);
    c.strokeStyle = 'rgba(120,90,50,0.35)';
    c.lineWidth = 3;
    for (const x of [w / 3, (2 * w) / 3]) {
      c.beginPath();
      c.moveTo(x, 0);
      c.lineTo(x, h);
      c.stroke();
    }
  });
const MAP_W = 0.46;
const MAP_H = 0.31;
/** a map folded in three, the panels angled like an accordion */
const mapGeo = () =>
  geo('nomapPaper', () => {
    const g = new THREE.PlaneGeometry(MAP_W, MAP_H, 3, 2);
    const p = g.getAttribute('position');
    for (let i = 0; i < p.count; i++) {
      const col = Math.round((p.getX(i) / MAP_W + 0.5) * 3);
      p.setZ(i, col === 1 ? 0.02 : col === 2 ? -0.004 : 0);
    }
    g.computeVertexNormals();
    return g;
  });
const UPV = new THREE.Vector3(0, 1, 0);
/** where the map sits: between both hands while he reads, then in one hand, half-folded, once he points */
const PaperMap: React.FC<{ who: 'dylan' | 'connor'; f: number; rig?: RigView }> = ({ who, f, rig }) => {
  const sL = rig?.sockets.L;
  const sR = rig?.sockets.R;
  if (!sL || !sR) return null;
  const front = once('nomapMapMat', () => new THREE.MeshStandardMaterial({ map: mapTex(), roughness: 0.9, side: THREE.FrontSide }));
  const back = once('nomapCoverMat', () => new THREE.MeshStandardMaterial({ map: coverTex(), roughness: 0.9, side: THREE.BackSide }));
  const yaw = hiker(who, f).torso[1];
  const fwd = new THREE.Vector3(Math.sin(yaw), 0, Math.cos(yaw));
  const xAxis = new THREE.Vector3().crossVectors(UPV, fwd).normalize();
  const one = E.out(seg(f, POINT - 3, POINT + 2));
  // Dylan points with his left hand and keeps the map in his right; Connor the other way round
  const keep = who === 'dylan' ? sR : sL;
  const both = sL.pos.clone().add(sR.pos).multiplyScalar(0.5);
  const centre = both.lerp(keep.pos.clone().add(xAxis.clone().multiplyScalar(who === 'dylan' ? 0.07 : -0.07)), one).add(v(0, 0.03 + 0.02 * one, 0));
  // tilted back toward his face as he reads; more upright in one hand
  const a = 0.75 - 0.35 * one;
  const n = fwd.clone().multiplyScalar(-Math.cos(a)).add(UPV.clone().multiplyScalar(Math.sin(a))).normalize();
  const y = new THREE.Vector3().crossVectors(xAxis, n).normalize();
  const m = new THREE.Matrix4().makeBasis(xAxis.clone().negate(), y, n);
  const q = new THREE.Quaternion().setFromRotationMatrix(m);
  const gap = Math.min(1.25, Math.max(0.8, (sL.pos.distanceTo(sR.pos) + 0.06) / MAP_W));
  const sc: [number, number, number] = [gap * (1 - one) + 0.58 * one, 1, 1];
  const g = mapGeo();
  return (
    <group position={centre} quaternion={q} scale={sc}>
      <mesh geometry={g} material={front} castShadow receiveShadow />
      <mesh geometry={g} material={back} castShadow />
    </group>
  );
};

// ---------------------------------------------------------------- props: beanies, the question marks
type Props = { f: number };
const NoMapProps: React.FC<{ shot: Shot; props: Props; rig?: RigView; cast?: CastView[] }> = ({ shot, props: { f }, rig, cast }) => {
  const heads = [rig?.head, cast?.[0]?.rig?.head];
  return (
    <>
      <PaperMap who="dylan" f={f} rig={rig} />
      <PaperMap who="connor" f={f} rig={cast?.[0]?.rig} />
      <OnHead head={heads[0]} at={[0, 0.062, -0.02]} rot={[-0.32, 0, 0]}>
        <group scale={1.12}>
          <Beanie c="#1FA3A0" dark="#136E6C" />
        </group>
      </OnHead>
      <OnHead head={heads[1]} at={[0, 0.062, -0.02]} rot={[-0.32, 0, 0]}>
        <group scale={1.12}>
          <Beanie c="#2F66E6" dark="#1C46A8" />
        </group>
      </OnHead>
      {[Q1, Q2].map((q, i) => {
        const h = heads[i]?.pos;
        if (!h || f < q) return null;
        const s = Math.min(1.12, 1 - Math.exp(-(f - q) / 2) * Math.cos((f - q) * 0.9));
        const bob = 0.03 * Math.sin((f - q) * 0.25);
        const p = h.clone().add(v(i ? -0.1 : 0.1, 0.42 + bob, 0));
        const toCam = Math.atan2(shot.cam.pos.x - p.x, shot.cam.pos.z - p.z);
        return (
          <group key={i} position={p} rotation={[0, toCam, (i ? 1 : -1) * 0.18]} scale={s}>
            <Sign w={0.3} h={0.36} text="?" bg="#FFFFFF" fg={i ? '#2F66E6' : '#1FA3A0'} radius={120} depth={0.02} glow={0.3} />
          </group>
        );
      })}
    </>
  );
};

export const nomap: ClipDef<Props> = {
  id: 'joke-nomap-3d',
  set: 'custom',
  Set,
  envAt: [0, 1.3, 2],
  remap: makeRemap(),
  character: 'blender',
  cast: [({ t }) => hiker('connor', t)],
  camera: camDef(
    {
      az: [[0, 9], [92, 7], [135, 4], [210, 2]],
      y: [[0, 1.75], [135, 1.65], [210, 1.6]],
      dist: [[0, 7.4], [94, 7.2], [135, 6.7], [210, 6.4]],
      ty: [[0, 1.25], [210, 1.25]],
      tx: [[0, 0.05], [210, 0.05]],
      tz: [[0, 0.9], [135, 0.95], [210, 0.95]],
      fov: [[0, 46], [210, 46]],
    },
    [[FROWN, 0.25], [POINT, 0.35]],
    [],
  ),
  state: ({ t }: Shot) => ({ body: hiker('dylan', t), props: { f: t } }),
  Props: NoMapProps,
  words: [
    { f: 10, text: 'LAP 1', x: 540, y: 430, size: 130, rot: -4, color: '#FFFFFF', dur: 30 },
    { f: 58, text: 'LAP 2', x: 540, y: 430, size: 140, rot: 3, color: '#FFE45C', dur: 30 },
    { f: 106, text: 'LAP 3', x: 540, y: 430, size: 160, rot: -5, color: '#FF8A5C', dur: 34 },
  ],
  shorts: true,
  skirtStiff: 0.75,
  cardLift: 0.1,
  card: { kind: 'ribbon', title: 'NO MAP', start: CARD, pts: '3', unit: 'LAPS', caption: 'NO SIGNAL. NO IDEA.', color: '#1FA3A0', dark: '#136E6C', light: '#C9F2F0' },
  fx: fxHits([[FROWN, 0.2], [POINT, 0.3]], { bloom: 0.5, exp: 1.0 }),
};
