import React from 'react';
import * as THREE from 'three';
import { RigView } from '../blender/rig';
import { E, Key, keys, lerp, rng, seg } from '../kit/math';
import { ARMS, blendArm, v } from '../kit/moves';
import { faceTimeline, makeRemap } from '../kit/rig';
import { CastView, ClipDef, Shot } from '../kit/stage';
import { Box, Car, Confetti, Cyl, Sign, camDef, fxHits } from '../jokes/kit';
import { Halo, Puff, Puffs, geo, once, plain } from '../jokes/look';
import { Clouds, SunnyDay, clouds } from './park';
import { makeRunner } from './runner';

// run-9-3d · Sunrise Miles. A big suspension bridge at dawn. He runs along the
// walkway toward us, huff... puff... (10), the stone tower and the low sun
// behind him. As he runs the tower falls away and the sun climbs clear of its
// arch, and he throws both fists up for a few strides, GOOD MORNING! (56).
// SKRRT! (74), arms up in a V (82), a wink. Card 96. Same beats, words and
// footsteps as the cartoon run-9.

const FIST = 56;
const SKID = 74;
const POSE = 82;
const CARD = 96;

const BLUE = '#5C7CF0';
const BLUE_D = '#3550B8';

const FALLS = [6.0, 12.0, 18.0, 23.9, 29.8, 35.7, 41.4, 47.0, 52.6, 58.2, 63.7, 69.2, 74.7];
const SPEED: Key[] = [[0, 0.16], [SKID - 4, 0.18], [SKID + 6, 0.02, E.out], [SKID + 10, 0, E.out]];
const Z0 = -6;

const face = faceTimeline(
  [[0, 'focus'], [9, 'kiss'], [22, 'focus'], [FIST - 2, 'pop'], [FIST + 3, 'grin'], [SKID - 1, 'grit'], [POSE - 1, 'grin'], [110, 'cocky']],
  { blinks: [16, 44, 114, 128], wink: { t: 100, side: 'L' } },
);

const runner = makeRunner({
  falls: FALLS,
  speed: SPEED,
  from: [0, Z0],
  skid: SKID,
  squash: POSE - 2,
  up: POSE,
  end: { L: ARMS.up, R: ARMS.up },
  face,
  hook: (t, p) => {
    // both fists up for a few strides as the sun clears the tower
    const k = E.back(seg(t, FIST, FIST + 4)) * (1 - E.inOut(seg(t, SKID - 7, SKID - 2)));
    if (k > 0.001) {
      const bob = 0.05 * Math.sin(t * 1.1);
      p.armL = blendArm(p.armL, { ...ARMS.up, at: [0.44, 1.18 + bob, 0.1] }, Math.min(1, k));
      p.armR = blendArm(p.armR, { ...ARMS.up, at: [0.44, 1.18 - bob, 0.1] }, Math.min(1, k));
      p.head = [lerp(p.head[0], -0.22, Math.min(1, k)), p.head[1], p.head[2]];
    }
    return p;
  },
});
const { zAt } = runner;
const STOP_Z = zAt(98);

// ---------------------------------------------------------------- the bridge
const DECK_W0 = -7.4; // road side edge
const DECK_W1 = 2.6; // walkway side edge
const CABLE_X = [2.25, -7.05];
const TOWER_Z = -34;
const TOWER_TOP = 15;
const SPAN = 46;
const cableY = (z: number) => {
  const d = Math.min(1, Math.abs(z - TOWER_Z) / SPAN);
  return 1.6 + (TOWER_TOP - 1.0 - 1.6) * (1 - d) * (1 - d);
};
const STONE = '#C7A9A8';
const STONE_D = '#A88B92';
const STEEL = '#6E6A8E';

const Cable: React.FC<{ x: number }> = ({ x }) => {
  const g = geo(`br-cable${x}`, () => {
    const pts: THREE.Vector3[] = [];
    for (let z = TOWER_Z - 30; z <= 40; z += 1.5) pts.push(new THREE.Vector3(x, cableY(z), z));
    return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 160, 0.11, 10, false);
  });
  return <mesh geometry={g} material={plain(STEEL, { roughness: 0.45, metalness: 0.5 })} castShadow />;
};
const HANGERS = (() => {
  const out: { x: number; z: number; h: number }[] = [];
  for (const x of CABLE_X) for (let z = TOWER_Z - 30; z <= 40; z += 2.4) if (Math.abs(z - TOWER_Z) > 1.2) out.push({ x, z, h: cableY(z) });
  return out;
})();

const Tower: React.FC = () => (
  <group position={[0, 0, TOWER_Z]}>
    {[CABLE_X[0] + 0.3, CABLE_X[1] - 0.3].map((x) => (
      <group key={x} position={[x, 0, 0]}>
        <Box p={[0, TOWER_TOP / 2 - 9, 0]} s={[1.5, TOWER_TOP + 18, 2.0]} c={STONE} r={0.06} o={{ r: 0.85 }} />
        {/* recessed panels up each leg */}
        {[2.5, 6.5, 10.5].map((y) => (
          <Box key={y} p={[0, y, 1.0]} s={[0.8, 2.6, 0.08]} c={STONE_D} r={0.04} o={{ r: 0.9 }} />
        ))}
        <Box p={[0, TOWER_TOP + 0.3, 0]} s={[1.8, 0.6, 2.3]} c={STONE_D} r={0.06} />
        <Box p={[0, TOWER_TOP + 0.9, 0]} s={[1.0, 0.7, 1.4]} c={STONE} r={0.1} />
      </group>
    ))}
    {/* the portal: a crossbeam, and a pointed arch under the top beam */}
    <Box p={[(CABLE_X[0] + CABLE_X[1]) / 2, TOWER_TOP - 0.4, 0]} s={[CABLE_X[0] - CABLE_X[1] + 1.4, 1.4, 1.6]} c={STONE} r={0.06} />
    <Box p={[(CABLE_X[0] + CABLE_X[1]) / 2, 9.4, 0]} s={[CABLE_X[0] - CABLE_X[1] + 0.6, 0.9, 1.4]} c={STONE} r={0.06} />
    <mesh position={[(CABLE_X[0] + CABLE_X[1]) / 2, 9.85, 0]} material={plain(STONE, { roughness: 0.85 })} castShadow geometry={geo('br-arch', () => new THREE.TorusGeometry(4.05, 0.32, 10, 40, Math.PI))} scale={[1, 1, 2.2]} />
    <group position={[(CABLE_X[0] + CABLE_X[1]) / 2, 9.4, 0.72]}>
      <Sign w={3.2} h={0.8} text="MILE 3" bg="#2F7A52" fg="#FFFFFF" depth={0} radius={10} />
    </group>
  </group>
);

const Lamp: React.FC<{ z: number; x: number; side: number }> = ({ z, x, side }) => (
  <group position={[x, 0, z]}>
    <Cyl p={[0, 2.2, 0]} r={0.06} r2={0.05} h={4.4} c={STEEL} o={{ m: 0.6, r: 0.4 }} />
    <Box p={[-side * 0.35, 4.4, 0]} s={[0.8, 0.07, 0.08]} c={STEEL} r={0.02} />
    <mesh position={[-side * 0.7, 4.3, 0]} material={once('br-lampGlow', () => new THREE.MeshBasicMaterial({ color: new THREE.Color('#FFD9A0').multiplyScalar(2.2) }))} geometry={geo('br-bulb', () => new THREE.SphereGeometry(0.13, 12, 10))} />
    <Halo p={[-side * 0.7, 4.3, 0]} s={1.3} c="#FFC98A" i={0.35} id="brLamp" />
  </group>
);

const DECK_LEN = 140;
const Deck: React.FC = () => (
  <group>
    {/* road, walkway and the girder under them */}
    <mesh rotation={[-Math.PI / 2, 0, 0]} position={[(DECK_W0 - 1.4) / 2, 0.0, -20]} material={plain('#7C7896', { roughness: 0.85 })} receiveShadow geometry={geo('br-road', () => new THREE.PlaneGeometry(-1.4 - DECK_W0, DECK_LEN))} />
    <mesh rotation={[-Math.PI / 2, 0, 0]} position={[(DECK_W1 - 1.4) / 2, 0.12, -20]} material={plain('#D8CBE0', { roughness: 0.9 })} receiveShadow geometry={geo('br-walk', () => new THREE.PlaneGeometry(DECK_W1 + 1.4, DECK_LEN))} />
    <Box p={[-1.4, 0.06, -20]} s={[0.12, 0.14, DECK_LEN]} c="#EFE6F7" r={0.02} />
    {Array.from({ length: 64 }).map((_, i) => (
      <mesh key={i} rotation={[-Math.PI / 2, 0, 0]} position={[0.6, 0.122, -90 + i * 2.2]} material={plain('#BCAECC', { roughness: 1 })} geometry={geo('br-seam', () => new THREE.PlaneGeometry(3.8, 0.03))} />
    ))}
    {Array.from({ length: 40 }).map((_, i) => (
      <mesh key={i} rotation={[-Math.PI / 2, 0, 0]} position={[-4.4, 0.004, -90 + i * 3.6]} material={plain('#FFF4E6', { roughness: 0.7 })} geometry={geo('br-dash', () => new THREE.PlaneGeometry(0.12, 1.6))} />
    ))}
    <Box p={[(DECK_W0 + DECK_W1) / 2, -0.9, -20]} s={[DECK_W1 - DECK_W0 + 0.4, 1.6, DECK_LEN]} c="#8A7FA6" r={0.04} />
    {/* railings: a top rail on posts on both edges */}
    {[DECK_W1 - 0.15, DECK_W0 + 0.15].map((x) => (
      <group key={x}>
        <Box p={[x, 1.05, -20]} s={[0.08, 0.08, DECK_LEN]} c={STEEL} r={0.02} o={{ m: 0.5, r: 0.4 }} />
        <Box p={[x, 0.62, -20]} s={[0.04, 0.04, DECK_LEN]} c={STEEL} r={0.01} />
        {Array.from({ length: 70 }).map((_, i) => (
          <mesh key={i} position={[x, 0.55, -90 + i * 2]} material={plain(STEEL, { roughness: 0.4, metalness: 0.5 })} geometry={geo('br-post', () => new THREE.BoxGeometry(0.06, 1.1, 0.06))} />
        ))}
      </group>
    ))}
  </group>
);

/** far shore skylines across the water, hazed by the dawn */
const SKY_BLDG = (() => {
  const r = rng(41);
  const out: { x: number; z: number; w: number; h: number; c: string }[] = [];
  for (let x = -70; x < 60; x += 3 + r() * 4) out.push({ x, z: -60 - r() * 6, w: 3 + r() * 4, h: 8 + r() * 26, c: ['#B9A0D0', '#A88CC6', '#C7A6CC'][Math.floor(r() * 3)] });
  for (let z = -50; z < 20; z += 4 + r() * 5) {
    out.push({ x: -48 - r() * 6, z, w: 4 + r() * 4, h: 6 + r() * 18, c: '#B39CCB' });
    out.push({ x: 40 + r() * 6, z, w: 4 + r() * 4, h: 6 + r() * 18, c: '#BFA2C9' });
  }
  return out;
})();
const WATER_Y = -16;

/** the low sun: it rides at the horizon behind him and climbs */
const SUN_EL: Key[] = [[0, 4.5], [FIST - 8, 13], [FIST, 19.5], [SKID, 22], [135, 25]];
const sunMat = () => once('br-sun', () => new THREE.MeshBasicMaterial({ color: new THREE.Color('#FFC27A').multiplyScalar(2.2), fog: false }));
const sunCore = () => once('br-sunCore', () => new THREE.MeshBasicMaterial({ color: new THREE.Color('#FFE7B8').multiplyScalar(2.6), fog: false }));
const Sun: React.FC<{ f: number }> = ({ f }) => {
  const D = 66;
  const el = (keys(SUN_EL, f) * Math.PI) / 180;
  const z = zAt(f) + 5 - D;
  const p = v(-10, 1.0 + D * Math.tan(el), z);
  return (
    <group position={p}>
      <mesh material={sunMat()} geometry={geo('br-sunDisc', () => new THREE.CircleGeometry(4.2, 48))} />
      <mesh position={[0, 0, 0.05]} material={sunCore()} geometry={geo('br-sunCoreDisc', () => new THREE.CircleGeometry(3.5, 48))} />
      <Halo p={[0, 0, 0.5]} s={30 + 6 * seg(f, FIST - 6, FIST + 6)} c="#FFB878" i={0.55 + 0.25 * seg(f, FIST - 6, FIST + 6)} id="brSunHalo" />
    </group>
  );
};

const Gulls: React.FC<{ f: number }> = ({ f }) => (
  <>
    {[0, 1, 2, 3].map((i) => {
      const x = 14 - ((f * (0.09 + 0.02 * i) + i * 7) % 30);
      const y = 7 + i * 1.3 + 0.3 * Math.sin(f / 9 + i);
      const z = zAt(f) - 16 - i * 5;
      const w = 0.6 * Math.sin(f * 0.35 + i);
      return (
        <group key={i} position={[x, y, z]} rotation={[0, Math.PI / 2, 0]}>
          {[-1, 1].map((s) => (
            <mesh key={s} position={[0, 0, s * 0.28]} rotation={[s * (0.35 + w), 0, 0]} material={plain('#F6F0F6', { roughness: 0.6 })} geometry={geo('br-gull', () => new THREE.BoxGeometry(0.12, 0.03, 0.56))} />
          ))}
        </group>
      );
    })}
  </>
);

/** two early cars: one passes us heading out, one comes back across the bridge */
const Traffic: React.FC<{ f: number }> = ({ f }) => (
  <>
    <group position={[-3.0, 0, 22 - 0.5 * f]} rotation={[0, Math.PI / 2, 0]}>
      <Car c="#E2463E" c2="#2B2A3A" f={f} spin={f * 0.8} />
    </group>
    <group position={[-5.8, 0, -40 + 0.42 * f]} rotation={[0, -Math.PI / 2, 0]}>
      <Car c="#F5C030" c2="#2B2A3A" f={f} spin={f * 0.7} />
    </group>
  </>
);

const DUST: Puff[] = (() => {
  const out: Puff[] = [];
  for (let f0 = SKID; f0 <= SKID + 8; f0 += 1.5) {
    const z = zAt(f0);
    const fade = 1 - seg(f0, SKID + 2, SKID + 8);
    out.push({ at: v(0.16, 0.18, z + 0.4), f0, dir: v(0.5, 0.35, -0.9), life: 28, size: 0.2, grow: 2.2, alpha: 0.28 * fade + 0.05, n: 5, rise: 0.15, seed: Math.round(f0 * 3) });
    out.push({ at: v(-0.15, 0.18, z - 0.2), f0: f0 + 0.7, dir: v(-0.5, 0.3, -0.8), life: 24, size: 0.16, grow: 2.0, alpha: 0.22 * fade + 0.04, n: 4, rise: 0.12, seed: Math.round(f0 * 7) });
  }
  return out;
})();

type Props = { f: number };
const BridgeProps: React.FC<{ shot: Shot; props: Props; rig?: RigView; cast?: CastView[] }> = ({ props: { f } }) => (
  <>
    <Sun f={f} />
    <Gulls f={f} />
    <Traffic f={f} />
    <Puffs f={f} puffs={DUST} tint={[0.95, 0.88, 0.92]} />
    {f >= CARD - 2 && <Confetti f={f} f0={CARD - 2} at={[0, 3.5, STOP_Z - 0.4]} n={80} spread={2.2} up={1.2} seed={10} />}
  </>
);

const CLOUDS = clouds(31, 8, -62, 34);

const Set: React.FC<{ f: number }> = ({ f }) => (
  <>
    <SunnyDay
      span={16}
      sun={[6, 5, 3]}
      sunC="#FFC6A0"
      sunI={2.5}
      sky={['#6F72D4', '#F2A2B8', '#FFD9A0']}
      fog={['#EDBBC0', 40, 100]}
      hemi={['#EEDDEF', '#5E5680', 1.1]}
      back={['#FFB27A', 1.3]}
    />
    <directionalLight position={[2, 3, 9]} color="#C9C2FF" intensity={0.7} />
    <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, WATER_Y, -20]} material={plain('#9590DE', { roughness: 0.18, metalness: 0.35 })} geometry={geo('br-water', () => new THREE.PlaneGeometry(260, 260))} />
    {SKY_BLDG.map((b, i) => (
      <mesh key={i} position={[b.x, WATER_Y + b.h / 2, b.z]} material={plain(b.c, { roughness: 0.9 })} geometry={geo('br-skyB', () => new THREE.BoxGeometry(1, 1, 1))} scale={[b.w, b.h, b.w]} />
    ))}
    <Deck />
    <Tower />
    {CABLE_X.map((x) => (
      <Cable key={x} x={x} />
    ))}
    {HANGERS.map((h, i) => (
      <mesh key={i} position={[h.x, h.h / 2 + 0.5, h.z]} material={plain(STEEL, { roughness: 0.5, metalness: 0.4 })} geometry={geo('br-hanger', () => new THREE.CylinderGeometry(0.025, 0.025, 1, 5))} scale={[1, h.h - 1, 1]} />
    ))}
    {[-62, -50, -22, -10, 2, 14, 26].map((z) => (
      <Lamp key={z} z={z} x={DECK_W1 - 0.15} side={1} />
    ))}
    <Clouds f={f} list={CLOUDS} c="#FFE3E6" i={1.0} />
  </>
);

const TZ: [number, number][] = [0, 12, 24, 36, 48, 56, 64, 72, 80, 90, 100, 135].map((f) => [f, zAt(f)]);

export const bridge: ClipDef<Props> = {
  id: 'run-9-3d',
  set: 'custom',
  Set,
  envAt: [0, 1.4, 2],
  remap: makeRemap(),
  character: 'blender',
  camera: camDef(
    {
      az: [[0, 12], [FIST, 10], [SKID, 16], [135, 20]],
      y: [[0, 0.95], [SKID, 1.0], [POSE + 4, 1.05], [135, 1.15]],
      dist: [[0, 5.4], [FIST - 6, 5.0], [FIST + 4, 5.6], [SKID, 5.4], [POSE + 4, 5.5], [135, 6.0]],
      ty: [[0, 1.45], [SKID, 1.35], [POSE + 4, 1.3], [135, 1.3]],
      tx: [[0, 0.25], [135, 0.2]],
      tz: TZ,
      fov: [[0, 38], [135, 38]],
    },
    [[FIST, 0.2], [POSE, 0.3]],
    [POSE],
  ),
  state: (shot: Shot) => ({ body: runner.body(shot), props: { f: shot.f } }),
  Props: BridgeProps as React.FC<{ shot: Shot; props: Props; rig?: RigView; cast?: CastView[] }>,
  words: [
    { f: 10, text: 'huff... puff...', x: 290, y: 1180, size: 80, rot: -8, dur: 16 },
    { f: FIST, text: 'GOOD MORNING!', x: 540, y: 560, size: 120, rot: -5, color: '#FFD064', dur: 20 },
    { f: SKID, text: 'SKRRT!', x: 800, y: 1300, size: 120, rot: 10, dur: 14 },
  ],
  shorts: true,
  cardLift: 0.12,
  card: { kind: 'ribbon', title: 'SUNRISE MILES', start: CARD, color: BLUE, dark: BLUE_D, pts: '+1.5' },
  fx: fxHits([[FIST, 0.2], [POSE, 0.3]], { bloom: 0.7 }),
};
