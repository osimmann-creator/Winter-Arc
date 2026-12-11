import React, { useMemo } from 'react';
import * as THREE from 'three';
import { RigView } from '../blender/rig';
import { E, rng, seg } from '../kit/math';
import { ArmPose, armTrack, v } from '../kit/moves';
import { BodySpec, FootSpec, faceTimeline, makeRemap } from '../kit/rig';
import { CastView, ClipDef, Shot } from '../kit/stage';
import { ARM, Box, Sign, bodyOf, camDef, footAt, fxHits, pelvisY, placer, sitAt, stance } from './kit';
import { Cone, FONTS, Halo, Puff, Puffs, geo, once, picture, plain } from './look';

// joke-mma-3d · MMA Guy. An empty octagon under the arena lights: Amaan,
// gloves on, bouncing (I DO MMA 4). A jab-cross into thin air (HIYAAA 26).
// He goes for the spinning back kick (SPIN 50, WHOOSH?), spins one turn too
// many, and goes down flat on his backside (THUD. 66). Lies there. Gets up
// (88), points right at us (I'M BETTER THAN ALL OF U 100). Paper cups fly in
// from the crowd. Card 122.

const PUNCH = 26;
const SPIN0 = 44;
const SPIN = 50;
const FALL0 = 58;
const FALL = 66;
const UP = 88;
const POINT = 100;
const BOO = 103;
const CARD = 122;

const RED = '#D9434A';
const R_CAGE = 3.4;

// ---------------------------------------------------------------- poses (left-arm space)
const guard: ArmPose = { at: [0.14, 0.6, 0.3], axis: [0, 1, 0], pole: [1, -0.7, -0.1], shape: 'fist', palm: [-1, 0, 0.3] };
const guardLow: ArmPose = { at: [0.2, 0.46, 0.28], axis: [0, 1, 0], pole: [1, -0.7, -0.1], shape: 'fist', palm: [-1, 0, 0.3] };
const jab: ArmPose = { at: [0.06, 0.62, 0.8], axis: [0, 0, 1], pole: [1, -0.4, 0], shape: 'fist', palm: [0, -1, 0] };
const tuck: ArmPose = { at: [0.12, 0.48, 0.16], axis: [0, 1, 0], pole: [1, -0.6, -0.3], shape: 'fist' };
const propped: ArmPose = { at: [0.36, -0.36, -0.32], axis: [0, -1, 0], pole: [1, 0.2, -0.5], shape: 'open', palm: [0, -1, 0] };
const flail: ArmPose = { ...ARM.wide, at: [0.78, 0.7, 0.1] };

const armL = armTrack([[0, guard], [PUNCH - 2, guard, 2], [PUNCH, jab, 2], [PUNCH + 3, guard, 3], [SPIN0, tuck, 4], [FALL0, flail, 3], [FALL + 1, propped, 3], [UP, guardLow, 6], [POINT - 3, ARM.hips, 3]]);
const armR = armTrack([[0, guard], [PUNCH + 3, guard, 2], [PUNCH + 5, jab, 2], [PUNCH + 9, guard, 3], [SPIN0, tuck, 4], [FALL0, flail, 3], [FALL + 1, propped, 3], [UP, guardLow, 6], [POINT - 3, ARM.point, 3]]);
const face = faceTimeline(
  [[0, 'cocky'], [10, 'focus'], [PUNCH - 2, 'grit'], [PUNCH + 2, 'strain'], [PUNCH + 12, 'cocky'], [SPIN0, 'focus'], [SPIN, 'strain'], [FALL0, 'panic'], [FALL, 'wince'], [FALL + 12, 'wince'], [UP, 'focus'], [POINT - 3, 'cocky'], [BOO + 6, 'wow'], [CARD, 'cocky']],
  { blinks: [14, 38, 80, 96, 140] },
);

/** his yaw: turned a little to his right in his stance, then one and a bit turns */
const yawAt = (t: number) => -0.35 + (Math.PI * 2 + 0.95) * E.inOut(seg(t, SPIN0 + 2, FALL0 + 2)) - 0.35 * E.inOut(seg(t, UP, UP + 8));
const sitK = (t: number) => E.in(seg(t, FALL0 + 2, FALL)) * (1 - E.inOut(seg(t, UP, UP + 8)));
const SEAT = { x: 0.05, z: -0.38 };

const mixFoot = (a: FootSpec, b: FootSpec, k: number): FootSpec => ({
  ...b,
  at: a.at.clone().lerp(b.at, k),
  yaw: a.yaw + (b.yaw - a.yaw) * k,
  pitch: (a.pitch ?? 0) * (1 - k) + (b.pitch ?? 0) * k,
  goal: b.goal ? (a.goal ?? a.at).clone().lerp(b.goal, k) : undefined,
  goalW: (a.goalW ?? 0) * (1 - k) + (b.goalW ?? 0) * k,
});

const amaan = (t: number): BodySpec => {
  const yaw = yawAt(t);
  const k = sitK(t);
  const bounce = t < SPIN0 || t > POINT - 4 ? Math.abs(Math.sin(t * 0.42)) * 0.035 * (t > POINT - 4 ? 0.3 : 1) : 0;
  const punch = Math.exp(-Math.abs(t - PUNCH) / 2.5) + Math.exp(-Math.abs(t - PUNCH - 5) / 2.5);
  const kick = E.out(seg(t, SPIN - 2, SPIN + 2)) * (1 - E.inOut(seg(t, SPIN + 5, FALL0)));
  const stand = v(0, pelvisY(1.0) - 0.04 + bounce - 0.06 * kick, 0);
  const sit = sitAt(SEAT.x, SEAT.z, 0.6, 0.1, 0, 0.62, 0.2);
  const legsUp = Math.sin(Math.PI * seg(t, FALL - 1, FALL + 7)) * (1 - k * 0); // feet fly up as he lands
  const pelvis = stand.clone().lerp(sit.pelvis, k).add(v(0, 0.04 * Math.exp(-Math.max(0, t - FALL) / 2) * (t >= FALL ? Math.cos((t - FALL) * 1.4) : 0), 0));
  // feet: a boxer's stance that pivots through the spin, the kicking leg out at the spin's height
  const P = placer(0, 0, yaw);
  const stanceFeet = { L: { ...stance(0, 0, yaw, 0.19).L, at: P(0.19, 0, 0.12).setY(stance(0, 0, yaw).L.at.y) }, R: { ...stance(0, 0, yaw, 0.19).R, at: P(-0.19, 0, -0.14).setY(stance(0, 0, yaw).R.at.y) } };
  let R: FootSpec = stanceFeet.R;
  if (kick > 0) R = mixFoot(stanceFeet.R, footAt(P(-0.55, 0.95, 0.35), yaw - 0.6, -0.5), kick);
  let L: FootSpec = stanceFeet.L;
  if (k > 0) {
    const sl = sit.feet.L;
    const sr = sit.feet.R;
    const up = (f: FootSpec) => ({ ...f, at: f.at.clone().add(v(0, 0.35 * legsUp, 0)), goal: f.goal?.clone().add(v(0, 0.35 * legsUp * 1.527, 0)) });
    L = mixFoot(L, up(sl), k);
    R = mixFoot(R, up(sr), k);
  }
  const fc = face(t);
  fc.gaze = t > POINT - 4 ? [0, 0] : t >= FALL ? [0.1, 0.3] : [0, 0.02];
  return bodyOf({
    pelvis,
    torso: [0.12 + 0.1 * punch - 0.35 * kick - 0.7 * k * E.inOut(seg(t, FALL, FALL + 5)) + 0.06 * (t > POINT - 4 ? 1 : 0), yaw + 0.3 * punch * (t > PUNCH + 2 ? -1 : 1) - (t > POINT - 4 ? -0.35 : 0) * 0, -0.25 * kick],
    armL: armL(t),
    armR: armR(t),
    feet: { L, R },
    head: [0.1 - 0.15 * kick + (t >= FALL && t < UP ? 0.35 + 0.1 * Math.sin(t * 0.3) : 0) - 0.1 * (t > POINT - 4 ? 1 : 0), -0.1 * yaw * 0 + (t >= FALL && t < UP ? 0.2 * Math.sin(t * 0.25) : 0), 0],
    face: fc,
    shrug: 0.25 - 0.1 * k + 0.15 * (t > POINT - 4 ? 1 : 0),
  });
};

// ---------------------------------------------------------------- gloves, cups
const Glove: React.FC<{ s?: { pos: THREE.Vector3; q: THREE.Quaternion } }> = ({ s }) =>
  s ? (
    <group position={s.pos} quaternion={s.q}>
      <mesh position={[0, 0.045, 0]} scale={[0.085, 0.098, 0.1]} castShadow material={plain(RED, { roughness: 0.32, metalness: 0.05, envMapIntensity: 1.4 })} geometry={geo('glove', () => new THREE.SphereGeometry(1, 20, 14))} />
      <mesh position={[0, 0.14, 0]} castShadow material={plain('#F4F0EA', { roughness: 0.5 })} geometry={geo('gloveCuff', () => new THREE.CylinderGeometry(0.052, 0.05, 0.07, 16))} />
    </group>
  ) : null;
const CUPS = (() => {
  const r = rng(61);
  return [0, 1, 2, 3, 4].map((i) => ({ f0: BOO + i * 3, from: v(i % 2 ? 3.4 : -3.4, 2.6 + r(), 1.5 + r() * 1.5), to: v((r() - 0.5) * 1.8, 0.04, 0.4 + r() * 1.0), c: ['#D62D2D', '#2F66E6', '#FFFFFF', '#D62D2D', '#FFD064'][i] }));
})();
const Cups: React.FC<{ f: number }> = ({ f }) => (
  <>
    {CUPS.map((c, i) => {
      const a = (f - c.f0) / 9;
      if (a < 0) return null;
      const u = Math.min(1, a);
      const p = c.from.clone().lerp(c.to, u);
      p.y += 1.2 * Math.sin(Math.PI * u);
      const bounce = a > 1 ? Math.max(0, 0.08 * Math.sin(Math.PI * Math.min(1, (a - 1) * 3))) : 0;
      p.y += bounce;
      return (
        <group key={i} position={p} rotation={a < 1 ? [a * 12, a * 6, 0] : [Math.PI / 2, i, 0]}>
          <mesh castShadow material={plain(c.c, { roughness: 0.45, side: THREE.DoubleSide })} geometry={geo('mmaCup', () => new THREE.CylinderGeometry(0.045, 0.033, 0.11, 16, 1, true))} />
        </group>
      );
    })}
  </>
);

type Props = { f: number };
const MMAProps: React.FC<{ shot: Shot; props: Props; rig?: RigView; cast?: CastView[] }> = ({ props: { f }, rig }) => {
  const thud: Puff[] = useMemo(
    () => [-1, 1].map((s, i) => ({ at: v(SEAT.x + s * 0.3, 0.05, SEAT.z), f0: FALL, dir: v(s * 1.4, 0.2, 0.3), life: 22, size: 0.14, grow: 2.8, alpha: 0.35, n: 6, rise: 0.15, seed: 800 + i })),
    [],
  );
  const head = rig?.head?.pos;
  return (
    <>
      <Glove s={rig?.sockets.L} />
      <Glove s={rig?.sockets.R} />
      <Puffs f={f} puffs={thud} tint={[1.05, 1.0, 0.98]} />
      <Cups f={f} />
      {head && f < CARD && (
        <group position={[head.x, head.y + 0.36 + (f >= FALL && f < UP ? -0.02 : 0), head.z + 0.05]} scale={E.back(seg(f, 2, 7)) * (1 - seg(f, CARD - 6, CARD))}>
          <Sign w={0.56} h={0.17} text="AMAAN" bg="#F2853A" fg="#FFFFFF" depth={0.03} glow={0.25} radius={40} />
        </group>
      )}
      {/* dizzy stars while he lies there */}
      {head && f >= FALL + 2 && f < UP + 2 &&
        [0, 1, 2].map((i) => {
          const a = f * 0.3 + (i * Math.PI * 2) / 3;
          return <Halo key={i} p={head.clone().add(v(Math.cos(a) * 0.2, 0.24, Math.sin(a) * 0.14))} s={0.09} c="#FFE066" i={1.4} id={`mmaStar${i}`} />;
        })}
      {f >= SPIN && f < SPIN + 8 && <Halo p={[0, 0.95, 0.3]} s={0.7 * (1 - seg(f, SPIN, SPIN + 8))} c="#FFFFFF" i={0.22} id="kickSwish" />}
    </>
  );
};

// ---------------------------------------------------------------- the octagon
const matTex = () =>
  picture('mma-mat', 1024, 1024, (c, w, h, r) => {
    c.fillStyle = '#E9E4DA';
    c.fillRect(0, 0, w, h);
    for (let i = 0; i < 4000; i++) {
      c.fillStyle = `rgba(120,110,100,${r() * 0.05})`;
      c.fillRect(r() * w, r() * h, 3, 3);
    }
    c.save();
    c.translate(w / 2, h / 2);
    c.fillStyle = 'rgba(217,67,74,0.88)';
    c.beginPath();
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
      const R = w * 0.24;
      if (i === 0) c.moveTo(Math.cos(a) * R, Math.sin(a) * R);
      else c.lineTo(Math.cos(a) * R, Math.sin(a) * R);
    }
    c.closePath();
    c.fill();
    c.font = `150px ${FONTS.title}`;
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillStyle = '#FFFFFF';
    c.fillText('WA', 0, -30);
    c.font = `54px ${FONTS.title}`;
    c.fillText('FIGHT NIGHT', 0, 80);
    c.restore();
    c.font = `60px ${FONTS.title}`;
    c.fillStyle = 'rgba(40,40,60,0.55)';
    c.textAlign = 'center';
    c.fillText('WINTER ARC', w / 2, h * 0.88);
    c.save();
    c.translate(w / 2, h * 0.12);
    c.rotate(Math.PI);
    c.fillText('WINTER ARC', 0, 0);
    c.restore();
  });
const fenceTex = () =>
  picture('mma-fence', 256, 256, (c, w, h) => {
    c.clearRect(0, 0, w, h);
    c.strokeStyle = 'rgba(30,30,36,1)';
    c.lineWidth = 7;
    for (let i = -4; i < 8; i++) {
      c.beginPath();
      c.moveTo(i * 64, 0);
      c.lineTo(i * 64 + 256, 256);
      c.stroke();
      c.beginPath();
      c.moveTo(i * 64 + 256, 0);
      c.lineTo(i * 64, 256);
      c.stroke();
    }
  });
const crowdTex = () =>
  picture('mma-crowd', 1024, 256, (c, w, h, r) => {
    c.fillStyle = '#07070C';
    c.fillRect(0, 0, w, h);
    for (let row = 0; row < 6; row++)
      for (let x = 0; x < w; x += 18) {
        const y = 30 + row * 38 + (r() - 0.5) * 6;
        const g = 20 + r() * 30;
        c.fillStyle = `rgb(${g},${g},${g + 10})`;
        c.beginPath();
        c.arc(x + (r() - 0.5) * 6, y, 8, 0, Math.PI * 2);
        c.fill();
        c.fillRect(x - 9, y + 6, 18, 22);
        if (r() < 0.04) {
          c.fillStyle = 'rgba(255,255,255,0.9)';
          c.fillRect(x, y - 4, 3, 4);
        }
      }
  });
const Set: React.FC<{ f: number }> = ({ f }) => {
  const mat = once('mmaMat', () => new THREE.MeshStandardMaterial({ map: matTex(), roughness: 0.8 }));
  const fence = once('mmaFence', () => {
    const t = fenceTex();
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(6, 4);
    return new THREE.MeshStandardMaterial({ map: t, transparent: true, alphaTest: 0.4, side: THREE.DoubleSide, metalness: 0.6, roughness: 0.4 });
  });
  const crowd = once('mmaCrowd', () => {
    const t = crowdTex();
    t.wrapS = THREE.RepeatWrapping;
    t.repeat.set(4, 1);
    return new THREE.MeshStandardMaterial({ map: t, roughness: 1, side: THREE.BackSide });
  });
  const posts = useMemo(() => Array.from({ length: 8 }, (_, i) => (i / 8) * Math.PI * 2 + Math.PI / 8), []);
  const thud = f >= FALL ? Math.exp(-(f - FALL) / 5) : 0;
  const pulse = 0.5 + 0.5 * Math.sin(f * 0.25);
  return (
    <>
      <color attach="background" args={['#05050A']} />
      <fog attach="fog" args={['#0A0A14', 8, 22]} />
      {/* the arena lights: a hard white key from the truss, red and blue rims, a cool fill */}
      <hemisphereLight args={['#4A4A66', '#1A1414', 0.6]} />
      <spotLight position={[0.6, 7, 2.2]} target-position={[0, 0, 0]} angle={0.5} penumbra={0.5} color="#FFF4E6" intensity={220 + 60 * thud} distance={0} decay={2} castShadow shadow-mapSize={[2048, 2048]} shadow-bias={-0.0004} />
      <spotLight position={[-4, 5, -3]} target-position={[0, 1, 0]} angle={0.5} penumbra={0.7} color="#FF3A48" intensity={120} distance={0} decay={2} />
      <spotLight position={[4, 5, -3]} target-position={[0, 1, 0]} angle={0.5} penumbra={0.7} color="#3A7AFF" intensity={120} distance={0} decay={2} />
      <directionalLight position={[0, 3, 6]} color="#C8D4FF" intensity={0.8} />
      <Cone from={[0.6, 7, 2.2]} to={[0, 0, 0]} r={1.9} color="#FFF0DA" k={0.18} />
      {/* the mat and the apron */}
      <mesh rotation={[-Math.PI / 2, 0, Math.PI / 8]} position={[0, 0, 0]} material={mat} receiveShadow geometry={geo('mmaMatGeo', () => new THREE.CircleGeometry(R_CAGE + 0.1, 8))} />
      <mesh rotation={[-Math.PI / 2, 0, Math.PI / 8]} position={[0, -0.01, 0]} material={plain('#16161E', { roughness: 0.7 })} geometry={geo('mmaApron', () => new THREE.CircleGeometry(R_CAGE + 0.7, 8))} />
      {/* posts, pads, fence and rails */}
      {posts.map((a, i) => {
        const x = Math.sin(a) * R_CAGE;
        const z = Math.cos(a) * R_CAGE;
        const b = posts[(i + 1) % 8];
        const x2 = Math.sin(b) * R_CAGE;
        const z2 = Math.cos(b) * R_CAGE;
        const mid = v((x + x2) / 2, 0, (z + z2) / 2);
        const len = Math.hypot(x2 - x, z2 - z);
        const yaw = Math.atan2(x2 - x, z2 - z) + Math.PI / 2;
        if (mid.z > 0.6) return null; // the side toward the camera stays open
        return (
          <group key={i}>
            <mesh position={[x, 1.0, z]} castShadow material={plain('#121218', { roughness: 0.4, metalness: 0.4 })} geometry={geo('mmaPost', () => new THREE.CylinderGeometry(0.06, 0.06, 2.0, 12))} />
            <mesh position={[x, 0.9, z]} castShadow material={plain(i % 2 ? RED : '#1C1C26', { roughness: 0.6 })} geometry={geo('mmaPad', () => new THREE.CylinderGeometry(0.13, 0.13, 1.5, 16))} />
            <group position={[mid.x, 0, mid.z]} rotation={[0, yaw, 0]}>
              <mesh position={[0, 1.05, 0]} material={fence} geometry={geo('mmaFenceGeo', () => new THREE.PlaneGeometry(len, 1.6))} />
              <Box p={[0, 1.86, 0]} s={[len, 0.1, 0.1]} c="#1C1C26" r={0.04} />
              <Box p={[0, 0.2, 0]} s={[len, 0.32, 0.06]} c={i % 2 ? '#1C1C26' : '#2A2A36'} r={0.02} />
              <Sign p={[0, 0.2, i < 4 ? 0.035 : -0.035]} rot={[0, i < 4 ? 0 : Math.PI, 0]} w={1.6} h={0.2} text={['WINTER ARC', 'NO DAYS OFF', 'FIGHT NIGHT', 'WA'][i % 4]} bg="#1C1C26" fg={['#FFD064', '#FF5A64', '#FFFFFF', '#7AA8FF'][i % 4]} depth={0.005} border={null} />
            </group>
          </group>
        );
      })}
      {/* the crowd in the dark, phone lights, the truss */}
      <mesh position={[0, 2.6, 0]} material={crowd} geometry={geo('mmaCrowdGeo', () => new THREE.CylinderGeometry(11, 9, 6, 48, 1, true))} />
      {Array.from({ length: 24 }, (_, i) => {
        const a = (i / 24) * Math.PI * 2;
        const on = Math.sin(f * 0.2 + i * 2.1) > 0.4;
        return on ? <Halo key={i} p={[Math.sin(a) * 9.5, 1.8 + (i % 3) * 0.9, Math.cos(a) * 9.5]} s={0.18} c="#FFFFFF" i={0.9} id={`flash${i % 3}`} /> : null;
      })}
      <group position={[0, 6.2, 0]}>
        {[-1, 1].map((s) => (
          <Box key={s} p={[s * 2.2, 0, 0]} s={[0.14, 0.14, 6]} c="#2A2A33" r={0.01} o={{ m: 0.8, r: 0.35 }} />
        ))}
        {[-2.6, -0.9, 0.9, 2.6].map((z) => (
          <group key={z}>
            <Box p={[0, 0, z]} s={[4.6, 0.12, 0.12]} c="#2A2A33" r={0.01} o={{ m: 0.8, r: 0.35 }} />
            {[-1.4, 0, 1.4].map((x) => (
              <group key={x} position={[x, -0.2, z]}>
                <Box s={[0.22, 0.26, 0.22]} c="#16161C" r={0.03} />
                <Halo p={[0, -0.16, 0]} s={0.45} c={z < 0 && x !== 0 ? (x < 0 ? '#FF5A64' : '#7AA8FF') : '#FFF4E6'} i={0.9 + 0.3 * pulse} />
              </group>
            ))}
          </group>
        ))}
      </group>
    </>
  );
};

export const mma: ClipDef<Props> = {
  id: 'joke-mma-3d',
  set: 'custom',
  Set,
  envAt: [0, 1.4, 1.4],
  remap: makeRemap(),
  character: 'blender',
  camera: camDef(
    {
      az: [[0, -14], [PUNCH, -8], [SPIN0, 0], [SPIN, 6], [FALL, 12], [UP, 6], [POINT, 0], [165, -4]],
      y: [[0, 1.4], [PUNCH, 1.45], [SPIN, 1.2], [FALL, 1.0], [FALL + 10, 1.25], [UP + 6, 1.5], [POINT, 1.55], [165, 1.5]],
      dist: [[0, 3.6], [PUNCH - 2, 3.2], [PUNCH + 8, 3.4], [SPIN0, 4.3], [FALL + 2, 3.8], [FALL + 12, 3.0], [UP, 3.6], [POINT - 2, 2.7], [POINT + 6, 2.5], [165, 3.6]],
      ty: [[0, 1.2], [PUNCH, 1.3], [SPIN, 1.0], [FALL + 2, 0.55], [FALL + 12, 0.6], [UP + 6, 1.25], [POINT, 1.45], [165, 1.3]],
      tx: [[0, 0], [FALL, 0.1], [165, 0]],
      tz: [[0, 0], [FALL, -0.2], [UP + 6, 0], [165, 0]],
      fov: [[0, 40], [165, 40]],
    },
    [[PUNCH, 0.25], [PUNCH + 5, 0.25], [SPIN, 0.3], [FALL, 1.1], [BOO + 9, 0.15]],
    [PUNCH, FALL, POINT],
  ),
  state: ({ t, f }: Shot) => ({ body: amaan(t), props: { f } }),
  Props: MMAProps,
  words: [
    { f: 4, text: 'I DO MMA', x: 300, y: 640, size: 110, rot: -8, color: '#FFC9C9', dur: 18 },
    { f: PUNCH + 4, text: 'HIYAAA', x: 760, y: 620, size: 130, rot: 8, dur: 18 },
    { f: SPIN + 2, text: 'WHOOSH?', x: 300, y: 640, size: 110, rot: -8, color: '#FFD064', dur: 16 },
    { f: FALL + 6, text: 'THUD.', x: 600, y: 1500, size: 150, rot: -4, dur: 20 },
    { f: POINT, text: "I'M BETTER THAN ALL OF U", x: 540, y: 300, size: 64, rot: -4, color: '#FFC9C9', dur: 22 },
  ],
  shorts: true,
  cardLift: 0.12,
  card: { kind: 'ribbon', title: 'MMA GUY', start: CARD, pts: '4', unit: 'SESSIONS', caption: 'AMAAN DOES MMA. HE TOLD US.', color: RED, dark: '#962830', light: '#FFC9C9' },
  fx: fxHits([[PUNCH, 0.3], [FALL, 0.7]], { bloom: 0.7 }),
};
