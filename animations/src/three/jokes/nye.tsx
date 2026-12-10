import React from 'react';
import { RigView } from '../blender/rig';
import { E, seg } from '../kit/math';
import { ArmPose, V3, armTrack, v } from '../kit/moves';
import { faceTimeline, lookAt, makeRemap } from '../kit/rig';
import { ClipDef, Shot } from '../kit/stage';
import { ARM, Box, Confetti, Firework, Sign, Sky, bodyOf, camDef, fxHits, mat, pelvisY, stance } from './kit';
import { Cone, FONTS, Slab, WetGround, asphalt, brick, neonTex, once, picture, plain, stucco, surface } from './look';
import * as THREE from 'three';

// joke-nye-3d · New Year's Eve. A giant gold kettlebell hangs on the tower
// over the city. He counts down with it, 3 (8), 2 (28), 1 (48); it drops
// (60-72) and THUDs into the street behind him, cracking it; confetti (74)
// and fireworks (80/88/96/104) while he cheers. Card at 120.

const COUNT = [8, 28, 48];
const DROP = 60;
const THUD = 72;
const FIRE = [80, 88, 96, 104];
const CARD = 120;
const TOWER: [number, number] = [1.6, -7.5];
const TOP_Y = 10.2;
const LAND: [number, number, number] = [1.15, 0.55, -1.9];

const ballAt = (f: number) => {
  const k = E.in(seg(f, DROP, THUD));
  return v(TOWER[0] + (LAND[0] - TOWER[0]) * k, TOP_Y + (LAND[1] - TOP_Y) * k, TOWER[1] + (LAND[2] - TOWER[1]) * k);
};
const one: ArmPose = { ...ARM.pointUp, at: [0.4, 1.15, 0.2] };
const armL = armTrack([[0, ARM.hang], [COUNT[0] - 3, one, 4], [16, ARM.hang, 5], [COUNT[1] - 3, one, 4], [36, ARM.hang, 5], [COUNT[2] - 3, one, 4], [56, ARM.hang, 5], [THUD, ARM.wide, 2], [80, ARM.cheer, 5]]);
const armR = armTrack([[0, ARM.hang], [THUD, ARM.wide, 2], [81, ARM.cheer, 5]]);
const face = faceTimeline([[0, 'smile'], [COUNT[0], 'grin'], [20, 'smile'], [COUNT[1], 'grin'], [40, 'smile'], [COUNT[2], 'grin'], [DROP, 'wow'], [THUD, 'pop'], [75, 'panic'], [80, 'grin'], [100, 'happy'], [110, 'grin']], { blinks: [22, 54, 96] });

const body = (t: number, camAz: number) => {
  const jump = Math.sin(Math.PI * seg(t, THUD, THUD + 9)) * 0.12;
  const cheer = t > 80 ? Math.abs(Math.sin((t - 80) * 0.25)) * 0.05 : 0;
  const la = lookAt(camAz, 1);
  const fc = face(t);
  const up = t < DROP + 4 ? 1 : 1 - seg(t, DROP + 4, THUD);
  fc.gaze = up > 0.5 ? [0.25, 0.4] : la.gaze;
  return bodyOf({
    pelvis: v(-0.25, pelvisY(1.02 + jump + cheer), 0.1),
    torso: [-0.06 - 0.08 * jump, 0.3 * up, 0],
    armL: armL(t),
    armR: armR(t),
    feet: stance(-0.25, 0.1, 0.1, 0.2, jump * 0.6),
    head: [-0.45 * up + (t > THUD - 1 && t < THUD + 6 ? 0.1 : 0), 0.35 * up + la.yaw * 0.5 * (1 - up), 0],
    face: fc,
    shrug: 0.12 + 0.4 * seg(t, THUD, THUD + 2) * (1 - seg(t, 78, 82)),
  });
};

type Props = { f: number };
const NyeProps: React.FC<{ shot: Shot; props: Props; rig?: RigView }> = ({ props: { f } }) => {
  const b = ballAt(f);
  const gold = mat('#F5C84A', { m: 0.95, r: 0.22, e: '#8A5A08', ei: 0.5 });
  const facet = once('goldFacet', () => new THREE.MeshStandardMaterial({ color: '#F7C850', metalness: 1, roughness: 0.12, flatShading: true, emissive: '#6A4006', emissiveIntensity: 0.35, envMapIntensity: 1.6 }));
  const crack = f >= THUD;
  return (
    <>
      <group position={b} rotation={[0, 0, f >= DROP && f < THUD ? (f - DROP) * 0.05 : 0]}>
        <mesh material={facet} castShadow>
          <icosahedronGeometry args={[0.55, 3]} />
        </mesh>
        <mesh position={[0, 0.55, 0]} material={gold} castShadow>
          <torusGeometry args={[0.32, 0.09, 14, 36, Math.PI]} />
        </mesh>
        <Box p={[0, 0.5, 0]} s={[0.82, 0.12, 0.2]} c="#F5C84A" r={0.05} o={{ m: 0.95, r: 0.22 }} />
        <Sign p={[0, -0.02, 0.56]} w={0.62} h={0.3} text="2027" bg="#2B1E46" fg="#FFD064" glow={0.8} radius={40} depth={0.02} />
        <pointLight position={[0, 0, 1.2]} color="#FFC860" intensity={f < THUD ? 8 : 3} distance={6} />
      </group>
      {crack && (
        <mesh position={[LAND[0], 0.008, LAND[2]]} rotation={[-Math.PI / 2, 0, 0.4]} material={once('crackMat', () => new THREE.MeshStandardMaterial({ map: crackTex(), transparent: true, depthWrite: false, roughness: 0.9 }))} renderOrder={2}>
          <planeGeometry args={[2.6, 2.6]} />
        </mesh>
      )}
      <Confetti f={f} f0={74} at={[LAND[0] - 0.4, 0.8, LAND[2] + 0.6]} up={4.2} spread={1.8} seed={4} />
      {FIRE.map((f0, i) => (
        <Firework key={f0} f={f} f0={f0} at={[[-2.2, 7.5, -10], [2.6, 8.4, -11], [0.2, 9.4, -12], [-3.4, 8.8, -9]][i] as [number, number, number]} color={([[3, 0.8, 1.8], [3, 2.2, 0.6], [0.7, 2.4, 3], [0.9, 3, 1.2]] as [number, number, number][])[i]} seed={i + 3} r={1.8} />
      ))}
    </>
  );
};

// ---------------------------------------------------------------- the set: a square of billboards at midnight
const billboard = (key: string, a: string, b: string, lines: [string, number, string][]) =>
  picture(`bb|${key}`, 512, 384, (c, w, h, r) => {
    const g = c.createLinearGradient(0, 0, w, h);
    g.addColorStop(0, a);
    g.addColorStop(1, b);
    c.fillStyle = g;
    c.fillRect(0, 0, w, h);
    for (let i = 0; i < 18; i++) {
      c.fillStyle = `rgba(255,255,255,${0.04 + r() * 0.06})`;
      c.beginPath();
      c.arc(r() * w, r() * h, 20 + r() * 90, 0, 6.28);
      c.fill();
    }
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    lines.forEach(([t, size, col], i) => {
      c.font = `${size}px ${FONTS.title}`;
      c.fillStyle = col;
      c.fillText(t, w / 2, h * ((i + 1) / (lines.length + 1)));
    });
    // LED dot grid
    c.fillStyle = 'rgba(0,0,0,0.18)';
    for (let y = 0; y < h; y += 4) c.fillRect(0, y, w, 1);
  });
const BOARDS: { p: V3; s: [number, number]; ry: number; key: string; a: string; b: string; lines: [string, number, string][] }[] = [
  { p: [TOWER[0], 2.6, TOWER[1] + 0.82], s: [2.4, 1.6], ry: 0, key: 'arc', a: '#2A1A7A', b: '#E0337E', lines: [['WINTER ARC', 74, '#FFFFFF'], ['NO DAYS OFF', 48, '#FFE27A']] },
  { p: [TOWER[0], 4.6, TOWER[1] + 0.82], s: [2.4, 1.6], ry: 0, key: 'protein', a: '#E85A1A', b: '#F5C02A', lines: [['PROTEIN', 92, '#1A1030'], ['DOUBLE SCOOP', 44, '#FFFFFF']] },
  { p: [TOWER[0], 6.6, TOWER[1] + 0.82], s: [2.4, 1.6], ry: 0, key: 'hny', a: '#0A6AD0', b: '#22D3C5', lines: [['HAPPY', 70, '#FFFFFF'], ['NEW YEAR', 70, '#FFFFFF']] },
  { p: [-2.6, 3.4, -4.25], s: [3.0, 2.0], ry: 0.25, key: 'gains', a: '#7A1AC0', b: '#FF4FA8', lines: [['GAINS', 120, '#FFFFFF'], ['SEASON', 64, '#FFE27A']] },
  { p: [-2.9, 6.2, -4.6], s: [3.0, 2.0], ry: 0.25, key: 'streak', a: '#12A05A', b: '#B8F03A', lines: [['365 DAY', 80, '#0A2A12'], ['STREAK', 80, '#FFFFFF']] },
  { p: [4.6, 3.6, -5.2], s: [2.8, 1.9], ry: -0.35, key: 'cardio', a: '#D0202E', b: '#FF8A3A', lines: [['LEG DAY', 96, '#FFFFFF'], ['EVERY DAY', 52, '#FFF1B0']] },
  { p: [4.9, 6.4, -5.5], s: [2.8, 1.9], ry: -0.35, key: '2027b', a: '#101030', b: '#3A2A90', lines: [['2027', 150, '#FFD064']] },
];
const crackTex = () =>
  picture('crack', 512, 512, (c, w, h, r) => {
    const g = c.createRadialGradient(w / 2, h / 2, 10, w / 2, h / 2, w / 2);
    g.addColorStop(0, 'rgba(8,6,10,0.95)');
    g.addColorStop(0.35, 'rgba(10,8,12,0.55)');
    g.addColorStop(1, 'rgba(10,8,12,0)');
    c.fillStyle = g;
    c.fillRect(0, 0, w, h);
    c.strokeStyle = 'rgba(5,4,8,0.95)';
    c.lineCap = 'round';
    for (let i = 0; i < 16; i++) {
      let x = w / 2;
      let y = h / 2;
      let a = (i / 16) * 6.28 + r() * 0.3;
      c.lineWidth = 7;
      c.beginPath();
      c.moveTo(x, y);
      for (let s = 0; s < 12; s++) {
        a += (r() - 0.5) * 0.7;
        x += Math.cos(a) * 18;
        y += Math.sin(a) * 18;
        c.lineWidth = Math.max(1, 7 - s * 0.55);
        c.lineTo(x, y);
      }
      c.stroke();
    }
  });

const Set: React.FC<{ f: number }> = ({ f }) => {
  const tower = surface('towerGlass', stucco('#1C1C30', 33), { bumpScale: 0.3, roughness: 0.35, metalness: 0.4 });
  const block = surface('blockDark', brick({ h: 240, s: 10, l: 16, mortar: '#20202A', seed: 15, soot: 0.1 }), { bumpScale: 0.8 });
  const sweep = (k: number) => Math.sin(f * 0.035 + k * 2.1);
  return (
    <>
      <color attach="background" args={['#05040E']} />
      <fogExp2 attach="fog" args={['#120E26', 0.03]} />
      <Sky top="#04030C" mid="#1A1240" low="#3A1E5A" stars={120} />
      {/* ---- light: a warm stage light on him, the billboards' colours, a cool rim from behind */}
      <spotLight position={[-3.2, 4.2, 4.2]} target-position={[-0.2, 1.0, 0]} angle={0.42} penumbra={0.6} color="#FFD2A0" intensity={85} distance={0} decay={2} castShadow shadow-mapSize={[2048, 2048]} shadow-bias={-0.0006} shadow-radius={3} />
      <pointLight position={[-2.4, 3.0, -2.8]} color="#FF4FA8" intensity={14} distance={0} decay={2} />
      <pointLight position={[4.0, 3.2, -3.6]} color="#FF7A3A" intensity={12} distance={0} decay={2} />
      <pointLight position={[TOWER[0], 4.0, TOWER[1] + 3.2]} color="#7A8CFF" intensity={18} distance={0} decay={2} />
      <directionalLight position={[2, 5, -8]} color="#8EA0FF" intensity={0.9} />
      <hemisphereLight args={['#2A2060', '#0A0814', 0.4]} />
      <WetGround maps={asphalt({ seed: 6, puddles: 10, base: '#26262C' })} tile={3} y={0} size={[30, 26]} at={[0, -2]} strength={1.15} bumpScale={0.7} color="#A8A8B8" res={0.5} />
      {/* the countdown tower: dark glass, stacked screens, the mast */}
      <group>
        <Slab p={[TOWER[0], 5.0, TOWER[1]]} s={[2.6, 10, 1.6]} m={tower} tile={2} />
        <Slab p={[TOWER[0], 9.6, TOWER[1] + 0.82]} s={[2.0, 0.7, 0.06]} m={plain('#0A0A12')} />
        <mesh position={[TOWER[0], 9.6, TOWER[1] + 0.86]} material={once('led2027', () => new THREE.MeshBasicMaterial({ map: neonTex('2027', '#FFC24A', { w: 768, h: 260, font: 'title' }), color: new THREE.Color(2.4, 2.2, 2), transparent: true, depthWrite: false }))}>
          <planeGeometry args={[1.9, 0.64]} />
        </mesh>
        <mesh position={[TOWER[0], 10.6, TOWER[1]]} material={plain('#C8CCD8', { metalness: 0.9, roughness: 0.25 })}>
          <cylinderGeometry args={[0.05, 0.07, 1.4, 12]} />
        </mesh>
      </group>
      {/* side blocks */}
      <Slab p={[-3.6, 5, -5.2]} s={[3.6, 10, 1.6]} m={block} tile={1.7} />
      <Slab p={[5.6, 5, -6.0]} s={[3.6, 10, 1.6]} m={block} tile={1.7} />
      {BOARDS.map((b) => (
        <group key={b.key} position={b.p} rotation={[0, b.ry, 0]}>
          <Slab p={[0, 0, -0.04]} s={[b.s[0] + 0.12, b.s[1] + 0.12, 0.06]} m={plain('#101018', { metalness: 0.6, roughness: 0.4 })} rot={[0, 0, 0]} />
          <mesh material={once(`bb|${b.key}`, () => new THREE.MeshBasicMaterial({ map: billboard(b.key, b.a, b.b, b.lines), color: new THREE.Color(1.5, 1.5, 1.5) }))}>
            <planeGeometry args={b.s} />
          </mesh>
        </group>
      ))}
      {/* searchlights sweeping the sky */}
      {[-6, 7].map((x, k) => (
        <Cone key={x} from={[x, 0.5, -12]} to={[x + 8 * sweep(k), 26, -16]} r={2.2} r0={0.25} color="#B8C8FF" k={0.12} />
      ))}
      {/* barriers along the square */}
      {[-2.7, 2.9].map((x, i) => (
        <group key={x} position={[x, 0, -2.9 - i * 0.2]} rotation={[0, i ? -0.2 : 0.2, 0]}>
          <Slab p={[0, 0.72, 0]} s={[1.8, 0.22, 0.06]} m={once('barrier', () => new THREE.MeshStandardMaterial({ map: picture('policeLine', 512, 64, (c, w, h) => { c.fillStyle = '#2348A8'; c.fillRect(0, 0, w, h); c.fillStyle = '#FFFFFF'; c.font = `44px ${FONTS.title}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('POLICE LINE  DO NOT CROSS', w / 2, h / 2 + 2); }), roughness: 0.6 }))} rot={[0, 0, 0]} />
          {[-0.75, 0.75].map((dx) => (
            <group key={dx}>
              <Slab p={[dx, 0.42, 0.14]} s={[0.06, 0.86, 0.06]} m={plain('#2348A8')} rot={[0.32, 0, 0]} />
              <Slab p={[dx, 0.42, -0.14]} s={[0.06, 0.86, 0.06]} m={plain('#2348A8')} rot={[-0.32, 0, 0]} />
            </group>
          ))}
        </group>
      ))}
    </>
  );
};

export const nye: ClipDef<Props> = {
  id: 'joke-nye-3d',
  set: 'custom',
  Set,
  envAt: [0, 1.5, 1.4],
  remap: makeRemap(),
  character: 'blender',
  camera: camDef(
    {
      az: [[0, -14], [DROP, -10], [THUD, -6], [165, 4]],
      y: [[0, 0.7], [DROP, 0.75], [THUD, 1.1], [165, 1.15]],
      dist: [[0, 5.0], [DROP, 5.4], [THUD, 5.8], [100, 6.2], [165, 6.4]],
      ty: [[0, 3.3], [DROP, 3.6], [THUD - 2, 1.6], [THUD, 1.4], [80, 2.4], [110, 2.6], [165, 2.5]],
      tx: [[0, 0.1], [DROP, 0.2], [THUD, 0.4], [165, 0.2]],
      tz: [[0, -2.2], [DROP, -2.4], [THUD, -0.8], [165, -1.2]],
      fov: [[0, 46], [165, 46]],
    },
    [[THUD, 1.6], [74, 0.3]],
    [THUD],
  ),
  state: ({ t, f, cam }: Shot) => ({ body: body(t, cam.az), props: { f } }),
  Props: NyeProps,
  bursts: [{ burst: { t0: THUD, n: 80, speed: 2.4, up: 0.2, drag: 3, life: 26, size: 0.1, grow: 3, alpha: 0.4, floor: true, tint: [1.2, 1.15, 1.3] }, at: () => [v(LAND[0], 0.05, LAND[2])] }],
  words: [
    { f: COUNT[0], text: '3', x: 760, y: 1050, size: 260, rot: 6, color: '#FFD064' },
    { f: COUNT[1], text: '2', x: 300, y: 1000, size: 280, rot: -6, color: '#FFD064' },
    { f: COUNT[2], text: '1', x: 760, y: 950, size: 300, rot: 6, color: '#FFD064' },
    { f: THUD, text: 'THUD!!', x: 540, y: 1250, size: 230, rot: -5 },
  ],
  shorts: true,
  cardLift: 0.1,
  card: { kind: 'ribbon', title: 'HAPPY NEW YEAR', start: CARD, pts: '2027', unit: '', caption: 'NEW YEAR. SAME GOALS.', color: '#7254DC', dark: '#4F35B0', light: '#E2D9FF' },
  fx: fxHits([[THUD, 1.4], ...FIRE.map((x) => [x, 0.35] as [number, number])], { bloom: 1.05 }),
};
