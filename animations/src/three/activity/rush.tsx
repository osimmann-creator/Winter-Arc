import React, { useMemo } from 'react';
import * as THREE from 'three';
import { RigView } from '../blender/rig';
import { E, Key, keys, lerp, rng, seg } from '../kit/math';
import { v } from '../kit/moves';
import { faceTimeline, makeRemap } from '../kit/rig';
import { CastView, ClipDef, Shot } from '../kit/stage';
import { Box, Building, Confetti, Cyl, Sign, camDef, fxHits } from '../jokes/kit';
import { Halo, Puff, Puffs, geo, once, plain } from '../jokes/look';
import { Clouds, SunnyDay, clouds } from './park';
import { makeRunner } from './runner';

// run-6-3d · Rush Hour. Down the middle of a sunny city avenue. A yellow cab
// pulls up beside him and honks, BEEP BEEP! (24). He looks over and grins, OH
// IT'S ON (31), hits turbo, ZOOOM! (38), and the cab's eyes go wide as it drops
// away behind him: see ya! (60). SKRRT! (74), a squash and arms up in a V (82),
// a wink. Card 94. Same beats, words and footsteps as the cartoon run-6.

const HONK = 24;
const BOOST = 38;
const SKID = 74;
const POSE = 82;
const CARD = 94;

const BLUE = '#5C7CF0';
const BLUE_D = '#3550B8';

const FALLS = [7.5, 15.0, 22.5, 30.0, 37.5, 42.5, 45.8, 49.0, 52.3, 55.5, 58.8, 62.0, 65.3, 68.5, 71.8, 75.0];
const SPEED: Key[] = [[0, 0.1], [BOOST - 2, 0.1], [BOOST + 3, 0.42, E.in], [SKID - 4, 0.4], [SKID + 6, 0.04, E.out], [SKID + 10, 0, E.out]];
const Z0 = -12;

/** how much he's looking over at the cab */
const lookK = (f: number) => E.out(seg(f, 20, 26)) * (1 - E.inOut(seg(f, BOOST - 2, BOOST + 2)));

const face = faceTimeline(
  [[0, 'focus'], [21, 'happy'], [29, 'cocky'], [BOOST - 1, 'pop'], [BOOST + 3, 'strain'], [SKID - 1, 'grit'], [POSE - 1, 'grin'], [96, 'cocky'], [110, 'grin']],
  { blinks: [12, 60, 104, 124] },
);

const runner = makeRunner({
  falls: FALLS,
  speed: SPEED,
  from: [0, Z0],
  skid: SKID,
  squash: POSE - 2,
  up: POSE,
  face,
  hook: (t, p) => {
    const k = lookK(t);
    if (k > 0.001) {
      p.head = [lerp(p.head[0], -0.02, k), p.head[1] - 0.75 * k, p.head[2] - 0.05 * k];
      p.torso = [p.torso[0], p.torso[1] - 0.12 * k, p.torso[2]];
      p.face.gaze = [lerp(p.face.gaze[0], -0.45, k), lerp(p.face.gaze[1], -0.05, k)];
    }
    // a wink at the camera after the pose
    const w = seg(t, 96, 99) * (1 - seg(t, 106, 109));
    if (w > 0.001) p.head = [p.head[0], p.head[1], p.head[2] + 0.12 * w];
    return p;
  },
});
const { zAt } = runner;
const STOP_Z = zAt(98);

// ---------------------------------------------------------------- the cab
const TAXI_X = -1.85;
const REL: Key[] = [[0, -7], [HONK - 2, -1.2, E.out], [BOOST, -1.2]];
const CAB_V = 0.115;
/** the cab's z: it catches him up and cruises beside him, then he leaves it */
const taxiZ = (f: number) => {
  if (f <= BOOST) return zAt(f) + keys(REL, f);
  // it rolls on a moment, then the driver brakes in shock and stops
  const u = seg(f, BOOST + 6, BOOST + 26);
  return zAt(BOOST) - 1.2 + CAB_V * Math.min(f - BOOST, 6) + CAB_V * (20 * u - 10 * u * u);
};
const honkK = (f: number) => Math.max(Math.sin(Math.PI * seg(f, HONK, HONK + 5)), Math.sin(Math.PI * seg(f, HONK + 5, HONK + 10)));

const Taxi: React.FC<{ f: number }> = ({ f }) => {
  const shock = seg(f, BOOST + 1, BOOST + 4);
  const honk = honkK(f);
  const spin = (taxiZ(f) - taxiZ(0)) / 0.3;
  const wheel = (x: number, z: number) => (
    <group key={`${x}${z}`} position={[x, 0.3, z]} rotation={[0, 0, 0]}>
      <group rotation={[spin, 0, 0]}>
        <Cyl r={0.3} h={0.22} c="#1E1C24" o={{ r: 0.85 }} n={24} rot={[0, 0, Math.PI / 2]} />
        <Cyl r={0.15} h={0.23} c="#D8D8E0" o={{ m: 0.8, r: 0.3 }} n={6} rot={[0, 0, Math.PI / 2]} />
      </group>
    </group>
  );
  const yellow = { r: 0.28, m: 0.15 };
  const eye = (s: number) => (
    <group position={[s * 0.33, 0.02, 0.02]}>
      <mesh material={plain('#FFFFFF', { roughness: 0.3 })} geometry={geo('rh-eyeW', () => new THREE.SphereGeometry(0.17, 20, 14))} scale={[1, lerp(1, 1.25, shock), 0.25]} />
      <mesh position={[-0.03 * (1 - shock), 0, 0.045]} scale={lerp(1, 0.55, shock)} material={plain('#17151C', { roughness: 0.2 })} geometry={geo('rh-pupil', () => new THREE.SphereGeometry(0.075, 14, 10))} />
      <mesh position={[-0.02, 0.04, 0.07]} material={plain('#FFFFFF', { roughness: 0.1 })} geometry={geo('rh-glint', () => new THREE.SphereGeometry(0.018, 8, 6))} />
      {/* brows: friendly, then up in shock */}
      <mesh position={[0, 0.22 + 0.06 * shock, 0.03]} rotation={[0, 0, s * lerp(-0.25, 0.2, shock)]} material={plain('#17151C')} geometry={geo('rh-brow', () => new THREE.BoxGeometry(0.22, 0.04, 0.03))} />
    </group>
  );
  return (
    <group>
      {[-1.15, 1.2].flatMap((z) => [wheel(0.82, z), wheel(-0.82, z)])}
      {/* body: low and long, a checker stripe down the side */}
      <Box p={[0, 0.62, 0]} s={[1.72, 0.56, 3.9]} c="#F6BE1E" r={0.16} o={yellow} />
      {[-1, 1].map((s) => (
        <group key={s}>
          {Array.from({ length: 12 }).map((_, i) => (
            <Box key={i} p={[s * 0.865, 0.66 + (i % 2) * 0.07, -1.5 + i * 0.27 + (i % 2 ? 0 : 0.0)]} s={[0.02, 0.07, 0.13]} c={i % 2 ? '#1E1C24' : '#FFFFFF'} r={0.005} shadow={false} />
          ))}
        </group>
      ))}
      {/* cabin and glass, the windscreen with its eyes */}
      <Box p={[0, 1.12, -0.25]} s={[1.56, 0.5, 2.0]} c="#F6BE1E" r={0.14} o={yellow} />
      <group position={[0, 1.12, 0.78]} rotation={[-0.55, 0, 0]}>
        <Box s={[1.4, 0.56, 0.04]} c="#2A3550" r={0.03} o={{ r: 0.08, m: 0.4 }} shadow={false} />
        <group position={[0, 0, 0.03]}>
          {eye(-1)}
          {eye(1)}
        </group>
      </group>
      {[-1, 1].map((s) => (
        <Box key={s} p={[s * 0.785, 1.13, -0.25]} s={[0.02, 0.36, 1.7]} c="#2A3550" r={0.01} o={{ r: 0.08, m: 0.4 }} shadow={false} />
      ))}
      {/* the TAXI light on the roof */}
      <Box p={[0, 1.44, -0.25]} s={[0.7, 0.2, 0.28]} c="#FFF6E0" r={0.05} o={{ e: '#FFE9A0', ei: 0.6 }} />
      <Sign p={[0, 1.44, -0.105]} w={0.62} h={0.16} text="TAXI" bg="#FFF6E0" fg="#1E1C24" depth={0} radius={10} />
      {/* grille, bumper, lights that flash with the honk */}
      <Box p={[0, 0.55, 1.95]} s={[1.5, 0.16, 0.06]} c="#C8C8D0" r={0.03} o={{ m: 0.8, r: 0.3 }} />
      {[-1, 1].map((s) => (
        <group key={s}>
          <Box p={[s * 0.6, 0.75, 1.94]} s={[0.32, 0.16, 0.06]} c="#FFF6D0" r={0.05} o={{ e: '#FFF1B0', ei: 1 + 4 * honk }} shadow={false} />
          <Box p={[s * 0.62, 0.72, -1.95]} s={[0.3, 0.14, 0.04]} c="#FF4A4A" r={0.03} o={{ e: '#FF2020', ei: 1.2 }} shadow={false} />
        </group>
      ))}
      {honk > 0.05 && <Halo p={[0, 0.8, 2.2]} s={1.2 * honk} c="#FFF2B0" i={0.5 * honk} id="rhHonk" />}
      {/* the bumper's mouth: a grin, then an O of shock */}
      <mesh position={[0, 0.42, 1.97]} rotation={[0, 0, Math.PI]} scale={[1, lerp(0.35, 0.9, shock), 1]} material={plain('#2A1A22', { roughness: 0.6 })} geometry={geo('rh-mouth', () => new THREE.CircleGeometry(0.16, 24, 0, Math.PI))} />
    </group>
  );
};

/** wind streaks in the turbo */
const Streaks: React.FC<{ f: number }> = ({ f }) => {
  const list = useMemo(() => {
    const r = rng(41);
    return Array.from({ length: 24 }, () => ({ x: (r() < 0.5 ? -1 : 1) * (0.45 + r() * 1.2), y: 0.3 + r() * 1.7, o: r() * 4, len: 0.5 + r() * 0.7 }));
  }, []);
  const k = seg(f, BOOST, BOOST + 4) * (1 - seg(f, SKID - 4, SKID + 2));
  if (k <= 0) return null;
  const z = zAt(f);
  const m = once('rh-streak', () => new THREE.MeshBasicMaterial({ color: '#FFF6E0', transparent: true, opacity: 0.45, depthWrite: false, blending: THREE.AdditiveBlending }));
  return (
    <>
      {list.map((s, i) => {
        const p = (s.o + f * 0.55) % 4;
        const a = Math.sin((Math.PI * p) / 4) * k;
        return <mesh key={i} position={[s.x, s.y, z + 2.2 - p * 1.4]} material={m} scale={[0.012 * a + 0.0001, 0.012 * a + 0.0001, s.len]} geometry={geo('rh-streakGeo', () => new THREE.BoxGeometry(1, 1, 1))} />;
      })}
    </>
  );
};

const DUST: Puff[] = (() => {
  const out: Puff[] = [];
  FALLS.forEach((f0, i) => {
    if (f0 < BOOST || f0 > SKID) return;
    const g = runner.run(f0).ground;
    out.push({ at: v(g.x + (i % 2 ? -0.1 : 0.1), 0.04, g.z + 0.1), f0, dir: v(0, 0.3, -0.9), life: 18, size: 0.08, grow: 2.2, alpha: 0.32, n: 3, rise: 0.06, seed: 30 + i });
  });
  for (let f0 = SKID; f0 <= SKID + 8; f0 += 1.5) {
    const z = runner.run(f0).ground.z;
    const fade = 1 - seg(f0, SKID + 2, SKID + 8);
    out.push({ at: v(0.16, 0.06, z + 0.4), f0, dir: v(0.5, 0.35, -0.9), life: 28, size: 0.2, grow: 2.2, alpha: 0.3 * fade + 0.05, n: 5, rise: 0.15, seed: Math.round(f0 * 3) });
    out.push({ at: v(-0.15, 0.06, z - 0.2), f0: f0 + 0.7, dir: v(-0.5, 0.3, -0.8), life: 24, size: 0.16, grow: 2.0, alpha: 0.25 * fade + 0.04, n: 4, rise: 0.12, seed: Math.round(f0 * 7) });
  }
  return out;
})();

type Props = { f: number };
const RushProps: React.FC<{ shot: Shot; props: Props; rig?: RigView; cast?: CastView[] }> = ({ props: { f } }) => {
  return (
    <>
      {f < 118 && (
        <group position={[TAXI_X, 0, taxiZ(f)]}>
          <Taxi f={f} />
        </group>
      )}
      <Streaks f={f} />
      <Puffs f={f} puffs={DUST} tint={[0.85, 0.85, 0.88]} />
      {f >= CARD - 2 && <Confetti f={f} f0={CARD - 2} at={[0, 3.4, STOP_Z - 0.4]} n={80} spread={2.2} up={1.2} seed={6} />}
    </>
  );
};

// ---------------------------------------------------------------- the avenue
const COLORS = ['#D9805A', '#7FB0D8', '#E7C27A', '#B07C9E', '#8EBF8C', '#E39A7E', '#A6B4C8'];
const BLOCKS = (side: number, seed: number) => {
  const r = rng(seed);
  const out: { z: number; w: number; h: number; c: string; seed: number }[] = [];
  let z = -46;
  let i = 0;
  while (z < 22) {
    const w = 3.2 + r() * 2.6;
    if (Math.abs(z + w / 2 - 16) > 2.6 || side > 0) out.push({ z: z + w / 2, w, h: 7 + r() * 11, c: COLORS[(i + seed) % COLORS.length], seed: seed * 17 + i });
    z += w + 0.1;
    i++;
  }
  return out;
};
const LEFT = BLOCKS(-1, 3);
const RIGHT = BLOCKS(1, 8);
const CLOUDS = clouds(14, 7, -50, 26);
const PARKED = [-26, -9, 6].map((z, i) => ({ x: i % 2 ? 4.0 : -4.0, z }));

const Lamp: React.FC<{ p: [number, number, number]; s: number }> = ({ p, s }) => (
  <group position={p}>
    <Cyl p={[0, 2.2, 0]} r={0.07} r2={0.05} h={4.4} c="#3A3F4E" o={{ m: 0.6, r: 0.4 }} />
    <Box p={[-s * 0.55, 4.38, 0]} s={[1.1, 0.08, 0.1]} c="#3A3F4E" r={0.03} o={{ m: 0.6, r: 0.4 }} />
    <Box p={[-s * 1.05, 4.3, 0]} s={[0.4, 0.12, 0.22]} c="#E8EAF0" r={0.04} o={{ e: '#FFF4D0', ei: 0.3 }} />
  </group>
);

const Set: React.FC<{ f: number }> = ({ f }) => (
  <>
    <SunnyDay span={16} sun={[7, 11, 5]} sunI={2.8} fog={['#D8E6F2', 26, 70]} />
    {/* asphalt, lane lines, curbs and sidewalks */}
    <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, -12]} material={plain('#555A66', { roughness: 0.9 })} receiveShadow geometry={geo('rh-road', () => new THREE.PlaneGeometry(10, 80))} />
    {Array.from({ length: 22 }).map((_, i) => (
      <group key={i}>
        {[-1.6, 1.6].map((x) => (
          <mesh key={x} rotation={[-Math.PI / 2, 0, 0]} position={[x, 0.004, -48 + i * 3.4]} material={plain('#F2F2F0', { roughness: 0.7 })} geometry={geo('rh-dash', () => new THREE.PlaneGeometry(0.12, 1.6))} />
        ))}
      </group>
    ))}
    {[-0.08, 0.08].map((x) => (
      <mesh key={x} rotation={[-Math.PI / 2, 0, 0]} position={[x, 0.005, -12]} material={plain('#F5C030', { roughness: 0.7 })} geometry={geo('rh-center', () => new THREE.PlaneGeometry(0.08, 80))} />
    ))}
    {/* crosswalks */}
    {[zAt(12), zAt(30) + 1].map((z, j) => (
      <group key={j}>
        {Array.from({ length: 11 }).map((_, i) => (
          <mesh key={i} rotation={[-Math.PI / 2, 0, 0]} position={[-4.5 + i * 0.9, 0.006, z]} material={plain('#F4F4F2', { roughness: 0.7 })} geometry={geo('rh-zebra', () => new THREE.PlaneGeometry(0.5, 2.2))} />
        ))}
      </group>
    ))}
    {[-1, 1].map((s) => (
      <group key={s}>
        <Box p={[s * 5.6, 0.08, -12]} s={[1.2, 0.16, 80]} c="#C9C6C0" r={0.02} />
        <Box p={[s * 5.0, 0.09, -12]} s={[0.12, 0.18, 80]} c="#A9A6A0" r={0.02} />
      </group>
    ))}
    {/* buildings on both sides, facing the street */}
    {LEFT.map((b, i) => (
      <group key={`l${i}`} position={[-7.3, 0, b.z]} rotation={[0, Math.PI / 2, 0]}>
        <Building x={0} z={0} w={b.w} h={b.h} d={2.6} c={b.c} win={{ rows: Math.round(b.h / 1.6), cols: 3, c: '#9CCBEA' }} seed={b.seed} />
      </group>
    ))}
    {RIGHT.map((b, i) => (
      <group key={`r${i}`} position={[7.3, 0, b.z]} rotation={[0, -Math.PI / 2, 0]}>
        <Building x={0} z={0} w={b.w} h={b.h} d={2.6} c={b.c} win={{ rows: Math.round(b.h / 1.6), cols: 3, c: '#9CCBEA' }} seed={b.seed} />
      </group>
    ))}
    {[-30, -18, -6, 6].map((z, i) => (
      <Lamp key={i} p={[i % 2 ? 5.4 : -5.4, 0, z]} s={i % 2 ? 1 : -1} />
    ))}
    {/* parked cabs */}
    {PARKED.map((c, i) => (
      <group key={i} position={[c.x, 0, c.z]} rotation={[0, c.x > 0 ? Math.PI : 0, 0]} scale={0.95}>
        <ParkedCab />
      </group>
    ))}
    {/* the race banner over the street */}
    <group position={[0, 0, zAt(8) + 0.5]}>
      {[-5.3, 5.3].map((x) => (
        <Cyl key={x} p={[x, 2.6, 0]} r={0.08} h={5.2} c="#3A3F4E" o={{ m: 0.6, r: 0.4 }} />
      ))}
      <Sign p={[0, 4.6, 0]} w={6.4} h={0.9} text="WINTER ARC 5K" bg={BLUE} fg="#FFFFFF" depth={0.06} />
    </group>
    <Clouds f={f} list={CLOUDS} />
  </>
);

const ParkedCab: React.FC = () => (
  <group>
    <Box p={[0, 0.62, 0]} s={[1.72, 0.56, 3.9]} c="#F6BE1E" r={0.16} o={{ r: 0.3, m: 0.15 }} />
    <Box p={[0, 1.12, -0.25]} s={[1.56, 0.5, 2.0]} c="#F6BE1E" r={0.14} o={{ r: 0.3, m: 0.15 }} />
    <Box p={[0, 1.12, -0.25]} s={[1.6, 0.36, 1.7]} c="#2A3550" r={0.03} o={{ r: 0.08, m: 0.4 }} />
    <Box p={[0, 1.44, -0.25]} s={[0.7, 0.2, 0.28]} c="#FFF6E0" r={0.05} />
    {[-1.15, 1.2].flatMap((z) => [0.82, -0.82].map((x) => <Cyl key={`${x}${z}`} p={[x, 0.3, z]} r={0.3} h={0.22} c="#1E1C24" o={{ r: 0.85 }} rot={[0, 0, Math.PI / 2]} />))}
  </group>
);

const TZ: [number, number][] = [0, 12, 24, 36, 44, 52, 60, 68, 76, 84, 92, 100, 135].map((f) => [f, zAt(f) + (f < BOOST ? -0.3 : 0.15)]);

export const rush: ClipDef<Props> = {
  id: 'run-6-3d',
  set: 'custom',
  Set,
  envAt: [0, 1.4, 2],
  remap: makeRemap(),
  character: 'blender',
  camera: camDef(
    {
      az: [[0, 30], [HONK, 30], [BOOST, 26], [60, 16], [SKID, 18], [98, 20], [135, 22]],
      y: [[0, 2.3], [BOOST, 2.2], [60, 2.1], [SKID, 2.0], [96, 2.1], [135, 2.2]],
      dist: [[0, 7.4], [HONK, 7.2], [BOOST, 7.0], [54, 6.6], [SKID, 6.0], [90, 5.6], [104, 6.2], [135, 6.5]],
      ty: [[0, 1.2], [BOOST, 1.2], [56, 1.05], [SKID, 0.95], [96, 1.08], [135, 1.08]],
      tx: [[0, -0.5], [HONK, -0.5], [BOOST, -0.45], [BOOST + 10, -0.2], [60, 0], [135, 0]],
      tz: TZ,
      fov: [[0, 38], [135, 38]],
    },
    [[BOOST, 0.3], [SKID, 0.25]],
    [BOOST],
  ),
  state: (shot: Shot) => ({ body: runner.body(shot), props: { f: shot.f } }),
  Props: RushProps as React.FC<{ shot: Shot; props: Props; rig?: RigView; cast?: CastView[] }>,
  words: [
    { f: HONK, text: 'BEEP BEEP!', x: 300, y: 820, size: 120, rot: 8, color: '#FFD064', dur: 14 },
    { f: 31, text: "OH IT'S ON", x: 760, y: 600, size: 100, rot: -8, dur: 10 },
    { f: BOOST, text: 'ZOOOM!', x: 560, y: 520, size: 170, rot: -6, color: '#FFD064', dur: 20 },
    { f: BOOST + 22, text: 'see ya!', x: 300, y: 900, size: 92, rot: 8, dur: 16 },
    { f: SKID, text: 'SKRRT!', x: 800, y: 1300, size: 120, rot: 10, dur: 14 },
  ],
  shorts: true,
  cardLift: 0.12,
  card: { kind: 'ribbon', title: 'RUSH HOUR', start: CARD, color: BLUE, dark: BLUE_D, pts: '+1.5' },
  fx: fxHits([[BOOST, 0.3], [SKID, 0.25]], { bloom: 0.6 }),
};
