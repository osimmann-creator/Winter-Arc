import React, { useMemo } from 'react';
import * as THREE from 'three';
import { RigView } from '../blender/rig';
import { E, noise1, rng, seg } from '../kit/math';
import { ArmPose, armTrack, v } from '../kit/moves';
import { BodySpec, FootSpec, faceTimeline, makeRemap } from '../kit/rig';
import { CastView, ClipDef, Shot } from '../kit/stage';
import { ARM, Box, Cyl, Sign, Sky, Tree, bodyOf, camDef, fxHits, pelvisY, reach, sitAt, stance, walk } from './kit';
import { Halo, Puff, Puffs, geo, plain } from './look';
import { turnTo } from './altkit';
import { Beanie, Cap, OnHead } from './wear';

// joke-fight-alt-3d · Dylan Starts Fights, take two. King of the hill at
// golden hour: Dylan up top on a snowy hill next to his #1 flag, flexing.
// Some guy trudges up the slope with a #1 flag of his own and plants it right
// next to Dylan's (TIED. 31). Dylan's face drops, then sets (OH IT'S ON 40).
// He scoops a snowball, packs it and throws it straight into the guy's face
// (SPLAT 57). The guy charges and the two of them vanish into a tumbling snow
// cloud (64-100): mittens and boots poke out, POW! WHUMP! BONK. It bursts
// (100): Dylan alone on top, pointing up (STILL #1); the guy slides all the
// way down the hill on his back, and his flag comes down after him and
// sticks in the snow beside him, showing the other side: 2ND (112). Card 122.

const IN0 = 4;
const IN1 = 26;
const PLANT = 30;
const TIED = 31;
const MAD = 38;
const SCOOP = 43;
const PACK = 48;
const WIND = 51;
const THROW = 54;
const SPLAT = 57;
const CHARGE = 61;
const CLOUD = 64;
const CLEAR = 100;
const DOWN = 110;
const FLAG2 = 112;
const CARD = 122;

const TEAL = '#1FA3A0';
const TEAL_D = '#157A77';
const ORANGE = '#F2853A';
const TOP = 0.9;
const R0 = 0.75; // the flat top
const R1 = 3.4; // the foot of the hill
const D_X = -0.3;
const O_AT = { x: 0.38, z: 0.05 };
const SIT = v(2.55, 0, 1.75);
const C = v(0.0, TOP, 0.0);
const D_FLAG = v(-0.62, TOP, -0.12);
const O_FLAG = v(0.66, TOP, -0.12);

const sstep = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
/** the hill's height at (x, z) */
const hillH = (x: number, z: number) => TOP * (1 - sstep(R0, R1, Math.hypot(x, z)));
const onHill = (st: { L: FootSpec; R: FootSpec }) => {
  st.L.at.y += hillH(st.L.at.x, st.L.at.z);
  st.R.at.y += hillH(st.R.at.x, st.R.at.z);
  return st;
};
const fighting = (t: number) => t >= CLOUD - 1 && t < CLEAR - 1;

// ---------------------------------------------------------------- arm poses
const guard: ArmPose = { at: [0.12, 0.52, 0.34], axis: [0, 1, 0], pole: [1, -0.7, 0], shape: 'fist', palm: [-1, 0, 0] };
const cock: ArmPose = { at: [0.32, 0.5, -0.3], axis: [0, 1, 0], pole: [1, -0.4, -0.6], shape: 'grip', palm: [-1, 0, 0] };
const toss: ArmPose = { at: [0.05, 0.62, 0.72], axis: [0, 0.3, 1], pole: [1, -0.5, 0], shape: 'open', palm: [0, -1, 0] };
const pack: ArmPose = { at: [0.04, 0.28, 0.36], axis: [1, 0, 0], pole: [1, -0.6, -0.2], shape: 'grip', palm: [-1, 0, 0] };
const shoulder: ArmPose = { at: [0.12, 0.62, 0.06], axis: [0, 1, 0], pole: [1, -0.7, -0.2], shape: 'grip', palm: [-1, 0, 0] };
const stab: ArmPose = { at: [0.25, 0.3, 0.42], axis: [0, -1, 0.2], pole: [1, -0.4, -0.2], shape: 'grip', palm: [-1, 0, 0] };
const flail = (i: number): ArmPose => {
  const r = rng(i * 7 + 3);
  return { at: [0.15 + r() * 0.45, 0.2 + r() * 0.9, -0.1 + r() * 0.7], axis: [0, 1, 0], pole: [1, -0.5, -0.2], shape: 'fist', palm: [-1, 0, 0] };
};
const brawl = (seed: number): [number, ArmPose, number][] => {
  const k: [number, ArmPose, number][] = [];
  for (let f = CLOUD, i = 0; f < CLEAR - 2; f += 3 + (i % 2), i++) k.push([f, flail(seed * 31 + i), 2]);
  return k;
};
const propped: ArmPose = { at: [0.34, -0.42, -0.24], axis: [0, -1, 0], pole: [1, 0.2, -0.5], shape: 'open', palm: [0, -1, 0] };
const faceSplat: ArmPose = { at: [0.12, 0.78, 0.24], axis: [0, 1, 0], pole: [1, -0.6, -0.2], shape: 'open', palm: [0, 0, -1] };

// ---------------------------------------------------------------- Dylan
const dArmL = armTrack([[0, ARM.flexBig], [TIED - 2, ARM.flexBig, 1], [TIED + 1, ARM.hang, 4], [MAD, guard, 4], [SCOOP, ARM.hang, 3], [PACK, pack, 3], [WIND, guard, 3], [THROW + 4, ARM.hips, 4], [CHARGE, guard, 2], ...brawl(1), [CLEAR - 1, ARM.hips, 3]]);
const dArmR = armTrack([[0, ARM.flexBig], [TIED - 2, ARM.flexBig, 1], [TIED + 1, ARM.hang, 4], [MAD, guard, 4], [SCOOP, ARM.hang, 3], [PACK, pack, 3], [WIND, cock, 3], [THROW, toss, 2], [THROW + 5, ARM.hang, 4], [CHARGE, guard, 2], ...brawl(2), [CLEAR - 1, ARM.pointUp, 3]]);
const dFace = faceTimeline(
  [[0, 'cocky'], [12, 'grin'], [TIED - 3, 'focus'], [TIED + 1, 'wow'], [MAD - 2, 'focus'], [MAD, 'grit'], [SPLAT, 'cocky'], [CHARGE, 'grit'], [CLOUD, 'strain'], [CLEAR, 'grin'], [CARD, 'happy']],
  { blinks: [8, 22, 46, 106, 140] },
);
const D_TURN = 0.7; // turned toward the other guy
const dylan = (t: number): BodySpec => {
  const inFight = fighting(t);
  const turn = E.inOut(seg(t, TIED - 3, TIED + 4)) * (1 - E.inOut(seg(t, CLEAR - 1, CLEAR + 3)));
  const yaw0 = 0.1 + turn * (D_TURN - 0.1);
  const lunge = E.in(seg(t, CHARGE, CLOUD));
  const x = inFight ? C.x - 0.14 + noise1(t * 0.5, 1) * 0.12 : t >= CLEAR - 1 ? 0 : D_X + 0.25 * lunge;
  const scoop = Math.sin(Math.PI * seg(t, SCOOP - 2, PACK + 1));
  const hop = 0.08 * Math.sin(Math.PI * seg(t, CLEAR, CLEAR + 6));
  const bob = t < TIED ? 0.012 * Math.sin(t * 0.45) : 0;
  const crouch = inFight ? 0.3 + 0.06 * Math.sin(t * 1.3) : 0.08 * E.inOut(seg(t, MAD, MAD + 4)) * (1 - seg(t, SCOOP - 2, SCOOP)) + 0.32 * scoop;
  const pelvis = v(x, pelvisY(1.02 + TOP) - crouch + hop + bob, inFight ? noise1(t * 0.6, 2) * 0.1 : 0);
  const fc = dFace(t);
  fc.gaze = t < TIED - 4 || t >= CLEAR ? [0, 0.02] : scoop > 0.5 ? [0, -0.4] : [0.3, 0.02];
  const sw = Math.sin(Math.PI * seg(t, THROW - 1, THROW + 4));
  const wind = E.inOut(seg(t, WIND, WIND + 3)) * (1 - seg(t, THROW - 1, THROW));
  let b = bodyOf({
    pelvis,
    torso: [0.06 + 0.14 * crouch + 0.7 * scoop + 0.15 * lunge * (inFight ? 0 : 1) - (t < TIED ? 0.06 : 0), inFight ? 0.9 * Math.sin(t * 0.8) : yaw0 + 0.4 * sw - 0.35 * wind, inFight ? 0.2 * Math.sin(t * 1.1) : 0],
    armL: dArmL(t),
    armR: dArmR(t),
    feet: inFight ? onHill(stance(x, pelvis.z, Math.sin(t * 0.7), 0.24)) : onHill(stance(t >= CLEAR - 1 ? 0 : D_X + 0.2 * lunge, 0, t >= CLEAR - 1 ? 0 : yaw0 * 0.6, 0.18 + 0.06 * scoop)),
    head: [t >= CLEAR ? -0.12 * E.inOut(seg(t, CLEAR, CLEAR + 6)) : 0.06 * E.inOut(seg(t, MAD, MAD + 3)) + 0.3 * scoop, t < TIED - 4 || t >= CLEAR ? 0 : 0.35 * turn, inFight ? 0.2 * Math.sin(t * 0.9) : 0],
    face: fc,
    shrug: 0.12 + 0.3 * E.inOut(seg(t, MAD, MAD + 3)) * (1 - seg(t, CLEAR - 2, CLEAR)) + 0.15 * (t < TIED ? 1 : 0),
  });
  // scooping snow off the hilltop with both hands
  if (scoop > 0.05 && t < PACK) {
    const g = v(D_X + 0.12, TOP + 0.08, 0.38);
    b = reach(b, 'R', g, scoop, 'open');
    b = reach(b, 'L', g.clone().add(v(0.1, 0, -0.02)), scoop, 'open');
  }
  return b;
};

// ---------------------------------------------------------------- the other guy
const oArmL = armTrack([[0, ARM.hang], [IN1, ARM.hang, 2], [TIED + 1, ARM.cheer, 3], [MAD, ARM.cheer, 1], [MAD + 4, ARM.surrender, 4], [SPLAT, faceSplat, 2], [CHARGE, guard, 3], ...brawl(3), [CLEAR - 1, ARM.up, 2], [DOWN, propped, 3]]);
const oArmR = armTrack([[0, shoulder], [IN1 - 1, shoulder, 1], [PLANT - 2, stab, 2], [TIED + 1, ARM.cheer, 3], [MAD, ARM.cheer, 1], [MAD + 4, ARM.surrender, 4], [SPLAT, faceSplat, 2], [CHARGE, guard, 3], ...brawl(4), [CLEAR - 1, ARM.up, 2], [DOWN, propped, 3]]);
const oFace = faceTimeline(
  [[0, 'focus'], [IN1, 'happy'], [TIED, 'grin'], [MAD + 1, 'wow'], [MAD + 5, 'panic'], [SPLAT, 'wince'], [CHARGE, 'grit'], [CLOUD, 'strain'], [CLEAR - 1, 'panic'], [DOWN, 'wince'], [FLAG2, 'wince']],
  { blinks: [18, 34, 50, 120, 136] },
);
const CLIMB = { t0: IN0, t1: IN1, from: [2.9, 1.6] as [number, number], to: [O_AT.x + 0.05, O_AT.z + 0.12] as [number, number], step: 7, width: 0.13 };
const O_YAW = -0.55;
const other = (t: number): BodySpec => {
  const fc = oFace(t);
  // the climb up the slope, flag over his shoulder
  if (t < IN1) {
    const w = walk(t, CLIMB);
    const h = hillH(w.pelvis.x, w.pelvis.z);
    fc.gaze = [0, 0.15];
    return bodyOf({
      pelvis: w.pelvis.clone().add(v(0, h - 0.03, 0)),
      torso: [0.22, w.yaw, 0],
      armL: { ...ARM.hang, at: [0.37, -0.27, 0.07 + 0.15 * Math.cos(Math.PI * w.phase) * w.speed] },
      armR: oArmR(t),
      feet: onHill(w.feet),
      head: [-0.2, 0, 0],
      face: fc,
      shrug: 0.2,
    });
  }
  // shot out of the cloud and down the hill on his back, then sitting dazed at the bottom
  if (t >= CLEAR - 1) {
    const u = seg(t, CLEAR - 1, DOWN);
    const sit = sitAt(SIT.x, SIT.z, -0.75, 0.12, 0, 0.62, 0.2);
    if (u < 1) {
      const e = E.out(u);
      const p = v(0.4, 0, 0.2).lerp(SIT, e);
      const h = Math.max(hillH(p.x, p.z), 0) + 0.25 * Math.sin(Math.PI * Math.min(1, u * 3)) * (1 - u);
      return bodyOf({
        pelvis: v(p.x, h + 0.2, p.z),
        torso: [-1.0 + 0.6 * u, -0.75 + 2 * Math.PI, 0.2 * Math.sin(u * 20)],
        armL: oArmL(t),
        armR: oArmR(t),
        feet: { L: { at: v(p.x + 0.5, h + 0.2, p.z + 0.45), yaw: -0.75, pitch: 0.6 }, R: { at: v(p.x + 0.36, h + 0.2, p.z + 0.6), yaw: -0.75, pitch: 0.6 } },
        head: [-0.2, 0, 0.1],
        face: fc,
        shrug: 0.4,
      });
    }
    const a = t - DOWN;
    const thud = Math.exp(-a / 2.5) * Math.cos(a * 1.3);
    const bonk = t >= FLAG2 ? Math.exp(-(t - FLAG2) / 3) : 0;
    fc.gaze = [noise1(t * 0.2, 9) * 0.3, 0.1];
    return bodyOf({
      pelvis: sit.pelvis.clone().add(v(0, -0.03 * thud, 0)),
      torso: [-0.22 + 0.1 * thud + 0.1 * bonk, -0.75 + Math.sin(t * 0.18) * 0.12, Math.sin(t * 0.22) * 0.1],
      armL: oArmL(t),
      armR: oArmR(t),
      feet: sit.feet,
      head: [0.15 * bonk - 0.05, Math.sin(t * 0.2) * 0.25 + 0.3 * bonk, Math.sin(t * 0.24 + 1) * 0.2],
      face: fc,
      shrug: 0.2 + 0.4 * bonk,
    });
  }
  const inFight = fighting(t);
  // the turn to face front once he's up, and the stagger back from the snowball
  const end = walk(IN1, CLIMB).feet;
  const tr = turnTo(t, IN1, end, O_AT.x, O_AT.z, walk(IN1, CLIMB).yaw, O_YAW, 'L', 0.17);
  const splat = Math.sin(Math.PI * seg(t, SPLAT, SPLAT + 7));
  const lunge = E.in(seg(t, CHARGE, CLOUD));
  const x = inFight ? C.x + 0.14 + noise1(t * 0.5, 3) * 0.12 : O_AT.x + 0.08 * splat - 0.15 * lunge;
  const crouch = inFight ? 0.3 + 0.06 * Math.sin(t * 1.3 + 2) : 0.06 * E.inOut(seg(t, MAD + 2, MAD + 6)) + 0.05 * splat;
  fc.gaze = [-0.32, 0.04];
  const feet = inFight ? onHill(stance(x, 0, -Math.sin(t * 0.7), 0.24)) : t < IN1 + 10 ? onHill(tr.feet) : onHill(stance(O_AT.x - 0.1 * lunge, O_AT.z, O_YAW, 0.17));
  return bodyOf({
    pelvis: inFight ? v(x, pelvisY(1.02 + TOP) - crouch, noise1(t * 0.6, 4) * 0.1) : v(x, pelvisY(1.02 + TOP) - crouch, O_AT.z),
    torso: [inFight ? 0.2 : -0.25 * splat + 0.2 * lunge, inFight ? -0.9 * Math.sin(t * 0.8 + 1) : (t < IN1 + 10 ? tr.yaw : O_YAW) - 0.2 * splat, inFight ? -0.2 * Math.sin(t * 1.1) : 0.1 * splat],
    armL: oArmL(t),
    armR: oArmR(t),
    feet,
    head: [-0.3 * splat, -0.3, inFight ? -0.2 * Math.sin(t * 0.9) : 0],
    face: fc,
    shrug: 0.2 + 0.3 * splat,
  });
};

// ---------------------------------------------------------------- the snow cloud
const CLOUD_BALLS = (() => {
  const r = rng(91);
  return Array.from({ length: 34 }, () => {
    const a = r() * Math.PI * 2;
    const e = (r() - 0.5) * 2.2;
    return { d: v(Math.cos(a) * Math.cos(e) * 0.72, 0.95 + Math.sin(e) * 0.62, Math.sin(a) * Math.cos(e) * 0.55), s: 0.28 + r() * 0.2, ph: r() * 9 };
  });
})();
const POKES = [
  { f: 66, kind: 'mitt', a: 2.6 },
  { f: 69, kind: 'boot', a: 5.6 },
  { f: 72, kind: 'mitt', a: 0.4 },
  { f: 75, kind: 'star', a: 1.5 },
  { f: 78, kind: 'ball', a: 3.6 },
  { f: 81, kind: 'boot', a: 4.6 },
  { f: 84, kind: 'mitt', a: 1.0 },
  { f: 87, kind: 'star', a: 2.2 },
  { f: 90, kind: 'mitt', a: 5.2 },
  { f: 93, kind: 'ball', a: 0.2 },
  { f: 96, kind: 'boot', a: 3.0 },
] as const;
const starGeo = () => {
  const s = new THREE.Shape();
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2 + Math.PI / 2;
    const r = i % 2 ? 0.45 : 1;
    if (i === 0) s.moveTo(Math.cos(a) * r, Math.sin(a) * r);
    else s.lineTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  s.closePath();
  return new THREE.ExtrudeGeometry(s, { depth: 0.25, bevelEnabled: true, bevelSize: 0.06, bevelThickness: 0.06, bevelSegments: 2 }).center();
};
const SnowBrawl: React.FC<{ f: number }> = ({ f }) => {
  const grow = E.back(seg(f, CLOUD - 4, CLOUD + 3));
  const poof = seg(f, CLEAR - 3, CLEAR + 4);
  if (grow <= 0.01 || poof >= 1) return null;
  const m = plain('#F4F8FF', { roughness: 1, emissive: '#2E3440' });
  const m2 = plain('#DCE6F4', { roughness: 1 });
  const mitt = plain(TEAL, { roughness: 0.9 });
  const mitt2 = plain(ORANGE, { roughness: 0.9 });
  const boot = plain('#4A3226', { roughness: 0.6 });
  const star = plain('#FFE066', { emissive: '#FFB300', emissiveIntensity: 0.8, roughness: 0.4 });
  const roll = Math.sin(f * 0.11) * 0.18;
  const jx = Math.sin(f * 1.7) * 0.06 + roll;
  const jy = Math.cos(f * 1.3) * 0.04;
  return (
    <group position={[C.x + jx, C.y + jy, C.z + 0.1]} rotation={[f * 0.08, f * 0.05, 0]}>
      {CLOUD_BALLS.map((b, i) => {
        const out = 1 + 1.6 * poof;
        const s = b.s * grow * (1 + 0.08 * Math.sin(f * 0.9 + b.ph)) * (1 - poof * 0.85);
        return <mesh key={i} position={[b.d.x * out, 0.95 + (b.d.y - 0.95) * out, b.d.z * out]} scale={s} castShadow material={i % 3 ? m : m2} geometry={geo('snowBrawlBall', () => new THREE.IcosahedronGeometry(1, 2))} />;
      })}
      {POKES.map((p, i) => {
        const a = f - p.f;
        if (a < 0 || a > 5 || poof > 0) return null;
        const k = Math.sin(Math.PI * (a / 5));
        const dir = v(Math.cos(p.a), 0.3 * Math.sin(p.a * 2), Math.sin(p.a) * 0.7 + 0.5).normalize();
        const pos = dir.clone().multiplyScalar(0.78 + 0.4 * k).add(v(0, 0.95, 0));
        const q = new THREE.Quaternion().setFromUnitVectors(v(0, 0, 1), dir);
        return (
          <group key={i} position={pos} quaternion={q}>
            {p.kind === 'mitt' && (
              <>
                <mesh position={[0, 0, -0.18]} rotation={[Math.PI / 2, 0, 0]} material={plain(i % 2 ? '#2F66E6' : '#E8E2D6', { roughness: 0.8 })} geometry={geo('fightAltSleeve', () => new THREE.CylinderGeometry(0.06, 0.07, 0.3, 12))} />
                <mesh scale={[0.085, 0.075, 0.1]} material={i % 2 ? mitt : mitt2} geometry={geo('fightAltMitt', () => new THREE.SphereGeometry(1, 16, 12))} />
              </>
            )}
            {p.kind === 'boot' && (
              <>
                <mesh position={[0, 0.04, -0.05]} scale={[0.075, 0.11, 0.09]} material={boot} geometry={geo('fightAltBoot', () => new THREE.SphereGeometry(1, 16, 12))} />
                <Box p={[0, -0.04, 0.02]} s={[0.12, 0.04, 0.28]} c="#2A1C16" r={0.015} />
              </>
            )}
            {p.kind === 'ball' && <mesh scale={0.1 + 0.05 * k} material={m} geometry={geo('fightAltSnowball', () => new THREE.IcosahedronGeometry(1, 2))} />}
            {p.kind === 'star' && <mesh rotation={[0, 0, f * 0.4]} scale={0.14 * k + 0.04} material={star} geometry={geo('fightAltStar', () => starGeo())} />}
          </group>
        );
      })}
    </group>
  );
};

/** little stars circling the dazed head */
const Daze: React.FC<{ f: number; head?: { pos: THREE.Vector3 } }> = ({ f, head }) => {
  const k = E.out(seg(f, DOWN + 1, DOWN + 5));
  if (!head || k <= 0) return null;
  const star = plain('#FFE066', { emissive: '#FFB300', emissiveIntensity: 0.9, roughness: 0.4 });
  return (
    <>
      {[0, 1, 2, 3].map((i) => {
        const a = f * 0.28 + (i * Math.PI) / 2;
        const p = head.pos.clone().add(v(Math.cos(a) * 0.2, 0.26 + 0.03 * Math.sin(a * 2), Math.sin(a) * 0.14));
        return <mesh key={i} position={p} rotation={[0, a, 0]} scale={0.045 * k} material={star} geometry={geo('fightAltStar', () => starGeo())} />;
      })}
    </>
  );
};

// ---------------------------------------------------------------- flags
const Flag: React.FC<{ f: number; front: string; back?: string; color: string; dark: string }> = ({ f, front, back, color, dark }) => (
  <group>
    <Cyl p={[0, 0.7, 0]} r={0.015} h={1.4} c="#D9D4C8" o={{ r: 0.4, m: 0.4 }} />
    <mesh position={[0, 1.42, 0]} material={plain('#E8C547', { metalness: 0.7, roughness: 0.3 })} geometry={geo('fightAltFinial', () => new THREE.SphereGeometry(0.03, 12, 8))} />
    <group position={[0.24, 1.2, 0]} rotation={[0, 0.25 * Math.sin(f * 0.22), 0.04 * Math.sin(f * 0.31)]}>
      <Sign p={[0, 0, 0.004]} w={0.46} h={0.3} text={front} bg={color} fg="#FFFFFF" depth={0} />
      {back && <Sign p={[0, 0, -0.004]} rot={[0, Math.PI, 0]} w={0.46} h={0.3} text={back} bg={dark} fg="#FFFFFF" depth={0} />}
    </group>
  </group>
);

// ---------------------------------------------------------------- name tags
const Tag: React.FC<{ f: number; head?: { pos: THREE.Vector3 }; name: string; bg: string; f0: number; f1: number; dy?: number }> = ({ f, head, name, bg, f0, f1, dy = 0.38 }) => {
  const k = E.back(seg(f, f0, f0 + 5)) * (1 - E.in(seg(f, f1 - 3, f1)));
  if (k <= 0.01 || !head) return null;
  return (
    <group position={[head.pos.x, head.pos.y + dy, head.pos.z + 0.05]} scale={k}>
      <Sign w={0.56} h={0.17} text={name} bg={bg} fg="#FFFFFF" depth={0.03} glow={0.25} radius={40} />
    </group>
  );
};

type Props = { f: number };
const FightProps: React.FC<{ shot: Shot; props: Props; rig?: RigView; cast?: CastView[] }> = ({ props: { f }, rig, cast }) => {
  const oHead = cast?.[0]?.rig?.head;
  const oR = cast?.[0]?.rig?.sockets.R;
  const dHead = rig?.head;
  const dR = rig?.sockets.R;
  const dL = rig?.sockets.L;
  const snow: Puff[] = useMemo(
    () => [
      { at: v(O_AT.x, TOP + 1.55, O_AT.z + 0.15), f0: SPLAT, dir: v(0.4, 0.3, 0.6), life: 16, size: 0.12, grow: 2.6, alpha: 0.55, n: 10, rise: 0.1, seed: 601 },
      { at: O_FLAG.clone().add(v(0, 0.05, 0)), f0: PLANT, dir: v(0.3, 0.4, 0.5), life: 14, size: 0.1, grow: 2.4, alpha: 0.45, n: 6, rise: 0.2, seed: 602 },
      { at: v(0, TOP + 0.9, 0.1), f0: CLEAR - 2, dir: v(0, 0.6, 0.4), life: 16, size: 0.3, grow: 3.4, alpha: 0.45, n: 14, rise: 0.4, seed: 603 },
      { at: SIT.clone().add(v(-0.3, 0.1, -0.2)), f0: DOWN - 1, dir: v(0.7, 0.4, 0.6), life: 20, size: 0.18, grow: 3.0, alpha: 0.5, n: 10, rise: 0.2, seed: 604 },
      { at: SIT.clone().add(v(0.45, 0.05, 0.1)), f0: FLAG2, dir: v(0.3, 0.5, 0.4), life: 14, size: 0.1, grow: 2.4, alpha: 0.45, n: 6, rise: 0.2, seed: 605 },
    ],
    [],
  );
  // his flag: over his shoulder on the climb, stabbed in at PLANT, knocked flying at CLEAR, down beside him at FLAG2 showing its back (2ND)
  let oFlag: React.ReactNode = null;
  if (f < PLANT && oR) {
    oFlag = (
      <group position={oR.pos} quaternion={oR.q}>
        <group rotation={[0, 0, Math.PI / 2 + 0.2]} position={[0, -0.6, 0]}>
          <Flag f={f} front="#1" back="2ND" color={ORANGE} dark="#8A8597" />
        </group>
      </group>
    );
  } else if (f < CLEAR) {
    const sink = 0.18 * E.out(seg(f, PLANT, PLANT + 2));
    oFlag = (
      <group position={O_FLAG.clone().add(v(0, 0.2 - sink, 0))}>
        <Flag f={f} front="#1" back="2ND" color={ORANGE} dark="#8A8597" />
      </group>
    );
  } else {
    const u = seg(f, CLEAR, FLAG2);
    const to = SIT.clone().add(v(0.45, -0.12, 0.1));
    const p = O_FLAG.clone().lerp(to, u);
    p.y += 1.4 * Math.sin(Math.PI * u);
    const spin = u < 1 ? u * 4 * Math.PI : 0;
    oFlag = (
      <group position={p} rotation={[u < 1 ? spin : 0.12, u < 1 ? spin * 0.5 : Math.PI + 0.3, u < 1 ? 0 : -0.08]}>
        <Flag f={f} front="#1" back="2ND" color={ORANGE} dark="#8A8597" />
      </group>
    );
  }
  // the snowball: scooped, packed between his hands, thrown into the guy's face
  let ball: React.ReactNode = null;
  if (f >= PACK - 1 && f < THROW && dR && dL) {
    const at = f < WIND ? dR.pos.clone().lerp(dL.pos, 0.5) : dR.pos.clone();
    ball = <mesh position={at.add(v(0, 0.02, 0.03))} material={plain('#F4F8FF', { roughness: 0.9 })} geometry={geo('fightAltSnowball', () => new THREE.IcosahedronGeometry(1, 2))} scale={0.07} castShadow />;
  } else if (f >= THROW && f < SPLAT) {
    const u = seg(f, THROW, SPLAT);
    const from = v(D_X + 0.35, TOP + 1.5, 0.3);
    const to = v(O_AT.x, TOP + 1.58, O_AT.z + 0.12);
    const p = from.lerp(to, u);
    p.y += 0.12 * Math.sin(Math.PI * u);
    ball = <mesh position={p} material={plain('#F4F8FF', { roughness: 0.9 })} geometry={geo('fightAltSnowball', () => new THREE.IcosahedronGeometry(1, 2))} scale={0.07} castShadow />;
  }
  return (
    <>
      <group position={D_FLAG}>
        <Flag f={f} front="#1" color={TEAL} dark={TEAL_D} />
      </group>
      {oFlag}
      {ball}
      {/* a cake of snow on his face after the hit */}
      {f >= SPLAT && f < CHARGE + 2 && oHead && (
        <group position={oHead.pos} quaternion={oHead.q}>
          <mesh position={[0, 0.02, 0.1]} scale={[0.09, 0.07, 0.03]} material={plain('#F4F8FF', { roughness: 1 })} geometry={geo('fightAltSplat', () => new THREE.IcosahedronGeometry(1, 2))} />
        </group>
      )}
      <SnowBrawl f={f} />
      <Puffs f={f} puffs={snow} tint={[1.15, 1.18, 1.25]} />
      {!fighting(f) && f < CLEAR - 1 && (
        <OnHead head={oHead} at={[0, 0.115, -0.01]} rot={[-0.08, 0, 0]}>
          <Cap c={ORANGE} dark="#B85A1E" />
        </OnHead>
      )}
      {f >= DOWN && (
        <OnHead head={oHead} at={[0.03, 0.1, 0.02]} rot={[0.35, 0.4, 0.3]}>
          <Cap c={ORANGE} dark="#B85A1E" />
        </OnHead>
      )}
      {!fighting(f) && (
        <OnHead head={dHead} at={[0, 0.09, -0.015]} rot={[-0.12, 0, 0]}>
          <Beanie c={TEAL} dark={TEAL_D} />
        </OnHead>
      )}
      <Daze f={f} head={oHead} />
      <Tag f={f} head={dHead} name="DYLAN" bg={TEAL} f0={2} f1={CLOUD - 2} dy={0.46} />
      <Tag f={f} head={oHead} name="ALSO 1ST" bg="#8A8597" f0={TIED + 1} f1={CLOUD - 2} />
      <Tag f={f} head={dHead} name="DYLAN" bg={TEAL} f0={CLEAR + 2} f1={CARD} dy={0.46} />
      {f >= TIED && f < TIED + 8 && <Halo p={[O_FLAG.x, TOP + 0.3, O_FLAG.z + 0.2]} s={0.9 * (1 - seg(f, TIED, TIED + 8))} c="#FFFFFF" i={1.0} id="fightAltTiedFlash" />}
      {f >= CLEAR && f < CLEAR + 16 && <Halo p={[0, TOP + 2.0, -0.3]} s={0.8 * (1 - seg(f, CLEAR, CLEAR + 10))} c="#FFE6A0" i={0.7} id="fightAltClearFlash" />}
    </>
  );
};

// ---------------------------------------------------------------- the hill at golden hour
const hillGeo = () => {
  const pts: THREE.Vector2[] = [];
  for (let i = 0; i <= 40; i++) {
    const r = (i / 40) * (R1 + 0.6);
    pts.push(new THREE.Vector2(r, hillH(r, 0)));
  }
  pts.reverse();
  return new THREE.LatheGeometry(pts, 72);
};
const Set: React.FC<{ f: number }> = () => {
  const snow = plain('#F3F6FB', { roughness: 0.92 });
  const trees = useMemo(() => {
    const r = rng(44);
    return Array.from({ length: 12 }, (_, i) => ({ x: -9 + i * 1.6 + (r() - 0.5) * 0.8, z: -5 - r() * 4, s: 1.2 + r() * 1.1 }));
  }, []);
  return (
    <>
      <Sky top="#4E6FB8" mid="#F3B48A" low="#FFE1BE" />
      <fog attach="fog" args={['#F6D2B4', 12, 34]} />
      <mesh rotation={[-Math.PI / 2, 0, 0]} material={snow} receiveShadow>
        <planeGeometry args={[80, 80]} />
      </mesh>
      <mesh material={snow} receiveShadow castShadow geometry={geo('fightAltHill', hillGeo)} />
      {trees.map((t, i) => (
        <Tree key={i} p={[t.x, 0, t.z]} s={t.s} snow c="#2E6A4C" />
      ))}
      <Tree p={[-3.2, 0, 1.2]} s={1.3} snow c="#2E6A4C" />
      <Tree p={[3.9, 0, -0.6]} s={1.6} snow c="#2E6A4C" />
      {/* a sled left at the bottom */}
      <group position={[-1.9, 0.02, 2.4]} rotation={[0, 0.5, 0]}>
        <Box s={[0.4, 0.04, 0.9]} c="#D6283C" r={0.03} />
        <Box p={[0, 0.06, -0.44]} s={[0.4, 0.12, 0.04]} c="#D6283C" r={0.02} rot={[0.5, 0, 0]} />
      </group>
      {/* the low sun behind the hill, and its warm rim light */}
      <Halo p={[-6, 3.2, -16]} s={5} c="#FFD9A0" i={0.9} id="fightAltSun" />
      <directionalLight position={[-5, 4, -6]} color="#FFC48A" intensity={2.8} castShadow shadow-mapSize={[2048, 2048]} shadow-bias={-0.0004} shadow-normalBias={0.02}>
        <orthographicCamera attach="shadow-camera" args={[-5, 5, 5, -4, 1, 30]} />
      </directionalLight>
      <directionalLight position={[4, 3, 6]} color="#FFE6D0" intensity={1.4} />
      <hemisphereLight args={['#B8C8F0', '#FFF0E0', 0.85]} />
    </>
  );
};

export const fightAlt: ClipDef<Props> = {
  id: 'joke-fight-alt-3d',
  set: 'custom',
  Set,
  envAt: [0, 1.6, 1.0],
  remap: makeRemap(),
  character: 'blender',
  cast: [({ t }) => other(t)],
  camera: camDef(
    {
      az: [[0, -6], [IN0 + 6, 10], [IN1, 16], [TIED, 8], [MAD, 4], [SCOOP, -10], [THROW, -14], [SPLAT, 10], [CLOUD, 6], [CLEAR - 1, 2], [CLEAR + 4, 30], [DOWN, 52], [CARD, 58], [165, 60]],
      y: [[0, 1.9], [IN1, 1.9], [TIED, 1.95], [SCOOP, 1.8], [THROW, 2.0], [CLOUD, 2.1], [CLEAR, 2.2], [DOWN, 1.6], [165, 1.5]],
      dist: [[0, 3.4], [IN0 + 6, 6.6], [IN1, 4.6], [TIED, 4.4], [MAD, 3.6], [SCOOP, 3.8], [THROW, 4.4], [SPLAT, 3.9], [CLOUD, 7.2], [CLEAR - 1, 7.4], [CLEAR + 4, 6.0], [DOWN, 5.8], [CARD, 5.6], [165, 5.8]],
      ty: [[0, TOP + 1.25], [IN0 + 6, TOP + 0.5], [IN1, TOP + 1.05], [TIED, TOP + 1.1], [MAD, TOP + 1.3], [SCOOP, TOP + 0.95], [THROW, TOP + 1.25], [SPLAT, TOP + 1.3], [CLOUD, TOP + 0.95], [CLEAR - 1, TOP + 0.95], [CLEAR + 4, 1.4], [DOWN, 1.25], [165, 1.2]],
      tx: [[0, -0.3], [IN0 + 6, 1.0], [IN1, 0.15], [TIED, 0.1], [MAD, -0.2], [SCOOP, -0.1], [THROW, 0.05], [SPLAT, 0.3], [CLOUD, 0.05], [CLEAR - 1, 0.05], [CLEAR + 4, 0.9], [DOWN, 1.3], [165, 1.3]],
      tz: [[0, 0], [IN0 + 6, 0.6], [IN1, 0.05], [CLEAR - 1, 0.05], [CLEAR + 4, 0.6], [DOWN, 0.85], [165, 0.85]],
      fov: [[0, 40], [165, 40]],
    },
    [[TIED, 0.3], [SPLAT, 0.4], [CLOUD, 0.3], [CLEAR, 0.4], [FLAG2, 0.2]],
    [TIED, SPLAT],
  ),
  state: ({ t, f }: Shot) => ({ body: dylan(t), props: { f } }),
  Props: FightProps,
  words: [
    { f: TIED, text: 'TIED.', x: 760, y: 560, size: 130, rot: 6, color: '#FFFFFF', dur: 9 },
    { f: MAD + 2, text: "OH IT'S ON", x: 340, y: 520, size: 110, rot: -6, color: TEAL, dur: 10 },
    { f: SPLAT, text: 'SPLAT', x: 760, y: 620, size: 120, rot: 8, color: '#FFFFFF', dur: 8 },
    { f: 68, text: 'POW!', x: 260, y: 620, size: 120, rot: -10, color: '#FFE066', dur: 8 },
    { f: 78, text: 'WHUMP!', x: 800, y: 900, size: 110, rot: 8, color: '#FFFFFF', dur: 8 },
    { f: 88, text: 'BONK.', x: 300, y: 1000, size: 100, rot: -6, color: '#FFE066', dur: 8 },
    { f: CLEAR + 2, text: 'STILL #1', x: 540, y: 400, size: 140, rot: -4, color: TEAL, dur: 16 },
  ],
  shorts: true,
  cardLift: 0.12,
  card: { kind: 'ribbon', title: 'DYLAN STARTS FIGHTS', start: CARD, pts: '1ST', unit: 'TIED', caption: 'TIED FOR FIRST? NOT FOR LONG', color: TEAL, dark: TEAL_D, light: '#BFF2EF' },
  fx: fxHits([[TIED, 0.3], [SPLAT, 0.4], [CLEAR, 0.45]], { bloom: 0.8 }),
};
