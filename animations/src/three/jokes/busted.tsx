import React from 'react';
import * as THREE from 'three';
import { RigView } from '../blender/rig';
import { E, noise1, seg } from '../kit/math';
import { armTrack, v } from '../kit/moves';
import { faceTimeline, lookAt, makeRemap } from '../kit/rig';
import { ClipDef, Shot } from '../kit/stage';
import { ARM, Box, Car, INK, Sign, bodyOf, camDef, fxHits, mat, pelvisY, stance } from './kit';
import { NightStreet } from './sets';

// joke-busted-3d · Busted, on a night street outside the donut shop. He is
// grinning at his phone when a siren starts (6); a squad car slides in from
// the left (12-32, SKRRT 26) and stops beside him. Hands up (36), the phone
// flies out of his hand and lands on the pavement (~66). BUSTED slams on at
// 51. Card at 120.

const SKID = 26;
const UP = 36;
const STAMP = 51;
const CARD = 120;
const Z = -0.2;

const armR = armTrack([[0, ARM.phone], [UP - 3, ARM.surrender, 4]]);
const armL = armTrack([[0, ARM.hang], [UP - 2, ARM.surrender, 5]]);
const face = faceTimeline([[0, 'cocky'], [8, 'smile'], [22, 'wow'], [30, 'panic'], [STAMP, 'wince'], [70, 'panic'], [100, 'wince']], { blinks: [16, 84] });

const body = (t: number, camAz: number) => {
  const startle = t >= UP ? Math.exp(-(t - UP) / 5) * Math.sin((t - UP) * 0.8) : 0;
  const pelvis = v(0, pelvisY(1.02) + 0.015 * startle + Math.sin(t * 0.25) * 0.003, Z);
  const look = seg(t, 24, 32);
  const la = lookAt(camAz, 1);
  const fc = face(t);
  fc.gaze = look > 0.5 && t < 44 ? [-0.3, 0.05] : t < 24 ? [0.05, -0.3] : la.gaze;
  return bodyOf({
    pelvis,
    torso: [0.04 - 0.06 * seg(t, UP - 2, UP + 3), 0.12 - 0.3 * look + 0.18 * seg(t, 44, 56), 0],
    armL: armL(t),
    armR: armR(t),
    feet: stance(0, Z, 0.05, 0.19),
    head: [0.36 * (1 - look) + 0.04 * startle, -0.45 * look * (1 - seg(t, 44, 56)) + la.yaw * 0.5 * seg(t, 44, 56) + noise1(t * 0.05, 2) * 0.03, 0],
    face: fc,
    shrug: 0.1 + 0.4 * seg(t, UP - 2, UP + 2),
  });
};

// the squad car: in from the left, a skid at 26, a rock on its springs when it stops
const carX = (f: number) => (f < 12 ? -9 : f < 32 ? -9 + 7.25 * E.out(seg(f, 12, 32)) : -1.75 + 0.03 * Math.exp(-(f - 32) / 5) * Math.sin((f - 32) * 1.1));
const carYaw = (f: number) => 0.32 * Math.sin(Math.PI * seg(f, 20, 34)) * (1 - seg(f, 30, 36));

type Props = { f: number };
const BustedProps: React.FC<{ shot: Shot; props: Props; rig?: RigView }> = ({ props: { f }, rig }) => {
  // the phone: in his hand, then thrown up from where his hand was at 36, landing on the pavement and settling
  const hand = rig?.sockets.R;
  const start = rig?.samples.get(UP)?.R ?? hand;
  let phone: { pos: THREE.Vector3; rot: [number, number, number] | null; q: THREE.Quaternion | null } | null = hand ? { pos: hand.pos.clone(), rot: null, q: hand.q } : null;
  if (start && f >= UP) {
    const y0 = start.pos.y;
    const land = (3.2 + Math.sqrt(3.2 * 3.2 + 2 * 9.8 * (y0 - 0.008))) / 9.8;
    const a = (f - UP) / 30;
    const fly = Math.min(a, land);
    const after = Math.max(0, a - land);
    const y = a < land ? y0 + 3.2 * a - 4.9 * a * a : 0.008 + 0.06 * Math.abs(Math.sin(after * 16)) * Math.exp(-after * 10);
    const spin = fly * 16;
    phone = { pos: v(start.pos.x + 0.5 * fly + 0.05 * (1 - Math.exp(-after * 6)), y, start.pos.z + 0.55 * fly), rot: a < land ? [spin, spin * 0.6, 0.3] : [-Math.PI / 2, 0.4, 0], q: null };
  }
  const x = carX(f);
  return (
    <>
      {phone && (
        <group position={phone.pos} quaternion={phone.q ?? undefined} rotation={phone.rot ?? undefined}>
          <Box s={[0.075, 0.15, 0.014]} c="#1E1C24" r={0.008} />
          <mesh position={[0, 0, 0.0075]} material={mat('#9AD0FF', { e: '#6AB8FF', ei: f < UP ? 1.6 : 0.4 })}>
            <planeGeometry args={[0.064, 0.13]} />
          </mesh>
        </group>
      )}
      <group position={[x, -0.14, 1.3]} rotation={[0, carYaw(f), 0]}>
        <Car police label="PTS|POLICE" f={f} spin={(x + 9) / 0.21} />
      </group>
    </>
  );
};

const Set: React.FC<{ f: number }> = () => (
  <NightStreet wallZ={-3.8} lamp={[1.6, -2.4]} colors={['#6A3A4E', '#7E3B36', '#58405E', '#8A4A3A']}>
    {/* the donut shop behind him: striped awning, sign and the big donut */}
    <group position={[-0.2, 0, -3.65]}>
      <Box p={[0, 1.15, -0.02]} s={[2.6, 2.3, 0.06]} c="#F7C6D9" r={0.02} />
      <Box p={[0, 1.0, 0.02]} s={[1.9, 1.3, 0.04]} c="#FFE7B8" r={0.02} o={{ e: '#FFD38A', ei: 0.8 }} shadow={false} />
      {Array.from({ length: 7 }, (_, i) => (
        <Box key={i} p={[-1.17 + i * 0.39, 2.12, 0.28]} s={[0.39, 0.06, 0.62]} c={i % 2 ? '#FFFFFF' : '#EE5982'} r={0.01} rot={[0.45, 0, 0]} />
      ))}
      <Sign p={[0, 2.62, 0.08]} w={1.6} h={0.5} text="DONUTS" bg="#EE5982" fg="#FFF6E8" glow={0.9} radius={40} />
      <mesh position={[0.95, 3.25, 0.1]} castShadow material={mat('#E9B36A', { r: 0.7 })}>
        <torusGeometry args={[0.32, 0.15, 16, 36]} />
      </mesh>
      <mesh position={[0.95, 3.25, 0.16]} material={mat('#FF8FB8', { r: 0.4 })}>
        <torusGeometry args={[0.32, 0.11, 12, 36]} />
      </mesh>
    </group>
    <Box p={[2.3, 0.45, -1.1]} s={[0.5, 0.9, 0.5]} c="#2F5A4A" r={0.06} />
    <Box p={[2.3, 0.93, -1.1]} s={[0.56, 0.08, 0.56]} c={INK} r={0.03} />
  </NightStreet>
);

export const busted: ClipDef<Props> = {
  id: 'joke-busted-3d',
  set: 'custom',
  Set,
  envAt: [0, 1.5, 1.2],
  remap: makeRemap(),
  character: 'blender',
  rigSamples: [UP],
  camera: camDef(
    {
      az: [[0, 12], [14, 6], [32, -10], [STAMP, -6], [90, 4], [165, 8]],
      y: [[0, 1.4], [32, 1.25], [STAMP, 1.35], [165, 1.3]],
      dist: [[0, 4.3], [14, 4.8], [32, 6.0], [STAMP, 5.3], [90, 5.6], [165, 5.9]],
      ty: [[0, 1.4], [32, 1.1], [STAMP, 1.25], [165, 1.25]],
      tx: [[0, 0], [14, -0.2], [32, -0.6], [STAMP, -0.45], [165, -0.4]],
      tz: [[0, Z], [32, 0.3], [165, 0.3]],
    },
    [[SKID, 0.8], [UP, 0.3], [STAMP, 1.0]],
    [STAMP],
  ),
  state: ({ t, f, cam }: Shot) => ({ body: body(t, cam.az), props: { f } }),
  Props: BustedProps,
  words: [
    { f: SKID, text: 'SKRRT!', x: 330, y: 1760, size: 140, rot: -10 },
    { f: STAMP, text: 'BUSTED', x: 540, y: 1540, size: 270, rot: -7, color: '#FF3B46', dur: 68 },
  ],
  shorts: true,
  cardLift: 0.12,
  card: { kind: 'ribbon', title: 'BUSTED', start: CARD, pts: '0', unit: 'PTS', caption: 'POST VOIDED', color: '#C9242E', dark: '#8C1720', light: '#FFD3D6' },
  fx: fxHits([[SKID, 0.8], [STAMP, 1.4]]),
};
