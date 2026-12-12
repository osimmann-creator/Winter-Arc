import React, { useMemo } from 'react';
import * as THREE from 'three';
import { RigView } from '../blender/rig';
import { cameraAt } from '../kit/camera';
import { E, noise1, rng, seg } from '../kit/math';
import { ArmPose, armTrack, v } from '../kit/moves';
import { BodySpec, FootSpec, faceTimeline, makeRemap } from '../kit/rig';
import { CastView, ClipDef, Shot } from '../kit/stage';
import { ARM, Box, Sign, bodyOf, camDef, fxHits, pelvisY, reach, sitAt, stance } from './kit';
import { FONTS, Halo, Puff, Puffs, geo, metric, once, picture, planks, plain, stucco, surface } from './look';
import { Cap, OnHead } from './wear';

// joke-crashout-3d · Crash Out KNR. Late night on the couch, Connor scrolls.
// A post comes in (ping 20, hmm.), he holds it up to us: CAP! (36), and a
// baseball cap pops out of the phone onto his head. He's up (44), shaking,
// the room goes red with his heartbeat (RAGE 50), steam out of his ears,
// then he blows (CRASH OUT! 66): cap, cushions and popcorn go flying. He
// throws the phone at us (74) and it cracks the lens (THAT'S CAP!! 80).
// AAARGH (98) and he flops back on the couch. Card at 120.

const PING = 20;
const CAP = 36;
const UP = 44;
const RAGE = 50;
const BOOM = 66;
const THROW = 74;
const SMASH = 80;
const AARGH = 98;
const FLOP = 106;
const CARD = 120;

const SEAT_Z = -0.48;
const STAND_Z = 0.1;
const RED = '#E2384D';

// ---------------------------------------------------------------- Connor
const rest: ArmPose = { at: [0.2, -0.22, 0.36], axis: [0, 0, 1], pole: [1, 0.4, -0.4], shape: 'open', palm: [0, -1, 0] };
const scroll: ArmPose = { ...ARM.phone, at: [0.08, 0.3, 0.38] };
const showIt: ArmPose = { at: [0.2, 0.34, 0.54], axis: [0, 1, 0], pole: [1, -0.6, -0.2], shape: 'grip', palm: [0, 0, 1] };
const fist: ArmPose = { at: [0.3, -0.12, 0.18], axis: [0, -1, 0], pole: [1, 0.3, -0.6], shape: 'fist', palm: [-1, 0, 0] };
const rageUp: ArmPose = { ...ARM.up, at: [0.6, 1.1, 0.1] };
const windUp: ArmPose = { at: [0.44, 0.62, -0.3], axis: [0, 1, 0], pole: [1, -0.4, -0.6], shape: 'grip', palm: [0, 0, 1] };
const release: ArmPose = { at: [0.3, 0.28, 0.62], axis: [0, 0, 1], pole: [1, -0.5, 0], shape: 'open', palm: [0, -0.4, 1] };

const armR = armTrack([[0, scroll], [CAP - 4, showIt, 4], [CAP + 6, scroll, 5], [UP, scroll, 4], [RAGE, fist, 4], [BOOM - 1, rageUp, 2], [THROW - 5, windUp, 4], [THROW, release, 2], [SMASH + 4, ARM.point, 6], [AARGH - 4, ARM.hang, 4], [FLOP, ARM.hang, 6]]);
const armL = armTrack([[0, rest], [UP, ARM.hang, 4], [RAGE, fist, 4], [BOOM - 1, rageUp, 2], [THROW - 5, fist, 4], [SMASH + 4, ARM.hips, 6], [AARGH - 4, ARM.panic, 3], [FLOP, ARM.hang, 6]]);
const face = faceTimeline(
  [[0, 'breath'], [PING, 'focus'], [CAP - 3, 'cocky'], [CAP + 8, 'focus'], [UP, 'grit'], [RAGE, 'strain'], [BOOM - 1, 'panic'], [BOOM + 6, 'grit'], [SMASH, 'wow'], [SMASH + 6, 'grit'], [AARGH - 2, 'panic'], [FLOP + 2, 'wince'], [CARD - 6, 'breath']],
  { blinks: [12, 30, 90, 134, 150] },
);

/** 0 sitting, 1 standing */
const standK = (t: number) => E.inOut(seg(t, UP, UP + 5)) * (1 - E.inOut(seg(t, FLOP - 2, FLOP + 5)));
/** the rage: 0 calm, 1 boiling */
const rageK = (t: number) => E.inOut(seg(t, RAGE - 4, RAGE + 6)) * (1 - E.inOut(seg(t, FLOP - 2, FLOP + 10)));
const beat = (t: number) => [RAGE, RAGE + 7, RAGE + 13, RAGE + 18].reduce((a, b) => a + (t >= b ? Math.exp(-(t - b) / 2.2) : 0), 0);

const mixFoot = (a: FootSpec, b: FootSpec, k: number): FootSpec => ({
  ...a,
  at: a.at.clone().lerp(b.at, k),
  yaw: a.yaw + (b.yaw - a.yaw) * k,
  pitch: (a.pitch ?? 0) * (1 - k),
  goal: a.goal ? a.goal.clone().lerp(b.at, k) : undefined,
  goalW: (a.goalW ?? 0) * (1 - k),
});

const body = (t: number): BodySpec => {
  const sit = sitAt(0, SEAT_Z, 0, 0.46, 0, 0.5, 0.12);
  const k = standK(t);
  const stand = stance(0, STAND_Z, 0, 0.19);
  const r = rageK(t);
  const shiver = r * (1 - seg(t, BOOM - 1, BOOM + 2) * 0.5);
  const jx = noise1(t * 1.9, 1) * 0.012 * shiver;
  const hop = 0.06 * Math.sin(Math.PI * seg(t, UP, UP + 5)) + 0.05 * Math.sin(Math.PI * seg(t, BOOM - 2, BOOM + 6));
  const flopBounce = t > FLOP + 4 ? -0.03 * Math.exp(-(t - FLOP - 4) / 3) * Math.cos((t - FLOP - 4) * 1.2) : 0;
  const standPelvis = v(jx, pelvisY(1.02 - 0.05 * r) + hop, STAND_Z - 0.02);
  const pelvis = sit.pelvis.clone().lerp(standPelvis, k).add(v(0, flopBounce, 0));
  const ping = E.out(seg(t, PING, PING + 4)) * (1 - E.inOut(seg(t, UP - 2, UP + 2)));
  const show = E.inOut(seg(t, CAP - 4, CAP)) * (1 - E.inOut(seg(t, CAP + 6, CAP + 11)));
  const boom = Math.sin(Math.PI * seg(t, BOOM - 2, BOOM + 9));
  const wind = E.inOut(seg(t, THROW - 5, THROW - 1)) * (1 - E.out(seg(t, THROW - 1, THROW + 2)));
  const follow = E.out(seg(t, THROW - 1, THROW + 2)) * (1 - E.inOut(seg(t, THROW + 6, SMASH + 6)));
  const aargh = Math.sin(Math.PI * seg(t, AARGH - 3, AARGH + 8));
  const flop = 1 - k;
  const sitLean = t < UP ? -0.14 + 0.24 * ping : -0.2 * E.inOut(seg(t, FLOP + 2, FLOP + 8));
  const pitch = sitLean * (1 - k) + k * (0.04 + 0.16 * r - 0.3 * boom - 0.12 * wind + 0.25 * follow - 0.2 * aargh);
  const yaw = -0.55 * wind + 0.45 * follow + noise1(t * 0.06, 2) * 0.03 + noise1(t * 1.4, 3) * 0.03 * shiver;
  const fc = face(t);
  fc.gaze = t < UP && show < 0.5 ? [0, -0.36] : [noise1(t * 1.5, 4) * 0.06 * shiver, 0.02];
  const b = bodyOf({
    pelvis,
    torso: [pitch, yaw, noise1(t * 1.6, 5) * 0.03 * shiver],
    armL: armL(t),
    armR: armR(t),
    feet: { L: mixFoot(sit.feet.L, stand.L, k), R: mixFoot(sit.feet.R, stand.R, k) },
    head: [
      (t < UP ? 0.42 * (1 - show) + 0.05 : 0.14 * r) - 0.45 * boom - 0.4 * aargh - 0.32 * E.inOut(seg(t, FLOP + 2, FLOP + 9)) * flop,
      yaw * 0.4 + noise1(t * 1.7, 6) * 0.06 * shiver,
      noise1(t * 1.3, 7) * 0.05 * shiver,
    ],
    face: fc,
    shrug: 0.1 + 0.3 * r + 0.25 * boom,
  });
  // AAARGH: the heel of his hand to his forehead
  const slap = E.inOut(seg(t, AARGH - 3, AARGH)) * (1 - E.inOut(seg(t, AARGH + 6, AARGH + 10)));
  if (slap > 0) reach(b, 'R', v(-0.03, 1.79, STAND_Z + 0.16), slap, 'open');
  // sitting: his free hand rests on his thigh instead of hanging between his knees
  const thigh = 1 - E.inOut(seg(t, UP - 3, UP + 1));
  if (thigh > 0) reach(b, 'L', v(0.2, 0.66, SEAT_Z + 0.2), thigh, 'open');
  // the flop: both hands drop onto the cushions beside him
  const flopK = E.inOut(seg(t, FLOP - 1, FLOP + 6));
  if (flopK > 0) {
    reach(b, 'L', v(0.46, 0.52, SEAT_Z + 0.04), flopK, 'open');
    reach(b, 'R', v(-0.46, 0.52, SEAT_Z + 0.04), flopK, 'open');
  }
  return b;
};

// ---------------------------------------------------------------- the phone and the post on it
const postTex = () =>
  picture('crash-post', 256, 512, (c, w, h) => {
    c.fillStyle = '#0E1018';
    c.fillRect(0, 0, w, h);
    c.fillStyle = '#1A1E2C';
    c.fillRect(0, 0, w, 54);
    c.font = `30px ${FONTS.title}`;
    c.fillStyle = '#FFD064';
    c.textAlign = 'left';
    c.fillText('WINTER ARC', 16, 38);
    // the post
    c.fillStyle = '#FFFFFF';
    c.beginPath();
    c.arc(42, 96, 24, 0, Math.PI * 2);
    c.fillStyle = '#EE5982';
    c.fill();
    c.fillStyle = '#FFFFFF';
    c.font = `26px ${FONTS.title}`;
    c.fillText('DEAN', 76, 92);
    c.fillStyle = '#9AA3B8';
    c.font = `18px ${FONTS.title}`;
    c.fillText('just now', 76, 114);
    const g = c.createLinearGradient(0, 140, 0, 360);
    g.addColorStop(0, '#3A6AD9');
    g.addColorStop(1, '#7254DC');
    c.fillStyle = g;
    c.fillRect(16, 136, w - 32, 220);
    c.fillStyle = '#FFFFFF';
    c.font = `40px ${FONTS.title}`;
    c.textAlign = 'center';
    c.fillText('10 MILE', w / 2, 220);
    c.fillText('RUN', w / 2, 266);
    c.font = `28px ${FONTS.title}`;
    c.fillText('6:02 / MI', w / 2, 316);
    c.textAlign = 'left';
    c.fillStyle = '#6CD98C';
    c.font = `34px ${FONTS.title}`;
    c.fillText('+5 PTS', 18, 404);
    c.fillStyle = '#9AA3B8';
    c.font = `22px ${FONTS.title}`;
    c.fillText('♥ 4    💬 1', 18, 450);
  });
const capStamp = () =>
  picture('crash-stamp', 256, 128, (c, w, h) => {
    c.clearRect(0, 0, w, h);
    c.strokeStyle = RED;
    c.lineWidth = 12;
    c.strokeRect(10, 10, w - 20, h - 20);
    c.font = `88px ${FONTS.title}`;
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillStyle = RED;
    c.fillText('CAP', w / 2, h / 2 + 6);
  });
const Phone: React.FC<{ f: number }> = ({ f }) => {
  const screen = once('crashScreen', () => new THREE.MeshStandardMaterial({ map: postTex(), emissive: '#ffffff', emissiveMap: postTex(), emissiveIntensity: 0.55, roughness: 0.25 }));
  const stamp = once('crashStamp', () => new THREE.MeshBasicMaterial({ map: capStamp(), transparent: true, depthWrite: false }));
  const st = E.back(seg(f, CAP, CAP + 3));
  return (
    <group>
      <Box s={[0.078, 0.158, 0.012]} c="#14161E" r={0.008} o={{ m: 0.5, r: 0.3 }} />
      <mesh position={[0, 0, 0.0065]} material={screen} geometry={geo('crashScreenGeo', () => new THREE.PlaneGeometry(0.068, 0.142))} />
      {st > 0.01 && <mesh position={[0, 0.005, 0.008]} rotation={[0, 0, -0.3]} scale={st} material={stamp} geometry={geo('crashStampGeo', () => new THREE.PlaneGeometry(0.066, 0.033))} />}
    </group>
  );
};

/** the crack on the lens where the phone hits */
const crackTex = () =>
  picture('crash-crack', 1024, 1024, (c, w, h, r) => {
    c.clearRect(0, 0, w, h);
    const cx = w / 2;
    const cy = h / 2;
    c.strokeStyle = 'rgba(255,255,255,0.95)';
    c.lineCap = 'round';
    for (let i = 0; i < 16; i++) {
      let a = (i / 16) * Math.PI * 2 + r() * 0.3;
      let x = cx;
      let y = cy;
      c.lineWidth = 5;
      c.beginPath();
      c.moveTo(x, y);
      const n = 6 + Math.floor(r() * 5);
      for (let k = 0; k < n; k++) {
        a += (r() - 0.5) * 0.5;
        const L = 30 + r() * 70;
        x += Math.cos(a) * L;
        y += Math.sin(a) * L;
        c.lineTo(x, y);
        c.lineWidth = Math.max(1.5, 5 - k * 0.6);
      }
      c.stroke();
    }
    // rings
    for (const R of [70, 150, 250]) {
      c.lineWidth = 2.5;
      c.beginPath();
      for (let i = 0; i <= 40; i++) {
        const a = (i / 40) * Math.PI * 2;
        const rr = R * (0.85 + r() * 0.3);
        const x = cx + Math.cos(a) * rr;
        const y = cy + Math.sin(a) * rr;
        if (i === 0 || r() < 0.25) c.moveTo(x, y);
        else c.lineTo(x, y);
      }
      c.stroke();
    }
    const g = c.createRadialGradient(cx, cy, 0, cx, cy, 70);
    g.addColorStop(0, 'rgba(255,255,255,0.35)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    c.fillStyle = g;
    c.fillRect(0, 0, w, h);
  });

// ---------------------------------------------------------------- steam, popcorn, cushions
const STEAM: Puff[] = [-1, 1].flatMap((side) =>
  [0, 1, 2, 3, 4, 5].map((i) => ({ at: v(side * 0.1, 1.7, STAND_Z + 0.04), f0: RAGE + 2 + i * 3, dir: v(side * 0.5, 1.2, 0.1), life: 14, size: 0.07, grow: 2.6, alpha: 0.55, n: 3, rise: 0.4, seed: 700 + i * 2 + (side > 0 ? 1 : 0) })),
);
const BOWL = v(0.35, 0.58, 0.65);
const POPCORN = (() => {
  const r = rng(91);
  return Array.from({ length: 36 }, () => ({ d: v((r() - 0.5) * 2.4, 1.6 + r() * 1.8, (r() - 0.3) * 1.8), s: 0.014 + r() * 0.01, rest: v((r() - 0.5) * 1.8, 0, 0.3 + r() * 1.2) }));
})();
const Popcorn: React.FC<{ f: number }> = ({ f }) => {
  const m = plain('#FFF1C9', { roughness: 0.9, emissive: '#3A2A10' });
  const a = (f - BOOM) / 30;
  return (
    <>
      {POPCORN.map((p, i) => {
        if (a <= 0) {
          // still in the bowl
          const q = rng(i + 300);
          return <mesh key={i} position={BOWL.clone().add(v((q() - 0.5) * 0.18, 0.06 + q() * 0.05, (q() - 0.5) * 0.18))} scale={p.s} material={m} geometry={geo('popcorn', () => new THREE.IcosahedronGeometry(1, 0))} />;
        }
        const y = BOWL.y + 0.08 + p.d.y * a - 4.9 * a * a;
        const pos = y > 0.015 ? BOWL.clone().add(v(p.d.x * a, 0, p.d.z * a)).setY(y) : BOWL.clone().add(v(p.d.x * a, 0, p.d.z * a)).setY(0.015);
        return <mesh key={i} position={pos} rotation={[a * 9, a * 7, 0]} scale={p.s} material={m} geometry={geo('popcorn', () => new THREE.IcosahedronGeometry(1, 0))} />;
      })}
    </>
  );
};
/** a throw pillow knocked flying at the blast, landing on the rug */
const pillowAt = (f: number, from: THREE.Vector3, vel: THREE.Vector3, spin: number) => {
  const a = (f - BOOM) / 30;
  if (a <= 0) return { p: from, r: [-0.25, 0, 0.12] as [number, number, number] };
  const tl = (vel.y + Math.sqrt(vel.y * vel.y + 2 * 9.8 * (from.y - 0.08))) / 9.8;
  const u = Math.min(a, tl);
  const p = from.clone().add(vel.clone().multiplyScalar(u)).add(v(0, -4.9 * u * u, 0));
  return { p, r: (a < tl ? [spin * u * 8, spin * u * 5, 0.3] : [Math.PI / 2 - 0.2, spin, 0]) as [number, number, number] };
};
const Pillow: React.FC<{ c: string; p: THREE.Vector3; r: [number, number, number] }> = ({ c, p, r }) => (
  <group position={p} rotation={r}>
    <Box s={[0.4, 0.38, 0.13]} c={c} r={0.06} o={{ r: 0.95 }} />
  </group>
);

type Props = { f: number };
const CrashProps: React.FC<{ shot: Shot; props: Props; rig?: RigView; cast?: CastView[] }> = ({ shot, props: { f }, rig }) => {
  const hand = rig?.sockets.R;
  const start = rig?.samples.get(THROW)?.R ?? hand;
  const head = rig?.head;
  const lens = useMemo(() => cameraAt(crash.camera, SMASH), []);
  // the phone: in his hand, thrown at 74, hits the lens at 80, then drops away
  let phone: { pos: THREE.Vector3; q?: THREE.Quaternion; rot?: [number, number, number]; s: number } | null = hand ? { pos: hand.pos.clone(), q: hand.q, s: 1 } : null;
  const fwd = lens.target.clone().sub(lens.pos).normalize();
  const hit = lens.pos.clone().add(fwd.clone().multiplyScalar(0.3)).add(v(0.03, 0.045, 0));
  if (start && f >= THROW) {
    if (f < SMASH) {
      const u = (f - THROW) / (SMASH - THROW);
      const p = start.pos.clone().lerp(hit, E.in(u) * 0.6 + u * 0.4);
      p.y += 0.25 * Math.sin(Math.PI * u);
      phone = { pos: p, rot: [u * 9, u * 6, u * 3], s: 1 };
    } else {
      phone = null; // it went into the lens
    }
  }
  const capOn = f >= CAP + 8 && f < BOOM;
  const capFly = f >= CAP && f < CAP + 8;
  const blast = (f - BOOM) / 30;
  // the crack, glued to the lens
  const cam = shot.cam;
  const cf = cam.target.clone().sub(cam.pos).normalize();
  const crackP = cam.pos.clone().add(cf.clone().multiplyScalar(0.3));
  const crackQ = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().lookAt(cam.pos, cam.target, new THREE.Vector3(0, 1, 0)));
  const crackM = once('crashCrackMat', () => new THREE.MeshBasicMaterial({ map: crackTex(), transparent: true, depthTest: false, depthWrite: false, toneMapped: false }));
  const cracked = f >= SMASH;
  const pl = pillowAt(f, v(-0.82, 0.7, -0.85), v(-0.9, 2.2, 1.2), 1);
  const pr = pillowAt(f, v(0.82, 0.7, -0.85), v(1.1, 2.6, 0.9), -1);
  return (
    <>
      {phone && (
        <group position={phone.pos} quaternion={phone.q} rotation={phone.rot} scale={phone.s}>
          <Phone f={f} />
        </group>
      )}
      {/* his face lit blue by the phone while he sits */}
      {hand && f < UP + 4 && <pointLight position={hand.pos.clone().add(v(0, 0.12, 0.1))} color="#9CC8FF" intensity={0.6 * seg(f, 0, 3) + 0.8 * Math.exp(-Math.abs(f - PING) / 4)} distance={1.2} decay={2} />}
      {/* CAP: a cap pops out of the phone and lands on his head */}
      {capFly && hand && head && (() => {
        const u = (f - CAP) / 8;
        const p = hand.pos.clone().lerp(head.pos.clone().add(v(0, 0.12, 0)), E.inOut(u));
        p.y += 0.5 * Math.sin(Math.PI * u);
        return (
          <group position={p} rotation={[0.3, u * 12, 0]} scale={0.4 + 0.6 * u}>
            <Cap c={RED} dark="#9E1F30" />
          </group>
        );
      })()}
      {capOn && head && (
        <OnHead head={head} at={[0, 0.115 + 0.05 * Math.exp(-(f - CAP - 8) / 2), -0.01]} rot={[-0.1, 0, 0]}>
          <Cap c={RED} dark="#9E1F30" />
        </OnHead>
      )}
      {f >= BOOM && head && blast < 1.6 && (
        <group position={[0.5 * blast, 1.95 + 3.2 * blast - 4.9 * blast * blast, 0.1 - 0.9 * blast]} rotation={[blast * 10, blast * 4, 0]}>
          <Cap c={RED} dark="#9E1F30" />
        </group>
      )}
      <Puffs f={f} puffs={STEAM} tint={[1.15, 1.12, 1.12]} />
      <Popcorn f={f} />
      <Pillow c="#F2853A" p={pl.p} r={pl.r} />
      <Pillow c="#FFD064" p={pr.p} r={pr.r} />
      {/* the blast: a red shock ring and a flash */}
      {f >= BOOM && f < BOOM + 12 && (
        <>
          <mesh position={[0, 1.1, STAND_Z]} rotation={[Math.PI / 2, 0, 0]} scale={0.3 + 3.2 * E.out(seg(f, BOOM, BOOM + 12))} material={plain('#FF6A5A', { emissive: '#FF3A2A', emissiveIntensity: 0.8, transparent: true, opacity: 0.35 * (1 - seg(f, BOOM, BOOM + 12)), depthWrite: false })} geometry={geo('shock', () => new THREE.TorusGeometry(1, 0.03, 8, 64))} />
          <Halo p={[0, 1.4, STAND_Z - 0.3]} s={1.6 * (1 - seg(f, BOOM, BOOM + 10))} c="#FF7A5A" i={0.7} id="boomFlash" />
        </>
      )}
      {f >= SMASH && f < SMASH + 4 && <Halo p={hit} s={0.05} c="#FFFFFF" i={1.2 * (1 - seg(f, SMASH, SMASH + 4))} id="smashFlash" />}
      {cracked && (
        <group position={crackP} quaternion={crackQ}>
          <mesh position={[0.03, 0.045, 0]} renderOrder={999} scale={0.14 * E.out(seg(f, SMASH, SMASH + 2))} material={crackM} geometry={geo('crackGeo', () => new THREE.PlaneGeometry(1, 1))} />
        </group>
      )}
    </>
  );
};

// ---------------------------------------------------------------- the living room
const cityTex = () =>
  picture('crash-city', 512, 512, (c, w, h, r) => {
    const g = c.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#0B1230');
    g.addColorStop(1, '#2A2050');
    c.fillStyle = g;
    c.fillRect(0, 0, w, h);
    for (let i = 0; i < 60; i++) {
      c.fillStyle = 'rgba(255,255,255,' + (0.3 + r() * 0.6) + ')';
      c.fillRect(r() * w, r() * h * 0.35, 2, 2);
    }
    let x = 0;
    while (x < w) {
      const bw = 40 + r() * 70;
      const bh = 120 + r() * 260;
      c.fillStyle = `rgb(${18 + r() * 14},${20 + r() * 14},${40 + r() * 20})`;
      c.fillRect(x, h - bh, bw, bh);
      for (let yy = h - bh + 10; yy < h - 8; yy += 18)
        for (let xx = x + 6; xx < x + bw - 8; xx += 14) if (r() < 0.35) {
          c.fillStyle = r() < 0.7 ? '#FFD38A' : '#9CC8FF';
          c.fillRect(xx, yy, 7, 9);
        }
      x += bw + 4;
    }
  });
const posterTex = (key: string, top: string, bottom: string, a: string, b: string) =>
  picture(key, 256, 340, (c, w, h) => {
    const g = c.createLinearGradient(0, 0, w, h);
    g.addColorStop(0, a);
    g.addColorStop(1, b);
    c.fillStyle = g;
    c.fillRect(0, 0, w, h);
    c.font = `64px ${FONTS.title}`;
    c.textAlign = 'center';
    c.fillStyle = '#FFFFFF';
    c.fillText(top, w / 2, h * 0.42);
    c.font = `40px ${FONTS.title}`;
    c.fillText(bottom, w / 2, h * 0.62);
  });
const Frame: React.FC<{ p: [number, number, number]; w: number; h: number; tex: THREE.Texture; tilt: number }> = ({ p, w, h, tex, tilt }) => (
  <group position={p} rotation={[0, 0, tilt]}>
    <Box p={[0, 0, -0.015]} s={[w + 0.06, h + 0.06, 0.03]} c="#1C1A20" r={0.01} />
    <mesh position={[0, 0, 0.002]} material={once(`crashFrame${tex.uuid}`, () => new THREE.MeshStandardMaterial({ map: tex, roughness: 0.5 }))} geometry={geo(`fr${w}x${h}`, () => new THREE.PlaneGeometry(w, h))} />
  </group>
);

const Couch: React.FC<{ f: number }> = ({ f }) => {
  const fab = plain('#3D4458', { roughness: 0.95 });
  const fab2 = plain('#475069', { roughness: 0.95 });
  const sq = f >= FLOP ? 0.04 * Math.exp(-(f - FLOP - 3) / 3) * Math.max(0, Math.sin(Math.PI * seg(f, FLOP + 2, FLOP + 8))) : 0;
  return (
    <group position={[0, 0, -0.62]}>
      <Box p={[0, 0.22, 0]} s={[2.3, 0.28, 0.9]} c="#2C3142" r={0.06} />
      {[-0.55, 0.55].map((x) => (
        <Box key={x} p={[x, 0.42 - sq, 0.06]} s={[1.08, 0.16, 0.78]} c="#475069" r={0.07} o={{ r: 0.95 }} />
      ))}
      {[-0.55, 0.55].map((x) => (
        <mesh key={x} position={[x, 0.78, -0.33]} rotation={[-0.12, 0, 0]} material={fab2} castShadow receiveShadow geometry={geo('couchBack', () => new THREE.BoxGeometry(1.06, 0.5, 0.22))} />
      ))}
      <mesh position={[0, 0.62, -0.4]} material={fab} castShadow receiveShadow geometry={geo('couchBackFrame', () => new THREE.BoxGeometry(2.3, 0.84, 0.16))} />
      {[-1.07, 1.07].map((x) => (
        <Box key={x} p={[x, 0.42, 0]} s={[0.2, 0.46, 0.9]} c="#3D4458" r={0.08} />
      ))}
      {[-1.0, -0.6, 0.6, 1.0].map((x) => (
        <Box key={x} p={[x, 0.04, 0.36]} s={[0.05, 0.08, 0.05]} c="#1A1410" r={0.01} />
      ))}
      {/* a throw blanket over the arm */}
      <Box p={[1.07, 0.6, 0.1]} s={[0.24, 0.06, 0.5]} c="#C9A77A" r={0.03} />
    </group>
  );
};

const Set: React.FC<{ f: number }> = ({ f }) => {
  const floor = surface('crashFloor', planks({ hue: 28, light: 36, sat: 34, n: 9, seed: 31, gloss: 1 }), { bumpScale: 0.5, roughness: 0.55, envMapIntensity: 0.9 });
  const wall = surface('crashWall', stucco('#3E4A62', 41), { bumpScale: 0.4, roughness: 0.95 });
  const r = rageK(f);
  const pulse = beat(f);
  const boom = Math.exp(-Math.max(0, f - BOOM) / 5) * (f >= BOOM ? 1 : 0);
  const shake = f >= BOOM ? 0.12 * Math.exp(-(f - BOOM) / 6) * Math.sin((f - BOOM) * 1.7) : 0;
  const city = once('crashCity', () => new THREE.MeshBasicMaterial({ map: cityTex() }));
  const rug = once('crashRug', () =>
    new THREE.MeshStandardMaterial({
      roughness: 1,
      map: picture('crash-rug', 512, 512, (c, w, h) => {
        c.fillStyle = '#7A3B4E';
        c.fillRect(0, 0, w, h);
        c.strokeStyle = '#E8C9A0';
        c.lineWidth = 14;
        c.strokeRect(30, 30, w - 60, h - 60);
        c.strokeStyle = '#C96A5A';
        c.lineWidth = 8;
        c.strokeRect(70, 70, w - 140, h - 140);
        c.fillStyle = '#E8C9A0';
        c.beginPath();
        c.arc(w / 2, h / 2, 60, 0, Math.PI * 2);
        c.fill();
      }),
    }),
  );
  return (
    <>
      <color attach="background" args={['#05060A']} />
      {/* light: a warm floor lamp, cool moonlight through the window, the TV's glow from in front; it all goes red with his rage */}
      <hemisphereLight args={['#6A78A8', '#2A1E18', 1.1 * (1 - 0.5 * r)]} />
      <directionalLight position={[2, 3, -3]} color="#8FA8FF" intensity={0.9 * (1 - 0.5 * r)} />
      <directionalLight position={[-1.5, 2.6, 3]} color="#B8C8FF" intensity={0.55 * (1 - 0.5 * r)} castShadow shadow-mapSize={[1024, 1024]} />
      <pointLight position={[1.55, 1.55, -1.05]} color="#FFC27A" intensity={(9 + 2 * boom) * (1 - 0.5 * r)} distance={0} decay={2} castShadow />
      <pointLight position={[0, 2.3, 1.2]} color="#FF2A3A" intensity={r * (4 + 8 * pulse) + 8 * boom} distance={0} decay={2} />
      <pointLight position={[0.3, 1.4, 2.4]} color="#8AB4FF" intensity={5 * (1 - 0.6 * r)} distance={0} decay={2} />
      {/* floor, rug, walls */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, 0]} geometry={geo('crashFloorGeo', () => metric(new THREE.PlaneGeometry(9, 9), 1.8))} material={floor} receiveShadow />
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.006, 0.35]} geometry={geo('crashRugGeo', () => new THREE.PlaneGeometry(2.6, 1.8))} material={rug} receiveShadow />
      <mesh position={[0, 1.6, -1.3]} material={wall} receiveShadow geometry={geo('crashBack', () => metric(new THREE.PlaneGeometry(9, 3.2), 1.6))} />
      {[-1, 1].map((s) => (
        <mesh key={s} position={[s * 2.9, 1.6, 1.0]} rotation={[0, -s * Math.PI / 2, 0]} material={wall} receiveShadow geometry={geo('crashSide', () => metric(new THREE.PlaneGeometry(5, 3.2), 1.6))} />
      ))}
      <Box p={[0, 0.05, -1.28]} s={[9, 0.1, 0.03]} c="#1C1A22" r={0.005} />
      {/* the window: the city at night */}
      <group position={[1.75, 1.55, -1.27]}>
        <mesh material={city} geometry={geo('crashWin', () => new THREE.PlaneGeometry(1.1, 1.3))} />
        <Box p={[0, 0, 0.02]} s={[1.2, 0.06, 0.05]} c="#E6E0D6" r={0.01} />
        <Box p={[0, 0.0, 0.02]} s={[0.05, 1.36, 0.05]} c="#E6E0D6" r={0.01} />
        {[-1, 1].map((s) => (
          <Box key={s} p={[s * 0.6, 0, 0.02]} s={[0.06, 1.42, 0.06]} c="#E6E0D6" r={0.01} />
        ))}
        {[-1, 1].map((s) => (
          <Box key={`h${s}`} p={[0, s * 0.68, 0.02]} s={[1.26, 0.06, 0.06]} c="#E6E0D6" r={0.01} />
        ))}
        {[-1, 1].map((s) => (
          <mesh key={`c${s}`} position={[s * 0.74, -0.05, 0.08]} material={plain('#6A3A5A', { roughness: 0.95 })} castShadow geometry={geo('crashCurtain', () => new THREE.CylinderGeometry(0.1, 0.16, 1.7, 14))} />
        ))}
      </group>
      {/* frames: a WINTER ARC poster and a gym one, knocked crooked by the blast */}
      <Frame p={[-1.0, 1.75, -1.27]} w={0.5} h={0.66} tex={posterTex('crash-p1', 'WINTER', 'ARC', '#7254DC', '#2F66E6')} tilt={0.05 + shake + 0.12 * seg(f, BOOM, BOOM + 3)} />
      <Frame p={[-0.25, 1.85, -1.27]} w={0.36} h={0.46} tex={posterTex('crash-p2', 'NO', 'DAYS OFF', '#E2384D', '#F2853A')} tilt={-0.04 - shake * 0.8 - 0.2 * seg(f, BOOM, BOOM + 3)} />
      <Couch f={f} />
      {/* the floor lamp */}
      <group position={[1.55, 0, -1.05]}>
        <mesh position={[0, 0.02, 0]} material={plain('#24272E', { metalness: 0.6, roughness: 0.4 })} geometry={geo('lampBase', () => new THREE.CylinderGeometry(0.16, 0.18, 0.04, 20))} />
        <mesh position={[0, 0.75, 0]} material={plain('#24272E', { metalness: 0.6, roughness: 0.4 })} geometry={geo('lampPole', () => new THREE.CylinderGeometry(0.015, 0.015, 1.5, 8))} />
        <group position={[0, 1.55, 0]} rotation={[shake * 2, 0, shake * 3]}>
          <mesh material={plain('#F6E3C4', { emissive: '#FFC27A', emissiveIntensity: 0.7, side: THREE.DoubleSide, roughness: 0.9 })} geometry={geo('lampShade', () => new THREE.CylinderGeometry(0.16, 0.24, 0.3, 24, 1, true))} />
        </group>
        <Halo p={[0, 1.55, 0.05]} s={0.6} c="#FFC27A" i={0.7} />
      </group>
      {/* the coffee table, snacks on it */}
      <group position={[0.2, 0, 0.62]}>
        <Box p={[0, 0.42, 0]} s={[1.2, 0.05, 0.55]} c="#6B4A32" r={0.02} o={{ r: 0.5 }} />
        {[-0.54, 0.54].flatMap((x) => [-0.22, 0.22].map((z) => <Box key={`${x}${z}`} p={[x, 0.2, z]} s={[0.05, 0.4, 0.05]} c="#3A2A1E" r={0.01} />))}
        {[[-0.35, '#C9242E'], [-0.22, '#3A6AD9']].map(([x, c]) => (
          <mesh key={x as number} position={[x as number, 0.51 + (f >= BOOM && x === -0.35 ? -0.02 : 0), 0.08]} rotation={f >= BOOM && x === -0.35 ? [0, 0, Math.PI / 2] : [0, 0, 0]} castShadow material={plain(c as string, { metalness: 0.7, roughness: 0.3 })} geometry={geo('can', () => new THREE.CylinderGeometry(0.033, 0.033, 0.12, 16))} />
        ))}
        <Box p={[0.4, 0.46, -0.1]} s={[0.05, 0.02, 0.16]} c="#1A1A20" r={0.008} />
      </group>
      {/* the popcorn bowl */}
      <mesh position={BOWL.clone().add(v(0, 0.01, 0))} castShadow material={plain('#E8E2D6', { roughness: 0.4, side: THREE.DoubleSide })} geometry={geo('bowl', () => new THREE.SphereGeometry(0.13, 20, 10, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2))} />
      {/* a plant in the corner, a shelf of game cases */}
      <group position={[-2.3, 0, -0.95]}>
        <mesh position={[0, 0.25, 0]} castShadow material={plain('#C0643A', { roughness: 0.7 })} geometry={geo('crashPot', () => new THREE.CylinderGeometry(0.2, 0.15, 0.5, 18))} />
        {[[0, 0.85, 0, 0.32], [0.18, 0.7, 0.08, 0.24], [-0.16, 0.75, -0.05, 0.26]].map(([a, b, c, s], k) => (
          <mesh key={k} position={[a, b, c]} scale={[s, s * 1.2, s]} castShadow material={plain(k % 2 ? '#3E6E46' : '#4C8A54', { roughness: 0.85 })} geometry={geo('crashLeaf', () => new THREE.IcosahedronGeometry(1, 1))} />
        ))}
      </group>
      <Sign p={[-1.9, 2.5, -1.26]} w={0.9} h={0.2} text="KNR" bg="#1A1E2C" fg="#5E9BFF" glow={1.6} depth={0.02} />
    </>
  );
};

const CAMERA = camDef(
  {
    az: [[0, -10], [PING, -4], [CAP, 0], [UP, 2], [RAGE, 0], [BOOM, -4], [THROW, 0], [SMASH, 0], [AARGH, 6], [FLOP + 6, 2], [165, -4]],
    y: [[0, 1.25], [PING, 1.2], [CAP, 1.15], [UP + 4, 1.55], [RAGE + 4, 1.65], [BOOM, 1.55], [THROW, 1.55], [SMASH, 1.5], [AARGH, 1.55], [FLOP + 6, 1.3], [165, 1.3]],
    dist: [[0, 4.2], [PING + 2, 3.0], [CAP - 1, 2.4], [CAP + 8, 2.7], [UP + 4, 3.4], [RAGE + 4, 2.6], [BOOM - 1, 2.3], [BOOM + 3, 3.6], [THROW, 3.3], [SMASH, 3.0], [AARGH, 2.8], [FLOP + 6, 3.9], [165, 4.4]],
    ty: [[0, 0.95], [PING + 2, 0.95], [CAP - 1, 1.02], [UP + 4, 1.4], [RAGE + 4, 1.55], [BOOM + 3, 1.35], [SMASH, 1.4], [AARGH, 1.5], [FLOP + 6, 1.0], [165, 1.0]],
    tx: [[0, 0], [165, 0]],
    tz: [[0, -0.1], [UP + 4, 0.05], [FLOP + 6, -0.15], [165, -0.15]],
    fov: [[0, 40], [165, 40]],
  },
  [[CAP, 0.25], [UP, 0.2], [RAGE, 0.25], [RAGE + 7, 0.2], [RAGE + 13, 0.25], [BOOM, 1.4], [SMASH, 1.0], [AARGH, 0.4]],
  [CAP, BOOM, SMASH],
);

export const crash: ClipDef<Props> = {
  id: 'joke-crashout-3d',
  set: 'custom',
  Set,
  envAt: [0, 1.2, 1.4],
  remap: makeRemap(),
  character: 'blender',
  rigSamples: [THROW],
  camera: CAMERA,
  state: ({ t, f }: Shot) => ({ body: body(t), props: { f } }),
  Props: CrashProps,
  words: [
    { f: PING + 2, text: 'hmm.', x: 280, y: 820, size: 100, rot: -6, dur: 12 },
    { f: CAP, text: 'CAP!', x: 790, y: 520, size: 170, rot: 8, color: '#9DC2FF', dur: 14 },
    { f: BOOM + 1, text: 'CRASH OUT!', x: 540, y: 420, size: 150, rot: -6, color: '#FFD064', dur: 24 },
    { f: SMASH, text: "THAT'S CAP!!", x: 560, y: 1640, size: 120, rot: 5, dur: 18 },
    { f: AARGH, text: 'AAARGH', x: 300, y: 560, size: 120, rot: -12, color: '#FF8A5C', dur: 16 },
  ],
  shorts: true,
  cardLift: 0.16,
  card: { kind: 'ribbon', title: 'CRASH OUT KNR', start: CARD, pts: 'CAP', unit: '', caption: 'CONNOR CALLED CAP', color: RED, dark: '#9E1F30', light: '#FFC2C8' },
  fx: fxHits([[CAP, 0.3], [BOOM, 0.6], [SMASH, 0.5]], { bloom: 0.6 }),
};
