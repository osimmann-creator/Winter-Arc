import React, { useMemo } from 'react';
import * as THREE from 'three';
import { Box, Sign } from '../jokes/kit';
import { Cone, FONTS, Halo, geo, once, picture, plain } from '../jokes/look';
import { ArmPose, v } from '../kit/moves';
import { FootSpec, kneePole } from '../kit/rig';

// The fight-night octagon for the 3D MMA clips (the same cage as the MMA
// joke clip): the mat, posts and fence (open toward the camera), the crowd in
// the dark with phone lights, the truss and the arena lights. Plus a
// jumbotron over the cage, and pyro.

export const RED = '#D9434A';
export const RED_D = '#962830';
export const ORANGE = '#F2853A';
export const R_CAGE = 3.4;

// ---------------------------------------------------------------- fighting arms (left-arm space)
export const GUARD: ArmPose = { at: [0.14, 0.6, 0.3], axis: [0, 1, 0], pole: [1, -0.7, -0.1], shape: 'fist', palm: [-1, 0, 0.3] };
export const GUARD_LOW: ArmPose = { at: [0.2, 0.46, 0.28], axis: [0, 1, 0], pole: [1, -0.7, -0.1], shape: 'fist', palm: [-1, 0, 0.3] };
export const JAB: ArmPose = { at: [0.06, 0.62, 0.8], axis: [0, 0, 1], pole: [1, -0.4, 0], shape: 'fist', palm: [0, -1, 0] };
export const TUCK: ArmPose = { at: [0.12, 0.48, 0.16], axis: [0, 1, 0], pole: [1, -0.6, -0.3], shape: 'fist' };

const matTex = () =>
  picture('mma-mat', 1024, 1024, (c, w, h, r) => {
    c.fillStyle = '#E9E4DA';
    c.fillRect(0, 0, w, h);
    for (let i = 0; i < 4000; i++) {
      c.fillStyle = `rgba(120,110,100,${r() * 0.05})`;
      c.fillRect(r() * w, r() * h, 3, 3);
    }
    c.save();
    c.translate(w / 2, h / 2);
    c.fillStyle = 'rgba(217,67,74,0.88)';
    c.beginPath();
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
      const R = w * 0.24;
      if (i === 0) c.moveTo(Math.cos(a) * R, Math.sin(a) * R);
      else c.lineTo(Math.cos(a) * R, Math.sin(a) * R);
    }
    c.closePath();
    c.fill();
    c.font = `150px ${FONTS.title}`;
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillStyle = '#FFFFFF';
    c.fillText('WA', 0, -30);
    c.font = `54px ${FONTS.title}`;
    c.fillText('FIGHT NIGHT', 0, 80);
    c.restore();
    c.font = `60px ${FONTS.title}`;
    c.fillStyle = 'rgba(40,40,60,0.55)';
    c.textAlign = 'center';
    c.fillText('WINTER ARC', w / 2, h * 0.88);
    c.save();
    c.translate(w / 2, h * 0.12);
    c.rotate(Math.PI);
    c.fillText('WINTER ARC', 0, 0);
    c.restore();
  });
const fenceTex = () =>
  picture('mma-fence', 256, 256, (c, w, h) => {
    c.clearRect(0, 0, w, h);
    c.strokeStyle = 'rgba(30,30,36,1)';
    c.lineWidth = 7;
    for (let i = -4; i < 8; i++) {
      c.beginPath();
      c.moveTo(i * 64, 0);
      c.lineTo(i * 64 + 256, 256);
      c.stroke();
      c.beginPath();
      c.moveTo(i * 64 + 256, 0);
      c.lineTo(i * 64, 256);
      c.stroke();
    }
  });
const crowdTex = () =>
  picture('mma-crowd', 1024, 256, (c, w, h, r) => {
    c.fillStyle = '#07070C';
    c.fillRect(0, 0, w, h);
    for (let row = 0; row < 6; row++)
      for (let x = 0; x < w; x += 18) {
        const y = 30 + row * 38 + (r() - 0.5) * 6;
        const g = 20 + r() * 30;
        c.fillStyle = `rgb(${g},${g},${g + 10})`;
        c.beginPath();
        c.arc(x + (r() - 0.5) * 6, y, 8, 0, Math.PI * 2);
        c.fill();
        c.fillRect(x - 9, y + 6, 18, 22);
        if (r() < 0.04) {
          c.fillStyle = 'rgba(255,255,255,0.9)';
          c.fillRect(x, y - 4, 3, 4);
        }
      }
  });

export type Jumbo = { text: string; sub: string; color: string; flash?: number };

/** the big screen over the cage, facing the camera */
export const Jumbotron: React.FC<{ jumbo: Jumbo; p?: [number, number, number]; s?: number }> = ({ jumbo, p = [0, 4.3, -3.6], s = 1 }) => {
  const fl = jumbo.flash ?? 0;
  return (
    <group position={p} scale={s}>
      <Box p={[0, 0, -0.08]} s={[3.6, 1.7, 0.14]} c="#121218" r={0.04} o={{ m: 0.6, r: 0.4 }} />
      <group position={[0, 0.2, 0]}>
        <Sign w={3.4} h={1.0} text={jumbo.text} bg={fl > 0.05 ? '#FFFFFF' : '#0B0B14'} fg={jumbo.color} depth={0} border={null} radius={0.02} glow={0.9 + 1.5 * fl} />
      </group>
      <group position={[0, -0.52, 0]}>
        <Sign w={3.4} h={0.42} text={jumbo.sub} bg="#0B0B14" fg="#FFFFFF" depth={0} border={null} radius={0.02} glow={0.6} />
      </group>
      <Box p={[-1.2, 1.15, -0.1]} s={[0.05, 0.6, 0.05]} c="#2A2A33" r={0.01} />
      <Box p={[1.2, 1.15, -0.1]} s={[0.05, 0.6, 0.05]} c="#2A2A33" r={0.01} />
    </group>
  );
};

/** pyro: a column of sparks and fire shooting up from a cannon, at f0 */
export const Pyro: React.FC<{ f: number; f0: number; at: [number, number, number]; c?: string }> = ({ f, f0, at, c = '#FFB040' }) => {
  const u = f - f0;
  if (u < 0 || u > 26) return null;
  const k = Math.sin(Math.PI * Math.min(1, u / 26));
  return (
    <group position={at}>
      <Box p={[0, 0.12, 0]} s={[0.3, 0.24, 0.3]} c="#1C1C24" r={0.03} />
      {Array.from({ length: 9 }).map((_, i) => {
        const h = 0.4 + i * 0.42 * Math.min(1, u / 6);
        const w = (0.5 + 0.35 * Math.sin(u * 0.9 + i)) * k * (1 - i / 12);
        return <Halo key={i} p={[0.05 * Math.sin(u * 0.7 + i * 1.3), h, 0]} s={w} c={i < 3 ? '#FFF0C0' : c} i={1.2} id={`pyro${i % 3}`} />;
      })}
    </group>
  );
};

export const Octagon: React.FC<{ f: number; dim?: number; flash?: number; jumbo?: Jumbo; jumboAt?: [number, number, number]; jumboS?: number; crowdLift?: number; openBack?: boolean }> = ({ f, dim = 1, flash = 0, jumbo, jumboAt, jumboS, crowdLift = 0, openBack = false }) => {
  const mat = once('mmaMat', () => new THREE.MeshStandardMaterial({ map: matTex(), roughness: 0.8 }));
  const fence = once('mmaFence', () => {
    const t = fenceTex();
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(6, 4);
    return new THREE.MeshStandardMaterial({ map: t, transparent: true, alphaTest: 0.4, side: THREE.DoubleSide, metalness: 0.6, roughness: 0.4 });
  });
  const crowd = once('mmaCrowd', () => {
    const t = crowdTex();
    t.wrapS = THREE.RepeatWrapping;
    t.repeat.set(4, 1);
    return new THREE.MeshStandardMaterial({ map: t, roughness: 1, side: THREE.BackSide });
  });
  const posts = useMemo(() => Array.from({ length: 8 }, (_, i) => (i / 8) * Math.PI * 2 + Math.PI / 8), []);
  const pulse = 0.5 + 0.5 * Math.sin(f * 0.25);
  const key = dim * (220 + 80 * flash);
  return (
    <>
      <color attach="background" args={['#05050A']} />
      <fog attach="fog" args={['#0A0A14', 8, 22]} />
      <hemisphereLight args={['#4A4A66', '#1A1414', 0.6 * (0.4 + 0.6 * dim) + 0.4 * flash]} />
      <spotLight position={[0.6, 7, 2.2]} target-position={[0, 0, 0]} angle={0.5} penumbra={0.5} color="#FFF4E6" intensity={key} distance={0} decay={2} castShadow shadow-mapSize={[2048, 2048]} shadow-bias={-0.0004} />
      <spotLight position={[-4, 5, -3]} target-position={[0, 1, 0]} angle={0.5} penumbra={0.7} color="#FF3A48" intensity={120} distance={0} decay={2} />
      <spotLight position={[4, 5, -3]} target-position={[0, 1, 0]} angle={0.5} penumbra={0.7} color="#3A7AFF" intensity={120} distance={0} decay={2} />
      <directionalLight position={[0, 3, 6]} color="#C8D4FF" intensity={0.8 * (0.5 + 0.5 * dim) + 0.8 * flash} />
      <Cone from={[0.6, 7, 2.2]} to={[0, 0, 0]} r={1.9} color="#FFF0DA" k={0.18 * dim} />
      <mesh rotation={[-Math.PI / 2, 0, Math.PI / 8]} position={[0, 0, 0]} material={mat} receiveShadow geometry={geo('mmaMatGeo', () => new THREE.CircleGeometry(R_CAGE + 0.1, 8))} />
      <mesh rotation={[-Math.PI / 2, 0, Math.PI / 8]} position={[0, -0.01, 0]} material={plain('#16161E', { roughness: 0.7 })} geometry={geo('mmaApron', () => new THREE.CircleGeometry(R_CAGE + 0.7, 8))} />
      {posts.map((a, i) => {
        const x = Math.sin(a) * R_CAGE;
        const z = Math.cos(a) * R_CAGE;
        const b = posts[(i + 1) % 8];
        const x2 = Math.sin(b) * R_CAGE;
        const z2 = Math.cos(b) * R_CAGE;
        const mid = v((x + x2) / 2, 0, (z + z2) / 2);
        const len = Math.hypot(x2 - x, z2 - z);
        const yaw = Math.atan2(x2 - x, z2 - z) + Math.PI / 2;
        const open = mid.z > 0.6 || (openBack && mid.z < -2.5);
        return (
          <group key={i}>
            {!(mid.z > 0.6 && z > 0.6) && (
              <>
                <mesh position={[x, 1.0, z]} castShadow material={plain('#121218', { roughness: 0.4, metalness: 0.4 })} geometry={geo('mmaPost', () => new THREE.CylinderGeometry(0.06, 0.06, 2.0, 12))} />
                <mesh position={[x, 0.9, z]} castShadow material={plain(i % 2 ? RED : '#1C1C26', { roughness: 0.6 })} geometry={geo('mmaPad', () => new THREE.CylinderGeometry(0.13, 0.13, 1.5, 16))} />
              </>
            )}
            {!open && (
              <group position={[mid.x, 0, mid.z]} rotation={[0, yaw, 0]}>
                <mesh position={[0, 1.05, 0]} material={fence} geometry={geo('mmaFenceGeo', () => new THREE.PlaneGeometry(len, 1.6))} />
                <Box p={[0, 1.86, 0]} s={[len, 0.1, 0.1]} c="#1C1C26" r={0.04} />
                <Box p={[0, 0.2, 0]} s={[len, 0.32, 0.06]} c={i % 2 ? '#1C1C26' : '#2A2A36'} r={0.02} />
                <Sign p={[0, 0.2, i < 4 ? 0.035 : -0.035]} rot={[0, i < 4 ? 0 : Math.PI, 0]} w={1.6} h={0.2} text={['WINTER ARC', 'NO DAYS OFF', 'FIGHT NIGHT', 'WA'][i % 4]} bg="#1C1C26" fg={['#FFD064', '#FF5A64', '#FFFFFF', '#7AA8FF'][i % 4]} depth={0.005} border={null} />
              </group>
            )}
          </group>
        );
      })}
      <mesh position={[0, 2.6 + crowdLift, 0]} material={crowd} geometry={geo('mmaCrowdGeo', () => new THREE.CylinderGeometry(11, 9, 6, 48, 1, true))} />
      {Array.from({ length: 24 }, (_, i) => {
        const a = (i / 24) * Math.PI * 2;
        const on = Math.sin(f * 0.2 + i * 2.1) > 0.4 - 0.5 * flash;
        return on ? <Halo key={i} p={[Math.sin(a) * 9.5, 1.8 + (i % 3) * 0.9, Math.cos(a) * 9.5]} s={0.18} c="#FFFFFF" i={0.9} id={`flash${i % 3}`} /> : null;
      })}
      <group position={[0, 6.2, 0]}>
        {[-1, 1].map((s) => (
          <Box key={s} p={[s * 2.2, 0, 0]} s={[0.14, 0.14, 6]} c="#2A2A33" r={0.01} o={{ m: 0.8, r: 0.35 }} />
        ))}
        {[-2.6, -0.9, 0.9, 2.6].map((z) => (
          <group key={z}>
            <Box p={[0, 0, z]} s={[4.6, 0.12, 0.12]} c="#2A2A33" r={0.01} o={{ m: 0.8, r: 0.35 }} />
            {[-1.4, 0, 1.4].map((x) => (
              <group key={x} position={[x, -0.2, z]}>
                <Box s={[0.22, 0.26, 0.22]} c="#16161C" r={0.03} />
                <Halo p={[0, -0.16, 0]} s={0.45} c={z < 0 && x !== 0 ? (x < 0 ? '#FF5A64' : '#7AA8FF') : '#FFF4E6'} i={(0.9 + 0.3 * pulse) * (0.3 + 0.7 * dim)} />
              </group>
            ))}
          </group>
        ))}
      </group>
      {jumbo && <Jumbotron jumbo={jumbo} p={jumboAt} s={jumboS} />}
    </>
  );
};

/** red MMA gloves: padding over each fist */
export const Gloves: React.FC<{ rig?: { sockets: { L: { pos: THREE.Vector3 }; R: { pos: THREE.Vector3 } } }; c?: string }> = ({ rig, c = RED }) => {
  if (!rig) return null;
  const m = plain(c, { roughness: 0.45 });
  return (
    <>
      {(['L', 'R'] as const).map((s) => (
        <mesh key={s} position={rig.sockets[s].pos} scale={0.062} material={m} castShadow geometry={geo('mma-glove', () => new THREE.SphereGeometry(1, 18, 14))} />
      ))}
    </>
  );
};

/** blend two foot specs; the knee's direction blends too, so it never snaps */
export const mixFoot = (a: FootSpec, b: FootSpec, k: number, sd: 1 | -1 = 1): FootSpec => ({
  ...b,
  pole: a.pole || b.pole ? (a.pole ?? kneePole(sd, a.yaw)).clone().lerp(b.pole ?? kneePole(sd, b.yaw), k).normalize() : undefined,
  at: a.at.clone().lerp(b.at, k),
  yaw: a.yaw + (b.yaw - a.yaw) * k,
  pitch: (a.pitch ?? 0) * (1 - k) + (b.pitch ?? 0) * k,
  goal: b.goal ? (a.goal ?? a.at).clone().lerp(b.goal, k) : undefined,
  goalW: (a.goalW ?? 0) * (1 - k) + (b.goalW ?? 0) * k,
});

/** a name sign over his head */
export const NameTag: React.FC<{ head?: THREE.Vector3; name: string; k: number; c?: string }> = ({ head, name, k, c = ORANGE }) =>
  head && k > 0.01 ? (
    <group position={[head.x, head.y + 0.36, head.z + 0.05]} scale={k}>
      <Sign w={0.56} h={0.17} text={name} bg={c} fg="#FFFFFF" depth={0.03} glow={0.25} radius={40} />
    </group>
  ) : null;

/** low smoke rolling over the mat */
export const FloorSmoke: React.FC<{ f: number; o: number; seed?: number }> = ({ f, o, seed = 5 }) => {
  if (o <= 0.01) return null;
  return (
    <>
      {Array.from({ length: 26 }).map((_, i) => {
        const r1 = Math.sin(i * 12.9898 + seed) * 43758.5453;
        const r = r1 - Math.floor(r1);
        const x = (((i * 0.53 + f * (0.012 + 0.008 * (i % 3))) % 6.4) + 6.4) % 6.4 - 3.2;
        const z = -2.9 + ((i * 0.37) % 1) * 4.2;
        return <Halo key={i} p={[x, 0.18 + 0.12 * r, z]} s={(0.9 + 0.7 * r) * o} c="#B8B4D0" i={0.32} id={`smoke${i % 3}`} />;
      })}
    </>
  );
};
