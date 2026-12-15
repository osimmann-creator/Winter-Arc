import React, { useMemo } from 'react';
import * as THREE from 'three';
import { RigView } from '../blender/rig';
import { E, Key, clamp, lerp, rng, seg } from '../kit/math';
import { ArmPose, blendArm, v } from '../kit/moves';
import { BodySpec, FootSpec, faceTimeline, lookAt, makeRemap } from '../kit/rig';
import { CastView, ClipDef, Shot } from '../kit/stage';
import { ARM, Box, Confetti, Cyl, Sign, bodyOf, camDef, fxHits, pelvisY, ankleY } from '../jokes/kit';
import { Halo, Puff, Puffs, geo, glow, once, picture, plain } from '../jokes/look';
import { makeRun, pumpArms } from './gait';
import { Clouds, Hills, ParkTree, SunnyDay, Track, clouds, grassMat } from './park';

// run-1-3d · Speed Demon. A sunny morning on a blue running track in a park.
// He jogs toward us, easy (0-36), then hits the turbo: ZOOOM! (42) and he's
// flat out, arms pumping, the wind streaking past (44-80). He bursts through
// the finish tape (80), confetti everywhere, plants a foot and skids to a stop
// in a cloud of dust (SKRRT! 84-93), squashes down (93) and springs up with
// both arms in a V (97). Card 100. Same beats, words and footsteps as the
// cartoon run-1.

const TURBO = 42;
const TAPE = 80;
const SKID = 84;
const SQUASH = 93;
const UP = 97;
const CARD = 100;

const BLUE = '#5C7CF0';
const BLUE_D = '#3550B8';
const TRACK = '#3F6FC8';

// footfalls (frames) from sound/cues.py RUN1
const FALLS = [8.0, 15.9, 23.7, 31.2, 38.7, 44.6, 47.6, 50.6, 53.6, 56.6, 59.6, 62.6, 65.6, 68.6, 71.6, 74.6, 78.0, 84.7];
// speed in metres a frame, the cartoon clip's own keys (a jog at 2.3 m/s, a sprint at 9.6)
const SPEED: Key[] = [[0, 0.075], [36, 0.085], [42, 0.3, E.in], [74, 0.32], [84, 0.12, E.out], [98, 0, E.out]];
const Z0 = -10.2;
const run = makeRun({ falls: FALLS, speed: SPEED, from: [0, Z0], yaw: 0, sprint: 0.3, width: 0.1 });
const zAt = (f: number) => run(Math.min(f, 98)).ground.z;
const TAPE_Z = zAt(TAPE) + 0.22;
const STOP_Z = zAt(98);
const POST_X = 3.75;
const TAPE_Y = 1.18;

// ---------------------------------------------------------------- him
const balance: ArmPose = { at: [0.62, 0.42, 0.08], axis: [0, 1, 0.2], pole: [1, -0.4, -0.5], shape: 'open', palm: [0, -0.4, 1] };
const crouch: ArmPose = { at: [0.34, 0.08, 0.34], axis: [0, 1, 0.3], pole: [1, -0.5, -0.4], shape: 'fist' };
const face = faceTimeline(
  [[0, 'focus'], [TURBO - 3, 'grit'], [TURBO + 2, 'strain'], [TAPE - 1, 'pop'], [SKID, 'wow'], [SQUASH - 1, 'grit'], [UP - 1, 'grin'], [112, 'happy'], [122, 'cocky']],
  { blinks: [14, 30, 104, 118] },
);
const blendFoot = (a: FootSpec, b: FootSpec, k: number): FootSpec => ({ at: a.at.clone().lerp(b.at, k), yaw: lerp(a.yaw, b.yaw, k), pitch: lerp(a.pitch, b.pitch, k) });

/** the skid: lead foot (his left) braced out in front, the right trailing, both sliding as he slows */
const skidFeet = (t: number) => {
  const g = run(t).ground;
  const brace = E.out(seg(t, SKID, SKID + 3));
  const together = E.inOut(seg(t, SQUASH - 3, SQUASH + 1));
  const hop = Math.max(0, Math.sin(Math.PI * seg(t, UP - 1, UP + 5))) * 0.1;
  const lz = lerp(0.42 * brace, 0.02, together);
  const rz = lerp(-0.22, -0.02, together);
  const L: FootSpec = { at: v(0.14 + 0.04 * (1 - together), ankleY(0.077 + hop), g.z + lz), yaw: 0.12, pitch: -0.35 * brace * (1 - together) };
  const R: FootSpec = { at: v(-0.15, ankleY(0.077 + hop + 0.02 * (1 - together)), g.z + rz), yaw: -0.18, pitch: 0.4 * (1 - together) };
  return { L, R, g, hop };
};

const him = ({ t, cam }: Shot): BodySpec => {
  const fc = face(t);
  const r = run(t);
  const pace = r.pace;
  let pelvis = r.pelvis.clone();
  let feet = r.feet;
  let torso: [number, number, number] = [0.06 + 0.2 * pace, 0.07 * Math.sin(Math.PI * r.phase) * (0.6 + 0.4 * pace), 0];
  const pump = pumpArms(r.phase, pace);
  let aL = pump.L;
  let aR = pump.R;
  let head: [number, number, number] = [-0.06 - 0.1 * pace, -torso[1] * 0.8, 0];
  let shrug = 0.12;
  if (t >= SKID - 2) {
    const s = skidFeet(t);
    const k = E.inOut(seg(t, SKID - 2, SKID + 2));
    feet = { L: blendFoot(r.feet.L, s.L, k), R: blendFoot(r.feet.R, s.R, k) };
    const sink = 0.1 * E.out(seg(t, SKID, SKID + 4)) * (1 - E.inOut(seg(t, SQUASH - 2, SQUASH + 2)));
    const squash = 0.08 * Math.sin(Math.PI * seg(t, SQUASH - 2, UP));
    const settle = 0.02 * Math.sin(Math.PI * seg(t, UP + 5, UP + 11));
    pelvis = v(0, pelvisY(1.0 - sink - squash - settle + s.hop * 1.6), s.g.z - 0.05 * k);
    pelvis.lerp(r.pelvis, 1 - k);
    // lean back into the skid, then upright, then a little proud lean back with arms up
    const lean = lerp(0.24, -0.2, E.out(seg(t, SKID - 1, SKID + 3)));
    const back = lerp(lean, 0.05, E.inOut(seg(t, SQUASH - 4, SQUASH)));
    torso = [lerp(back, -0.06, E.out(seg(t, UP - 1, UP + 3))), 0.04 * Math.sin(t * 0.2) * seg(t, UP, UP + 8), 0];
    const flail = (side: number): ArmPose => ({ ...balance, at: [balance.at[0], balance.at[1] + 0.06 * Math.sin(t * 1.3 + side), balance.at[2]] });
    const kb = E.out(seg(t, SKID - 1, SKID + 3));
    aL = blendArm(pump.L, flail(0), kb);
    aR = blendArm(pump.R, flail(2), kb);
    const kc = E.inOut(seg(t, SQUASH - 4, SQUASH));
    aL = blendArm(aL, crouch, kc);
    aR = blendArm(aR, crouch, kc);
    const kv = E.back(seg(t, UP - 1, UP + 4));
    aL = blendArm(aL, ARM.cheer, clamp(kv, 0, 1.1));
    aR = blendArm(aR, ARM.cheer, clamp(kv, 0, 1.1));
    const la = lookAt(cam.az, E.inOut(seg(t, UP, UP + 6)));
    head = [lerp(-0.12, -0.08, kv), la.yaw, 0];
    if (t > UP) fc.gaze = la.gaze;
    shrug = lerp(0.12, 0.35, E.out(seg(t, SKID, SKID + 3))) * (1 - kv) + 0.2 * kv;
  }
  return bodyOf({ pelvis, torso, armL: aL, armR: aR, feet, head, face: fc, shrug });
};

// ---------------------------------------------------------------- the finish line
const checkerTex = () =>
  picture('act-checker', 512, 64, (c, w, h) => {
    const n = 32;
    for (let i = 0; i < n; i++)
      for (let j = 0; j < 4; j++) {
        c.fillStyle = (i + j) % 2 ? '#1E2230' : '#FFFFFF';
        c.fillRect((i * w) / n, (j * h) / 4, w / n + 1, h / 4 + 1);
      }
  });
const tapeTex = () =>
  picture('act-tape', 256, 16, (c, w, h) => {
    for (let i = 0; i < 16; i++) {
      c.fillStyle = i % 2 ? '#FFFFFF' : '#E63946';
      c.fillRect((i * w) / 16, 0, w / 16 + 1, h);
    }
  });

/** one half of the tape: from the post to its loose end, as a ribbon of short pieces along a curve */
const TapeHalf: React.FC<{ f: number; side: 1 | -1 }> = ({ f, side }) => {
  const m = once('act-tapeMat', () => new THREE.MeshStandardMaterial({ map: tapeTex(), roughness: 0.6, side: THREE.DoubleSide }));
  const u = seg(f, TAPE, TAPE + 26);
  const post = new THREE.Vector3(side * (POST_X - 0.1), TAPE_Y, TAPE_Z);
  // before the break the halves meet in the middle, pulled a little forward by his chest at the moment it snaps
  const push = f < TAPE ? 0.08 * E.in(seg(f, TAPE - 3, TAPE)) : 0;
  const end = f < TAPE
    ? new THREE.Vector3(0, TAPE_Y, TAPE_Z + push)
    : new THREE.Vector3(side * (0.3 + 1.6 * E.out(u)), lerp(TAPE_Y, 0.35, E.out(u)) + 0.25 * Math.sin(Math.PI * Math.min(1, u * 1.6)), TAPE_Z + 1.4 * Math.sin(Math.PI * Math.min(1, u * 1.2)) * (1 - 0.6 * u));
  const sag = f < TAPE ? 0.02 : 0.35 * E.out(u);
  const mid = post.clone().lerp(end, 0.5).add(new THREE.Vector3(0, -sag, f < TAPE ? push * 0.5 : 0.4 * (1 - u)));
  const curve = new THREE.QuadraticBezierCurve3(post, mid, end);
  const n = 14;
  const pieces = [];
  for (let i = 0; i < n; i++) {
    const a = curve.getPoint(i / n);
    const b = curve.getPoint((i + 1) / n);
    const len = a.distanceTo(b);
    const flutter = f >= TAPE ? 0.6 * Math.sin(f * 0.7 + i * 0.9) * (1 - u) * (i / n) : 0;
    const q = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().lookAt(a, b, new THREE.Vector3(0, 1, 0)));
    q.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), flutter));
    pieces.push(
      // a piece 5 cm tall, its length along local z (lookAt points local -z from a toward b)
      <mesh key={i} position={a.clone().lerp(b, 0.5)} quaternion={q} material={m} castShadow geometry={geo('act-tapePiece', () => new THREE.PlaneGeometry(1, 0.05).rotateY(Math.PI / 2))} scale={[1, 1, len + 0.004]} />,
    );
  }
  return <>{pieces}</>;
};

const Gantry: React.FC<{ f: number }> = ({ f }) => {
  const check = once('act-checkMat', () => new THREE.MeshStandardMaterial({ map: checkerTex(), roughness: 0.6 }));
  const H = 3.05;
  return (
    <group>
      {[-1, 1].map((s) => (
        <group key={s} position={[s * POST_X, 0, TAPE_Z]}>
          <Cyl p={[0, H / 2, 0]} r={0.09} h={H} c="#E8434F" o={{ r: 0.35, m: 0.1 }} />
          <Cyl p={[0, 0.06, 0]} r={0.22} r2={0.26} h={0.12} c="#2A2E3A" />
        </group>
      ))}
      <Box p={[0, H, TAPE_Z]} s={[2 * POST_X + 0.3, 0.16, 0.16]} c="#E8434F" o={{ r: 0.35, m: 0.1 }} />
      <Sign p={[0, H + 0.48, TAPE_Z]} w={4.4} h={0.78} text="FINISH" bg={BLUE} fg="#FFFFFF" depth={0.08} border={null} />
      <mesh position={[0, H - 0.2, TAPE_Z + 0.09]} material={check} geometry={geo('act-checkStrip', () => new THREE.PlaneGeometry(2 * POST_X, 0.26))} />
      <mesh position={[0, H - 0.2, TAPE_Z - 0.09]} rotation={[0, Math.PI, 0]} material={check} geometry={geo('act-checkStrip', () => new THREE.PlaneGeometry(2 * POST_X, 0.26))} />
      {/* the line painted on the track */}
      <mesh position={[0, 0.007, TAPE_Z]} rotation={[-Math.PI / 2, 0, 0]} material={check} receiveShadow geometry={geo('act-finishLine', () => new THREE.PlaneGeometry(6.1, 0.3))} />
      <TapeHalf f={f} side={1} />
      <TapeHalf f={f} side={-1} />
    </group>
  );
};

/** white wind streaks rushing past him while he sprints */
const Streaks: React.FC<{ f: number }> = ({ f }) => {
  const list = useMemo(() => {
    const r = rng(31);
    return Array.from({ length: 26 }, () => ({ x: (r() < 0.5 ? -1 : 1) * (0.45 + r() * 1.1), y: 0.3 + r() * 1.7, o: r() * 4, len: 0.5 + r() * 0.7 }));
  }, []);
  const k = seg(f, TURBO, TURBO + 4) * (1 - seg(f, TAPE - 2, TAPE + 4));
  if (k <= 0) return null;
  const z = zAt(f);
  const m = once('act-streak', () => new THREE.MeshBasicMaterial({ color: '#FFFFFF', transparent: true, opacity: 0.45, depthWrite: false, blending: THREE.AdditiveBlending }));
  return (
    <>
      {list.map((s, i) => {
        const p = (s.o + f * 0.55) % 4;
        const a = Math.sin((Math.PI * p) / 4) * k;
        return (
          <mesh key={i} position={[s.x, s.y, z + 2.2 - p * 1.4]} material={m} scale={[0.012 * a + 0.0001, 0.012 * a + 0.0001, s.len]} geometry={geo('act-streakGeo', () => new THREE.BoxGeometry(1, 1, 1))} />
        );
      })}
    </>
  );
};

const PUFFS: Puff[] = (() => {
  const out: Puff[] = [];
  for (let f0 = SKID; f0 <= SQUASH; f0 += 1.5) {
    const z = run(f0).ground.z;
    const fade = 1 - seg(f0, SKID + 2, SQUASH);
    out.push({ at: v(0.16, 0.06, z + 0.4), f0, dir: v(0.5, 0.35, -0.9), life: 30, size: 0.24, grow: 2.2, alpha: 0.55 * fade + 0.1, n: 5, rise: 0.15, seed: Math.round(f0 * 3) });
    out.push({ at: v(-0.15, 0.06, z - 0.2), f0: f0 + 0.7, dir: v(-0.5, 0.3, -0.8), life: 26, size: 0.2, grow: 2.0, alpha: 0.4 * fade + 0.08, n: 4, rise: 0.12, seed: Math.round(f0 * 7) });
  }
  return out;
})();

type Props = { f: number };
const RunProps: React.FC<{ shot: Shot; props: Props; rig?: RigView; cast?: CastView[] }> = ({ props: { f } }) => (
  <>
    <Gantry f={f} />
    <Streaks f={f} />
    <Puffs f={f} puffs={PUFFS} tint={[1.05, 0.98, 0.9]} />
    {f >= TAPE && <Confetti f={f} f0={TAPE} at={[0, 1.6, TAPE_Z + 0.3]} n={110} spread={1.8} up={3.2} seed={3} />}
    {f >= CARD - 2 && <Confetti f={f} f0={CARD - 2} at={[0, 3.4, STOP_Z - 0.4]} n={90} spread={2.2} up={1.2} seed={8} />}
    {f >= TAPE && f < TAPE + 12 && <Halo p={[0, 1.25, TAPE_Z + 0.2]} s={1.4 + 2.4 * seg(f, TAPE, TAPE + 12)} c="#FFE7A0" i={1.6 * (1 - seg(f, TAPE, TAPE + 12))} id="actTapeFlash" />}
  </>
);

// ---------------------------------------------------------------- the park
const HILLS: [number, number, number, number, string][] = [[-9, -30, 9, 2.6, '#6DBB5E'], [8, -32, 10, 3.0, '#62B055'], [0, -40, 16, 4.2, '#58A24E'], [-18, -36, 10, 3.4, '#5FA953'], [18, -38, 11, 3.2, '#66B358']];
const CLOUDS = clouds(12, 8, -40, 30);
const TREES = (() => {
  const r = rng(4);
  const out: { p: [number, number, number]; s: number; c: string; pine: boolean }[] = [];
  for (let z = -26; z < 16; z += 2.6 + r() * 1.8) {
    for (const side of [-1, 1]) {
      if (r() < 0.25) continue;
      out.push({ p: [side * (7.2 + r() * 4), 0, z + r()], s: 1.1 + r() * 0.8, c: ['#4A9A4E', '#3F8E45', '#57A452'][Math.floor(r() * 3)], pine: r() < 0.3 });
    }
  }
  return out;
})();

/** sponsor boards along the trackside */
const Boards: React.FC = () => {
  const texts = ['WINTER ARC', 'RUN CLUB', 'WINTER ARC', 'GO FAST', 'WINTER ARC', 'NO DAYS OFF'];
  return (
    <>
      {[-1, 1].map((side) =>
        texts.map((t, i) => {
          const z = -14 + i * 4.6 + (side > 0 ? 2.3 : 0);
          return (
            <group key={`${side}${i}`} position={[side * 4.35, 0, z]} rotation={[0, -side * Math.PI / 2, 0]}>
              <Sign p={[0, 0.42, 0]} w={2.6} h={0.62} text={t} bg={i % 2 ? '#FFFFFF' : BLUE} fg={i % 2 ? BLUE_D : '#FFFFFF'} depth={0.05} border={null} />
              <Box p={[-1.1, 0.12, -0.05]} s={[0.05, 0.24, 0.05]} c="#2A2E3A" />
              <Box p={[1.1, 0.12, -0.05]} s={[0.05, 0.24, 0.05]} c="#2A2E3A" />
            </group>
          );
        }),
      )}
    </>
  );
};

/** a strip of small triangular flags on a line, strung between two points */
const Bunting: React.FC<{ a: [number, number, number]; b: [number, number, number]; f: number; seed?: number }> = ({ a, b, f, seed = 1 }) => {
  const cols = ['#5C7CF0', '#FFD064', '#EE5982', '#45B87A', '#FFFFFF'];
  const n = 18;
  const A = new THREE.Vector3(...a);
  const B = new THREE.Vector3(...b);
  const flag = geo('act-flag', () => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([-0.11, 0, 0, 0.11, 0, 0, 0, -0.24, 0], 3));
    g.computeVertexNormals();
    return g;
  });
  return (
    <>
      {Array.from({ length: n }, (_, i) => {
        const u = (i + 0.5) / n;
        const p = A.clone().lerp(B, u);
        p.y -= 0.45 * Math.sin(Math.PI * u);
        const yaw = Math.atan2(B.x - A.x, B.z - A.z) + Math.PI / 2;
        return <mesh key={i} position={p} rotation={[0.25 * Math.sin(f * 0.15 + i + seed), yaw, 0]} geometry={flag} material={plain(cols[(i + seed) % cols.length], { roughness: 0.6, side: THREE.DoubleSide })} castShadow />;
      })}
    </>
  );
};

const Set: React.FC<{ f: number }> = ({ f }) => (
  <>
    <SunnyDay span={15} sun={[5, 10, 7]} sunI={2.9} fog={['#CFE8F6', 22, 62]} />
    <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.01, -10]} material={grassMat(26)} receiveShadow geometry={geo('act-runGround', () => new THREE.PlaneGeometry(90, 90))} />
    <Hills hills={HILLS} />
    <Clouds f={f} list={CLOUDS} />
    <Track z0={-30} z1={24} width={6.1} lanes={5} color={TRACK} />
    {/* lane numbers before the line */}
    {[-2, -1, 0, 1, 2].map((i) => (
      <Sign key={i} p={[i * 1.22, 0.008, TAPE_Z - 1.2]} rot={[-Math.PI / 2, 0, 0]} w={0.5} h={0.5} text={`${3 - i}`} bg={TRACK} fg="#FFFFFF" depth={0.002} border={null} />
    ))}
    {TREES.map((tr, i) => (
      <ParkTree key={i} p={tr.p} s={tr.s} c={tr.c} pine={tr.pine} />
    ))}
    <Boards />
    <Bunting a={[-POST_X, 3.0, TAPE_Z]} b={[-7.5, 2.8, TAPE_Z - 5]} f={f} seed={1} />
    <Bunting a={[POST_X, 3.0, TAPE_Z]} b={[7.5, 2.8, TAPE_Z - 5]} f={f} seed={3} />
    {/* a little grandstand off to the left past the line */}
    <group position={[-6.2, 0, TAPE_Z + 3.2]} rotation={[0, Math.PI / 2, 0]}>
      {[0, 1, 2].map((i) => (
        <Box key={i} p={[0, 0.25 + i * 0.4, -i * 0.55]} s={[5, 0.5 + i * 0.0, 0.55]} c={i % 2 ? '#D9DDE6' : '#C3C9D6'} r={0.02} />
      ))}
      <Box p={[0, 1.6, -1.6]} s={[5.2, 0.06, 0.06]} c="#9AA0AC" />
    </group>
    {/* soft sun glow low in the sky */}
    <mesh position={[18, 16, -48]} material={glow('#FFF2C8', 2.2)} geometry={geo('act-sunDisc', () => new THREE.CircleGeometry(1.6, 32))} />
    <Halo p={[18, 16, -47.5]} s={14} c="#FFE9B0" i={0.5} id="actSunHalo" />
  </>
);

// the camera stays in front of him, off to his left, and lets the finish posts pass beside it
const TZ: [number, number][] = [0, 12, 24, 36, 44, 52, 60, 68, 76, 84, 92, 100, 135].map((f) => [f, zAt(f) + 0.15]);

export const run1: ClipDef<Props> = {
  id: 'run-1-3d',
  set: 'custom',
  Set,
  envAt: [0, 1.4, 2],
  remap: makeRemap(),
  character: 'blender',
  camera: camDef(
    {
      az: [[0, 46], [36, 42], [50, 34], [70, 30], [82, 24], [96, 14], [135, 10]],
      y: [[0, 1.6], [60, 1.65], [84, 1.5], [100, 1.5], [135, 1.55]],
      dist: [[0, 4.3], [36, 4.5], [48, 5.4], [78, 5.0], [90, 4.3], [104, 4.7], [135, 5.0]],
      ty: [[0, 1.05], [84, 1.0], [100, 1.12], [135, 1.12]],
      tx: [[0, 0], [135, 0]],
      tz: TZ,
      fov: [[0, 38], [135, 38]],
    },
    [[TAPE, 0.5], [SKID, 0.25]],
    [TAPE],
  ),
  state: (shot: Shot) => ({ body: him(shot), props: { f: shot.f } }),
  Props: RunProps as React.FC<{ shot: Shot; props: Props; rig?: RigView; cast?: CastView[] }>,
  words: [
    { f: TURBO, text: 'ZOOOM!', x: 300, y: 760, size: 170, rot: -12, color: '#FFD064', dur: 30 },
    { f: SKID, text: 'SKRRT!', x: 720, y: 1440, size: 130, rot: 8, dur: 20 },
  ],
  shorts: true,
  card: { kind: 'ribbon', title: 'SPEED DEMON', start: CARD, color: BLUE, dark: BLUE_D, pts: '+1.5' },
  fx: fxHits([[TAPE, 0.5], [SKID, 0.25]], { bloom: 0.75 }),
};
