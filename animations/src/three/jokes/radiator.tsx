import React from 'react';
import * as THREE from 'three';
import { RigView } from '../blender/rig';
import { E, clamp, rng, seg } from '../kit/math';
import { ArmPose, armTrack, v } from '../kit/moves';
import { BodySpec, FootSpec, faceTimeline, kneePole, makeRemap } from '../kit/rig';
import { ClipDef, Shot } from '../kit/stage';
import { ARM, Box, Cyl, Sign, bodyOf, camDef, footAt, fxHits, pelvisY, placer, reach, sitAt } from './kit';
import { Cone, Halo, brick, geo, metric, once, picture, planks, plain, slabs, surface, FONTS } from './look';

// joke-radiator-3d · The Radiator. A basement at night: cinder-block walls,
// joists, one bare bulb, a high window with snow against it and a streetlight
// behind. Jake is chained by his wrist to the old cast-iron radiator. The wall
// calendar flips DAY 1, 2, 3, 4 (6-14) and he chalks the tally (18). The chain
// rattles (22). His phone sits on a stool just out of reach. He lunges for it
// (26) and the chain yanks him back (CLANK! 40). Again, harder (SO CLOSE 60):
// his fingers stop an inch from it, shaking... CLANK!! (84), down on his
// backside. The phone buzzes (BZZT 92): WINTER ARC: LOG SOMETHING?
// "LOG IT FOR ME??" (104). Card 120.

const DAY2 = 10;
const DAY3 = 14;
const DAY4 = 18;
const TALLY = 18;
const RATTLE = 22;
const LUNGE1 = 26;
const SNAP1 = 40;
const LUNGE2 = 60;
const SNAP2 = 84;
const BUZZ = 92;
const PLEAD = 104;
const CARD = 120;

const ANCHOR = v(-0.32, 0.6, -1.1);
const CHAIN_LEN = 1.16;
const STOOL = v(0.62, 0, 0.55);
const PHONE = v(0.62, 0.585, 0.55);
const IDLE = { x: -0.05, z: -0.55 };
/** the way to the phone */
const DIR = v(PHONE.x - IDLE.x, 0, PHONE.z - IDLE.z).normalize();
const LYAW = Math.atan2(DIR.x, DIR.z);

// ---------------------------------------------------------------- Jake
/** how far into the lunge he is: 0 at rest by the radiator, 1 at full stretch */
const lungeAt = (t: number) => {
  if (t < LUNGE1 - 3) return 0.03 * Math.sin(t * 0.15);
  if (t < SNAP1) return 0.78 * E.out(seg(t, LUNGE1 - 3, LUNGE1 + 7)) + 0.02 * Math.sin(t * 1.9) * seg(t, LUNGE1 + 7, SNAP1);
  if (t < LUNGE2 - 6) return 0.78 - 1.0 * E.out(seg(t, SNAP1, SNAP1 + 4)) + 0.22 * E.inOut(seg(t, SNAP1 + 6, SNAP1 + 14)) - 0.06 * E.inOut(seg(t, LUNGE2 - 12, LUNGE2 - 6));
  if (t < SNAP2) return -0.06 + 1.06 * E.out(seg(t, LUNGE2 - 6, LUNGE2 + 1)) + 0.018 * Math.sin(t * 2.7) * seg(t, LUNGE2 + 3, LUNGE2 + 9);
  return 1 - 1.15 * E.out(seg(t, SNAP2, SNAP2 + 4));
};
const sitK = (t: number) => E.in(seg(t, SNAP2 + 1, SNAP2 + 6));
const yank = (t: number) => Math.max(t >= SNAP1 ? Math.exp(-(t - SNAP1) / 3) : 0, t >= SNAP2 ? Math.exp(-(t - SNAP2) / 3) : 0);

const reachPose: ArmPose = { at: [0.12, 0.52, 0.78], axis: [0, 0, 1], pole: [1, -0.4, -0.2], shape: 'open', palm: [0, -1, 0.2] };
const plead: ArmPose = { at: [0.4, 0.42, 0.44], axis: [0, 1, 0], pole: [1, -0.6, -0.2], shape: 'open', palm: [0, 1, 0.3] };
const armL = armTrack([[0, ARM.hang], [RATTLE, ARM.hang], [LUNGE1 - 3, reachPose, 5], [SNAP1, ARM.wide, 3], [SNAP1 + 10, ARM.hips, 6], [LUNGE2 - 6, reachPose, 5], [SNAP2, ARM.wide, 3], [SNAP2 + 7, ARM.knees, 4], [BUZZ + 2, ARM.point, 4], [PLEAD - 2, plead, 4]]);
const armR = armTrack([[0, ARM.hang], [SNAP2 + 7, ARM.knees, 4], [PLEAD - 2, plead, 4]]);
const face = faceTimeline(
  [[0, 'breath'], [8, 'wince'], [DAY4, 'focus'], [RATTLE, 'grit'], [LUNGE1, 'strain'], [SNAP1, 'panic'], [SNAP1 + 6, 'wince'], [SNAP1 + 12, 'grit'], [LUNGE2 - 4, 'strain'], [SNAP2, 'panic'], [SNAP2 + 6, 'wince'], [BUZZ, 'wow'], [PLEAD - 2, 'panic'], [CARD, 'wince']],
  { blinks: [4, 20, 50, 74, 112] },
);

const jake = (t: number): BodySpec => {
  const L = lungeAt(t);
  const Lc = clamp(L, 0, 1);
  const k = sitK(t);
  const yaw = (0.15 + 0.08 * Math.sin(t * 0.05)) * (1 - Lc) + LYAW * Lc;
  const P = placer(IDLE.x, IDLE.z, yaw);
  const stand = P(0, pelvisY(1.0) - 0.13 * Lc - 0.03 * Math.max(0, -L), 0.62 * L);
  const sit = sitAt(-0.02, -0.62, 0.05, 0.1, 0, 0.6, 0.2);
  const bump = t >= SNAP2 + 6 ? 0.03 * Math.exp(-(t - SNAP2 - 6) / 2) * Math.cos((t - SNAP2 - 6) * 1.6) : 0;
  const pelvis = stand.clone().lerp(sit.pelvis, k).add(v(0, bump, 0));
  // feet: the back (chained) foot stays near the radiator, the front one steps out with the lunge
  const fL: FootSpec = footAt(P(0.17, 0.077, 0.02 + 1.12 * Lc + 0.04 * Math.min(0, L)), yaw + 0.12);
  const fR: FootSpec = footAt(P(-0.17, 0.077, -0.04 - 0.08 * Lc), yaw - 0.3 * Lc - 0.12, 0.5 * Lc);
  // knees swing smoothly from forward (standing) to up (sitting on the floor)
  const mix = (a: FootSpec, b: FootSpec, s: 1 | -1): FootSpec => ({ ...b, at: a.at.clone().lerp(b.at, k), yaw: a.yaw + (b.yaw - a.yaw) * k, goal: (a.goal ?? a.at).clone().lerp(b.goal ?? b.at, k), goalW: 1, pitch: (a.pitch ?? 0) * (1 - k), pole: kneePole(s, a.yaw).lerp(b.pole ?? kneePole(s, b.yaw), k).normalize() });
  const feet = k > 0 ? { L: mix(fL, sit.feet.L, 1), R: mix(fR, sit.feet.R, -1) } : { L: fL, R: fR };
  const fc = face(t);
  fc.gaze = t > PLEAD - 3 ? [0, 0] : t > BUZZ - 1 ? [0.2, -0.25] : Lc > 0.3 ? [0.15, -0.35] : [0, -0.05];
  const b = bodyOf({
    pelvis,
    torso: [0.05 + 0.75 * Lc - 0.25 * yank(t) - 0.2 * k + 0.1 * (t > PLEAD - 2 ? 1 : 0), yaw - 0.18 * Lc, 0.08 * Lc],
    armL: armL(t),
    armR: armR(t),
    feet,
    head: [t < DAY4 ? 0.3 : -0.25 * Lc + 0.15 * yank(t) + (t > BUZZ - 1 && t < PLEAD - 2 ? 0.25 : 0), t > BUZZ - 1 && t < PLEAD - 2 ? 0.25 : 0, 0],
    face: fc,
    shrug: 0.15 + 0.3 * (t > PLEAD - 2 ? 1 : 0),
  });
  // the chained right hand: pulled back toward the radiator as the chain goes taut
  if (k < 0.9) {
    const shoulder = pelvis.clone().add(P(-0.2, 0.55, -0.05).sub(P(0, 0, 0)));
    const toward = ANCHOR.clone().sub(shoulder);
    const pull = shoulder.clone().add(toward.multiplyScalar(0.18 + 0.32 * Lc));
    const hang = shoulder.clone().add(v(-0.06, -0.55, 0.05));
    reach(b, 'R', hang.lerp(pull, Math.min(1, 0.25 + 1.2 * Lc)), 1 - k, 'grip');
  }
  // the reaching left hand at full stretch: an inch short of the phone
  if (t >= LUNGE2 - 2 && t < SNAP2) reach(b, 'L', PHONE.clone().add(DIR.clone().multiplyScalar(-0.14)).add(v(0, 0.13 + 0.008 * Math.sin(t * 3.1), 0)), E.out(seg(t, LUNGE2 - 2, LUNGE2 + 2)), 'open');
  return b;
};

// ---------------------------------------------------------------- the chain
const linkMat = () => plain('#6E6E74', { roughness: 0.35, metalness: 0.9, envMapIntensity: 1.4 });
const Y = new THREE.Vector3(0, 1, 0);
const Chain: React.FC<{ from?: THREE.Vector3; f: number }> = ({ from, f }) => {
  if (!from) return null;
  const d = from.distanceTo(ANCHOR);
  const sag = d < CHAIN_LEN ? Math.sqrt(CHAIN_LEN * CHAIN_LEN - d * d) * 0.45 : 0;
  const rattle = f >= RATTLE && f < RATTLE + 8 ? 0.03 * Math.sin((f - RATTLE) * 2.2) * (1 - (f - RATTLE) / 8) : 0;
  const n = 30;
  const pts: THREE.Vector3[] = [];
  for (let i = 0; i <= n; i++) {
    const u = i / n;
    const p = ANCHOR.clone().lerp(from, u);
    p.y -= sag * 4 * u * (1 - u);
    p.x += rattle * Math.sin(Math.PI * u);
    p.y = Math.max(0.012, p.y);
    pts.push(p);
  }
  const q = new THREE.Quaternion();
  const twist = new THREE.Quaternion();
  return (
    <>
      {pts.slice(0, -1).map((p, i) => {
        const dir = pts[i + 1].clone().sub(p).normalize();
        q.setFromUnitVectors(Y, dir);
        twist.setFromAxisAngle(dir, i % 2 ? Math.PI / 2 : 0);
        const qq = twist.clone().multiply(q);
        return (
          <mesh key={i} position={p.clone().lerp(pts[i + 1], 0.5)} quaternion={qq} scale={[1, 1.45, 1]} castShadow material={linkMat()} geometry={geo('radLink', () => new THREE.TorusGeometry(0.019, 0.0055, 8, 16))} />
        );
      })}
    </>
  );
};

// ---------------------------------------------------------------- the phone
const phoneTex = (lit: boolean) =>
  picture(`rad-phone-${lit}`, 256, 512, (c, w, h) => {
    const g = c.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, lit ? '#3B6BFF' : '#151A2E');
    g.addColorStop(1, lit ? '#9B4BFF' : '#0B0D18');
    c.fillStyle = g;
    c.fillRect(0, 0, w, h);
    c.fillStyle = 'rgba(255,255,255,0.85)';
    c.font = `64px ${FONTS.title}`;
    c.textAlign = 'center';
    c.fillText('11:47', w / 2, 110);
    if (lit) {
      c.fillStyle = 'rgba(255,255,255,0.92)';
      c.beginPath();
      c.roundRect(18, 170, w - 36, 120, 22);
      c.fill();
      c.fillStyle = '#1B2140';
      c.font = `30px ${FONTS.title}`;
      c.fillText('WINTER ARC', w / 2, 215);
      c.font = `24px ${FONTS.title}`;
      c.fillText('LOG SOMETHING?', w / 2, 262);
    }
  });
const Phone: React.FC<{ f: number }> = ({ f }) => {
  const lit = f >= BUZZ;
  const buzz = f >= BUZZ && f < BUZZ + 12 ? 0.006 * Math.sin(f * 5.3) : 0;
  const screen = once(`radScreen${lit}`, () => new THREE.MeshStandardMaterial({ map: phoneTex(lit), emissive: '#ffffff', emissiveMap: phoneTex(lit), emissiveIntensity: lit ? 1.1 : 0.35, roughness: 0.25 }));
  return (
    <group position={[PHONE.x + buzz, PHONE.y, PHONE.z]} rotation={[-Math.PI / 2, 0, 0.5 + buzz * 8]}>
      <Box s={[0.078, 0.158, 0.012]} c="#14161E" r={0.008} o={{ m: 0.5, r: 0.3 }} />
      <mesh position={[0, 0, 0.0065]} material={screen} geometry={geo('radScreenGeo', () => new THREE.PlaneGeometry(0.068, 0.142))} />
    </group>
  );
};

// ---------------------------------------------------------------- calendar and tally
const calTex = (day: number) =>
  picture(`rad-cal-${day}`, 512, 640, (c, w, h, r) => {
    c.fillStyle = '#F6F1E4';
    c.fillRect(0, 0, w, h);
    c.fillStyle = '#C9302C';
    c.fillRect(0, 0, w, 150);
    c.fillStyle = '#FFFFFF';
    c.font = `78px ${FONTS.title}`;
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText('DECEMBER', w / 2, 80);
    c.fillStyle = '#2A2230';
    c.font = `110px ${FONTS.title}`;
    c.fillText('DAY', w / 2, 270);
    c.font = `260px ${FONTS.title}`;
    c.fillText(String(day), w / 2, 470);
    for (let i = 0; i < 600; i++) {
      c.fillStyle = `rgba(90,70,40,${r() * 0.05})`;
      c.fillRect(r() * w, r() * h, 3, 3);
    }
  });
const Calendar: React.FC<{ f: number }> = ({ f }) => {
  const day = f < DAY2 ? 1 : f < DAY3 ? 2 : f < DAY4 ? 3 : 4;
  const flipAt = day === 1 ? -99 : [0, 0, DAY2, DAY3, DAY4][day];
  const flip = seg(f, flipAt, flipAt + 4);
  const page = once(`radCal${day}`, () => new THREE.MeshStandardMaterial({ map: calTex(day), roughness: 0.9 }));
  const prev = day > 1 ? once(`radCal${day - 1}`, () => new THREE.MeshStandardMaterial({ map: calTex(day - 1), roughness: 0.9, side: THREE.DoubleSide })) : null;
  return (
    <group position={[0.5, 1.66, -1.375]}>
      <mesh position={[0, 0, 0]} material={page} geometry={geo('radCalGeo', () => new THREE.PlaneGeometry(0.4, 0.5))} />
      {prev && flip < 1 && (
        <group position={[0, 0.25, 0.004]} rotation={[-Math.PI * 0.9 * E.in(flip), 0, 0]}>
          <mesh position={[0, -0.25, 0]} material={prev} geometry={geo('radCalGeo', () => new THREE.PlaneGeometry(0.4, 0.5))} />
        </group>
      )}
      <Box p={[0, 0.262, 0.004]} s={[0.42, 0.03, 0.012]} c="#3A3440" r={0.004} />
      <Box p={[0, 0.3, -0.002]} s={[0.012, 0.03, 0.012]} c="#8A8A90" r={0.002} />
    </group>
  );
};
const Tally: React.FC<{ f: number }> = ({ f }) => (
  <group position={[0.82, 1.66, -1.38]}>
    {[0, 1, 2, 3].map((i) => {
      const k = seg(f, TALLY - 6 + i * 2, TALLY - 4 + i * 2);
      return k > 0 ? <Box key={i} p={[i * 0.055, 0.1 * (1 - k), 0]} s={[0.014, 0.22 * k, 0.004]} c="#EDEBE6" r={0.002} rot={[0, 0, 0.06 * (i - 1.5)]} shadow={false} /> : null;
    })}
  </group>
);

// ---------------------------------------------------------------- props on his side of the room
const RadProps: React.FC<{ shot: Shot; props: { f: number }; rig?: RigView }> = ({ props: { f }, rig }) => {
  const head = rig?.head;
  const hand = rig?.sockets.R;
  const cuffAt = hand ? hand.pos.clone().add(v(0, 0.06, 0).applyQuaternion(hand.q)) : undefined;
  const notif = E.back(seg(f, BUZZ + 2, BUZZ + 6)) * (1 - seg(f, CARD - 4, CARD));
  const inch = E.back(seg(f, LUNGE2 + 4, LUNGE2 + 8)) * (1 - seg(f, SNAP2 - 2, SNAP2));
  return (
    <>
      <Calendar f={f} />
      <Tally f={f} />
      <Chain from={cuffAt} f={f} />
      {hand && (
        <group position={cuffAt} quaternion={hand.q}>
          <mesh rotation={[Math.PI / 2, 0, 0]} castShadow material={linkMat()} geometry={geo('radCuff', () => new THREE.TorusGeometry(0.048, 0.011, 10, 24))} />
        </group>
      )}
      <Phone f={f} />
      {f >= BUZZ && f < BUZZ + 26 && <Halo p={PHONE.clone().add(v(0, 0.06, 0))} s={0.5 * (1 + 0.3 * Math.sin(f * 1.5))} c="#7A8CFF" i={0.9} id="radPhoneGlow" />}
      {f >= BUZZ && <pointLight position={PHONE.clone().add(v(0, 0.2, 0))} color="#8C9CFF" intensity={1.2} distance={1.6} decay={2} />}
      {notif > 0.01 && (
        <group position={[PHONE.x, PHONE.y + 0.3, PHONE.z - 0.05]} rotation={[0, -0.5, 0]} scale={notif}>
          <Sign w={0.52} h={0.12} text="WINTER ARC: LOG SOMETHING?" bg="#FFFFFF" fg="#1B2140" depth={0.02} glow={0.4} radius={50} />
        </group>
      )}
      {inch > 0.01 && (
        <group position={[PHONE.x - 0.2, PHONE.y + 0.32, PHONE.z - 0.12]} rotation={[0, -0.5, 0]} scale={inch}>
          <Sign w={0.26} h={0.085} text="1 INCH" bg="#FFD064" fg="#2A2230" depth={0.015} radius={30} />
        </group>
      )}
      {head && f < CARD && (
        <group position={[head.pos.x, head.pos.y + 0.4, head.pos.z]} scale={E.back(seg(f, RATTLE, RATTLE + 5)) * (1 - seg(f, CARD - 6, CARD))}>
          <Sign w={0.48} h={0.16} text="JAKE" bg="#6B7689" fg="#FFFFFF" depth={0.03} glow={0.2} radius={40} />
        </group>
      )}
      {/* the clank: a spark at the radiator end */}
      {[SNAP1, SNAP2].map((s) => (f >= s && f < s + 6 ? <Halo key={s} p={ANCHOR} s={0.5 * (1 - (f - s) / 6)} c="#FFE6A8" i={1.4} id={`radClank${s}`} /> : null))}
    </>
  );
};

// ---------------------------------------------------------------- the basement
const Radiator: React.FC = () => {
  const iron = plain('#8C7E70', { roughness: 0.55, metalness: 0.75, envMapIntensity: 1.2 });
  return (
    <group position={[-0.62, 0, -1.2]}>
      {Array.from({ length: 11 }, (_, i) => (
        <group key={i} position={[-0.4 + i * 0.08, 0, 0]}>
          <mesh position={[0, 0.42, 0]} castShadow receiveShadow material={iron} geometry={geo('radFin', () => new THREE.CapsuleGeometry(0.03, 0.62, 6, 12))} />
          <mesh position={[0, 0.42, 0.05]} castShadow material={iron} geometry={geo('radFinB', () => new THREE.CapsuleGeometry(0.02, 0.58, 6, 10))} />
        </group>
      ))}
      <mesh position={[0, 0.76, 0]} rotation={[0, 0, Math.PI / 2]} material={iron} geometry={geo('radTop', () => new THREE.CylinderGeometry(0.03, 0.03, 0.9, 12))} />
      <mesh position={[0, 0.1, 0]} rotation={[0, 0, Math.PI / 2]} material={iron} geometry={geo('radBot', () => new THREE.CylinderGeometry(0.03, 0.03, 0.9, 12))} />
      {[-0.4, 0.4].map((x) => (
        <Box key={x} p={[x, 0.03, 0]} s={[0.07, 0.06, 0.12]} c="#5A5048" r={0.01} />
      ))}
      {/* pipe to the ceiling and the valve */}
      <mesh position={[-0.5, 1.6, -0.08]} material={plain('#7A6E64', { roughness: 0.5, metalness: 0.7 })} geometry={geo('radPipe', () => new THREE.CylinderGeometry(0.025, 0.025, 2.0, 12))} />
      <mesh position={[0.48, 0.76, 0]} material={plain('#B8322E', { roughness: 0.5 })} rotation={[0, 0, Math.PI / 2]} geometry={geo('radValve', () => new THREE.TorusGeometry(0.045, 0.009, 8, 18))} />
    </group>
  );
};
const nightTex = () =>
  picture('rad-night', 512, 256, (c, w, h, r) => {
    const g = c.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#0B1430');
    g.addColorStop(1, '#2A3866');
    c.fillStyle = g;
    c.fillRect(0, 0, w, h);
    for (let i = 0; i < 60; i++) {
      c.fillStyle = `rgba(255,255,255,${0.3 + r() * 0.6})`;
      c.beginPath();
      c.arc(r() * w, r() * h * 0.8, 1 + r() * 2, 0, Math.PI * 2);
      c.fill();
    }
    c.fillStyle = '#E9EEF8';
    c.beginPath();
    c.moveTo(0, h);
    for (let x = 0; x <= w; x += 32) c.lineTo(x, h * 0.72 - 18 * Math.sin(x * 0.02) - r() * 10);
    c.lineTo(w, h);
    c.fill();
  });
const Set: React.FC<{ f: number }> = ({ f }) => {
  const wall = surface('radBlock', brick({ h: 220, s: 6, l: 46, mortar: '#4E4B48', seed: 12, soot: 0.3 }), { bumpScale: 1.2, roughness: 0.95 });
  const floor = surface('radFloor', slabs({ base: '#6E6A64', seed: 17 }), { roughness: 0.8, bumpScale: 0.5 });
  const wood = surface('radJoist', planks({ hue: 30, light: 34, sat: 30, n: 4, seed: 7, weather: 0.6 }), { roughness: 0.9 });
  const night = once('radNight', () => new THREE.MeshBasicMaterial({ map: nightTex() }));
  const sway = 0.06 * Math.sin(f * 0.07) + (f >= SNAP1 ? 0.08 * Math.exp(-(f - SNAP1) / 10) * Math.sin((f - SNAP1) * 0.5) : 0) + (f >= SNAP2 ? 0.1 * Math.exp(-(f - SNAP2) / 10) * Math.sin((f - SNAP2) * 0.5) : 0);
  const bulb = v(0.15 + Math.sin(sway) * 0.5, 2.48 - 0.5 * Math.cos(sway), -0.2);
  const flick = 1 - 0.25 * (f >= SNAP2 && f < SNAP2 + 5 ? 1 : 0) - 0.15 * (Math.sin(f * 1.7) > 0.97 ? 1 : 0);
  const r = rng(5);
  const boxes = Array.from({ length: 5 }, (_, i) => ({ p: [1.75 + (i % 2) * 0.05 - (i > 2 ? 0.55 : 0), 0.22 + Math.floor((i % 3) / 2) * 0.44, -1.0 + (i > 2 ? 0.1 : 0)] as [number, number, number], s: [0.55 + r() * 0.1, 0.44, 0.42] as [number, number, number], rot: r() * 0.2 - 0.1 }));
  return (
    <>
      <color attach="background" args={['#05060A']} />
      {/* light: one warm bare bulb swinging on its cord, cold streetlight through the high window, a dim blue fill */}
      <hemisphereLight args={['#3C4868', '#20160F', 0.75]} />
      <pointLight position={bulb} color="#FFC27A" intensity={11 * flick} distance={0} decay={2} castShadow shadow-mapSize={[1024, 1024]} shadow-bias={-0.0005} />
      <spotLight position={[1.4, 2.6, -1.7]} target-position={[0.4, 0, 0.6]} angle={0.45} penumbra={0.6} color="#9FB8FF" intensity={22} distance={0} decay={2} />
      <directionalLight position={[1.5, 2.2, 4]} color="#8FA0D8" intensity={0.7} />
      <Cone from={[1.4, 2.3, -1.38]} to={[0.5, 0, 0.5]} r={0.9} r0={0.32} color="#B8CCFF" k={0.12} />
      <Halo p={bulb} s={0.6 * flick} c="#FFD9A0" i={1.4} id="radBulb" />
      <mesh position={bulb} material={plain('#FFF1D6', { emissive: '#FFD9A0', emissiveIntensity: 3 })} geometry={geo('radBulbGeo', () => new THREE.SphereGeometry(0.05, 16, 12))} />
      <mesh position={[(bulb.x + 0.15) / 2, (bulb.y + 2.98) / 2, -0.2]} rotation={[0, 0, sway]} material={plain('#1A1A1A')} geometry={geo('radCord', () => new THREE.CylinderGeometry(0.005, 0.005, 0.5, 6))} />
      {/* floor, walls, joists */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, 0]} material={floor} receiveShadow geometry={geo('radFloorGeo', () => metric(new THREE.PlaneGeometry(9, 9), 2.4))} />
      <mesh position={[0, 1.5, -1.4]} material={wall} receiveShadow geometry={geo('radBack', () => metric(new THREE.PlaneGeometry(9, 3.0), 3.6))} />
      {[-1, 1].map((s) => (
        <mesh key={s} position={[s * 2.4, 1.5, 1.0]} rotation={[0, -s * Math.PI / 2, 0]} material={wall} receiveShadow geometry={geo('radSide', () => metric(new THREE.PlaneGeometry(5, 3.0), 3.6))} />
      ))}
      <mesh position={[0, 3.0, 0.5]} rotation={[Math.PI / 2, 0, 0]} material={plain('#2A2420', { roughness: 1 })} geometry={geo('radCeil', () => new THREE.PlaneGeometry(9, 5))} />
      {[-1.8, -0.9, 0, 0.9, 1.8].map((x) => (
        <mesh key={x} position={[x, 2.9, 0.4]} material={wood} castShadow geometry={geo('radJoistGeo', () => metric(new THREE.BoxGeometry(0.1, 0.2, 4.0), 1.5))} />
      ))}
      {/* the high window with snow against it */}
      <group position={[1.4, 2.35, -1.38]}>
        <Box s={[0.9, 0.44, 0.05]} c="#3A3632" r={0.01} />
        <mesh position={[0, 0, 0.028]} material={night} geometry={geo('radWin', () => new THREE.PlaneGeometry(0.8, 0.34))} />
        <Box p={[0, 0, 0.035]} s={[0.025, 0.34, 0.01]} c="#3A3632" r={0.003} />
        <Halo p={[0.25, 0.05, 0.1]} s={0.6} c="#B8CCFF" i={0.6} id="radStreet" />
      </group>
      <Radiator />
      {/* the stool with the phone on it */}
      <group position={[STOOL.x, 0, STOOL.z]}>
        <mesh position={[0, 0.55, 0]} castShadow receiveShadow material={plain('#8A5A36', { roughness: 0.6 })} geometry={geo('radSeat', () => new THREE.CylinderGeometry(0.18, 0.18, 0.04, 24))} />
        {[0, 1, 2, 3].map((i) => {
          const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
          return <mesh key={i} position={[Math.cos(a) * 0.12, 0.27, Math.sin(a) * 0.12]} rotation={[Math.sin(a) * 0.12, 0, -Math.cos(a) * 0.12]} castShadow material={plain('#6E4426', { roughness: 0.7 })} geometry={geo('radLeg', () => new THREE.CylinderGeometry(0.018, 0.018, 0.55, 8))} />;
        })}
      </group>
      {/* the rest of the basement: water heater, boxes, a shelf of paint tins, an old armchair */}
      <Cyl p={[-1.85, 0.75, -0.85]} r={0.3} h={1.5} c="#D6D2C8" o={{ r: 0.45, m: 0.2 }} />
      <Box p={[-1.85, 0.35, -0.53]} s={[0.12, 0.08, 0.04]} c="#C9302C" r={0.01} />
      {boxes.map((b, i) => (
        <Box key={i} p={b.p} s={b.s} c={['#B08A5C', '#A27D50', '#BC9566'][i % 3]} r={0.01} rot={[0, b.rot, 0]} o={{ r: 0.95 }} />
      ))}
      <group position={[-1.0, 0, -1.25]}>
        {[0.5, 1.0, 1.5].map((y) => (
          <Box key={y} p={[-0.65, y, 0]} s={[0.7, 0.03, 0.26]} c="#5E4630" r={0.004} />
        ))}
        {[0, 1, 2, 3, 4].map((i) => (
          <Cyl key={i} p={[-0.9 + i * 0.13, i % 2 ? 1.08 : 1.58, 0]} r={0.05} h={0.12} c={['#C9302C', '#2F66E6', '#E8C547', '#7AA36B', '#D6D2C8'][i]} o={{ r: 0.5, m: 0.4 }} />
        ))}
      </group>
      <group position={[-1.75, 0, 0.6]} rotation={[0, 0.9, 0]}>
        <Box p={[0, 0.25, 0]} s={[0.8, 0.4, 0.75]} c="#5A3A4E" r={0.1} o={{ r: 1 }} />
        <Box p={[0, 0.62, -0.3]} s={[0.8, 0.6, 0.18]} c="#5A3A4E" r={0.08} o={{ r: 1 }} />
        {[-1, 1].map((s) => (
          <Box key={s} p={[s * 0.36, 0.52, 0]} s={[0.12, 0.25, 0.7]} c="#4E3244" r={0.05} o={{ r: 1 }} />
        ))}
      </group>
      <Sign p={[-1.25, 1.95, -1.37]} w={0.6} h={0.2} text="NO DAYS OFF" bg="#2A2A33" fg="#FFD064" depth={0.01} border={null} />
    </>
  );
};

export const radiator: ClipDef<{ f: number }> = {
  id: 'joke-radiator-3d',
  set: 'custom',
  Set,
  envAt: [0, 1.2, 0],
  remap: makeRemap(),
  character: 'blender',
  camera: camDef(
    {
      az: [[0, 0], [RATTLE - 2, 0], [RATTLE + 6, -20], [LUNGE1 + 4, -32], [SNAP1, -36], [LUNGE2, -42], [SNAP2, -34], [BUZZ - 1, -28], [PLEAD - 4, -30], [PLEAD, -26], [165, -22]],
      y: [[0, 1.68], [RATTLE - 2, 1.7], [RATTLE + 6, 1.55], [LUNGE2, 1.35], [SNAP2 + 4, 1.45], [BUZZ - 1, 1.15], [PLEAD - 4, 1.15], [PLEAD, 1.05], [165, 1.4]],
      dist: [[0, 1.55], [DAY4, 1.75], [RATTLE + 6, 4.4], [LUNGE1 + 6, 4.0], [SNAP1 + 4, 4.3], [LUNGE2, 3.4], [SNAP2 - 2, 3.1], [SNAP2 + 4, 3.8], [BUZZ - 1, 1.7], [PLEAD - 4, 1.8], [PLEAD, 2.5], [165, 4.0]],
      ty: [[0, 1.66], [RATTLE - 2, 1.66], [RATTLE + 6, 0.9], [LUNGE2, 0.85], [SNAP2 + 4, 0.7], [BUZZ - 1, 0.72], [PLEAD - 4, 0.72], [PLEAD, 0.62], [165, 0.8]],
      tx: [[0, 0.66], [RATTLE - 2, 0.66], [RATTLE + 6, 0.1], [LUNGE2, 0.3], [SNAP2 + 4, 0.15], [BUZZ - 1, 0.6], [PLEAD - 4, 0.58], [PLEAD, 0.0], [165, 0.1]],
      tz: [[0, -1.38], [RATTLE - 2, -1.38], [RATTLE + 6, -0.2], [LUNGE2, 0.1], [SNAP2 + 4, -0.2], [BUZZ - 1, 0.5], [PLEAD - 4, 0.5], [PLEAD, -0.45], [165, -0.1]],
      fov: [[0, 40], [165, 40]],
    },
    [[RATTLE, 0.15], [SNAP1, 0.5], [SNAP2, 0.7], [BUZZ, 0.15]],
    [SNAP1, SNAP2],
  ),
  state: ({ t, f }: Shot) => ({ body: jake(t), props: { f } }),
  Props: RadProps,
  words: [
    { f: SNAP1 - 1, text: 'CLANK!', x: 300, y: 1240, size: 140, rot: -8, dur: 16 },
    { f: LUNGE2, text: 'SO CLOSE', x: 600, y: 700, size: 110, rot: -4, dur: 20 },
    { f: SNAP2 - 1, text: 'CLANK!!', x: 330, y: 1180, size: 150, rot: 6, color: '#FFD064', dur: 9 },
    { f: BUZZ, text: 'BZZT', x: 860, y: 1500, size: 90, rot: 10, color: '#FFD064', dur: 11 },
    { f: PLEAD, text: 'LOG IT FOR ME??', x: 540, y: 560, size: 84, rot: -4, color: '#DCE2EC', dur: 16 },
  ],
  shorts: true,
  cardLift: 0.12,
  card: { kind: 'ribbon', title: 'THE RADIATOR', start: CARD, pts: '4', unit: 'DAYS', caption: 'JAKE: 4 DAYS, 0 LOGS', color: '#6B7689', dark: '#454E5E', light: '#DCE2EC' },
  fx: fxHits([[SNAP1, 0.35], [SNAP2, 0.5]], { bloom: 0.6 }),
};
