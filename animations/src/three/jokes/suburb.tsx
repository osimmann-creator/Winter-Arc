import React from 'react';
import * as THREE from 'three';
import { rng } from '../kit/math';
import { V3 } from '../kit/moves';
import { Ball, Box, Cyl, mat } from './kit';
import { Slab, bark, brick, geo, glow, needles, once, planks, snowMaps, snowSoft, surface } from './look';

// A snowy suburb for the 3D jokes: clapboard houses with snow on the roofs,
// spruces, a mailbox and a snowman. Day or night (windows lit, porch light on).

/** Painted clapboard siding in a hue (boards run across). */
export const siding = (hue: number, sat: number, light: number, seed = 1) => surface(`siding|${hue}|${sat}|${light}`, planks({ hue, sat, light, n: 8, seed, gloss: 1 }), { bumpScale: 1.4, roughness: 0.75 });

const snowCap = () => surface('subSnow', snowMaps(14), { bumpScale: 0.5 });
const snowDome = () => snowSoft(14);

/** A spruce: tiers of needle cones, each with snow on top. */
export const Spruce: React.FC<{ p: V3; s?: number; rot?: number; snowy?: boolean }> = ({ p, s = 1, rot = 0, snowy = true }) => {
  const nd = surface('needles', needles(), { bumpScale: 1.2, color: '#9AB0A0' });
  const sn = surface('snowCap', snowMaps(13), { bumpScale: 0.4 });
  const bk = surface('bark', bark(), { bumpScale: 1 });
  return (
    <group position={p} scale={s} rotation={[0, rot, 0]}>
      <mesh position={[0, 0.5, 0]} material={bk} castShadow>
        <cylinderGeometry args={[0.07, 0.11, 1.0, 8]} />
      </mesh>
      {[0, 1, 2, 3, 4].map((i) => {
        const y = 0.75 + i * 0.62;
        const rad = 1.05 - i * 0.19;
        return (
          <group key={i} position={[0, y, 0]} rotation={[0, i * 0.7, 0]}>
            <mesh material={nd} castShadow receiveShadow>
              <coneGeometry args={[rad, 1.05, 9, 1]} />
            </mesh>
            {snowy && (
              <mesh position={[0, 0.16, 0]} scale={[0.86, 0.7, 0.86]} material={sn} castShadow>
                <coneGeometry args={[rad, 0.9, 9, 1, true]} />
              </mesh>
            )}
          </group>
        );
      })}
    </group>
  );
};

/** A window: white frame, four panes, dark glass by day, warm and glowing when lit at night. */
export const Window: React.FC<{ p: V3; w: number; h: number; lit?: boolean; night?: boolean; shutter?: string; trim?: string }> = ({ p, w, h, lit = false, night = false, shutter, trim = '#F6F2EA' }) => {
  const glass = night && lit ? glow('#FFC878', 1.6) : mat(night ? '#1A2238' : '#33506E', { r: 0.08, m: 0.5 });
  return (
    <group position={p}>
      <Box s={[w + 0.12, h + 0.12, 0.06]} c={trim} r={0.015} />
      <mesh position={[0, 0, 0.032]} material={glass}>
        <planeGeometry args={[w, h]} />
      </mesh>
      <Box p={[0, 0, 0.045]} s={[0.035, h, 0.025]} c={trim} r={0.005} shadow={false} />
      <Box p={[0, 0, 0.045]} s={[w, 0.035, 0.025]} c={trim} r={0.005} shadow={false} />
      <Box p={[0, -h / 2 - 0.07, 0.05]} s={[w + 0.22, 0.05, 0.1]} c={trim} r={0.01} />
      {shutter &&
        [-1, 1].map((s) => (
          <group key={s} position={[s * (w / 2 + 0.2), 0, 0.02]}>
            <Box s={[0.28, h + 0.1, 0.035]} c={shutter} r={0.008} />
            {[0, 1, 2, 3, 4, 5].map((i) => (
              <Box key={i} p={[0, -h / 2 + 0.08 + (i * (h - 0.06)) / 6, 0.02]} s={[0.24, 0.02, 0.012]} c={shutter} r={0.004} shadow={false} />
            ))}
          </group>
        ))}
    </group>
  );
};

export type HouseDef = { x: number; z: number; yaw?: number; w?: number; d?: number; h?: number; wall: [number, number, number]; trim?: string; roof?: string; door?: string; shutter?: string; seed?: number; lights?: boolean; night?: boolean; chimney?: boolean; garage?: boolean };
/** A two-storey clapboard house facing +z, its front wall at z (snow on the roof, a wreath on the door). */
export const House: React.FC<HouseDef> = ({ x, z, yaw = 0, w = 7.2, d = 7, h = 5.4, wall, trim = '#F6F2EA', roof = '#4A4F5E', door = '#B23A3A', shutter, seed = 1, lights = false, night = false, chimney = true, garage = false }) => {
  const r = rng(seed);
  const sid = siding(wall[0], wall[1], wall[2], seed);
  const sn = snowCap();
  const rise = w * 0.36;
  const over = 0.35;
  const run = w / 2 + over;
  const slope = Math.atan2(rise, w / 2);
  const len = Math.hypot(run, rise * (run / (w / 2)));
  const shingles = mat(roof, { r: 0.85 });
  const gable = geo(`gable|${w}|${rise}`, () => {
    const s = new THREE.Shape([new THREE.Vector2(-w / 2, 0), new THREE.Vector2(w / 2, 0), new THREE.Vector2(0, rise)]);
    const g = new THREE.ShapeGeometry(s);
    const uv = g.attributes.uv;
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / 1.6, p.getY(i) / 1.6);
    return g;
  });
  const wins = night ? Array.from({ length: 6 }, () => r() < 0.65) : Array(6).fill(false);
  const doorX = garage ? -w * 0.28 : 0;
  return (
    <group position={[x, 0, z]} rotation={[0, yaw, 0]}>
      {/* walls, foundation */}
      <Slab p={[0, h / 2, -d / 2]} s={[w, h, d]} m={sid} tile={1.6} rot={[0, 0, 0]} />
      <Box p={[0, 0.18, -d / 2]} s={[w + 0.06, 0.36, d + 0.06]} c="#8E8A86" r={0.02} o={{ r: 0.95 }} />
      {/* the gable ends and the roof, snow on both slopes and along the eaves */}
      {[1, -1].map((s) => (
        <mesh key={s} geometry={gable} material={sid} position={[0, h, s > 0 ? 0.001 : -d - 0.001]} rotation={[0, s > 0 ? 0 : Math.PI, 0]} receiveShadow />
      ))}
      {[-1, 1].map((s) => (
        <group key={s} position={[(s * w) / 4, h + rise / 2, -d / 2]} rotation={[0, 0, -s * slope]}>
          <mesh material={shingles} castShadow receiveShadow position={[0, 0.06, 0]}>
            <boxGeometry args={[len, 0.12, d + 0.7]} />
          </mesh>
          <mesh material={sn} castShadow receiveShadow position={[0.05 * s, 0.17, 0]} geometry={geo('roofSnow|' + len + '|' + d, () => new THREE.BoxGeometry(len * 0.98, 0.12, d + 0.74, 1, 1, 1))} />
          {/* the snow curling over the eave */}
          <mesh material={sn} position={[(s * len) / 2 - s * 0.02, 0.12, 0]} rotation={[Math.PI / 2, 0, 0]} castShadow>
            <cylinderGeometry args={[0.1, 0.1, d + 0.74, 10]} />
          </mesh>
        </group>
      ))}
      {/* fascia along the eaves */}
      {[-1, 1].map((s) => (
        <Box key={s} p={[s * (w / 2 + 0.1), h - 0.02, -d / 2]} s={[0.14, 0.16, d + 0.7]} c={trim} r={0.02} />
      ))}
      {/* corner boards */}
      {[-1, 1].map((s) => (
        <Box key={s} p={[s * (w / 2 - 0.04), h / 2 + 0.18, 0.01]} s={[0.16, h - 0.36, 0.05]} c={trim} r={0.01} />
      ))}
      <Box p={[0, h - 0.06, 0.02]} s={[w + 0.02, 0.14, 0.06]} c={trim} r={0.01} />
      {chimney && (
        <group position={[w * 0.24, h + rise * 0.55, -d * 0.62]}>
          <Slab p={[0, 0.7, 0]} s={[0.7, 1.9, 0.7]} m={surface('chimBrick', brick({ h: 8, s: 40, l: 34, seed: 31 }), { bumpScale: 1.2 })} tile={1.2} rot={[0, 0, 0]} />
          <Box p={[0, 1.68, 0]} s={[0.82, 0.1, 0.82]} c="#6E6A66" r={0.02} />
          <mesh position={[0, 1.76, 0]} scale={[1, 0.4, 1]} material={snowDome()} castShadow>
            <sphereGeometry args={[0.42, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2]} />
          </mesh>
        </group>
      )}
      {/* windows: upstairs three, downstairs two beside the door */}
      {[-w * 0.3, 0, w * 0.3].map((wx, i) => (
        <Window key={i} p={[wx, h * 0.72, 0.02]} w={0.95} h={1.25} lit={wins[i]} night={night} shutter={shutter} trim={trim} />
      ))}
      {(garage ? [] : [-w * 0.3, w * 0.3]).map((wx, i) => (
        <Window key={i} p={[wx, h * 0.3, 0.02]} w={1.15} h={1.35} lit={wins[3 + i]} night={night} shutter={shutter} trim={trim} />
      ))}
      {garage && (
        <group position={[w * 0.18, 0, 0.03]}>
          <Box p={[0, 1.15, 0]} s={[3.0, 2.3, 0.06]} c={trim} r={0.02} />
          {[0, 1, 2, 3].map((i) => (
            <Box key={i} p={[0, 0.3 + i * 0.56, 0.04]} s={[2.84, 0.5, 0.04]} c="#EEE9E0" r={0.012} />
          ))}
        </group>
      )}
      {/* the front door with a little porch roof, steps and a wreath */}
      <group position={[doorX, 0, 0.03]}>
        <Box p={[0, 1.42, 0]} s={[1.18, 2.42, 0.06]} c={trim} r={0.02} />
        <Box p={[0, 1.36, 0.035]} s={[0.94, 2.2, 0.04]} c={door} r={0.015} o={{ r: 0.4 }} />
        {[0.75, 1.9].map((y) => (
          <Box key={y} p={[0, y, 0.06]} s={[0.7, 0.55, 0.02]} c={door} r={0.01} o={{ r: 0.45 }} />
        ))}
        <Ball p={[0.36, 1.32, 0.09]} r={0.035} c="#E8C45A" o={{ m: 0.8, r: 0.3 }} />
        <mesh position={[0, 1.95, 0.1]} material={mat('#2E6A3E', { r: 0.9 })} castShadow>
          <torusGeometry args={[0.2, 0.065, 10, 24]} />
        </mesh>
        <Box p={[0, 1.72, 0.14]} s={[0.12, 0.08, 0.04]} c="#C9242E" r={0.01} />
        <Box p={[0, 0.33, 0.45]} s={[1.6, 0.06, 0.9]} c="#A8A29C" r={0.02} />
        <Box p={[0, 0.15, 0.75]} s={[1.6, 0.3, 0.5]} c="#A8A29C" r={0.02} />
        <Box p={[0, 0.17, 0.75]} s={[1.5, 0.04, 0.48]} c="#F4F8FC" r={0.02} o={{ r: 0.95 }} shadow={false} />
        <group position={[0, 2.78, 0.48]}>
          <Box s={[1.8, 0.1, 1.05]} c={roof} r={0.02} rot={[-0.22, 0, 0]} />
          <Box p={[0, 0.08, -0.02]} s={[1.8, 0.07, 1.0]} c="#F4F8FC" r={0.03} rot={[-0.22, 0, 0]} o={{ r: 0.95 }} />
        </group>
        <Ball p={[0.72, 2.4, 0.1]} r={0.07} c="#FFE2A0" o={{ e: '#FFC060', ei: night ? 3 : 0.4 }} shadow={false} />
        {night && <pointLight position={[0.6, 2.3, 0.6]} color="#FFC27A" intensity={4} distance={5} decay={1.6} />}
      </group>
      {/* holiday lights along the front eave */}
      {lights &&
        Array.from({ length: Math.round(w / 0.32) }, (_, i) => {
          const lx = -w / 2 + 0.16 + i * 0.32;
          const c = ['#FF4A4A', '#4AD06A', '#FFD24A', '#4A9AFF'][i % 4];
          return <Ball key={i} p={[lx, h - 0.16 - 0.04 * Math.sin(i * 1.3), 0.12]} r={0.035} c={c} o={{ e: c, ei: night ? 3.5 : 0.8 }} shadow={false} />;
        })}
    </group>
  );
};

/** A curbside mailbox on a post, flag up. */
export const Mailbox: React.FC<{ p: V3; yaw?: number; c?: string }> = ({ p, yaw = 0, c = '#2F3A4A' }) => (
  <group position={p} rotation={[0, yaw, 0]}>
    <Box p={[0, 0.55, 0]} s={[0.1, 1.1, 0.1]} c="#6B4A30" r={0.01} />
    <group position={[0, 1.2, 0]}>
      <Box s={[0.24, 0.22, 0.5]} c={c} r={0.1} o={{ r: 0.35, m: 0.4 }} />
      <Box p={[0.13, 0.08, -0.05]} s={[0.02, 0.2, 0.05]} c="#D8282E" r={0.005} />
      <Box p={[0.13, 0.15, -0.1]} s={[0.02, 0.07, 0.12]} c="#D8282E" r={0.005} />
      <mesh position={[0, 0.12, 0]} scale={[1, 0.35, 1]} material={snowDome()} castShadow>
        <sphereGeometry args={[0.16, 14, 7, 0, Math.PI * 2, 0, Math.PI / 2]} />
      </mesh>
    </group>
  </group>
);

/** A snowman: three balls, coal eyes and buttons, a carrot nose, stick arms and a scarf. */
export const Snowman: React.FC<{ p: V3; yaw?: number; s?: number; scarf?: string; hat?: boolean }> = ({ p, yaw = 0, s = 1, scarf = '#D9363E', hat = true }) => {
  const coal = mat('#141418', { r: 0.6 });
  const stick = mat('#5A3A22', { r: 0.9 });
  return (
    <group position={p} rotation={[0, yaw, 0]} scale={s}>
      {[
        [0.32, 0.3],
        [0.24, 0.8],
        [0.17, 1.17],
      ].map(([rad, y], i) => (
        <mesh key={i} position={[0, y, 0]} material={snowDome()} castShadow receiveShadow>
          <sphereGeometry args={[rad, 24, 16]} />
        </mesh>
      ))}
      {[-1, 1].map((k) => (
        <mesh key={k} position={[k * 0.06, 1.22, 0.15]} material={coal}>
          <sphereGeometry args={[0.018, 8, 6]} />
        </mesh>
      ))}
      {[0.72, 0.84, 0.96].map((y) => (
        <mesh key={y} position={[0, y, 0.235 - Math.abs(y - 0.84) * 0.3]} material={coal}>
          <sphereGeometry args={[0.02, 8, 6]} />
        </mesh>
      ))}
      <mesh position={[0, 1.17, 0.21]} rotation={[Math.PI / 2, 0, 0]} material={mat('#F08A2A', { r: 0.6 })} castShadow>
        <coneGeometry args={[0.025, 0.16, 10]} />
      </mesh>
      {[-1, 1].map((k) => (
        <mesh key={k} position={[k * 0.38, 0.92, 0]} rotation={[0, 0, k * -0.9]} material={stick} castShadow>
          <cylinderGeometry args={[0.012, 0.016, 0.42, 6]} />
        </mesh>
      ))}
      <mesh position={[0, 1.02, 0]} rotation={[Math.PI / 2, 0, 0]} material={mat(scarf, { r: 0.95 })} castShadow>
        <torusGeometry args={[0.16, 0.04, 8, 20]} />
      </mesh>
      <Box p={[0.1, 0.86, 0.16]} s={[0.07, 0.24, 0.03]} c={scarf} r={0.01} rot={[0.3, 0, 0.15]} o={{ r: 0.95 }} />
      {hat && (
        <group position={[0, 1.31, 0]} rotation={[0, 0, 0.12]}>
          <Cyl r={0.17} h={0.02} c="#1E1A22" n={20} />
          <Cyl p={[0, 0.11, 0]} r={0.11} h={0.22} c="#1E1A22" n={20} />
          <Cyl p={[0, 0.03, 0]} r={0.112} h={0.04} c={scarf} n={20} />
        </group>
      )}
    </group>
  );
};

/** A street lamp: a dark post with a lantern head (lit at night). */
export const StreetLamp: React.FC<{ p: V3; on?: number }> = ({ p, on = 0 }) => (
  <group position={p}>
    <Cyl p={[0, 1.8, 0]} r={0.06} r2={0.08} h={3.6} c="#23262E" o={{ m: 0.6, r: 0.4 }} />
    <Cyl p={[0, 3.62, 0]} r={0.16} r2={0.1} h={0.08} c="#23262E" o={{ m: 0.6, r: 0.4 }} />
    <mesh position={[0, 3.85, 0]} material={on > 0 ? glow('#FFD9A0', 2.2 * on) : mat('#E8E2D2', { r: 0.2 })}>
      <cylinderGeometry args={[0.14, 0.1, 0.38, 10]} />
    </mesh>
    <Cyl p={[0, 4.1, 0]} r={0.06} r2={0.22} h={0.14} c="#23262E" o={{ m: 0.6, r: 0.4 }} />
    <mesh position={[0, 4.19, 0]} scale={[1, 0.35, 1]} material={snowDome()}>
      <sphereGeometry args={[0.22, 14, 7, 0, Math.PI * 2, 0, Math.PI / 2]} />
    </mesh>
    {on > 0 && <pointLight position={[0, 3.6, 0]} color="#FFC27A" intensity={10 * on} distance={10} decay={1.5} />}
  </group>
);

/** Distant snowy hills (half domes) for a horizon. */
export const Hills: React.FC<{ hills: [number, number, number, number, number][]; c?: string }> = ({ hills, c = '#D6E2EE' }) => {
  const m = once(`hills|${c}`, () => new THREE.MeshStandardMaterial({ color: c, roughness: 1 }));
  return (
    <>
      {hills.map(([x, z, sx, sy, sz], i) => (
        <mesh key={i} position={[x, -0.5, z]} scale={[sx, sy, sz]} material={m}>
          <sphereGeometry args={[1, 32, 12, 0, Math.PI * 2, 0, Math.PI / 2]} />
        </mesh>
      ))}
    </>
  );
};
