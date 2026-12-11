import React, { useMemo } from 'react';
import * as THREE from 'three';
import { RigView } from '../blender/rig';
import { E, noise1, rng, seg } from '../kit/math';
import { ArmPose, armTrack, v } from '../kit/moves';
import { BodySpec, FootSpec, faceTimeline, makeRemap } from '../kit/rig';
import { CastView, ClipDef, Shot } from '../kit/stage';
import { ARM, Box, Sign, Sky, bodyOf, camDef, fxHits, pelvisY, sitAt, stance } from './kit';
import { FONTS, Halo, Puff, Puffs, geo, metric, once, picture, plain, surface, slabs } from './look';
import { Cap, OnHead } from './wear';

// joke-fight-3d · Dylan Starts Fights. A stadium podium in the sun: Dylan
// owns the #1 block, flexing. Some guy flies in and lands next to him on it
// (TIED. 24). Dylan's face drops, then sets (OH IT'S ON 34), he winds up and
// lunges, and the two vanish into a cartoon dust cloud (54-98): fists and
// sneakers poke out, POW! BAM! WHACK! BONK. The cloud clears (98): Dylan is
// alone on #1, pointing up (STILL #1). The other guy sits dazed on the grass
// with birds round his head, and his cap comes down on him (110). Card 122.

const IN = 14;
const LAND = 24;
const MAD = 34;
const WIND = 42;
const SWING = 48;
const CLOUD = 54;
const CLEAR = 98;
const DOWN = 100; // the other guy hits the grass
const CAPDOWN = 110;
const CARD = 122;

const KV = 1.527;
const TOP = 0.75; // the #1 block
const D_X = -0.34;
const O_X = 0.36;
const SIT = v(1.2, 0, 1.3); // where the other guy ends up
const TEAL = '#1FA3A0';
const TEAL_D = '#157A77';
const C = v(0.0, TOP, 0.0); // the brawl

const fighting = (t: number) => t >= CLOUD - 1 && t < CLEAR - 1;
const onTop = (st: { L: FootSpec; R: FootSpec }, h: number) => {
  st.L.at.y += h / KV;
  st.R.at.y += h / KV;
  return st;
};
/** standing feet at (x, z) facing yaw, with the soles at height h */
const feetAt = (x: number, z: number, yaw: number, h: number, w = 0.18) => onTop(stance(x, z, yaw, w), h);

// ---------------------------------------------------------------- arm poses (left-arm space)
const guard: ArmPose = { at: [0.12, 0.52, 0.34], axis: [0, 1, 0], pole: [1, -0.7, 0], shape: 'fist', palm: [-1, 0, 0] };
const cock: ArmPose = { at: [0.3, 0.42, -0.28], axis: [0, 1, 0], pole: [1, -0.4, -0.6], shape: 'fist', palm: [-1, 0, 0] };
const jab: ArmPose = { at: [0.02, 0.56, 0.78], axis: [0, 0, 1], pole: [1, -0.5, 0], shape: 'fist', palm: [-1, 0, 0] };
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

// ---------------------------------------------------------------- Dylan
const dArmL = armTrack([[0, ARM.flexBig], [LAND + 1, ARM.hang, 3], [MAD, guard, 4], [WIND + 2, guard, 4], ...brawl(1), [CLEAR - 1, ARM.hips, 3]]);
const dArmR = armTrack([[0, ARM.flexBig], [LAND + 1, ARM.hang, 3], [MAD, guard, 4], [WIND, cock, 5], [SWING, jab, 2], ...brawl(2), [CLEAR - 1, ARM.pointUp, 3]]);
const dFace = faceTimeline(
  [[0, 'cocky'], [12, 'grin'], [LAND - 2, 'focus'], [LAND + 1, 'wow'], [MAD - 2, 'focus'], [MAD, 'grit'], [CLOUD, 'strain'], [CLEAR, 'grin'], [CARD, 'happy']],
  { blinks: [8, 30, 104, 140] },
);
const dylan = (t: number): BodySpec => {
  const inFight = fighting(t);
  const lunge = E.in(seg(t, SWING, CLOUD));
  const toO = 0.62; // turned toward the other guy
  const turn = E.inOut(seg(t, LAND - 3, LAND + 4)) * (1 - E.inOut(seg(t, CLEAR - 1, CLEAR + 3)));
  const yaw0 = 0.18 + turn * (toO - 0.18);
  const x = inFight ? C.x - 0.14 + noise1(t * 0.5, 1) * 0.12 : t >= CLEAR - 1 ? 0 : D_X + 0.36 * lunge;
  const hop = t < LAND + 6 ? 0.05 * Math.sin(Math.PI * seg(t, LAND, LAND + 6)) : 0.08 * Math.sin(Math.PI * seg(t, CLEAR, CLEAR + 6));
  const bob = t < LAND ? 0.012 * Math.sin(t * 0.45) : 0;
  const crouch = inFight ? 0.3 + 0.06 * Math.sin(t * 1.3) : 0.08 * E.inOut(seg(t, MAD, MAD + 4)) * (1 - seg(t, CLOUD - 2, CLOUD));
  const pelvis = v(x, pelvisY(1.02 + TOP) - crouch + hop + bob, inFight ? noise1(t * 0.6, 2) * 0.1 : -0.02);
  const fc = dFace(t);
  fc.gaze = t < LAND - 4 || t >= CLEAR ? [0, 0.02] : [0.3, 0.02];
  const sw = Math.sin(Math.PI * seg(t, SWING - 1, SWING + 4));
  const b = bodyOf({
    pelvis,
    torso: [0.06 + 0.14 * crouch + 0.2 * lunge * (inFight ? 0 : 1) - (t < LAND ? 0.06 : 0), (inFight ? 0.9 * Math.sin(t * 0.8) : yaw0 + 0.35 * sw - 0.2 * E.inOut(seg(t, WIND, WIND + 5)) * (1 - seg(t, SWING - 1, SWING))), inFight ? 0.2 * Math.sin(t * 1.1) : 0],
    armL: dArmL(t),
    armR: dArmR(t),
    feet: inFight ? feetAt(x, pelvis.z, Math.sin(t * 0.7), TOP, 0.24) : feetAt(t >= CLEAR - 1 ? 0 : D_X + 0.3 * lunge, -0.02, t >= CLEAR - 1 ? 0 : yaw0 * 0.6, TOP, 0.18),
    head: [t >= CLEAR ? -0.12 * E.inOut(seg(t, CLEAR, CLEAR + 6)) : 0.06 * E.inOut(seg(t, MAD, MAD + 3)), t < LAND - 4 || t >= CLEAR ? 0 : 0.35 * turn, inFight ? 0.2 * Math.sin(t * 0.9) : 0],
    face: fc,
    shrug: 0.12 + 0.3 * E.inOut(seg(t, MAD, MAD + 3)) * (1 - seg(t, CLEAR - 2, CLEAR)) + 0.15 * (t < LAND ? 1 : 0),
  });
  return b;
};

// ---------------------------------------------------------------- the other guy
const oArmL = armTrack([[0, ARM.cheer], [LAND + 2, ARM.cheer, 2], [MAD + 2, ARM.surrender, 4], ...brawl(3), [CLEAR - 1, ARM.up, 2], [DOWN, propped, 3]]);
const oArmR = armTrack([[0, ARM.cheer], [LAND + 2, ARM.cheer, 2], [MAD + 2, ARM.surrender, 4], ...brawl(4), [CLEAR - 1, ARM.up, 2], [DOWN, propped, 3]]);
const oFace = faceTimeline(
  [[0, 'happy'], [LAND, 'grin'], [MAD + 1, 'wow'], [MAD + 5, 'panic'], [CLOUD, 'strain'], [CLEAR - 1, 'panic'], [DOWN, 'wince'], [CAPDOWN, 'wince']],
  { blinks: [28, 46, 120, 136] },
);
/** where he flies in from, and his arc onto the block */
const FROM = v(2.9, TOP + 2.6, 0.5);
const other = (t: number): BodySpec => {
  const fc = oFace(t);
  // the arc in
  if (t < LAND) {
    const u = seg(t, IN, LAND);
    const p = FROM.clone().lerp(v(O_X, TOP, 0), u);
    p.y = THREE.MathUtils.lerp(FROM.y, TOP, u) + 1.1 * Math.sin(Math.PI * u) * (1 - u);
    const pel = v(p.x, pelvisY(1.02 + p.y), p.z);
    fc.gaze = [-0.2, 0];
    return bodyOf({ pelvis: pel, torso: [-0.1, -0.5, 0.1], armL: oArmL(t), armR: oArmR(t), feet: feetAt(p.x, p.z, -0.5, p.y, 0.2), head: [-0.15, -0.2, 0], face: fc, shrug: 0.3 });
  }
  // knocked out of the cloud onto the grass
  if (t >= CLEAR - 1) {
    const u = seg(t, CLEAR - 1, DOWN);
    const sit = sitAt(SIT.x, SIT.z, -0.55, 0.12, 0, 0.62, 0.2);
    if (u < 1) {
      const p = v(0.3, TOP + 0.2, 0).lerp(SIT, u);
      p.y += 0.9 * Math.sin(Math.PI * u);
      return bodyOf({ pelvis: v(p.x, pelvisY(1.02 + Math.max(0, p.y)) - 0.2, p.z), torso: [0.4 * u, -0.6, 0.5 * u], armL: oArmL(t), armR: oArmR(t), feet: feetAt(p.x + 0.1, p.z, -0.6, Math.max(0, p.y) + 0.1, 0.22), head: [0.2, 0, 0.3], face: fc, shrug: 0.4 });
    }
    const a = t - DOWN;
    const thud = Math.exp(-a / 2.5) * Math.cos(a * 1.3);
    const bonk = t >= CAPDOWN ? Math.exp(-(t - CAPDOWN) / 3) : 0;
    fc.gaze = [noise1(t * 0.2, 9) * 0.3, 0.1];
    return bodyOf({
      pelvis: sit.pelvis.clone().add(v(0, -0.03 * thud, 0)),
      torso: [-0.22 + 0.1 * thud + 0.1 * bonk, -0.55 + Math.sin(t * 0.18) * 0.12, Math.sin(t * 0.22) * 0.1],
      armL: oArmL(t),
      armR: oArmR(t),
      feet: sit.feet,
      head: [0.15 * bonk - 0.05, Math.sin(t * 0.2) * 0.25, Math.sin(t * 0.24 + 1) * 0.2],
      face: fc,
      shrug: 0.2 + 0.4 * bonk,
    });
  }
  const inFight = fighting(t);
  const land = Math.exp(-(t - LAND) / 2.2) * (t < LAND + 10 ? 1 : 0);
  const shove = E.in(seg(t, SWING + 1, CLOUD));
  const x = inFight ? C.x + 0.14 + noise1(t * 0.5, 3) * 0.12 : O_X - 0.18 * shove;
  const crouch = inFight ? 0.3 + 0.06 * Math.sin(t * 1.3 + 2) : 0.16 * land + 0.06 * E.inOut(seg(t, MAD + 2, MAD + 6));
  const lean = E.inOut(seg(t, MAD + 2, MAD + 6)) * (1 - seg(t, CLOUD - 2, CLOUD));
  fc.gaze = [-0.32, 0.04];
  return bodyOf({
    pelvis: v(x + 0.05 * lean, pelvisY(1.02 + TOP) - crouch, inFight ? noise1(t * 0.6, 4) * 0.1 : 0),
    torso: [inFight ? 0.2 : 0.08 * land - 0.2 * lean, inFight ? -0.9 * Math.sin(t * 0.8 + 1) : -0.62 + 0.1 * Math.sin(t * 0.3), inFight ? -0.2 * Math.sin(t * 1.1) : 0],
    armL: oArmL(t),
    armR: oArmR(t),
    feet: inFight ? feetAt(x, 0, -Math.sin(t * 0.7), TOP, 0.24) : feetAt(O_X - 0.12 * shove, 0, -0.42, TOP, 0.18),
    head: [-0.1 * lean, -0.3 + 0.15 * lean, inFight ? -0.2 * Math.sin(t * 0.9) : 0],
    face: fc,
    shrug: 0.2 + 0.35 * lean,
  });
};

// ---------------------------------------------------------------- the dust cloud
const CLOUD_BALLS = (() => {
  const r = rng(77);
  return Array.from({ length: 34 }, () => {
    const a = r() * Math.PI * 2;
    const e = (r() - 0.5) * 2.2;
    return { d: v(Math.cos(a) * Math.cos(e) * 0.72, 0.95 + Math.sin(e) * 0.62, Math.sin(a) * Math.cos(e) * 0.55), s: 0.34 + r() * 0.24, ph: r() * 9 };
  });
})();
const POKES = [
  { f: 56, kind: 'fist', a: 2.6 },
  { f: 59, kind: 'shoe', a: 5.6 },
  { f: 62, kind: 'fist', a: 0.4 },
  { f: 65, kind: 'star', a: 1.5 },
  { f: 68, kind: 'fist', a: 3.6 },
  { f: 72, kind: 'shoe', a: 4.6 },
  { f: 75, kind: 'fist', a: 1.0 },
  { f: 79, kind: 'star', a: 2.2 },
  { f: 83, kind: 'fist', a: 5.2 },
  { f: 87, kind: 'shoe', a: 0.2 },
  { f: 91, kind: 'fist', a: 3.0 },
] as const;
const Brawl: React.FC<{ f: number }> = ({ f }) => {
  const grow = E.back(seg(f, CLOUD - 4, CLOUD + 3));
  const poof = seg(f, CLEAR - 3, CLEAR + 4);
  if (grow <= 0.01 || poof >= 1) return null;
  const m = plain('#F7F3EC', { roughness: 1, emissive: '#3A3632' });
  const m2 = plain('#E3DCD0', { roughness: 1 });
  const skin = plain('#D9A07A', { roughness: 0.6 });
  const shoe = plain('#F2F2F2', { roughness: 0.5 });
  const sole = plain('#E2384D', { roughness: 0.6 });
  const star = plain('#FFE066', { emissive: '#FFB300', emissiveIntensity: 0.8, roughness: 0.4 });
  const jx = Math.sin(f * 1.7) * 0.06;
  const jy = Math.cos(f * 1.3) * 0.04;
  return (
    <group position={[C.x + jx, C.y + jy, C.z]} rotation={[0, f * 0.05, 0]}>
      {CLOUD_BALLS.map((b, i) => {
        const out = 1 + 1.4 * poof;
        const s = b.s * grow * (1 + 0.08 * Math.sin(f * 0.9 + b.ph)) * (1 - poof * 0.85);
        return <mesh key={i} position={[b.d.x * out, 0.95 + (b.d.y - 0.95) * out, b.d.z * out]} scale={s} castShadow material={i % 3 ? m : m2} geometry={geo('dustBall', () => new THREE.IcosahedronGeometry(1, 2))} />;
      })}
      {/* fists, sneakers and stars poke out, three frames each */}
      {POKES.map((p, i) => {
        const a = f - p.f;
        if (a < 0 || a > 5 || poof > 0) return null;
        const k = Math.sin(Math.PI * (a / 5));
        const dir = v(Math.cos(p.a), 0.3 * Math.sin(p.a * 2), Math.sin(p.a) * 0.7 + 0.5).normalize();
        const pos = dir.clone().multiplyScalar(0.78 + 0.4 * k).add(v(0, 0.95, 0));
        const q = new THREE.Quaternion().setFromUnitVectors(v(0, 0, 1), dir);
        return (
          <group key={i} position={pos} quaternion={q}>
            {p.kind === 'fist' && (
              <>
                <mesh position={[0, 0, -0.18]} rotation={[Math.PI / 2, 0, 0]} material={plain(i % 2 ? '#2F66E6' : TEAL, { roughness: 0.8 })} geometry={geo('sleeve', () => new THREE.CylinderGeometry(0.06, 0.07, 0.3, 12))} />
                <mesh scale={[0.075, 0.07, 0.085]} material={skin} geometry={geo('fistBall', () => new THREE.SphereGeometry(1, 16, 12))} />
              </>
            )}
            {p.kind === 'shoe' && (
              <>
                <mesh position={[0, 0.02, 0]} scale={[0.07, 0.06, 0.15]} material={shoe} geometry={geo('shoeBall', () => new THREE.SphereGeometry(1, 16, 12))} />
                <Box p={[0, -0.04, 0]} s={[0.12, 0.03, 0.3]} c="#E2384D" r={0.015} material={sole} />
              </>
            )}
            {p.kind === 'star' && <mesh rotation={[0, 0, f * 0.4]} scale={0.14 * k + 0.04} material={star} geometry={geo('starShape', () => starGeo())} />}
          </group>
        );
      })}
    </group>
  );
};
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
        return <mesh key={i} position={p} rotation={[0, a, 0]} scale={0.045 * k} material={star} geometry={geo('starShape', () => starGeo())} />;
      })}
    </>
  );
};

// ---------------------------------------------------------------- name tags
const Tag: React.FC<{ f: number; head?: { pos: THREE.Vector3 }; name: string; bg: string; f0: number; f1: number; dy?: number }> = ({ f, head, name, bg, f0, f1, dy = 0.36 }) => {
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
  const dHead = rig?.head;
  const dust: Puff[] = useMemo(
    () => [
      { at: v(O_X, TOP + 0.05, 0.1), f0: LAND, dir: v(1, 0.2, 0.4), life: 18, size: 0.14, grow: 2.6, alpha: 0.4, n: 6, rise: 0.2, seed: 501 },
      { at: v(O_X, TOP + 0.05, 0.1), f0: LAND, dir: v(-1, 0.2, 0.4), life: 18, size: 0.14, grow: 2.6, alpha: 0.4, n: 6, rise: 0.2, seed: 502 },
      { at: v(0, TOP + 0.9, -0.2), f0: CLEAR - 2, dir: v(0, 0.6, -0.4), life: 14, size: 0.3, grow: 3.4, alpha: 0.35, n: 12, rise: 0.5, seed: 503 },
      { at: SIT.clone().add(v(0, 0.05, 0)), f0: DOWN, dir: v(0.6, 0.2, 0.6), life: 20, size: 0.16, grow: 2.8, alpha: 0.4, n: 8, rise: 0.2, seed: 504 },
    ],
    [],
  );
  // his cap: on his head until the fight, it shoots up out of the cloud and lands on his head at 110
  const capFall = f >= CLEAR - 4 && f < CAPDOWN;
  const u = seg(f, CLEAR - 4, CAPDOWN);
  const capTo = oHead ? oHead.pos.clone().add(v(0, 0.14, 0)) : SIT;
  const capP = v(0.2, TOP + 1.6, 0).lerp(capTo, E.in(u));
  capP.y += 1.6 * Math.sin(Math.PI * u) * (1 - u);
  return (
    <>
      <Brawl f={f} />
      <Puffs f={f} puffs={dust} tint={[1.1, 1.08, 1.02]} />
      {!fighting(f) && f < CLEAR - 4 && <OnHead head={oHead} at={[0, 0.115, -0.01]} rot={[-0.08, 0, 0]}><Cap c="#F2853A" dark="#B85A1E" /></OnHead>}
      {capFall && (
        <group position={capP} rotation={[u * 14, u * 9, 0]}>
          <Cap c="#F2853A" dark="#B85A1E" />
        </group>
      )}
      {f >= CAPDOWN && <OnHead head={oHead} at={[0.03, 0.1, 0.02]} rot={[0.35, 0.4, 0.3]}><Cap c="#F2853A" dark="#B85A1E" /></OnHead>}
      <Daze f={f} head={oHead} />
      <Tag f={f} head={dHead} name="DYLAN" bg={TEAL} f0={2} f1={CLOUD - 2} />
      <Tag f={f} head={oHead} name="ALSO 1ST" bg="#8A8597" f0={LAND + 1} f1={CLOUD - 2} />
      <Tag f={f} head={dHead} name="DYLAN" bg={TEAL} f0={CLEAR + 2} f1={CARD} />
      {f >= LAND && f < LAND + 8 && <Halo p={[O_X, TOP + 0.1, 0.2]} s={0.9 * (1 - seg(f, LAND, LAND + 8))} c="#FFFFFF" i={1.1} id="landFlash" />}
      {f >= CLEAR && f < CLEAR + 16 && <Halo p={[0, TOP + 2.0, -0.3]} s={0.8 * (1 - seg(f, CLEAR, CLEAR + 10))} c="#FFE6A0" i={0.7} id="clearFlash" />}
    </>
  );
};

// ---------------------------------------------------------------- the stadium
const boardTex = () =>
  picture('fight-board', 1024, 512, (c, w, h) => {
    c.fillStyle = '#0E1320';
    c.fillRect(0, 0, w, h);
    c.fillStyle = '#1A2236';
    c.fillRect(0, 0, w, 96);
    c.font = `64px ${FONTS.title}`;
    c.textAlign = 'center';
    c.fillStyle = '#FFD064';
    c.fillText('WINTER ARC LEADERBOARD', w / 2, 70);
    const rows: [string, string, string, string][] = [['1', 'DYLAN', '412', TEAL], ['1', '???', '412', '#8A8597'], ['3', 'DEAN', '388', '#EE5982']];
    rows.forEach(([n, name, pts, col], i) => {
      const y = 150 + i * 118;
      c.fillStyle = i < 2 ? 'rgba(255,208,100,0.12)' : 'rgba(255,255,255,0.05)';
      c.fillRect(30, y, w - 60, 100);
      c.fillStyle = '#FFD064';
      c.font = `76px ${FONTS.title}`;
      c.textAlign = 'left';
      c.fillText(n, 60, y + 78);
      c.fillStyle = col;
      c.fillRect(150, y + 18, 64, 64);
      c.fillStyle = '#FFFFFF';
      c.fillText(name, 240, y + 78);
      c.textAlign = 'right';
      c.fillText(pts, w - 60, y + 78);
    });
  });
const crowdTex = () =>
  picture('fight-crowd', 1024, 256, (c, w, h, r) => {
    c.fillStyle = '#2A3048';
    c.fillRect(0, 0, w, h);
    const cols = ['#E2384D', '#2F66E6', '#FFD064', '#1FA3A0', '#F2853A', '#7254DC', '#EE5982', '#F2F2F2', '#3A3A48'];
    for (let row = 0; row < 6; row++)
      for (let x = 0; x < w; x += 22) {
        const y = 24 + row * 40 + (r() - 0.5) * 6;
        const cx = x + (row % 2) * 11 + (r() - 0.5) * 6;
        c.fillStyle = cols[Math.floor(r() * cols.length)];
        c.beginPath();
        c.ellipse(cx, y + 18, 9, 13, 0, 0, Math.PI * 2);
        c.fill();
        c.fillStyle = ['#F1C7A6', '#D9A07A', '#A86E4E', '#6E4630'][Math.floor(r() * 4)];
        c.beginPath();
        c.arc(cx, y, 7, 0, Math.PI * 2);
        c.fill();
      }
  });
const grassTex = () =>
  picture('fight-grass', 1024, 1024, (c, w, h, r) => {
    for (let i = 0; i < 8; i++) {
      c.fillStyle = i % 2 ? '#3F8F45' : '#4A9E4E';
      c.fillRect(0, (i * h) / 8, w, h / 8);
    }
    for (let i = 0; i < 9000; i++) {
      c.fillStyle = `rgba(${30 + r() * 40},${90 + r() * 70},${30 + r() * 30},0.5)`;
      c.fillRect(r() * w, r() * h, 2, 4 + r() * 4);
    }
  });

const Block: React.FC<{ x: number; w: number; h: number; c: string; n: string; edge: string }> = ({ x, w, h, c, n, edge }) => (
  <group position={[x, 0, 0]}>
    <Box p={[0, h / 2, 0]} s={[w, h, 1.0]} c={c} r={0.03} o={{ m: 0.35, r: 0.35 }} />
    <Box p={[0, h - 0.015, 0]} s={[w + 0.03, 0.04, 1.03]} c={edge} r={0.015} o={{ m: 0.5, r: 0.3 }} />
    <Sign p={[0, h * 0.5, 0.505]} w={0.34} h={0.34} text={n} bg={edge} fg="#FFFFFF" depth={0.01} radius={170} />
  </group>
);

const Set: React.FC<{ f: number }> = ({ f }) => {
  const grass = once('fightGrass', () => {
    const t = grassTex();
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(3, 3);
    return new THREE.MeshStandardMaterial({ map: t, roughness: 0.95 });
  });
  const track = surface('fightTrack', slabs({ base: '#B5523E', seed: 14 }), { roughness: 0.9, bumpScale: 0.3 });
  const board = once('fightBoard', () => new THREE.MeshBasicMaterial({ map: boardTex(), toneMapped: false }));
  const crowd = once('fightCrowd', () => {
    const t = crowdTex();
    t.wrapS = THREE.RepeatWrapping;
    t.repeat.set(3, 1);
    return new THREE.MeshStandardMaterial({ map: t, roughness: 1 });
  });
  const flash = f >= CLEAR ? Math.exp(-(f - CLEAR) / 6) : 0;
  return (
    <>
      <Sky top="#2E7BDB" mid="#9ED2FF" low="#CFE8FF" />
      <fog attach="fog" args={['#BFE0FF', 14, 40]} />
      {/* a high afternoon sun from the left, cool sky fill, a warm bounce off the track */}
      <hemisphereLight args={['#BFDFFF', '#5E7A48', 1.0]} />
      <directionalLight position={[-4, 7, 5]} color="#FFF1DC" intensity={3.2 + 2 * flash} castShadow shadow-mapSize={[2048, 2048]} shadow-camera-left={-5} shadow-camera-right={5} shadow-camera-top={5} shadow-camera-bottom={-5} shadow-bias={-0.0004} />
      <directionalLight position={[4, 3, -4]} color="#9FC4FF" intensity={1.2} />
      <pointLight position={[0, 1.2, 2.5]} color="#FFD8A8" intensity={2.5} distance={0} decay={2} />
      {/* the field */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} material={grass} receiveShadow geometry={geo('fightGrassGeo', () => new THREE.PlaneGeometry(60, 60))} />
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.004, -3.4]} material={track} receiveShadow geometry={geo('fightTrackGeo', () => metric(new THREE.PlaneGeometry(30, 2.2), 2))} />
      {[-0.7, 0, 0.7].map((z) => (
        <Box key={z} p={[0, 0.006, -3.4 + z]} s={[30, 0.002, 0.04]} c="#F4F4F4" r={0} shadow={false} />
      ))}
      {/* the stands and the crowd, the leaderboard above them */}
      <group position={[0, 0, -7.5]}>
        {[0, 1, 2, 3, 4, 5].map((i) => (
          <Box key={i} p={[0, 0.3 + i * 0.6, -i * 0.7]} s={[26, 0.6, 0.7]} c={i % 2 ? '#5A6278' : '#646C84'} r={0.01} />
        ))}
        <mesh position={[0, 2.1, 0.36 - 1.8]} rotation={[-0.7, 0, 0]} material={crowd} geometry={geo('fightCrowdGeo', () => new THREE.PlaneGeometry(26, 4.6))} />
        <Box p={[0, 0.3, 0.37]} s={[26, 0.62, 0.04]} c="#1C2742" r={0.01} />
        <Sign p={[-4, 0.3, 0.4]} w={2.4} h={0.42} text="WINTER ARC" bg="#7254DC" fg="#FFFFFF" depth={0.01} />
        <Sign p={[4, 0.3, 0.4]} w={2.4} h={0.42} text="NO DAYS OFF" bg="#E2384D" fg="#FFFFFF" depth={0.01} />
      </group>
      <group position={[0, 5.9, -6.6]}>
        <Box p={[0, 0, -0.12]} s={[5.2, 2.75, 0.2]} c="#22283A" r={0.04} />
        <mesh material={board} geometry={geo('fightBoardGeo', () => new THREE.PlaneGeometry(5.0, 2.5))} />
        {[-1.8, 1.8].map((x) => (
          <Box key={x} p={[x, -3.2, -0.3]} s={[0.18, 3.8, 0.18]} c="#3A4258" r={0.02} />
        ))}
      </group>
      {/* flags and banners on poles */}
      {[-4.2, -2.6, 2.6, 4.2].map((x, i) => (
        <group key={x} position={[x, 0, -4.6]}>
          <Box p={[0, 1.6, 0]} s={[0.05, 3.2, 0.05]} c="#C8CCD8" r={0.01} o={{ m: 0.7, r: 0.3 }} />
          <mesh position={[0.32 * Math.sign(x), 2.85, 0]} rotation={[0, 0.25 * Math.sin(f * 0.15 + i), 0.05 * Math.sin(f * 0.2 + i)]} material={plain(['#7254DC', '#1FA3A0', '#FFD064', '#E2384D'][i], { roughness: 0.8, side: THREE.DoubleSide })} geometry={geo('flagGeo', () => new THREE.PlaneGeometry(0.62, 0.4, 8, 2))} />
        </group>
      ))}
      {/* the podium on a little stage, a red carpet in front */}
      <Box p={[0, 0.05, 0]} s={[5.0, 0.1, 1.8]} c="#2A3048" r={0.02} />
      <Box p={[0, 0.105, 1.6]} s={[1.6, 0.01, 1.8]} c="#C9242E" r={0} />
      <Block x={-1.52} w={1.5} h={0.5} c="#CBD2E0" n="2" edge="#8E98AE" />
      <Block x={0} w={1.5} h={TOP} c="#F5C84A" n="1" edge="#C7922A" />
      <Block x={1.52} w={1.5} h={0.36} c="#D9A77A" n="3" edge="#A8733F" />
      {/* a trophy on the #2 block that wobbles when they fight */}
      <group position={[-1.5, 0.5, 0.0]} rotation={[0, 0, fighting(f) ? 0.15 * Math.sin(f * 1.6) : 0]}>
        <mesh position={[0, 0.04, 0]} material={plain('#2A2A33')} castShadow geometry={geo('trophyBase', () => new THREE.BoxGeometry(0.16, 0.08, 0.16))} />
        <mesh position={[0, 0.2, 0]} material={plain('#F5C84A', { metalness: 0.9, roughness: 0.25 })} castShadow geometry={geo('trophyCup', () => new THREE.CylinderGeometry(0.1, 0.04, 0.24, 20))} />
      </group>
    </>
  );
};

export const fight: ClipDef<Props> = {
  id: 'joke-fight-3d',
  set: 'custom',
  Set,
  envAt: [0, 1.4, 2.2],
  remap: makeRemap(),
  character: 'blender',
  cast: [({ t }) => other(t)],
  camera: camDef(
    {
      az: [[0, -10], [LAND, -6], [MAD, -12], [CLOUD, 0], [CLEAR, 4], [DOWN + 4, 12], [165, 9]],
      y: [[0, 2.0], [LAND, 2.05], [MAD, 2.35], [MAD + 8, 2.2], [CLOUD, 2.05], [CLEAR, 2.15], [165, 2.0]],
      dist: [[0, 6.4], [IN, 6.6], [LAND, 6.2], [MAD - 2, 5.8], [MAD + 2, 3.4], [WIND, 3.6], [CLOUD, 5.6], [CLEAR, 5.9], [DOWN + 4, 6.6], [165, 6.9]],
      ty: [[0, 1.5], [LAND, 1.55], [MAD + 2, 2.2], [WIND, 2.1], [CLOUD, 1.6], [CLEAR, 1.6], [DOWN + 4, 1.25], [165, 1.3]],
      tx: [[0, 0.1], [LAND, 0.2], [MAD + 2, -0.2], [CLOUD, 0], [DOWN + 4, 0.5], [165, 0.45]],
      tz: [[0, 0], [165, 0.1]],
      fov: [[0, 40], [165, 40]],
    },
    [[LAND, 0.5], [MAD, 0.3], [CLOUD, 0.6], [62, 0.35], [72, 0.4], [82, 0.6], [91, 0.4], [CLEAR, 0.5], [DOWN, 0.5], [CAPDOWN, 0.25]],
    [MAD, CLOUD, CLEAR],
  ),
  state: ({ t, f }: Shot) => ({ body: dylan(t), props: { f } }),
  Props: FightProps,
  words: [
    { f: LAND, text: 'TIED.', x: 790, y: 640, size: 140, rot: 8, dur: 16 },
    { f: MAD + 2, text: "OH IT'S ON", x: 360, y: 560, size: 120, rot: -8, color: '#FF8A5C', dur: 18 },
    { f: CLOUD + 2, text: 'POW!', x: 250, y: 820, size: 150, rot: -12, color: '#FFD064', dur: 14 },
    { f: CLOUD + 14, text: 'BAM!', x: 830, y: 760, size: 150, rot: 10, color: '#FF8AB0', dur: 14 },
    { f: CLOUD + 28, text: 'WHACK!', x: 300, y: 1560, size: 140, rot: -6, color: '#9DD2FF', dur: 14 },
    { f: CLOUD + 37, text: 'BONK', x: 820, y: 1520, size: 130, rot: 8, color: '#BFF2EF', dur: 12 },
    { f: CLEAR + 4, text: 'STILL #1', x: 540, y: 560, size: 130, rot: -5, color: '#FFD064', dur: 18 },
  ],
  shorts: true,
  cardLift: 0.14,
  card: { kind: 'ribbon', title: 'DYLAN STARTS FIGHTS', start: CARD, pts: '1ST', unit: 'TIED', caption: 'TIED FOR FIRST? NOT FOR LONG', color: TEAL, dark: TEAL_D, light: '#BFF2EF' },
  fx: fxHits([[LAND, 0.5], [CLOUD, 0.6], [82, 0.5], [CLEAR, 0.7]], { bloom: 0.8 }),
};
