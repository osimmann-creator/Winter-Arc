import { createPortal } from '@react-three/fiber';
import React, { useMemo } from 'react';
import * as THREE from 'three';
import { SFX_FONT } from '../../fonts';
import { seg } from './math';

// Comic sound words (BONK, CAP!, THUD) for the 3D joke clips, drawn on the
// overlay scene like the end card, so they sit on the screen, not in the set.
// x, y are 2D pixels of the 1080x2348 frame, so they match the cartoon clips.

const INK = '#341720';
const K = 3.5265 / 2348; // overlay units per 2D px (fov 20, camera at z = 10)

export type WordDef = { f: number; text: string; x: number; y: number; size?: number; rot?: number; color?: string; dur?: number };

const wordTexture = (text: string, size: number, color: string) => {
  const meas = document.createElement('canvas').getContext('2d')!;
  meas.font = `${size}px ${SFX_FONT}`;
  const w = Math.ceil(meas.measureText(text).width + size * 0.7);
  const h = Math.ceil(size * 1.45);
  const cv = document.createElement('canvas');
  cv.width = w;
  cv.height = h;
  const c = cv.getContext('2d')!;
  c.font = `${size}px ${SFX_FONT}`;
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.lineJoin = 'round';
  const x = w / 2;
  const y = h / 2 + size * 0.04;
  c.lineWidth = size * 0.26;
  c.strokeStyle = INK;
  c.strokeText(text, x + size * 0.05, y + size * 0.07);
  c.strokeText(text, x, y);
  c.fillStyle = color;
  c.fillText(text, x, y);
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return { tex, w, h };
};

const pop = (t: number) => (t <= 0 ? 0 : 1 - Math.exp(-7 * t) * Math.cos(2.2 * Math.PI * t));

export const WordsOverlay: React.FC<{ f: number; words: WordDef[]; scene: THREE.Scene }> = ({ f, words, scene }) => {
  const items = useMemo(
    () =>
      words.map((w) => {
        const t = wordTexture(w.text, w.size ?? 130, w.color ?? '#FFFFFF');
        return { ...w, ...t, mat: new THREE.MeshBasicMaterial({ map: t.tex, transparent: true, depthTest: false, depthWrite: false, toneMapped: false }) };
      }),
    [words],
  );
  return createPortal(
    <>
      {items.map((w, i) => {
        const age = f - w.f;
        const dur = w.dur ?? 26;
        if (age < 0 || age > dur) return null;
        const k = Math.max(0.0001, pop(age / 9));
        w.mat.opacity = 1 - seg(age, dur - 6, dur);
        const wob = Math.sin(age * 0.9) * 0.02 * (1 - seg(age, 0, 12));
        return (
          <mesh key={i} material={w.mat} renderOrder={50 + i} position={[(w.x - 540) * K, (1174 - w.y) * K, 0.4 + i * 0.001]} rotation={[0, 0, ((w.rot ?? -6) * Math.PI) / 180 + wob]} scale={[w.w * K * k, w.h * K * k, 1]}>
            <planeGeometry />
          </mesh>
        );
      })}
    </>,
    scene,
  );
};
