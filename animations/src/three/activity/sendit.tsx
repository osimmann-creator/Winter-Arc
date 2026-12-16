import React, { useMemo } from 'react';
import * as THREE from 'three';
import { RigView } from '../blender/rig';
import { E, Key, clamp, keys, lerp, noise1, rng, seg } from '../kit/math';
import { ARMS, ArmPose, blendArm, v } from '../kit/moves';
import { faceTimeline, lookAt, makeRemap } from '../kit/rig';
import { CastView, ClipDef, Shot } from '../kit/stage';
import { Box, Cyl, Sign, Sky, camDef, fxHits } from '../jokes/kit';
import { Puff, Puffs, geo, once, plain } from '../jokes/look';
import { OnHead } from '../jokes/wear';
import { Clouds, ParkTree } from './park';
import { BARS, Bicycle, Helmet, WHEEL_R, bikeMatrix, ride } from './cycle';

// bike-2-3d · Send It. Bombing down an autumn mountain road at golden hour,
// tucked low over the bars, leaves streaming past, WHEEEEE! (16). He hits
// the crest and flies, SEND IT! (40), arms out like a plane over the dip,
// lands it, STUCK IT! (58), sits up, a fist pump (68) and a point at you
// (80). Card 98. Same beats as the cartoon bike-2.
//
// He stays at the origin and the mountain rolls past under him (so the
// sun's shadows stay sharp around him).

const WHEE = 16;
const TAKE = 40;
const LAND = 58;
const PUMP = 68;
const POINT = 80;
const CARD = 98;

const BIKE_C = '#24A6AF';
const BIKE_D = '#16616B';

const SPEED: Key[] = [[0, 0.3], [TAKE - 6, 0.38, E.inOut], [LAND + 4, 0.36], [POINT, 0.24, E.inOut], [140, 0.22]];
const integrate = (k: Key[]) => {
  const out = [0];
  for (let i = 0; i < 200; i++) out.push(out[i] + keys(k, i + 0.5));
  return (t: number) => {
    const i = clamp(Math.floor(t), 0, 199);
    return lerp(out[i], out[i + 1], t - i);
  };
};
const dist = integrate(SPEED);
const ZT = dist(TAKE);
const ZL = dist(LAND);

// ---------------------------------------------------------------- the road: downhill, a crest, a dip he flies over
const BASE = -0.085;
const roadY = (z: number) => {
  const crest = 0.75 * Math.exp(-(((z - ZT + 0.4) / 2.6) ** 2));
  const dip = -0.75 * Math.exp(-(((z - (ZT + ZL) / 2) / 2.4) ** 2));
  return BASE * z + crest + dip;
};
const slopeAt = (z: number) => (roadY(z + 0.05) - roadY(z - 0.05)) / 0.1;
const H = 0.85;
/** his wheels' height: on the road, or the flight from the crest to the landing */
const rideY = (t: number) => {
  if (t <= TAKE || t >= LAND) return roadY(dist(t));
  const u = (t - TAKE) / (LAND - TAKE);
  return lerp(roadY(ZT), roadY(ZL), u) + H * Math.sin(Math.PI * u) - 0.25 * u * (1 - u);
};
const pitchAt = (t: number) => {
  const vy = (rideY(t + 0.25) - rideY(t - 0.25)) / 0.5;
  const vz = keys(SPEED, t);
  const p = Math.atan(vy / vz);
  // in the air he holds the bike level-ish, then noses it down to meet the landing
  if (t > TAKE && t < LAND) return lerp(p, -0.12, 0.45);
  return p;
};
const squash = (t: number) => 0.09 * Math.sin(Math.PI * seg(t, LAND, LAND + 7));

const frameAt = (t: number) => {
  const y = rideY(t) - squash(t) * 0.4;
  const g = v(0, y, 0);
  const roll = 0.04 * Math.sin(t * 0.12) * (1 - seg(t, TAKE - 4, TAKE));
  return { m: bikeMatrix(g, pitchAt(t), roll), upright: bikeMatrix(g, pitchAt(t), 0), y };
};

// ---------------------------------------------------------------- him
const PLANE: ArmPose = { at: [0.92, 0.34, 0.05], axis: [1, 0, 0], pole: [0, -1, -0.3], shape: 'open', palm: [0, -1, 0] };
const POINTER: ArmPose = { at: [0.22, 0.62, 0.62], axis: [0, 0.1, 1], pole: [1, -0.6, 0], shape: 'point', palm: [-1, 0, 0] };
const face = faceTimeline(
  [[0, 'grin'], [WHEE, 'happy'], [TAKE - 2, 'pop'], [TAKE + 3, 'wow'], [LAND - 1, 'grit'], [LAND + 4, 'grin'], [PUMP - 1, 'happy'], [POINT - 1, 'cocky']],
  { blinks: [8, 30, 74, 118], wink: { t: POINT + 7, side: 'L' } },
);
const crankAt = (t: number) => {
  // coasting level in the tuck, a few easy turns after the landing
  const k = seg(t, LAND + 8, LAND + 16);
  return Math.PI / 2 + k * (t - LAND - 8) * 0.18;
};

const body = (shot: Shot) => {
  const t = shot.t;
  const { m, upright } = frameAt(t);
  const kAir = E.inOut(seg(t, TAKE, TAKE + 4)) * (1 - E.inOut(seg(t, LAND - 5, LAND - 1)));
  const grip = 1 - kAir;
  const kPump = clamp(E.back(seg(t, PUMP - 3, PUMP + 2)), 0, 1.1) * (1 - E.inOut(seg(t, POINT - 4, POINT)));
  const kPoint = E.back(seg(t, POINT - 3, POINT + 2));
  const gripR = grip * (1 - E.in(seg(t, PUMP - 4, PUMP)));
  let armR = blendArm(BARS, PLANE, kAir);
  armR = blendArm(armR, { ...ARMS.up, at: [0.38, 1.18 + 0.05 * Math.sin(seg(t, PUMP, POINT - 4) * Math.PI * 3), 0.12] }, kPump);
  armR = blendArm(armR, POINTER, kPoint);
  const armL = blendArm(BARS, PLANE, kAir);
  const tuck = 1 - E.inOut(seg(t, TAKE - 2, TAKE + 3));
  const sitUp = E.inOut(seg(t, LAND + 4, LAND + 12));
  const lean = lerp(lerp(lerp(1.02, 0.32, 1 - tuck), 0.62, E.out(seg(t, LAND - 2, LAND + 3))), 0.44, sitUp) + 0.1 * squash(t) * 4;
  const torso: [number, number, number] = [lean, 0.04 * Math.sin(t * 0.13) * tuck, 0];
  const la = lookAt(shot.cam.az, E.inOut(seg(t, PUMP - 2, PUMP + 6)));
  const head: [number, number, number] = [-0.85 * lean + 0.05 + (kAir > 0 ? -0.1 * kAir : 0), lerp(0, la.yaw, seg(t, PUMP - 2, PUMP + 6)), 0];
  const fc = face(t);
  if (t > PUMP) fc.gaze = la.gaze;
  return ride({ m, upright, th: crankAt(t), stand: 0.25 * kAir, rock: 0, torso, head, face: fc, armL, armR, grip: { L: grip, R: gripR }, lift: -squash(t) * 0.6, shrug: 0.15 + 0.2 * kAir });
};

// ---------------------------------------------------------------- the mountain, rolling past
const terrainH = (x: number, z: number) => {
  const ax = Math.abs(x);
  const edge = clamp((ax - 2.4) / 1.6);
  const n = noise1(x * 0.12 + z * 0.06, 13) * 1.3 + noise1(x * 0.35 + z * 0.3, 15) * 0.3;
  if (x > 0) return edge * ((ax - 2.4) * 0.45 + n * edge) - 0.03;
  return edge * (-(ax - 2.4) * 0.5 + n * 0.6 * edge) - 0.03;
};
const Terrain: React.FC = () => {
  const g = geo('si-terrain', () => {
    const gg = new THREE.PlaneGeometry(110, 170, 80, 130).rotateX(-Math.PI / 2).translate(0, 0, 25);
    const pos = gg.attributes.position;
    const col = new Float32Array(pos.count * 3);
    const c = new THREE.Color();
    const a = new THREE.Color('#9A8A3E');
    const b = new THREE.Color('#C49A45');
    const leafy = new THREE.Color('#B8642E');
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      pos.setY(i, roadY(z) + terrainH(x, z));
      c.copy(a).lerp(b, noise1(x * 0.25 + z * 0.2, 19) * 0.5 + 0.5).lerp(leafy, clamp(noise1(x * 0.6 + z * 0.5, 21) * 1.2 - 0.2) * 0.6);
      col.set([c.r, c.g, c.b], i * 3);
    }
    gg.setAttribute('color', new THREE.BufferAttribute(col, 3));
    gg.computeVertexNormals();
    return gg;
  });
  return <mesh geometry={g} material={plain('#FFFFFF', { vertexColors: true, roughness: 0.95, flatShading: true })} receiveShadow />;
};

const strip = (key: string, x0: number, x1: number, lift: number, dash = 0) =>
  geo(key, () => {
    const pts: number[] = [];
    const idx: number[] = [];
    let n = 0;
    for (let z = -60; z <= 110; z += 0.4) {
      if (dash && Math.floor((z + 60) / dash) % 2) continue;
      const y0 = roadY(z) + lift;
      const y1 = roadY(z + 0.4) + lift;
      pts.push(x0, y0, z, x1, y0, z, x0, y1, z + 0.4, x1, y1, z + 0.4);
      idx.push(n, n + 2, n + 1, n + 1, n + 2, n + 3);
      n += 4;
    }
    const gg = new THREE.BufferGeometry();
    gg.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
    gg.setIndex(idx);
    gg.computeVertexNormals();
    return gg;
  });
const Road: React.FC = () => (
  <>
    <mesh geometry={strip('si-road', -1.7, 1.7, 0.01)} material={plain('#55535A', { roughness: 0.9 })} receiveShadow />
    <mesh geometry={strip('si-lineL', 1.5, 1.58, 0.015)} material={plain('#F4F0E6', { roughness: 0.7 })} receiveShadow />
    <mesh geometry={strip('si-lineR', -1.58, -1.5, 0.015)} material={plain('#F4F0E6', { roughness: 0.7 })} receiveShadow />
    <mesh geometry={strip('si-mid', -0.05, 0.05, 0.015, 1.4)} material={plain('#F2C230', { roughness: 0.7 })} receiveShadow />
  </>
);

/** a steel guard rail on the valley side */
const Rail: React.FC = () => (
  <>
    {Array.from({ length: 56 }).map((_, i) => {
      const z = -50 + i * 3;
      if (Math.abs(z - (ZT + ZL) / 2) < 5) return null;
      return (
        <group key={i} position={[-2.05, roadY(z), z]}>
          <Box p={[0, 0.36, 0]} s={[0.08, 0.72, 0.08]} c="#9A9CA6" r={0.01} o={{ m: 0.6, r: 0.4 }} />
          <Box p={[0.05, 0.6, 1.5]} s={[0.03, 0.2, 3.02]} c="#C9CBD4" r={0.01} o={{ m: 0.75, r: 0.3 }} rot={[Math.atan(slopeAt(z + 1.5)), 0, 0]} />
        </group>
      );
    })}
  </>
);

const AUTUMN = ['#E0782C', '#C9452E', '#F0B83A', '#D8602A', '#B23A2A', '#E8A33A'];
const TREES = (() => {
  const r = rng(41);
  const out: { x: number; z: number; s: number; c: string }[] = [];
  for (let i = 0; i < 150; i++) {
    const side = r() < 0.55 ? 1 : -1;
    // the valley side stays clear near the road: the camera swings out there
    const x = side > 0 ? 3.2 + r() * 14 : -(10 + r() * 22);
    const z = -55 + r() * 160;
    out.push({ x, z, s: 1.2 + r() * 1.4, c: AUTUMN[Math.floor(r() * AUTUMN.length)] });
  }
  return out;
})();

const RANGE = (() => {
  const r = rng(43);
  return Array.from({ length: 10 }, (_, i) => ({ x: -55 + i * 12 + (r() - 0.5) * 6, h: 12 + r() * 12, w: 10 + r() * 6, dz: r() * 10 }));
})();

export const AutumnPass: React.FC<{ f: number }> = ({ f }) => {
  const d = dist(f);
  const clouds = useMemo(() => [{ x: -16, y: 13, z: -44, s: 3.2 }, { x: 12, y: 16, z: -50, s: 4 }, { x: 28, y: 10, z: -36, s: 2.6 }], []);
  return (
    <>
      <color attach="background" args={['#F6C79A']} />
      <fog attach="fog" args={['#F2C69E', 30, 88]} />
      <Sky top="#5E7FCB" mid="#F4B98C" low="#FBE2C0" />
      {/* the low sun, warm, from behind the camera's left */}
      <directionalLight position={[-7, 5, 9]} color="#FFC07A" intensity={3.2} castShadow shadow-mapSize={[4096, 4096]} shadow-bias={-0.0003} shadow-normalBias={0.03}>
        <orthographicCamera attach="shadow-camera" args={[-12, 12, 12, -12, 0.5, 60]} />
      </directionalLight>
      <hemisphereLight args={['#FFD9B8', '#6A4A2E', 1.0]} />
      <directionalLight position={[4, 3, -8]} color="#FF9A6A" intensity={1.1} />
      {/* the far range, purple in the haze, riding along */}
      <group position={[0, roadY(d) - 12, -60]}>
        {RANGE.map((p, i) => (
          <mesh key={i} position={[p.x, p.h / 2, -p.dz]} material={plain('#8C6E9A', { roughness: 0.95, flatShading: true })} geometry={geo(`si-range${i}`, () => new THREE.ConeGeometry(p.w, p.h, 6))} />
        ))}
      </group>
      <group position={[0, roadY(d), 0]}>
        <Clouds f={f} list={clouds} c="#FFE6D0" />
      </group>
      <group position={[0, 0, -d]}>
        <Terrain />
        <Road />
        <Rail />
        {TREES.map((t, i) =>
          Math.abs(t.z - d) > 70 ? null : <ParkTree key={i} p={[t.x, roadY(t.z) + terrainH(t.x, t.z) - 0.05, t.z]} s={t.s} c={t.c} pine={i % 7 === 0} />,
        )}
        {/* a curve-warning sign before the crest */}
        <group position={[2.1, roadY(ZT - 9), ZT - 9]} rotation={[0, Math.PI, 0]}>
          <Cyl p={[0, 0.9, 0]} r={0.035} h={1.8} c="#B9BCC6" o={{ m: 0.6, r: 0.3 }} n={10} />
          <group position={[0, 1.75, -0.04]} rotation={[0, 0, Math.PI / 4]}>
            <Box s={[0.62, 0.62, 0.03]} c="#F2C230" r={0.02} />
          </group>
          <group position={[0, 1.75, -0.065]} rotation={[0, Math.PI, 0]}>
            <Sign w={0.5} h={0.3} text="!" bg="#F2C230" fg="#1E1D24" depth={0} border={null} radius={1} />
          </group>
        </group>
      </group>
    </>
  );
};

// ---------------------------------------------------------------- leaves streaming past, dust at the landing
const LEAVES = (() => {
  const r = rng(47);
  return Array.from({ length: 70 }, () => ({ x: (r() - 0.5) * 7, y: 0.2 + r() * 3.2, z0: r() * 26, spin: 0.1 + r() * 0.25, fall: 0.008 + r() * 0.012, c: AUTUMN[Math.floor(r() * AUTUMN.length)], s: 0.05 + r() * 0.04, ph: r() * 6 }));
})();
const Leaves: React.FC<{ f: number; cam: THREE.Vector3 }> = ({ f, cam }) => {
  const d = dist(f);
  const base = rideY(f);
  return (
    <>
      {LEAVES.map((l, i) => {
        // each leaf drifts slowly; he rushes past, so in his frame they stream back
        const z = 12 - ((l.z0 + d * 0.92 + f * 0.02) % 26);
        const y = base + ((l.y - f * l.fall) % 3.4 + 3.4) % 3.4 + 0.1;
        const x = l.x + 0.4 * Math.sin(f * 0.1 + l.ph);
        // never right on the lens
        if (Math.hypot(x - cam.x, y - cam.y, z - cam.z) < 1.6) return null;
        const m = once(`si-leaf${l.c}`, () => new THREE.MeshStandardMaterial({ color: l.c, roughness: 0.7, side: THREE.DoubleSide }));
        return <mesh key={i} position={[x, y, z]} rotation={[f * l.spin + l.ph, f * l.spin * 0.7, l.ph]} scale={[l.s, l.s * 0.7, l.s]} material={m} geometry={geo('si-leafGeo', () => new THREE.CircleGeometry(1, 5))} castShadow />;
      })}
    </>
  );
};
const DUST: Puff[] = (() => {
  const out: Puff[] = [];
  for (let k = 0; k < 4; k++) out.push({ at: v((k - 1.5) * 0.25, 0.06, -0.3 - k * 0.2), f0: LAND + k * 0.6, dir: v((k - 1.5) * 0.4, 0.5, -1.2), life: 24, size: 0.22, grow: 2.4, alpha: 0.4, n: 7, rise: 0.15, seed: 51 + k });
  return out;
})();

type Props = { t: number; f: number };
const SendProps: React.FC<{ shot: Shot; props: Props; rig?: RigView; cast?: CastView[] }> = ({ shot, props: { t, f }, rig }) => {
  const { m } = frameAt(t);
  const pos = new THREE.Vector3();
  const q = new THREE.Quaternion();
  m.decompose(pos, q, new THREE.Vector3());
  return (
    <>
      <group position={pos} quaternion={q}>
        <Bicycle th={crankAt(t)} spin={dist(t) / WHEEL_R} c={BIKE_C} c2="#F4F0E6" />
      </group>
      <OnHead head={rig?.head}>
        <Helmet c={BIKE_C} />
      </OnHead>
      <Leaves f={f} cam={shot.cam.pos} />
      <group position={[0, roadY(ZL) - 0.0, ZL - dist(f)]}>
        <Puffs f={f} puffs={DUST} tint={[1.05, 0.95, 0.85]} />
      </group>
    </>
  );
};

const FR = Array.from({ length: 28 }, (_, i) => i * 5);
const TY = (h: number, lag = 0): [number, number][] => FR.map((f) => [f, lerp(rideY(f), roadY(dist(f)), lag) + h]);

export const sendit: ClipDef<Props> = {
  id: 'bike-2-3d',
  set: 'custom',
  Set: AutumnPass,
  envAt: [0, 3.0, 1.2], // above his helmet all the way through the jump
  remap: makeRemap(),
  // he rides downhill below 0, so the skirt's floor is the road under him
  skirtFloor: (ff: number) => Math.min(rideY(ff), roadY(dist(ff))) - 0.03,
  character: 'blender',
  camera: camDef(
    {
      az: [[0, -16], [WHEE, -26], [TAKE - 8, -52], [TAKE + 4, -40], [LAND - 4, -30], [LAND + 10, -20], [POINT - 4, -6], [135, 4]],
      y: FR.map((f) => [f, lerp(rideY(f), roadY(dist(f)), 0.5) + 1.6 - 0.75 * Math.sin(Math.PI * seg(f, TAKE - 4, LAND + 4))]),
      dist: [[0, 4.6], [WHEE, 4.8], [TAKE - 4, 5.8], [LAND, 5.6], [LAND + 10, 4.8], [POINT, 4.2], [135, 4.6]],
      ty: TY(1.05, 0.35),
      tx: [[0, 0], [135, 0]],
      tz: [[0, 0], [135, 0]],
      fov: [[0, 38], [135, 38]],
    },
    [[TAKE, 0.25], [LAND, 0.45], [POINT, 0.2]],
    [LAND, POINT],
  ),
  state: (shot: Shot) => ({ body: body(shot), props: { t: shot.t, f: shot.f } }),
  Props: SendProps as React.FC<{ shot: Shot; props: Props; rig?: RigView; cast?: CastView[] }>,
  words: [
    { f: WHEE, text: 'WHEEEEE!', x: 400, y: 620, size: 140, rot: -6, dur: 20 },
    { f: TAKE, text: 'SEND IT!', x: 540, y: 250, size: 190, rot: -6, color: '#FFD064', dur: 18 },
    { f: LAND, text: 'STUCK IT!', x: 540, y: 430, size: 140, rot: 5, dur: 16 },
  ],
  shorts: true,
  cardLift: 0.12,
  card: { kind: 'ribbon', title: 'SEND IT', start: CARD, color: BIKE_C, dark: BIKE_D, pts: '+1.5' },
  fx: fxHits([[TAKE, 0.25], [LAND, 0.45], [POINT, 0.2]], { bloom: 0.7 }),
};
