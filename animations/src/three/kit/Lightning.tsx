import React, { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import { noise1, rng } from './math';
import { propMats } from './props';
import { softDot } from './textures';

// Lightning for the 3D clips: glowing ribbons that always face the camera (a
// white core inside a blue halo), jagged paths that end exactly where they are
// told to, short arcs for crackling, and Zeus's thunderbolt. Everything is a
// pure function of the seed and the frame, so any frame renders on its own.

const v = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const g = <T,>(f: () => T) => {
  let val: T | null = null;
  return () => (val ??= f());
};

/** Alpha across a ribbon: 1 down the middle, 0 at the edges. */
const profile = (spread: number, power: number) =>
  g(() => {
    const c = document.createElement('canvas');
    c.width = 128;
    c.height = 2;
    const x = c.getContext('2d')!;
    const img = x.createImageData(128, 2);
    for (let i = 0; i < 128; i++) {
      const d = Math.abs((i + 0.5) / 64 - 1);
      const a = Math.exp(-Math.pow(d / spread, power)) * Math.pow(1 - d, 1.5);
      for (let row = 0; row < 2; row++) img.data.set([255, 255, 255, Math.round(a * 255)], (row * 128 + i) * 4);
    }
    x.putImageData(img, 0, 0);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.NoColorSpace;
    return t;
  });
const coreTex = profile(0.34, 2);
const haloTex = profile(0.5, 1.4);

/** A strip along `pts`, width `width(u)`, turned to face the camera. */
export const ribbonGeometry = (pts: THREE.Vector3[], width: (u: number) => number, cam: THREE.Vector3) => {
  const n = pts.length;
  const pos = new Float32Array(n * 6);
  const uv = new Float32Array(n * 4);
  const index: number[] = [];
  const tangent = v();
  const view = v();
  const side = v();
  for (let i = 0; i < n; i++) {
    tangent.subVectors(pts[Math.min(n - 1, i + 1)], pts[Math.max(0, i - 1)]);
    view.subVectors(cam, pts[i]);
    side.crossVectors(tangent, view);
    if (side.lengthSq() < 1e-14) side.set(1, 0, 0);
    side.normalize().multiplyScalar(width(i / (n - 1)) / 2);
    const p = pts[i];
    pos.set([p.x - side.x, p.y - side.y, p.z - side.z, p.x + side.x, p.y + side.y, p.z + side.z], i * 6);
    uv.set([0, i / (n - 1), 1, i / (n - 1)], i * 4);
    if (i < n - 1) index.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  geo.setIndex(index);
  geo.computeBoundingSphere();
  return geo;
};

/** One glowing ribbon: a hot `core` or a soft `halo`. */
export const Glow: React.FC<{ pts: THREE.Vector3[]; cam: THREE.Vector3; width: number | ((u: number) => number); kind: 'core' | 'halo'; color: [number, number, number]; opacity?: number }> = ({ pts, cam, width, kind, color, opacity = 1 }) => {
  const geo = useMemo(() => ribbonGeometry(pts, typeof width === 'number' ? () => width : width, cam), [pts, cam, width]);
  useEffect(() => () => geo.dispose(), [geo]);
  if (opacity <= 0.003) return null;
  return (
    <mesh geometry={geo} renderOrder={30} frustumCulled={false}>
      <meshBasicMaterial map={kind === 'core' ? coreTex() : haloTex()} color={new THREE.Color(...color)} transparent opacity={opacity} depthWrite={false} blending={THREE.AdditiveBlending} side={THREE.DoubleSide} />
    </mesh>
  );
};

// ---------------------------------------------------------------- paths
/** A jagged path from `a` to `b` (midpoint displacement); both ends stay put. */
export const boltPath = (a: THREE.Vector3, b: THREE.Vector3, seed: number, levels = 5, jag = 0.24) => {
  const r = rng(seed);
  let pts = [a.clone(), b.clone()];
  let amp = a.distanceTo(b) * jag;
  for (let l = 0; l < levels; l++) {
    const next: THREE.Vector3[] = [pts[0]];
    for (let i = 0; i < pts.length - 1; i++) {
      const p = pts[i];
      const q = pts[i + 1];
      const d = q.clone().sub(p).normalize();
      const p1 = d.clone().cross(Math.abs(d.y) > 0.9 ? v(1, 0, 0) : v(0, 1, 0)).normalize();
      const p2 = d.clone().cross(p1);
      const mid = p.clone().add(q).multiplyScalar(0.5).addScaledVector(p1, (r() * 2 - 1) * amp).addScaledVector(p2, (r() * 2 - 1) * amp);
      next.push(mid, q);
    }
    pts = next;
    amp *= 0.52;
  }
  return pts;
};

/** The bolt from the sky: a main channel and a few forks. */
export const Strike: React.FC<{ from: THREE.Vector3; to: THREE.Vector3; cam: THREE.Vector3; seed: number; k: number; forks?: number; flicker?: number }> = ({ from, to, cam, seed, k, forks = 4, flicker = 0 }) => {
  const main = useMemo(() => boltPath(from, to, seed, 6, 0.16), [from, to, seed]);
  const branches = useMemo(() => {
    const r = rng(seed * 7 + 3 + flicker);
    return Array.from({ length: forks }, (_, i) => {
      const at = main[Math.floor((0.12 + 0.62 * r()) * (main.length - 1))];
      const dir = v((r() - 0.5) * 1.6, -0.45 - r() * 0.6, (r() - 0.5) * 1.2).normalize().multiplyScalar(0.7 + r() * 1.3);
      return boltPath(at, at.clone().add(dir), seed * 13 + i + flicker * 5, 4, 0.3);
    });
  }, [main, seed, forks, flicker]);
  if (k <= 0.01) return null;
  const taper = (w: number) => (u: number) => w * (0.55 + 0.45 * u);
  return (
    <>
      <Glow pts={main} cam={cam} width={taper(0.2 * k + 0.05)} kind="halo" color={[0.9, 1.5, 3.4]} opacity={0.85 * k} />
      <Glow pts={main} cam={cam} width={taper(0.045 * (0.5 + k))} kind="core" color={[6, 7.2, 10]} opacity={k} />
      {branches.map((b, i) => (
        <React.Fragment key={i}>
          <Glow pts={b} cam={cam} width={0.09 * k + 0.02} kind="halo" color={[0.9, 1.5, 3.4]} opacity={0.6 * k} />
          <Glow pts={b} cam={cam} width={0.016 * (0.5 + k)} kind="core" color={[5, 6.4, 9]} opacity={0.9 * k} />
        </React.Fragment>
      ))}
    </>
  );
};

/** Crackling arcs hopping between points near `anchors`; a new set every frame. */
export const Arcs: React.FC<{ anchors: THREE.Vector3[]; cam: THREE.Vector3; f: number; n?: number; reach?: number; k?: number; seed?: number }> = ({ anchors, cam, f, n = 5, reach = 0.26, k = 1, seed = 0 }) => {
  const arcs = useMemo(() => {
    const r = rng(Math.floor(f) * 131 + seed * 17 + 5);
    const out: { pts: THREE.Vector3[]; life: number }[] = [];
    for (let i = 0; i < n; i++) {
      const a = anchors[Math.floor(r() * anchors.length)].clone().add(v((r() - 0.5) * 0.14, (r() - 0.5) * 0.14, (r() - 0.5) * 0.14));
      const d = v(r() - 0.5, r() - 0.35, r() - 0.5).normalize().multiplyScalar(reach * (0.45 + 0.75 * r()));
      const life = r() < 0.72 ? 0.55 + 0.45 * r() : 0;
      out.push({ pts: boltPath(a, a.clone().add(d), Math.floor(r() * 1e6), 3, 0.34), life });
    }
    return out;
  }, [anchors, f, n, reach, seed]);
  return (
    <>
      {arcs.map((a, i) =>
        a.life > 0 ? (
          <React.Fragment key={i}>
            <Glow pts={a.pts} cam={cam} width={0.07} kind="halo" color={[0.8, 1.4, 3.2]} opacity={0.55 * a.life * k} />
            <Glow pts={a.pts} cam={cam} width={0.011} kind="core" color={[5, 6.4, 9]} opacity={a.life * k} />
          </React.Fragment>
        ) : null,
      )}
    </>
  );
};

/** A streak along a path (the bolt's wake): thick and bright at the head, thin and dim at the tail. */
export const Streak: React.FC<{ pts: THREE.Vector3[]; cam: THREE.Vector3; k?: number; width?: number }> = ({ pts, cam, k = 1, width = 0.12 }) => (
  <>
    <Glow pts={pts} cam={cam} width={(u) => width * (0.1 + 0.9 * u)} kind="halo" color={[1.0, 1.7, 3.8]} opacity={0.8 * k} />
    <Glow pts={pts} cam={cam} width={(u) => width * 0.32 * (0.1 + 0.9 * u)} kind="core" color={[5, 6.4, 9]} opacity={k} />
  </>
);

/** A soft cold-white glow (sprite). */
export const GlowSprite: React.FC<{ at: THREE.Vector3; size: number; k?: number; color?: [number, number, number] }> = ({ at, size, k = 1, color = [1.5, 2.3, 4.2] }) => {
  const mat = useMemo(() => new THREE.SpriteMaterial({ map: softDot(), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }), []);
  mat.color.setRGB(color[0] * k, color[1] * k, color[2] * k);
  if (k <= 0.01) return null;
  return <sprite material={mat} position={at} scale={[size, size, 1]} renderOrder={29} />;
};

// ---------------------------------------------------------------- the thunderbolt
/** One flat zigzag spike along +x, from the handle out. */
const spikeGeometry = g(() => {
  const c: [number, number][] = [[0, 0], [0.065, 0.034], [0.125, -0.03], [0.19, 0.04], [0.255, -0.026], [0.315, 0.03], [0.37, -0.01], [0.41, 0]];
  const half = (i: number) => 0.024 * Math.pow(1 - i / (c.length - 1), 0.75) + 0.0015;
  const top = c.map(([x, y], i) => new THREE.Vector2(x, y + half(i)));
  const bottom = c.map(([x, y], i) => new THREE.Vector2(x, y - half(i))).reverse();
  const geo = new THREE.ExtrudeGeometry(new THREE.Shape([...top, ...bottom]), { depth: 0.012, bevelEnabled: false });
  geo.translate(0, 0, -0.006);
  return geo;
});
const handleGeometry = g(() => new THREE.CylinderGeometry(0.019, 0.019, 0.2, 18).rotateZ(Math.PI / 2));
const capGeometry = g(() => new THREE.CylinderGeometry(0.034, 0.026, 0.05, 18).rotateZ(Math.PI / 2));

/** Zeus's thunderbolt: a gold handle with three glowing zigzag spikes at each end. Handle along local x; place it in the palm socket. */
export const Thunderbolt: React.FC<{ pos: THREE.Vector3; q: THREE.Quaternion; f: number; scale?: number; glow?: number }> = ({ pos, q, f, scale = 1, glow = 1 }) => {
  const M = propMats();
  const spike = useMemo(() => new THREE.MeshBasicMaterial({ color: new THREE.Color(2.4, 3.6, 6.2) }), []);
  const flick = 0.86 + 0.28 * noise1(f * 0.9, 31);
  spike.color.setRGB(2.4 * flick * glow, 3.6 * flick * glow, 6.2 * flick * glow);
  if (scale <= 0.001) return null;
  return (
    <group position={pos} quaternion={q} scale={[scale, scale, scale]}>
      <mesh geometry={handleGeometry()} material={M.gold} />
      {[-1, 1].map((s) => (
        <group key={s} rotation={[0, s > 0 ? 0 : Math.PI, 0]}>
          <mesh geometry={capGeometry()} material={M.gold} position={[0.1, 0, 0]} />
          {[0, 1, 2].map((i) => (
            <mesh key={i} geometry={spikeGeometry()} material={spike} position={[0.12, 0, 0]} rotation={[(i * Math.PI * 2) / 3 + 0.5 + noise1(f * 0.6 + i * 3 + s * 7, 41) * 0.14, noise1(f * 0.5 + i * 5 + s, 43) * 0.1, 0.2 + (i === 0 ? 0 : 0.06)]} />
          ))}
          <GlowSprite at={v(s > 0 ? 0 : 0, 0, 0).set(0.46, 0, 0)} size={0.34} k={0.55 * glow} />
        </group>
      ))}
      <GlowSprite at={v(0, 0, 0)} size={0.5} k={0.5 * glow} />
    </group>
  );
};
