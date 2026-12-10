import React from 'react';
import * as THREE from 'three';
import { RigView } from '../blender/rig';
import { Key, clamp, keys, noise1, seg } from '../kit/math';
import { armTrack, v } from '../kit/moves';
import { faceTimeline, lookAt, makeRemap } from '../kit/rig';
import { ClipDef, Shot, hit } from '../kit/stage';
import { ARM, bodyOf, mat, pelvisY, stance } from './kit';
import { NightStreet } from './sets';
import { Cap, OnHead } from './wear';

// joke-wanted-3d · Wanted, with the Blender Flexander on a night street. A
// cap drops onto his head (lands 14), then a second onto it (38) and a third
// (62); a wanted star lights above him for each (15/39/63). Sirens wash the
// street red and blue from 66 and his hands go up at 72. Card at 120.

const LAND = [14, 38, 62];
const DROP = 10;
const SIREN = 66;
const UP = 72;
const CARD = 120;

const armL = armTrack([[0, ARM.hips], [UP - 5, ARM.surrender, 6]]);
const armR = armTrack([[0, ARM.hips], [UP - 4, ARM.surrender, 6]]);
const face = faceTimeline(
  [[0, 'cocky'], [13, 'cocky'], [14, 'pop'], [17, 'wow'], [28, 'focus'], [38, 'pop'], [41, 'panic'], [52, 'grit'], [62, 'pop'], [65, 'panic'], [100, 'wince'], [112, 'panic']],
  { blinks: [8, 47, 92] },
);
/** each landing knocks his head down and his shoulders up for a moment */
const thump = (t: number) => LAND.reduce((a, l) => a + (t >= l ? Math.exp(-(t - l) / 4) * Math.sin(Math.min(Math.PI, (t - l) * 0.7)) : 0), 0);
/** he glances up at each falling cap */
const lookUp: Key[] = [[0, 0.02], [5, 0.02], [10, -0.3], [17, -0.08], [26, 0.02], [30, -0.32], [41, -0.06], [52, -0.04], [55, -0.36], [65, -0.06], [72, 0.02], [96, -0.04], [110, 0.03]];

const body = (t: number, camAz: number) => {
  const pelvis = v(0, pelvisY(1.02) + Math.sin(t * 0.25) * 0.003 - 0.012 * thump(t), 0);
  const torso: [number, number, number] = [0.03 + 0.03 * thump(t) - 0.05 * seg(t, UP - 4, UP + 4), 0.16 - 0.16 * seg(t, 10, 18), 0.02 * noise1(t * 0.3, 4) * seg(t, SIREN, SIREN + 10)];
  const la = lookAt(camAz, 1);
  const fc = face(t);
  const up = keys(lookUp, t);
  fc.gaze = up < -0.15 ? [0, 0.35] : la.gaze;
  return bodyOf({
    pelvis,
    torso,
    armL: armL(t),
    armR: armR(t),
    feet: stance(0, 0, 0, 0.19),
    head: [up + 0.12 * thump(t), la.yaw * 0.6 + noise1(t * 0.05, 3) * 0.03 + 0.06 * Math.sin(t * 0.7) * seg(t, UP, UP + 6) * (1 - seg(t, 110, 120)), 0],
    face: fc,
    shrug: 0.1 + 0.3 * thump(t) + 0.45 * seg(t, UP - 4, UP + 2),
  });
};

// ---------------------------------------------------------------- props
const starGeo = (() => {
  const s = new THREE.Shape();
  for (let i = 0; i <= 10; i++) {
    const a = Math.PI / 2 + (i * Math.PI) / 5;
    const r = i % 2 ? 0.055 : 0.135;
    if (i === 0) s.moveTo(Math.cos(a) * r, Math.sin(a) * r);
    else s.lineTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  const g = new THREE.ExtrudeGeometry(s, { depth: 0.03, bevelEnabled: true, bevelThickness: 0.012, bevelSize: 0.01, bevelSegments: 2 });
  g.translate(0, 0, -0.015);
  return g;
})();
const springy = (t: number) => (t <= 0 ? 0 : 1 - Math.exp(-6 * t) * Math.cos(2 * Math.PI * 1.3 * t));

type Props = { f: number };
const WantedProps: React.FC<{ shot: Shot; props: Props; rig?: RigView }> = ({ shot, props: { f }, rig }) => {
  const head = rig?.head;
  const lit = mat('#FFC93A', { m: 0.7, r: 0.25, e: '#FFB020', ei: 1.8 });
  const dim = mat('#3A3550', { r: 0.6 });
  const stackAt = (i: number) => (head ? v(0.004 * i, 0.088 + i * 0.062, -0.006 * i).applyQuaternion(head.q).add(head.pos) : v(0, 1.8, 0));
  const top = head ? head.pos.clone().add(v(0, 0.5, 0.04)) : v(0, 2.2, 0);
  const toCam = Math.atan2(shot.cam.pos.x - top.x, shot.cam.pos.z - top.z);
  // sirens: off until 66, then red and blue in turn every five frames
  const phase = f >= SIREN ? Math.floor((f - SIREN) / 5) % 2 : -1;
  const ramp = seg(f, SIREN, SIREN + 3) * (1 - 0.6 * seg(f, CARD + 10, CARD + 40));
  const flick = 0.75 + 0.25 * Math.sin(f * 2.1);
  return (
    <>
      {LAND.map((l, i) => {
        if (f < l - DROP) return null;
        const tilt = [0.08, -0.12, 0.16][i];
        if (f >= l) {
          const a = f - l;
          const sq = 1 - 0.22 * Math.exp(-a / 2.5) * Math.cos(a * 0.9);
          const wob = 0.18 * Math.exp(-a / 7) * Math.sin(a * 0.75) * (i % 2 ? 1 : -1) + (f > UP ? 0.05 * Math.sin(f * 0.7 + i) * seg(f, UP, UP + 6) : 0);
          return (
            <OnHead key={i} head={head} at={[0.004 * i, 0.088 + i * 0.062, -0.006 * i]} rot={[-0.1 - 0.04 * i, 0.35 * i, tilt + wob]}>
              <group scale={[1 / Math.sqrt(sq), sq, 1 / Math.sqrt(sq)]}>
                <Cap />
              </group>
            </OnHead>
          );
        }
        const u = (f - (l - DROP)) / DROP;
        const k = u * u;
        const pos = stackAt(i).add(v(0.25 * (1 - k) * (i % 2 ? 1 : -1), 2.4 * (1 - k), 0.15 * (1 - k)));
        return (
          <group key={i} position={pos} rotation={[0.7 * (1 - k), 6 * (1 - k), tilt + 0.5 * (1 - k)]}>
            <Cap />
          </group>
        );
      })}
      {/* the wanted level: three stars over his head, lit one per cap */}
      <group position={top} rotation={[0, toCam, 0]} scale={clamp(f / 6)}>
        {[0, 1, 2].map((i) => {
          const on = f >= LAND[i] + 1;
          const k = on ? springy((f - LAND[i] - 1) / 14) : 1;
          const bob = Math.sin(f * 0.12 + i) * 0.012;
          return (
            <mesh key={i} geometry={starGeo} material={on ? lit : dim} position={[(i - 1) * 0.34, bob + (i === 1 ? 0.05 : 0), 0]} scale={on ? 0.75 + 0.45 * k : 0.85} rotation={[0, 0, on ? (1 - Math.min(1, k)) * 1.2 : 0]} castShadow />
          );
        })}
      </group>
      <pointLight position={[2.4, 1.6, 2.6]} color="#FF2A3A" intensity={phase === 0 ? 38 * ramp * flick : 2 * ramp} distance={12} decay={1.5} />
      <pointLight position={[-2.4, 1.6, 2.6]} color="#2A5CFF" intensity={phase === 1 ? 42 * ramp * flick : 2 * ramp} distance={12} decay={1.5} />
    </>
  );
};

const Set: React.FC<{ f: number }> = () => <NightStreet wallZ={-2.2} lamp={[-1.7, -1.0]} />;

export const wanted: ClipDef<Props> = {
  id: 'joke-wanted-3d',
  set: 'custom',
  Set,
  envAt: [0, 1.5, 1.4],
  remap: makeRemap(),
  character: 'blender',
  camera: {
    keys: {
      az: [[0, 12], [60, 4], [90, -6], [165, -10]],
      y: [[0, 1.15], [62, 1.45], [90, 1.3], [165, 1.25]],
      dist: [[0, 5.3], [14, 4.9], [38, 4.5], [62, 4.0], [74, 4.7], [110, 5.1], [165, 5.4]],
      ty: [[0, 1.28], [62, 1.52], [84, 1.4], [165, 1.4]],
      tx: [[0, 0], [165, 0]],
      tz: [[0, 0], [165, 0]],
      fov: [[0, 36], [165, 36]],
    },
    hits: [[14, 0.5], [38, 0.6], [62, 0.8], [UP, 0.3]],
  },
  state: ({ t, f, cam }: Shot) => ({ body: body(t, cam.az), props: { f } }),
  Props: WantedProps,
  words: [
    { f: 14, text: 'CAP!', x: 790, y: 900, size: 120, rot: 8 },
    { f: 38, text: 'CAP!', x: 290, y: 860, size: 130, rot: -8 },
    { f: 62, text: 'CAP!!', x: 800, y: 820, size: 150, rot: 6 },
  ],
  shorts: true,
  cardLift: 0.12,
  card: { kind: 'ribbon', title: 'WANTED', start: CARD, pts: '3', unit: 'STARS', caption: '3 CAPS = 3 STARS', color: '#2F66E6', dark: '#1C46A8', light: '#D6E2FF' },
  fx: (f) => {
    const land = LAND.reduce((a, l) => a + hit(f, l, 2.2), 0);
    return { bloom: 0.9 + 0.5 * land + 0.25 * seg(f, SIREN, SIREN + 6), aberration: 0.6 * land + 0.25 * seg(f, SIREN, SIREN + 6), exposure: 1.05 + 0.2 * land, sun: 1 };
  },
};
