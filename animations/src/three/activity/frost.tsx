import React from 'react';
import * as THREE from 'three';
import { RigView } from '../blender/rig';
import { E, Key, clamp, keys, lerp, rng, seg } from '../kit/math';
import { ArmPose, blendArm, v } from '../kit/moves';
import { faceTimeline, makeRemap } from '../kit/rig';
import { CastView, ClipDef, Shot } from '../kit/stage';
import { Confetti, Sign, Sky, camDef, fxHits } from '../jokes/kit';
import { Glitter, Halo, Puff, Puffs, Snowfall, bark, geo, metric, once, plain, snowMaps, snowSoft, surface } from '../jokes/look';
import { Spruce } from '../jokes/suburb';
import { Peak } from '../jokes/nomap';
import { OnHead } from '../jokes/wear';
import { makeRunner } from './runner';

// run-2-3d · Frost Miles. A snowy trail through the spruces, snow coming down.
// He jogs along slower and slower as he freezes: arms hugged in, teeth
// chattering, a cap of snow growing on his head with icicles off its fringe
// (BRRR! 14, *chatter* 30). He clenches (38-44) and HEAT CHECK! (44): an orange
// blast, a melt ring across the snow, the snow cap blown off, steam pouring
// off him. Then a steaming sprint, kicking up snow (48-84), a skid to a stop
// (86) with a TSSSS... of steam (88), a squash and arms up in a V (99).
// Card 102. Same beats, words and footsteps as the cartoon run-2.

const HEAT = 44;
const SKID = 86;
const SQUASH = 95;
const UP = 99;
const CARD = 102;

const BLUE = '#5C7CF0';
const BLUE_D = '#3550B8';
const HOT = '#FFB36B';

const FALLS = [8.5, 17.3, 26.7, 36.7, 46.0, 50.0, 53.0, 56.0, 59.0, 62.0, 65.0, 68.0, 71.0, 74.0, 77.0, 80.8, 87.8];
const SPEED: Key[] = [[0, 0.07], [HEAT, 0.06], [HEAT + 4, 0.3, E.in], [78, 0.32], [86, 0.1, E.out], [98, 0, E.out]];
const Z0 = -10.0;

/** how frozen he is: creeps up as he jogs, gone in a blink at the heat check */
const frostAt = (f: number) => keys([[0, 0.1], [HEAT - 4, 1, E.in], [HEAT + 3, 0, E.out]], f);
const clench = (f: number) => (f < HEAT ? E.inOut(seg(f, HEAT - 6, HEAT - 1)) : 1 - E.out(seg(f, HEAT, HEAT + 5)));

// arms hugged across his chest, and the flex of the clench
const hug: ArmPose = { at: [-0.02, 0.4, 0.22], axis: [0.2, 1, 0.3], pole: [1, -0.6, -0.2], shape: 'fist' };
const flex: ArmPose = { at: [0.44, 0.62, 0.02], axis: [0, 1, 0], pole: [0.6, -0.8, -0.3], shape: 'fist' };

const face = faceTimeline(
  [[0, 'grit'], [HEAT - 7, 'strain'], [HEAT, 'pop'], [HEAT + 4, 'grin'], [52, 'strain'], [SKID - 1, 'wow'], [SQUASH - 1, 'grit'], [UP - 1, 'grin'], [112, 'happy'], [124, 'cocky']],
  { blinks: [20, 34, 106, 120] },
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
    const fr = frostAt(t);
    const cl = clench(t);
    if (fr > 0.01 || cl > 0.01) {
      const k = clamp(fr * 0.85);
      // shiver: a fast small shake side to side, hunched, shoulders up
      const sh = Math.sin(t * 2.6) * 0.012 * fr;
      p.pelvis = p.pelvis.clone().add(v(sh, 0, 0));
      p.torso = [p.torso[0] + 0.12 * k, p.torso[1] + Math.sin(t * 2.2) * 0.04 * fr, p.torso[2] + sh * 2];
      p.armL = blendArm(p.armL, { ...hug, at: [hug.at[0], hug.at[1] + 0.015 * Math.sin(t * 2.6), hug.at[2]] }, k);
      p.armR = blendArm(p.armR, { ...hug, at: [hug.at[0], hug.at[1] - 0.015 * Math.sin(t * 2.6), hug.at[2] - 0.03] }, k);
      p.shrug = lerp(p.shrug, 0.42, k);
      p.head = [p.head[0] + 0.1 * k, p.head[1], p.head[2]];
      p.armL = blendArm(p.armL, flex, cl);
      p.armR = blendArm(p.armR, flex, cl);
      p.torso = [lerp(p.torso[0], -0.1, cl), p.torso[1], p.torso[2]];
      p.shrug = lerp(p.shrug, 0.3, cl);
      p.head = [lerp(p.head[0], -0.2, cl), p.head[1], p.head[2]];
    }
    return p;
  },
});
const { zAt, run } = runner;
const STOP_Z = zAt(98);
const ARCH_Z = zAt(82);

// ---------------------------------------------------------------- props
/** the cap of snow on his head, growing as he freezes, with icicles hanging off its fringe */
const SnowCap: React.FC<{ k: number; f: number }> = ({ k, f }) => {
  if (k <= 0.02) return null;
  const lumps = [[0, 0.06, 0, 0.13], [0.07, 0.05, 0.03, 0.08], [-0.07, 0.05, -0.02, 0.085], [0.01, 0.1, -0.03, 0.08], [-0.02, 0.05, 0.04, 0.07]];
  const ice = once('fr-ice', () => new THREE.MeshPhysicalMaterial({ color: '#DDF3FF', roughness: 0.08, transmission: 0.35, thickness: 0.05, clearcoat: 1, emissive: '#7FB8E8', emissiveIntensity: 0.15 }));
  const icicles = [[-0.13, 0.07], [-0.1, 0.1], [0.1, 0.09], [0.13, 0.07]];
  return (
    <group>
      <group position={[0, 0.13, -0.02]} scale={[0.75 + 0.3 * k, 0.3 + 0.3 * k, 0.75 + 0.3 * k]}>
      {lumps.map(([x, y, z, r], i) => (
        <mesh key={i} position={[x, y, z]} castShadow material={snowSoft(15)} geometry={geo('fr-lump', () => new THREE.SphereGeometry(1, 18, 12))} scale={[r, r * 0.8, r]} />
      ))}
      {/* frost sparkle */}
      <mesh position={[0.02, 0.13 + 0.004 * Math.sin(f), 0.04]} material={plain('#FFFFFF', { emissive: '#CFEAFF', emissiveIntensity: 0.4 })} geometry={geo('fr-glint', () => new THREE.SphereGeometry(0.008, 6, 4))} />
      </group>
      {k > 0.45 &&
        icicles.map(([x, len], i) => {
          const g = seg(k, 0.45, 1);
          const l = len * 0.6 * g + 0.001;
          return <mesh key={i} position={[x, 0.1 - l / 2, 0.11 - Math.abs(x) * 0.5]} material={ice} geometry={geo('fr-icicle', () => new THREE.ConeGeometry(0.013, 1, 8).rotateX(Math.PI))} scale={[1, l, 1]} />;
        })}
    </group>
  );
};

/** chunks of the cap blown off by the heat check */
const CHUNKS = (() => {
  const r = rng(12);
  return Array.from({ length: 9 }, (_, i) => {
    const a = (i / 9) * Math.PI * 2 + r() * 0.5;
    const s = 1.2 + r() * 1.4;
    return { vx: Math.cos(a) * s, vz: Math.sin(a) * s, vy: 2.2 + r() * 1.6, r: 0.035 + r() * 0.04, spin: r() * 9 };
  });
})();
const CAP_AT = () => {
  const g = run(HEAT).ground;
  return v(g.x, 1.92, g.z + 0.05);
};

/** breath clouds while he's cold, smoke off him after the heat check, snow kicked up by the sprint and the skid */
const BREATH: Puff[] = [8.5, 17.3, 26.7, 36.7].map((f0, i) => {
  const g = run(f0).ground;
  return { at: v(g.x + 0.02, 1.68, g.z + 0.2), f0, dir: v(0.1, 0.08, 0.6), life: 22, size: 0.08, grow: 3.2, alpha: 0.6, n: 5, rise: 0.06, seed: 40 + i };
});
const STEAM: Puff[] = (() => {
  const out: Puff[] = [];
  for (let f0 = HEAT; f0 < 126; f0 += 1.5) {
    const g = run(Math.min(f0, 98)).ground;
    const fade = f0 < 86 ? 1 : f0 < 92 ? 1.3 : 1 - seg(f0, 100, 126);
    const sprint = seg(f0, HEAT + 4, HEAT + 8) * (1 - seg(f0, 84, 90));
    for (const [x, y, s] of [[0.2, 1.42, 1], [-0.2, 1.42, 7], [0, 1.85, 13]] as [number, number, number][]) {
      out.push({ at: v(g.x + x, y, g.z), f0, dir: v(x * 0.5, 0.7, -0.6 * sprint - 0.05), life: 26 + 10 * sprint, size: 0.1, grow: 3.4, alpha: 0.42 * fade, n: 2, rise: 0.25, seed: Math.round(f0 * 11) + s });
    }
  }
  return out;
})();
const KICKS: Puff[] = (() => {
  const out: Puff[] = [];
  FALLS.forEach((f0, i) => {
    if (f0 < HEAT || f0 > SKID) return;
    const g = run(f0).ground;
    const side = i % 2 ? -1 : 1;
    out.push({ at: v(g.x + side * 0.1, 0.05, g.z + 0.2), f0, dir: v(side * 0.3, 0.55, -1.1), life: 18, size: 0.07, grow: 2.2, alpha: 0.7, n: 5, rise: 0.05, seed: 60 + i });
  });
  for (let f0 = SKID; f0 <= SQUASH; f0 += 1.2) {
    const z = run(f0).ground.z;
    const fade = 1 - seg(f0, SKID + 2, SQUASH);
    out.push({ at: v(0.16, 0.06, z + 0.4), f0, dir: v(0.6, 0.7, 0.6), life: 26, size: 0.1, grow: 2.4, alpha: 0.75 * fade + 0.1, n: 6, rise: 0.04, seed: Math.round(f0 * 3) });
    out.push({ at: v(-0.15, 0.06, z - 0.2), f0: f0 + 0.6, dir: v(-0.6, 0.6, 0.4), life: 24, size: 0.09, grow: 2.2, alpha: 0.6 * fade + 0.08, n: 5, rise: 0.04, seed: Math.round(f0 * 7) });
  }
  return out;
})();
/** the big hiss of steam when he stops (TSSSS...) */
const HISS: Puff[] = Array.from({ length: 10 }, (_, i) => ({ at: v(-0.1 + (i % 3) * 0.1, 0.6 + (i % 4) * 0.35, STOP_Z - 0.1), f0: 88 + i * 0.8, dir: v(((i % 3) - 1) * 0.3, 1.2, -0.1), life: 34, size: 0.16, grow: 3.4, alpha: 0.45, n: 4, rise: 0.4, seed: 90 + i }));

type Props = { f: number };
const FrostProps: React.FC<{ shot: Shot; props: Props; rig?: RigView; cast?: CastView[] }> = ({ props: { f }, rig }) => {
  const fr = frostAt(f);
  const g = run(Math.min(f, 98)).ground;
  const capAt = CAP_AT();
  const ring = seg(f, HEAT, HEAT + 18);
  return (
    <>
      {f < HEAT && <OnHead head={rig?.head}><SnowCap k={fr} f={f} /></OnHead>}
      {f >= HEAT && f < HEAT + 40 &&
        CHUNKS.map((c, i) => {
          const a = (f - HEAT) / 30;
          const y = Math.max(0.03, capAt.y + c.vy * a - 4.9 * a * a);
          return <mesh key={i} position={[capAt.x + c.vx * a, y, capAt.z + c.vz * a]} rotation={[c.spin * a, i, c.spin * a * 0.7]} scale={c.r * (1 - seg(f, HEAT + 26, HEAT + 40))} castShadow material={snowSoft(15)} geometry={geo('fr-chunk', () => new THREE.IcosahedronGeometry(1, 1))} />;
        })}
      {/* the heat check: a warm flash and a ring of melt racing out across the snow */}
      {f >= HEAT - 2 && f < HEAT + 22 && (
        <>
          <pointLight position={[g.x, 1.4, g.z + 0.4]} color="#FF9A4A" intensity={9 * Math.max(0, 1 - seg(f, HEAT, HEAT + 16)) * seg(f, HEAT - 2, HEAT)} distance={6} decay={2} />
          <Halo p={[g.x, 1.3, g.z - 0.4]} s={0.8 + 2.6 * E.out(seg(f, HEAT, HEAT + 8))} c={HOT} i={0.25 * (1 - seg(f, HEAT + 1, HEAT + 12))} id="frHeat" />
        </>
      )}
      {f >= HEAT && f < HEAT + 20 && (
        <mesh position={[g.x, 0.03, g.z]} rotation={[-Math.PI / 2, 0, 0]} scale={0.3 + 4.2 * E.out(ring)} material={once('fr-ringM', () => new THREE.MeshBasicMaterial({ color: '#FFB36B', transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }))} geometry={geo('fr-ring', () => new THREE.RingGeometry(0.86, 1, 64))} />
      )}
      {/* a dark wet patch where the snow melted under him */}
      {f >= HEAT && <mesh position={[run(HEAT).ground.x, 0.016, run(HEAT).ground.z]} rotation={[-Math.PI / 2, 0, 0]} scale={0.2 + 0.75 * E.out(seg(f, HEAT, HEAT + 10))} material={plain('#8E9CB0', { roughness: 0.25, transparent: true, opacity: 0.55, depthWrite: false })} geometry={geo('fr-wet', () => new THREE.CircleGeometry(1, 40))} />}
      <Puffs f={f} puffs={BREATH} tint={[1.15, 1.18, 1.25]} />
      <Puffs f={f} puffs={STEAM} tint={[1.12, 1.1, 1.1]} />
      <Puffs f={f} puffs={HISS} tint={[1.15, 1.15, 1.18]} />
      <Puffs f={f} puffs={KICKS} tint={[1.2, 1.22, 1.3]} />
      {f >= CARD - 2 && <Confetti f={f} f0={CARD - 2} at={[0, 3.4, STOP_Z - 0.4]} n={90} spread={2.2} up={1.2} seed={5} />}
    </>
  );
};

// ---------------------------------------------------------------- the trail
const SUN = new THREE.Vector3(0.5, 0.5, 0.7).normalize();
const DRIFTS: [number, number, number, number, number, number][] = (() => {
  const r = rng(29);
  const out: [number, number, number, number, number, number][] = [];
  for (let i = 0; i < 60; i++) {
    const s = i % 2 ? 1 : -1;
    const z = -26 + (i / 60) * 40 + r() * 0.4;
    out.push([s * (1.05 + r() * 0.45), z, 0.35 + r() * 0.5, 0.07 + r() * 0.12, 0.45 + r() * 0.8, (r() - 0.5) * 0.6]);
  }
  return out;
})();
const PINES: [number, number, number][] = (() => {
  // thick on the far side of the trail; on the near side (where the camera rides) only far off or well behind
  const r = rng(5);
  const out: [number, number, number][] = [];
  for (let i = 0; i < 90; i++) {
    const near = r() < 0.4;
    const x = near ? 9 + r() * 8 : -(5 + r() * 14);
    const z = -40 + r() * 52;
    out.push([x, z, 1.0 + r() * 0.9 + (x < -10 ? 0.4 : 0)]);
  }
  for (let i = 0; i < 14; i++) out.push([2.8 + r() * 6, -38 + r() * 14, 1.3 + r() * 1.0]);
  return out;
})();

/** a wooden mile post by the trail with a cap of snow */
const MilePost: React.FC<{ p: [number, number, number]; text: string; yaw: number }> = ({ p, text, yaw }) => (
  <group position={p} rotation={[0, yaw, 0]}>
    <mesh position={[0, 0.55, 0]} castShadow receiveShadow material={surface('fr-post', bark(31), { bumpScale: 0.8, color: '#B0886A' })} geometry={geo('fr-postG', () => new THREE.BoxGeometry(0.1, 1.1, 0.1))} />
    <Sign p={[0, 1.0, 0.07]} w={0.6} h={0.32} text={text} bg="#F6EFE2" fg={BLUE_D} depth={0.04} />
    <mesh position={[0, 1.18, 0.07]} scale={[0.34, 0.05, 0.06]} material={snowSoft(16)} geometry={geo('fr-capG', () => new THREE.SphereGeometry(1, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2))} />
  </group>
);

/** the finish: two log posts, a snowy crossbar and a blue FINISH banner */
const Arch: React.FC<{ f: number }> = ({ f }) => {
  const logM = surface('fr-log', bark(74), { bumpScale: 1, color: '#B99A80' });
  const H = 2.75;
  const X = 2.0;
  return (
    <group position={[0, 0, ARCH_Z]}>
      {[-1, 1].map((s) => (
        <group key={s}>
          <mesh position={[s * X, H / 2, 0]} castShadow receiveShadow material={logM} geometry={geo('fr-archPost', () => new THREE.CylinderGeometry(0.11, 0.13, H, 14))} />
          <mesh position={[s * X, 0.1, 0]} scale={[0.4, 0.18, 0.4]} material={snowSoft(18)} geometry={geo('fr-archFoot', () => new THREE.SphereGeometry(1, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2))} />
        </group>
      ))}
      <mesh position={[0, H, 0]} rotation={[0, 0, Math.PI / 2]} castShadow receiveShadow material={logM} geometry={geo('fr-archBar', () => new THREE.CylinderGeometry(0.12, 0.12, 2 * X + 0.6, 14))} />
      <mesh position={[0, H + 0.1, 0]} scale={[X + 0.25, 0.08, 0.15]} castShadow material={snowSoft(17)} geometry={geo('fr-archSnow', () => new THREE.SphereGeometry(1, 24, 8, 0, Math.PI * 2, 0, Math.PI / 2))} />
      <group position={[0, H - 0.42, 0.02]} rotation={[0.04 * Math.sin(f * 0.12), 0, 0]}>
        <Sign w={2.6} h={0.56} text="FINISH" bg={BLUE} fg="#FFFFFF" depth={0.04} border={null} />
      </group>
      {[-1, 1].map((s) => (
        <mesh key={s} position={[s * 1.25, H - 0.1, 0]} material={plain('#2A2E3A', { roughness: 0.5 })} geometry={geo('fr-rope', () => new THREE.CylinderGeometry(0.01, 0.01, 0.22, 6))} />
      ))}
    </group>
  );
};

const Set: React.FC<{ f: number }> = ({ f }) => {
  const snow = surface('fr-snowField', snowMaps(11), { bumpScale: 0.9 });
  const trod = surface('fr-trod', snowMaps(19), { bumpScale: 1.4, color: '#C8D2E0' });
  const warm = seg(f, HEAT, HEAT + 8);
  return (
    <>
      <color attach="background" args={['#BFD6EE']} />
      <fog attach="fog" args={['#D3E2F2', 20, 70]} />
      <Sky top="#4A84CC" mid="#AFCBEA" low="#E2ECF7" />
      <Halo p={SUN.clone().multiplyScalar(40)} s={16} c="#FFE6C0" i={0.4} id="fr-sun" />
      <directionalLight position={SUN.clone().multiplyScalar(20)} target-position={[0, 0, 0]} color={new THREE.Color('#E6EEFF').lerp(new THREE.Color('#FFEBD0'), warm)} intensity={3.2} castShadow shadow-mapSize={[4096, 4096]} shadow-bias={-0.0004} shadow-normalBias={0.04} shadow-radius={3}>
        <orthographicCamera attach="shadow-camera" args={[-15, 15, 15, -15, 1, 60]} />
      </directionalLight>
      <hemisphereLight args={['#A4C4EE', '#E8F0FA', 0.9]} />
      <directionalLight position={[-6, 4, -10]} color="#B8CCFF" intensity={0.9} />
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, -10]} geometry={geo('fr-field', () => metric(new THREE.PlaneGeometry(120, 90), 2.4))} material={snow} receiveShadow />
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.012, -6]} geometry={geo('fr-trail', () => metric(new THREE.PlaneGeometry(1.9, 44), 1.4))} material={trod} receiveShadow />
      {DRIFTS.map(([x, z, sx, sy, sz, yaw], i) => (
        <mesh key={i} position={[x, 0, z]} rotation={[0, yaw, 0]} scale={[sx, sy, sz]} material={snowSoft(18)} receiveShadow castShadow geometry={geo('fr-drift', () => new THREE.SphereGeometry(1, 20, 8, 0, Math.PI * 2, 0, Math.PI / 2))} />
      ))}
      <Glitter f={f} n={1600} area={[-6, 6, -16, 8]} seed={52} tint={[8, 7.8, 7.4]} size={0.015} rate={0.3} />
      {PINES.map(([x, z, s], i) => (
        <Spruce key={i} p={[x, 0, z]} s={s} rot={i * 0.9} />
      ))}
      <MilePost p={[-1.55, 0, zAt(30) - 0.8]} text="1 MI" yaw={0.6} />
      <MilePost p={[-1.55, 0, zAt(64) - 1.5]} text="2 MI" yaw={0.6} />
      <Arch f={f} />
      <Peak p={[-26, 0, -62]} r={20} h={26} seed={3} />
      <Peak p={[-4, 0, -68]} r={24} h={34} seed={7} snow={0.36} />
      <Peak p={[20, 0, -60]} r={18} h={24} seed={11} />
      <Peak p={[40, 0, -66]} r={20} h={22} seed={13} snow={0.48} />
      {[[-18, -34, 22, 5, 10], [10, -36, 26, 6, 10], [34, -32, 18, 4, 9]].map(([x, z, sx, sy, sz], i) => (
        <mesh key={i} position={[x, -0.3, z]} scale={[sx, sy, sz]} material={snowSoft(21)} receiveShadow geometry={geo('fr-hill', () => new THREE.SphereGeometry(1, 40, 12, 0, Math.PI * 2, 0, Math.PI / 2))} />
      ))}
            <Snowfall f={f} n={900} min={[-5, 0, zAt(f) - 6]} size={[10, 5, 12]} fall={f < HEAT ? 0.2 : 0.14} flake={[0.008, 0.016]} tint={[1.35, 1.36, 1.42]} alpha={0.85} wind={[f > HEAT + 4 && f < 84 ? -0.05 : 0.12, 0.03]} seed={57} />
    </>
  );
};

const TZ: [number, number][] = [0, 12, 24, 36, 44, 52, 60, 68, 76, 84, 92, 100, 135].map((f) => [f, zAt(f) + 0.15]);

export const frost: ClipDef<Props> = {
  id: 'run-2-3d',
  set: 'custom',
  Set,
  envAt: [0, 1.4, 2],
  remap: makeRemap(),
  character: 'blender',
  camera: camDef(
    {
      az: [[0, 40], [30, 44], [HEAT, 46], [56, 54], [72, 50], [84, 46], [98, 48], [135, 54]],
      y: [[0, 1.75], [HEAT, 1.7], [60, 1.65], [84, 1.6], [100, 1.85], [135, 1.95]],
      dist: [[0, 4.0], [36, 3.7], [HEAT, 3.9], [52, 5.6], [78, 5.8], [90, 5.2], [104, 5.9], [135, 6.2]],
      ty: [[0, 1.15], [HEAT, 1.15], [56, 1.0], [84, 0.95], [100, 1.08], [135, 1.08]],
      tx: [[0, 0], [135, 0]],
      tz: TZ,
      fov: [[0, 38], [135, 38]],
    },
    [[HEAT, 0.7], [SKID, 0.25]],
    [HEAT],
  ),
  state: (shot: Shot) => ({ body: runner.body(shot), props: { f: shot.f } }),
  Props: FrostProps as React.FC<{ shot: Shot; props: Props; rig?: RigView; cast?: CastView[] }>,
  words: [
    { f: 14, text: 'BRRR!', x: 260, y: 640, size: 140, rot: -10, color: '#DFF3FF', dur: 22 },
    { f: 30, text: '*chatter*', x: 800, y: 900, size: 80, rot: 8, dur: 14 },
    { f: HEAT, text: 'HEAT CHECK!', x: 540, y: 470, size: 150, rot: -6, color: HOT, dur: 30 },
    { f: 88, text: 'TSSSS...', x: 790, y: 1380, size: 100, rot: 8, dur: 20 },
  ],
  shorts: true,
  cardLift: 0.12,
  card: { kind: 'ribbon', title: 'FROST MILES', start: CARD, color: BLUE, dark: BLUE_D, pts: '+1.5' },
  fx: fxHits([[HEAT, 0.7], [SKID, 0.25]], { bloom: 0.75 }),
};
