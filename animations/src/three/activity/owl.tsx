import React, { useMemo } from 'react';
import * as THREE from 'three';
import { RigView } from '../blender/rig';
import { E, Key, clamp, lerp, rng, seg } from '../kit/math';
import { v } from '../kit/moves';
import { faceTimeline, makeRemap } from '../kit/rig';
import { CastView, ClipDef, Shot } from '../kit/stage';
import { Confetti, Cyl, Sign, Sky, camDef, fxHits } from '../jokes/kit';
import { Halo, Puff, Puffs, geo, glow, once, plain } from '../jokes/look';
import { OnHead } from '../jokes/wear';
import { ParkTree, Track, grassMat } from './park';
import { makeRunner } from './runner';

// run-4-3d · Night Owl. A park track under the moon and stars, fireflies in
// the grass, his headlamp throwing a pool of light ahead. An owl flies along
// beside him: HOO HOO! (10). He side-eyes it and smirks (26-36): "oh, it's ON."
// (33). Turbo, ZOOOM! (44) and he's gone; the owl gapes, HOO?! (50), and falls
// away behind. A skid to a stop (86), a squash and arms up in a V (97) as a
// shooting star crosses the sky. Card 102. Same beats, words and footsteps as
// the cartoon run-4.

const TURBO = 44;
const SKID = 86;
const SQUASH = 93;
const UP = 97;
const CARD = 102;

const BLUE = '#5C7CF0';
const BLUE_D = '#3550B8';

const FALLS = [8.0, 15.9, 23.7, 31.3, 38.8, 45.7, 48.8, 51.8, 54.8, 57.8, 60.8, 63.8, 66.8, 69.8, 72.8, 75.8, 80.4, 87.3];
const SPEED: Key[] = [[0, 0.08], [TURBO - 4, 0.085], [TURBO + 2, 0.31, E.in], [76, 0.32], [86, 0.1, E.out], [98, 0, E.out]];
const Z0 = -10.0;

/** how much he's eyeing the owl */
const lookK = (f: number) => E.inOut(seg(f, 26, 30)) * (1 - E.inOut(seg(f, TURBO - 2, TURBO + 1)));

const face = faceTimeline(
  [[0, 'focus'], [27, 'cocky'], [TURBO - 2, 'grit'], [TURBO + 2, 'strain'], [SKID - 1, 'wow'], [SQUASH - 1, 'grit'], [UP - 1, 'grin'], [110, 'happy'], [122, 'cocky']],
  { blinks: [14, 40, 106, 120] },
);

const runner = makeRunner({
  falls: FALLS,
  speed: SPEED,
  from: [0, Z0],
  skid: SKID,
  squash: SQUASH,
  up: UP,
  face,
  hook: (t, p) => {
    const k = lookK(t);
    if (k > 0.001) {
      // a sideways look at the owl on his right, chin up a touch
      p.head = [lerp(p.head[0], -0.12, k), p.head[1] - 0.55 * k, p.head[2] + 0.06 * k];
      p.face.gaze = [lerp(p.face.gaze[0], -0.35, k), lerp(p.face.gaze[1], 0.02, k)];
    }
    return p;
  },
});
const { zAt, run } = runner;
const STOP_Z = zAt(98);

// ---------------------------------------------------------------- the owl
/** where the owl is: beside him on his right, then left behind after the turbo */
const owlAt = (f: number) => {
  const fly = (t: number) => Z0 + 0.2 + 0.085 * t;
  const z = f < TURBO ? zAt(f) + 0.25 : fly(f) + (zAt(TURBO) + 0.25 - fly(TURBO));
  const back = seg(f, TURBO + 2, 72);
  return v(-1.15 - 1.2 * E.out(back), 1.6 + 0.07 * Math.sin(f * 0.9) + 0.5 * back, z);
};

const Owl: React.FC<{ f: number }> = ({ f }) => {
  const body = plain('#8E73A8', { roughness: 0.85 });
  const wingM = plain('#7E6597', { roughness: 0.85 });
  const cream = plain('#EFE0CF', { roughness: 0.9 });
  const beak = plain('#F7A23A', { roughness: 0.5 });
  const flap = Math.sin(f * 0.9);
  const shock = seg(f, TURBO + 4, TURBO + 8) * (1 - seg(f, 70, 80));
  const p = owlAt(f);
  // the head turns to watch him: toward him alongside, then after him as he pulls away
  const him = run(Math.min(f, 98)).ground;
  const look = Math.atan2(him.x - p.x, him.z - p.z);
  const eye = (s: number) => (
    <group position={[s * 0.07, 0.07, 0.13]}>
      <mesh material={plain('#FFFFFF', { roughness: 0.3 })} geometry={geo('ow-eyeW', () => new THREE.SphereGeometry(0.06, 20, 14))} scale={[1, 1, 0.6]} />
      <mesh position={[0, 0, 0.03]} material={plain('#FFC94A', { roughness: 0.3, emissive: '#FFB020', emissiveIntensity: 0.35 })} geometry={geo('ow-iris', () => new THREE.SphereGeometry(0.044, 18, 12))} scale={[1, 1, 0.5]} />
      <mesh position={[0, 0, 0.05]} scale={lerp(1, 0.45, shock)} material={plain('#16121E', { roughness: 0.2 })} geometry={geo('ow-pupil', () => new THREE.SphereGeometry(0.026, 14, 10))} />
      <mesh position={[-0.012, 0.015, 0.064]} material={glow('#FFFFFF', 2)} geometry={geo('ow-glint', () => new THREE.SphereGeometry(0.008, 8, 6))} />
    </group>
  );
  return (
    <group position={p} rotation={[0.25, 0, 0.12 * Math.sin(f * 0.45)]}>
      {/* body and belly */}
      <mesh material={body} castShadow geometry={geo('ow-body', () => new THREE.SphereGeometry(0.17, 24, 18))} scale={[1, 1.25, 0.95]} />
      <mesh position={[0, -0.04, 0.09]} material={cream} geometry={geo('ow-belly', () => new THREE.SphereGeometry(0.12, 20, 14))} scale={[1, 1.2, 0.7]} />
      {/* wings: big flaps */}
      {[-1, 1].map((s) => (
        <group key={s} position={[s * 0.14, 0.06, -0.02]} rotation={[0, 0, s * (0.2 + 0.75 * flap)]}>
          <mesh position={[s * 0.2, 0, 0]} material={wingM} castShadow geometry={geo('ow-wing', () => new THREE.SphereGeometry(0.2, 18, 10))} scale={[1.15, 0.16, 0.55]} />
        </group>
      ))}
      {/* the head turned to watch him */}
      <group position={[0, 0.2, 0]} rotation={[-0.25, clamp(look, -1.6, 1.6), 0]}>
        <mesh material={body} castShadow geometry={geo('ow-head', () => new THREE.SphereGeometry(0.15, 24, 18))} scale={[1.1, 0.95, 1]} />
        <mesh position={[0, 0.05, 0.08]} material={cream} geometry={geo('ow-disc', () => new THREE.SphereGeometry(0.13, 22, 14))} scale={[1.15, 0.72, 0.6]} />
        {eye(-1)}
        {eye(1)}
        <mesh position={[0, -0.005, 0.15]} rotation={[Math.PI / 2 + 0.3, 0, 0]} material={beak} geometry={geo('ow-beak', () => new THREE.ConeGeometry(0.025, 0.06, 10))} />
        {shock > 0.5 && <mesh position={[0, -0.04, 0.14]} material={plain('#16121E')} geometry={geo('ow-mouth', () => new THREE.SphereGeometry(0.016, 10, 8))} />}
        {[-1, 1].map((s) => (
          <mesh key={s} position={[s * 0.1, 0.15, 0.0]} rotation={[0, 0, -s * 0.35]} material={body} geometry={geo('ow-tuft', () => new THREE.ConeGeometry(0.035, 0.09, 10))} />
        ))}
      </group>
      {[-1, 1].map((s) => (
        <mesh key={s} position={[s * 0.05, -0.22, 0.02]} rotation={[0.6, 0, 0]} material={beak} geometry={geo('ow-foot', () => new THREE.CylinderGeometry(0.012, 0.008, 0.07, 8))} />
      ))}
    </group>
  );
};

/** the headlamp: a band round his head and a lamp on the front that throws a beam ahead */
const Headlamp: React.FC<{ f: number }> = ({ f }) => {
  const boost = seg(f, TURBO, TURBO + 4) * (1 - seg(f, 80, 86));
  return (
    <>
      <mesh position={[0, 0.095, -0.005]} rotation={[Math.PI / 2 + 0.18, 0, 0]} material={plain('#2B2340', { roughness: 0.7 })} geometry={geo('ow-band', () => new THREE.TorusGeometry(0.128, 0.012, 8, 36))} />
      <mesh position={[0, 0.11, 0.125]} rotation={[-0.2, 0, 0]} material={plain('#3B3456', { roughness: 0.4 })} geometry={geo('ow-lampBox', () => new THREE.BoxGeometry(0.07, 0.05, 0.035))} />
      <mesh position={[0, 0.112, 0.144]} rotation={[-0.2, 0, 0]} material={glow('#FFF6C9', 4)} geometry={geo('ow-lens', () => new THREE.CircleGeometry(0.018, 18))} />
      <Halo p={[0, 0.115, 0.18]} s={0.09 + 0.06 * boost} c="#FFF2C0" i={0.7 + 0.3 * boost} id="owLampHalo" />
    </>
  );
};

/** the beam: a spotlight from his head down the track ahead of him */
const Beam: React.FC<{ head?: THREE.Vector3; f: number }> = ({ head, f }) => {
  const target = useMemo(() => new THREE.Object3D(), []);
  if (!head) return null;
  const g = run(Math.min(f, 98)).ground;
  const ahead = f < SKID ? 3.4 : 2.2;
  target.position.set(g.x, 0, g.z + ahead);
  target.updateMatrixWorld();
  return (
    <>
      <primitive object={target} />
      <spotLight position={[head.x, head.y + 0.08, head.z + 0.12]} target={target} angle={0.42} penumbra={0.6} color="#FFF1C8" intensity={26} distance={0} decay={2} castShadow shadow-mapSize={[1024, 1024]} shadow-bias={-0.0004} />
    </>
  );
};

const FIREFLIES = (() => {
  const r = rng(6);
  return Array.from({ length: 46 }, () => ({ x: (r() < 0.5 ? -1 : 1) * (3.4 + r() * 5), y: 0.3 + r() * 1.4, z: -22 + r() * 30, ph: r() * 9, sp: 0.08 + r() * 0.1 }));
})();
const Fireflies: React.FC<{ f: number }> = ({ f }) => (
  <>
    {FIREFLIES.map((ff, i) => {
      const tw = 0.5 + 0.5 * Math.sin(f * ff.sp + ff.ph);
      return <Halo key={i} p={[ff.x + 0.3 * Math.sin(f * 0.05 + i), ff.y + 0.15 * Math.cos(f * 0.07 + i), ff.z]} s={0.12 + 0.12 * tw} c="#FFE98A" i={0.3 + 0.7 * tw} id={`owFly${i % 6}`} />;
    })}
  </>
);

const DUST: Puff[] = (() => {
  const out: Puff[] = [];
  FALLS.forEach((f0, i) => {
    if (f0 < TURBO || f0 > SKID) return;
    const g = run(f0).ground;
    out.push({ at: v(g.x + (i % 2 ? -0.1 : 0.1), 0.04, g.z + 0.1), f0, dir: v(0, 0.3, -0.9), life: 20, size: 0.08, grow: 2.4, alpha: 0.35, n: 3, rise: 0.06, seed: 30 + i });
  });
  for (let f0 = SKID; f0 <= SQUASH; f0 += 1.5) {
    const z = run(f0).ground.z;
    const fade = 1 - seg(f0, SKID + 2, SQUASH);
    out.push({ at: v(0.16, 0.06, z + 0.4), f0, dir: v(0.5, 0.35, -0.9), life: 30, size: 0.22, grow: 2.2, alpha: 0.25 * fade + 0.05, n: 5, rise: 0.15, seed: Math.round(f0 * 3) });
    out.push({ at: v(-0.15, 0.06, z - 0.2), f0: f0 + 0.7, dir: v(-0.5, 0.3, -0.8), life: 26, size: 0.18, grow: 2.0, alpha: 0.2 * fade + 0.04, n: 4, rise: 0.12, seed: Math.round(f0 * 7) });
  }
  return out;
})();
/** feathers shaken loose when the owl gets the shock of its life */
const FEATHERS: Puff[] = [0, 1, 2].map((i) => ({ at: owlAt(TURBO + 5 + i), f0: TURBO + 5 + i, dir: v(0.2, 0.3, -0.3), life: 30, size: 0.03, grow: 0.6, alpha: 0.9, n: 4, rise: -0.2, seed: 70 + i }));

const ShootingStar: React.FC<{ f: number }> = ({ f }) => {
  const u = seg(f, 96, 110);
  if (u <= 0 || u >= 1) return null;
  const a = v(-14, 16, STOP_Z - 26);
  const b = v(4, 10, STOP_Z - 24);
  const p = a.clone().lerp(b, u);
  const dir = b.clone().sub(a).normalize();
  const o = 1 - seg(u, 0.7, 1);
  const m = once('ow-trail', () => new THREE.MeshBasicMaterial({ color: new THREE.Color(2, 2, 1.8), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
  m.opacity = 0.7 * o;
  const q = new THREE.Quaternion().setFromUnitVectors(v(1, 0, 0), dir);
  return (
    <>
      <Halo p={p} s={1.4} c="#FFF6D0" i={o} id="owStar" />
      <mesh position={p.clone().sub(dir.clone().multiplyScalar(1.6))} quaternion={q} material={m} geometry={geo('ow-trailG', () => new THREE.PlaneGeometry(3.2, 0.06))} />
    </>
  );
};

type Props = { f: number };
const OwlProps: React.FC<{ shot: Shot; props: Props; rig?: RigView; cast?: CastView[] }> = ({ props: { f }, rig }) => (
  <>
    <OnHead head={rig?.head}>
      <Headlamp f={f} />
    </OnHead>
    <Beam head={rig?.head?.pos} f={f} />
    {f < 100 && <Owl f={f} />}
    <Fireflies f={f} />
    <Puffs f={f} puffs={DUST} tint={[0.45, 0.45, 0.62]} />
    <Puffs f={f} puffs={FEATHERS} tint={[0.9, 0.8, 1.0]} />
    <ShootingStar f={f} />
    {f >= CARD - 2 && <Confetti f={f} f0={CARD - 2} at={[0, 3.4, STOP_Z - 0.4]} n={80} spread={2.2} up={1.2} seed={5} />}
  </>
);

// ---------------------------------------------------------------- the park at night
const TREES = (() => {
  const r = rng(8);
  const out: { p: [number, number, number]; s: number; pine: boolean }[] = [];
  for (let z = -32; z < 14; z += 2.4 + r() * 2) {
    for (const side of [-1, 1]) {
      if (r() < 0.3) continue;
      const x = side < 0 ? -(5 + r() * 6) : 10 + r() * 5;
      out.push({ p: [x, 0, z + r()], s: 1.2 + r() * 0.9, pine: r() < 0.4 });
    }
  }
  return out;
})();

/** an old park lamp: a dark post and a warm lantern */
const Lamp: React.FC<{ p: [number, number, number] }> = ({ p }) => (
  <group position={p}>
    <Cyl p={[0, 1.4, 0]} r={0.05} r2={0.035} h={2.8} c="#22243A" o={{ m: 0.6, r: 0.4 }} />
    <Cyl p={[0, 2.92, 0]} r={0.14} r2={0.05} h={0.22} c="#22243A" o={{ m: 0.6, r: 0.4 }} />
    <mesh position={[0, 2.72, 0]} material={glow('#FFD58A', 2.6)} geometry={geo('ow-lantern', () => new THREE.SphereGeometry(0.11, 16, 12))} />
    <pointLight position={[0, 2.6, 0]} color="#FFC870" intensity={5} distance={7} decay={2} />
    <Halo p={[0, 2.72, 0]} s={1.1} c="#FFC870" i={0.5} id="owLampPost" />
  </group>
);

const MOON = new THREE.Vector3(-14, 15, -30);
const Set: React.FC<{ f: number }> = ({ f }) => (
  <>
    <color attach="background" args={['#141838']} />
    <fog attach="fog" args={['#161B40', 14, 46]} />
    <Sky top="#0B0E2A" mid="#1E2556" low="#2B3368" stars={420} moon={[MOON.x, MOON.y, MOON.z]} />
    <Halo p={MOON} s={9} c="#B8C8FF" i={0.35} id="owMoonHalo" />
    {/* moonlight: cool and from behind his right, with a soft fill */}
    <directionalLight position={MOON.clone().normalize().multiplyScalar(20)} target-position={[0, 0, 0]} color="#9FB2FF" intensity={1.5} castShadow shadow-mapSize={[4096, 4096]} shadow-bias={-0.0004} shadow-normalBias={0.03}>
      <orthographicCamera attach="shadow-camera" args={[-15, 15, 15, -15, 1, 60]} />
    </directionalLight>
    <hemisphereLight args={['#6A78C8', '#22283C', 1.2]} />
    <directionalLight position={[8, 4, 9]} color="#A8B4FF" intensity={1.2} />
    <directionalLight position={[-4, 3, -6]} color="#FFC890" intensity={0.6} />
    <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.01, -10]} material={grassMat(26, 'ow-grass', '#3E6A4A')} receiveShadow geometry={geo('ow-ground', () => new THREE.PlaneGeometry(90, 90))} />
    <Track z0={-30} z1={24} width={6.1} lanes={5} color="#2E3A6E" />
    {TREES.map((tr, i) => (
      <ParkTree key={i} p={tr.p} s={tr.s} c={tr.pine ? '#2E5440' : '#34604A'} pine={tr.pine} />
    ))}
    {[-22, -12, -2, 8].map((z, i) => (
      <Lamp key={i} p={[i % 2 ? 3.9 : -3.9, 0, z]} />
    ))}
    <Sign p={[3.7, 0.42, zAt(24) + 0.6]} rot={[0, -Math.PI / 2 + 0.4, 0]} w={0.9} h={0.42} text="1 MI" bg="#E9E6F6" fg={BLUE_D} depth={0.04} />
    <Sign p={[3.7, 0.42, zAt(62) + 0.6]} rot={[0, -Math.PI / 2 + 0.4, 0]} w={0.9} h={0.42} text="2 MI" bg="#E9E6F6" fg={BLUE_D} depth={0.04} />
    {/* far hills, dark against the sky */}
    {[[-14, -40, 14, 3.2], [8, -42, 16, 4], [26, -38, 12, 3]].map(([x, z, s, h], i) => (
      <mesh key={i} position={[x, -0.3, z]} scale={[s, h, s * 0.6]} material={plain('#1C2A3A', { roughness: 1 })} geometry={geo('ow-hill', () => new THREE.SphereGeometry(1, 32, 16, 0, Math.PI * 2, 0, Math.PI / 2))} />
    ))}
  </>
);

const TZ: [number, number][] = [0, 12, 24, 36, 44, 52, 60, 68, 76, 84, 92, 100, 135].map((f) => [f, zAt(f) + 0.15]);

export const owl: ClipDef<Props> = {
  id: 'run-4-3d',
  set: 'custom',
  Set,
  envAt: [0, 1.4, 2],
  remap: makeRemap(),
  character: 'blender',
  camera: camDef(
    {
      az: [[0, 50], [26, 46], [TURBO, 48], [56, 54], [72, 50], [84, 46], [98, 48], [135, 54]],
      y: [[0, 1.75], [TURBO, 1.7], [60, 1.65], [84, 1.6], [100, 1.85], [135, 1.95]],
      dist: [[0, 4.6], [30, 4.3], [TURBO, 4.6], [54, 6.0], [78, 5.8], [90, 5.2], [104, 5.9], [135, 6.2]],
      ty: [[0, 1.3], [TURBO, 1.25], [56, 1.05], [84, 0.95], [100, 1.08], [135, 1.08]],
      tx: [[0, -0.45], [TURBO + 8, -0.6], [62, 0], [135, 0]],
      tz: TZ,
      fov: [[0, 38], [135, 38]],
    },
    [[TURBO, 0.4], [SKID, 0.25]],
    [TURBO],
  ),
  state: (shot: Shot) => ({ body: runner.body(shot), props: { f: shot.f } }),
  Props: OwlProps as React.FC<{ shot: Shot; props: Props; rig?: RigView; cast?: CastView[] }>,
  words: [
    { f: 10, text: 'HOO HOO!', x: 290, y: 560, size: 110, rot: -10, color: '#E9D9C9', dur: 20 },
    { f: 33, text: "oh, it's ON.", x: 760, y: 640, size: 96, rot: 6, dur: 18 },
    { f: TURBO, text: 'ZOOOM!', x: 740, y: 1180, size: 150, rot: 10, color: '#FFD064', dur: 26 },
    { f: TURBO + 6, text: 'HOO?!', x: 300, y: 620, size: 110, rot: -6, color: '#E9D9C9', dur: 18 },
  ],
  shorts: true,
  cardLift: 0.12,
  card: { kind: 'ribbon', title: 'NIGHT OWL', start: CARD, color: BLUE, dark: BLUE_D, pts: '+1.5' },
  fx: fxHits([[TURBO, 0.4], [SKID, 0.25]], { bloom: 0.85 }),
};
