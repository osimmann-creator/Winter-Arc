import React, { useMemo } from 'react';
import * as THREE from 'three';
import { rng } from '../kit/math';
import { V3, v } from '../kit/moves';
import { Side } from '../kit/rig';
import { Box, Cyl, Sign, Sky } from '../jokes/kit';
import { Halo, geo, glow, picture, plain } from '../jokes/look';
import { Clouds, ParkTree, SunnyDay } from './park';

// Shared set for the Jickle (pickleball) clips: a real-size court seen from
// our side of the net (we're his opponent). He plays on the far half, around
// z = 0; the net is at NET_Z between him and the camera. Three looks: day at
// the club, sunset on the beach, night under the lights. Plus the props:
// paddle, ball, chef's hat, pickles, a flip scoreboard.

export const JGREEN = '#45B87A';
export const JGREEN_D = '#2A7D52';
export const BALL_C = '#E4F04A';

export const NET_Z = 2.3;
export const HALF_W = 3.05; // 20 ft wide
const LEN = 6.7; // 22 ft from the net to a baseline
const KIT = 2.13; // 7 ft kitchen
export const BASE_Z = NET_Z - LEN;
export const NET_H = 0.86;

export type JTheme = 'day' | 'sunset' | 'night';
const TH: Record<JTheme, { court: string; kitchen: string; ground: string; line: string; wind: string; windText: string }> = {
  day: { court: '#5E5CC8', kitchen: '#4B49B4', ground: '#5DA86C', line: '#FFFFFF', wind: '#2F6B49', windText: '#FFFFFF' },
  sunset: { court: '#3E7FD0', kitchen: '#2F68B6', ground: '#E9C28C', line: '#FFF6EA', wind: '#2A3F70', windText: '#FFD49A' },
  night: { court: '#4543A9', kitchen: '#363490', ground: '#2C664C', line: '#F2F0FF', wind: '#18372B', windText: '#BDF5CF' },
};

// ---------------------------------------------------------------- the court
const Lines: React.FC<{ c: string }> = ({ c }) => {
  const W = 0.05;
  const y = 0.012;
  const m = plain(c, { roughness: 0.55 });
  const zs = [BASE_Z, NET_Z - KIT, NET_Z + KIT, NET_Z + LEN];
  return (
    <>
      {zs.map((z) => (
        <mesh key={z} position={[0, y, z]} material={m} receiveShadow>
          <boxGeometry args={[HALF_W * 2 + W, 0.004, W]} />
        </mesh>
      ))}
      {[-HALF_W, HALF_W].map((x) => (
        <mesh key={x} position={[x, y, NET_Z]} material={m} receiveShadow>
          <boxGeometry args={[W, 0.004, LEN * 2]} />
        </mesh>
      ))}
      {/* centre lines, baseline to kitchen on each side */}
      {[-1, 1].map((s) => (
        <mesh key={s} position={[0, y, NET_Z + s * (KIT + (LEN - KIT) / 2)]} material={m} receiveShadow>
          <boxGeometry args={[W, 0.004, LEN - KIT]} />
        </mesh>
      ))}
    </>
  );
};

const netTex = () =>
  picture('jk-net', 512, 128, (c, w, h) => {
    c.clearRect(0, 0, w, h);
    c.strokeStyle = 'rgba(20,20,24,0.9)';
    c.lineWidth = 2;
    for (let x = 0; x <= w; x += 8) {
      c.beginPath();
      c.moveTo(x, 0);
      c.lineTo(x, h);
      c.stroke();
    }
    for (let y = 0; y <= h; y += 8) {
      c.beginPath();
      c.moveTo(0, y);
      c.lineTo(w, y);
      c.stroke();
    }
  });
export const Net: React.FC = () => {
  const mat = useMemo(() => {
    const t = netTex();
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(9, 1);
    return new THREE.MeshStandardMaterial({ map: t, transparent: true, alphaTest: 0.3, side: THREE.DoubleSide, roughness: 0.8 });
  }, []);
  const PX = HALF_W + 0.3;
  return (
    <group position={[0, 0, NET_Z]}>
      <mesh position={[0, NET_H / 2 + 0.02, 0]} material={mat}>
        <planeGeometry args={[PX * 2, NET_H - 0.04]} />
      </mesh>
      {/* the white tape along the top, sagging a little to the middle */}
      {[-1, 1].map((s) => (
        <mesh key={s} position={[(s * PX) / 2, NET_H + 0.02, 0]} rotation={[0, 0, s * -0.012]} material={plain('#F6F6F2', { roughness: 0.5 })} castShadow>
          <boxGeometry args={[PX, 0.06, 0.012]} />
        </mesh>
      ))}
      <mesh position={[0, NET_H / 2, 0.008]} material={plain('#F6F6F2', { roughness: 0.5 })}>
        <boxGeometry args={[0.05, NET_H, 0.006]} />
      </mesh>
      {[-PX, PX].map((x) => (
        <Cyl key={x} p={[x, 0.46, 0]} r={0.035} h={0.92} c="#2A2A30" o={{ m: 0.6, r: 0.35 }} />
      ))}
    </group>
  );
};

/** a dark windscreen on a chain-link fence, with the club's name */
const Windscreen: React.FC<{ z: number; w: number; c: string; text: string; tc: string; x?: number; rot?: number }> = ({ z, w, c, text, tc, x = 0, rot = 0 }) => (
  <group position={[x, 0, z]} rotation={[0, rot, 0]}>
    <Box p={[0, 1.0, 0]} s={[w, 2.0, 0.03]} c={c} r={0} o={{ r: 0.9 }} />
    <Sign p={[0, 1.15, 0.03]} w={Math.min(5.4, w * 0.6)} h={0.62} text={text} bg={c} fg={tc} depth={0} border={null} radius={0} />
    {Array.from({ length: Math.round(w / 2.4) + 1 }).map((_, i) => (
      <Cyl key={i} p={[-w / 2 + i * (w / Math.round(w / 2.4)), 1.5, -0.05]} r={0.03} h={3.0} c="#4A4E52" o={{ m: 0.5, r: 0.4 }} />
    ))}
    <Box p={[0, 3.0, -0.05]} s={[w, 0.04, 0.04]} c="#4A4E52" r={0} o={{ m: 0.5, r: 0.4 }} />
  </group>
);

const LightPole: React.FC<{ p: V3; on: number; rot?: number }> = ({ p, on, rot = 0 }) => (
  <group position={p} rotation={[0, rot, 0]}>
    <Cyl p={[0, 3.2, 0]} r={0.07} r2={0.09} h={6.4} c="#5A5E64" o={{ m: 0.5, r: 0.45 }} />
    <Box p={[0, 6.45, 0.1]} s={[0.9, 0.36, 0.18]} c="#3A3D42" r={0.03} />
    {[-0.25, 0.25].map((x) => (
      <mesh key={x} position={[x, 6.45, 0.2]} material={on > 0.05 ? glow('#FFF4D8', 2 + 6 * on) : plain('#6A6A70')}>
        <boxGeometry args={[0.32, 0.24, 0.02]} />
      </mesh>
    ))}
    {on > 0.05 && <Halo p={[0, 6.45, 0.35]} s={2.4 * on} c="#FFF2D0" i={1.2 * on} id="jk-pole" />}
  </group>
);

// ---------------------------------------------------------------- beach bits
export const Palm: React.FC<{ p: V3; s?: number; lean?: number; seed?: number; c?: string }> = ({ p, s = 1, lean = 0.3, seed = 1, c = '#2F6A3E' }) => {
  const r = rng(seed);
  const segs = 9;
  const pts: THREE.Vector3[] = [];
  for (let i = 0; i <= segs; i++) {
    const u = i / segs;
    pts.push(new THREE.Vector3(Math.sin(u * 1.4) * lean * 1.6, u * 4.2, 0));
  }
  const top = pts[segs];
  return (
    <group position={p} scale={s} rotation={[0, r() * 6.28, 0]}>
      {pts.slice(0, -1).map((a, i) => {
        const b = pts[i + 1];
        const mid = a.clone().add(b).multiplyScalar(0.5);
        const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize());
        return <mesh key={i} position={mid} quaternion={q} scale={[0.13 - i * 0.006, a.distanceTo(b) * 1.04, 0.13 - i * 0.006]} castShadow material={plain('#8A6A48', { roughness: 0.95 })} geometry={geo('jk-trunk', () => new THREE.CylinderGeometry(1, 1.1, 1, 10))} />;
      })}
      {Array.from({ length: 8 }).map((_, i) => {
        const a = (i / 8) * Math.PI * 2 + r() * 0.3;
        const droop = 0.5 + r() * 0.35;
        return (
          <group key={i} position={top} rotation={[0, a, 0]}>
            <mesh position={[0.75, -0.2, 0]} rotation={[0, 0, -droop]} castShadow material={plain(c, { roughness: 0.85, side: THREE.DoubleSide })} geometry={geo('jk-frond', () => new THREE.PlaneGeometry(1.7, 0.42, 6, 1).rotateX(Math.PI / 2))} />
          </group>
        );
      })}
    </group>
  );
};

const Ocean: React.FC<{ f: number; sunX?: number }> = ({ f, sunX = 0 }) => (
  <>
    <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.05, -40]} material={plain('#3C5FA8', { roughness: 0.15, metalness: 0.3 })}>
      <planeGeometry args={[220, 60]} />
    </mesh>
    {/* the sun's path on the water */}
    <mesh rotation={[-Math.PI / 2, 0, 0]} position={[sunX, -0.04, -36]} material={glow('#FFC27A', 1.4)}>
      <planeGeometry args={[1.6, 46]} />
    </mesh>
    {[0, 1, 2].map((i) => (
      <mesh key={i} rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.03, -11.2 - i * 1.3 + 0.25 * Math.sin(f * 0.08 + i)]} material={plain('#F4EEE2', { roughness: 0.6, transparent: true, opacity: 0.55 - i * 0.15 })}>
        <planeGeometry args={[60, 0.18]} />
      </mesh>
    ))}
  </>
);

const tileMat = () => {
  const t = picture('jk-tiles', 512, 256, (c, w, h) => {
    const n = 8;
    const sz = w / n;
    for (let i = 0; i < n; i++)
      for (let j = 0; j < n / 2; j++) {
        c.fillStyle = (i + j) % 2 ? '#F4F1EA' : '#2E2E36';
        c.fillRect(i * sz, j * sz, sz, sz);
        c.strokeStyle = 'rgba(0,0,0,0.25)';
        c.lineWidth = 3;
        c.strokeRect(i * sz, j * sz, sz, sz);
      }
  });
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(1.6, 1.1);
  return new THREE.MeshStandardMaterial({ map: t, roughness: 0.3, metalness: 0.05 });
};

// ---------------------------------------------------------------- the set
const CLOUDS = [
  { x: -14, y: 9, z: -30, s: 7 },
  { x: 6, y: 11, z: -34, s: 9 },
  { x: 18, y: 8, z: -28, s: 6 },
  { x: -4, y: 13, z: -38, s: 8 },
];

export const Court: React.FC<{ f: number; theme: JTheme; lights?: number; tiles?: boolean; netSign?: string; sunAt?: V3; children?: React.ReactNode }> = ({ f, theme, lights = 1, tiles = false, netSign, sunAt = [1.5, 3.2, -38], children }) => {
  const th = TH[theme];
  const BZ = BASE_Z - 1.6;
  return (
    <>
      {theme === 'day' && (
        <>
          <SunnyDay span={11} sun={[-4, 9, 7]} sunI={2.9} sky={['#4F8EE0', '#A6D2F4', '#E0F0FA']} fog={['#D6ECF8', 30, 80]} />
          <Clouds f={f} list={CLOUDS} />
        </>
      )}
      {theme === 'sunset' && (
        <>
          <color attach="background" args={['#E49A7A']} />
          <fog attach="fog" args={['#E8A884', 34, 90]} />
          <Sky top="#4E3CA6" mid="#FF9F6E" low="#FFD3A0" />
          {/* the low sun, behind him over the water */}
          <mesh position={sunAt} material={glow('#FFE2A6', 2.6)}>
            <circleGeometry args={[2.2, 40]} />
          </mesh>
          <Halo p={[sunAt[0], sunAt[1], sunAt[2] + 1]} s={14} c="#FFB070" i={1.1} id="jk-sun" />
          <directionalLight position={[1.5, 4, -9]} color="#FFB27A" intensity={2.6} castShadow shadow-mapSize={[4096, 4096]} shadow-bias={-0.0003} shadow-normalBias={0.03}>
            <orthographicCamera attach="shadow-camera" args={[-11, 11, 11, -11, 0.5, 60]} />
          </directionalLight>
          <directionalLight position={[-3, 3, 8]} color="#C8B8FF" intensity={1.4} />
          <hemisphereLight args={['#FFC8A8', '#8A6A5A', 1.1]} />
          <Ocean f={f} sunX={sunAt[0]} />
          {[
            [-5.6, 0, BZ - 1.5, 1.1, 0.35, 3],
            [-7.4, 0, BZ - 3.2, 0.95, -0.25, 5],
            [5.8, 0, BZ - 2.0, 1.15, -0.4, 7],
            [8.2, 0, BZ - 0.8, 1.0, 0.3, 9],
            [-9.5, 0, 3.5, 1.2, 0.2, 11],
            [9.8, 0, 4.5, 1.1, -0.3, 13],
          ].map(([x, y, z, s, l, sd], i) => (
            <Palm key={i} p={[x, y, z]} s={s} lean={l} seed={sd} c="#244E34" />
          ))}
        </>
      )}
      {theme === 'night' && (
        <>
          <color attach="background" args={['#0E1336']} />
          <fog attach="fog" args={['#121838', 26, 70]} />
          <Sky top="#070B26" mid="#1E2760" low="#2A3470" stars={260} moon={[-12, 18, -30]} />
          <hemisphereLight args={['#5A6AC8', '#1A2A22', 0.14 + 0.56 * Math.min(1, lights)]} />
          <directionalLight position={[3, 9, 5]} color="#FFF2DA" intensity={2.4 * lights} castShadow shadow-mapSize={[4096, 4096]} shadow-bias={-0.0003} shadow-normalBias={0.03}>
            <orthographicCamera attach="shadow-camera" args={[-10, 10, 10, -10, 0.5, 60]} />
          </directionalLight>
          <directionalLight position={[-4, 7, -6]} color="#BFD0FF" intensity={1.4 * lights} />
          <directionalLight position={[-2, 2, 7]} color="#9AA8FF" intensity={0.3} />
        </>
      )}
      {/* ground and court */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.002, 0]} receiveShadow material={plain(th.ground, { roughness: theme === 'sunset' ? 0.98 : 0.9 })}>
        <planeGeometry args={[theme === 'sunset' ? 220 : 60, theme === 'sunset' ? 58 : 60]} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.004, NET_Z]} receiveShadow material={plain(th.court, { roughness: 0.75 })}>
        <planeGeometry args={[HALF_W * 2 + 1.6, LEN * 2 + 2.4]} />
      </mesh>
      {tiles ? (
        <>
          <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.007, NET_Z - KIT / 2]} receiveShadow material={tileMat()}>
            <planeGeometry args={[HALF_W * 2, KIT]} />
          </mesh>
          <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.007, NET_Z + KIT / 2]} receiveShadow material={plain(th.kitchen, { roughness: 0.75 })}>
            <planeGeometry args={[HALF_W * 2, KIT]} />
          </mesh>
        </>
      ) : (
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.007, NET_Z]} receiveShadow material={plain(th.kitchen, { roughness: 0.75 })}>
          <planeGeometry args={[HALF_W * 2, KIT * 2]} />
        </mesh>
      )}
      <Lines c={th.line} />
      <Net />
      {netSign && <Sign p={[-1.5, 0.5, NET_Z + 0.03]} rot={[0, 0, -0.04]} w={1.3} h={0.34} text={netSign} bg="#FFF6E8" fg="#2A2A30" depth={0.01} />}
      {theme !== 'sunset' && (
        <>
          <Windscreen z={BZ} w={14} c={th.wind} text="WINTER ARC PICKLEBALL" tc={th.windText} />
          {[-1, 1].map((s) => (
            <Windscreen key={s} x={s * 7} z={BZ + 6} w={12} rot={s * (Math.PI / 2)} c={th.wind} text="JICKLE CLUB" tc={th.windText} />
          ))}
          {theme === 'day' &&
            [
              [-6.5, BZ - 2.5, 1.6],
              [-2.5, BZ - 3.8, 2.0],
              [2.8, BZ - 3.2, 1.8],
              [7.0, BZ - 2.4, 1.5],
              [-10, 2, 1.7],
              [10.5, 3, 1.9],
            ].map(([x, z, s], i) => <ParkTree key={i} p={[x, 0, z]} s={s} c={i % 2 ? '#3F8A48' : '#4E9A4E'} />)}
          {[
            [-4.6, BZ + 0.3],
            [4.6, BZ + 0.3],
          ].map(([x, z]) => (
            <LightPole key={x} p={[x, 0, z]} on={theme === 'night' ? lights : 0} rot={0} />
          ))}
        </>
      )}
      {theme === 'sunset' && (
        <>
          {/* a low rope fence and a lifeguard flag post */}
          {Array.from({ length: 8 }).map((_, i) => (
            <Cyl key={i} p={[-7 + i * 2, 0.4, BZ]} r={0.05} h={0.8} c="#A87A50" />
          ))}
          <Box p={[0, 0.7, BZ]} s={[14, 0.03, 0.03]} c="#E8E0CC" r={0} />
        </>
      )}
      {children}
    </>
  );
};

// ---------------------------------------------------------------- props
const faceTex = () =>
  picture('jk-paddle', 256, 320, (c, w, h) => {
    const g = c.createLinearGradient(0, 0, w, h);
    g.addColorStop(0, '#5ED493');
    g.addColorStop(1, '#2E8F5C');
    c.fillStyle = g;
    c.fillRect(0, 0, w, h);
    c.fillStyle = 'rgba(255,255,255,0.18)';
    for (let i = 0; i < 6; i++) c.fillRect(0, 40 + i * 46, w, 8);
    c.fillStyle = '#FFFFFF';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.font = `bold 74px sans-serif`;
    c.fillText('WA', w / 2, h / 2);
  });
/** a paddle with its handle along +x from the grip (0) outwards, the blade beyond; face toward +z */
export const Paddle: React.FC<{ hot?: number }> = ({ hot = 0 }) => {
  const mats = useMemo(() => {
    const m = new THREE.MeshStandardMaterial({ map: faceTex(), roughness: 0.45, metalness: 0.05 });
    return { face: m };
  }, []);
  mats.face.emissive = new THREE.Color('#FF6A20');
  mats.face.emissiveIntensity = hot * 1.4;
  return (
    <group>
      <mesh position={[0.03, 0, 0]} rotation={[0, 0, Math.PI / 2]} material={plain('#1E1E24', { roughness: 0.7 })} castShadow geometry={geo('jk-handle', () => new THREE.CylinderGeometry(0.016, 0.018, 0.14, 12))} />
      <group position={[0.2, 0, 0]}>
        <mesh material={mats.face} castShadow geometry={geo('jk-blade', () => new THREE.BoxGeometry(0.26, 0.19, 0.014))} />
        {/* the edge guard */}
        <mesh position={[0.0, 0, 0]} scale={[1.04, 1.06, 1]} material={plain(JGREEN_D, { roughness: 0.5 })} geometry={geo('jk-guard', () => new THREE.BoxGeometry(0.26, 0.19, 0.01))} />
      </group>
    </group>
  );
};

const ballTex = () =>
  picture('jk-ball', 256, 128, (c, w, h, r) => {
    c.fillStyle = BALL_C;
    c.fillRect(0, 0, w, h);
    c.fillStyle = '#8A9A20';
    for (let i = 0; i < 26; i++) {
      c.beginPath();
      c.arc(r() * w, 14 + r() * (h - 28), 7, 0, Math.PI * 2);
      c.fill();
    }
  });
export const PBall: React.FC<{ p: THREE.Vector3 | V3; spin?: number; s?: number; glowK?: number }> = ({ p, spin = 0, s = 1, glowK = 0 }) => {
  const m = useMemo(() => new THREE.MeshStandardMaterial({ map: ballTex(), roughness: 0.55 }), []);
  m.emissive = new THREE.Color('#FFB040');
  m.emissiveIntensity = glowK;
  return <mesh position={p} rotation={[spin, spin * 0.7, 0]} scale={0.037 * s} material={m} castShadow geometry={geo('jk-ball', () => new THREE.SphereGeometry(1, 20, 14))} />;
};

/** a pickle */
export const Pickle: React.FC<{ s?: number; bite?: number }> = ({ s = 1, bite = 0 }) => (
  <group scale={s}>
    <mesh scale={[0.032, 0.075, 0.032]} material={plain('#5E8A2A', { roughness: 0.55 })} castShadow geometry={geo('jk-pickle', () => new THREE.CapsuleGeometry(1, 1.2, 8, 14))} />
    {Array.from({ length: 10 }).map((_, i) => (
      <mesh key={i} position={[0.03 * Math.cos(i * 2.4), -0.06 + i * 0.013, 0.03 * Math.sin(i * 2.4)]} scale={0.006} material={plain('#7AA83A')} geometry={geo('jk-bump', () => new THREE.SphereGeometry(1, 6, 5))} />
    ))}
    {bite > 0 && <mesh position={[0, 0.11 - 0.02 * bite, 0]} scale={[0.034, 0.03 * bite, 0.034]} material={plain('#D6E8A0', { roughness: 0.6 })} geometry={geo('jk-biteface', () => new THREE.CylinderGeometry(1, 1, 1, 14))} />}
  </group>
);

/** how a paddle sits in a hand: along the forearm, cocked up by `cock`, its face turned toward `face` */
export const gripQ = (s: Side, cock = 1.1, face: THREE.Vector3 = v(0, 0, 1)) => {
  const fore = s.grip.clone().sub(s.elbow).normalize();
  return dirQ(fore.add(v(0, cock, 0)), face);
};
/** a paddle pointing along `d`, its face turned toward `face` */
export const dirQ = (d: THREE.Vector3, face: THREE.Vector3 = v(0, 0, 1)) => {
  const dir = d.clone().normalize();
  let n = face.clone().sub(dir.clone().multiplyScalar(face.dot(dir)));
  if (n.lengthSq() < 1e-4) n = v(0, 0, 1);
  n.normalize();
  const y = n.clone().cross(dir).normalize();
  return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(dir, y, n));
};

/** a tall chef's hat, for OnHead */
export const ChefHat: React.FC = () => (
  <group position={[0, 0.08, -0.01]} rotation={[-0.08, 0, 0]}>
    <mesh position={[0, 0.06, 0]} castShadow material={plain('#FAFAF6', { roughness: 0.85 })} geometry={geo('jk-hatband', () => new THREE.CylinderGeometry(0.152, 0.148, 0.12, 28))} />
    <mesh position={[0, 0.2, 0]} castShadow material={plain('#FFFFFF', { roughness: 0.9 })} geometry={geo('jk-hatcol', () => new THREE.CylinderGeometry(0.16, 0.15, 0.18, 28))} />
    {[0, 1, 2, 3, 4, 5].map((i) => (
      <mesh key={i} position={[0.1 * Math.cos(i * 1.05), 0.3, 0.1 * Math.sin(i * 1.05)]} castShadow scale={0.11} material={plain('#FFFFFF', { roughness: 0.9 })} geometry={geo('jk-puff', () => new THREE.SphereGeometry(1, 16, 12))} />
    ))}
    <mesh position={[0, 0.34, 0]} castShadow scale={0.13} material={plain('#FFFFFF', { roughness: 0.9 })} geometry={geo('jk-puff', () => new THREE.SphereGeometry(1, 16, 12))} />
  </group>
);
