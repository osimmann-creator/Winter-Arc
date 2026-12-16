import React from 'react';
import * as THREE from 'three';
import { RigView } from '../blender/rig';
import { E, Key, clamp, keys, lerp, rng, seg } from '../kit/math';
import { ARMS, ArmPose, blendArm, v } from '../kit/moves';
import { faceTimeline, lookAt, makeRemap } from '../kit/rig';
import { CastView, ClipDef, Shot } from '../kit/stage';
import { Box, Confetti, Cyl, Sign, camDef, fxHits } from '../jokes/kit';
import { Halo, geo, plain } from '../jokes/look';
import { OnHead } from '../jokes/wear';
import { Clouds, ParkTree, SunnyDay } from './park';
import { BARS, Bicycle, Helmet, WHEEL_R, bikeMatrix, ride } from './cycle';

// bike-3-3d · Sprint Finish. A sunny town finish straight, barriers and a
// roaring crowd both sides: he sprints out of the saddle, the bike rocking,
// ALLEZ ALLEZ! (8), throws the bike at the line, THROW IT! (35), the photo
// finish flashes, CLICK! (40), both arms up, WINNER! (46), a salute to the
// crowd (70) and a double point at you (84). Card 98. Same beats as the
// cartoon bike-3.
//
// He stays at the origin and the street rolls under him, so the sun's
// shadows stay sharp around him.

const THROW = 35;
const LINE = 40;
const ARMSUP = 46;
const SALUTE = 70;
const POINT = 84;
const CARD = 98;

const BIKE_C = '#24A6AF';
const BIKE_D = '#16616B';

const SPEED: Key[] = [[0, 0.4], [THROW - 2, 0.43], [LINE + 2, 0.44], [ARMSUP + 14, 0.24, E.inOut], [POINT, 0.13, E.inOut], [140, 0.1]];
const CAD: Key[] = [[0, 0.42], [THROW - 3, 0.46], [THROW, 0.0, E.out], [140, 0.0]];
const integrate = (k: Key[]) => {
  const out = [0];
  for (let i = 0; i < 200; i++) out.push(out[i] + keys(k, i + 0.5));
  return (t: number) => {
    const i = clamp(Math.floor(t), 0, 199);
    return lerp(out[i], out[i + 1], t - i);
  };
};
const dist = integrate(SPEED);
const crankRaw = integrate(CAD);
// pedals level for the throw, then a few lazy turns rolling out
const crank = (t: number) => crankRaw(t) + (t > ARMSUP + 8 ? (t - ARMSUP - 8) * 0.12 * seg(t, ARMSUP + 8, ARMSUP + 16) : 0);
/** where the line is, in street coordinates: his front wheel crosses it at LINE */
const ZF = dist(LINE) + 0.62;

// ---------------------------------------------------------------- him
const stand = (t: number) => 1 - E.inOut(seg(t, THROW - 2, THROW + 3)) * 0.4 - E.inOut(seg(t, LINE + 1, ARMSUP)) * 0.6;
const rock = (t: number) => -0.14 * Math.sin(crank(t)) * (1 - seg(t, THROW - 4, THROW));
/** the throw: the bike shoved forward under him at the line */
const throwK = (t: number) => Math.sin(Math.PI * seg(t, THROW - 3, LINE + 4));

const frameAt = (t: number) => {
  const shove = 0.28 * throwK(t);
  const g = v(0, 0, shove);
  return { m: bikeMatrix(g, 0, rock(t)), upright: bikeMatrix(g, 0, 0), shove };
};

const SALUTING: ArmPose = { at: [0.22, 0.86, 0.24], axis: [-1, 0.25, 0], pole: [1, -0.3, -0.2], shape: 'open', palm: [0, -0.2, -1] };
const POINTER: ArmPose = { at: [0.26, 0.56, 0.62], axis: [0, 0.1, 1], pole: [1, -0.6, 0], shape: 'point', palm: [-1, 0, 0] };
const face = faceTimeline(
  [[0, 'grit'], [10, 'strain'], [THROW - 1, 'grit'], [LINE, 'pop'], [ARMSUP - 1, 'wow'], [ARMSUP + 6, 'grin'], [SALUTE - 2, 'happy'], [POINT - 2, 'cocky']],
  { blinks: [26, 62, 108, 124], wink: { t: POINT + 6, side: 'L' } },
);

const body = (shot: Shot) => {
  const t = shot.t;
  const { m, upright } = frameAt(t);
  const th = crank(t);
  const st = stand(t);
  const tw = throwK(t);
  const off = E.in(seg(t, ARMSUP - 4, ARMSUP));
  const kUp = clamp(E.back(seg(t, ARMSUP - 3, ARMSUP + 2)), 0, 1.1) * (1 - E.inOut(seg(t, SALUTE - 5, SALUTE)));
  const kSal = E.back(seg(t, SALUTE - 3, SALUTE + 2)) * (1 - E.inOut(seg(t, POINT - 5, POINT - 1)));
  const kPoint = E.back(seg(t, POINT - 3, POINT + 2));
  const shake = 0.06 * Math.sin(seg(t, ARMSUP, SALUTE - 6) * Math.PI * 5) * kUp;
  const up: ArmPose = { ...ARMS.up, at: [ARMS.up.at[0], ARMS.up.at[1] + shake, ARMS.up.at[2]] };
  // right: bars, up, salute, point; left: bars, up, rests on the bars for the salute, point
  let armR = blendArm(BARS, up, kUp);
  armR = blendArm(armR, SALUTING, kSal);
  armR = blendArm(armR, POINTER, kPoint);
  let armL = blendArm(BARS, up, kUp);
  armL = blendArm(armL, POINTER, kPoint);
  const gripR = 1 - off;
  const gripL = (1 - off) + off * E.inOut(seg(t, SALUTE - 6, SALUTE - 1)) * (1 - E.inOut(seg(t, POINT - 5, POINT - 1)));
  if (gripL > 0.01 && t > SALUTE - 6) armL = blendArm(armL, BARS, gripL);
  // lean: low and hungry in the sprint, flat out over the bars in the throw, tall after
  const sitUp = E.inOut(seg(t, LINE + 1, ARMSUP + 1));
  const lean = lerp(lerp(0.7, 1.08, tw), 0.12, sitUp) + 0.04 * Math.sin(th * 2) * st;
  const sway = 0.09 * Math.sin(th) * st * (1 - tw);
  const torso: [number, number, number] = [lean, sway, -0.45 * rock(t)];
  const la = lookAt(shot.cam.az, E.inOut(seg(t, ARMSUP + 4, ARMSUP + 12)));
  const fwd = -0.85 * lean;
  const head: [number, number, number] = [lerp(fwd + 0.08, -0.3, sitUp * kUp) + 0.05 * Math.sin(th * 2) * st, lerp(-sway, la.yaw, seg(t, ARMSUP + 4, ARMSUP + 12)), 0];
  const fc = face(t);
  if (t > ARMSUP + 6) fc.gaze = la.gaze;
  return ride({ m, upright, th, stand: st, rock: rock(t), torso, head, face: fc, armL, armR, grip: { L: gripL, R: gripR }, shrug: 0.2 + 0.15 * kUp });
};

// ---------------------------------------------------------------- the town
const STREET_W = 3.4;
const FACADE = ['#F2D7A8', '#E8B08A', '#D9E2E8', '#F4E9D0', '#C98B6A', '#E9C46A', '#B9D3C2', '#F0C2B6'];
const SHUTTER = ['#2F6F7E', '#3E7BE0', '#2FA36B', '#B23A2A', '#6B4630'];
const HOUSES = (() => {
  const r = rng(61);
  const out: { side: number; z: number; w: number; h: number; c: string; sh: string; roof: string }[] = [];
  for (const side of [-1, 1]) {
    let z = -40;
    while (z < 80) {
      const w = 5 + r() * 3;
      out.push({ side, z: z + w / 2, w, h: 6.5 + r() * 4, c: FACADE[Math.floor(r() * FACADE.length)], sh: SHUTTER[Math.floor(r() * SHUTTER.length)], roof: r() < 0.5 ? '#A9553C' : '#6E5E58' });
      z += w + 0.1;
    }
  }
  return out;
})();
const House: React.FC<{ h: (typeof HOUSES)[number] }> = ({ h }) => {
  const x = h.side * 9.2;
  const face = x - h.side * 1.5;
  const cols = Math.max(2, Math.floor(h.w / 1.6));
  const rows = Math.floor((h.h - 1.4) / 2.1);
  return (
    <group>
      <Box p={[x, h.h / 2, h.z]} s={[3, h.h, h.w]} c={h.c} r={0.02} o={{ r: 0.9 }} />
      <Box p={[x, h.h + 0.08, h.z]} s={[3.3, 0.16, h.w + 0.1]} c={h.roof} r={0.02} o={{ r: 0.8 }} />
      {Array.from({ length: rows * cols }).map((_, i) => {
        const cx = i % cols;
        const ry = Math.floor(i / cols);
        const z = h.z - h.w / 2 + (cx + 0.5) * (h.w / cols);
        const y = 2.4 + ry * 2.1;
        return (
          <group key={i} position={[face, y, z]}>
            <Box s={[0.06, 1.1, 0.7]} c="#3A4656" r={0.01} o={{ r: 0.2, m: 0.2 }} />
            <Box p={[-h.side * 0.02, 0, -0.48]} s={[0.05, 1.1, 0.22]} c={h.sh} r={0.01} />
            <Box p={[-h.side * 0.02, 0, 0.48]} s={[0.05, 1.1, 0.22]} c={h.sh} r={0.01} />
          </group>
        );
      })}
      {/* a shopfront at street level */}
      <Box p={[face - h.side * 0.02, 1.0, h.z]} s={[0.05, 1.7, h.w * 0.7]} c="#2A3240" r={0.01} o={{ r: 0.15, m: 0.3 }} />
      <Box p={[face - h.side * 0.35, 2.05, h.z]} s={[0.7, 0.06, h.w * 0.74]} c={h.sh} r={0.01} rot={[0, 0, h.side * 0.35]} />
    </group>
  );
};

/** a crowd barrier with a sponsor panel, the length of a metre and a half */
const PANELS = [
  { text: 'WINTER ARC', bg: BIKE_C, fg: '#FFFFFF' },
  { text: 'GO FLEX', bg: '#FFFFFF', fg: '#D9434A' },
  { text: 'ALLEZ!', bg: '#F2C230', fg: '#1E1D24' },
  { text: '+1.5', bg: BIKE_D, fg: '#FFFFFF' },
];
const Barrier: React.FC<{ side: number; z: number; i: number }> = ({ side, z, i }) => {
  const p = PANELS[i % PANELS.length];
  return (
    <group position={[side * (STREET_W + 0.15), 0, z]} rotation={[0, -side * Math.PI / 2, 0]}>
      <Box p={[0, 0.55, 0]} s={[1.56, 0.8, 0.04]} c="#C9CBD4" r={0.01} o={{ m: 0.7, r: 0.35 }} />
      {[-0.74, 0.74].map((x) => (
        <Box key={x} p={[x, 0.08, 0.12]} s={[0.05, 0.05, 0.4]} c="#9A9CA6" r={0.01} o={{ m: 0.7, r: 0.35 }} />
      ))}
      <group position={[0, 0.55, 0.025]}>
        <Sign w={1.5} h={0.72} text={p.text} bg={p.bg} fg={p.fg} depth={0} border={null} radius={0.02} />
      </group>
    </group>
  );
};

const FinishLine: React.FC = () => (
  <group position={[0, 0.008, ZF]}>
    <Box p={[0, 0, 0]} s={[STREET_W * 2, 0.012, 0.5]} c="#F4F4F0" r={0.004} o={{ r: 0.8 }} />
    {Array.from({ length: 34 }).map((_, i) => (
      <Box key={i} p={[-STREET_W + (Math.floor(i / 2) + 0.5) * (STREET_W / 8.5), 0.004, i % 2 ? 0.125 : -0.125]} s={[STREET_W / 8.5, 0.012, 0.25]} c={(Math.floor(i / 2) + (i % 2)) % 2 ? '#1E1D24' : '#F4F4F0'} r={0.002} o={{ r: 0.8 }} />
    ))}
  </group>
);

const Arch: React.FC = () => (
  <group position={[0, 0, ZF]}>
    {[-1, 1].map((s) => (
      <group key={s}>
        <Box p={[s * (STREET_W + 0.45), 2.25, 0]} s={[0.42, 4.5, 0.42]} c="#1E1D24" r={0.04} o={{ r: 0.5 }} />
        <Box p={[s * (STREET_W + 0.45), 0.08, 0]} s={[0.8, 0.16, 0.8]} c="#2A2933" r={0.03} />
      </group>
    ))}
    <Box p={[0, 4.35, 0]} s={[STREET_W * 2 + 1.3, 1.05, 0.22]} c="#1E1D24" r={0.05} />
    {[-1, 1].map((s) => (
      <group key={s} position={[0, 4.35, s * 0.115]} rotation={[0, s > 0 ? 0 : Math.PI, 0]}>
        <Sign w={4.2} h={0.78} text="FINISH" bg="#F4F4F0" fg="#1E1D24" depth={0} border={null} radius={0.04} />
        {Array.from({ length: 12 }).map((_, i) => (
          <group key={i}>
            <Box p={[-3.6 + (i % 3) * 0.32 + (i >= 6 ? 6.56 : 0), 4.35 - 4.35 + 0.22 - (Math.floor((i % 6) / 3)) * 0.4, 0]} s={[0.32, 0.4, 0.01]} c={((i % 3) + Math.floor((i % 6) / 3)) % 2 ? '#1E1D24' : '#F4F4F0'} r={0.002} />
          </group>
        ))}
      </group>
    ))}
    {/* the photo-finish camera on its post, at the line on his left */}
    <group position={[STREET_W + 0.9, 0, 0]}>
      <Cyl p={[0, 0.8, 0]} r={0.04} h={1.6} c="#3C3A44" n={10} />
      <Box p={[0, 1.7, 0]} s={[0.36, 0.26, 0.26]} c="#2A2933" r={0.04} />
      <Cyl p={[-0.2, 1.7, 0]} r={0.08} h={0.14} c="#1E1D24" rot={[0, 0, Math.PI / 2]} n={16} />
    </group>
  </group>
);

// ---------------------------------------------------------------- the crowd
type Fan = { side: number; z: number; row: number; shirt: string; pants: string; skin: string; hair: string; cap?: string; flag?: string; ph: number; jump: number; h: number };
const FANS: Fan[] = (() => {
  const r = rng(63);
  const shirts = ['#D9434A', '#F2C230', '#3E7BE0', '#FFFFFF', '#2FA36B', '#F27C3A', '#8E5BD8', '#E8E1D0', BIKE_C, '#1E1D24'];
  const pants = ['#2F3A57', '#3C3A44', '#6B5A44', '#2F3A57', '#8A8E99'];
  const skins = ['#E8B48A', '#C98B62', '#8A5A3C', '#F2C9A6', '#B07650'];
  const hairs = ['#2A1E18', '#6B4630', '#C99A5A', '#1E1D24', '#8A8E99'];
  const flags = ['#D9434A', BIKE_C, '#F2C230'];
  const out: Fan[] = [];
  for (const side of [-1, 1]) {
    for (let row = 0; row < 2; row++) {
      for (let z = ZF - 16 + row * 0.35; z < ZF + 10; z += row ? 0.95 : 0.72) {
        out.push({
          side,
          z: z + (r() - 0.5) * 0.2,
          row,
          shirt: shirts[Math.floor(r() * shirts.length)],
          pants: pants[Math.floor(r() * pants.length)],
          skin: skins[Math.floor(r() * skins.length)],
          hair: hairs[Math.floor(r() * hairs.length)],
          cap: r() < 0.25 ? shirts[Math.floor(r() * 4)] : undefined,
          flag: row === 0 && r() < 0.18 ? flags[Math.floor(r() * 3)] : undefined,
          ph: r() * 6,
          jump: 0.5 + r() * 0.6,
          h: 0.9 + r() * 0.14,
        });
      }
    }
  }
  return out;
})();

const Limb: React.FC<{ len: number; r: number; c: string; rot: number; children?: React.ReactNode }> = ({ len, r, c, rot, children }) => (
  <group rotation={[0, 0, rot]}>
    <mesh position={[0, -len / 2, 0]} material={plain(c, { roughness: 0.75 })} scale={[r, len, r]} geometry={geo('kom-limb', () => new THREE.CapsuleGeometry(1, 0.0001, 6, 12).scale(1, 0.5, 1))} />
    <group position={[0, -len, 0]}>{children}</group>
  </group>
);

/** one fan behind the barrier, banging on it and yelling as he comes past */
const FanGuy: React.FC<{ fan: Fan; f: number; d: number }> = ({ fan, f, d }) => {
  // they go wild as he reaches them, and stay loud once he's won
  const near = Math.exp(-(((fan.z - d) / 6) ** 2));
  const hype = clamp(0.3 + 0.7 * near + 0.5 * seg(f, LINE, LINE + 6));
  const hop = Math.max(0, Math.sin(f * 0.45 * fan.jump + fan.ph)) * 0.1 * hype;
  const wave = Math.sin(f * 0.55 + fan.ph);
  const skin = fan.skin;
  const x = fan.side * (STREET_W + 0.55 + fan.row * 0.6);
  // they face the street, turned a little toward the line
  const yaw = -fan.side * Math.PI / 2 + fan.side * 0.25 * Math.sign(ZF - fan.z);
  return (
    <group position={[x, hop, fan.z]} rotation={[0, yaw, 0]} scale={fan.h}>
      {[-1, 1].map((s) => (
        <group key={s} position={[s * 0.095, 0.86, 0]}>
          <Limb len={0.8} r={0.075} c={fan.pants} rot={s * 0.04} />
        </group>
      ))}
      <mesh position={[0, 0.9, 0]} scale={[0.2, 0.12, 0.13]} material={plain(fan.pants, { roughness: 0.8 })} geometry={geo('kom-hips', () => new THREE.SphereGeometry(1, 16, 10))} />
      <mesh position={[0, 1.18, 0]} scale={[0.22, 0.3, 0.14]} castShadow material={plain(fan.shirt, { roughness: 0.75 })} geometry={geo('kom-chest', () => new THREE.SphereGeometry(1, 20, 14))} />
      <Cyl p={[0, 1.45, 0]} r={0.05} h={0.08} c={skin} n={10} />
      <group position={[0, 1.6, 0]} rotation={[-0.15 * hype, 0.3 * Math.sin(f * 0.2 + fan.ph), 0]}>
        <mesh castShadow scale={[0.11, 0.13, 0.115]} material={plain(skin, { roughness: 0.6 })} geometry={geo('kom-head', () => new THREE.SphereGeometry(1, 18, 14))} />
        <mesh position={[0, 0.035, -0.012]} scale={[0.116, 0.11, 0.118]} material={plain(fan.cap ?? fan.hair, { roughness: fan.cap ? 0.6 : 0.9 })} geometry={geo('kom-hair', () => new THREE.SphereGeometry(1, 18, 10, 0, Math.PI * 2, 0, Math.PI / 2))} />
        {fan.cap && <mesh position={[0, 0.04, 0.11]} rotation={[0.15, 0, 0]} scale={[0.09, 0.012, 0.07]} material={plain(fan.cap, { roughness: 0.6 })} geometry={geo('kom-brim', () => new THREE.CylinderGeometry(1, 1, 1, 16))} />}
        <mesh position={[0, -0.05, 0.1]} scale={[0.035, 0.02 + 0.03 * hype, 0.02]} material={plain('#5A2A2A', { roughness: 0.6 })} geometry={geo('kom-mouth', () => new THREE.SphereGeometry(1, 10, 8))} />
        {[-1, 1].map((s) => (
          <mesh key={s} position={[s * 0.04, 0.02, 0.1]} scale={0.014} material={plain('#1E1D24', { roughness: 0.3 })} geometry={geo('kom-eye', () => new THREE.SphereGeometry(1, 8, 6))} />
        ))}
      </group>
      {[-1, 1].map((s) => {
        // the front row bangs the barrier boards; the back row waves high
        const up = fan.row ? (2.3 + 0.3 * wave * s) * (0.55 + 0.45 * hype) : lerp(0.5, 2.5 + 0.3 * wave * s, hype);
        return (
          <group key={s} position={[s * 0.2, 1.36, 0]}>
            <Limb len={0.3} r={0.055} c={fan.shirt} rot={s * up}>
              <Limb len={0.28} r={0.045} c={skin} rot={s * (0.4 + 0.3 * wave)}>
                <mesh scale={0.05} material={plain(skin, { roughness: 0.6 })} geometry={geo('kom-hand', () => new THREE.SphereGeometry(1, 10, 8))} />
                {fan.flag && s > 0 && (
                  <group rotation={[0, 0, Math.PI]}>
                    <Cyl p={[0, 0.35, 0]} r={0.01} h={0.8} c="#D8D8E0" n={8} />
                    <group position={[0.2, 0.62, 0]} rotation={[0, 0.4 * Math.sin(f * 0.5 + fan.ph), 0]}>
                      <Box s={[0.4, 0.28, 0.006]} c={fan.flag} r={0.004} />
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

/** bunting strung across the street every so often */
const Bunting: React.FC<{ z: number }> = ({ z }) => {
  const cols = ['#D9434A', '#F2C230', BIKE_C, '#FFFFFF', '#2FA36B'];
  const n = 18;
  return (
    <group position={[0, 0, z]}>
      {Array.from({ length: n }).map((_, i) => {
        const u = (i + 0.5) / n;
        const x = lerp(-7.6, 7.6, u);
        const y = 6.2 - 0.9 * Math.sin(Math.PI * u);
        return (
          <mesh key={i} position={[x, y - 0.18, 0]} rotation={[0, 0, Math.PI]} material={plain(cols[i % cols.length], { roughness: 0.7, side: THREE.DoubleSide })} geometry={geo('sp-pennant', () => new THREE.ConeGeometry(0.2, 0.38, 3).scale(1, 1, 0.08))} />
        );
      })}
    </group>
  );
};

const clouds = [{ x: -14, y: 14, z: -40, s: 3.4 }, { x: 10, y: 17, z: -46, s: 4 }, { x: 24, y: 12, z: -36, s: 2.6 }];
export const FinishTown: React.FC<{ f: number }> = ({ f }) => {
  const d = dist(f);
  return (
    <>
      <SunnyDay span={14} sun={[-5, 10, 7]} sunI={3.0} sky={['#4F86D8', '#9CC4EC', '#E4EEF6']} fog={['#DCE8F2', 34, 90]} />
      <Clouds f={f} list={clouds} />
      <group position={[0, 0, -d]}>
        {/* the street, the kerbs and the pavement */}
        <Box p={[0, -0.05, 20]} s={[STREET_W * 2, 0.1, 140]} c="#4A4A52" r={0} o={{ r: 0.92 }} />
        {[-1, 1].map((s) => (
          <group key={s}>
            <Box p={[s * (STREET_W - 0.12), 0.006, 20]} s={[0.1, 0.012, 140]} c="#F4F0E6" r={0} o={{ r: 0.7 }} />
            <Box p={[s * (STREET_W + 2.6), 0.06, 20]} s={[5.2, 0.12, 140]} c="#B9B2A6" r={0} o={{ r: 0.9 }} />
          </group>
        ))}
        {/* painted words on the road before the line */}
        <group position={[0, 0.01, ZF - 9]} rotation={[-Math.PI / 2, 0, 0]}>
          <Sign w={3.4} h={1.2} text="GO FLEX" bg="#4A4A52" fg="#F4F0E6" depth={0} border={null} radius={0} />
        </group>
        <group position={[0, 0.01, ZF - 18]} rotation={[-Math.PI / 2, 0, 0]}>
          <Sign w={3.4} h={1.2} text="ALLEZ!" bg="#4A4A52" fg="#F2C230" depth={0} border={null} radius={0} />
        </group>
        <FinishLine />
        <Arch />
        {HOUSES.map((h, i) => (Math.abs(h.z - d) > 46 ? null : <House key={i} h={h} />))}
        {Array.from({ length: 70 }).map((_, i) => {
          const z = ZF - 50 + i * 1.56;
          if (Math.abs(z - d) > 30) return null;
          return [-1, 1].map((s) => <Barrier key={`${i}${s}`} side={s} z={z} i={i + (s > 0 ? 1 : 0)} />);
        })}
        {FANS.map((fan, i) => (Math.abs(fan.z - d) > 22 ? null : <FanGuy key={i} fan={fan} f={f} d={d} />))}
        {[ZF - 22, ZF - 6, ZF + 12].map((z) => (
          <Bunting key={z} z={z} />
        ))}
        {[-1, 1].map((s) =>
          [ZF - 30, ZF + 22].map((z) => <ParkTree key={`${s}${z}`} p={[s * (STREET_W + 4.4), 0.12, z]} s={2.2} c="#4E9A4E" />),
        )}
      </group>
    </>
  );
};

// ---------------------------------------------------------------- props
type Props = { t: number; f: number };
const SprintProps: React.FC<{ shot: Shot; props: Props; rig?: RigView; cast?: CastView[] }> = ({ props: { t, f }, rig }) => {
  const { m } = frameAt(t);
  const pos = new THREE.Vector3();
  const q = new THREE.Quaternion();
  m.decompose(pos, q, new THREE.Vector3());
  const d = dist(f);
  const flash = Math.sin(Math.PI * seg(f, LINE - 0.5, LINE + 4));
  return (
    <>
      <group position={pos} quaternion={q}>
        <Bicycle th={crank(t)} spin={dist(t) / WHEEL_R} c={BIKE_C} />
      </group>
      <OnHead head={rig?.head}>
        <Helmet c={BIKE_C} />
      </OnHead>
      {flash > 0.01 && <Halo p={[STREET_W + 0.7, 1.7, ZF - d]} s={2.6 * flash} c="#FFFFFF" i={0.9} />}
      {f >= LINE && <Confetti f={f} f0={LINE} at={[0, 4.6, ZF - d]} n={130} spread={3.2} up={1.2} seed={65} />}
      {f >= CARD - 2 && <Confetti f={f} f0={CARD - 2} at={[0, 3.6, 0.8]} n={70} spread={2.2} up={1.2} seed={67} />}
    </>
  );
};

export const sprint: ClipDef<Props> = {
  id: 'bike-3-3d',
  set: 'custom',
  Set: FinishTown,
  envAt: [0, 3.0, 1.5],
  remap: makeRemap(),
  character: 'blender',
  camera: camDef(
    {
      // head on as he sprints at us, swing to his left for the throw over
      // the line, then round to the front, low, for the arms and the salute
      az: [[0, 18], [THROW - 12, 30], [THROW - 2, 62], [LINE + 2, 78], [ARMSUP + 4, 40], [SALUTE - 6, 14], [POINT - 4, 2], [135, -6]],
      y: [[0, 1.5], [THROW, 1.15], [LINE + 4, 1.1], [ARMSUP + 6, 1.0], [SALUTE, 1.35], [135, 1.45]],
      dist: [[0, 5.0], [THROW - 10, 4.4], [THROW - 2, 3.2], [LINE + 2, 3.1], [ARMSUP + 2, 4.2], [ARMSUP + 8, 4.8], [SALUTE, 4.3], [POINT, 4.0], [135, 4.3]],
      ty: [[0, 1.05], [THROW, 0.9], [ARMSUP + 4, 1.3], [SALUTE, 1.25], [135, 1.2]],
      tx: [[0, 0], [135, 0]],
      tz: [[0, 0.2], [THROW - 4, 0.45], [LINE + 2, 0.45], [ARMSUP + 6, 0.1], [135, 0]],
      fov: [[0, 38], [THROW - 6, 38], [THROW - 2, 46], [LINE + 2, 46], [ARMSUP + 6, 38], [135, 38]],
    },
    [[LINE, 0.4], [ARMSUP, 0.3], [POINT, 0.2]],
    [LINE, ARMSUP],
  ),
  state: (shot: Shot) => ({ body: body(shot), props: { t: shot.t, f: shot.f } }),
  Props: SprintProps as React.FC<{ shot: Shot; props: Props; rig?: RigView; cast?: CastView[] }>,
  words: [
    { f: 8, text: 'ALLEZ ALLEZ!', x: 330, y: 560, size: 110, rot: -8, dur: 18 },
    { f: THROW, text: 'THROW IT!', x: 560, y: 380, size: 140, rot: 6, color: '#FFD064', dur: 8 },
    { f: LINE, text: 'CLICK!', x: 760, y: 560, size: 150, rot: -6, dur: 8 },
    { f: ARMSUP, text: 'WINNER!', x: 540, y: 300, size: 190, rot: -4, color: '#FFD064', dur: 20 },
  ],
  shorts: true,
  cardLift: 0.12,
  card: { kind: 'ribbon', title: 'SPRINT FINISH', start: CARD, color: BIKE_C, dark: BIKE_D, pts: '+1.5' },
  fx: fxHits([[LINE, 0.4], [ARMSUP, 0.3], [POINT, 0.2]], { bloom: 0.7 }),
};
