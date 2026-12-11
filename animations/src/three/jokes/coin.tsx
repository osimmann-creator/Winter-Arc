import React from 'react';
import * as THREE from 'three';
import { RigView } from '../blender/rig';
import { E, noise1, seg } from '../kit/math';
import { ArmPose, armTrack, mirror, v } from '../kit/moves';
import { BodySpec, faceTimeline, makeRemap } from '../kit/rig';
import { CastView, ClipDef, Shot } from '../kit/stage';
import { ARM, Box, INK, Sign, bodyOf, camDef, fxHits, mat, pelvisY, reach, stance } from './kit';
import { Cone, FONTS, Halo, geo, metric, once, picture, planks, plain, surface } from './look';

// joke-coin-3d · The Coin. Center court, one spotlight: Dean and Jake are
// tied (TIED. 6). Dean flicks a $1 coin (FLICK 26), it tumbles up into the
// light and comes down (TING! 70), bounces, spins on its rim and stops
// standing on its edge (80). Both lean in, stunned, while the camera drops to
// the floor beside it (...ON ITS EDGE?! 85). Then a high five (DEAD EVEN! 96).
// Card at 118.

const FLICK = 26;
const HIT = 70;
const EDGE = 80;
const STAMP = 93;
const FIVE = 96; // the palms meet (the second stamp)
const CARD = 118;

const DEAN_X = -0.5;
const JAKE_X = 0.5;
const YAW = 0.5; // each turned toward the other
const R = 0.055; // coin radius (a stage coin: big enough to read)
const TH = 0.011;
const LAND = v(0.03, 0, 0.62);
const REST = v(0.09, 0, 0.66);
const FIVE_AT = v(0.0, 1.62, 0.22);
const G = 5.88; // a floaty, slow-motion fall

// ---------------------------------------------------------------- poses (left-arm space)
const hold: ArmPose = { at: [0.14, 0.24, 0.38], axis: [1, 0, 0.2], pole: [1, -0.6, -0.2], shape: 'fist', palm: [0, 1, 0.3] };
const cock: ArmPose = { at: [0.16, 0.14, 0.34], axis: [1, 0, 0.2], pole: [1, -0.6, -0.2], shape: 'fist', palm: [0, 1, 0.3] };
const flick: ArmPose = { at: [0.18, 0.52, 0.44], axis: [0, 1, 0], pole: [1, -0.6, 0], shape: 'open', palm: [0, 1, 0] };
const watch: ArmPose = { at: [0.2, 0.34, 0.36], axis: [0, 1, 0], pole: [1, -0.7, 0], shape: 'open', palm: [0, 0.4, 1] };
const crossed: ArmPose = { at: [-0.06, 0.24, 0.24], axis: [1, 0, 0], pole: [1, -0.4, -0.4], shape: 'fist' };
const kneeHand: ArmPose = { at: [0.15, -0.3, 0.52], axis: [0, 0, 1], pole: [1, 0.2, -0.4], shape: 'open', palm: [0, -1, 0] };
const shock: ArmPose = { ...ARM.panic, at: [0.26, 0.72, 0.36] };

type Who = { x: number; yaw: number; main: boolean };
const DEAN: Who = { x: DEAN_X, yaw: YAW, main: true };
const JAKE: Who = { x: JAKE_X, yaw: -YAW, main: false };

/** Each man's body: Dean flicks with his inner (left) hand, Jake has his arms crossed until the coin flies. */
const person = (who: Who) => {
  const dean = who.main;
  const inner = dean ? 'L' : 'R';
  const innerArm = dean
    ? armTrack([[0, hold], [FLICK - 8, cock, 6], [FLICK, flick, 2], [FLICK + 10, watch, 10], [HIT - 6, ARM.hang, 8], [EDGE - 1, kneeHand, 5], [EDGE + 2, shock, 4], [STAMP - 6, kneeHand, 6]])
    : armTrack([[0, crossed], [FLICK + 2, watch, 8], [HIT - 6, ARM.hang, 8], [EDGE - 1, kneeHand, 5], [EDGE + 3, shock, 4], [STAMP - 6, kneeHand, 6]]);
  const outerArm = dean
    ? armTrack([[0, ARM.hips], [EDGE - 1, kneeHand, 5], [EDGE + 2, shock, 4], [STAMP - 6, kneeHand, 6], [STAMP + 2, ARM.flexBig, 5]])
    : armTrack([[0, mirror(crossed)], [FLICK + 2, ARM.hips, 8], [EDGE - 1, kneeHand, 5], [EDGE + 3, shock, 4], [STAMP - 6, kneeHand, 6], [STAMP + 2, ARM.flexBig, 5]]);
  const face = dean
    ? faceTimeline([[0, 'cocky'], [12, 'smile'], [FLICK - 4, 'focus'], [FLICK + 6, 'wow'], [HIT - 4, 'focus'], [EDGE + 1, 'panic'], [STAMP, 'grin']], { blinks: [8, 60, 112] })
    : faceTimeline([[0, 'focus'], [10, 'cocky'], [FLICK + 2, 'wow'], [HIT - 4, 'focus'], [EDGE + 2, 'panic'], [STAMP, 'grin']], { blinks: [18, 64, 116] });
  const s = dean ? 1 : -1; // +1: the other man is toward +x
  return (t: number): BodySpec => {
    const lean = E.inOut(seg(t, EDGE - 2, EDGE + 6)) * (1 - E.inOut(seg(t, STAMP - 6, STAMP + 1)));
    const crouch = E.inOut(seg(t, HIT - 6, HIT + 2)) * 0.3 * (1 - lean) + lean;
    const up = E.out(seg(t, FLICK + 2, FLICK + 14)) * (1 - E.inOut(seg(t, 50, HIT - 2))); // eyes on the coin, high
    const down = E.inOut(seg(t, 52, HIT)) * (1 - E.inOut(seg(t, STAMP - 6, STAMP)));
    const jump = t < FIVE ? 0.05 * E.inOut(seg(t, STAMP, FIVE)) : 0.05 * Math.exp(-(t - FIVE) * 0.12);
    const flickKick = dean ? 0.03 * Math.exp(-Math.abs(t - FLICK) / 2.5) : 0;
    const breath = Math.sin(t * 0.2 + (dean ? 0 : 1.7)) * 0.004;
    const pelvis = v(who.x - s * 0.04 * lean, pelvisY(1.02) - 0.15 * crouch + jump + flickKick + breath, -0.02);
    // torso turns from facing the other man to facing the coin, and bows over it
    const toCoin = Math.atan2(LAND.x - who.x, LAND.z + 0.02);
    const yaw = who.yaw + (toCoin - who.yaw) * 0.6 * Math.max(down, lean) + noise1(t * 0.04, dean ? 3 : 4) * 0.02;
    const pitch = 0.04 + 0.12 * crouch + 0.42 * lean - 0.08 * up;
    const fc = face(t);
    fc.gaze = up > 0.2 ? [0, 0.38 * up] : down > 0.3 ? [0, -0.32] : [s * 0.22, 0.02];
    const b = bodyOf({
      pelvis,
      torso: [pitch, yaw, -0.03 * s],
      armL: dean ? innerArm(t) : outerArm(t),
      armR: dean ? outerArm(t) : innerArm(t),
      feet: stance(who.x, 0, who.yaw, 0.17),
      head: [0.32 * down + 0.08 * lean - 0.55 * up, s * 0.38 * (1 - Math.max(down, up)) * (1 - E.inOut(seg(t, STAMP - 2, STAMP + 4))) + noise1(t * 0.05, dean ? 6 : 7) * 0.03, 0],
      face: fc,
      shrug: 0.1 + 0.22 * E.inOut(seg(t, EDGE, EDGE + 4)) * (1 - seg(t, STAMP - 6, STAMP)),
    });
    // the high five: both inner palms meet over the coin
    const w = E.inOut(seg(t, STAMP - 2, FIVE)) * (1 - E.inOut(seg(t, FIVE + 14, FIVE + 26)));
    if (w > 0) {
      const sl = t > FIVE ? 0.025 * Math.exp(-(t - FIVE) / 3) : 0;
      reach(b, inner, FIVE_AT.clone().add(v(-s * (0.07 + sl), 0, 0)), w, 'open');
    }
    return b;
  };
};
const dean = person(DEAN);
const jake = person(JAKE);

// ---------------------------------------------------------------- the coin
const coinFace = () =>
  picture('coin-face', 256, 256, (c, w, h) => {
    const g = c.createRadialGradient(w * 0.38, h * 0.34, 10, w / 2, h / 2, w / 2);
    g.addColorStop(0, '#FFF0B0');
    g.addColorStop(0.55, '#F3C14E');
    g.addColorStop(1, '#B8801F');
    c.fillStyle = g;
    c.fillRect(0, 0, w, h);
    c.strokeStyle = '#9C6A16';
    c.lineWidth = 9;
    c.beginPath();
    c.arc(w / 2, h / 2, w * 0.42, 0, Math.PI * 2);
    c.stroke();
    c.font = `128px ${FONTS.title}`;
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillStyle = '#8A5A12';
    c.fillText('$1', w / 2 + 3, h / 2 + 9);
    c.fillStyle = '#FFF4CC';
    c.fillText('$1', w / 2, h / 2 + 5);
  });

type CoinState = { pos: THREE.Vector3; tilt: number; yaw: number; ting: number };
const coinAt = (f: number, from: THREE.Vector3): CoinState => {
  if (f < FLICK) return { pos: from.clone(), tilt: 0.25, yaw: 0, ting: 0 };
  const T = (HIT - FLICK) / 30;
  const endTilt = Math.PI / 2 - 0.55;
  const yLand = R * Math.sin(endTilt) + (TH / 2) * Math.cos(endTilt);
  if (f < HIT) {
    const s = (f - FLICK) / 30;
    const vy = (yLand - from.y + 0.5 * G * T * T) / T;
    const u = s / T;
    const pos = v(THREE.MathUtils.lerp(from.x, LAND.x, u), from.y + vy * s - 0.5 * G * s * s, THREE.MathUtils.lerp(from.z, LAND.z, u));
    return { pos, tilt: 0.25 + (12 * Math.PI + endTilt - 0.25) * u, yaw: 0.3 * u, ting: 0 };
  }
  const a = f - HIT;
  const tilt = Math.PI / 2 - 0.55 * Math.exp(-a / 3.2) * Math.cos(a * 0.8);
  const hop = a < 6 ? 0.1 * Math.sin((Math.PI * a) / 6) : a < 9 ? 0.02 * Math.sin((Math.PI * (a - 6)) / 3) : 0;
  const k = E.out(seg(f, HIT, EDGE + 2));
  const pos = v(THREE.MathUtils.lerp(LAND.x, REST.x, k), R * Math.sin(tilt) + (TH / 2) * Math.abs(Math.cos(tilt)) + hop, THREE.MathUtils.lerp(LAND.z, REST.z, k));
  // it spins on its rim, slows, and stops face-on
  const yaw = 0.3 + (6 * Math.PI - 0.3) * E.out(seg(f, HIT + 2, EDGE + 2));
  return { pos, tilt, yaw, ting: Math.exp(-a / 3) };
};

const Coin: React.FC<{ s: CoinState }> = ({ s }) => {
  const faceM = once('coinFaceMat', () => new THREE.MeshStandardMaterial({ map: coinFace(), metalness: 0.45, roughness: 0.32, envMapIntensity: 1.4, emissive: '#ffffff', emissiveMap: coinFace(), emissiveIntensity: 0.22 }));
  const rim = plain('#D9A63A', { metalness: 0.6, roughness: 0.3, envMapIntensity: 1.5, emissive: '#5A3A08' });
  return (
    <group position={s.pos} rotation={[0, s.yaw, 0]}>
      <group rotation={[s.tilt, 0, 0]}>
        <mesh castShadow material={rim} geometry={geo('coinRim', () => new THREE.CylinderGeometry(R, R, TH, 48, 1, true))} />
        {[1, -1].map((k) => (
          <mesh key={k} position={[0, (k * TH) / 2, 0]} rotation={[-k * Math.PI / 2, 0, k > 0 ? 0 : Math.PI]} material={faceM} geometry={geo('coinFace', () => new THREE.CircleGeometry(R, 48))} />
        ))}
      </group>
    </group>
  );
};

type Props = { f: number };
const CoinProps: React.FC<{ shot: Shot; props: Props; rig?: RigView; cast?: CastView[] }> = ({ props: { f }, rig }) => {
  const hand = rig?.sockets.L;
  const fromSample = rig?.samples.get(FLICK)?.L;
  const from = (f < FLICK ? hand?.pos : fromSample?.pos ?? hand?.pos)?.clone().add(v(0, 0.035, 0.01));
  if (!from) return null;
  const s = coinAt(f, from);
  return (
    <>
      <Coin s={s} />
      {s.ting > 0.02 && <Halo p={s.pos.clone().add(v(0, 0.02, 0.03))} s={0.5 * s.ting + 0.1} c="#FFE6A0" i={1.6 * s.ting} id="coinTing" />}
      {f > FLICK && f < HIT && <Halo p={s.pos} s={0.32} c="#FFD27A" i={0.9} id="coinTrail" />}
      {f >= EDGE && f < STAMP + 2 && <Halo p={s.pos.clone().add(v(-R * 0.55, R * 0.6, 0.02))} s={0.05} c="#FFF6D8" i={2.2 * (0.6 + 0.4 * Math.sin(f * 0.5)) * seg(f, EDGE, EDGE + 3)} id="coinGlint" />}
      {/* a warm kicker from the camera side, so the face of the coin reads in the close-up */}
      <pointLight position={[REST.x + 0.25, 0.35, REST.z + 0.6]} color="#FFE2B0" intensity={0.9 * seg(f, HIT, EDGE)} distance={1.6} decay={1.5} />
    </>
  );
};

// ---------------------------------------------------------------- the court
const courtLines = () =>
  picture('court-lines', 1024, 1024, (c, w, h) => {
    c.clearRect(0, 0, w, h);
    c.strokeStyle = 'rgba(255,255,255,0.92)';
    c.lineWidth = 9;
    c.beginPath();
    c.arc(w / 2, h / 2, w * 0.18, 0, Math.PI * 2);
    c.stroke();
    c.beginPath();
    c.moveTo(0, h / 2);
    c.lineTo(w, h / 2);
    c.stroke();
    c.fillStyle = 'rgba(114,84,220,0.7)';
    c.beginPath();
    c.arc(w / 2, h / 2, w * 0.18 - 5, 0, Math.PI * 2);
    c.fill();
    c.font = `110px ${FONTS.title}`;
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillStyle = 'rgba(255,208,100,0.9)';
    c.fillText('WA', w / 2, h / 2 - 70);
  });

const Bleachers: React.FC = () => {
  const seat = plain('#4A5288', { roughness: 0.55 });
  const riser = plain('#262B4A', { roughness: 0.8 });
  return (
    <group position={[0, 0, -4.8]}>
      {Array.from({ length: 6 }, (_, i) => (
        <group key={i}>
          <mesh position={[0, 0.22 + i * 0.44, -i * 0.55]} material={riser} receiveShadow geometry={geo('bleachRiser', () => new THREE.BoxGeometry(14, 0.44, 0.55))} />
          <mesh position={[0, 0.46 + i * 0.44, -i * 0.55 + 0.12]} material={seat} receiveShadow geometry={geo('bleachSeat', () => new THREE.BoxGeometry(14, 0.06, 0.3))} />
        </group>
      ))}
      {/* gym bags, towels and bottles left on the stands */}
      {[[-3.6, 0, '#C9242E'], [-1.9, 1, '#FFD064'], [-0.6, 2, '#3A6AD9'], [1.1, 0, '#6CD98C'], [2.6, 1, '#F2853A'], [3.9, 3, '#FF6B9A'], [-2.8, 3, '#7254DC'], [0.4, 4, '#E6E6F0']].map(([x, i, c], k) => (
        <Box key={k} p={[x as number, 0.6 + (i as number) * 0.44, -(i as number) * 0.55 + 0.1]} s={k % 3 === 2 ? [0.08, 0.24, 0.08] : [0.46, 0.2, 0.24]} c={c as string} r={0.04} />
      ))}
    </group>
  );
};

const Set: React.FC<{ f: number }> = ({ f }) => {
  const floor = surface('courtMaple', planks({ hue: 33, light: 58, sat: 48, n: 12, seed: 61, gloss: 1 }), { bumpScale: 0.35, roughness: 0.5, envMapIntensity: 1.1 });
  const lines = once('courtLinesMat', () => new THREE.MeshStandardMaterial({ map: courtLines(), transparent: true, roughness: 0.45, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }));
  const wall = plain('#1C1F36', { roughness: 0.9 });
  const pulse = 1 + 0.25 * Math.exp(-Math.abs(f - HIT) / 4) + 0.35 * Math.exp(-Math.abs(f - FIVE) / 5);
  return (
    <>
      <color attach="background" args={['#06060C']} />
      <fogExp2 attach="fog" args={['#0A0B18', 0.045]} />
      {/* ---- light: one hard spotlight on center court; a cool rim from the bleachers; the scoreboard glows */}
      <spotLight position={[0.2, 6.2, 1.6]} target-position={[0, 0, 0.35]} angle={0.42} penumbra={0.55} color="#FFF0D8" intensity={150 * pulse} distance={0} decay={2} castShadow shadow-mapSize={[2048, 2048]} shadow-bias={-0.0004} shadow-radius={3} />
      <directionalLight position={[2.5, 4.5, -5]} color="#7C8CFF" intensity={0.9} />
      <directionalLight position={[-3, 3, 4]} color="#FFB98A" intensity={0.35} />
      <hemisphereLight args={['#2A2F5A', '#120C10', 0.35]} />
      <pointLight position={[0, 4.6, -5.6]} color="#FFC870" intensity={6} distance={0} decay={2} />
      {/* the stands, washed in cool light */}
      <pointLight position={[-3.2, 4.2, -3.0]} color="#8FA4FF" intensity={14} distance={0} decay={2} />
      <pointLight position={[3.2, 4.2, -3.0]} color="#8FA4FF" intensity={14} distance={0} decay={2} />
      <Cone from={[0.2, 6.2, 1.6]} to={[0, 0, 0.35]} r={2.6} r0={0.12} color="#FFE8C0" k={0.22} />
      {/* floor and lines */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, -2]} geometry={geo('courtFloor', () => metric(new THREE.PlaneGeometry(16, 16), 1.6))} material={floor} receiveShadow />
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.002, 0.3]} geometry={geo('courtLinesGeo', () => new THREE.PlaneGeometry(9, 9))} material={lines} receiveShadow />
      <Bleachers />
      {/* back wall, scoreboard and banner */}
      <mesh position={[0, 4.5, -8.2]} material={wall} geometry={geo('gymWall', () => new THREE.PlaneGeometry(20, 9))} />
      <group position={[0, 4.4, -8.1]}>
        <Box p={[0, 0, -0.05]} s={[3.4, 1.5, 0.12]} c="#101018" r={0.04} />
        <Sign p={[-0.95, 0.42, 0.03]} w={1.2} h={0.36} text="DEAN" bg="#101018" fg="#FFD064" glow={1.2} depth={0} />
        <Sign p={[0.95, 0.42, 0.03]} w={1.2} h={0.36} text="JAKE" bg="#101018" fg="#FFD064" glow={1.2} depth={0} />
        <Sign p={[-0.95, -0.2, 0.03]} w={1.2} h={0.8} text="47" bg="#1A0A0A" fg="#FF4A3A" glow={2.2} depth={0} font="sfx" />
        <Sign p={[0.95, -0.2, 0.03]} w={1.2} h={0.8} text="47" bg="#1A0A0A" fg="#FF4A3A" glow={2.2} depth={0} font="sfx" />
        <Sign p={[0, -0.2, 0.03]} w={0.5} h={0.5} text=":" bg="#101018" fg="#FF4A3A" glow={1.6} depth={0} />
      </group>
      <Sign p={[-4.2, 3.1, -7.6]} w={2.6} h={0.7} text="WINTER ARC" bg="#7254DC" fg="#FFF6E8" glow={0.35} depth={0.03} />
      <Sign p={[4.2, 3.1, -7.6]} w={2.6} h={0.7} text="NO DAYS OFF" bg="#C9242E" fg="#FFF6E8" glow={0.35} depth={0.03} />
      {/* ceiling lamps over the stands, dimmed */}
      {[-4.5, -1.5, 1.5, 4.5].map((x) => (
        <Halo key={x} p={[x, 6.8, -5.5]} s={0.9} c="#FFD9A0" i={0.7} />
      ))}
      {/* a ball rack and a towel by the stands, so the floor isn't bare */}
      <group position={[-2.4, 0, -2.6]}>
        <Box p={[0, 0.45, 0]} s={[1.1, 0.05, 0.4]} c="#2A2A30" r={0.02} o={{ m: 0.6, r: 0.4 }} />
        <Box p={[0, 0.22, 0]} s={[1.1, 0.05, 0.4]} c="#2A2A30" r={0.02} o={{ m: 0.6, r: 0.4 }} />
        {[-0.38, 0, 0.38].map((x, i) => (
          <mesh key={x} position={[x, 0.6, 0]} castShadow material={mat(i === 1 ? '#D9622B' : '#C9551F', { r: 0.7 })} geometry={geo('ball', () => new THREE.SphereGeometry(0.12, 24, 16))} />
        ))}
        {[-0.38, 0.38].map((x) => (
          <mesh key={x} position={[x, 0.37, 0]} castShadow material={mat('#E06A2E', { r: 0.7 })} geometry={geo('ball', () => new THREE.SphereGeometry(0.12, 24, 16))} />
        ))}
      </group>
      <Box p={[2.3, 0.2, -2.9]} s={[0.4, 0.4, 0.4]} c="#3A6AD9" r={0.05} />
      <Box p={[2.3, 0.42, -2.9]} s={[0.46, 0.05, 0.46]} c={INK} r={0.02} />
    </>
  );
};

export const coin: ClipDef<Props> = {
  id: 'joke-coin-3d',
  set: 'custom',
  Set,
  envAt: [0, 1.4, 1.6],
  remap: makeRemap(),
  character: 'blender',
  rigSamples: [FLICK],
  cast: [({ t }) => jake(t)],
  camera: camDef(
    {
      az: [[0, -6], [FLICK, 0], [HIT, 4], [EDGE + 4, 10], [STAMP - 4, 14], [STAMP + 2, 4], [165, 0]],
      y: [[0, 1.45], [FLICK, 1.35], [44, 1.5], [HIT - 2, 0.9], [EDGE, 0.45], [EDGE + 3, 0.34], [STAMP - 4, 0.3], [STAMP + 1, 1.3], [165, 1.35]],
      dist: [[0, 5.3], [FLICK, 5.1], [44, 5.4], [HIT - 2, 3.6], [EDGE, 1.9], [EDGE + 3, 1.35], [STAMP - 4, 1.2], [STAMP + 1, 5.0], [165, 5.4]],
      ty: [[0, 1.2], [FLICK, 1.2], [44, 1.75], [HIT - 2, 0.5], [EDGE, 0.2], [EDGE + 3, 0.24], [STAMP - 4, 0.24], [STAMP + 1, 1.2], [165, 1.15]],
      tx: [[0, 0], [HIT - 2, LAND.x], [EDGE + 3, REST.x], [STAMP - 4, REST.x], [STAMP + 1, 0], [165, 0]],
      tz: [[0, 0.1], [FLICK, 0.2], [HIT - 2, LAND.z], [EDGE + 3, REST.z], [STAMP - 4, REST.z], [STAMP + 1, 0.2], [165, 0.2]],
      fov: [[0, 40], [165, 40]],
    },
    [[FLICK, 0.25], [HIT, 0.5], [FIVE, 0.9]],
    [FIVE],
  ),
  state: ({ t, f }: Shot) => ({ body: dean(t), props: { f } }),
  Props: CoinProps,
  words: [
    { f: 6, text: 'TIED.', x: 540, y: 520, size: 140, rot: -4, color: '#FFF0B7', dur: 20 },
    { f: FLICK, text: 'FLICK!', x: 330, y: 1500, size: 110, rot: 8, dur: 16 },
    { f: HIT, text: 'TING!', x: 760, y: 1320, size: 120, rot: -8, color: '#FFF0B7', dur: 12 },
    { f: EDGE + 5, text: '...ON ITS EDGE?!', x: 540, y: 600, size: 84, rot: -3, dur: 10 },
    { f: FIVE, text: 'DEAD EVEN!', x: 540, y: 560, size: 150, rot: -5, color: '#FFD064', dur: 18 },
  ],
  shorts: true,
  cardLift: 0.12,
  card: { kind: 'ribbon', title: 'THE COIN', start: CARD, pts: '$1', unit: 'COIN', caption: 'DEAN = JAKE', color: '#FFD064', dark: '#C77928', light: '#FFF0B7' },
  fx: fxHits([[HIT, 0.6], [FIVE, 1.1]], { bloom: 1.0 }),
};
