import React from 'react';
import * as THREE from 'three';
import { rng } from '../kit/math';
import { V3 } from '../kit/moves';
import { Cyl, Sky } from '../jokes/kit';
import { Halo, geo, once, picture, plain } from '../jokes/look';

// Outdoor pieces shared by the activity clips: grass, rolling hills, soft
// clouds, round trees, an athletics track running along z, and a sun that
// covers a long stretch of ground with crisp shadows.

export const grassTex = (key = 'act-grass', base = '#5DAA52', seed = 7) =>
  picture(key, 512, 512, (c, w, h, r) => {
    c.fillStyle = base;
    c.fillRect(0, 0, w, h);
    for (let i = 0; i < 9000; i++) {
      c.fillStyle = r() < 0.5 ? 'rgba(40,110,40,0.35)' : 'rgba(170,220,120,0.3)';
      c.fillRect(r() * w, r() * h, 2, 4 + r() * 4);
    }
    // mowing stripes
    c.globalAlpha = 0.06;
    c.fillStyle = '#FFFFFF';
    c.fillRect(0, 0, w, h / 2);
    c.globalAlpha = 1;
  }, seed);

export const grassMat = (repeat = 14, key = 'act-grass', base = '#5DAA52') =>
  once(`${key}|mat|${repeat}`, () => {
    const t = grassTex(key, base).clone();
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(repeat, repeat);
    t.needsUpdate = true;
    return new THREE.MeshStandardMaterial({ map: t, roughness: 0.95 });
  });

/** a running track's rubber: lanes along the texture's height (one tile = 4 m of track) */
export const trackTex = (o: { lanes: number; color: string; line?: string; seed?: number }) =>
  picture(`act-track-${o.lanes}-${o.color}`, 512, 512, (c, w, h, r) => {
    c.fillStyle = o.color;
    c.fillRect(0, 0, w, h);
    // the rubber's speckle
    for (let i = 0; i < 14000; i++) {
      c.fillStyle = r() < 0.5 ? 'rgba(0,0,0,0.18)' : 'rgba(255,255,255,0.12)';
      c.fillRect(r() * w, r() * h, 1.5, 1.5);
    }
    // lane lines (the outer edges too)
    c.fillStyle = o.line ?? '#F7F6F2';
    for (let i = 0; i <= o.lanes; i++) {
      const x = Math.min(w - 5, Math.max(0, (i / o.lanes) * w - 2.5));
      c.fillRect(x, 0, 5, h);
    }
  }, o.seed ?? 5);

/** A track along z from z0 to z1, centred on x, `width` metres wide, with a kerb on each side. */
export const Track: React.FC<{ x?: number; z0: number; z1: number; width: number; lanes: number; color: string }> = ({ x = 0, z0, z1, width, lanes, color }) => {
  const len = z1 - z0;
  const m = once(`act-trackMat-${lanes}-${color}-${len}`, () => {
    const t = trackTex({ lanes, color }).clone();
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(1, len / 4);
    t.needsUpdate = true;
    return new THREE.MeshStandardMaterial({ map: t, roughness: 0.82 });
  });
  return (
    <group position={[x, 0, (z0 + z1) / 2]}>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.004, 0]} material={m} receiveShadow geometry={geo(`act-track-${width}-${len}`, () => new THREE.PlaneGeometry(width, len))} />
      {[-1, 1].map((s) => (
        <mesh key={s} position={[s * (width / 2 + 0.05), 0.03, 0]} material={plain('#EDEBE4', { roughness: 0.7 })} castShadow receiveShadow geometry={geo(`act-kerb-${len}`, () => new THREE.BoxGeometry(0.1, 0.06, len))} />
      ))}
    </group>
  );
};

export type Hill = [number, number, number, number, string];
export const Hills: React.FC<{ hills: Hill[] }> = ({ hills }) => (
  <>
    {hills.map(([x, z, s, h, c], i) => (
      <mesh key={i} position={[x, -0.3, z]} scale={[s, h, s * 0.6]} material={plain(c, { roughness: 0.95 })} receiveShadow geometry={geo('act-hill', () => new THREE.SphereGeometry(1, 32, 16, 0, Math.PI * 2, 0, Math.PI / 2))} />
    ))}
  </>
);

export const clouds = (seed: number, n: number, z: number, spread = 22) => {
  const r = rng(seed);
  return Array.from({ length: n }, () => ({ x: (r() - 0.5) * spread, y: 7 + r() * 4, z: z - r() * 8, s: 3 + r() * 3 }));
};
export const Clouds: React.FC<{ f: number; list: { x: number; y: number; z: number; s: number }[]; drift?: number; i?: number; c?: string }> = ({ f, list, drift = 0.02, i = 0.9, c = '#FFFFFF' }) => (
  <>
    {list.map((k, j) => (
      <Halo key={j} p={[k.x + drift * f, k.y, k.z]} s={k.s} c={c} i={i} id={`actCloud${j % 3}`} />
    ))}
  </>
);

/** a round leafy tree (or a pine), set down at p */
export const ParkTree: React.FC<{ p: V3; s?: number; c?: string; pine?: boolean }> = ({ p, s = 1, c = '#4A9A4E', pine = false }) => (
  <group position={p} scale={s}>
    <Cyl p={[0, 0.45, 0]} r={0.08} r2={0.1} h={0.9} c="#6B4630" />
    {pine ? (
      <>
        <mesh position={[0, 1.35, 0]} castShadow material={plain(c, { roughness: 0.9 })} geometry={geo('act-pine1', () => new THREE.ConeGeometry(0.62, 1.2, 9))} />
        <mesh position={[0, 1.95, 0]} castShadow material={plain(c, { roughness: 0.9 })} geometry={geo('act-pine2', () => new THREE.ConeGeometry(0.45, 0.95, 9))} />
      </>
    ) : (
      <>
        <mesh position={[0, 1.25, 0]} castShadow material={plain(c, { roughness: 0.9 })} geometry={geo('act-crown', () => new THREE.IcosahedronGeometry(0.62, 1))} />
        <mesh position={[0.28, 1.0, 0.1]} castShadow material={plain(c, { roughness: 0.9 })} geometry={geo('act-crown2', () => new THREE.IcosahedronGeometry(0.4, 1))} />
      </>
    )}
  </group>
);

/** sky, haze, sun, sky fill and a back light, for a sunny day. The sun's shadow covers a square 2*span metres across around the origin. */
export const SunnyDay: React.FC<{ span?: number; sun?: V3; sunC?: string; sunI?: number; sky?: [string, string, string]; fog?: [string, number, number]; hemi?: [string, string, number]; back?: [string, number] }> = ({
  span = 12,
  sun = [4, 9, 6],
  sunC = '#FFF1D8',
  sunI = 2.8,
  sky = ['#4E9DE6', '#A9D8F6', '#DFF1FA'],
  fog = ['#CDE8F7', 18, 55],
  hemi = ['#CFE8FF', '#5A7A3A', 1.15],
  back = ['#FFE2B8', 0.8],
}) => {
  // the sun shines toward the origin, so its shadow camera is centred there: keep each clip's action near (0, 0, 0)
  return (
    <>
      <color attach="background" args={[sky[1]]} />
      <fog attach="fog" args={fog} />
      <Sky top={sky[0]} mid={sky[1]} low={sky[2]} />
      <directionalLight position={sun} color={sunC} intensity={sunI} castShadow shadow-mapSize={[4096, 4096]} shadow-bias={-0.0003} shadow-normalBias={0.03}>
        <orthographicCamera attach="shadow-camera" args={[-span, span, span, -span, 0.5, 60]} />
      </directionalLight>
      <hemisphereLight args={[hemi[0], hemi[1], hemi[2]]} />
      <directionalLight position={[-3, 2.5, -6]} color={back[0]} intensity={back[1]} />
    </>
  );
};
