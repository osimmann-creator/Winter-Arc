import React from 'react';
import * as THREE from 'three';
import { RigView } from '../blender/rig';
import { E, Key, clamp, lerp, rng, seg } from '../kit/math';
import { ARMS, ArmPose, blendArm, v } from '../kit/moves';
import { faceTimeline, makeRemap } from '../kit/rig';
import { CastView, ClipDef, Shot } from '../kit/stage';
import { Box, Building, Car, Confetti, Cyl, camDef, fxHits } from '../jokes/kit';
import { Puff, Puffs, geo, plain } from '../jokes/look';
import { OnHead } from '../jokes/wear';
import { Clouds, SunnyDay, clouds } from './park';
import { makeRunner } from './runner';

// run-8-3d · Pigeon Panic. A sunny city sidewalk. He runs along behind a flock
// of pigeons waddling the same way, coo coo (8). He catches up and they burst
// into the air, FLAP FLAP FLAP! (28), some at the camera, some over his head.
// One flies up and lands on his head, ...hi (46), and rides along. SKRRT! (72),
// then they both flex, COO! (80), a wink. Card 94. Same beats, words and
// footsteps as the cartoon run-8.

const SCATTER = 28;
const LAND = 46;
const SKID = 72;
const POSE = 80;
const CARD = 94;

const BLUE = '#5C7CF0';
const BLUE_D = '#3550B8';

const FALLS = [6.0, 12.0, 18.0, 23.9, 29.8, 35.6, 41.4, 47.0, 52.5, 58.1, 63.6, 69.1, 74.9];
const SPEED: Key[] = [[0, 0.17], [SKID - 4, 0.18], [SKID + 6, 0.02, E.out], [SKID + 10, 0, E.out]];
const Z0 = -8;

/** forearms up in front of his face, flinching */
const GUARD: ArmPose = { at: [0.24, 0.66, 0.36], axis: [-0.2, 1, 0.1], pole: [1, -0.4, -0.1], shape: 'open', palm: [0, 0, 1] };

const face = faceTimeline(
  [[0, 'smile'], [SCATTER - 1, 'panic'], [SCATTER + 14, 'wow'], [LAND - 1, 'wow'], [LAND + 5, 'smile'], [SKID - 1, 'grit'], [POSE - 1, 'grin'], [108, 'cocky']],
  { blinks: [14, 60, 114, 128], wink: { t: 98, side: 'L' } },
);

const runner = makeRunner({
  falls: FALLS,
  speed: SPEED,
  from: [0, Z0],
  skid: SKID,
  squash: POSE - 2,
  up: POSE,
  end: { L: ARMS.flexBig, R: ARMS.flexBig },
  face,
  hook: (t, p) => {
    // eyes down on the flock ahead
    const dn = 1 - E.inOut(seg(t, SCATTER - 3, SCATTER));
    if (dn > 0.001) {
      p.head = [lerp(p.head[0], 0.22, dn), p.head[1], p.head[2]];
      p.face.gaze = [p.face.gaze[0], lerp(p.face.gaze[1], -0.35, dn)];
    }
    // the flinch as they burst up
    const k = E.out(seg(t, SCATTER, SCATTER + 3)) * (1 - E.inOut(seg(t, SCATTER + 12, SCATTER + 18)));
    if (k > 0.001) {
      p.armL = blendArm(p.armL, GUARD, k);
      p.armR = blendArm(p.armR, GUARD, k * 0.85);
      p.shrug = lerp(p.shrug, 0.6, k);
      p.head = [lerp(p.head[0], -0.18, k), p.head[1] + 0.25 * k * Math.sin(t * 0.8), p.head[2]];
      p.torso = [p.torso[0] - 0.12 * k, p.torso[1], p.torso[2]];
    }
    // he watches the one bird coming down on him
    const up = E.inOut(seg(t, LAND - 7, LAND - 3)) * (1 - E.inOut(seg(t, LAND + 1, LAND + 4)));
    if (up > 0.001) {
      p.head = [lerp(p.head[0], -0.42, up), lerp(p.head[1], 0.05, up), p.head[2]];
      p.face.gaze = [p.face.gaze[0], lerp(p.face.gaze[1], 0.45, up)];
    }
    // eyes rolled up at his passenger
    const top = seg(t, LAND + 1, LAND + 3) * (1 - seg(t, 62, 66));
    if (top > 0.001) p.face.gaze = [lerp(p.face.gaze[0], 0, top), lerp(p.face.gaze[1], 0.42, top)];
    return p;
  },
});
const { zAt } = runner;
const STOP_Z = zAt(98);

// ---------------------------------------------------------------- the pigeons
const PS = 1.35; // a cartoon pigeon, bigger than life
const TOP_Y = 0.11;
const TOP_S = 1.25;
type Mode = 'walk' | 'fly' | 'sit' | 'flex';

const Pigeon: React.FC<{ f: number; mode: Mode; seed?: number; flexK?: number }> = ({ f, mode, seed = 0, flexK = 0 }) => {
  const grey = plain('#8D97B8', { roughness: 0.7 });
  const light = plain('#B4BCD6', { roughness: 0.7 });
  const dark = plain('#4D5680', { roughness: 0.7 });
  const neck = plain('#5FAE8C', { roughness: 0.35, metalness: 0.25 });
  const purple = plain('#9A7FD8', { roughness: 0.35, metalness: 0.25 });
  const pink = plain('#E77E86', { roughness: 0.5 });
  const ink = plain('#17151C', { roughness: 0.3 });
  const ph = f * (mode === 'fly' ? 1.1 : 0.9) + seed * 1.7;
  const walk = mode === 'walk';
  const bob = walk ? 0.025 * Math.abs(Math.sin(ph)) : 0;
  const peck = walk ? 0.03 * Math.sin(ph) : 0;
  const by = mode === 'sit' || mode === 'flex' ? 0.075 : 0.14;
  const leg = (s: number) => {
    const sw = walk ? s * Math.sin(ph) : 0;
    return (
      <group key={s} position={[s * 0.03, by - 0.06, 0]} rotation={[mode === 'fly' ? 1.1 : 0.6 * sw, 0, 0]}>
        <mesh position={[0, -0.04, 0]} material={pink} castShadow geometry={geo('pg-leg', () => new THREE.CylinderGeometry(0.007, 0.006, 0.08, 6))} />
        <mesh position={[0, -0.08, 0.02]} rotation={[Math.PI / 2, 0, 0]} scale={[1, 1, 0.2]} material={pink} geometry={geo('pg-foot', () => new THREE.ConeGeometry(0.03, 0.05, 3))} />
      </group>
    );
  };
  const flap = mode === 'fly' ? Math.sin(ph) : 0;
  return (
    <group position={[0, bob, 0]}>
      {(walk || mode === 'fly') && leg(-1)}
      {(walk || mode === 'fly') && leg(1)}
      <group position={[0, by, 0]} rotation={[mode === 'fly' ? 0.25 : walk ? 0.12 : 0.05, 0, 0]}>
        <mesh material={grey} castShadow geometry={geo('pg-body', () => new THREE.SphereGeometry(0.1, 24, 18))} scale={[0.8, 0.74, 1.28]} />
        <mesh position={[0, -0.025, 0.04]} material={light} geometry={geo('pg-belly', () => new THREE.SphereGeometry(0.07, 18, 12))} scale={[0.95, 0.8, 1.1]} />
        {/* tail */}
        <mesh position={[0, 0.02, -0.15]} rotation={[0.35, 0, 0]} material={dark} castShadow geometry={geo('pg-tail', () => new THREE.BoxGeometry(0.075, 0.014, 0.12))} />
        <mesh position={[0, 0.02, -0.205]} rotation={[0.35, 0, 0]} material={dark} geometry={geo('pg-tailBand', () => new THREE.BoxGeometry(0.077, 0.016, 0.02))} />
        {/* wings */}
        {[-1, 1].map((s) =>
          mode === 'fly' ? (
            <group key={s} position={[s * 0.06, 0.04, 0.0]} rotation={[0, 0, s * (0.35 + 0.95 * flap)]}>
              <mesh position={[s * 0.13, 0, -0.02]} material={grey} castShadow geometry={geo('pg-wingOpen', () => new THREE.SphereGeometry(0.1, 18, 10))} scale={[1.45, 0.24, 0.7]} />
              <mesh position={[s * 0.24, -0.004, -0.03]} material={dark} geometry={geo('pg-wingTip', () => new THREE.SphereGeometry(0.06, 14, 8))} scale={[1.2, 0.26, 0.8]} />
            </group>
          ) : mode === 'flex' && flexK > 0.01 ? (
            <group key={s} position={[s * 0.075, 0.03, 0.01]}>
              {/* upper wing out to the side, the tip up: a bird's double biceps */}
              <group rotation={[0, 0, s * lerp(-0.4, 0.15, flexK)]}>
                <mesh position={[s * 0.07, 0, 0]} material={grey} castShadow geometry={geo('pg-upper', () => new THREE.SphereGeometry(0.06, 14, 10))} scale={[1.3, 0.55, 0.6]} />
                <mesh position={[s * 0.06, 0.03, 0.005]} material={light} geometry={geo('pg-bicep', () => new THREE.SphereGeometry(0.03, 12, 10))} scale={[1, 0.8 + 0.4 * flexK, 1]} />
                <group position={[s * 0.13, 0, 0]} rotation={[0, 0, s * lerp(0.2, 1.75, flexK)]}>
                  <mesh position={[s * 0.06, 0, 0]} material={dark} castShadow geometry={geo('pg-fore', () => new THREE.SphereGeometry(0.055, 14, 10))} scale={[1.4, 0.5, 0.55]} />
                </group>
              </group>
            </group>
          ) : (
            <group key={s} position={[s * 0.07, 0.015, -0.02]}>
              <mesh material={dark} castShadow geometry={geo('pg-wingFold', () => new THREE.SphereGeometry(0.1, 16, 10))} scale={[0.22, 0.52, 1.1]} />
              {[0.01, -0.03].map((z) => (
                <mesh key={z} position={[s * 0.02, 0.01, z]} rotation={[0, 0, 0]} material={ink} geometry={geo('pg-bar', () => new THREE.BoxGeometry(0.008, 0.035, 0.012))} />
              ))}
            </group>
          ),
        )}
      </group>
      {/* the shiny neck, then the little head */}
      <group position={[0, by + 0.08, 0.08 + peck]}>
        <mesh material={neck} castShadow geometry={geo('pg-neck', () => new THREE.SphereGeometry(0.06, 18, 14))} scale={[0.85, 1, 0.85]} />
        <mesh position={[0, -0.02, 0.02]} material={purple} geometry={geo('pg-neck2', () => new THREE.SphereGeometry(0.052, 18, 14))} scale={[0.9, 0.7, 0.9]} />
        <group position={[0, 0.07, 0.03 + peck * 0.6]}>
          <mesh material={grey} castShadow geometry={geo('pg-head', () => new THREE.SphereGeometry(0.048, 20, 16))} />
          {[-1, 1].map((s) => (
            <group key={s} position={[s * 0.032, 0.012, 0.025]}>
              <mesh material={plain('#FF9A4D', { roughness: 0.3 })} geometry={geo('pg-eye', () => new THREE.SphereGeometry(0.014, 12, 10))} />
              <mesh position={[s * 0.004, 0.001, 0.009]} material={ink} geometry={geo('pg-pupil', () => new THREE.SphereGeometry(0.0075, 10, 8))} />
              <mesh position={[s * 0.004, 0.005, 0.014]} material={plain('#FFFFFF', { roughness: 0.2 })} geometry={geo('pg-glint', () => new THREE.SphereGeometry(0.0025, 6, 5))} />
            </group>
          ))}
          <mesh position={[0, -0.004, 0.058]} rotation={[Math.PI / 2, 0, 0]} material={plain('#3A3340', { roughness: 0.4 })} geometry={geo('pg-beak', () => new THREE.ConeGeometry(0.011, 0.04, 10))} />
          <mesh position={[0, 0.006, 0.046]} material={plain('#F4F1EA', { roughness: 0.6 })} geometry={geo('pg-cere', () => new THREE.SphereGeometry(0.009, 8, 6))} scale={[1.3, 0.8, 1]} />
        </group>
      </group>
    </group>
  );
};

type Bird = { x0: number; d0: number; seed: number; to: 'cam' | 'back' | 'rider'; dx: number; h: number };
const FLOCK: Bird[] = (() => {
  const r = rng(77);
  const out: Bird[] = [];
  for (let i = 0; i < 9; i++) {
    out.push({
      x0: -1.15 + (i / 8) * 2.3 + (r() - 0.5) * 0.14,
      d0: 1.2 + r() * 1.1,
      seed: i,
      to: i === 4 ? 'rider' : i % 2 ? 'cam' : 'back',
      dx: (i < 4 ? -1 : 1) * (0.8 + r() * 1.4),
      h: 1.4 + r() * 1.4,
    });
  }
  return out;
})();
const RIDER = FLOCK[4];
const groundZ = (b: Bird, f: number) => zAt(f) + b.d0 - 0.022 * f + 0.04 * Math.sin(f * 0.6 + b.seed);
const launchAt = (b: Bird) => (b.to === 'rider' ? SCATTER - 2 : SCATTER + (b.seed % 3));

/** where a flock bird is: walking ahead of him, then flying off */
const birdAt = (b: Bird, f: number) => {
  const fs = launchAt(b);
  if (f < fs) return { p: v(b.x0 + 0.04 * Math.sin(f * 0.3 + b.seed), 0, groundZ(b, f)), yaw: 0.25 * Math.sin(f * 0.13 + b.seed), fly: false };
  const t = (f - fs) / 20;
  const g = v(b.x0, 0, groundZ(b, fs));
  if (b.to === 'cam') {
    const p = g.add(v(b.dx * t, b.h * Math.min(1, t * 1.5) + 0.4 * t, 4.2 * Math.min(1.4, t)));
    return { p, yaw: Math.atan2(b.dx, 4.2), fly: true };
  }
  const p = g.add(v(b.dx * 0.7 * t, b.h * Math.min(1, t * 1.3) + 1.2 * t, -6 * t));
  return { p, yaw: Math.PI + Math.atan2(-b.dx * 0.7, 6), fly: true };
};

const Flock: React.FC<{ f: number }> = ({ f }) => (
  <>
    {FLOCK.filter((b) => b !== RIDER).map((b) => {
      const w = birdAt(b, f);
      if ((f - launchAt(b)) / 20 > 2.6) return null;
      return (
        <group key={b.seed} position={w.p} rotation={[0, w.yaw, 0]} scale={PS}>
          <Pigeon f={f} mode={w.fly ? 'fly' : 'walk'} seed={b.seed} />
        </group>
      );
    })}
  </>
);

/** the one that picks his head: up out of the flock, round, and down */
const RiderFlight: React.FC<{ f: number; head?: { pos: THREE.Vector3; q: THREE.Quaternion } }> = ({ f, head }) => {
  const fs = launchAt(RIDER);
  if (f < fs) {
    const w = birdAt(RIDER, f);
    return (
      <group position={w.p} rotation={[0, w.yaw, 0]} scale={PS}>
        <Pigeon f={f} mode="walk" seed={4} />
      </group>
    );
  }
  const a = v(RIDER.x0, 0, groundZ(RIDER, fs));
  const top = head ? head.pos.clone().add(v(0, TOP_Y, -0.01).applyQuaternion(head.q)) : v(0, 1.95, zAt(f));
  const u = seg(f, fs, LAND);
  // a loop up and out to his left, then down onto him
  const p = a.clone().lerp(top, E.inOut(u));
  p.y += 1.9 * Math.sin(Math.PI * Math.min(1, u * 1.15));
  p.x += 0.9 * Math.sin(Math.PI * u);
  const yaw = lerp(Math.PI * 0.8, Math.PI * 2, E.inOut(u));
  return (
    <group position={p} rotation={[0, yaw, 0]} scale={lerp(PS, TOP_S, E.inOut(u))}>
      <Pigeon f={f} mode="fly" seed={4} />
    </group>
  );
};

/** riding along on his head, then flexing with him */
const RiderTop: React.FC<{ f: number }> = ({ f }) => {
  const land = seg(f, LAND, LAND + 6);
  const sq = 1 - 0.25 * Math.sin(Math.PI * land);
  const flexK = clamp(E.back(seg(f, POSE - 1, POSE + 4)), 0, 1.1);
  const sway = f < SKID ? 0.08 * Math.sin(f * 0.55) : 0;
  return (
    <group position={[0, TOP_Y, -0.01]} rotation={[f >= SKID && f < SKID + 8 ? 0.25 * Math.sin(Math.PI * seg(f, SKID, SKID + 8)) : 0, 0, sway]} scale={[TOP_S / sq, TOP_S * sq, TOP_S / sq]}>
      <Pigeon f={f} mode={flexK > 0.01 ? 'flex' : 'sit'} seed={4} flexK={flexK} />
    </group>
  );
};

// ---------------------------------------------------------------- puffs
const DUST: Puff[] = (() => {
  const out: Puff[] = [];
  for (let f0 = SKID; f0 <= SKID + 8; f0 += 1.5) {
    const z = zAt(f0);
    const fade = 1 - seg(f0, SKID + 2, SKID + 8);
    out.push({ at: v(0.16, 0.06, z + 0.4), f0, dir: v(0.5, 0.35, -0.9), life: 28, size: 0.2, grow: 2.2, alpha: 0.28 * fade + 0.05, n: 5, rise: 0.15, seed: Math.round(f0 * 3) });
    out.push({ at: v(-0.15, 0.06, z - 0.2), f0: f0 + 0.7, dir: v(-0.5, 0.3, -0.8), life: 24, size: 0.16, grow: 2.0, alpha: 0.22 * fade + 0.04, n: 4, rise: 0.12, seed: Math.round(f0 * 7) });
  }
  return out;
})();
/** a cloud of loose feathers where the flock went up */
const FEATHERS: Puff[] = FLOCK.map((b, i) => ({
  at: v(b.x0, 0.35, groundZ(b, launchAt(b))),
  f0: launchAt(b) + 1,
  dir: v(0.2 * (i % 2 ? 1 : -1), 0.7, 0.2),
  life: 40,
  size: 0.03,
  grow: 0.4,
  alpha: 0.95,
  n: 4,
  rise: -0.12,
  seed: 120 + i,
}));

type Props = { f: number };
const PigeonProps: React.FC<{ shot: Shot; props: Props; rig?: RigView; cast?: CastView[] }> = ({ props: { f }, rig }) => {
  const head = rig?.head;
  const landing: Puff[] = head
    ? [{ at: head.pos.clone().add(v(0, 0.25, 0)), f0: LAND, dir: v(0, 0.8, 0), life: 30, size: 0.03, grow: 0.45, alpha: 0.95, n: 8, rise: -0.2, seed: 91 }]
    : [];
  return (
    <>
      <Flock f={f} />
      {f < LAND ? <RiderFlight f={f} head={head} /> : (
        <OnHead head={head}>
          <RiderTop f={f} />
        </OnHead>
      )}
      <Crumbs />
      <Puffs f={f} puffs={DUST} tint={[0.86, 0.86, 0.88]} />
      <Puffs f={f} puffs={FEATHERS} tint={[0.85, 0.88, 0.98]} />
      {f >= LAND && <Puffs f={f} puffs={landing} tint={[0.85, 0.88, 0.98]} />}
      {f >= CARD - 2 && <Confetti f={f} f0={CARD - 2} at={[0, 3.4, STOP_Z - 0.4]} n={80} spread={2.2} up={1.2} seed={9} />}
    </>
  );
};

// ---------------------------------------------------------------- the street
/** bread crumbs scattered along the sidewalk, which is why the pigeons are here */
const CRUMBS = (() => {
  const r = rng(13);
  return Array.from({ length: 60 }, () => ({ x: (r() - 0.5) * 2.2, z: Z0 - 2 + r() * 16, s: 0.015 + r() * 0.015 }));
})();
const Crumbs: React.FC = () => (
  <>
    {CRUMBS.map((c, i) => (
      <mesh key={i} position={[c.x, c.s * 0.6, c.z]} scale={c.s} material={plain('#D9B47A', { roughness: 0.9 })} geometry={geo('pg-crumb', () => new THREE.IcosahedronGeometry(1, 0))} />
    ))}
  </>
);

const COLORS = ['#D9805A', '#7FB0D8', '#E7C27A', '#B07C9E', '#8EBF8C', '#E39A7E', '#A6B4C8', '#C9A3D9'];
const blocks = (seed: number, z0: number, z1: number) => {
  const r = rng(seed);
  const out: { z: number; w: number; h: number; c: string; seed: number }[] = [];
  let z = z0;
  let i = 0;
  while (z < z1) {
    const w = 3.2 + r() * 2.6;
    out.push({ z: z + w / 2, w, h: 7 + r() * 11, c: COLORS[(i * 3 + seed) % COLORS.length], seed: seed * 17 + i });
    z += w + 0.1;
    i++;
  }
  return out;
};
const NEAR = blocks(4, -50, 30);
const FAR = blocks(7, -50, 30);
const CURB = -2.7;
const PARKED = [
  { z: -14, c: '#E2463E' }, { z: -6.5, c: '#2F7BE6' }, { z: 2.5, c: '#F5C030' }, { z: 10, c: '#38A86A' }, { z: 18, c: '#8E6BD8' },
];
const CLOUDS = clouds(23, 7, -50, 26);

const Lamp: React.FC<{ z: number }> = ({ z }) => (
  <group position={[CURB + 0.35, 0, z]}>
    <Cyl p={[0, 1.7, 0]} r={0.05} r2={0.04} h={3.4} c="#2E3240" o={{ m: 0.6, r: 0.4 }} />
    <Box p={[0.25, 3.4, 0]} s={[0.55, 0.06, 0.08]} c="#2E3240" r={0.02} />
    <Box p={[0.48, 3.33, 0]} s={[0.24, 0.1, 0.16]} c="#F4EBD0" r={0.03} />
  </group>
);

export const Street: React.FC<{ f: number }> = ({ f }) => (
  <>
    <SunnyDay span={16} sun={[7, 11, 6]} sunI={2.8} fog={['#D8E6F2', 26, 70]} />
    {/* the sidewalk with its seams */}
    <mesh rotation={[-Math.PI / 2, 0, 0]} position={[1.3, 0.0, -10]} material={plain('#D3CEC6', { roughness: 0.9 })} receiveShadow geometry={geo('pg-walk', () => new THREE.PlaneGeometry(8, 90))} />
    {Array.from({ length: 36 }).map((_, i) => (
      <mesh key={i} rotation={[-Math.PI / 2, 0, 0]} position={[1.3, 0.002, -50 + i * 2.2]} material={plain('#BDB8B0', { roughness: 1 })} geometry={geo('pg-seam', () => new THREE.PlaneGeometry(8, 0.03))} />
    ))}
    <Box p={[CURB, 0.07, -10]} s={[0.16, 0.14, 90]} c="#A9A6A0" r={0.02} />
    {/* the street, lane dashes and the buildings across it */}
    <mesh rotation={[-Math.PI / 2, 0, 0]} position={[-9, -0.004, -10]} material={plain('#555A66', { roughness: 0.9 })} receiveShadow geometry={geo('pg-road', () => new THREE.PlaneGeometry(12.6, 90))} />
    {Array.from({ length: 24 }).map((_, i) => (
      <mesh key={i} rotation={[-Math.PI / 2, 0, 0]} position={[-8.6, 0.002, -50 + i * 3.6]} material={plain('#F1EEE4', { roughness: 0.7 })} geometry={geo('pg-dash', () => new THREE.PlaneGeometry(0.12, 1.6))} />
    ))}
    {PARKED.map((c, i) => (
      <group key={i} position={[CURB - 1.15, 0, c.z]} rotation={[0, -Math.PI / 2, 0]}>
        <Car c={c.c} c2="#2B2A3A" />
      </group>
    ))}
    {[-16, -9, -2, 5, 12, 19].map((z, i) => (
      <group key={z} position={[CURB + 0.55, 0, z + 1.8]}>
        <Box p={[0, 0.02, 0]} s={[0.9, 0.04, 0.9]} c="#8A7058" r={0.01} />
        <Cyl p={[0, 1.0, 0]} r={0.09} r2={0.06} h={2.0} c="#6B4A32" o={{ r: 0.9 }} />
        <mesh position={[0, 2.5, 0]} castShadow material={plain(i % 2 ? '#4FA055' : '#5CAE5A', { roughness: 0.8 })} geometry={geo('pg-crown', () => new THREE.IcosahedronGeometry(1.0, 1))} />
      </group>
    ))}
    {[-12.5, -5.5, 1.5, 8.5, 15.5].map((z) => (
      <Lamp key={z} z={z} />
    ))}
    {NEAR.map((b, i) => (
      <group key={i} position={[6.6, 0, b.z]} rotation={[0, -Math.PI / 2, 0]}>
        <Building x={0} z={0} w={b.w} h={b.h} d={2.6} c={b.c} win={{ rows: Math.round(b.h / 1.6), cols: 3, c: '#9CCBEA' }} seed={b.seed} />
      </group>
    ))}
    {FAR.map((b, i) => (
      <group key={i} position={[-16.6, 0, b.z]} rotation={[0, Math.PI / 2, 0]}>
        <Building x={0} z={0} w={b.w} h={b.h} d={2.6} c={b.c} win={{ rows: Math.round(b.h / 1.6), cols: 3, c: '#9CCBEA' }} seed={b.seed} />
      </group>
    ))}
    <Clouds f={f} list={CLOUDS} />
  </>
);

/** aim a little ahead of him at the flock, then at him */
const TZ: [number, number][] = [0, 10, 20, 26, 30, 36, 46, 56, 66, 72, 80, 90, 100, 135].map((f) => [f, zAt(f) + 0.7 * (1 - seg(f, SCATTER - 2, SCATTER + 8)) + 0.1]);

export const pigeon: ClipDef<Props> = {
  id: 'run-8-3d',
  set: 'custom',
  Set: Street,
  envAt: [0, 1.4, 2],
  remap: makeRemap(),
  character: 'blender',
  camera: camDef(
    {
      az: [[0, 16], [SCATTER, 13], [LAND, 18], [SKID, 20], [135, 22]],
      y: [[0, 1.95], [SCATTER - 4, 1.8], [SCATTER + 4, 1.6], [LAND, 1.7], [SKID, 1.6], [135, 1.8]],
      dist: [[0, 4.9], [SCATTER - 4, 4.6], [SCATTER + 4, 5.9], [LAND, 5.0], [SKID, 5.3], [POSE + 4, 4.6], [135, 5.0]],
      ty: [[0, 0.9], [SCATTER - 4, 0.9], [SCATTER + 4, 1.2], [LAND, 1.35], [SKID, 1.25], [POSE + 4, 1.35], [135, 1.4]],
      tx: [[0, 0], [135, 0]],
      tz: TZ,
      fov: [[0, 38], [135, 38]],
    },
    [[SCATTER, 0.3], [POSE, 0.3]],
    [SCATTER, POSE],
  ),
  state: (shot: Shot) => ({ body: runner.body(shot), props: { f: shot.f } }),
  Props: PigeonProps as React.FC<{ shot: Shot; props: Props; rig?: RigView; cast?: CastView[] }>,
  words: [
    { f: 8, text: 'coo coo', x: 290, y: 1340, size: 84, rot: -8, dur: 14 },
    { f: SCATTER, text: 'FLAP FLAP FLAP!', x: 540, y: 520, size: 120, rot: -5, color: '#FFD064', dur: 18 },
    { f: LAND, text: '...hi', x: 790, y: 620, size: 90, rot: 8, dur: 16 },
    { f: SKID, text: 'SKRRT!', x: 800, y: 1300, size: 120, rot: 10, dur: 14 },
    { f: POSE, text: 'COO!', x: 790, y: 560, size: 150, rot: 8, color: '#FFD064', dur: 22 },
  ],
  shorts: true,
  cardLift: 0.12,
  card: { kind: 'ribbon', title: 'PIGEON PANIC', start: CARD, color: BLUE, dark: BLUE_D, pts: '+1.5' },
  fx: fxHits([[SCATTER, 0.3], [POSE, 0.3]], { bloom: 0.6 }),
};
