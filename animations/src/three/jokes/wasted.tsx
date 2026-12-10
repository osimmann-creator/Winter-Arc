import React, { useMemo } from 'react';
import * as THREE from 'three';
import { RigView } from '../blender/rig';
import { E, Key, clamp, keys, rng, seg } from '../kit/math';
import { ArmPose, V3, blendArm } from '../kit/moves';
import { faceTimeline, makeRemap } from '../kit/rig';
import { ClipDef, Shot } from '../kit/stage';
import { ARM, Sign, Sky, bodyOf, camDef, footAt, fxHits, mat, pelvisY, placer, swingArms, walk } from './kit';
import { wallWithHoles } from '../kit/build';
import { FONTS, Glitter, Slab, Snowfall, asphalt, blot, brick, geo, mbox, metric, once, paint, picture, plain, snowMaps, stucco, surface } from './look';

// joke-wasted-3d · Wasted, on a snowy street in the sun. He struts along the
// pavement (0-40, a step every 6), hits the ice and his feet fly out (40,
// WHOA), lands flat on his back (54, THUD) with stars circling his head,
// the colour drains out (60-78) and WASTED comes up (72). Card at 120.

const SLIP = 40;
const THUD = 54;
const GRAY = 60;
const WORD = 72;
const CARD = 120;
const Z = -0.5;
const W = { t0: 0, t1: SLIP, from: [-2.5, Z] as [number, number], to: [-0.15, Z] as [number, number], step: 6, lift: 0.09 };
const X0 = -0.15;
const HEAD = Math.PI / 2; // he walks to +x

const face = faceTimeline([[0, 'cocky'], [SLIP - 1, 'cocky'], [SLIP, 'pop'], [43, 'panic'], [THUD, 'wince'], [62, 'wince']], { blinks: [14, 30] });
const LIE: ArmPose = { at: [0.7, 0.42, -0.16], axis: [0, 0, 1], pole: [0.2, -1, -0.2], shape: 'open', palm: [0, 0, -1] };
const FLAIL: ArmPose = { ...ARM.wide, at: [0.78, 0.62, 0.2] };

// the fall: along his heading, pelvis up and back down; torso tipping back
const fwd: Key[] = [[SLIP, 0], [47, 0.3, E.out], [THUD, 0.5]];
const hgt: Key[] = [[SLIP, 1.0], [44, 1.12, E.out], [47, 1.06], [THUD, 0.13, E.in], [57, 0.17, E.out], [60, 0.13, E.in]];
const tip: Key[] = [[SLIP, 0], [44, -0.55, E.sine], [48, -1.2], [THUD, -1.5, E.in], [57, -1.46], [60, -1.5]];
const footOut: Key[] = [[SLIP, 0.12], [44, 0.62, E.out], [THUD, 0.86]];
const footUp: Key[] = [[SLIP, 0.08], [43, 0.75, E.out], [47, 1.12], [51, 0.55, E.in], [THUD, 0.09, E.in], [57, 0.15], [60, 0.09]];

const body = (t: number) => {
  if (t < SLIP) {
    const w = walk(t, W);
    const arms = swingArms(w.phase, w.speed);
    // a strut: shoulders back, a little sway
    const sway = Math.sin(Math.PI * w.phase) * 0.04 * w.speed;
    return bodyOf({ pelvis: w.pelvis, torso: [-0.04, w.yaw + sway, 0], armL: arms.L, armR: arms.R, feet: w.feet, head: [-0.04, -sway + 0.25, 0], face: face(t), shrug: 0.05 });
  }
  const P = placer(X0 + keys(fwd, t), Z, HEAD);
  const pelvis = P(0, pelvisY(keys(hgt, t)), 0);
  const fo = keys(footOut, t);
  const fu = keys(footUp, t);
  const kick = (side: number) => footAt(P(side * 0.14, fu + (side > 0 ? 0.08 : 0) * Math.sin(Math.PI * seg(t, SLIP, THUD)), fo + (side > 0 ? 0.06 : 0)), HEAD + side * 0.15, -1.3 * seg(t, SLIP, 47));
  const k = seg(t, 50, THUD + 2);
  const arm = (_s: number) => blendArm(FLAIL, LIE, k);
  const flap = Math.sin(t * 1.6) * 0.15 * (1 - k);
  const fc = face(t);
  fc.gaze = t > THUD ? [0.1 * Math.sin(t * 0.3), 0.2] : [0, -0.2];
  return bodyOf({
    pelvis,
    torso: [keys(tip, t), HEAD, 0.04 * Math.sin(t * 0.4) * (1 - k)],
    armL: { ...arm(1), at: [arm(1).at[0], arm(1).at[1] + flap, arm(1).at[2]] },
    armR: { ...arm(-1), at: [arm(-1).at[0], arm(-1).at[1] - flap, arm(-1).at[2]] },
    feet: { L: kick(1), R: kick(-1) },
    head: [-0.35 * seg(t, SLIP, 46) * (1 - k) + 0.1 * k, 0.3 * (1 - k), 0],
    face: fc,
    shrug: 0.2 * (1 - k),
  });
};

// ---------------------------------------------------------------- props
const dizzy = (() => {
  const s = new THREE.Shape();
  for (let i = 0; i <= 10; i++) {
    const a = Math.PI / 2 + (i * Math.PI) / 5;
    const r = i % 2 ? 0.022 : 0.05;
    if (i === 0) s.moveTo(Math.cos(a) * r, Math.sin(a) * r);
    else s.lineTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  return new THREE.ExtrudeGeometry(s, { depth: 0.012, bevelEnabled: false });
})();
type Props = { f: number };
const WastedProps: React.FC<{ shot: Shot; props: Props; rig?: RigView }> = ({ props: { f }, rig }) => {
  const head = rig?.head?.pos;
  const gold = mat('#FFC93A', { e: '#FFB020', ei: 1.5, m: 0.5, r: 0.3 });
  return (
    <>
      {head &&
        f > THUD + 3 &&
        [0, 1, 2].map((i) => {
          const a = f * 0.22 + (i * Math.PI * 2) / 3;
          return <mesh key={i} geometry={dizzy} material={gold} position={[head.x + Math.cos(a) * 0.2, head.y + 0.2 + Math.sin(a * 2) * 0.02, head.z + Math.sin(a) * 0.2]} rotation={[0, a, 0]} scale={clamp((f - THUD - 3) / 6)} />;
        })}
    </>
  );
};

// ---------------------------------------------------------------- the set: a winter high street in low sun
const FZ = -3.0; // the shop fronts
const CURB = 0.5;
const SUN: V3 = [0.86, 0.36, 0.34];

const iceMaps = () =>
  paint('iceSheet', 512, 512, 17, (k, w, h, r) => {
    k.c.fillStyle = '#B9DDF0';
    k.c.fillRect(0, 0, w, h);
    for (let i = 0; i < 20; i++) blot(k.c, w, h, r() * w, r() * h, 30 + r() * 120, r() < 0.5 ? '255,255,255' : '120,170,210', 0.2);
    k.g.fillStyle = '#141414';
    k.g.fillRect(0, 0, w, h);
    for (let i = 0; i < 14; i++) {
      let x = r() * w;
      let y = r() * h;
      let a = r() * 6.28;
      for (let s = 0; s < 18; s++) {
        a += (r() - 0.5) * 1.1;
        const nx = x + Math.cos(a) * 12;
        const ny = y + Math.sin(a) * 12;
        for (const [ctx, col, lw] of [[k.c, 'rgba(255,255,255,0.75)', 1.6], [k.b, 'rgba(255,255,255,0.8)', 2], [k.g, 'rgba(200,200,200,0.9)', 2]] as [CanvasRenderingContext2D, string, number][]) {
          ctx.strokeStyle = col;
          ctx.lineWidth = lw;
          ctx.beginPath();
          ctx.moveTo(x, y);
          ctx.lineTo(nx, ny);
          ctx.stroke();
        }
        x = nx;
        y = ny;
      }
    }
    for (let i = 0; i < 140; i++) {
      k.c.fillStyle = 'rgba(255,255,255,0.5)';
      k.c.beginPath();
      k.c.arc(r() * w, r() * h, 1 + r() * 3, 0, 6.28);
      k.c.fill();
    }
  });
const iceGeo = () =>
  geo('icePatch', () => {
    const s = new THREE.Shape();
    for (let i = 0; i <= 48; i++) {
      const a = (i / 48) * Math.PI * 2;
      const n = 1 + 0.12 * Math.sin(a * 3 + 0.7) + 0.07 * Math.sin(a * 7 + 2.1) + 0.05 * Math.sin(a * 11);
      const x = Math.cos(a) * 0.98 * n;
      const y = Math.sin(a) * 0.58 * n;
      if (i === 0) s.moveTo(x, y);
      else s.lineTo(x, y);
    }
    const g = new THREE.ShapeGeometry(s, 4);
    return metric(g, 1.2);
  });
const interior = (kind: 'cafe' | 'bakery' | 'books') =>
  picture(`interior|${kind}`, 512, 512, (c, w, h, r) => {
    const g = c.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, kind === 'books' ? '#5A3A22' : '#8A5A30');
    g.addColorStop(0.6, kind === 'bakery' ? '#E8B888' : '#C98A4A');
    g.addColorStop(1, '#4A2A18');
    c.fillStyle = g;
    c.fillRect(0, 0, w, h);
    // pendant lamps
    for (const x of [0.25, 0.75]) {
      const lg = c.createRadialGradient(w * x, h * 0.16, 2, w * x, h * 0.16, 120);
      lg.addColorStop(0, 'rgba(255,240,200,1)');
      lg.addColorStop(0.15, 'rgba(255,210,140,0.9)');
      lg.addColorStop(1, 'rgba(255,170,90,0)');
      c.fillStyle = lg;
      c.fillRect(0, 0, w, h);
      c.fillStyle = '#2A1A10';
      c.fillRect(w * x - 1, 0, 2, h * 0.12);
    }
    if (kind === 'books') {
      for (let row = 0; row < 4; row++) {
        const y = h * (0.3 + row * 0.16);
        c.fillStyle = '#3A2414';
        c.fillRect(0, y + 60, w, 8);
        let x = 4;
        while (x < w - 10) {
          const bw = 8 + r() * 14;
          const bh = 40 + r() * 22;
          c.fillStyle = `hsl(${r() * 360},${40 + r() * 30}%,${30 + r() * 30}%)`;
          c.fillRect(x, y + 60 - bh, bw, bh);
          x += bw + 1;
        }
      }
    } else {
      // shelves of cups / loaves, a counter, a chalkboard
      for (let row = 0; row < 2; row++) {
        const y = h * (0.36 + row * 0.18);
        c.fillStyle = '#3A2414';
        c.fillRect(w * 0.08, y + 30, w * 0.84, 6);
        for (let i = 0; i < 9; i++) {
          c.fillStyle = kind === 'bakery' ? `hsl(${28 + r() * 10},${60 + r() * 20}%,${45 + r() * 20}%)` : `hsl(${r() < 0.5 ? 200 : 20},${20 + r() * 30}%,${70 + r() * 20}%)`;
          c.beginPath();
          if (kind === 'bakery') c.ellipse(w * (0.14 + i * 0.09), y + 22, 16, 9, 0, 0, 6.28);
          else c.roundRect(w * (0.12 + i * 0.09), y + 8, 18, 22, 4);
          c.fill();
        }
      }
      c.fillStyle = '#2A1A12';
      c.fillRect(0, h * 0.78, w, h * 0.22);
      c.fillStyle = '#1E2A24';
      c.fillRect(w * 0.6, h * 0.08, w * 0.3, h * 0.2);
      c.fillStyle = 'rgba(255,255,255,0.7)';
      for (let i = 0; i < 5; i++) c.fillRect(w * 0.63, h * (0.11 + i * 0.03), w * (0.12 + r() * 0.1), 3);
    }
  });
const stripes = (a: string, b: string) =>
  picture(`stripes|${a}|${b}`, 256, 64, (c, w, h) => {
    for (let i = 0; i < 8; i++) {
      c.fillStyle = i % 2 ? b : a;
      c.fillRect((i * w) / 8, 0, w / 8, h);
    }
  });
const cautionTex = () =>
  picture('cautionIce', 256, 384, (c, w, h) => {
    c.fillStyle = '#F7C629';
    c.fillRect(0, 0, w, h);
    c.strokeStyle = '#1A1A1A';
    c.lineWidth = 10;
    c.strokeRect(10, 10, w - 20, h - 20);
    c.fillStyle = '#1A1A1A';
    c.font = `54px ${FONTS.title}`;
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText('CAUTION', w / 2, 62);
    // a little man slipping
    c.lineCap = 'round';
    c.lineWidth = 11;
    c.beginPath();
    c.moveTo(150, 150);
    c.lineTo(110, 220);
    c.moveTo(110, 220);
    c.lineTo(160, 250);
    c.moveTo(110, 220);
    c.lineTo(70, 262);
    c.moveTo(140, 170);
    c.lineTo(190, 160);
    c.moveTo(140, 170);
    c.lineTo(100, 150);
    c.stroke();
    c.beginPath();
    c.arc(166, 128, 18, 0, 6.28);
    c.fill();
    c.fillRect(40, 280, 176, 8);
    c.font = `84px ${FONTS.title}`;
    c.fillText('ICE', w / 2, 330);
  });

/** Icicles along an edge from (x0) to (x1) at height y, depth z. */
const Icicles: React.FC<{ x0: number; x1: number; y: number; z: number; seed: number; n?: number; len?: number }> = ({ x0, x1, y, z, seed, n = 10, len = 0.22 }) => {
  const ice = plain('#E2F2FF', { roughness: 0.06, metalness: 0.1, emissive: '#7FB4DA', emissiveIntensity: 0.2, envMapIntensity: 2 });
  const r = rng(seed);
  const cone = geo('icicle', () => new THREE.ConeGeometry(0.016, 1, 7).translate(0, -0.5, 0).rotateX(Math.PI));
  return (
    <>
      {Array.from({ length: n }, (_, i) => {
        const l = len * (0.3 + r() * 0.9);
        const x = x0 + ((i + 0.3 + r() * 0.4) / n) * (x1 - x0);
        return <mesh key={i} geometry={cone} material={ice} position={[x, y, z + (r() - 0.5) * 0.03]} scale={[0.7 + r() * 0.8, l, 0.7 + r() * 0.8]} rotation={[0, 0, Math.PI]} castShadow />;
      })}
    </>
  );
};

/** A shop with two floors of flats over it: recessed windows, a sign, a striped awning wearing snow, icicles. */
const Shop: React.FC<{ cx: number; wall: THREE.Material; tile: number; frame: THREE.Material; name: string; signBg: string; signFg: string; awn: [string, string]; kind: 'cafe' | 'bakery' | 'books'; seed: number; h?: number }> = ({ cx, wall, tile, frame, name, signBg, signFg, awn, kind, seed, h = 7.6 }) => {
  const W = 2.7;
  const wins = [[cx - 0.85, 3.35, 0.6, 1.25], [cx + 0.25, 3.35, 0.6, 1.25], [cx - 0.85, 5.55, 0.6, 1.25], [cx + 0.25, 5.55, 0.6, 1.25]] as const;
  const shop = { x0: cx - 1.18, x1: cx + 0.28, y0: 0.42, y1: 2.28 };
  const door = { x0: cx + 0.45, x1: cx + 1.15, y0: 0.04, y1: 2.28 };
  const wallGeo = useMemo(() => {
    const holes = [{ c: (shop.x0 + shop.x1) / 2, w: shop.x1 - shop.x0, y0: shop.y0, y1: shop.y1 }, { c: (door.x0 + door.x1) / 2, w: door.x1 - door.x0, y0: door.y0, y1: door.y1 }, ...wins.map(([x, y, w, hh]) => ({ c: x + w / 2, w, y0: y, y1: y + hh }))];
    const g = wallWithHoles(cx - W / 2, cx + W / 2, 0, h, holes, 0.42);
    g.translate(0, 0, FZ - 0.42);
    return metric(g, tile);
  }, [cx, tile, h]);
  const glassMat = once('shopGlass', () => new THREE.MeshStandardMaterial({ color: '#1A2638', transparent: true, opacity: 0.34, roughness: 0.03, metalness: 0.2, envMapIntensity: 2.6, depthWrite: false }));
  const inside = once(`inside|${kind}`, () => new THREE.MeshBasicMaterial({ map: interior(kind), color: new THREE.Color(1.35, 1.25, 1.15) }));
  const dark = once('flatInside', () => new THREE.MeshStandardMaterial({ color: '#2A2430', roughness: 0.9 }));
  const lit = once('flatLit', () => new THREE.MeshBasicMaterial({ color: new THREE.Color(1.5, 1.05, 0.6) }));
  const stone = surface('stoneTrim', stucco('#CFC8BA', 23), { bumpScale: 0.6 });
  const snow = surface('snowLayer', snowMaps(12), { bumpScale: 0.5 });
  const fabric = once(`awning|${awn}`, () => new THREE.MeshStandardMaterial({ map: stripes(awn[0], awn[1]), roughness: 0.85, side: THREE.DoubleSide }));
  const r = rng(seed);
  const AW = { x0: shop.x0 - 0.1, x1: shop.x1 + 0.1, yTop: 2.56, yLow: 2.2, out: 0.95 };
  const slope = Math.atan2(AW.yTop - AW.yLow, AW.out);
  const len = Math.hypot(AW.out, AW.yTop - AW.yLow);
  return (
    <group>
      <mesh geometry={wallGeo} material={wall} castShadow receiveShadow />
      {/* shop window: interior, glass, frame */}
      <mesh position={[(shop.x0 + shop.x1) / 2, (shop.y0 + shop.y1) / 2, FZ - 0.55]} material={inside}>
        <planeGeometry args={[shop.x1 - shop.x0, shop.y1 - shop.y0]} />
      </mesh>
      <mesh position={[(shop.x0 + shop.x1) / 2, (shop.y0 + shop.y1) / 2, FZ - 0.2]} material={glassMat} renderOrder={3}>
        <planeGeometry args={[shop.x1 - shop.x0, shop.y1 - shop.y0]} />
      </mesh>
      <Slab p={[(shop.x0 + shop.x1) / 2, shop.y0 - 0.05, FZ - 0.12]} s={[shop.x1 - shop.x0 + 0.1, 0.1, 0.24]} m={frame} />
      <Slab p={[(shop.x0 + shop.x1) / 2, shop.y0 - 0.03, FZ + 0.02]} s={[shop.x1 - shop.x0 + 0.04, 0.03, 0.1]} m={snow} shadow={false} round={0.012} />
      {[shop.x0 + 0.03, shop.x1 - 0.03, (shop.x0 + shop.x1) / 2].map((x, i) => (
        <Slab key={i} p={[x, (shop.y0 + shop.y1) / 2, FZ - 0.18]} s={[i === 2 ? 0.05 : 0.07, shop.y1 - shop.y0, 0.08]} m={frame} />
      ))}
      {/* the door: glass in a painted frame */}
      <mesh position={[(door.x0 + door.x1) / 2, 1.3, FZ - 0.55]} material={inside}>
        <planeGeometry args={[door.x1 - door.x0, 2.0]} />
      </mesh>
      <Slab p={[(door.x0 + door.x1) / 2, 0.55, FZ - 0.22]} s={[door.x1 - door.x0, 1.0, 0.05]} m={frame} />
      <mesh position={[(door.x0 + door.x1) / 2, 1.65, FZ - 0.22]} material={glassMat} renderOrder={3}>
        <planeGeometry args={[door.x1 - door.x0 - 0.12, 1.1]} />
      </mesh>
      {[door.x0 + 0.04, door.x1 - 0.04].map((x, i) => (
        <Slab key={i} p={[x, 1.16, FZ - 0.22]} s={[0.08, 2.24, 0.07]} m={frame} />
      ))}
      <Slab p={[(door.x0 + door.x1) / 2, 2.24, FZ - 0.22]} s={[door.x1 - door.x0, 0.08, 0.07]} m={frame} />
      <Slab p={[door.x1 - 0.16, 1.1, FZ - 0.17]} s={[0.03, 0.18, 0.03]} m={plain('#C9A04A', { metalness: 1, roughness: 0.3 })} />
      {/* sign board */}
      <Sign p={[cx - 0.1, 2.86, FZ + 0.04]} w={2.1} h={0.42} text={name} bg={signBg} fg={signFg} radius={10} depth={0.05} />
      {/* string course with snow on it */}
      <Slab p={[cx, 3.12, FZ + 0.06]} s={[W, 0.12, 0.14]} m={stone} tile={2} />
      <Slab p={[cx, 3.2, FZ + 0.08]} s={[W, 0.05, 0.12]} m={snow} shadow={false} round={0.02} />
      <Icicles x0={cx - W / 2 + 0.1} x1={cx + W / 2 - 0.1} y={3.06} z={FZ + 0.12} seed={seed + 3} n={14} len={0.18} />
      {/* the flats' windows: sash frames, sills with snow, some lit */}
      {wins.map(([x, y, w, hh], i) => {
        const on = r() < 0.45;
        return (
          <group key={i}>
            <mesh position={[x + w / 2, y + hh / 2, FZ - 0.32]} material={on ? lit : dark}>
              <planeGeometry args={[w, hh]} />
            </mesh>
            <mesh position={[x + w / 2, y + hh / 2, FZ - 0.22]} material={glassMat} renderOrder={3}>
              <planeGeometry args={[w, hh]} />
            </mesh>
            <Slab p={[x + w / 2, y + hh / 2, FZ - 0.2]} s={[0.04, hh, 0.04]} m={plain('#F1EEE8', { roughness: 0.5 })} />
            <Slab p={[x + w / 2, y + hh * 0.55, FZ - 0.2]} s={[w, 0.05, 0.05]} m={plain('#F1EEE8', { roughness: 0.5 })} />
            <Slab p={[x + w / 2, y - 0.05, FZ + 0.04]} s={[w + 0.16, 0.08, 0.14]} m={stone} tile={2} />
            <Slab p={[x + w / 2, y + 0.01, FZ + 0.05]} s={[w + 0.14, 0.045, 0.12]} m={snow} shadow={false} round={0.02} />
            <Slab p={[x + w / 2, y + hh + 0.06, FZ + 0.03]} s={[w + 0.12, 0.12, 0.08]} m={stone} tile={2} />
          </group>
        );
      })}
      {/* cornice */}
      <Slab p={[cx, h - 0.1, FZ + 0.1]} s={[W, 0.2, 0.22]} m={stone} tile={2} />
      <Slab p={[cx, h + 0.02, FZ + 0.1]} s={[W, 0.06, 0.2]} m={snow} shadow={false} round={0.02} />
      {/* the awning: striped canvas on a slope, a valance, snow on top, icicles off the edge */}
      <group position={[(AW.x0 + AW.x1) / 2, (AW.yTop + AW.yLow) / 2, FZ + AW.out / 2]} rotation={[slope, 0, 0]}>
        <mesh material={fabric} castShadow receiveShadow>
          <boxGeometry args={[AW.x1 - AW.x0, 0.02, len]} />
        </mesh>
        <mesh position={[0, 0.03, -0.02]} material={snow} castShadow receiveShadow geometry={mbox([AW.x1 - AW.x0 - 0.04, 0.05, len - 0.06], 1.5, [0, 0, 0], 0.025)} />
      </group>
      <mesh position={[(AW.x0 + AW.x1) / 2, AW.yLow - 0.1, FZ + AW.out]} material={fabric} castShadow>
        <boxGeometry args={[AW.x1 - AW.x0, 0.2, 0.015]} />
      </mesh>
      <Icicles x0={AW.x0 + 0.06} x1={AW.x1 - 0.06} y={AW.yLow - 0.2} z={FZ + AW.out} seed={seed} n={12} len={0.28} />
    </group>
  );
};

const LampPost: React.FC<{ x: number; z: number }> = ({ x, z }) => {
  const iron = plain('#1E1E24', { metalness: 0.6, roughness: 0.45 });
  const snow = surface('snowLayer', snowMaps(12), { bumpScale: 0.5 });
  return (
    <group position={[x, 0, z]}>
      <mesh position={[0, 0.2, 0]} material={iron} castShadow>
        <cylinderGeometry args={[0.07, 0.12, 0.4, 16]} />
      </mesh>
      <mesh position={[0, 1.8, 0]} material={iron} castShadow>
        <cylinderGeometry args={[0.035, 0.05, 3.2, 12]} />
      </mesh>
      <mesh position={[0, 3.45, 0]} material={iron} castShadow>
        <cylinderGeometry args={[0.16, 0.06, 0.12, 6]} />
      </mesh>
      <mesh position={[0, 3.66, 0]} material={once('lampGlass', () => new THREE.MeshStandardMaterial({ color: '#FFF0D0', emissive: '#FFD9A0', emissiveIntensity: 0.25, roughness: 0.2, transparent: true, opacity: 0.85 }))}>
        <cylinderGeometry args={[0.15, 0.11, 0.32, 6]} />
      </mesh>
      <mesh position={[0, 3.88, 0]} material={iron} castShadow>
        <coneGeometry args={[0.2, 0.16, 6]} />
      </mesh>
      <mesh position={[0, 3.96, 0]} material={snow} scale={[1, 0.45, 1]}>
        <sphereGeometry args={[0.15, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2]} />
      </mesh>
      {/* a wreath with a red bow */}
      <mesh position={[0, 2.45, 0.07]} material={plain('#24502E', { roughness: 0.8 })} castShadow>
        <torusGeometry args={[0.17, 0.055, 10, 28]} />
      </mesh>
      <mesh position={[0, 2.3, 0.13]} material={plain('#C01E2E', { roughness: 0.5 })} scale={[1.6, 0.8, 0.5]}>
        <sphereGeometry args={[0.04, 12, 8]} />
      </mesh>
    </group>
  );
};

const Hydrant: React.FC<{ p: V3 }> = ({ p }) => {
  const red = plain('#B5202A', { roughness: 0.42, metalness: 0.3 });
  const snow = surface('snowLayer', snowMaps(12), { bumpScale: 0.5 });
  return (
    <group position={p}>
      <mesh position={[0, 0.03, 0]} material={red} castShadow receiveShadow>
        <cylinderGeometry args={[0.13, 0.14, 0.06, 18]} />
      </mesh>
      <mesh position={[0, 0.3, 0]} material={red} castShadow receiveShadow>
        <cylinderGeometry args={[0.09, 0.1, 0.5, 18]} />
      </mesh>
      <mesh position={[0, 0.56, 0]} material={red} castShadow>
        <sphereGeometry args={[0.1, 18, 10, 0, Math.PI * 2, 0, Math.PI / 2]} />
      </mesh>
      {[-1, 1].map((s) => (
        <mesh key={s} position={[s * 0.12, 0.38, 0]} rotation={[0, 0, Math.PI / 2]} material={red} castShadow>
          <cylinderGeometry args={[0.035, 0.035, 0.08, 10]} />
        </mesh>
      ))}
      <mesh position={[0, 0.63, 0]} scale={[1, 0.55, 1]} material={snow} castShadow>
        <sphereGeometry args={[0.105, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2]} />
      </mesh>
    </group>
  );
};

const Set: React.FC<{ f: number }> = ({ f }) => {
  const snow = surface('snowGround', snowMaps(11), { bumpScale: 0.9 });
  const ice = once('ice', () => {
    const m = iceMaps();
    return new THREE.MeshPhysicalMaterial({ map: m.map, color: '#7FA6C4', bumpMap: m.bump, bumpScale: 0.5, roughnessMap: m.rough, roughness: 0.4, metalness: 0.1, clearcoat: 1, clearcoatRoughness: 0.02, envMapIntensity: 2.8 });
  });
  const road = surface('slushRoad', asphalt({ seed: 8, puddles: 3, base: '#3A3B42' }), { bumpScale: 0.8, color: '#B8BCC8' });
  const granite = surface('granite', stucco('#8E8E94', 29), { bumpScale: 0.8 });
  const redBrick = surface('brickRed', brick({ h: 10, s: 46, l: 33, seed: 7 }), { bumpScale: 1.4 });
  const creamBrick = surface('brickCream', brick({ h: 38, s: 32, l: 76, mortar: '#BDB4A4', seed: 9, soot: 0.06 }), { bumpScale: 1.2 });
  const sageBrick = surface('brickSage', brick({ h: 140, s: 16, l: 42, mortar: '#7A847C', seed: 10, soot: 0.08 }), { bumpScale: 1.2 });
  const sign = once('cautionSign', () => new THREE.MeshStandardMaterial({ map: cautionTex(), roughness: 0.5 }));
  const d = new THREE.Vector3(...SUN).normalize();
  return (
    <>
      <color attach="background" args={['#AFC9E6']} />
      <fog attach="fog" args={['#C9D8EA', 9, 40]} />
      <Sky top="#5E92D2" mid="#B7D1EC" low="#DCE8F4" />
      {/* ---- light: a low warm sun, blue sky fill, snow bouncing light back up */}
      <directionalLight position={[d.x * 16, d.y * 16, d.z * 16 - 0.5]} target-position={[0, 0, -0.5]} color="#FFC994" intensity={4.6} castShadow shadow-mapSize={[4096, 4096]} shadow-bias={-0.0004} shadow-normalBias={0.04} shadow-radius={3}>
        <orthographicCamera attach="shadow-camera" args={[-7, 7, 7, -7, 1, 40]} />
      </directionalLight>
      <hemisphereLight args={['#86AAE2', '#DCE5F2', 0.55]} />
      <directionalLight position={[-5, 4, -6]} color="#AFC8FF" intensity={0.75} />
      <directionalLight position={[-1, 1.2, 4]} color="#D8E4FF" intensity={0.3} />
      {/* ---- street */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.14, CURB + 6]} geometry={geo('road', () => metric(new THREE.PlaneGeometry(40, 12), 3))} material={road} receiveShadow />
      <mesh position={[0, -0.04, (FZ + CURB) / 2 - 0.15]} geometry={mbox([40, 0.08, CURB - FZ + 0.3], 2.2, [0, -0.04, (FZ + CURB) / 2 - 0.15])} material={snow} receiveShadow />
      <Slab p={[0, -0.07, CURB + 0.08]} s={[40, 0.16, 0.18]} m={granite} tile={1.5} />
      <Slab p={[0, 0.005, CURB + 0.06]} s={[40, 0.04, 0.16]} m={snow} shadow={false} round={0.015} tile={2} />
      {/* snow shovelled into banks along the kerb, clear of the ice */}
      {[[-5.2, 1.4], [-3.6, 1.0], [2.4, 1.2], [4.0, 1.6]].map(([x, s], i) => (
        <mesh key={i} position={[x, -0.02, CURB - 0.12]} scale={[s * 1.1, 0.42 * s, 0.55]} material={snow} castShadow receiveShadow>
          <sphereGeometry args={[0.6, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2]} />
        </mesh>
      ))}
      {/* the ice */}
      <mesh position={[0.25, 0.006, Z]} rotation={[-Math.PI / 2, 0, 0.2]} geometry={iceGeo()} material={ice} receiveShadow />
      <Glitter f={f} n={900} area={[-4.2, 3.2, FZ + 0.1, CURB - 0.05]} seed={92} tint={[8, 7.8, 8.4]} size={0.016} rate={0.3} />
      {/* ---- the shops */}
      <Shop cx={-4.0} wall={redBrick} tile={1.7} frame={plain('#1F3A2C', { roughness: 0.45 })} name="CAFE" signBg="#1F3A2C" signFg="#F3E2B8" awn={['#2C6A48', '#EFE6D2']} kind="cafe" seed={21} />
      <Shop cx={-1.3} wall={creamBrick} tile={1.7} frame={plain('#2B3C66', { roughness: 0.45 })} name="BAKERY" signBg="#2B3C66" signFg="#FFF3DC" awn={['#2F5EA8', '#F4F1EA']} kind="bakery" seed={22} h={8.4} />
      <Shop cx={1.4} wall={sageBrick} tile={1.7} frame={plain('#3A1E1A', { roughness: 0.45 })} name="BOOKS" signBg="#4A1E22" signFg="#F6DFA8" awn={['#A8262E', '#F2E9D8']} kind="books" seed={23} h={7.2} />
      <Shop cx={4.1} wall={redBrick} tile={1.7} frame={plain('#1E1E24', { roughness: 0.45 })} name="FLOWERS" signBg="#5A2A4A" signFg="#FFE6F0" awn={['#7A3A6A', '#F3E8F0']} kind="cafe" seed={24} h={8.0} />
      {/* ---- street things: a lamp with a wreath, a hydrant, and the sign he walks straight past */}
      <LampPost x={-3.0} z={CURB - 0.25} />
      <Hydrant p={[1.55, 0, CURB - 0.28]} />
      <group position={[-0.3, 0, -1.9]} rotation={[0, 0.12, 0]}>
        {[-1, 1].map((s) => (
          <mesh key={s} position={[0, 0.27, s * 0.08]} rotation={[s * 0.16, s < 0 ? Math.PI : 0, 0]} material={sign} castShadow receiveShadow>
            <boxGeometry args={[0.34, 0.53, 0.012]} />
          </mesh>
        ))}
      </group>
      {/* ---- weather */}
      <Snowfall f={f} n={900} min={[-5, -0.2, -2.9]} size={[10, 5, 7]} fall={0.38} flake={[0.008, 0.019]} tint={[1.25, 1.28, 1.35]} alpha={0.9} wind={[0.12, 0.05]} seed={93} />
    </>
  );
};

export const wasted: ClipDef<Props> = {
  id: 'joke-wasted-3d',
  set: 'custom',
  Set,
  envAt: [0, 1.4, 1.2],
  remap: makeRemap(),
  character: 'blender',
  camera: camDef(
    {
      az: [[0, -14], [SLIP, -6], [THUD, 8], [WORD, 26], [165, 44]],
      y: [[0, 1.3], [SLIP, 1.2], [THUD, 1.6], [WORD, 2.3], [165, 2.6]],
      dist: [[0, 4.6], [SLIP, 4.1], [THUD, 3.6], [WORD, 3.2], [165, 3.0]],
      ty: [[0, 1.15], [SLIP, 1.0], [THUD, 0.45], [165, 0.35]],
      tx: [[0, -1.7], [SLIP, -0.25], [THUD, 0.2], [165, 0.25]],
      tz: [[0, Z], [165, Z]],
    },
    [[THUD, 1.2], [SLIP, 0.3]],
    [THUD],
  ),
  state: ({ t, f }: Shot) => ({ body: body(t), props: { f } }),
  Props: WastedProps,
  bursts: [{ burst: { t0: THUD, n: 70, speed: 1.6, up: 0.12, drag: 3, life: 24, size: 0.08, grow: 2.6, alpha: 0.4, floor: true, tint: [1.5, 1.55, 1.65] }, at: (p) => [p.pelvis.clone().setY(0.03), p.L.ankle.clone().setY(0.03)] }],
  words: [
    { f: SLIP, text: 'WHOA!', x: 300, y: 1050, size: 130, rot: -10 },
    { f: THUD, text: 'THUD', x: 760, y: 1500, size: 150, rot: 8 },
    { f: WORD, text: 'WASTED', x: 540, y: 1230, size: 280, rot: 0, color: '#E0262B', dur: 48 },
  ],
  shorts: true,
  cardLift: 0.12,
  card: { kind: 'ribbon', title: 'WASTED', start: CARD, pts: '2', unit: 'STRIKES', caption: 'SEE YOU NEXT SEASON', color: '#5B6478', dark: '#394052', light: '#E4E8F0' },
  fx: fxHits([[THUD, 1.2]], { bloom: 0.55, exp: 0.9, gray: (f) => E.sine(seg(f, GRAY, 78)) * (1 - 0.6 * seg(f, CARD, CARD + 8)) }),
};
