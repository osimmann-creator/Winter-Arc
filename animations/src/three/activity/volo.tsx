import React, { useMemo } from 'react';
import * as THREE from 'three';
import { RigView } from '../blender/rig';
import { E, clamp, keys, rng, seg } from '../kit/math';
import { ArmPose, armTrack, v } from '../kit/moves';
import { BodySpec, FootSpec, Pose, faceTimeline, lookAt, makeRemap } from '../kit/rig';
import { CastView, ClipDef, Shot } from '../kit/stage';
import { Box, Confetti, Cyl, bodyOf, camDef, footAt, fxHits, pelvisY, reach, stance } from '../jokes/kit';
import { Halo, Puff, Puffs, geo, glow, once, picture, plain } from '../jokes/look';
import { Palm } from './court';
import { mixFoot as mixFoot0 } from './octagon';

/** mixFoot that keeps the first foot whole (its real-world goal too) at k = 0 */
const mixFoot = (a: FootSpec, b: FootSpec, k: number, sd: 1 | -1 = 1): FootSpec => (k <= 0 ? a : k >= 1 ? b : mixFoot0(a, b, k, sd));
import { Clouds, SunnyDay } from './park';

// volo-1-3d · Sky Spike. Beach volleyball on a bright day, seen from the
// other side of the net. He crouches (0-12) and launches (16) straight up past
// the clouds, chasing the set; arm drawn back (31), SPIKE! (37) from the sky.
// The camera whips down with the ball, which hits the sand on our side on
// fire, BOOM! (44): crater, sand blast, smoke. He drops back into frame and
// lands hard on our side of the net (67), stands up pointing at the sky,
// fist on hip (73). Card 84, wink 96. Same beats as the cartoon volo-1.

const CROUCH = 8;
const LAUNCH = 16;
const WIND = 31;
const SPIKE = 37;
const IMPACT_F = 44;
const LAND = 67;
const WIN = 73;
const CARD = 84;
const WINK = 96;

export const VGOLD = '#F5B23E';
export const VGOLD_D = '#B87A1A';
const SAND_C = '#EED3A0';

const NET_Z = 0.45;
const NET_TOP = 2.43;
const POST_X = 4.6;

// ---------------------------------------------------------------- where he is
const START_G = { x: 0, z: -1.4 };
const LAND_G = { x: 0.45, z: 1.6 };
const PEAK = 7.0; // pelvis height at the top (m)

const airU = (t: number) => seg(t, LAUNCH, LAND);
const groundAt = (t: number) => {
  if (t <= LAUNCH) return { ...START_G };
  if (t >= LAND) return { ...LAND_G };
  const u = E.inOut(airU(t));
  return { x: START_G.x + (LAND_G.x - START_G.x) * u, z: START_G.z + (LAND_G.z - START_G.z) * u };
};
/** his pelvis height (real m) */
const hipH = (t: number) => {
  if (t < LAUNCH) return keys([[0, 0.99], [3, 0.98], [CROUCH + 3, 0.6, E.inOut], [LAUNCH - 2, 0.58], [LAUNCH, 0.95, E.in]], t);
  if (t < SPIKE) {
    const u = seg(t, LAUNCH, SPIKE);
    return 0.95 + (PEAK - 0.95) * (1 - Math.pow(1 - u, 2.3));
  }
  if (t < LAND) {
    const u = seg(t, SPIKE, LAND);
    return PEAK - (PEAK - 0.95) * Math.pow(u, 2.3);
  }
  return keys([[LAND, 0.95], [LAND + 2, 0.56, E.out], [LAND + 5, 0.6], [WIN, 0.99, E.inOut]], t);
};
const pelvisAt = (t: number) => {
  const g = groundAt(t);
  return v(g.x, hipH(t), g.z);
};

// ---------------------------------------------------------------- the ball
const SET0 = 9;
const SET_FROM = v(-2.8, 0.9, -0.9);
// over his right shoulder (screen left), a bit in front, at the top of his reach
const CONTACT = pelvisAt(SPIKE).add(v(-0.24, 1.02, 0.34));
const IMPACT = v(-0.55, 0.11, 2.9);
const ballAt = (f: number): THREE.Vector3 | null => {
  if (f < SET0) return null;
  if (f < SPIKE) {
    const u = seg(f, SET0, SPIKE);
    const up = 1 - Math.pow(1 - u, 2); // slows as it rises
    return v(SET_FROM.x + (CONTACT.x - SET_FROM.x) * E.out(u), SET_FROM.y + (CONTACT.y - SET_FROM.y) * up, SET_FROM.z + (CONTACT.z - SET_FROM.z) * u);
  }
  if (f < IMPACT_F) return CONTACT.clone().lerp(IMPACT, Math.pow(seg(f, SPIKE, IMPACT_F), 1.15));
  // half buried in the crater, smoking
  return IMPACT.clone().add(v(0, -0.03, 0));
};

// ---------------------------------------------------------------- him
const BACK: ArmPose = { at: [0.26, -0.3, -0.34], axis: [0, -0.6, -1], pole: [1, 0.4, 0.2], shape: 'open', palm: [0, 0, -1] };
const UP_OPEN: ArmPose = { at: [0.36, 1.2, 0.16], axis: [0, 1, 0.1], pole: [1, 0, -0.2], shape: 'open', palm: [0, 0, 1] };
const AIM_L: ArmPose = { at: [0.3, 1.12, 0.36], axis: [0, 0.8, 0.6], pole: [1, -0.2, -0.2], shape: 'open', palm: [0, 0, 1] };
const DRAW_R: ArmPose = { at: [0.28, 0.92, -0.22], axis: [0, 1, -0.4], pole: [0.8, 0.2, -0.6], shape: 'open', palm: [0, 0, 1] };
const SMASH_R: ArmPose = { at: [0.16, 1.18, 0.42], axis: [0, 0.6, 1], pole: [1, -0.1, -0.3], shape: 'open', palm: [0, -0.4, 1] };
const FOLLOW_R: ArmPose = { at: [-0.1, 0.02, 0.46], axis: [-0.3, -1, 0.3], pole: [1, -0.3, 0], shape: 'open', palm: [0, 0, -1] };
const TUCK_L: ArmPose = { at: [0.2, 0.22, 0.34], axis: [0, 1, 0], pole: [1, -0.6, 0], shape: 'fist' };
const FLY: ArmPose = { at: [0.72, 0.62, 0.12], axis: [1, 0.4, 0], pole: [0.2, -1, -0.3], shape: 'open', palm: [0, -1, 0] };
const LAND_L: ArmPose = { at: [0.6, 0.18, -0.34], axis: [1, -0.2, -0.6], pole: [0, -1, 0], shape: 'open', palm: [0, -1, 0] };
const LAND_R: ArmPose = { at: [0.3, -0.42, 0.42], axis: [0, -1, 0.3], pole: [1, 0, 0], shape: 'fist' };

const armR = armTrack([[0, 'hang'], [3, BACK, CROUCH + 1], [LAUNCH - 2, UP_OPEN, 4], [LAUNCH + 6, DRAW_R, 10], [SPIKE - 3, SMASH_R, 3], [SPIKE, FOLLOW_R, 4], [IMPACT_F, FLY, 10], [LAND - 3, LAND_R, 3], [LAND + 4, 'pointUp', 6]]);
const armL = armTrack([[0, 'hang'], [3, BACK, CROUCH + 1], [LAUNCH - 2, UP_OPEN, 4], [LAUNCH + 6, AIM_L, 8], [SPIKE - 2, TUCK_L, 4], [IMPACT_F, FLY, 10], [LAND - 3, LAND_L, 3], [LAND + 6, 'hips', 6]]);
const face = faceTimeline(
  [[0, 'focus'], [CROUCH, 'grit'], [LAUNCH + 2, 'grit'], [WIND, 'strain'], [SPIKE, 'pop'], [SPIKE + 6, 'grin'], [52, 'wow'], [LAND - 3, 'grit'], [LAND + 4, 'grin'], [WIN + 2, 'cocky'], [CARD + 4, 'grin'], [WINK - 3, 'cocky'], [WINK + 14, 'smile']],
  { blinks: [4, 78, 118, 128], wink: { t: WINK, side: 'L' } },
);

/** feet in the air: hanging on the way up, kicked back for the spike, reaching down to land */
const airFeet = (t: number, p: THREE.Vector3): { L: FootSpec; R: FootSpec } => {
  const rise = Math.sin(Math.PI * seg(t, LAUNCH, SPIKE - 4));
  const kick = clamp(1 - Math.abs(t - SPIKE) / 7);
  const reachDown = E.inOut(seg(t, LAND - 9, LAND - 1));
  const w = 0.13 + 0.15 * reachDown;
  const foot = (s: 1 | -1) => {
    const y = p.y - 0.9 + 0.22 * rise + 0.3 * E.inOut(kick) - 0.02 * reachDown;
    const z = p.z + 0.04 * rise * s - 0.32 * E.inOut(kick) + 0.06 * reachDown;
    return footAt(v(p.x + s * w, y, z), 0.1 * s, -0.55 * (1 - reachDown) + 0.6 * kick);
  };
  return { L: foot(1), R: foot(-1) };
};

const amaan = (t: number, camAz: number): BodySpec => {
  const g = groundAt(t);
  const h = hipH(t);
  const p = v(g.x, h, g.z);
  const yaw = keys([[0, 0], [LAND, 0], [LAND + 3, -0.18], [WIN, 0.05, E.inOut], [135, 0.05]], t);
  // feet: planted, airborne, landed wide
  const plant = stance(START_G.x, START_G.z, 0, 0.21);
  const air = airFeet(t, p);
  const wide = stance(LAND_G.x, LAND_G.z, yaw, 0.32 - 0.08 * E.inOut(seg(t, LAND + 6, WIN + 2)));
  const off = E.inOut(seg(t, LAUNCH - 1, LAUNCH + 3));
  const down = t < LAND ? 0 : 1;
  let L = mixFoot(plant.L, air.L, off);
  let R = mixFoot(plant.R, air.R, off, -1);
  L = mixFoot(L, wide.L, down);
  R = mixFoot(R, wide.R, down, -1);
  // torso: load, launch tall, arch back for the wind-up, whip down through the spike, hunch on landing
  const pitch = keys([[0, 0.02], [CROUCH + 3, 0.42, E.inOut], [LAUNCH - 1, 0.38], [LAUNCH + 3, -0.08, E.out], [WIND, -0.32, E.inOut], [SPIKE - 1, -0.3], [SPIKE + 3, 0.48, E.in], [IMPACT_F + 2, 0.3], [LAND - 4, 0.08, E.inOut], [LAND + 2, 0.6, E.out], [LAND + 6, 0.55], [WIN, 0.02, E.inOut]], t);
  const coil = keys([[LAUNCH, 0], [WIND, -0.36, E.inOut], [SPIKE - 1, -0.3], [SPIKE + 3, 0.32, E.in], [IMPACT_F + 4, 0.06], [LAND, 0], [WIN, 0.14, E.inOut], [135, 0.12]], t);
  const roll = keys([[LAUNCH, 0], [WIND, 0.14], [SPIKE + 3, -0.12], [LAND, 0], [WIN, -0.06], [135, -0.06]], t);
  const pelvis = v(g.x, pelvisY(h), g.z);
  // head: the ball until it lands, then us
  const ball = ballAt(Math.min(t, IMPACT_F)) ?? SET_FROM;
  const headP = v(g.x, h + 0.75, g.z);
  const toBall = ball.clone().sub(headP);
  const bodyYaw = yaw + coil;
  const ballYaw = Math.atan2(toBall.x, toBall.z) - bodyYaw;
  const ballPitch = -Math.atan2(toBall.y, Math.hypot(toBall.x, toBall.z));
  const watch = t < SET0 ? 0 : t < IMPACT_F ? E.inOut(seg(t, SET0, SET0 + 6)) : 1 - E.inOut(seg(t, IMPACT_F, IMPACT_F + 8));
  const look = lookAt(camAz, E.inOut(seg(t, IMPACT_F + 2, IMPACT_F + 10)));
  const fc = face(t);
  fc.gaze = watch > 0.5 ? [0, ballPitch < 0 ? 0.25 : -0.25] : look.gaze;
  const landing = keys([[LAND - 3, 0], [LAND + 1, 0.32], [LAND + 6, 0.3], [WIN, 0, E.inOut]], t);
  const b = bodyOf({
    pelvis,
    torso: [pitch, coil, roll],
    armL: armL(t),
    armR: armR(t),
    feet: { L, R },
    head: [clamp(ballPitch * 0.75, -0.75, 0.5) * watch + (0.04 - landing) * (1 - watch), clamp(ballYaw, -1.0, 1.0) * watch + (look.yaw - bodyYaw) * (1 - watch) * 0.8, 0],
    face: fc,
    shrug: 0.2,
  });
  // the hand meets the ball at the top of the spike
  const swing = clamp(1 - Math.abs(t - (SPIKE - 0.5)) / 3);
  if (swing > 0) reach(b, 'R', CONTACT.clone().add(v(0.0, 0.02, -0.1)), E.inOut(swing), 'open');
  // superhero landing: right fist in the sand
  const fist = clamp(Math.min(seg(t, LAND - 1, LAND + 1), 1 - seg(t, LAND + 3, LAND + 7)));
  if (fist > 0) reach(b, 'R', v(LAND_G.x - 0.32, 0.06, LAND_G.z + 0.42), E.inOut(fist), 'fist');
  return b;
};

// ---------------------------------------------------------------- the set
const vnetTex = () =>
  picture('vo-net', 256, 64, (c, w, h) => {
    c.clearRect(0, 0, w, h);
    c.strokeStyle = 'rgba(28,28,34,0.95)';
    c.lineWidth = 2.5;
    const n = 8;
    for (let i = 0; i <= n * 4; i++) {
      c.beginPath();
      c.moveTo((i * w) / (n * 4), 0);
      c.lineTo((i * w) / (n * 4), h);
      c.stroke();
    }
    for (let j = 0; j <= n; j++) {
      c.beginPath();
      c.moveTo(0, (j * h) / n);
      c.lineTo(w, (j * h) / n);
      c.stroke();
    }
  });

const VNet: React.FC = () => {
  const mat = useMemo(() => {
    const t = vnetTex();
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(2.9, 1.2);
    return new THREE.MeshStandardMaterial({ map: t, transparent: true, alphaTest: 0.3, side: THREE.DoubleSide, roughness: 0.8 });
  }, []);
  return (
    <group position={[0, 0, NET_Z]}>
      <mesh position={[0, NET_TOP - 0.5, 0]} material={mat} castShadow>
        <planeGeometry args={[POST_X * 2, 0.96]} />
      </mesh>
      {/* top and bottom bands */}
      <Box p={[0, NET_TOP - 0.035, 0]} s={[POST_X * 2, 0.07, 0.012]} c="#1F4FA8" r={0} />
      <Box p={[0, NET_TOP - 0.985, 0]} s={[POST_X * 2, 0.04, 0.01]} c="#1F4FA8" r={0} />
      {/* antennas, red and white */}
      {[-4.0, 4.0].map((x) => (
        <group key={x}>
          {Array.from({ length: 8 }).map((_, i) => (
            <Cyl key={i} p={[x, NET_TOP - 0.9 + i * 0.2 + 0.1, 0.02]} r={0.012} h={0.2} c={i % 2 ? '#F4F4F0' : '#D8322E'} n={8} />
          ))}
        </group>
      ))}
      {[-POST_X, POST_X].map((x) => (
        <Cyl key={x} p={[x, 1.3, 0]} r={0.05} h={2.6} c="#E8E6E0" o={{ m: 0.4, r: 0.35 }} />
      ))}
      {/* guy ropes */}
      {[-1, 1].map((s) => {
        const a = v(s * POST_X, 2.5, 0);
        const b = v(s * (POST_X + 1.6), 0, 0);
        const d = b.clone().sub(a);
        const q = new THREE.Quaternion().setFromUnitVectors(v(0, 1, 0), d.clone().normalize());
        return <mesh key={s} position={a.clone().add(b).multiplyScalar(0.5)} quaternion={q} material={plain('#E8E0CC', { roughness: 0.8 })} geometry={geo('vo-rope', () => new THREE.CylinderGeometry(0.008, 0.008, 1, 6))} scale={[1, d.length(), 1]} />;
      })}
    </group>
  );
};

/** blue boundary rope pegged into the sand */
const Lines: React.FC = () => {
  const m = plain('#2E62B8', { roughness: 0.7 });
  const zs = [NET_Z - 8, NET_Z + 8];
  return (
    <>
      {zs.map((z) => (
        <mesh key={z} position={[0, 0.012, z]} material={m} receiveShadow>
          <boxGeometry args={[POST_X * 2 - 0.6, 0.012, 0.05]} />
        </mesh>
      ))}
      {[-(POST_X - 0.3), POST_X - 0.3].map((x) => (
        <mesh key={x} position={[x, 0.012, NET_Z]} material={m} receiveShadow>
          <boxGeometry args={[0.05, 0.012, 16]} />
        </mesh>
      ))}
    </>
  );
};

const umbrellaTex = () =>
  picture('vo-umbrella', 512, 64, (c, w, h) => {
    const n = 12;
    for (let i = 0; i < n; i++) {
      c.fillStyle = i % 2 ? '#F4F0E6' : '#E0453A';
      c.fillRect((i * w) / n, 0, w / n + 1, h);
    }
  });
const Umbrella: React.FC<{ p: [number, number, number]; tilt?: number }> = ({ p, tilt = 0.12 }) => {
  const m = useMemo(() => new THREE.MeshStandardMaterial({ map: umbrellaTex(), roughness: 0.8, side: THREE.DoubleSide }), []);
  return (
    <group position={p} rotation={[0, 0, tilt]}>
      <Cyl p={[0, 1.1, 0]} r={0.025} h={2.2} c="#EDE7DA" />
      <mesh position={[0, 2.25, 0]} material={m} castShadow geometry={geo('vo-canopy', () => new THREE.ConeGeometry(1.2, 0.42, 24, 1, true))} />
    </group>
  );
};

const Ocean: React.FC<{ f: number }> = ({ f }) => (
  <>
    <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.04, -42]} material={plain('#2C82C4', { roughness: 0.12, metalness: 0.35 })}>
      <planeGeometry args={[220, 60]} />
    </mesh>
    <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.03, -14]} material={plain('#5BBFD8', { roughness: 0.2, metalness: 0.2 })}>
      <planeGeometry args={[220, 4]} />
    </mesh>
    {[0, 1, 2].map((i) => (
      <mesh key={i} rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.02, -12.2 - i * 1.4 + 0.25 * Math.sin(f * 0.08 + i)]} material={plain('#F6F2EA', { roughness: 0.6, transparent: true, opacity: 0.6 - i * 0.15 })}>
        <planeGeometry args={[220, 0.2]} />
      </mesh>
    ))}
  </>
);

// clouds he flies past on the way up, and a few far ones
const SKY_CLOUDS = [
  { x: -16, y: 10, z: -32, s: 9 },
  { x: 9, y: 12, z: -36, s: 11 },
  { x: 20, y: 9, z: -30, s: 7 },
  { x: -3, y: 15, z: -38, s: 9 },
];
const NEAR_CLOUDS = [
  { x: -2.4, y: 4.6, z: -4.5, s: 3.2 },
  { x: 2.2, y: 5.6, z: -5.5, s: 3.6 },
  { x: -1.6, y: 7.2, z: -6.5, s: 4.2 },
  { x: 2.6, y: 8.4, z: -3.5, s: 2.8 },
  { x: 0.6, y: 9.6, z: -7.5, s: 4.5 },
  { x: -1.7, y: 6.3, z: 1.5, s: 1.6 },
  { x: 1.6, y: 7.8, z: 2.0, s: 1.4 },
];

const BeachSet: React.FC<{ f: number }> = ({ f }) => (
  <>
    <SunnyDay span={12} sun={[3, 10, 7]} sunC="#FFF0D6" sunI={3.0} sky={['#3A86DC', '#9FD0F4', '#E4F3FA']} fog={['#D2EAF7', 32, 85]} hemi={['#D6ECFF', '#C9A878', 1.2]} back={['#FFE6C0', 0.9]} />
    <Clouds f={f} list={SKY_CLOUDS} i={0.8} />
    <Clouds f={f} list={NEAR_CLOUDS} i={0.24} drift={0.006} />
    <Ocean f={f} />
    <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.002, 0]} receiveShadow material={plain(SAND_C, { roughness: 0.98 })}>
      <planeGeometry args={[220, 54]} />
    </mesh>
    <Lines />
    <VNet />
    <Umbrella p={[3.4, 0, -5.2]} />
    <Umbrella p={[-6.5, 0, -8.5]} tilt={-0.1} />
    <Box p={[2.7, 0.2, -4.6]} s={[0.6, 0.4, 0.4]} c="#2E8FD0" r={0.04} />
    <Box p={[2.7, 0.42, -4.6]} s={[0.62, 0.05, 0.42]} c="#F4F4F0" r={0.02} />
    {[
      [-5.2, -6.5, 1.1, 0.35, 3],
      [-7.6, -9.5, 0.95, -0.25, 5],
      [5.6, -7.5, 1.15, -0.4, 7],
      [8.4, -10.5, 1.0, 0.3, 9],
      [-9.5, 2.5, 1.2, 0.2, 11],
      [9.8, 3.5, 1.1, -0.3, 13],
    ].map(([x, z, s, l, sd], i) => (
      <Palm key={i} p={[x, 0, z]} s={s} lean={l} seed={sd} c="#2F6A3E" />
    ))}
  </>
);

// ---------------------------------------------------------------- props
const ballTex = () =>
  picture('vo-ball', 512, 256, (c, w, h) => {
    const cols = ['#F6C736', '#F7F5EE', '#2D5FB8'];
    const n = 9;
    for (let i = 0; i < n; i++) {
      c.fillStyle = cols[i % 3];
      c.fillRect((i * w) / n, 0, w / n + 1, h);
    }
    c.strokeStyle = 'rgba(40,40,50,0.5)';
    c.lineWidth = 3;
    for (let i = 0; i <= n; i++) {
      c.beginPath();
      c.moveTo((i * w) / n, 0);
      c.lineTo((i * w) / n, h);
      c.stroke();
    }
  });
const VBall: React.FC<{ p: THREE.Vector3; spin: number; glowK?: number }> = ({ p, spin, glowK = 0 }) => {
  const m = useMemo(() => new THREE.MeshStandardMaterial({ map: ballTex(), roughness: 0.55 }), []);
  m.emissive.set('#FF7A20');
  m.emissiveIntensity = glowK;
  return <mesh position={p} rotation={[spin, 0.6, spin * 0.4]} material={m} castShadow geometry={geo('vo-ballg', () => new THREE.SphereGeometry(0.105, 32, 20))} />;
};

/** a moving speed line, additive */
const streakMat = () => once('vo-streak', () => new THREE.MeshBasicMaterial({ color: new THREE.Color(1.2, 1.25, 1.35), transparent: true, opacity: 0.3, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
const STREAKS = (() => {
  const r = rng(41);
  return Array.from({ length: 18 }).map(() => {
    const side = r() < 0.5 ? -1 : 1;
    return { x: side * (0.45 + r() * 0.9), z: -0.5 + r() * 1.2, ph: r() * 6, len: 0.8 + r() * 0.9 };
  });
})();
const Streaks: React.FC<{ f: number }> = ({ f }) => {
  const up = clamp(Math.min(seg(f, LAUNCH, LAUNCH + 3), 1 - seg(f, WIND - 4, SPIKE - 2)));
  const dn = clamp(Math.min(seg(f, LAND - 10, LAND - 8), 1 - seg(f, LAND - 4, LAND - 2)));
  const k = Math.max(up, dn);
  if (k <= 0.01) return null;
  const m = streakMat();
  m.opacity = 0.32 * k;
  const p = pelvisAt(f);
  const dir = up > dn ? -1 : 1; // lines rush the other way to him
  return (
    <>
      {STREAKS.map((s, i) => {
        const span = 6;
        const y = p.y - 3 + ((((s.ph + dir * f * 0.55) % span) + span) % span);
        return <mesh key={i} position={[p.x + s.x, y, p.z + s.z]} scale={[0.014, s.len, 1]} material={m} geometry={geo('vo-streakg', () => new THREE.PlaneGeometry(1, 1))} renderOrder={8} />;
      })}
    </>
  );
};

/** the crater: a dark dish with a raised rim, and a shock ring across the sand */
const Crater: React.FC<{ f: number }> = ({ f }) => {
  if (f < IMPACT_F) return null;
  const a = f - IMPACT_F;
  const r = 0.55 * E.out(clamp(a / 4));
  const ring = clamp(a / 10);
  const ringM = once('vo-ring', () => new THREE.MeshBasicMaterial({ color: new THREE.Color(1.6, 1.35, 0.9), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
  ringM.opacity = 0.7 * (1 - ring);
  const ember = Math.exp(-a / 10);
  return (
    <group position={[IMPACT.x, 0, IMPACT.z]}>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.006, 0]} scale={[r, r, 1]} material={plain('#A8875A', { roughness: 1 })} receiveShadow geometry={geo('vo-dish', () => new THREE.CircleGeometry(1, 40))} />
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.008, 0]} scale={[r * 0.55, r * 0.55, 1]} material={plain('#7E6440', { roughness: 1 })} geometry={geo('vo-dish2', () => new THREE.CircleGeometry(1, 32))} />
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.02, 0]} scale={[r * 1.08, r * 1.08, r * 1.08]} material={plain('#E2C38C', { roughness: 1 })} castShadow receiveShadow geometry={geo('vo-rim', () => new THREE.TorusGeometry(1, 0.13, 10, 40))} />
      {ember > 0.05 && <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.012, 0]} scale={[r * 0.45, r * 0.45, 1]} material={glow('#FF8A30', 1.6 * ember)} geometry={geo('vo-ember', () => new THREE.CircleGeometry(1, 32))} />}
      {ring < 1 && (
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.03, 0]} scale={[0.4 + 3.2 * E.out(ring), 0.4 + 3.2 * E.out(ring), 1]} material={ringM} geometry={geo('vo-ringg', () => new THREE.RingGeometry(0.86, 1, 56))} renderOrder={6} />
      )}
    </group>
  );
};

const BLAST: Puff[] = Array.from({ length: 8 }).map((_, i) => {
  const a = (i / 8) * Math.PI * 2;
  return {
    at: IMPACT.clone().add(v(0, 0.06, 0)),
    f0: IMPACT_F,
    dir: v(Math.cos(a) * 2.2, 2.4 + 0.6 * Math.sin(i * 1.7), Math.sin(a) * 2.2),
    life: 26 + (i % 3) * 4,
    size: 0.22,
    grow: 0.9,
    alpha: 0.95,
    n: 9,
    rise: 0.05,
    seed: 200 + i,
  };
});
const SMOKE: Puff[] = Array.from({ length: 6 }).map((_, i) => ({
  at: IMPACT.clone().add(v(0.04 * Math.sin(i), 0.1, 0.04 * Math.cos(i))),
  f0: IMPACT_F + 3 + i * 4,
  dir: v(0.1 * Math.sin(i * 2.1), 0.5, 0.05),
  life: 34,
  size: 0.18,
  grow: 1.6,
  alpha: 0.55 - 0.05 * i,
  n: 5,
  rise: 0.55,
  seed: 300 + i,
}));
const LANDING: Puff[] = Array.from({ length: 6 }).map((_, i) => {
  const a = (i / 6) * Math.PI * 2 + 0.3;
  return {
    at: v(LAND_G.x + 0.25 * Math.cos(a), 0.05, LAND_G.z + 0.25 * Math.sin(a)),
    f0: LAND,
    dir: v(Math.cos(a) * 1.2, 0.45, Math.sin(a) * 1.2),
    life: 22,
    size: 0.13,
    grow: 0.6,
    alpha: 0.85,
    n: 6,
    rise: 0.1,
    seed: 400 + i,
  };
});

type Props = { f: number };
const VoloProps: React.FC<{ shot: Shot; pose: Pose; props: Props; rig?: RigView; cast?: CastView[] }> = ({ props: { f } }) => {
  const ball = ballAt(f);
  const fire = f >= SPIKE && f < IMPACT_F + 1 ? 1 : 0;
  return (
    <>
      <Streaks f={f} />
      {ball && <VBall p={ball} spin={f * (fire ? 0.9 : 0.25)} glowK={fire * 1.4 + (f >= IMPACT_F ? 0.6 * Math.exp(-(f - IMPACT_F) / 12) : 0)} />}
      {ball && fire > 0 && (
        <>
          <Halo p={ball} s={0.34} c="#FFB040" i={1.3} id="vo-fire" />
          {[1, 2, 3, 4, 5].map((k) => {
            const back = ballAt(f - 0.3 * k);
            return back && f - 0.3 * k >= SPIKE ? <Halo key={k} p={back} s={0.42 - 0.05 * k} c="#FF7A28" i={1.1 - 0.17 * k} id={`vo-trail${k}`} /> : null;
          })}
        </>
      )}
      {f >= SPIKE && f < SPIKE + 6 && <Halo p={CONTACT} s={0.9 * (1 - (f - SPIKE) / 6)} c="#FFE6A0" i={1.3} id="vo-pop" />}
      <Crater f={f} />
      {f >= IMPACT_F && f < IMPACT_F + 7 && <Halo p={IMPACT.clone().add(v(0, 0.3, 0))} s={1.8 * (1 - (f - IMPACT_F) / 7)} c="#FFD890" i={1.2} id="vo-boom" />}
      {f >= IMPACT_F && <Puffs f={f} puffs={BLAST} tint={[1.0, 0.86, 0.64]} />}
      {f >= IMPACT_F && <Puffs f={f} puffs={SMOKE} tint={[0.62, 0.6, 0.6]} />}
      {f >= LAND && <Puffs f={f} puffs={LANDING} tint={[1.0, 0.88, 0.68]} />}
      {f >= CARD + 2 && <Confetti f={f} f0={CARD + 2} at={[LAND_G.x - 0.2, 4.2, LAND_G.z + 0.4]} n={110} spread={2.6} up={1.0} seed={151} />}
    </>
  );
};

// ---------------------------------------------------------------- camera
// on the way up the camera rides with him (a little below, looking up)
const RISE_F = [LAUNCH, 19, 22, 25, 28, 31, 34, SPIKE];
const riseTy: [number, number][] = RISE_F.map((f) => [f, hipH(f) + 0.45]);
const riseY: [number, number][] = RISE_F.map((f) => [f, hipH(f) - 0.55 - 0.25 * seg(f, LAUNCH, SPIKE)]);

export const voloSkySpike: ClipDef<Props> = {
  id: 'volo-1-3d',
  set: 'custom',
  Set: ({ f }) => <BeachSet f={f} />,
  envAt: [0, 2, 1],
  remap: makeRemap(),
  character: 'blender',
  camera: camDef(
    {
      az: [[0, 8], [LAUNCH, 5], [SPIKE, 0], [IMPACT_F, -8], [LAND, -6], [WIN, -2], [135, 0]],
      y: [[0, 0.85], [12, 0.82], ...riseY, [39, 5.6], [42, 2.2], [IMPACT_F, 1.35], [52, 1.5], [LAND, 1.3], [WIN, 1.35], [135, 1.4]],
      dist: [[0, 4.4], [LAUNCH, 4.2], [SPIKE, 4.0], [IMPACT_F, 3.8], [52, 4.6], [LAND, 4.0], [WIN, 3.6], [135, 3.7]],
      ty: [[0, 0.95], [12, 0.85], ...riseTy, [39, 6.2], [42, 1.6], [IMPACT_F, 0.45], [52, 0.8], [60, 1.1], [LAND, 1.0], [WIN, 1.3], [135, 1.3]],
      tx: [[0, 0], [SPIKE, 0], [IMPACT_F, -0.45], [52, -0.3], [LAND, 0.3], [WIN, 0.35], [135, 0.35]],
      tz: [[0, -1.4], [LAUNCH, -1.3], [SPIKE, -0.4], [IMPACT_F, 2.8], [52, 2.4], [LAND, 1.7], [135, 1.7]],
      fov: [[0, 40], [SPIKE - 4, 38], [IMPACT_F, 42], [LAND, 40], [135, 40]],
    },
    [[SPIKE, 0.4], [IMPACT_F, 1.0], [LAND, 0.6]],
    [SPIKE, IMPACT_F],
  ),
  state: (shot: Shot) => ({ body: amaan(shot.t, shot.cam.az), props: { f: shot.f } }),
  Props: VoloProps,
  words: [
    { f: SPIKE, text: 'SPIKE!', x: 540, y: 320, size: 190, rot: -5, color: '#FFD064', dur: 12 },
    { f: IMPACT_F, text: 'BOOM!', x: 540, y: 1500, size: 230, rot: 6, color: '#FFFFFF', dur: 14 },
  ],
  shorts: true,
  skirtStiff: 0.9,
  cardLift: 0.12,
  card: { kind: 'ribbon', title: 'SKY SPIKE', start: CARD, color: VGOLD, dark: VGOLD_D, pts: '+0.5' },
  fx: fxHits([[SPIKE, 0.4], [IMPACT_F, 0.9], [LAND, 0.4]], { bloom: 0.8 }),
};
