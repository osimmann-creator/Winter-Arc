import React, { useMemo } from 'react';
import * as THREE from 'three';
import { RigView } from '../blender/rig';
import { E, clamp, rng, seg } from '../kit/math';
import { ARMS, ArmPose, armTrack, v } from '../kit/moves';
import { BodySpec, FootSpec, faceTimeline, makeRemap } from '../kit/rig';
import { CastView, ClipDef, Shot } from '../kit/stage';
import { Box, Confetti, bodyOf, camDef, footAt, fxHits, pelvisY, placer, stance } from '../jokes/kit';
import { Halo, Puff, Puffs, geo, plain } from '../jokes/look';
import { GUARD, GUARD_LOW, JAB as JAB_P, Octagon, RED, RED_D, TUCK, mixFoot } from './octagon';

// mma-1-3d · Knockout. Fight night in the octagon, a heavy bag hanging from
// the truss. He bounces in his stance, jabs, POW! (18), crosses, BAM! (30),
// then a right head kick, K.O.! (46): the chain snaps and the bag flies
// across the cage into the fence. Both arms up (62), a double biceps (74),
// card 92. Same beats as the cartoon mma-1.

const JAB = 18;
const CROSS = 30;
const KICK = 46;
const WIN = 62;
const FLEX = 74;
const CARD = 92;

// ---------------------------------------------------------------- where things are
const YAW0 = 1.2; // facing the bag, side-on to us
const C = { x: -0.55, z: -0.05 };
const P0 = placer(C.x, C.z, YAW0);
const FWD = v(Math.sin(YAW0), 0, Math.cos(YAW0));
const BAG = P0(0.02, 0, 0.9); // under the bag's centre
const PIVOT_Y = 1.9;
const BAG_TOP = 1.62;
const BAG_BOT = 0.58;
const BAG_R = 0.2;

// ---------------------------------------------------------------- the bag
/** swing (radians, toward FWD) from the jab and the cross */
const swing = (t: number) => {
  const hit = (t0: number, a: number) => (t < t0 + 1 ? 0 : a * Math.exp(-(t - t0 - 1) / 14) * Math.sin((t - t0 - 1) * 0.3));
  return hit(JAB, 0.11) + hit(CROSS, 0.2);
};
/** the flight after the kick: from where the bag hangs, out across the cage into the fence */
const FLY_V = 0.15;
const FENCE_D = 2.35; // distance flown before it meets the fence
const HIT_F = KICK + FENCE_D / FLY_V;
const flight = (t: number) => {
  const u = Math.max(0, t - KICK);
  if (u <= 0) return null;
  const dd = Math.min(FENCE_D, u * FLY_V);
  const ua = Math.min(u, HIT_F - KICK);
  // up off the kick, falling under gravity; after the fence it slides down to the mat
  let y = 0.06 * ua - 0.0022 * ua * ua;
  let fall = 0;
  if (t > HIT_F) {
    fall = E.in(seg(t, HIT_F, HIT_F + 7));
    y = y * (1 - fall) + (BAG_R + 0.02 - (BAG_TOP + BAG_BOT) / 2) * fall;
  }
  const tumble = Math.min(ua, HIT_F - KICK) * 0.16 + (t > HIT_F ? 1.1 * fall : 0);
  return { d: dd - (t > HIT_F ? 0.12 * E.out(seg(t, HIT_F, HIT_F + 4)) : 0), y, tumble, down: fall };
};

const HeavyBag: React.FC<{ t: number }> = ({ t }) => {
  const fl = flight(t);
  const leather = plain(RED, { roughness: 0.42, metalness: 0.05 });
  const band = plain('#1E1E2A', { roughness: 0.6 });
  const chain = plain('#B9B9C4', { roughness: 0.3, metalness: 0.8 });
  const body = (
    <group>
      <mesh castShadow position={[0, 0, 0]} material={leather} geometry={geo('ko-bag', () => new THREE.CapsuleGeometry(BAG_R, BAG_TOP - BAG_BOT - 2 * BAG_R + 0.12, 8, 24))} />
      <mesh position={[0, 0.06, 0]} material={band} geometry={geo('ko-band', () => new THREE.CylinderGeometry(BAG_R + 0.006, BAG_R + 0.006, 0.18, 32, 1, true))} />
      <mesh position={[0, 0.06, BAG_R + 0.008]} material={plain('#FFFFFF', { roughness: 0.5 })} geometry={geo('ko-dot', () => new THREE.PlaneGeometry(0.2, 0.08))} />
      {[-0.11, -0.04, 0.03, 0.1].map((x, i) => (
        <mesh key={i} position={[x, 0.06, BAG_R + 0.009]} material={band} geometry={geo('ko-stripe', () => new THREE.PlaneGeometry(0.014, 0.08))} />
      ))}
      {/* the straps up to the swivel */}
      {[0, 1, 2, 3].map((i) => {
        const a = (i / 4) * Math.PI * 2 + 0.6;
        const top = v(0, (BAG_TOP - BAG_BOT) / 2 + 0.18, 0);
        const bot = v(Math.sin(a) * BAG_R * 0.8, (BAG_TOP - BAG_BOT) / 2 - 0.02, Math.cos(a) * BAG_R * 0.8);
        const mid = top.clone().add(bot).multiplyScalar(0.5);
        const len = top.distanceTo(bot);
        const q = new THREE.Quaternion().setFromUnitVectors(v(0, 1, 0), top.clone().sub(bot).normalize());
        return <mesh key={i} position={mid} quaternion={q} material={chain} geometry={geo('ko-strap', () => new THREE.CylinderGeometry(0.006, 0.006, 1, 6))} scale={[1, len, 1]} />;
      })}
    </group>
  );
  const midY = (BAG_TOP + BAG_BOT) / 2;
  if (!fl) {
    // hanging: swings about the pivot under the truss
    const th = swing(t);
    const axis = v(FWD.z, 0, -FWD.x); // horizontal, across the swing
    const q = new THREE.Quaternion().setFromAxisAngle(axis, th);
    const off = v(0, midY - PIVOT_Y, 0).applyQuaternion(q);
    return (
      <>
        <group position={[BAG.x, PIVOT_Y, BAG.z]}>
          <group position={off} quaternion={q}>
            {body}
          </group>
          <group quaternion={q}>
            <mesh position={[0, -0.0, 0]} material={chain} geometry={geo('ko-swivel', () => new THREE.SphereGeometry(0.025, 10, 8))} />
          </group>
        </group>
        <Chain x={BAG.x} z={BAG.z} y0={PIVOT_Y} y1={6.2} />
      </>
    );
  }
  const p = v(BAG.x, midY + fl.y, BAG.z).add(FWD.clone().multiplyScalar(fl.d));
  const axis = v(FWD.z, 0, -FWD.x);
  // tumbling end over end; once it's down it lies on its side against the fence
  const q = new THREE.Quaternion().setFromAxisAngle(axis, fl.tumble);
  return (
    <>
      <group position={p} quaternion={q}>
        {body}
      </group>
      {/* the snapped chain whips about up under the truss */}
      <Chain x={BAG.x} z={BAG.z} y0={2.55 + 0.04 * Math.sin((t - KICK) * 0.9) * Math.exp(-(t - KICK) / 12)} y1={6.2} />
    </>
  );
};
const Chain: React.FC<{ x: number; z: number; y0: number; y1: number }> = ({ x, z, y0, y1 }) => {
  const m = plain('#B9B9C4', { roughness: 0.3, metalness: 0.8 });
  const n = Math.floor((y1 - y0) / 0.06);
  return (
    <group position={[x, y0, z]}>
      {Array.from({ length: n }).map((_, i) => (
        <mesh key={i} position={[0, i * 0.06 + 0.03, 0]} rotation={[0, (i % 2) * (Math.PI / 2), 0]} material={m} geometry={geo('ko-link', () => new THREE.TorusGeometry(0.02, 0.006, 6, 10))} scale={[1, 1.6, 1]} />
      ))}
    </group>
  );
};

// ---------------------------------------------------------------- him
const SWING_BACK: ArmPose = { at: [0.3, 0.2, -0.32], axis: [0, 1, 0], pole: [1, -0.3, 0.3], shape: 'fist' };
const armL = armTrack([[0, GUARD], [JAB - 3, JAB_P, 3], [JAB + 2, GUARD, 5], [KICK - 6, GUARD, 3], [KICK - 2, TUCK, 3], [KICK + 6, GUARD, 4], [WIN - 4, GUARD_LOW, 4], [WIN, ARMS.up, 4], [FLEX - 3, ARMS.up, 3], [FLEX, ARMS.flexBig, 4]]);
const armR = armTrack([[0, GUARD], [CROSS - 3, JAB_P, 3], [CROSS + 2, GUARD, 5], [KICK - 4, GUARD, 3], [KICK, SWING_BACK, 3], [KICK + 7, GUARD, 4], [WIN - 4, GUARD_LOW, 4], [WIN, ARMS.up, 4], [FLEX - 3, ARMS.up, 3], [FLEX, ARMS.flexBig, 4]]);
const face = faceTimeline(
  [[0, 'focus'], [JAB - 3, 'grit'], [JAB + 1, 'strain'], [JAB + 6, 'focus'], [CROSS - 2, 'grit'], [CROSS + 1, 'strain'], [CROSS + 7, 'cocky'], [KICK - 6, 'grit'], [KICK, 'strain'], [KICK + 6, 'wow'], [WIN - 4, 'grin'], [WIN + 4, 'happy'], [FLEX, 'grin'], [CARD, 'cocky']],
  { blinks: [10, 38, 84, 110], wink: { t: FLEX + 10, side: 'L' } },
);


/** yaw: side-on to the bag, then round to face us for the win */
const turnK = (t: number) => E.inOut(seg(t, WIN - 8, WIN + 4));
const YAW_WIN = 0.25;
const yawAt = (t: number) => YAW0 + (YAW_WIN - YAW0) * turnK(t);
const kickK = (t: number) => E.out(seg(t, KICK - 4, KICK)) * (1 - E.inOut(seg(t, KICK + 4, KICK + 11)));
const chamberK = (t: number) => Math.sin(Math.PI * seg(t, KICK - 8, KICK - 1));

const fighter = (t: number, camAz: number): BodySpec => {
  const yaw = yawAt(t);
  const P = placer(C.x, C.z, yaw);
  const kick = kickK(t);
  const chamber = chamberK(t);
  const bounceOn = t < KICK - 8 || (t > KICK + 10 && t < WIN - 6);
  const bounce = bounceOn ? Math.abs(Math.sin(t * 0.42)) * 0.035 : 0;
  const punch = Math.exp(-Math.abs(t - JAB) / 2.5) + Math.exp(-Math.abs(t - CROSS) / 2.5);
  const jabK = Math.exp(-Math.abs(t - JAB) / 2.5);
  const crossK = Math.exp(-Math.abs(t - CROSS) / 2.5);
  const win = E.back(seg(t, WIN - 4, WIN + 2));
  const pelvis = P(0.02 * crossK - 0.03 * jabK, pelvisY(1.0) - 0.04 + bounce - 0.07 * kick + 0.03 * win, 0.05 * punch - 0.05 * kick);
  // a boxer's stance, left foot forward; for the win he squares up
  const base = stance(C.x, C.z, yaw, 0.19);
  const fight = { L: { ...base.L, at: P(0.17, 0, 0.13).setY(base.L.at.y) }, R: { ...base.R, at: P(-0.19, 0, -0.15).setY(base.R.at.y) } };
  const sq = E.inOut(seg(t, WIN - 6, WIN + 2));
  const square = stance(C.x, C.z, yaw, 0.2);
  let L: FootSpec = mixFoot(fight.L, square.L, sq);
  let R: FootSpec = mixFoot(fight.R, square.R, sq, -1);
  // the kick: the left foot pivots on the ball, the right shin swings up into the bag at head height
  if (kick > 0 || chamber > 0) {
    const knee = footAt(P(-0.16, 0.5, 0.25), yaw - 0.4, -0.9);
    const ext = footAt(P(0.14, 1.27, 0.8), yaw - 1.3, -0.3);
    const chambered = mixFoot(fight.R, knee, Math.max(chamber, kick), -1);
    R = mixFoot(chambered, ext, kick, -1);
    L = { ...L, yaw: L.yaw - 0.9 * kick, pitch: 0.35 * kick };
  }
  const fc = face(t);
  // head: on the bag while fighting, then on us
  const toCam = clamp(Math.atan2(Math.sin(camAz - yaw), Math.cos(camAz - yaw)), -1.0, 1.0);
  const w = E.inOut(seg(t, WIN - 6, WIN + 2));
  fc.gaze = [w * clamp(toCam * 0.3, -0.35, 0.35), 0.02 - 0.08 * w];
  return bodyOf({
    pelvis,
    torso: [0.14 * (1 - sq) + 0.1 * punch - 0.42 * kick + 0.15 * chamber - 0.05 * win, yaw + 0.28 * jabK - 0.32 * crossK - 0.35 * kick, -0.3 * kick],
    armL: armL(t),
    armR: armR(t),
    feet: { L, R },
    head: [0.12 * (1 - w) + 0.25 * kick - 0.08 * win, w * toCam * 0.7 + 0.15 * kick, 0.1 * kick],
    face: fc,
    shrug: 0.28 - 0.1 * win,
  });
};

// ---------------------------------------------------------------- props
type Props = { f: number };
const BagProps: React.FC<{ shot: Shot; props: Props; rig?: RigView; cast?: CastView[] }> = ({ props: { f } }) => {
  const hitAt = (s: number) => v(BAG.x, s, BAG.z).add(FWD.clone().multiplyScalar(-BAG_R));
  const fenceAt = v(BAG.x, 0.3, BAG.z).add(FWD.clone().multiplyScalar(FENCE_D));
  const puffs: Puff[] = useMemo(
    () => [
      { at: fenceAt, f0: Math.round(HIT_F), dir: v(0, 0.4, 0).add(FWD.clone().multiplyScalar(-0.8)), life: 26, size: 0.18, grow: 3.0, alpha: 0.45, n: 8, rise: 0.2, seed: 903 },
      { at: fenceAt.clone().setY(0.08), f0: Math.round(HIT_F) + 6, dir: v(0, 0.2, 0).add(FWD.clone().multiplyScalar(-1)), life: 24, size: 0.16, grow: 3.0, alpha: 0.4, n: 8, rise: 0.1, seed: 905 },
    ],
    [],
  );
  // sand spilling from the burst seam as it lands
  const sand = useMemo(() => {
    const r = rng(77);
    return Array.from({ length: 22 }, () => ({ dx: (r() - 0.5) * 0.5, dz: (r() - 0.5) * 0.5, vy: 0.02 + r() * 0.04, d: r() * 4 }));
  }, []);
  const flash = (f0: number, s: number) => {
    const u = (f - f0) / 6;
    return u >= 0 && u < 1 ? s * (1 - u) : 0;
  };
  return (
    <>
      <HeavyBag t={f} />
      <Puffs f={f} puffs={puffs} tint={[1.05, 1.0, 0.95]} />
      {[JAB, CROSS].map((f0, i) => {
        const k = flash(f0, 0.5 + 0.2 * i);
        return k > 0 ? <Halo key={i} p={hitAt(1.35)} s={0.45 * k} c="#FFE8A8" i={1.3} id="ko-hit" /> : null;
      })}
      {flash(KICK, 1) > 0 && <Halo p={hitAt(1.2)} s={0.5 * flash(KICK, 1)} c="#FFF2C0" i={1.8} id="ko-kick" />}
      {f > HIT_F &&
        sand.map((s, i) => {
          const u = f - HIT_F - s.d;
          if (u < 0 || u > 22) return null;
          const p = fenceAt.clone().add(v(s.dx, 0.25 + s.vy * u - 0.004 * u * u, s.dz));
          if (p.y < 0.01) p.y = 0.01;
          return <Box key={i} p={[p.x, p.y, p.z]} s={[0.018, 0.018, 0.018]} c="#D8C49A" r={0.004} />;
        })}
      {f >= WIN && <Confetti f={f} f0={WIN} at={[C.x + 0.4, 4.2, 0.2]} n={110} spread={2.4} up={1.0} seed={91} />}
      {f >= CARD - 2 && <Confetti f={f} f0={CARD - 2} at={[C.x, 3.6, 0.8]} n={60} spread={2.0} up={1.2} seed={93} />}
    </>
  );
};

const ArenaSet: React.FC<{ f: number }> = ({ f }) => {
  const ko = f >= KICK;
  const fl = ko ? clamp(1 - (f - KICK) / 8, 0, 1) : 0;
  return (
    <Octagon
      f={f}
      flash={fl + (f >= WIN ? 0.35 * Math.max(0, Math.sin((f - WIN) * 0.5)) * clamp(1 - (f - WIN) / 30, 0, 1) : 0)}
      jumbo={ko ? { text: 'WINNER', sub: 'BY KNOCKOUT', color: '#FFD064', flash: fl } : { text: 'FIGHT NIGHT', sub: 'WINTER ARC MMA', color: '#FF5A64' }}
      jumboAt={[0.3, 3.1, -3.3]}
      jumboS={0.85}
    />
  );
};

export const knockout: ClipDef<Props> = {
  id: 'mma-1-3d',
  set: 'custom',
  Set: ArenaSet,
  envAt: [0, 1.4, 1.6],
  remap: makeRemap(),
  character: 'blender',
  camera: camDef(
    {
      az: [[0, 30], [JAB, 26], [CROSS, 22], [KICK - 6, 18], [KICK, 12], [KICK + 8, 4], [WIN, 4], [FLEX, 6], [135, 10]],
      y: [[0, 1.35], [KICK - 4, 1.2], [KICK + 4, 1.25], [WIN, 1.4], [FLEX, 1.45], [135, 1.45]],
      dist: [[0, 4.3], [JAB, 4.0], [CROSS, 3.8], [KICK - 6, 3.9], [KICK + 2, 4.3], [KICK + 10, 5.4], [WIN - 2, 4.6], [WIN + 8, 3.6], [FLEX, 3.3], [135, 3.6]],
      ty: [[0, 1.15], [KICK, 1.1], [KICK + 10, 1.0], [WIN, 1.2], [FLEX, 1.3], [135, 1.25]],
      tx: [[0, -0.15], [KICK, -0.05], [KICK + 10, 0.55], [WIN - 2, 0.1], [WIN + 6, -0.45], [135, -0.5]],
      tz: [[0, 0], [KICK + 10, 0.1], [WIN + 6, 0], [135, 0]],
      fov: [[0, 40], [KICK + 10, 44], [WIN + 6, 40], [135, 40]],
    },
    [[JAB, 0.25], [CROSS, 0.35], [KICK, 1.0], [HIT_F, 0.4]],
    [JAB, CROSS, KICK],
  ),
  state: ({ t, f, cam }: Shot) => ({ body: fighter(t, cam.az), props: { f } }),
  Props: BagProps,
  words: [
    { f: JAB, text: 'POW!', x: 800, y: 620, size: 150, rot: 8, color: '#FFD064', dur: 14 },
    { f: CROSS, text: 'BAM!', x: 280, y: 600, size: 160, rot: -8, color: '#FF8C8C', dur: 14 },
    { f: KICK, text: 'K.O.!', x: 720, y: 680, size: 210, rot: -6, color: '#FFD064', dur: 26 },
  ],
  shorts: true,
  skirtStiff: 0.92,
  hands: '#FF5A52',
  cardLift: 0.12,
  card: { kind: 'ribbon', title: 'KNOCKOUT', start: CARD, color: RED, dark: RED_D, pts: '+1.5' },
  fx: fxHits([[JAB, 0.2], [CROSS, 0.25], [KICK, 0.6]], { bloom: 0.75 }),
};
