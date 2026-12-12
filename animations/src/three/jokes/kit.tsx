import React, { useMemo } from 'react';
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { SFX_FONT, TITLE_FONT } from '../../fonts';
import { E, clamp, rng, seg } from '../kit/math';
import { ARMS, ArmPose, V3, blendArm, handFrom, v } from '../kit/moves';
import { CamDef, CamKeys } from '../kit/camera';
import { BodySpec, Face, FootSpec, HandSpec, Pose, SK } from '../kit/rig';
import { hit } from '../kit/stage';

// Shared pieces for the 3D inside jokes: toy-like sets built from rounded
// boxes in the cartoon clips' colours, signs with real lettering, and the
// moves the Blender Flexander needs outside the gym (walking, running,
// sitting, standing anywhere in the set facing any way).

export const INK = '#341720';
const KV = 1.527;
/** a real ankle height (m) as the kit's ankle height */
export const ankleY = (y: number) => SK.ankleH + (y - 0.077) / KV;
/** a real pelvis height (m) as the kit's pelvis height */
export const pelvisY = (y: number) => SK.standY + (y - 1.023) / KV;

// ---------------------------------------------------------------- materials and shapes
const mats = new Map<string, THREE.MeshStandardMaterial>();
export type MatOpts = { r?: number; m?: number; e?: string; ei?: number; map?: THREE.Texture | null; side?: THREE.Side };
export const mat = (color: string, o: MatOpts = {}) => {
  const key = `${color}|${o.r}|${o.m}|${o.e}|${o.ei}|${o.map?.uuid}|${o.side}`;
  let m = mats.get(key);
  if (!m) {
    m = new THREE.MeshStandardMaterial({ color, roughness: o.r ?? 0.62, metalness: o.m ?? 0, emissive: o.e ?? '#000000', emissiveIntensity: o.ei ?? 1, map: o.map ?? null, side: o.side ?? THREE.FrontSide });
    mats.set(key, m);
  }
  return m;
};
const geos = new Map<string, THREE.BufferGeometry>();
const geo = (key: string, make: () => THREE.BufferGeometry) => {
  let g = geos.get(key);
  if (!g) geos.set(key, (g = make()));
  return g;
};
type Place = { p?: V3; rot?: V3; shadow?: boolean };
export const Box: React.FC<Place & { s: V3; c?: string; r?: number; o?: MatOpts; material?: THREE.Material }> = ({ p = [0, 0, 0], s, c = '#ffffff', r = 0.02, o, rot, shadow = true, material }) => (
  <mesh position={p} rotation={rot} castShadow={shadow} receiveShadow geometry={geo(`b${s}|${r}`, () => new RoundedBoxGeometry(s[0], s[1], s[2], 2, Math.min(r, s[0] / 2.01, s[1] / 2.01, s[2] / 2.01)))} material={material ?? mat(c, o)} />
);
export const Cyl: React.FC<Place & { r: number; r2?: number; h: number; c?: string; o?: MatOpts; n?: number }> = ({ p = [0, 0, 0], r, r2, h, c = '#ffffff', o, rot, n = 24, shadow = true }) => (
  <mesh position={p} rotation={rot} castShadow={shadow} receiveShadow geometry={geo(`c${r}|${r2}|${h}|${n}`, () => new THREE.CylinderGeometry(r2 ?? r, r, h, n))} material={mat(c, o)} />
);
export const Ball: React.FC<Place & { r: number; c?: string; o?: MatOpts; sy?: number }> = ({ p = [0, 0, 0], r, c = '#ffffff', o, rot, sy = 1, shadow = true }) => (
  <mesh position={p} rotation={rot} scale={[1, sy, 1]} castShadow={shadow} receiveShadow geometry={geo(`s${r}`, () => new THREE.SphereGeometry(r, 24, 16))} material={mat(c, o)} />
);

// ---------------------------------------------------------------- lettering
const texs = new Map<string, THREE.CanvasTexture>();
/** A sign face: rounded panel, ink border, text in the clips' title font. Lines split on '|'. */
export const signTex = (text: string, o: { w?: number; h?: number; bg?: string; fg?: string; border?: string | null; font?: 'title' | 'sfx'; size?: number; radius?: number } = {}) => {
  const key = JSON.stringify([text, o]);
  let t = texs.get(key);
  if (t) return t;
  const W = o.w ?? 512;
  const H = o.h ?? 256;
  const cv = document.createElement('canvas');
  cv.width = W;
  cv.height = H;
  const c = cv.getContext('2d')!;
  const rad = o.radius ?? 28;
  if (o.bg) {
    c.fillStyle = o.bg;
    c.beginPath();
    c.roundRect(4, 4, W - 8, H - 8, rad);
    c.fill();
  }
  if (o.border !== null && o.bg) {
    c.lineWidth = 12;
    c.strokeStyle = o.border ?? INK;
    c.beginPath();
    c.roundRect(8, 8, W - 16, H - 16, rad - 4);
    c.stroke();
  }
  const lines = text.split('|');
  const size = o.size ?? Math.min((H * 0.62) / lines.length, (W * 1.5) / Math.max(...lines.map((l) => l.length)));
  c.font = `${size}px ${o.font === 'sfx' ? SFX_FONT : `"${TITLE_FONT}"`}`;
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.fillStyle = o.fg ?? INK;
  lines.forEach((l, i) => c.fillText(l, W / 2, H / 2 + (i - (lines.length - 1) / 2) * size * 1.05 + size * 0.06));
  t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  texs.set(key, t);
  return t;
};
/** A flat sign in the set. glow: lit from inside (neon, screens). */
export const Sign: React.FC<Place & { w: number; h: number; text: string; bg?: string; fg?: string; glow?: number; font?: 'title' | 'sfx'; border?: string | null; size?: number; depth?: number; radius?: number }> = ({ p = [0, 0, 0], rot, w, h, text, bg = '#FFF6E8', fg = INK, glow = 0, font, border, size, depth = 0.04, radius }) => {
  const tex = signTex(text, { w: Math.round(512 * Math.min(2, w / h > 1 ? Math.min(2, w / h / 2 + 0.5) : 1)), h: Math.round((512 * Math.min(2, w / h > 1 ? Math.min(2, w / h / 2 + 0.5) : 1) * h) / w), bg, fg, font, border, size, radius });
  const face = useMemo(() => new THREE.MeshStandardMaterial({ map: tex, roughness: 0.55, emissive: glow ? '#ffffff' : '#000000', emissiveMap: glow ? tex : null, emissiveIntensity: glow }), [tex, glow]);
  return (
    <group position={p} rotation={rot}>
      {depth > 0 && <Box p={[0, 0, -depth / 2 - 0.001]} s={[w, h, depth]} c={INK} r={Math.min(0.02, depth / 2)} />}
      <mesh material={face} receiveShadow geometry={geo(`p${w}|${h}`, () => new THREE.PlaneGeometry(w, h))} />
    </group>
  );
};

// ---------------------------------------------------------------- sky, ground, light
/** A sky dome with a vertical gradient (top, horizon, below), plus stars at night. */
export const Sky: React.FC<{ top: string; mid: string; low?: string; stars?: number; moon?: V3 }> = ({ top, mid, low, stars = 0, moon }) => {
  const m = useMemo(() => {
    const cv = document.createElement('canvas');
    cv.width = 4;
    cv.height = 256;
    const c = cv.getContext('2d')!;
    const g = c.createLinearGradient(0, 0, 0, 256);
    g.addColorStop(0, top);
    g.addColorStop(0.48, mid);
    g.addColorStop(0.56, low ?? mid);
    g.addColorStop(1, low ?? mid);
    c.fillStyle = g;
    c.fillRect(0, 0, 4, 256);
    const t = new THREE.CanvasTexture(cv);
    t.colorSpace = THREE.SRGBColorSpace;
    return new THREE.MeshBasicMaterial({ map: t, side: THREE.BackSide, fog: false, depthWrite: false });
  }, [top, mid, low]);
  const starPts = useMemo(() => {
    if (!stars) return null;
    const r = rng(9);
    const pos: number[] = [];
    for (let i = 0; i < stars; i++) {
      const a = r() * Math.PI * 2;
      const e = 0.12 + r() * 1.2;
      pos.push(Math.cos(a) * Math.cos(e) * 38, Math.sin(e) * 38, Math.sin(a) * Math.cos(e) * 38);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    return g;
  }, [stars]);
  return (
    <>
      <mesh material={m} renderOrder={-10}>
        <sphereGeometry args={[40, 32, 16]} />
      </mesh>
      {starPts && (
        <points geometry={starPts}>
          <pointsMaterial color={new THREE.Color(1.6, 1.6, 1.7)} size={2.2} sizeAttenuation={false} fog={false} />
        </points>
      )}
      {moon && (
        <mesh position={moon}>
          <circleGeometry args={[1.6, 40]} />
          <meshBasicMaterial color={new THREE.Color(2.2, 2.1, 1.7)} fog={false} />
        </mesh>
      )}
    </>
  );
};
export const Ground: React.FC<{ c: string; y?: number; size?: number; r?: number; o?: MatOpts }> = ({ c, y = 0, size = 60, r = 0.85, o }) => (
  <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, y, 0]} receiveShadow geometry={geo(`g${size}`, () => new THREE.PlaneGeometry(size, size))} material={mat(c, { r, ...o })} />
);
/** Key light with soft shadows, sky/ground fill, and a rim from behind. */
export const Lights: React.FC<{ sun: V3; sunC?: string; sunI?: number; sky?: string; ground?: string; hemiI?: number; rim?: string; rimI?: number; span?: number; fill?: number }> = ({ sun, sunC = '#FFF1DC', sunI = 3.2, sky = '#BFDFFF', ground = '#8A6F62', hemiI = 1.1, rim = '#9FC4FF', rimI = 1.2, span = 4.5, fill = 0.7 }) => {
  const target = useMemo(() => {
    const o = new THREE.Object3D();
    o.position.set(0, 0.9, 0);
    return o;
  }, []);
  const d = new THREE.Vector3(...sun).normalize();
  return (
    <>
      <primitive object={target} />
      <directionalLight position={[d.x * 14, d.y * 14 + 0.9, d.z * 14]} target={target} color={sunC} intensity={sunI} castShadow shadow-mapSize={[2048, 2048]} shadow-bias={-0.0004} shadow-normalBias={0.02} shadow-radius={3}>
        <orthographicCamera attach="shadow-camera" args={[-span, span, span, -span, 1, 40]} />
      </directionalLight>
      <hemisphereLight args={[sky, ground, hemiI]} />
      <directionalLight position={[-d.x * 6, 5, -8]} color={rim} intensity={rimI} />
      {/* a soft fill from the camera side, so faces never go dark */}
      <directionalLight position={[0.6, 1.6, 6]} color="#FFF4EA" intensity={fill} />
    </>
  );
};

// ---------------------------------------------------------------- buildings
export type Win = { rows: number; cols: number; lit?: number; c?: string; frame?: string };
/** A house or shop front facing +z, standing on the ground at (x, z). */
export const Building: React.FC<{ x: number; z: number; w: number; h: number; d?: number; c: string; trim?: string; win?: Win; roof?: 'flat' | 'gable'; roofC?: string; seed?: number; door?: string; night?: boolean }> = ({ x, z, w, h, d = 2, c, trim = '#FFF6E8', win, roof = 'flat', roofC = '#7A4A3A', seed = 1, door, night = false }) => {
  const r = rng(seed);
  const wins: { p: V3; lit: boolean }[] = [];
  const ww = win ? (w * 0.55) / win.cols : 0;
  const wh = win ? Math.min(ww * 1.35, ((h - (door ? 1.2 : 0.4)) * 0.55) / win.rows) : 0;
  if (win)
    for (let i = 0; i < win.rows; i++)
      for (let j = 0; j < win.cols; j++) {
        const px = -w / 2 + (w / win.cols) * (j + 0.5);
        const py = h - (h - (door ? 1.3 : 0.3)) * ((i + 0.55) / win.rows);
        const lit = r() < (win.lit ?? 0);
        if (door && i === win.rows - 1 && Math.abs(px) < 0.6) continue;
        wins.push({ p: [px, py, d / 2 + 0.012], lit });
      }
  return (
    <group position={[x, 0, z]}>
      <Box p={[0, h / 2, 0]} s={[w, h, d]} c={c} r={0.04} o={{ r: 0.85 }} />
      {roof === 'flat' ? <Box p={[0, h + 0.06, 0]} s={[w + 0.12, 0.12, d + 0.12]} c={trim} r={0.03} /> : (
        <mesh position={[0, h, 0]} castShadow receiveShadow material={mat(roofC, { r: 0.8 })} geometry={geo(`roof${w}|${d}`, () => {
          const s = new THREE.Shape([new THREE.Vector2(-w / 2 - 0.15, 0), new THREE.Vector2(w / 2 + 0.15, 0), new THREE.Vector2(0, w * 0.42)]);
          const g = new THREE.ExtrudeGeometry(s, { depth: d + 0.2, bevelEnabled: false });
          g.translate(0, 0, -(d + 0.2) / 2);
          return g;
        })} />
      )}
      {wins.map((wn, i) => (
        <group key={i} position={wn.p}>
          <Box s={[ww + 0.08, wh + 0.08, 0.04]} c={win?.frame ?? trim} r={0.015} shadow={false} />
          <Box p={[0, 0, 0.022]} s={[ww, wh, 0.02]} c={wn.lit && night ? '#FFD98A' : win?.c ?? '#8FC6E8'} r={0.006} shadow={false} o={wn.lit && night ? { e: '#FFC765', ei: 1.8 } : { r: 0.15, m: 0.1 }} />
        </group>
      ))}
      {door && (
        <group position={[0, 0, d / 2]}>
          <Box p={[0, 0.58, 0.01]} s={[0.86, 1.16, 0.06]} c={trim} r={0.02} />
          <Box p={[0, 0.55, 0.04]} s={[0.7, 1.06, 0.04]} c={door} r={0.015} />
          <Ball p={[0.24, 0.55, 0.08]} r={0.03} c="#F5C84A" o={{ m: 0.8, r: 0.3 }} />
        </group>
      )}
    </group>
  );
};
/** A row of buildings behind the action, along z = zRow, from x0 to x1. */
export const Row: React.FC<{ zRow: number; x0: number; x1: number; colors: string[]; seed?: number; hMin?: number; hMax?: number; win?: Win; roof?: 'flat' | 'gable'; night?: boolean; gap?: number }> = ({ zRow, x0, x1, colors, seed = 3, hMin = 2.6, hMax = 4.2, win, roof = 'flat', night, gap = 0.06 }) => {
  const r = rng(seed);
  const out: React.ReactNode[] = [];
  let x = x0;
  let i = 0;
  while (x < x1) {
    const w = 1.6 + r() * 1.1;
    const h = hMin + r() * (hMax - hMin);
    out.push(<Building key={i} x={x + w / 2} z={zRow - r() * 0.3} w={w} h={h} d={1.6} c={colors[i % colors.length]} win={win} roof={roof} seed={seed * 31 + i} night={night} roofC={['#7A4A3A', '#5A6A8A', '#8A5A6A'][i % 3]} />);
    x += w + gap;
    i++;
  }
  return <>{out}</>;
};
export const Tree: React.FC<{ p: V3; s?: number; snow?: boolean; c?: string }> = ({ p, s = 1, snow = false, c = '#2F7A4F' }) => (
  <group position={p} scale={s}>
    <Cyl p={[0, 0.25, 0]} r={0.08} h={0.5} c="#6B4630" />
    {[0, 1, 2].map((i) => (
      <group key={i}>
        <Cyl p={[0, 0.65 + i * 0.42, 0]} r={0.62 - i * 0.16} r2={0.05} h={0.75} c={c} n={10} o={{ r: 0.9 }} />
        {snow && <Cyl p={[0, 0.82 + i * 0.42, 0]} r={0.36 - i * 0.1} r2={0.04} h={0.4} c="#F4FAFF" n={10} o={{ r: 0.95 }} />}
      </group>
    ))}
  </group>
);

// ---------------------------------------------------------------- moving Flexander around
/** A point in his own frame (x his left, z his front) placed at (x0, z0) facing yaw. */
export const placer = (x0: number, z0: number, yaw: number) => {
  const cy = Math.cos(yaw);
  const sy = Math.sin(yaw);
  return (x: number, y: number, z: number) => v(x0 + x * cy + z * sy, y, z0 - x * sy + z * cy);
};
/** Feet planted side by side at (x0, z0), facing yaw. */
export const stance = (x0: number, z0: number, yaw: number, w = 0.2, heel = 0): { L: FootSpec; R: FootSpec } => {
  const P = placer(x0, z0, yaw);
  const hp = Math.asin(clamp(heel / 0.11, 0, 0.9));
  return { L: { at: P(w, SK.ankleH + heel, 0), yaw: yaw + 0.12, pitch: hp }, R: { at: P(-w, SK.ankleH + heel, 0), yaw: yaw - 0.12, pitch: hp } };
};

export type Walk = { t0: number; t1: number; from: [number, number]; to: [number, number]; step: number; lift?: number; width?: number; run?: boolean };
const ramp = (u: number, a = 0.18) => {
  // constant speed with eased ends (velocity is continuous)
  const v0 = 1 / (1 - a);
  if (u < a) return (v0 * u * u) / (2 * a);
  if (u > 1 - a) return 1 - (v0 * (1 - u) * (1 - u)) / (2 * a);
  return v0 * (u - a / 2);
};
/** A walk (or run) from `from` to `to` between t0 and t1: pelvis, feet, heading, stride phase and how fast he's going (0-1). */
export const walk = (t: number, w: Walk) => {
  const dx = w.to[0] - w.from[0];
  const dz = w.to[1] - w.from[1];
  const len = Math.hypot(dx, dz);
  const yaw = Math.atan2(dx, dz);
  const dir = { x: dx / (len || 1), z: dz / (len || 1) };
  const left = { x: Math.cos(yaw), z: -Math.sin(yaw) };
  const d = (tt: number) => len * ramp(seg(tt, w.t0, w.t1));
  const ground = (tt: number) => ({ x: w.from[0] + dir.x * d(tt), z: w.from[1] + dir.z * d(tt) });
  const stride = (tt: number) => d(tt + w.step / 2) - d(tt - w.step / 2);
  const width = w.width ?? 0.13;
  const lift = w.lift ?? (w.run ? 0.14 : 0.07);
  const plant = (k: number, side: number) => {
    const tl = k < 0 ? w.t0 : w.t0 + (k + 1) * w.step;
    const g = ground(tl);
    const ahead = k < 0 ? 0 : 0.5 * stride(tl);
    return { x: g.x + dir.x * ahead + left.x * width * side, z: g.z + dir.z * ahead + left.z * width * side };
  };
  const last = Math.ceil((w.t1 - w.t0) / w.step) + 1;
  const foot = (sideIdx: 0 | 1): FootSpec => {
    const side = sideIdx === 0 ? 1 : -1;
    const n = Math.floor((t - w.t0) / w.step);
    let s = n - ((((n - sideIdx) % 2) + 2) % 2);
    if (s > last) s = last - ((((last - sideIdx) % 2) + 2) % 2);
    const ts = w.t0 + s * w.step;
    const from = plant(s - 2 < 0 ? -1 : s - 2, side);
    const to = s < 0 ? plant(-1, side) : plant(s, side);
    const u = s < 0 ? 1 : clamp((t - ts) / w.step);
    const k = E.sine(u);
    const moved = Math.hypot(to.x - from.x, to.z - from.z);
    const m = clamp(moved / 0.12);
    const h = Math.sin(Math.PI * u) * lift * m;
    // heel up as it pushes off, toes up as it lands
    const pitch = (u < 0.5 ? 0.35 * Math.sin(Math.PI * 2 * u) : -0.15 * Math.sin(Math.PI * (2 * u - 1))) * m;
    return { at: v(from.x + (to.x - from.x) * k, ankleY(0.077 + h), from.z + (to.z - from.z) * k), yaw: yaw + 0.1 * side, pitch };
  };
  const g = ground(t);
  const speed = clamp(stride(t) / (w.run ? 0.55 : 0.3));
  const phase = (t - w.t0) / w.step;
  const bob = (w.run ? 0.05 : 0.016) * Math.abs(Math.sin(Math.PI * phase)) * speed;
  const pelvis = v(g.x, pelvisY(w.run ? 0.99 : 1.005) + bob / KV, g.z);
  return { pelvis, feet: { L: foot(0), R: foot(1) }, yaw, phase, speed, ground: g };
};
/** Arms swinging with the walk (opposite to the legs), or pumping when running. */
export const swingArms = (phase: number, speed: number, run = false): { L: ArmPose; R: ArmPose } => {
  const c = Math.cos(Math.PI * phase) * speed;
  if (run) {
    const pump = (s: number): ArmPose => ({ at: [0.33, 0.02 + 0.08 * s, 0.1 + 0.24 * s], axis: [0, 1, 0.3], pole: [1, -0.4, -0.6], shape: 'fist' });
    return { L: pump(c), R: pump(-c) };
  }
  const sw = (s: number): ArmPose => ({ at: [0.37, -0.27 + 0.02 * Math.abs(s), 0.07 + 0.15 * s], axis: [0, 0, 1], pole: [1, 0.2, -0.6], shape: 'open', palm: [-1, 0, 0] });
  return { L: sw(c), R: sw(-c) };
};
/** A whole body: pelvis and torso, both arms (his-left poses; the right is mirrored by handFrom), feet, head and face. */
export const bodyOf = (o: { pelvis: THREE.Vector3; torso: [number, number, number]; armL: ArmPose; armR: ArmPose; feet: { L: FootSpec; R: FootSpec }; head?: [number, number, number]; face: Face; shrug?: number }): BodySpec => ({
  pelvis: o.pelvis,
  torso: o.torso,
  shrug: o.shrug ?? 0.1,
  hands: { L: handFrom(o.pelvis, o.torso, o.armL, 1), R: handFrom(o.pelvis, o.torso, o.armR, -1) },
  feet: o.feet,
  head: o.head ?? [0, 0, 0],
  face: o.face,
});
/** More arm poses (his left arm, torso space). */
export const ARM: Record<string, ArmPose> = {
  ...ARMS,
  // holding a phone in front of the chest, looking down at it
  phone: { at: [0.1, 0.26, 0.36], axis: [1, 0, 0.2], pole: [1, -0.6, -0.2], shape: 'grip', palm: [0, 1, 0.3] },
  // hands up, palms out: surrender
  surrender: { at: [0.5, 1.02, 0.14], axis: [0, 1, 0], pole: [1, -0.5, -0.3], shape: 'open', palm: [0, 0, 1] },
  // a fist shaken at someone
  shake: { at: [0.28, 0.72, 0.4], axis: [0, 1, 0], pole: [1, -0.7, 0], shape: 'fist' },
  // hands on the knees (sitting)
  knees: { at: [0.2, -0.28, 0.42], axis: [0, 0, 1], pole: [1, 0.5, -0.3], shape: 'open', palm: [0, -1, 0] },
  // carrying a bag at his side
  carry: { at: [0.34, -0.3, 0.1], axis: [1, 0, 0], pole: [1, 0.2, -0.6], shape: 'grip' },
  // both hands up in front to catch
  catch: { at: [0.22, 0.95, 0.38], axis: [1, 0, 0], pole: [1, -0.6, -0.2], shape: 'grip' },
  // cheering, open hands high
  cheer: { at: [0.55, 1.14, 0.12], axis: [0, 1, 0], pole: [1, -0.3, -0.3], shape: 'open', palm: [0, 0, 1] },
  // pointing ahead
  point: { at: [0.3, 0.5, 0.6], axis: [0, 0, 1], pole: [1, -0.5, -0.2], shape: 'point' },
};
export const lerpArm = blendArm;

// ---------------------------------------------------------------- reaching, sitting, lying
/** Put a hand's palm on a real-world point: his own arm bends to reach it (Blender rig's reach mode). */
export const reach = (b: BodySpec, side: 'L' | 'R', goal: THREE.Vector3, w = 1, shape?: HandSpec['shape']): BodySpec => {
  b.hands[side] = { ...b.hands[side], reach: w, goal, ...(shape ? { shape } : {}) };
  return b;
};
/** A foot whose ankle sits on a real-world point. */
export const footAt = (at: THREE.Vector3, yaw: number, pitch = 0): FootSpec => ({ at: v(at.x, ankleY(at.y), at.z), yaw, pitch, goal: at, goalW: 1 });
/** Sitting on a seat (real height seatY) at (x, z) facing yaw, feet flat on the floor a knee's length out. */
export const sitAt = (x: number, z: number, yaw: number, seatY: number, floorY = 0, out = 0.48, gap = 0.16) => {
  const P = placer(x, z, yaw);
  const pelvis = P(0, pelvisY(seatY + 0.11), 0);
  const L = footAt(P(gap, floorY + 0.077, out), yaw + 0.12);
  const R = footAt(P(-gap, floorY + 0.077, out), yaw - 0.12);
  // sitting on the floor the legs run forward, so the knees have to rise; a forward pole would splay them sideways
  if (seatY - floorY < 0.25) {
    const up = (s: 1 | -1) => new THREE.Vector3(s * 0.28, 1, 0.3).normalize().applyAxisAngle(new THREE.Vector3(0, 1, 0), yaw);
    L.pole = up(1);
    R.pole = up(-1);
  }
  return { pelvis, feet: { L, R } };
};
/** Mix two numbers or vectors. */
export const mixV = (a: THREE.Vector3, b: THREE.Vector3, k: number) => a.clone().lerp(b, k);

// ---------------------------------------------------------------- confetti and fireworks
const CONF = ['#FF6B9A', '#7254DC', '#FFD064', '#4FC3F7', '#6CD98C', '#F2853A', '#FFFFFF'];
/** Confetti thrown up from a point at frame f0, fluttering down. */
export const Confetti: React.FC<{ f: number; f0: number; at: V3; n?: number; spread?: number; up?: number; seed?: number }> = ({ f, f0, at, n = 90, spread = 1.2, up = 3, seed = 1 }) => {
  const parts = useMemo(() => {
    const r = rng(seed);
    return Array.from({ length: n }, () => ({ vx: (r() - 0.5) * spread * 2, vz: (r() - 0.5) * spread, vy: up * (0.6 + r() * 0.6), spin: (r() - 0.5) * 0.6, tilt: r() * 6.28, c: CONF[Math.floor(r() * CONF.length)], s: 0.022 + r() * 0.016 }));
  }, [n, spread, up, seed]);
  const mesh = useMemo(() => {
    const m = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 0.6), new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 0.5 }), n);
    const col = new THREE.Color();
    parts.forEach((p, i) => m.setColorAt(i, col.set(p.c)));
    m.frustumCulled = false;
    m.castShadow = true;
    return m;
  }, [parts, n]);
  const age = (f - f0) / 30;
  const mtx = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  parts.forEach((p, i) => {
    const a = Math.max(0, age);
    // thrown up, then a slow flutter down (air drag)
    const fall = Math.max(0, a - 0.35);
    const y = at[1] + p.vy * Math.min(a, 0.35) - 0.5 * 9.8 * Math.min(a, 0.35) ** 2 - fall * 0.9 + 0.25;
    const pos = new THREE.Vector3(at[0] + p.vx * (1 - Math.exp(-a * 2)) + Math.sin(a * 6 + p.tilt) * 0.05, Math.max(0.01, y), at[2] + p.vz * (1 - Math.exp(-a * 2)));
    q.setFromEuler(new THREE.Euler(p.tilt + a * p.spin * 20, a * p.spin * 26, p.tilt));
    const s = f >= f0 ? p.s : 0.0001;
    mtx.compose(pos, q, new THREE.Vector3(s, s, s));
    mesh.setMatrixAt(i, mtx);
  });
  mesh.instanceMatrix.needsUpdate = true;
  return <primitive object={mesh} />;
};
/** A firework: a glowing shell bursting into a sphere of sparks that droop and fade. */
export const Firework: React.FC<{ f: number; f0: number; at: V3; color: [number, number, number]; n?: number; r?: number; seed?: number }> = ({ f, f0, at, color, n = 70, r = 1.6, seed = 2 }) => {
  const dirs = useMemo(() => {
    const g = rng(seed);
    return Array.from({ length: n }, () => {
      const u = g() * 2 - 1;
      const a = g() * Math.PI * 2;
      const s = Math.sqrt(1 - u * u);
      return new THREE.Vector3(s * Math.cos(a), u, s * Math.sin(a)).multiplyScalar(0.8 + g() * 0.4);
    });
  }, [n, seed]);
  const mesh = useMemo(() => {
    const m = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 6, 4), new THREE.MeshBasicMaterial({ color: new THREE.Color(...color), transparent: true, toneMapped: false, fog: false }), n);
    m.frustumCulled = false;
    return m;
  }, [n, color]);
  const age = f - f0;
  if (age < 0 || age > 34) return null;
  const k = 1 - Math.exp(-age / 5);
  const mtx = new THREE.Matrix4();
  (mesh.material as THREE.MeshBasicMaterial).opacity = 1 - seg(age, 18, 34);
  dirs.forEach((d, i) => {
    const p = new THREE.Vector3(at[0] + d.x * r * k, at[1] + d.y * r * k - 0.0025 * age * age, at[2] + d.z * r * k);
    const s = 0.05 * (1 - seg(age, 12, 34)) + 0.01;
    mtx.compose(p, new THREE.Quaternion(), new THREE.Vector3(s, s, s));
    mesh.setMatrixAt(i, mtx);
  });
  mesh.instanceMatrix.needsUpdate = true;
  return (
    <>
      <primitive object={mesh} />
      <pointLight position={at} color={new THREE.Color(...color).multiplyScalar(0.3)} intensity={30 * Math.exp(-age / 6)} distance={30} decay={1.2} />
    </>
  );
};

// ---------------------------------------------------------------- a car
/** A toy car, front to +x, standing on y = 0 at its origin. police: roof with a light bar; else a convertible (open top, seats, wheel). */
export const Car: React.FC<{ c?: string; c2?: string; police?: boolean; label?: string; f?: number; door?: number; spin?: number }> = ({ c = '#F5C030', c2 = '#2B2A3A', police = false, label, f = 0, door = 0, spin = 0 }) => {
  const wheel = (x: number, z: number) => (
    <group key={`${x}${z}`} position={[x, 0.21, z]} rotation={[Math.PI / 2, 0, 0]}>
      <group rotation={[0, -spin, 0]}>
        <Cyl r={0.21} h={0.16} c="#1E1C24" o={{ r: 0.8 }} n={20} />
        <Cyl r={0.11} h={0.17} c="#D8D8E0" o={{ m: 0.8, r: 0.3 }} n={6} />
      </group>
    </group>
  );
  const red = police && Math.floor(f / 4) % 2 === 0;
  return (
    <group>
      {[-0.78, 0.82].flatMap((x) => [wheel(x, 0.47), wheel(x, -0.47)])}
      <Box p={[0, 0.44, 0]} s={[2.4, 0.4, 1.02]} c={police ? '#1E1C2A' : c} r={0.12} o={{ r: 0.3, m: 0.2 }} />
      <Box p={[0.05, 0.6, 0]} s={[2.0, 0.16, 0.98]} c={police ? '#F4F4F8' : c} r={0.06} o={{ r: 0.3, m: 0.2 }} />
      <Box p={[1.2, 0.42, 0]} s={[0.08, 0.14, 0.8]} c="#C8C8D0" r={0.03} o={{ m: 0.7, r: 0.3 }} />
      {[-1, 1].map((s) => (
        <group key={s}>
          <Box p={[1.19, 0.52, s * 0.36]} s={[0.04, 0.1, 0.18]} c="#FFF4C8" r={0.02} o={{ e: '#FFE9A0', ei: 2 }} shadow={false} />
          <Box p={[-1.2, 0.52, s * 0.38]} s={[0.04, 0.1, 0.16]} c="#FF4A4A" r={0.02} o={{ e: '#FF2020', ei: 1.4 }} shadow={false} />
        </group>
      ))}
      {police ? (
        <>
          <Box p={[-0.1, 0.86, 0]} s={[1.1, 0.4, 0.92]} c="#F4F4F8" r={0.1} o={{ r: 0.3 }} />
          {[-1, 1].map((s) => (
            <Box key={s} p={[-0.1, 0.87, s * 0.465]} s={[0.9, 0.26, 0.02]} c="#1A2236" r={0.01} o={{ r: 0.08, m: 0.4 }} shadow={false} />
          ))}
          <Box p={[-0.1, 1.1, 0]} s={[0.24, 0.08, 0.8]} c="#2B2A3A" r={0.02} />
          <Box p={[-0.1, 1.17, 0.2]} s={[0.2, 0.08, 0.34]} c="#FF2A3A" r={0.03} o={{ e: '#FF1A2A', ei: red ? 4 : 0.3 }} shadow={false} />
          <Box p={[-0.1, 1.17, -0.2]} s={[0.2, 0.08, 0.34]} c="#2A5CFF" r={0.03} o={{ e: '#1A4AFF', ei: red ? 0.3 : 4.5 }} shadow={false} />
          <pointLight position={[-0.1, 1.45, 0.4]} color={red ? '#FF2A3A' : '#2A5CFF'} intensity={14} distance={7} decay={1.6} />
        </>
      ) : (
        <>
          {/* windscreen, seats and the wheel of a convertible */}
          <Box p={[0.55, 0.84, 0]} s={[0.05, 0.36, 0.92]} c="#B8E0F5" r={0.02} o={{ r: 0.05, m: 0.3 }} />
          <Box p={[0.1, 0.42, 0]} s={[1.3, 0.12, 0.86]} c="#3A2A2A" r={0.04} />
          {[-1, 1].map((s) => (
            <group key={s}>
              <Box p={[-0.05, 0.56, s * 0.25]} s={[0.42, 0.12, 0.38]} c={c2} r={0.05} />
              <Box p={[-0.26, 0.8, s * 0.25]} s={[0.1, 0.5, 0.38]} c={c2} r={0.05} />
            </group>
          ))}
          <group position={[0.42, 0.8, 0.25]} rotation={[0, 0, 0.9]}>
            <mesh rotation={[0, Math.PI / 2, 0]} material={mat('#1E1C24', { r: 0.5 })} castShadow>
              <torusGeometry args={[0.15, 0.022, 8, 24]} />
            </mesh>
          </group>
        </>
      )}
      {/* the driver's door (z+), which can swing open */}
      <group position={[0.42, 0.44, 0.51]} rotation={[0, -door * 1.2, 0]}>
        <Box p={[-0.42, 0.06, 0]} s={[0.84, police ? 0.5 : 0.42, 0.04]} c={police ? '#F4F4F8' : c} r={0.03} o={{ r: 0.3, m: 0.2 }} />
        {label && <Sign p={[-0.42, 0.08, 0.025]} w={0.5} h={0.26} text={label} bg={police ? '#F4F4F8' : '#FFF6E8'} fg={police ? '#1E2A6A' : INK} depth={0} radius={20} />}
      </group>
    </group>
  );
};

// ---------------------------------------------------------------- clip boilerplate
/** A camera with defaults for every channel not given (keys are [frame, value]). */
export const camDef = (k: Partial<CamKeys>, hits: [number, number][] = [], punch?: number[], lift?: [number, number, number]): CamDef => ({
  keys: { az: [[0, 0], [165, 0]], y: [[0, 1.2], [165, 1.2]], dist: [[0, 5], [165, 5]], ty: [[0, 1.2], [165, 1.2]], tx: [[0, 0], [165, 0]], tz: [[0, 0], [165, 0]], fov: [[0, 36], [165, 36]], ...k },
  hits,
  punch,
  lift,
});
/** Film finish that flares on the clip's hits. */
export const fxHits = (hits: [number, number][], o: { bloom?: number; exp?: number; gray?: (f: number) => number } = {}) => (f: number) => {
  const h = hits.reduce((a, [at, s]) => a + s * hit(f, at, 2.2), 0);
  return { bloom: (o.bloom ?? 0.85) + 0.6 * h, aberration: 0.7 * h, exposure: (o.exp ?? 1.05) + 0.15 * h, sun: 1, gray: o.gray?.(f) };
};
/** A point on his chest (real), from a pose read off the rig: between the shoulders, a little down and forward. */
export const chestOf = (p: Pose) => p.L.shoulder.clone().add(p.R.shoulder).multiplyScalar(0.5).add(v(0, -0.17, 0)).add(v(0, 0, 0.13).applyQuaternion(p.torsoQ));
