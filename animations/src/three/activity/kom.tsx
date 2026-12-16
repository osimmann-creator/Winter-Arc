import React, { useMemo } from 'react';
import * as THREE from 'three';
import { RigView } from '../blender/rig';
import { E, Key, clamp, keys, lerp, noise1, rng, seg } from '../kit/math';
import { ARMS, ArmPose, blendArm, v } from '../kit/moves';
import { faceTimeline, lookAt, makeRemap } from '../kit/rig';
import { CastView, ClipDef, Shot } from '../kit/stage';
import { Box, Confetti, Cyl, Sign, camDef, fxHits } from '../jokes/kit';
import { Halo, geo, plain } from '../jokes/look';
import { OnHead } from '../jokes/wear';
import { ParkTree, SunnyDay, Clouds } from './park';
import { BARS, Bicycle, Helmet, WHEEL_R, bikeMatrix, ride } from './cycle';

// bike-1-3d · King of the Mountain. An alpine pass at 12%: he grinds up out
// of the saddle, the bike rocking side to side, HNNNG... (10), sweat flicking
// off. He crests under the polka-dot KOM arch with the fans going wild,
// SUMMIT! (44), sits down, a fist pump (50), then NO HANDS! (60), both arms
// up, a double biceps (78) as the road tips over the top, and a wink (90).
// Card 98. Same beats as the cartoon bike-1.

const SUMMIT = 44;
const FIST = 50;
const NOHANDS = 60;
const FLEX = 78;
const WINK = 90;
const CARD = 98;

const BIKE_C = '#24A6AF';
const BIKE_D = '#16616B';
const Z0 = -5;

const SPEED: Key[] = [[0, 0.075], [SUMMIT - 2, 0.075], [SUMMIT + 10, 0.15, E.inOut], [140, 0.16]];
const CAD: Key[] = [[0, 0.2], [SUMMIT - 2, 0.2], [SUMMIT + 8, 0.24, E.inOut], [140, 0.24]];
const integrate = (k: Key[]) => {
  const out = [0];
  for (let i = 0; i < 200; i++) out.push(out[i] + keys(k, i + 0.5));
  return (t: number) => {
    const i = clamp(Math.floor(t), 0, 199);
    return lerp(out[i], out[i + 1], t - i);
  };
};
const dist = integrate(SPEED);
const crank = integrate(CAD);
const zAt = (t: number) => Z0 + dist(t);
const ZS = zAt(SUMMIT);

// ---------------------------------------------------------------- the road: 12% up to the crest, then gently down
const S1 = 0.12;
const S2 = -0.045;
const W = 1.6;
const A = -S1 * W - ((S2 - S1) * W) / 4;
export const roadY = (z: number) => {
  const d = z - ZS;
  if (d < -W) return A + S1 * (d + W);
  if (d > W) return A + W * (S1 + S2) + S2 * (d - W);
  const u = d + W;
  return A + S1 * u + ((S2 - S1) * u * u) / (4 * W);
};
const slope = (z: number) => (roadY(z + 0.05) - roadY(z - 0.05)) / 0.1;

const stand = (t: number) => 1 - E.inOut(seg(t, SUMMIT, SUMMIT + 6));
const rock = (t: number) => -0.12 * Math.sin(crank(t)) * stand(t);

const frameAt = (t: number) => {
  const z = zAt(t);
  const g = v(0, roadY(z), z);
  const p = Math.atan(slope(z));
  return { m: bikeMatrix(g, p, rock(t)), upright: bikeMatrix(g, p, 0), z };
};

// ---------------------------------------------------------------- him
const PUMP: ArmPose = { ...ARMS.up, at: [0.36, 1.18, 0.12] };
const face = faceTimeline(
  [[0, 'grit'], [16, 'strain'], [SUMMIT - 1, 'pop'], [SUMMIT + 3, 'grin'], [NOHANDS - 1, 'wow'], [FLEX - 1, 'grin'], [WINK - 3, 'cocky']],
  { blinks: [24, 70, 112, 126], wink: { t: WINK, side: 'L' } },
);

const body = (shot: Shot) => {
  const t = shot.t;
  const { m, upright } = frameAt(t);
  const th = crank(t);
  const st = stand(t);
  const gripR = 1 - E.in(seg(t, FIST - 4, FIST + 1));
  const gripL = 1 - E.in(seg(t, NOHANDS - 4, NOHANDS + 1));
  const kFist = E.back(seg(t, FIST - 2, FIST + 3));
  const kUp = E.back(seg(t, NOHANDS - 2, NOHANDS + 3));
  const kFlex = E.back(seg(t, FLEX - 3, FLEX + 2));
  const pump = 0.05 * Math.sin(seg(t, FIST, NOHANDS) * Math.PI * 3) * (1 - seg(t, NOHANDS - 3, NOHANDS));
  let armR = blendArm(BARS, { ...PUMP, at: [PUMP.at[0], PUMP.at[1] + pump, PUMP.at[2]] }, clamp(kFist, 0, 1.1));
  armR = blendArm(armR, ARMS.up, kUp);
  armR = blendArm(armR, ARMS.flexBig, kFlex);
  let armL = blendArm(BARS, ARMS.up, kUp);
  armL = blendArm(armL, ARMS.flexBig, kFlex);
  // lean: well forward over the bars on the climb, up straight once the hands are off
  const lean = lerp(lerp(0.5, 0.62, st), 0.04, E.inOut(seg(t, NOHANDS - 4, NOHANDS + 2))) + (st > 0 ? 0.03 * Math.sin(th * 2) * st : 0);
  const sway = 0.07 * Math.sin(th) * st;
  const torso: [number, number, number] = [lean - 0.08 * kFlex, sway, -0.4 * rock(t)];
  const la = lookAt(shot.cam.az, E.inOut(seg(t, FIST - 2, FIST + 6)));
  const fwd = -0.85 * lean;
  const head: [number, number, number] = [lerp(fwd + 0.05, fwd - 0.08, seg(t, 10, 30)) + 0.04 * Math.sin(th * 2) * st, lerp(-sway, la.yaw, seg(t, FIST - 2, FIST + 6)), 0];
  const fc = face(t);
  if (t > FIST) fc.gaze = la.gaze;
  return ride({ m, upright, th, stand: st, rock: rock(t), torso, head, face: fc, armL, armR, grip: { L: gripL, R: gripR }, shrug: lerp(0.3, 0.15, 1 - st) + 0.15 * kFlex });
};

// ---------------------------------------------------------------- the mountain
const terrainH = (x: number, z: number) => {
  const ax = Math.abs(x);
  const edge = clamp((ax - 2.6) / 1.4);
  const n = noise1(x * 0.13 + z * 0.05, 3) * 1.4 + noise1(x * 0.4 + z * 0.33, 5) * 0.35;
  if (x > 0) return edge * ((ax - 2.6) * 0.55 + n * edge) - 0.02;
  return edge * (-(ax - 2.6) * 0.42 + n * 0.7 * edge) - 0.02;
};
const Terrain: React.FC = () => {
  const g = geo('kom-terrain', () => {
    const nx = 70;
    const nz = 80;
    const gg = new THREE.PlaneGeometry(100, 110, nx, nz).rotateX(-Math.PI / 2).translate(0, 0, -15);
    const pos = gg.attributes.position;
    const col = new Float32Array(pos.count * 3);
    const c = new THREE.Color();
    const grass = new THREE.Color('#5E9A4C');
    const grass2 = new THREE.Color('#7FAF55');
    const rock = new THREE.Color('#8C8780');
    const snow = new THREE.Color('#F2F6FA');
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      const h = terrainH(x, z);
      pos.setY(i, roadY(z) + h);
      const k = noise1(x * 0.3 + z * 0.2, 9) * 0.5 + 0.5;
      c.copy(grass).lerp(grass2, k);
      if (x > 0) c.lerp(rock, clamp((h - 2.5) / 3)).lerp(snow, clamp((h - 11) / 3));
      col.set([c.r, c.g, c.b], i * 3);
    }
    gg.setAttribute('color', new THREE.BufferAttribute(col, 3));
    gg.computeVertexNormals();
    return gg;
  });
  const m = plain('#FFFFFF', { vertexColors: true, roughness: 0.95, flatShading: true });
  return <mesh geometry={g} material={m} receiveShadow />;
};

const Road: React.FC = () => {
  const strip = (key: string, x0: number, x1: number, lift: number, dash = 0) =>
    geo(key, () => {
      const pts: number[] = [];
      const idx: number[] = [];
      let n = 0;
      for (let z = -60; z <= 40; z += 0.5) {
        if (dash && Math.floor((z + 60) / dash) % 2) continue;
        const y0 = roadY(z) + lift;
        const y1 = roadY(z + 0.5) + lift;
        pts.push(x0, y0, z, x1, y0, z, x0, y1, z + 0.5, x1, y1, z + 0.5);
        idx.push(n, n + 2, n + 1, n + 1, n + 2, n + 3);
        n += 4;
      }
      const gg = new THREE.BufferGeometry();
      gg.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
      gg.setIndex(idx);
      gg.computeVertexNormals();
      return gg;
    });
  return (
    <>
      <mesh geometry={strip('kom-road', -1.7, 1.7, 0.01)} material={plain('#4E5059', { roughness: 0.9 })} receiveShadow />
      <mesh geometry={strip('kom-lineL', 1.5, 1.58, 0.015)} material={plain('#F4F4F0', { roughness: 0.7 })} receiveShadow />
      <mesh geometry={strip('kom-lineR', -1.58, -1.5, 0.015)} material={plain('#F4F4F0', { roughness: 0.7 })} receiveShadow />
      <mesh geometry={strip('kom-mid', -0.05, 0.05, 0.015, 1.5)} material={plain('#F2C230', { roughness: 0.7 })} receiveShadow />
    </>
  );
};

/** fans' names for the riders, painted on the road */
const Painted: React.FC = () => (
  <>
    {([['ALLEZ!', -1.2], ['GO FLEX', 3.6]] as [string, number][]).map(([text, dz], i) => {
      const z = ZS + dz;
      return (
        <group key={i} position={[0, roadY(z) + 0.02, z]} rotation={[-Math.PI / 2 + Math.atan(slope(z)), 0, i ? 0 : Math.PI]}>
          <Sign w={2.2} h={0.6} text={text} bg="#4E5059" fg="#F4F4F0" depth={0} radius={1} border={null} />
        </group>
      );
    })}
  </>
);

const PEAKS = (() => {
  const r = rng(17);
  return Array.from({ length: 9 }, (_, i) => ({ x: -44 + i * 11 + (r() - 0.5) * 5, h: 16 + r() * 14, w: 9 + r() * 5, dz: r() * 8 }));
})();
const Peaks: React.FC<{ z: number }> = ({ z }) => (
  <group position={[0, roadY(z) - 10, z - 58]}>
    {PEAKS.map((p, i) => (
      <group key={i} position={[p.x, 0, -p.dz]}>
        <mesh position={[0, p.h / 2, 0]} material={plain('#7C8AA0', { roughness: 0.95, flatShading: true })} geometry={geo(`kom-peak${i}`, () => new THREE.ConeGeometry(p.w, p.h, 6))} />
        <mesh position={[0, p.h * 0.83, 0]} material={plain('#F4F8FC', { roughness: 0.8, flatShading: true })} geometry={geo(`kom-cap${i}`, () => new THREE.ConeGeometry(p.w * 0.34 + 0.05, p.h * 0.34, 6))} />
      </group>
    ))}
  </group>
);

const TREES = (() => {
  const r = rng(29);
  const out: { x: number; z: number; s: number }[] = [];
  for (let i = 0; i < 70; i++) {
    const side = r() < 0.6 ? -1 : 1;
    const x = side * (4 + r() * (side < 0 ? 24 : 9));
    const z = -45 + r() * 80;
    if (Math.abs(z - ZS) < 3 && Math.abs(x) < 6) continue;
    out.push({ x, z, s: 1.1 + r() * 1.3 });
  }
  return out;
})();

const Posts: React.FC = () => (
  <>
    {Array.from({ length: 30 }).map((_, i) => {
      const z = -40 + i * 2.6;
      return <Box key={i} p={[-2.0, roadY(z) + 0.3, z]} s={[0.12, 0.6, 0.12]} c="#F4F4F0" r={0.02} />;
    })}
  </>
);

export const Mountain: React.FC<{ f: number }> = ({ f }) => {
  const clouds = useMemo(() => [{ x: -14, y: 14, z: -40, s: 3 }, { x: 10, y: 17, z: -46, s: 4 }, { x: 24, y: 12, z: -30, s: 2.6 }, { x: -30, y: 18, z: -50, s: 3.6 }], []);
  const z = zAt(f);
  return (
    <>
      <SunnyDay span={20} sun={[5, 12, 14]} sunI={2.9} sky={['#3E86D8', '#9CCBF2', '#DCEEFA']} fog={['#CFE3F2', 34, 90]} hemi={['#D6EAFF', '#5E7A48', 1.1]} back={['#FFE6C0', 0.9]} />
      <Peaks z={z} />
      <group position={[0, roadY(z), z]}>
        <Clouds f={f} list={clouds} />
      </group>
      <Terrain />
      <Road />
      <Painted />
      <Posts />
      {TREES.map((t, i) => (
        <ParkTree key={i} p={[t.x, roadY(t.z) + terrainH(t.x, t.z) - 0.05, t.z]} s={t.s} pine c={i % 3 ? '#2F6B45' : '#3B7D4E'} />
      ))}
      {/* 12% sign by the road early on */}
      <group position={[2.15, roadY(Z0 + 1.6), Z0 + 1.6]}>
        <Cyl p={[0, 0.9, 0]} r={0.035} h={1.8} c="#B9BCC6" o={{ m: 0.6, r: 0.3 }} n={10} />
        <group position={[0, 1.75, 0.04]} rotation={[0, -0.25, Math.PI / 4]}>
          <Box s={[0.66, 0.66, 0.03]} c="#F2C230" r={0.02} />
        </group>
        <group position={[0, 1.75, 0.065]} rotation={[0, -0.25, 0]}>
          <Sign w={0.62} h={0.32} text="12%" bg="#F2C230" fg="#1E1D24" depth={0} border={null} radius={1} />
        </group>
      </group>
    </>
  );
};

// ---------------------------------------------------------------- the KOM arch and the fans
const Arch: React.FC = () => {
  const y = roadY(ZS);
  const dots = useMemo(() => {
    const out: [number, number][] = [];
    for (let i = 0; i < 15; i++) for (let j = 0; j < 2; j++) out.push([-2.0 + i * 0.29 + (j ? 0.145 : 0), j ? -0.22 : 0.22]);
    return out;
  }, []);
  return (
    <group position={[0, y, ZS]}>
      {[-1, 1].map((s) => (
        <Cyl key={s} p={[s * 2.2, 1.75, 0]} r={0.07} h={3.5} c="#E4E1EC" o={{ r: 0.5 }} n={12} />
      ))}
      <Box p={[0, 3.35, 0]} s={[4.7, 0.72, 0.08]} c="#FFFFFF" r={0.04} />
      {dots.map(([x, dy], i) =>
        Math.abs(x) < 0.75 ? null : (
          <group key={i}>
            {[-1, 1].map((s) => (
              <Cyl key={s} p={[x, 3.35 + dy, s * 0.042]} r={0.07} h={0.01} c="#D9434A" rot={[Math.PI / 2, 0, 0]} n={16} />
            ))}
          </group>
        ),
      )}
      {[-1, 1].map((s) => (
        <group key={s} position={[0, 3.35, s * 0.045]} rotation={[0, s > 0 ? 0 : Math.PI, 0]}>
          <Sign w={1.4} h={0.62} text="KOM" bg="#FFFFFF" fg="#D9434A" depth={0} border={null} radius={1} />
        </group>
      ))}
    </group>
  );
};

type Fan = { x: number; dz: number; shirt: string; pants: string; skin: string; hair: string; cap?: string; flag?: boolean; ph: number; jump: number; h: number };
const FANS: Fan[] = (() => {
  const r = rng(33);
  const shirts = ['#D9434A', '#F2C230', '#3E7BE0', '#FFFFFF', '#2FA36B', '#F27C3A', '#8E5BD8', '#E8E1D0', '#D9434A'];
  const pants = ['#2F3A57', '#3C3A44', '#6B5A44', '#2F3A57'];
  const skins = ['#E8B48A', '#C98B62', '#8A5A3C', '#F2C9A6'];
  const hairs = ['#2A1E18', '#6B4630', '#C99A5A', '#1E1D24'];
  return shirts.map((shirt, i) => ({
    x: 2.25 + (i % 2) * 0.6 + r() * 0.2,
    dz: -1.4 + i * 0.62 + r() * 0.2,
    shirt,
    pants: pants[i % 4],
    skin: skins[(i * 3) % 4],
    hair: hairs[i % 4],
    cap: i % 3 === 0 ? (i % 2 ? '#D9434A' : '#FFFFFF') : undefined,
    flag: i === 1 || i === 4 || i === 7,
    ph: r() * 6,
    jump: 0.5 + r() * 0.6,
    h: 0.92 + r() * 0.1,
  }));
})();
const Limb: React.FC<{ len: number; r: number; c: string; rot: number; children?: React.ReactNode }> = ({ len, r, c, rot, children }) => (
  <group rotation={[0, 0, rot]}>
    <mesh position={[0, -len / 2, 0]} castShadow material={plain(c, { roughness: 0.75 })} scale={[r, len, r]} geometry={geo('kom-limb', () => new THREE.CapsuleGeometry(1, 0.0001, 6, 12).scale(1, 0.5, 1))} />
    <group position={[0, -len, 0]}>{children}</group>
  </group>
);
const FanGuy: React.FC<{ fan: Fan; f: number }> = ({ fan, f }) => {
  const z = ZS + fan.dz;
  const hype = 0.35 + 0.65 * seg(f, SUMMIT - 12, SUMMIT) * (1 - 0.5 * seg(f, SUMMIT + 30, SUMMIT + 60));
  const hop = Math.max(0, Math.sin(f * 0.45 * fan.jump + fan.ph)) * 0.12 * hype;
  const wave = Math.sin(f * 0.55 + fan.ph);
  const skin = fan.skin;
  return (
    <group position={[fan.x, roadY(z) + hop, z]} rotation={[0, -Math.PI / 2 - 0.45, 0]} scale={fan.h}>
      {/* legs and shoes */}
      {[-1, 1].map((s) => (
        <group key={s} position={[s * 0.095, 0.86, 0]}>
          <Limb len={0.8} r={0.075} c={fan.pants} rot={s * 0.04}>
            <mesh position={[0, -0.02, 0.05]} scale={[0.07, 0.05, 0.13]} material={plain('#F4F4F0', { roughness: 0.6 })} geometry={geo('kom-shoe', () => new THREE.SphereGeometry(1, 12, 8))} />
          </Limb>
        </group>
      ))}
      {/* body */}
      <mesh position={[0, 0.9, 0]} scale={[0.2, 0.12, 0.13]} material={plain(fan.pants, { roughness: 0.8 })} geometry={geo('kom-hips', () => new THREE.SphereGeometry(1, 16, 10))} />
      <mesh position={[0, 1.18, 0]} scale={[0.22, 0.3, 0.14]} castShadow material={plain(fan.shirt, { roughness: 0.75 })} geometry={geo('kom-chest', () => new THREE.SphereGeometry(1, 20, 14))} />
      <Cyl p={[0, 1.45, 0]} r={0.05} h={0.08} c={skin} n={10} />
      {/* head */}
      <group position={[0, 1.6, 0]} rotation={[-0.15 * hype, 0.3 * Math.sin(f * 0.2 + fan.ph), 0]}>
        <mesh castShadow scale={[0.11, 0.13, 0.115]} material={plain(skin, { roughness: 0.6 })} geometry={geo('kom-head', () => new THREE.SphereGeometry(1, 18, 14))} />
        <mesh position={[0, 0.035, -0.012]} scale={[0.116, 0.11, 0.118]} material={plain(fan.cap ?? fan.hair, { roughness: fan.cap ? 0.6 : 0.9 })} geometry={geo('kom-hair', () => new THREE.SphereGeometry(1, 18, 10, 0, Math.PI * 2, 0, Math.PI / 2))} />
        {fan.cap && <mesh position={[0, 0.04, 0.11]} rotation={[0.15, 0, 0]} scale={[0.09, 0.012, 0.07]} material={plain(fan.cap, { roughness: 0.6 })} geometry={geo('kom-brim', () => new THREE.CylinderGeometry(1, 1, 1, 16))} />}
        <mesh position={[0, -0.05, 0.1]} scale={[0.035, 0.02 + 0.03 * hype, 0.02]} material={plain('#5A2A2A', { roughness: 0.6 })} geometry={geo('kom-mouth', () => new THREE.SphereGeometry(1, 10, 8))} />
        {[-1, 1].map((s) => (
          <mesh key={s} position={[s * 0.04, 0.02, 0.1]} scale={0.014} material={plain('#1E1D24', { roughness: 0.3 })} geometry={geo('kom-eye', () => new THREE.SphereGeometry(1, 8, 6))} />
        ))}
      </group>
      {/* arms: both up and waving (a flag in the right) */}
      {[-1, 1].map((s) => {
        const up = (2.3 + 0.3 * wave * s) * (0.55 + 0.45 * hype);
        return (
          <group key={s} position={[s * 0.2, 1.36, 0]}>
            <Limb len={0.3} r={0.055} c={fan.shirt} rot={s * up}>
              <Limb len={0.28} r={0.045} c={skin} rot={s * (0.4 + 0.3 * wave)}>
                <mesh scale={0.05} material={plain(skin, { roughness: 0.6 })} geometry={geo('kom-hand', () => new THREE.SphereGeometry(1, 10, 8))} />
                {fan.flag && s > 0 && (
                  <group rotation={[0, 0, Math.PI]}>
                    <Cyl p={[0, 0.35, 0]} r={0.01} h={0.8} c="#D8D8E0" n={8} />
                    <group position={[0.2, 0.62, 0]} rotation={[0, 0.4 * Math.sin(f * 0.5 + fan.ph), 0]}>
                      <Box s={[0.4, 0.28, 0.006]} c="#FFFFFF" r={0.004} />
                      {[[-0.1, 0.06], [0.05, -0.05], [0.12, 0.08], [-0.06, -0.08]].map(([x, y], j) => (
                        <Cyl key={j} p={[x, y, 0]} r={0.035} h={0.012} c="#D9434A" rot={[Math.PI / 2, 0, 0]} n={12} />
                      ))}
                    </group>
                  </group>
                )}
              </Limb>
            </Limb>
          </group>
        );
      })}
    </group>
  );
};

// ---------------------------------------------------------------- props: the bike, the helmet, sweat, confetti
const SWEAT = [8, 14, 21, 29, 36];
type Props = { t: number; f: number };
const KomProps: React.FC<{ shot: Shot; props: Props; rig?: RigView; cast?: CastView[] }> = ({ props: { t, f }, rig }) => {
  const { m } = frameAt(t);
  const pos = new THREE.Vector3();
  const q = new THREE.Quaternion();
  m.decompose(pos, q, new THREE.Vector3());
  const head = rig?.head?.pos;
  const drop = plain('#A6DCFF', { roughness: 0.05, metalness: 0.1, transparent: true, opacity: 0.85 });
  return (
    <>
      <group position={pos} quaternion={q}>
        <Bicycle th={crank(t)} spin={dist(t) / WHEEL_R} c={BIKE_C} />
      </group>
      <OnHead head={rig?.head}>
        <Helmet c={BIKE_C} />
      </OnHead>
      <Arch />
      {FANS.map((fan, i) => (
        <FanGuy key={i} fan={fan} f={f} />
      ))}
      {head &&
        SWEAT.map((f0, i) => {
          const u = f - f0;
          if (u < 0 || u > 12) return null;
          const s = i % 2 ? 1 : -1;
          return [0, 1].map((j) => (
            <mesh key={`${i}${j}`} position={[head.x + s * (0.12 + 0.05 * u + 0.03 * j), head.y + 0.05 + 0.04 * u - 0.012 * u * u - 0.05 * j, head.z - 0.03 * u]} scale={[0.018, 0.026, 0.018]} material={drop} geometry={geo('kom-drop', () => new THREE.SphereGeometry(1, 10, 8))} />
          ));
        })}
      {head && f >= SUMMIT - 1 && f < SUMMIT + 16 && <Halo p={head.clone().add(v(0, -0.3, 0.2))} s={1.6 * Math.sin(Math.PI * seg(f, SUMMIT - 1, SUMMIT + 16))} c="#FFE7A0" i={0.4} />}
      {f >= SUMMIT && <Confetti f={f} f0={SUMMIT} at={[0, roadY(ZS) + 3.6, ZS]} n={110} spread={2.6} up={1.4} seed={21} />}
      {f >= CARD - 2 && <Confetti f={f} f0={CARD - 2} at={[0, roadY(zAt(CARD)) + 3.4, zAt(CARD) + 0.5]} n={70} spread={2.2} up={1.2} seed={23} />}
    </>
  );
};

const FR = [0, 10, 20, 30, 40, 44, 50, 60, 70, 80, 90, 100, 115, 135];
const TZ: [number, number][] = FR.map((f) => [f, zAt(f)]);
const TY = (h: number): [number, number][] => FR.map((f) => [f, roadY(zAt(f)) + h]);

export const kom: ClipDef<Props> = {
  id: 'bike-1-3d',
  set: 'custom',
  Set: Mountain,
  envAt: [0, 1.4, 2],
  remap: makeRemap(),
  skirtFloor: (ff: number) => roadY(zAt(ff)) - 0.03,
  character: 'blender',
  camera: camDef(
    {
      az: [[0, -150], [14, -128], [28, -96], [SUMMIT - 4, -62], [SUMMIT + 6, -34], [NOHANDS + 4, -10], [FLEX, 8], [135, 14]],
      y: TY(1.75).map(([f, y]) => [f, y + (f < SUMMIT ? 0.1 : f > FLEX ? 0.05 : 0)] as [number, number]),
      dist: [[0, 5.6], [28, 5.0], [SUMMIT - 2, 5.6], [SUMMIT + 6, 5.0], [NOHANDS + 6, 4.9], [FLEX, 4.4], [135, 4.8]],
      ty: TY(1.15).map(([f, y]) => [f, y + (f >= 30 && f <= 50 ? 0.35 : 0)] as [number, number]),
      tx: [[0, 0], [135, 0]],
      tz: TZ,
      fov: [[0, 38], [135, 38]],
    },
    [[SUMMIT, 0.4], [NOHANDS, 0.25], [FLEX, 0.2]],
    [SUMMIT, NOHANDS],
  ),
  state: (shot: Shot) => ({ body: body(shot), props: { t: shot.t, f: shot.f } }),
  Props: KomProps as React.FC<{ shot: Shot; props: Props; rig?: RigView; cast?: CastView[] }>,
  words: [
    { f: 10, text: 'HNNNG...', x: 290, y: 600, size: 110, rot: -8, dur: 20 },
    { f: SUMMIT, text: 'SUMMIT!', x: 540, y: 470, size: 180, rot: -5, color: '#FFD064', dur: 16 },
    { f: NOHANDS, text: 'NO HANDS!', x: 540, y: 520, size: 150, rot: 4, dur: 16 },
  ],
  shorts: true,
  cardLift: 0.12,
  card: { kind: 'ribbon', title: 'KING OF THE MOUNTAIN', start: CARD, color: BIKE_C, dark: BIKE_D, pts: '+1.5' },
  fx: fxHits([[SUMMIT, 0.4], [NOHANDS, 0.25], [FLEX, 0.2]], { bloom: 0.6 }),
};
