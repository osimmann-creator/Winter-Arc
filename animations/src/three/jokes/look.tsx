import { useThree } from '@react-three/fiber';
import React, { useLayoutEffect, useMemo } from 'react';
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { Reflector } from 'three/examples/jsm/objects/Reflector.js';
import { SFX_FONT, TITLE_FONT } from '../../fonts';
import { clamp, noise1, rng } from '../kit/math';
import { V3 } from '../kit/moves';
import { softDot } from '../kit/textures';

// The finish of the gym clips for the joke sets: surfaces painted with
// matching colour, height and roughness maps; UVs in metres so a texture
// keeps one size on every face; wet ground with real reflections; glowing
// practicals with halos in the air; light cones; falling snow, glitter on
// snow and steam. Everything is seeded, so every render tab paints the same.

type C2 = CanvasRenderingContext2D;
const canvas = (w: number, h: number) => {
  const e = document.createElement('canvas');
  e.width = w;
  e.height = h;
  return e;
};
const texture = (e: HTMLCanvasElement, color: boolean) => {
  const t = new THREE.CanvasTexture(e);
  t.colorSpace = color ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  t.needsUpdate = true;
  return t;
};

// ---------------------------------------------------------------- painting
export type Maps = { map: THREE.Texture; bump: THREE.Texture | null; rough: THREE.Texture | null };
type Layers = { c: C2; b: C2; g: C2 };
const painted = new Map<string, Maps>();
/** Colour (c), height (b, mid grey = 0) and roughness (g, light = rough) maps painted together so they line up. */
export const paint = (key: string, w: number, h: number, seed: number, draw: (k: Layers, w: number, h: number, r: () => number) => void, keep: { bump?: boolean; rough?: boolean } = {}): Maps => {
  const hit = painted.get(key);
  if (hit) return hit;
  const ec = canvas(w, h);
  const eb = canvas(w, h);
  const eg = canvas(w, h);
  const k = { c: ec.getContext('2d', { willReadFrequently: true })!, b: eb.getContext('2d', { willReadFrequently: true })!, g: eg.getContext('2d', { willReadFrequently: true })! };
  k.b.fillStyle = '#808080';
  k.b.fillRect(0, 0, w, h);
  k.g.fillStyle = '#C8C8C8';
  k.g.fillRect(0, 0, w, h);
  draw(k, w, h, rng(seed));
  const m = { map: texture(ec, true), bump: keep.bump === false ? null : texture(eb, false), rough: keep.rough === false ? null : texture(eg, false) };
  painted.set(key, m);
  return m;
};
/** Per-pixel grain (the same offset on all three channels, times tint). */
export const grain = (c: C2, w: number, h: number, r: () => number, amp: number, tint: [number, number, number] = [1, 1, 1]) => {
  const d = c.getImageData(0, 0, w, h);
  const a = d.data;
  for (let i = 0; i < a.length; i += 4) {
    const n = (r() - 0.5) * amp;
    a[i] += n * tint[0];
    a[i + 1] += n * tint[1];
    a[i + 2] += n * tint[2];
  }
  c.putImageData(d, 0, 0);
};
/** Soft round blotch, drawn wrapped so the map tiles. */
export const blot = (c: C2, w: number, h: number, x: number, y: number, rad: number, rgb: string, a: number) => {
  for (const dx of [-w, 0, w])
    for (const dy of [-h, 0, h]) {
      const cx = x + dx;
      const cy = y + dy;
      if (cx + rad < 0 || cx - rad > w || cy + rad < 0 || cy - rad > h) continue;
      const g = c.createRadialGradient(cx, cy, 0, cx, cy, rad);
      g.addColorStop(0, `rgba(${rgb},${a})`);
      g.addColorStop(1, `rgba(${rgb},0)`);
      c.fillStyle = g;
      c.fillRect(cx - rad, cy - rad, rad * 2, rad * 2);
    }
};
/** A rectangle drawn wrapped across the map's edges. */
const wrapRect = (c: C2, w: number, h: number, x: number, y: number, rw: number, rh: number) => {
  for (const dx of [-w, 0, w])
    for (const dy of [-h, 0, h]) {
      if (x + dx + rw < 0 || x + dx > w || y + dy + rh < 0 || y + dy > h) continue;
      c.fillRect(x + dx, y + dy, rw, rh);
    }
};
const specks = (k: Layers, w: number, h: number, r: () => number, n: number, light: string, dark: string, size = 2.5, bump = 0.25) => {
  for (let i = 0; i < n; i++) {
    const x = r() * w;
    const y = r() * h;
    const s = 0.8 + r() * size;
    const up = r() < 0.5;
    k.c.fillStyle = up ? light : dark;
    k.c.fillRect(x, y, s, s);
    k.b.fillStyle = up ? `rgba(255,255,255,${bump})` : `rgba(0,0,0,${bump})`;
    k.b.fillRect(x, y, s, s);
  }
};

/** Brick in running bond, 8 bricks across and 24 courses per tile (a tile is about 1.7 m). */
export const brick = (o: { h?: number; s?: number; l?: number; mortar?: string; seed?: number; soot?: number } = {}) => {
  const { h: H = 10, s: S = 48, l: L = 34, mortar = '#8E867D', seed = 7, soot = 0.14 } = o;
  return paint(`brick|${H}|${S}|${L}|${mortar}|${seed}|${soot}`, 1024, 1024, seed, (k, w, h, r) => {
    const cols = 8;
    const rows = 24;
    const bw = w / cols;
    const bh = h / rows;
    const m = 7;
    k.c.fillStyle = mortar;
    k.c.fillRect(0, 0, w, h);
    k.b.fillStyle = '#2E2E2E';
    k.b.fillRect(0, 0, w, h);
    k.g.fillStyle = '#F4F4F4';
    k.g.fillRect(0, 0, w, h);
    for (let i = 0; i < rows; i++) {
      const off = (i % 2) * bw * 0.5;
      for (let j = 0; j < cols; j++) {
        const x = j * bw + off + m / 2 + (r() - 0.5) * 2;
        const y = i * bh + m / 2 + (r() - 0.5) * 1.5;
        const rw = bw - m;
        const rh = bh - m;
        const odd = r();
        const ll = L + (r() - 0.5) * 14 - (odd < 0.1 ? 9 : 0) + (odd > 0.94 ? 7 : 0);
        k.c.fillStyle = `hsl(${H + (r() - 0.5) * 9},${S + (r() - 0.5) * 16}%,${ll}%)`;
        wrapRect(k.c, w, h, x, y, rw, rh);
        // a little darker towards the edges: fired-brick faces
        k.c.fillStyle = 'rgba(30,12,8,0.16)';
        wrapRect(k.c, w, h, x, y + rh - 4, rw, 4);
        k.c.fillStyle = 'rgba(255,230,210,0.08)';
        wrapRect(k.c, w, h, x, y, rw, 3);
        const hb = 196 + r() * 44;
        k.b.fillStyle = `rgb(${hb},${hb},${hb})`;
        wrapRect(k.b, w, h, x + 1, y + 1, rw - 2, rh - 2);
        const gr = 196 + r() * 36;
        k.g.fillStyle = `rgb(${gr},${gr},${gr})`;
        wrapRect(k.g, w, h, x, y, rw, rh);
        // chipped corners
        for (let q = 0; q < 2; q++) {
          if (r() < 0.45) continue;
          const cx = x + (r() < 0.5 ? 0 : rw - 9);
          const cy = y + (r() < 0.5 ? 0 : rh - 6);
          k.c.fillStyle = mortar;
          wrapRect(k.c, w, h, cx, cy, 6 + r() * 6, 3 + r() * 4);
          k.b.fillStyle = '#505050';
          wrapRect(k.b, w, h, cx, cy, 6 + r() * 6, 3 + r() * 4);
        }
      }
    }
    specks(k, w, h, r, 14000, 'rgba(255,225,205,0.13)', 'rgba(25,10,6,0.28)', 2.2, 0.3);
    for (let i = 0; i < 26; i++) blot(k.c, w, h, r() * w, r() * h, 60 + r() * 160, '28,18,18', soot * (0.4 + r()));
    for (let i = 0; i < 10; i++) blot(k.c, w, h, r() * w, r() * h, 40 + r() * 120, '235,226,214', 0.07);
    grain(k.c, w, h, r, 12);
    grain(k.b, w, h, r, 34);
  });
};

/** Concrete paving slabs (2 x 2 per tile; a tile is 2.4 m). wet: darker and glossy. */
export const slabs = (o: { base?: string; seed?: number; wet?: boolean } = {}) => {
  const { base = '#A3A19C', seed = 13, wet = false } = o;
  return paint(`slabs|${base}|${seed}|${wet}`, 1024, 1024, seed, (k, w, h, r) => {
    k.c.fillStyle = base;
    k.c.fillRect(0, 0, w, h);
    k.g.fillStyle = wet ? '#6A6A6A' : '#DADADA';
    k.g.fillRect(0, 0, w, h);
    for (let i = 0; i < 40; i++) blot(k.c, w, h, r() * w, r() * h, 30 + r() * 140, r() < 0.6 ? '60,58,55' : '210,208,200', 0.08 + r() * 0.08);
    specks(k, w, h, r, 9000, 'rgba(240,238,232,0.25)', 'rgba(40,38,36,0.3)', 2, 0.25);
    grain(k.c, w, h, r, 16);
    grain(k.b, w, h, r, 26);
    // joints
    for (const x of [0, w / 2]) {
      k.c.fillStyle = 'rgba(38,36,34,0.75)';
      wrapRect(k.c, w, h, x - 3, 0, 6, h);
      k.b.fillStyle = '#1A1A1A';
      wrapRect(k.b, w, h, x - 3, 0, 6, h);
    }
    for (const y of [0, h / 2]) {
      k.c.fillStyle = 'rgba(38,36,34,0.75)';
      wrapRect(k.c, w, h, 0, y - 3, w, 6);
      k.b.fillStyle = '#1A1A1A';
      wrapRect(k.b, w, h, 0, y - 3, w, 6);
    }
    if (wet) {
      for (let i = 0; i < 14; i++) {
        const x = r() * w;
        const y = r() * h;
        const rad = 40 + r() * 140;
        blot(k.c, w, h, x, y, rad, '10,10,14', 0.3);
        blot(k.g, w, h, x, y, rad, '8,8,8', 0.85);
      }
      grain(k.g, w, h, r, 40);
    } else grain(k.g, w, h, r, 30);
  });
};

/** Asphalt: aggregate, sealed cracks and (wet) puddles that are dark and mirror-smooth. A tile is about 3 m. */
export const asphalt = (o: { seed?: number; puddles?: number; base?: string } = {}) => {
  const { seed = 5, puddles = 9, base = '#2E2E33' } = o;
  return paint(`asphalt|${seed}|${puddles}|${base}`, 1024, 1024, seed, (k, w, h, r) => {
    k.c.fillStyle = base;
    k.c.fillRect(0, 0, w, h);
    k.g.fillStyle = '#9A9A9A';
    k.g.fillRect(0, 0, w, h);
    for (let i = 0; i < 30; i++) blot(k.c, w, h, r() * w, r() * h, 50 + r() * 200, r() < 0.5 ? '14,14,18' : '70,70,78', 0.18);
    specks(k, w, h, r, 22000, 'rgba(165,165,178,0.32)', 'rgba(6,6,8,0.45)', 2.6, 0.35);
    grain(k.c, w, h, r, 22);
    grain(k.b, w, h, r, 44);
    grain(k.g, w, h, r, 50);
    // crack sealant: dark glossy wavy lines
    for (let i = 0; i < 7; i++) {
      let x = r() * w;
      let y = r() * h;
      let a = r() * Math.PI * 2;
      const lw = 4 + r() * 6;
      for (let s = 0; s < 60; s++) {
        a += (r() - 0.5) * 0.5;
        const nx = x + Math.cos(a) * 9;
        const ny = y + Math.sin(a) * 9;
        for (const [ctx, col] of [[k.c, 'rgba(10,10,12,0.85)'], [k.g, 'rgba(30,30,30,0.9)'], [k.b, 'rgba(100,100,100,0.8)']] as [C2, string][]) {
          ctx.strokeStyle = col;
          ctx.lineWidth = lw;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(((x % w) + w) % w, ((y % h) + h) % h);
          ctx.lineTo(((x % w) + w) % w + (nx - x), ((y % h) + h) % h + (ny - y));
          ctx.stroke();
        }
        x = nx;
        y = ny;
      }
    }
    // puddles: clusters of overlapping blots
    for (let i = 0; i < puddles; i++) {
      const cx = r() * w;
      const cy = r() * h;
      const n = 3 + Math.floor(r() * 4);
      for (let j = 0; j < n; j++) {
        const x = cx + (r() - 0.5) * 160;
        const y = cy + (r() - 0.5) * 90;
        const rad = 40 + r() * 110;
        blot(k.c, w, h, x, y, rad, '6,6,10', 0.4);
        blot(k.g, w, h, x, y, rad, '0,0,0', 0.95);
        blot(k.b, w, h, x, y, rad, '128,128,128', 0.9);
      }
    }
  });
};

/** Snow: soft blue-grey undulations, crystal grain, some mirror-smooth crystals that catch the sun. A tile is about 2 m. */
export const snowMaps = (seed = 11) =>
  paint(`snow|${seed}`, 1024, 1024, seed, (k, w, h, r) => {
    k.c.fillStyle = '#F2F6FB';
    k.c.fillRect(0, 0, w, h);
    for (let i = 0; i < 46; i++) blot(k.c, w, h, r() * w, r() * h, 60 + r() * 220, r() < 0.65 ? '168,186,214' : '255,255,255', 0.1 + r() * 0.1);
    grain(k.c, w, h, r, 9, [0.92, 0.96, 1]);
    for (let i = 0; i < 90; i++) {
      const x = r() * w;
      const y = r() * h;
      const rad = 30 + r() * 190;
      blot(k.b, w, h, x, y, rad, r() < 0.5 ? '255,255,255' : '0,0,0', 0.2 + r() * 0.15);
    }
    grain(k.b, w, h, r, 26);
    k.g.fillStyle = '#D6D6D6';
    k.g.fillRect(0, 0, w, h);
    grain(k.g, w, h, r, 60);
    for (let i = 0; i < 2600; i++) {
      k.g.fillStyle = 'rgba(30,30,30,0.95)';
      k.g.fillRect(r() * w, r() * h, 1 + r() * 1.5, 1 + r() * 1.5);
    }
  });

/** Painted render (stucco) in a colour, with blotches and fine grain. A tile is about 2 m. */
export const stucco = (base: string, seed = 21) =>
  paint(`stucco|${base}|${seed}`, 512, 512, seed, (k, w, h, r) => {
    k.c.fillStyle = base;
    k.c.fillRect(0, 0, w, h);
    for (let i = 0; i < 30; i++) blot(k.c, w, h, r() * w, r() * h, 20 + r() * 110, r() < 0.6 ? '40,30,30' : '255,250,240', 0.05 + r() * 0.06);
    specks(k, w, h, r, 5000, 'rgba(255,255,255,0.12)', 'rgba(0,0,0,0.14)', 1.6, 0.4);
    grain(k.c, w, h, r, 10);
    grain(k.b, w, h, r, 50);
    grain(k.g, w, h, r, 20);
  });

/** Boards (planks across the tile, `n` of them), for floors, fences, signs. A tile is about 1.2 m. */
export const planks = (o: { hue?: number; sat?: number; light?: number; n?: number; seed?: number; gloss?: number; weather?: number } = {}) => {
  const { hue = 24, sat = 40, light = 30, n = 6, seed = 31, gloss = 0, weather = 0 } = o;
  return paint(`planks|${hue}|${sat}|${light}|${n}|${seed}|${gloss}|${weather}`, 1024, 1024, seed, (k, w, h, r) => {
    const ph = h / n;
    k.g.fillStyle = gloss ? '#707070' : '#D0D0D0';
    k.g.fillRect(0, 0, w, h);
    for (let i = 0; i < n; i++) {
      let x = -r() * w;
      while (x < w) {
        const len = w * (0.45 + r() * 0.6);
        const l = light + (r() - 0.5) * 9;
        k.c.fillStyle = `hsl(${hue + (r() - 0.5) * 6},${sat + (r() - 0.5) * 12}%,${l}%)`;
        k.c.fillRect(x, i * ph, len, ph);
        // grain lines along the board
        for (let g = 0; g < 34; g++) {
          const gy = i * ph + r() * ph;
          k.c.strokeStyle = `hsla(${hue - 6},${sat}%,${l - 12 - r() * 8}%,${0.18 + r() * 0.3})`;
          k.c.lineWidth = 0.8 + r() * 2.2;
          k.c.beginPath();
          k.c.moveTo(x, gy);
          let yy = gy;
          for (let s = 1; s <= 10; s++) {
            yy += (r() - 0.5) * 2.4;
            k.c.lineTo(x + (len * s) / 10, Math.min(i * ph + ph - 2, Math.max(i * ph + 2, yy)));
          }
          k.c.stroke();
        }
        // a knot now and then
        if (r() < 0.35) {
          const kx = x + r() * len;
          const ky = i * ph + ph * (0.3 + r() * 0.4);
          k.c.fillStyle = `hsla(${hue - 8},${sat}%,${l - 18}%,0.8)`;
          k.c.beginPath();
          k.c.ellipse(kx, ky, 10 + r() * 10, 5 + r() * 4, 0, 0, Math.PI * 2);
          k.c.fill();
        }
        // butt joint
        k.c.fillStyle = 'rgba(15,8,5,0.8)';
        k.c.fillRect(x + len - 2, i * ph, 3, ph);
        k.b.fillStyle = '#303030';
        k.b.fillRect(x + len - 2, i * ph, 3, ph);
        x += len;
      }
      // the gap between boards
      k.c.fillStyle = 'rgba(12,6,4,0.9)';
      k.c.fillRect(0, i * ph, w, 3);
      k.b.fillStyle = '#202020';
      k.b.fillRect(0, i * ph, w, 4);
      k.g.fillStyle = '#E0E0E0';
      k.g.fillRect(0, i * ph, w, 4);
    }
    if (weather) {
      for (let i = 0; i < 40; i++) blot(k.c, w, h, r() * w, r() * h, 30 + r() * 140, '150,150,150', 0.12 * weather);
      grain(k.c, w, h, r, 20 * weather);
    }
    grain(k.c, w, h, r, 8);
    grain(k.b, w, h, r, 30);
    grain(k.g, w, h, r, 30);
  });
};

/** Damask wallpaper: an ornament on a diamond lattice over fine stripes; the ornament is raised and a little glossy. A tile is about 0.9 m. */
export const damask = (base: string, ink: string, seed = 3) =>
  paint(`damask|${base}|${ink}|${seed}`, 1024, 1024, seed, (k, w, h, r) => {
    k.c.fillStyle = base;
    k.c.fillRect(0, 0, w, h);
    k.g.fillStyle = '#C0C0C0';
    k.g.fillRect(0, 0, w, h);
    for (let x = 0; x < w; x += 32) {
      k.c.fillStyle = 'rgba(255,255,255,0.035)';
      k.c.fillRect(x, 0, 12, h);
    }
    const motif = (c: C2, s: number) => {
      c.beginPath();
      c.moveTo(0, -s);
      c.bezierCurveTo(s * 0.34, -s * 0.55, s * 0.3, s * 0.1, 0, s * 0.42);
      c.bezierCurveTo(-s * 0.3, s * 0.1, -s * 0.34, -s * 0.55, 0, -s);
      c.fill();
      for (const m of [-1, 1]) {
        c.save();
        c.scale(m, 1);
        c.beginPath();
        c.moveTo(s * 0.08, s * 0.18);
        c.bezierCurveTo(s * 0.62, s * 0.02, s * 0.9, s * 0.46, s * 0.56, s * 0.72);
        c.bezierCurveTo(s * 0.38, s * 0.84, s * 0.26, s * 0.6, s * 0.42, s * 0.52);
        c.bezierCurveTo(s * 0.56, s * 0.44, s * 0.46, s * 0.3, s * 0.08, s * 0.32);
        c.closePath();
        c.fill();
        c.beginPath();
        c.moveTo(s * 0.05, -s * 0.36);
        c.bezierCurveTo(s * 0.52, -s * 0.66, s * 0.8, -s * 0.24, s * 0.62, -s * 0.02);
        c.bezierCurveTo(s * 0.52, -s * 0.2, s * 0.3, -s * 0.26, s * 0.05, -s * 0.2);
        c.closePath();
        c.fill();
        c.beginPath();
        c.arc(s * 0.7, -s * 0.5, s * 0.06, 0, Math.PI * 2);
        c.arc(s * 0.82, s * 0.2, s * 0.05, 0, Math.PI * 2);
        c.fill();
        c.restore();
      }
      c.beginPath();
      c.moveTo(0, s * 0.52);
      c.lineTo(s * 0.13, s * 0.7);
      c.lineTo(0, s * 0.9);
      c.lineTo(-s * 0.13, s * 0.7);
      c.closePath();
      c.fill();
    };
    const at: [number, number][] = [];
    for (const x of [0, w / 2, w]) for (const y of [0, h / 2, h]) at.push([x, y]);
    for (const x of [w / 4, (3 * w) / 4]) for (const y of [h / 4, (3 * h) / 4]) at.push([x, y]);
    for (const [x, y] of at) {
      const big = (x / (w / 2)) % 1 === 0 && (y / (h / 2)) % 1 === 0;
      const s = big ? 190 : 120;
      for (const [ctx, col] of [[k.c, ink], [k.b, '#D0D0D0'], [k.g, '#707070']] as [C2, string][]) {
        ctx.save();
        ctx.translate(x, y);
        ctx.fillStyle = col;
        motif(ctx, s);
        ctx.restore();
      }
    }
    grain(k.c, w, h, r, 9);
    grain(k.b, w, h, r, 16);
  });

/** Wood panelling: rails and stiles with raised fields. One panel per tile (about 0.6 m wide, 0.9 m tall). */
export const panelling = (hue = 20, light = 18, seed = 41) =>
  paint(`panel|${hue}|${light}|${seed}`, 512, 768, seed, (k, w, h, r) => {
    k.c.fillStyle = `hsl(${hue},48%,${light}%)`;
    k.c.fillRect(0, 0, w, h);
    for (let i = 0; i < 300; i++) {
      const x = r() * w;
      k.c.strokeStyle = `hsla(${hue - 4},50%,${light - 6 - r() * 6}%,${0.2 + r() * 0.3})`;
      k.c.lineWidth = 1 + r() * 2;
      k.c.beginPath();
      k.c.moveTo(x, 0);
      k.c.bezierCurveTo(x + (r() - 0.5) * 10, h * 0.3, x + (r() - 0.5) * 10, h * 0.7, x + (r() - 0.5) * 8, h);
      k.c.stroke();
    }
    const fr = 56;
    const field = (ctx: C2, inset: number, col: string) => {
      ctx.fillStyle = col;
      ctx.fillRect(fr + inset, fr + inset, w - 2 * (fr + inset), h - 2 * (fr + inset));
    };
    // frame high, a bevel down to the field, the field raised again
    k.b.fillStyle = '#B0B0B0';
    k.b.fillRect(0, 0, w, h);
    field(k.b, 0, '#585858');
    field(k.b, 18, '#909090');
    field(k.b, 26, '#A8A8A8');
    k.c.fillStyle = 'rgba(0,0,0,0.25)';
    k.c.fillRect(fr, h - fr - 4, w - 2 * fr, 4);
    k.c.fillRect(w - fr - 4, fr, 4, h - 2 * fr);
    k.c.fillStyle = 'rgba(255,220,180,0.12)';
    k.c.fillRect(fr, fr, w - 2 * fr, 3);
    k.c.fillRect(fr, fr, 3, h - 2 * fr);
    k.g.fillStyle = '#8C8C8C';
    k.g.fillRect(0, 0, w, h);
    grain(k.c, w, h, r, 8);
    grain(k.g, w, h, r, 24);
  });

/** Linen: a fine plain weave with slubs. A tile is about 0.3 m. */
export const linen = (base = '#F2EEE6', seed = 51) =>
  paint(`linen|${base}|${seed}`, 512, 512, seed, (k, w, h, r) => {
    k.c.fillStyle = base;
    k.c.fillRect(0, 0, w, h);
    k.g.fillStyle = '#E4E4E4';
    k.g.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y += 4) {
      k.c.fillStyle = `rgba(120,110,95,${0.05 + r() * 0.06})`;
      k.c.fillRect(0, y, w, 1.5);
      k.b.fillStyle = 'rgba(0,0,0,0.25)';
      k.b.fillRect(0, y, w, 1.5);
    }
    for (let x = 0; x < w; x += 4) {
      k.c.fillStyle = `rgba(255,255,255,${0.05 + r() * 0.08})`;
      k.c.fillRect(x, 0, 1.5, h);
      k.b.fillStyle = 'rgba(255,255,255,0.2)';
      k.b.fillRect(x, 0, 1.5, h);
    }
    for (let i = 0; i < 260; i++) {
      const y = r() * h;
      k.c.fillStyle = 'rgba(110,100,85,0.08)';
      k.c.fillRect(r() * w, y, 20 + r() * 60, 2);
    }
    grain(k.c, w, h, r, 6);
  });

/** Pine needles: dark green streaks. */
export const needles = (seed = 61) =>
  paint(`needles|${seed}`, 512, 512, seed, (k, w, h, r) => {
    k.c.fillStyle = '#1C3A2A';
    k.c.fillRect(0, 0, w, h);
    for (let i = 0; i < 5200; i++) {
      const x = r() * w;
      const y = r() * h;
      const a = Math.PI / 2 + (r() - 0.5) * 1.2;
      const len = 6 + r() * 14;
      const l = 14 + r() * 22;
      k.c.strokeStyle = `hsl(${140 + r() * 20},${30 + r() * 25}%,${l}%)`;
      k.c.lineWidth = 1 + r() * 1.2;
      k.c.beginPath();
      k.c.moveTo(x, y);
      k.c.lineTo(x + Math.cos(a) * len, y + Math.sin(a) * len);
      k.c.stroke();
      k.b.strokeStyle = l > 26 ? 'rgba(255,255,255,0.4)' : 'rgba(0,0,0,0.4)';
      k.b.lineWidth = 1.5;
      k.b.beginPath();
      k.b.moveTo(x, y);
      k.b.lineTo(x + Math.cos(a) * len, y + Math.sin(a) * len);
      k.b.stroke();
    }
    k.g.fillStyle = '#D8D8D8';
    k.g.fillRect(0, 0, w, h);
  });

/** Bark: vertical fissured plates. */
export const bark = (seed = 71) =>
  paint(`bark|${seed}`, 256, 512, seed, (k, w, h, r) => {
    k.c.fillStyle = '#4A3428';
    k.c.fillRect(0, 0, w, h);
    k.b.fillStyle = '#A0A0A0';
    k.b.fillRect(0, 0, w, h);
    for (let i = 0; i < 40; i++) {
      let x = r() * w;
      k.c.strokeStyle = 'rgba(20,12,8,0.8)';
      k.b.strokeStyle = 'rgba(0,0,0,0.9)';
      k.c.lineWidth = k.b.lineWidth = 2 + r() * 4;
      k.c.beginPath();
      k.b.beginPath();
      k.c.moveTo(x, 0);
      k.b.moveTo(x, 0);
      for (let y = 0; y <= h; y += 16) {
        x += (r() - 0.5) * 10;
        k.c.lineTo(x, y);
        k.b.lineTo(x, y);
      }
      k.c.stroke();
      k.b.stroke();
    }
    for (let i = 0; i < 30; i++) blot(k.c, w, h, r() * w, r() * h, 10 + r() * 40, r() < 0.5 ? '120,100,90' : '30,20,14', 0.2);
    grain(k.c, w, h, r, 16);
    k.g.fillStyle = '#E8E8E8';
    k.g.fillRect(0, 0, w, h);
  });

/** Earth: dark soil with pebbles and roots. */
export const soil = (seed = 81) =>
  paint(`soil|${seed}`, 512, 512, seed, (k, w, h, r) => {
    k.c.fillStyle = '#3A2A20';
    k.c.fillRect(0, 0, w, h);
    for (let i = 0; i < 30; i++) blot(k.c, w, h, r() * w, r() * h, 20 + r() * 80, r() < 0.5 ? '20,12,8' : '92,70,52', 0.3);
    for (let i = 0; i < 500; i++) {
      const x = r() * w;
      const y = r() * h;
      const s = 2 + r() * 6;
      const v = 70 + r() * 60;
      k.c.fillStyle = `rgb(${v},${v * 0.85},${v * 0.7})`;
      k.c.beginPath();
      k.c.ellipse(x, y, s, s * 0.7, r() * 3, 0, Math.PI * 2);
      k.c.fill();
      k.b.fillStyle = '#E0E0E0';
      k.b.beginPath();
      k.b.ellipse(x, y, s, s * 0.7, 0, 0, Math.PI * 2);
      k.b.fill();
    }
    grain(k.c, w, h, r, 20);
    grain(k.b, w, h, r, 50);
    k.g.fillStyle = '#E4E4E4';
    k.g.fillRect(0, 0, w, h);
  });

// ---------------------------------------------------------------- materials and geometry
const mats = new Map<string, THREE.Material>();
/** A material made once per key. */
export const once = <M extends THREE.Material>(key: string, make: () => M): M => {
  let m = mats.get(key) as M | undefined;
  if (!m) mats.set(key, (m = make()));
  return m;
};
/** A standard material wearing painted maps (roughness and bump only where painted). */
export const surface = (key: string, maps: Maps, o: THREE.MeshStandardMaterialParameters = {}) =>
  once(`surf|${key}`, () => new THREE.MeshStandardMaterial({ map: maps.map, bumpMap: maps.bump, roughnessMap: maps.rough, roughness: 1, bumpScale: 1, ...o }));
/** Snow for domes and balls: no bump map, because a bump map on a sphere's pole (or a squashed dome) gives NaN normals that the bloom spreads over the whole frame. */
export const snowSoft = (seed = 14) =>
  once(`snowSoft|${seed}`, () => {
    const m = snowMaps(seed);
    return new THREE.MeshStandardMaterial({ map: m.map, roughnessMap: m.rough, roughness: 1 });
  });
/** Plain colours, metals and glows. */
export const plain = (color: string, o: THREE.MeshStandardMaterialParameters = {}) => once(`plain|${color}|${JSON.stringify(o)}`, () => new THREE.MeshStandardMaterial({ color, roughness: 0.6, ...o }));
export const glow = (color: THREE.ColorRepresentation, k = 3) => once(`glow|${new THREE.Color(color).getHexString()}|${k}`, () => new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(k), toneMapped: true }));

const geos = new Map<string, THREE.BufferGeometry>();
export const geo = <G extends THREE.BufferGeometry>(key: string, make: () => G): G => {
  let g = geos.get(key) as G | undefined;
  if (!g) geos.set(key, (g = make()));
  return g;
};
/** UVs in metres / tile, projected along each vertex's main normal axis (at: the mesh's place, so neighbours line up). */
export const metric = <G extends THREE.BufferGeometry>(g: G, tile: number, at: V3 = [0, 0, 0]): G => {
  const p = g.attributes.position;
  const n = g.attributes.normal;
  const uv = g.attributes.uv;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i) + at[0];
    const y = p.getY(i) + at[1];
    const z = p.getZ(i) + at[2];
    const ax = Math.abs(n.getX(i));
    const ay = Math.abs(n.getY(i));
    const az = Math.abs(n.getZ(i));
    let u: number;
    let v: number;
    if (ay > ax && ay > az) {
      u = x;
      v = -z;
    } else if (ax > az) {
      u = -z * Math.sign(n.getX(i));
      v = y;
    } else {
      u = x * Math.sign(n.getZ(i) || 1);
      v = y;
    }
    uv.setXY(i, u / tile, v / tile);
  }
  uv.needsUpdate = true;
  return g;
};
/** A box with metric UVs (round: rounded edges). */
export const mbox = (s: V3, tile: number, at: V3 = [0, 0, 0], round = 0) =>
  geo(`mbox|${s}|${tile}|${at}|${round}`, () => metric(round > 0 ? new RoundedBoxGeometry(s[0], s[1], s[2], 2, Math.min(round, s[0] / 2.01, s[1] / 2.01, s[2] / 2.01)) : new THREE.BoxGeometry(s[0], s[1], s[2]), tile, at));
/** A slab of a material: a box placed at p (UVs follow its place in the world unless it is rotated). */
export const Slab: React.FC<{ p: V3; s: V3; m: THREE.Material; tile?: number; rot?: V3; shadow?: boolean; receive?: boolean; round?: number }> = ({ p, s, m, tile = 1, rot, shadow = true, receive = true, round = 0 }) => (
  <mesh position={p} rotation={rot} geometry={mbox(s, tile, rot ? [0, 0, 0] : p, round)} material={m} castShadow={shadow} receiveShadow={receive} />
);

// ---------------------------------------------------------------- glows in the air
const haloMats = new Map<string, THREE.SpriteMaterial>();
/** A soft halo round a light in the air (additive; c may be brighter than 1). */
export const Halo: React.FC<{ p: V3 | THREE.Vector3; s: number; c: THREE.ColorRepresentation; i?: number; id?: string }> = ({ p, s, c, i = 1, id }) => {
  const key = id ?? `${new THREE.Color(c).getHexString()}|${i}`;
  let m = haloMats.get(key);
  if (!m) haloMats.set(key, (m = new THREE.SpriteMaterial({ map: softDot(), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, fog: false })));
  m.color.set(c).multiplyScalar(i);
  return <sprite position={p instanceof THREE.Vector3 ? p : new THREE.Vector3(...p)} scale={[s, s, 1]} material={m} renderOrder={6} />;
};

const coneMat = () =>
  new THREE.ShaderMaterial({
    uniforms: { uColor: { value: new THREE.Color() }, uK: { value: 1 }, uPow: { value: 1.6 } },
    vertexShader: `varying vec3 vN; varying vec3 vV; varying float vH;
      void main(){ vec4 mv = modelViewMatrix * vec4(position, 1.0); vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); vH = uv.y; gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `uniform vec3 uColor; uniform float uK; uniform float uPow; varying vec3 vN; varying vec3 vV; varying float vH;
      void main(){
        float facing = clamp(abs(dot(normalize(vN), normalize(vV))), 0.0, 1.0);
        float h = clamp(vH, 0.0, 1.0);
        float a = pow(facing, uPow) * pow(h, 1.7) * smoothstep(0.0, 0.35, h) * uK;
        gl_FragColor = vec4(uColor * a, 1.0);
      }`,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    fog: false,
  });
const UP = new THREE.Vector3(0, 1, 0);
/** A beam of light in hazy air: an open cone from `from` (bright, narrow r0) to `to` (faded, radius r). */
export const Cone: React.FC<{ from: V3 | THREE.Vector3; to: V3 | THREE.Vector3; r: number; r0?: number; color: THREE.ColorRepresentation; k?: number }> = ({ from, to, r, r0 = 0.04, color, k = 1 }) => {
  const m = useMemo(coneMat, []);
  const g = useMemo(() => new THREE.CylinderGeometry(r0, r, 1, 40, 1, true), [r0, r]);
  const a = from instanceof THREE.Vector3 ? from : new THREE.Vector3(...from);
  const b = to instanceof THREE.Vector3 ? to : new THREE.Vector3(...to);
  const d = a.clone().sub(b);
  const len = d.length();
  const q = new THREE.Quaternion().setFromUnitVectors(UP, d.normalize());
  m.uniforms.uColor.value.set(color);
  m.uniforms.uK.value = k;
  return <mesh geometry={g} material={m} position={a.clone().add(b).multiplyScalar(0.5)} quaternion={q} scale={[1, len, 1]} renderOrder={5} frustumCulled={false} />;
};

// ---------------------------------------------------------------- points: snow, glitter, steam
const pointsMat = (additive: boolean) =>
  new THREE.ShaderMaterial({
    uniforms: { map: { value: softDot() }, uScale: { value: 1000 } },
    vertexShader: `attribute float size; attribute float alpha; attribute vec3 tint; varying float vA; varying vec3 vT; uniform float uScale;
      void main(){ vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_PointSize = clamp(size * uScale / -mv.z, 0.0, 260.0); vA = alpha; vT = tint; gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `uniform sampler2D map; varying float vA; varying vec3 vT;
      void main(){ float a = texture2D(map, gl_PointCoord).a * vA; if (a < 0.003) discard; gl_FragColor = vec4(vT * a, ${additive ? '1.0' : 'a'}); }`,
    transparent: true,
    depthWrite: false,
    blending: additive ? THREE.AdditiveBlending : THREE.CustomBlending,
    blendSrc: THREE.OneFactor,
    blendDst: THREE.OneMinusSrcAlphaFactor,
  });
const makePoints = (n: number, additive: boolean) => {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
  g.setAttribute('size', new THREE.BufferAttribute(new Float32Array(n), 1));
  g.setAttribute('alpha', new THREE.BufferAttribute(new Float32Array(n), 1));
  g.setAttribute('tint', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
  const p = new THREE.Points(g, pointsMat(additive));
  p.frustumCulled = false;
  p.renderOrder = 7;
  return p;
};
const touch = (g: THREE.BufferGeometry) => {
  for (const k of ['position', 'size', 'alpha', 'tint']) g.attributes[k].needsUpdate = true;
};
const wrap = (x: number, L: number) => ((x % L) + L) % L;

/** Snow falling through a box (min corner, size), drifting in the wind; frame-exact. */
export const Snowfall: React.FC<{ f: number; n?: number; min: V3; size: V3; fall?: number; flake?: [number, number]; tint?: [number, number, number]; alpha?: number; wind?: [number, number]; seed?: number; additive?: boolean }> = ({ f, n = 700, min, size, fall = 0.45, flake = [0.008, 0.02], tint = [1.15, 1.18, 1.25], alpha = 0.85, wind = [0.12, 0.05], seed = 77, additive = false }) => {
  const height = useThree((s) => s.size.height);
  const { pts, seeds } = useMemo(() => {
    const r = rng(seed);
    return { pts: makePoints(n, additive), seeds: Array.from({ length: n }, () => ({ x: r(), y: r(), z: r(), v: 0.6 + r() * 0.8, s: r(), ph: r() * 6.28, w: 0.8 + r() * 1.4 })) };
  }, [n, seed, additive]);
  useLayoutEffect(() => {
    (pts.material as THREE.ShaderMaterial).uniforms.uScale.value = height * 1.5;
    const g = pts.geometry;
    const pos = g.attributes.position.array as Float32Array;
    const sz = g.attributes.size.array as Float32Array;
    const al = g.attributes.alpha.array as Float32Array;
    const tn = g.attributes.tint.array as Float32Array;
    const t = f / 30;
    seeds.forEach((s, i) => {
      pos[i * 3] = min[0] + wrap(s.x * size[0] + wind[0] * t * s.v + 0.07 * Math.sin(t * s.w + s.ph), size[0]);
      pos[i * 3 + 1] = min[1] + wrap(s.y * size[1] - fall * s.v * t, size[1]);
      pos[i * 3 + 2] = min[2] + wrap(s.z * size[2] + wind[1] * t * s.v + 0.07 * Math.cos(t * s.w * 0.8 + s.ph), size[2]);
      sz[i] = flake[0] + s.s * (flake[1] - flake[0]);
      al[i] = alpha * (0.55 + 0.45 * s.s);
      tn[i * 3] = tint[0];
      tn[i * 3 + 1] = tint[1];
      tn[i * 3 + 2] = tint[2];
    });
    touch(g);
  }, [f, pts, seeds, height, min, size, fall, flake, tint, alpha, wind]);
  return <primitive object={pts} />;
};

/** Glitter: tiny points on a surface that flash now and then (snow crystals catching the light). */
export const Glitter: React.FC<{ f: number; n?: number; area: [number, number, number, number]; y?: (x: number, z: number) => number; seed?: number; tint?: [number, number, number]; size?: number; rate?: number }> = ({ f, n = 500, area, y = () => 0.006, seed = 91, tint = [5, 5, 5.6], size = 0.012, rate = 0.22 }) => {
  const height = useThree((s) => s.size.height);
  const { pts, seeds } = useMemo(() => {
    const r = rng(seed);
    const seeds = Array.from({ length: n }, () => {
      const x = area[0] + r() * (area[1] - area[0]);
      const z = area[2] + r() * (area[3] - area[2]);
      return { x, z, y: y(x, z), ph: r() * 6.28, k: 0.5 + r() * 1.2, s: 0.5 + r() };
    });
    return { pts: makePoints(n, true), seeds };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [n, seed, area.join(',')]);
  useLayoutEffect(() => {
    (pts.material as THREE.ShaderMaterial).uniforms.uScale.value = height * 1.5;
    const g = pts.geometry;
    const pos = g.attributes.position.array as Float32Array;
    const sz = g.attributes.size.array as Float32Array;
    const al = g.attributes.alpha.array as Float32Array;
    const tn = g.attributes.tint.array as Float32Array;
    seeds.forEach((s, i) => {
      pos[i * 3] = s.x;
      pos[i * 3 + 1] = s.y;
      pos[i * 3 + 2] = s.z;
      sz[i] = size * s.s;
      al[i] = Math.pow(Math.max(0, Math.sin(f * rate * s.k + s.ph)), 14);
      tn[i * 3] = tint[0];
      tn[i * 3 + 1] = tint[1];
      tn[i * 3 + 2] = tint[2];
    });
    touch(g);
  }, [f, pts, seeds, height, size, rate, tint]);
  return <primitive object={pts} />;
};

/** A puff of steam or breath: `n` soft blobs leaving `at` at frame f0 along dir, rising, growing and fading. */
export type Puff = { at: THREE.Vector3; f0: number; dir: THREE.Vector3; life: number; size: number; grow: number; alpha: number; n: number; rise?: number; seed: number };
export const Puffs: React.FC<{ f: number; puffs: Puff[]; tint?: [number, number, number]; additive?: boolean }> = ({ f, puffs, tint = [1.1, 1.1, 1.15], additive = false }) => {
  const height = useThree((s) => s.size.height);
  const count = Math.max(1, puffs.reduce((a, p) => a + p.n, 0));
  const pts = useMemo(() => makePoints(count, additive), [count, additive]);
  const seeds = useMemo(() => puffs.map((p) => {
    const r = rng(p.seed);
    return Array.from({ length: p.n }, () => ({ d: new THREE.Vector3(r() - 0.5, r() - 0.5, r() - 0.5).multiplyScalar(0.6), v: 0.5 + r() * 0.8, s: 0.6 + r() * 0.8, delay: r() * 4, ph: r() * 9 }));
  }), [puffs]);
  useLayoutEffect(() => {
    (pts.material as THREE.ShaderMaterial).uniforms.uScale.value = height * 1.5;
    const g = pts.geometry;
    const pos = g.attributes.position.array as Float32Array;
    const sz = g.attributes.size.array as Float32Array;
    const al = g.attributes.alpha.array as Float32Array;
    const tn = g.attributes.tint.array as Float32Array;
    let i = 0;
    puffs.forEach((p, k) => {
      seeds[k].forEach((s) => {
        const age = f - p.f0 - s.delay;
        const u = age / p.life;
        if (age <= 0 || u >= 1) {
          sz[i] = 0;
          al[i] = 0;
          pos[i * 3] = p.at.x;
          pos[i * 3 + 1] = p.at.y;
          pos[i * 3 + 2] = p.at.z;
        } else {
          const sec = age / 30;
          const go = (1 - Math.exp(-sec * 3)) / 3;
          pos[i * 3] = p.at.x + (p.dir.x + s.d.x) * go * s.v + noise1(sec + s.ph, 1) * 0.05 * sec;
          pos[i * 3 + 1] = p.at.y + (p.dir.y + s.d.y) * go * s.v + (p.rise ?? 0.12) * sec;
          pos[i * 3 + 2] = p.at.z + (p.dir.z + s.d.z) * go * s.v + noise1(sec + s.ph, 2) * 0.05 * sec;
          sz[i] = p.size * s.s * (1 + p.grow * Math.pow(u, 0.6));
          al[i] = p.alpha * clamp(age / 3) * Math.pow(1 - u, 1.6);
        }
        tn[i * 3] = tint[0];
        tn[i * 3 + 1] = tint[1];
        tn[i * 3 + 2] = tint[2];
        i++;
      });
    });
    touch(g);
  }, [f, pts, puffs, seeds, height, tint]);
  return <primitive object={pts} />;
};

// ---------------------------------------------------------------- wet ground
/** Ground with real reflections: the reflection is strongest where the roughness map is smooth (puddles), rippled by the bump. */
export const WetGround: React.FC<{ maps: Maps; tile: number; y?: number; size?: [number, number]; at?: [number, number]; color?: string; strength?: number; bumpScale?: number; res?: number; rough?: number; ripple?: number }> = ({ maps, tile, y = 0, size = [30, 30], at = [0, 0], color = '#FFFFFF', strength = 0.9, bumpScale = 1, res = 0.5, rough = 1, ripple = 0.012 }) => {
  const dims = useThree((s) => s.size);
  const { reflector, floor } = useMemo(() => {
    const g = metric(new THREE.PlaneGeometry(size[0], size[1]), tile, [at[0], -at[1], 0]);
    const reflector = new Reflector(g, { textureWidth: Math.round(dims.width * res), textureHeight: Math.round(dims.height * res), clipBias: 0.003, multisample: 0 });
    reflector.rotation.x = -Math.PI / 2;
    reflector.position.set(at[0], y, at[1]);
    const rm = reflector.material as THREE.ShaderMaterial;
    rm.colorWrite = false;
    rm.depthWrite = false;
    reflector.renderOrder = -100;
    const mat = new THREE.MeshStandardMaterial({ map: maps.map, roughnessMap: maps.rough, bumpMap: maps.bump, bumpScale, color, roughness: rough, metalness: 0, envMapIntensity: 0.4 });
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.tReflect = { value: reflector.getRenderTarget().texture };
      shader.uniforms.uReflectMatrix = { value: rm.uniforms.textureMatrix.value };
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nuniform mat4 uReflectMatrix;\nvarying vec4 vReflectUv;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvReflectUv = uReflectMatrix * vec4( position, 1.0 );');
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\nuniform sampler2D tReflect;\nvarying vec4 vReflectUv;')
        .replace(
          '#include <tonemapping_fragment>',
          `{
            float wet = pow( clamp( 1.0 - roughnessFactor, 0.0, 1.0 ), 1.5 );
            vec2 ruv = vReflectUv.xy / max( vReflectUv.w, 1e-4 ) + normal.xy * ${ripple.toFixed(4)};
            if ( any( isnan( ruv ) ) ) ruv = vec2( 0.5 );
            float spread = 0.0012 + 0.006 * roughnessFactor;
            vec3 refl = vec3( 0.0 );
            float wsum = 0.0;
            for ( int i = -2; i <= 2; i ++ ) {
              for ( int j = -2; j <= 2; j ++ ) {
                float w = exp( - float( i * i + j * j ) * 0.35 );
                vec3 tap = texture2D( tReflect, ruv + vec2( float( i ) * spread, float( j ) * spread * 1.6 ) ).rgb;
                if ( any( isnan( tap ) ) || any( isinf( tap ) ) ) tap = vec3( 0.0 );
                refl += min( tap, vec3( 8.0 ) ) * w;
                wsum += w;
              }
            }
            refl /= wsum;
            float ndv = clamp( dot( normalize( vViewPosition ), normal ), 0.0, 1.0 );
            float fres = 0.08 + 0.92 * pow( 1.0 - ndv, 3.0 );
            vec3 add = min( refl, vec3( 6.0 ) ) * fres * (0.25 + 0.75 * wet) * ${strength.toFixed(3)};
            if ( any( isnan( add ) ) ) add = vec3( 0.0 );
            gl_FragColor.rgb += add;
            if ( any( isnan( gl_FragColor.rgb ) ) ) gl_FragColor.rgb = vec3( 0.0 );
          }
          #include <tonemapping_fragment>`,
        );
    };
    const floor = new THREE.Mesh(g, mat);
    floor.rotation.x = -Math.PI / 2;
    floor.position.set(at[0], y, at[1]);
    floor.receiveShadow = true;
    const draw = reflector.onBeforeRender.bind(reflector);
    reflector.onBeforeRender = (...args) => {
      floor.visible = false;
      draw(...args);
      floor.visible = true;
    };
    return { reflector, floor };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dims.width, dims.height, maps, tile, y, size.join(','), at.join(','), color, strength, bumpScale, res, rough, ripple]);
  return (
    <>
      <primitive object={reflector} />
      <primitive object={floor} />
    </>
  );
};

// ---------------------------------------------------------------- lettering that glows
const glowTexs = new Map<string, THREE.CanvasTexture>();
/** Neon lettering: a coloured glow round a pale core, on transparent ground (use as map and emissiveMap). */
export const neonTex = (text: string, color: string, o: { w?: number; h?: number; font?: 'title' | 'sfx'; size?: number; tilt?: number } = {}) => {
  const key = JSON.stringify([text, color, o]);
  let t = glowTexs.get(key);
  if (t) return t;
  const W = o.w ?? 1024;
  const H = o.h ?? 320;
  const e = canvas(W, H);
  const c = e.getContext('2d')!;
  const size = o.size ?? Math.min(H * 0.62, (W * 1.45) / Math.max(1, text.length));
  c.font = `${size}px ${o.font === 'title' ? `"${TITLE_FONT}"` : SFX_FONT}`;
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.translate(W / 2, H / 2 + size * 0.05);
  c.rotate(o.tilt ?? 0);
  c.lineJoin = 'round';
  for (const [blur, lw, a] of [[40, 14, 0.9], [18, 9, 1], [6, 6, 1]] as [number, number, number][]) {
    c.shadowColor = color;
    c.shadowBlur = blur;
    c.strokeStyle = color;
    c.globalAlpha = a;
    c.lineWidth = lw;
    c.strokeText(text, 0, 0);
  }
  c.shadowBlur = 0;
  c.globalAlpha = 1;
  c.strokeStyle = 'rgba(255,245,250,0.95)';
  c.lineWidth = 3.5;
  c.strokeText(text, 0, 0);
  t = new THREE.CanvasTexture(e);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  glowTexs.set(key, t);
  return t;
};
/** A canvas painted once and used as a texture (posters, screens, views out of windows). */
export const picture = (key: string, w: number, h: number, draw: (c: C2, w: number, h: number, r: () => number) => void, seed = 1) => {
  let t = glowTexs.get(`pic|${key}`);
  if (t) return t;
  const e = canvas(w, h);
  draw(e.getContext('2d')!, w, h, rng(seed));
  t = new THREE.CanvasTexture(e);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  glowTexs.set(`pic|${key}`, t);
  return t;
};
export const FONTS = { title: `"${TITLE_FONT}"`, sfx: SFX_FONT };
