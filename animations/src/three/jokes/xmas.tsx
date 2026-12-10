import React, { useMemo } from 'react';
import * as THREE from 'three';
import { TITLE_FONT } from '../../fonts';
import { RigView } from '../blender/rig';
import { E, Key, keys, rng, seg } from '../kit/math';
import { v } from '../kit/moves';
import { faceTimeline, lookAt, makeRemap } from '../kit/rig';
import { ClipDef, Shot } from '../kit/stage';
import { ARM, Ball, Box, Confetti, Cyl, INK, bodyOf, camDef, fxHits, mat, pelvisY, reach, stance } from './kit';
import { Snowfield } from './sets';

// joke-xmas-3d · Naughty or Nice. A snowy night with lit trees and presents.
// A scroll drops from the sky into his hands (6-20), wobbles (22-36), he
// snaps its ribbon (SNAP 40) and unrolls it (46-74): THE VOTES ARE IN.
// Confetti (76); he swings the scroll aside with a grin (108). Card at 120.

const CATCH = 20;
const SNAP = 40;
const UNROLL = [46, 74];
const ASIDE = 108;
const CARD = 120;
const LEN = 0.95;
const W2 = 0.31; // half the roller's length

/** where the top roller is (real), and its roll */
const yTop: Key[] = [[0, 5.2], [6, 5.2], [CATCH, 1.62, E.in], [CATCH + 3, 1.58], [CATCH + 6, 1.64], [UNROLL[0], 1.62], [UNROLL[0] + 8, 1.5], [ASIDE, 1.5], [ASIDE + 8, 1.36]];
const rollerAt = (t: number) => {
  const aside = E.sine(seg(t, ASIDE, ASIDE + 8));
  return v(0.62 * aside, keys(yTop, t), 0.42 - 0.12 * aside);
};
const wob = (t: number) => (t > CATCH && t < 38 ? 0.22 * Math.sin((t - CATCH) * 0.7) * Math.exp(-(t - CATCH) / 7) : 0);
const face = faceTimeline([[0, 'wow'], [CATCH - 1, 'focus'], [CATCH, 'pop'], [24, 'focus'], [SNAP, 'grin'], [UNROLL[0], 'smile'], [76, 'grin'], [ASIDE, 'cocky'], [116, 'grin']], { blinks: [30, 62, 96] });

const body = (t: number, camAz: number) => {
  const r = rollerAt(t);
  const la = lookAt(camAz, 1);
  const fc = face(t);
  fc.gaze = t < CATCH + 2 ? [0, 0.4] : t > 74 ? la.gaze : [0, -0.15];
  const yank = t >= SNAP - 2 && t < SNAP + 4 ? Math.sin(Math.PI * seg(t, SNAP - 2, SNAP + 4)) : 0;
  const b = bodyOf({
    pelvis: v(0, pelvisY(1.02) - 0.02 * Math.exp(-Math.max(0, t - CATCH) / 4) * (t > CATCH ? 1 : 0), 0),
    torso: [-0.04 + 0.04 * yank, wob(t) * 0.3, wob(t) * 0.4],
    armL: ARM.catch,
    armR: ARM.catch,
    feet: stance(0, 0, 0, 0.2),
    head: [t < CATCH ? -0.42 * seg(t, 0, 8) : t > 74 ? -0.04 : 0.08, t > 74 ? la.yaw * 0.6 : 0, 0],
    face: fc,
    shrug: 0.15,
  });
  if (t < 8) return b;
  const roll = wob(t);
  const ends = [W2, -W2].map((x) => v(x * Math.cos(roll), x * Math.sin(roll), 0).add(r));
  const k = t < CATCH ? seg(t, 8, CATCH) : 1;
  reach(b, 'L', ends[0].clone().add(v(0, -0.02 - 0.04 * yank, 0)), k, 'grip');
  reach(b, 'R', ends[1].clone().add(v(0, -0.02 + 0.04 * yank, 0)), k, 'grip');
  return b;
};

// ---------------------------------------------------------------- the scroll
const paperTex = () => {
  const cv = document.createElement('canvas');
  cv.width = 512;
  cv.height = 780;
  const c = cv.getContext('2d')!;
  c.fillStyle = '#F6E7C4';
  c.fillRect(0, 0, 512, 780);
  c.strokeStyle = '#C9A46A';
  c.lineWidth = 10;
  c.strokeRect(22, 22, 468, 736);
  c.fillStyle = '#B8262E';
  c.textAlign = 'center';
  c.font = `92px "${TITLE_FONT}"`;
  c.fillText('THE VOTES', 256, 170);
  c.fillText('ARE IN', 256, 270);
  c.font = `64px "${TITLE_FONT}"`;
  [['NICE', '#2E7A55', 450], ['NAUGHTY', '#B8262E', 590]].forEach(([w, col, y]) => {
    c.lineWidth = 8;
    c.strokeStyle = INK;
    c.strokeRect(70, (y as number) - 52, 64, 64);
    c.fillStyle = col as string;
    c.textAlign = 'left';
    c.fillText(w as string, 160, (y as number) + 6);
  });
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
};
const Roller: React.FC<{ y: number }> = ({ y }) => (
  <group position={[0, y, 0]}>
    <Cyl r={0.06} h={2 * W2 - 0.04} c="#F1DEB2" rot={[0, 0, Math.PI / 2]} o={{ r: 0.8 }} />
    {[-1, 1].map((s) => (
      <Cyl key={s} p={[s * W2, 0, 0]} r={0.045} h={0.05} c="#E8B84A" rot={[0, 0, Math.PI / 2]} o={{ m: 0.85, r: 0.25 }} n={16} />
    ))}
  </group>
);
type Props = { f: number };
const XmasProps: React.FC<{ shot: Shot; props: Props; rig?: RigView }> = ({ props: { f } }) => {
  const tex = useMemo(paperTex, []);
  const paper = useMemo(() => new THREE.MeshStandardMaterial({ map: tex, roughness: 0.85, side: THREE.DoubleSide }), [tex]);
  const r = rollerAt(f);
  const roll = wob(f);
  const fallSpin = f < CATCH ? (CATCH - f) * 0.35 : 0;
  const len = LEN * E.out(seg(f, UNROLL[0], UNROLL[1]));
  tex.repeat.set(1, Math.max(0.001, len / LEN));
  tex.offset.set(0, 1 - Math.max(0.001, len / LEN));
  const snapped = f >= SNAP;
  const bit = (side: number) => {
    const a = (f - SNAP) / 30;
    return v(side * (0.08 + 1.0 * a), -0.02 + 1.2 * a - 4.9 * a * a, 0.15 + 0.4 * a);
  };
  return (
    <>
      <group position={r} rotation={[fallSpin * 0.4, fallSpin, roll]}>
        <Roller y={0} />
        {len > 0.01 && (
          <>
            <mesh material={paper} position={[0, -len / 2, 0.055]} castShadow>
              <planeGeometry args={[2 * W2 - 0.06, len]} />
            </mesh>
            <Roller y={-len - 0.02} />
          </>
        )}
        {!snapped && (
          <mesh rotation={[0, Math.PI / 2, 0]} material={mat('#D9283A', { r: 0.5 })} castShadow>
            <torusGeometry args={[0.066, 0.014, 8, 20]} />
          </mesh>
        )}
      </group>
      {snapped &&
        f < SNAP + 40 &&
        [-1, 1].map((s) => {
          const p = bit(s).add(r);
          return <Box key={s} p={[p.x, Math.max(0.01, p.y), p.z]} s={[0.16, 0.026, 0.008]} c="#D9283A" r={0.004} rot={[0, (f - SNAP) * 0.3 * s, (f - SNAP) * 0.4 * s]} />;
        })}
      <Confetti f={f} f0={76} at={[0, 1.4, 0.5]} up={3.2} spread={1.3} seed={6} />
    </>
  );
};

const Set: React.FC<{ f: number }> = ({ f }) => {
  const r = rng(21);
  const bulbs = (n: number) => Array.from({ length: n }, (_, i) => ({ a: r() * Math.PI * 2, h: 0.4 + (i / n) * 1.5, c: ['#FF5A5A', '#FFD060', '#60C8FF', '#7CFF9A', '#FF8AE0'][i % 5] }));
  const lights = useMemo(() => [bulbs(16), bulbs(16)], []);
  return (
    <Snowfield night seed={8} trees={7}>
      {[-0.95, 1.05].map((x, ti) => (
        <group key={x} position={[x, 0, -2.0 - ti * 0.6]} scale={1.25}>
          <Cyl p={[0, 0.2, 0]} r={0.08} h={0.4} c="#6B4630" />
          {[0, 1, 2].map((i) => (
            <Cyl key={i} p={[0, 0.7 + i * 0.5, 0]} r={0.75 - i * 0.2} r2={0.06} h={0.9} c="#2E7A4F" n={14} o={{ r: 0.85 }} />
          ))}
          <mesh position={[0, 2.15, 0]} material={mat('#FFD064', { e: '#FFC030', ei: 3 })}>
            <octahedronGeometry args={[0.12]} />
          </mesh>
          {lights[ti].map((b, i) => {
            const rad = (0.7 - (b.h - 0.4) * 0.36) * 0.98;
            return <Ball key={i} p={[Math.cos(b.a) * rad, b.h + 0.2, Math.sin(b.a) * rad]} r={0.032} c={b.c} o={{ e: b.c, ei: 2.2 + 1.2 * Math.sin(f * 0.25 + i) }} shadow={false} />;
          })}
          {[[-0.5, 0.4, '#D9283A'], [0.45, 0.35, '#2F66E6'], [0.05, 0.55, '#FFD064']].map(([dx, dz, c], i) => (
            <group key={i} position={[dx as number, 0.16, dz as number]}>
              <Box s={[0.34, 0.32, 0.3]} c={c as string} r={0.02} />
              <Box s={[0.36, 0.34, 0.06]} c="#FFF6E8" r={0.01} />
              <Box s={[0.06, 0.34, 0.32]} c="#FFF6E8" r={0.01} />
            </group>
          ))}
        </group>
      ))}
      <pointLight position={[-1.2, 1.4, 1.2]} color="#FFB870" intensity={7} distance={6} decay={1.5} />
    </Snowfield>
  );
};

export const xmas: ClipDef<Props> = {
  id: 'joke-xmas-3d',
  set: 'custom',
  Set,
  envAt: [0, 1.4, 1.6],
  remap: makeRemap(),
  character: 'blender',
  camera: camDef(
    {
      az: [[0, 8], [CATCH, 4], [UNROLL[1], 0], [ASIDE, -6], [165, -8]],
      y: [[0, 1.1], [CATCH, 1.35], [UNROLL[1], 1.4], [165, 1.35]],
      dist: [[0, 4.6], [CATCH, 4.2], [UNROLL[0], 3.6], [UNROLL[1], 3.3], [ASIDE, 3.9], [165, 4.3]],
      ty: [[0, 2.4], [8, 2.6], [CATCH, 1.6], [UNROLL[0], 1.45], [UNROLL[1], 1.25], [ASIDE, 1.3], [165, 1.3]],
      tz: [[0, 0.2], [165, 0.2]],
      fov: [[0, 38], [165, 38]],
    },
    [[CATCH, 0.6], [SNAP, 0.5], [76, 0.3]],
  ),
  state: ({ t, f, cam }: Shot) => ({ body: body(t, cam.az), props: { f } }),
  Props: XmasProps,
  words: [{ f: SNAP, text: 'SNAP!', x: 780, y: 1000, size: 150, rot: 8 }],
  shorts: true,
  cardLift: 0.12,
  card: { kind: 'ribbon', title: 'NAUGHTY OR NICE', start: CARD, pts: '25', unit: 'DEC', caption: 'THE VOTES ARE IN', color: '#D9363E', dark: '#8C1720', light: '#FFD6D9' },
  fx: fxHits([[CATCH, 0.5], [SNAP, 0.4], [76, 0.5]], { bloom: 1.05 }),
};
