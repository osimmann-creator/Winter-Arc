import React, { useMemo } from 'react';
import * as THREE from 'three';
import { RigView } from '../blender/rig';
import { E, clamp, keys, rng, seg } from '../kit/math';
import { ARMS, ArmPose, armTrack, v } from '../kit/moves';
import { BodySpec, FootSpec, Pose, faceTimeline, lookAt, makeRemap } from '../kit/rig';
import { CastView, ClipDef, Shot } from '../kit/stage';
import { Box, Confetti, Cyl, Sign, bodyOf, camDef, footAt, fxHits, pelvisY, stance, swingArms, walk } from '../jokes/kit';
import { Halo, Puff, Puffs, geo, picture, plain } from '../jokes/look';
import { mixFoot as mixFoot0 } from './octagon';

/** mixFoot that keeps the first foot whole (its real-world goal too) at k = 0 */
const mixFoot = (a: FootSpec, b: FootSpec, k: number, sd: 1 | -1 = 1): FootSpec => (k <= 0 ? a : k >= 1 ? b : mixFoot0(a, b, k, sd));
import { Clouds, SunnyDay } from './park';

// soccer-1-3d · Golazo. A stadium on a bright afternoon; we stand in front of
// him, the goal behind him. A cross comes in from the left (0-26); he
// crouches (14), goes up and over backwards and scissors it, WHAM! (26), a
// bicycle kick over his own head into the top of the net, GOOOOAL! (34). The
// net bulges, the crowd goes up. He comes down on his feet (44), runs at us
// and drops into a knee slide (50-64), both arms flexed, roaring. Card 80.
// Same beats as the cartoon soccer-1.

const CROUCH = 14;
const UP = 17;
const KICK = 26;
const GOAL_F = 34;
const LAND = 44;
const RUN0 = 46;
const KNEES = 52;
const STOP = 64;
const CARD = 80;
const WINK = 100;

export const SGREEN = '#2FA36B';
export const SGREEN_D = '#1D6E48';

const GOAL_Z = -6.5; // goal line
const GOAL_W = 7.32;
const GOAL_H = 2.44;
const NET_D = 1.9;
const BACK_Z = GOAL_Z - NET_D;

// ---------------------------------------------------------------- where he is
const SPOT = { x: 0, z: 0 };
const BACK = { x: 0, z: -0.35 }; // where the flip lands him
const RUN = { t0: RUN0, t1: KNEES + 1, from: [BACK.x, BACK.z] as [number, number], to: [0, 0.75] as [number, number], step: 4, run: true, width: 0.12 };
const SLID = { x: 0, z: 2.35 };

const groundAt = (t: number) => {
  if (t < UP) return { ...SPOT };
  if (t < LAND) {
    const u = E.inOut(seg(t, UP, LAND));
    return { x: SPOT.x + (BACK.x - SPOT.x) * u, z: SPOT.z + (BACK.z - SPOT.z) * u };
  }
  if (t < KNEES) return walk(t, RUN).ground;
  const k = walk(KNEES, RUN).ground;
  const u = E.out(seg(t, KNEES, STOP));
  return { x: k.x + (SLID.x - k.x) * u, z: k.z + (SLID.z - k.z) * u };
};
/** his pelvis height (real m) */
const hipH = (t: number) =>
  keys(
    [
      [0, 0.99],
      [CROUCH - 4, 0.98],
      [CROUCH + 1, 0.72, E.inOut],
      [UP, 0.76],
      [21, 1.45, E.out],
      [KICK, 1.78, E.out],
      [30, 1.68],
      [40, 1.02, E.in],
      [LAND, 0.68, E.out],
      [RUN0, 0.86, E.inOut],
      [RUN0 + 3, 0.98, E.out],
      [KNEES - 1, 0.95],
      [KNEES + 2, 0.64, E.out],
      [STOP, 0.62],
      [135, 0.62],
    ],
    t,
  );
const pelvisAt = (t: number) => {
  const g = groundAt(t);
  return v(g.x, hipH(t), g.z);
};

// ---------------------------------------------------------------- the ball
const CROSS0 = v(-6.5, 0.3, 2.6);
const CONTACT = pelvisAt(KICK).add(v(-0.14, 0.74, -0.12));
const NET_HIT = v(-0.7, 1.55, BACK_Z + 0.12);
const REST = v(-0.6, 0.11, BACK_Z + 0.35);
const ballAt = (f: number): THREE.Vector3 => {
  if (f < KICK) {
    const u = seg(f, 0, KICK);
    const p = CROSS0.clone().lerp(CONTACT, u);
    p.y += 3.4 * Math.sin(Math.PI * u) * (1 - 0.25 * u);
    return p;
  }
  if (f < GOAL_F) {
    const u = E.out(seg(f, KICK, GOAL_F));
    const p = CONTACT.clone().lerp(NET_HIT, u);
    p.y += 0.7 * Math.sin(Math.PI * u);
    return p;
  }
  const u = seg(f, GOAL_F, GOAL_F + 9);
  const p = NET_HIT.clone().lerp(REST, u);
  p.y = NET_HIT.y + (REST.y - NET_HIT.y) * u * u + 0.18 * Math.sin(Math.PI * seg(f, GOAL_F + 9, GOAL_F + 15));
  return p;
};

// ---------------------------------------------------------------- him
const READY: ArmPose = { at: [0.42, -0.12, 0.2], axis: [0.2, 0, 1], pole: [1, 0.1, -0.5], shape: 'open', palm: [-0.6, 0, 0.6] };
const LOAD: ArmPose = { at: [0.34, -0.2, 0.4], axis: [0, -0.3, 1], pole: [1, 0.2, -0.3], shape: 'open', palm: [0, -1, 0] };
const FLING: ArmPose = { at: [0.7, 0.2, -0.05], axis: [1, -0.3, 0], pole: [0.2, -1, -0.3], shape: 'open', palm: [0, -1, 0] };
const BRACE: ArmPose = { at: [0.5, 0.25, 0.42], axis: [0.4, 0, 1], pole: [1, -0.4, -0.2], shape: 'open', palm: [0, -1, 0.3] };
const ROAR: ArmPose = { at: [0.6, 0.66, 0.16], axis: [0, 0, -1], pole: [1, -0.4, -0.3], shape: 'fist' };

const arms = (side: 'L' | 'R') =>
  armTrack([
    [0, READY],
    [CROUCH - 3, LOAD, 4],
    [UP, 'up', 3],
    [UP + 4, FLING, 5],
    [36, BRACE, 6],
    [LAND + 2, side === 'L' ? READY : READY, 4],
    [KNEES - 2, ROAR, 5],
    [STOP - 2, ARMS.flexBig, 6],
  ]);
const armL = arms('L');
const armR = arms('R');
const face = faceTimeline(
  [[0, 'focus'], [CROUCH, 'grit'], [UP + 3, 'strain'], [KICK, 'pop'], [KICK + 5, 'wow'], [GOAL_F + 2, 'grin'], [LAND, 'grit'], [RUN0 + 2, 'wow'], [STOP + 10, 'grin'], [CARD + 6, 'cocky'], [WINK + 12, 'smile']],
  { blinks: [6, 74, 118, 128], wink: { t: WINK, side: 'L' } },
);

/** a foot offset from his pelvis (real m), keyed: [frame, dx, dy, dz] */
const offKeys = (k: [number, number, number, number][]) => (t: number) => v(keys(k.map(([f, x]) => [f, x, E.inOut] as [number, number, typeof E.inOut]), t), keys(k.map(([f, , y]) => [f, y, E.inOut] as [number, number, typeof E.inOut]), t), keys(k.map(([f, , , z]) => [f, z, E.inOut] as [number, number, typeof E.inOut]), t));
// the right (kicking) foot: coiled, whips up over his head, follows through
const kickR = offKeys([
  [UP, -0.13, -0.86, 0.05],
  [UP + 4, -0.14, -0.5, 0.4],
  [KICK - 3, -0.14, -0.05, 0.45],
  [KICK, -0.14, 0.66, -0.12],
  [KICK + 4, -0.14, 0.5, -0.55],
  [34, -0.14, -0.4, -0.2],
  [40, -0.14, -0.86, 0.06],
]);
// the left leg goes up first, then scissors down past it
const kickL = offKeys([
  [UP, 0.13, -0.86, 0.05],
  [UP + 3, 0.14, -0.6, 0.3],
  [22, 0.14, 0.1, 0.62],
  [KICK, 0.14, -0.5, 0.5],
  [31, 0.14, -0.75, 0.25],
  [40, 0.14, -0.86, 0.06],
]);
// on his knees: shins flat, toes behind
const kneelFeet = (x: number, z: number): { L: FootSpec; R: FootSpec } => ({
  L: footAt(v(x + 0.24, 0.09, z - 0.48), 0.2, 1.2),
  R: footAt(v(x - 0.24, 0.09, z - 0.48), -0.2, 1.2),
});

const amaan = (t: number, camAz: number): BodySpec => {
  const g = groundAt(t);
  const h = hipH(t);
  const p = v(g.x, h, g.z);
  const yaw = 0;
  // feet
  const plant = stance(SPOT.x, SPOT.z, 0, 0.2);
  const airL = footAt(p.clone().add(kickL(t)), 0.1, keys([[UP, 0], [KICK, 0.4], [40, 0.2]], t));
  const airR = { ...footAt(p.clone().add(kickR(t)), -0.1, keys([[UP, 0], [KICK - 2, -0.7], [KICK + 4, 0.5], [40, 0.2]], t)), pole: v(-0.3, 0.2 + 0.8 * clamp(1 - Math.abs(t - KICK) / 6), 1).normalize() };
  const off = E.inOut(seg(t, UP - 1, UP + 2));
  const down = E.inOut(seg(t, LAND - 2, LAND));
  const landed = stance(BACK.x, BACK.z, 0, 0.26);
  const w = walk(t, RUN);
  const kneel = kneelFeet(g.x, g.z);
  let L = mixFoot(plant.L, airL, off);
  let R = mixFoot(plant.R, airR, off, -1);
  L = mixFoot(L, landed.L, down);
  R = mixFoot(R, landed.R, down, -1);
  const run = E.inOut(seg(t, RUN0, RUN0 + 1));
  L = mixFoot(L, w.feet.L, run);
  R = mixFoot(R, w.feet.R, run, -1);
  const knees = E.inOut(seg(t, KNEES - 1, KNEES + 2));
  L = mixFoot(L, kneel.L, knees);
  R = mixFoot(R, kneel.R, knees, -1);
  // arms: pumping on the run
  const pump = swingArms(w.phase, w.speed, true);
  const runK = t >= RUN0 && t < KNEES - 2 ? E.inOut(seg(t, RUN0, RUN0 + 2)) : 0;
  const aL = runK > 0 ? pump.L : armL(t);
  const aR = runK > 0 ? pump.R : armR(t);
  // torso: lean back over the ball, all the way back for the kick, then up again to land
  const pitch = keys([[0, 0.04], [CROUCH + 1, 0.3, E.inOut], [UP, 0.24], [21, -0.45, E.inOut], [KICK, -1.2, E.inOut], [30, -1.05], [38, -0.25, E.inOut], [LAND, 0.32, E.out], [RUN0 + 2, 0.18], [KNEES, 0.1], [KNEES + 3, -0.5, E.out], [STOP, -0.46], [STOP + 12, -0.3, E.inOut], [135, -0.28]], t);
  const roll = keys([[UP, 0], [KICK, 0.12], [LAND, 0], [135, 0]], t);
  const twist = keys([[0, 0], [KICK, -0.14], [LAND, 0], [STOP + 4, 0.08], [135, 0.06]], t);
  const pelvis = v(g.x, pelvisY(h), g.z);
  // head: on the ball till it's in, then up to the sky, then us
  const ball = ballAt(Math.min(t, GOAL_F));
  const headP = v(g.x, h + 0.75, g.z);
  const toBall = ball.clone().sub(headP);
  const ballYaw = Math.atan2(toBall.x, toBall.z) - yaw;
  const ballPitch = -Math.atan2(toBall.y, Math.hypot(toBall.x, toBall.z));
  const watch = t < KICK + 2 ? 1 : 1 - E.inOut(seg(t, KICK + 2, KICK + 8));
  const look = lookAt(camAz, E.inOut(seg(t, LAND - 2, LAND + 6)));
  const roar = keys([[KNEES, 0], [KNEES + 4, -0.42, E.out], [STOP + 6, -0.36], [STOP + 14, 0, E.inOut]], t);
  const fc = face(t);
  fc.gaze = watch > 0.5 ? [0, ballPitch < 0 ? 0.25 : -0.25] : look.gaze;
  if (t > KNEES && t < STOP + 12) fc.mouthScale *= 1 + 0.12 * Math.sin((t - KNEES) / 2.2);
  return bodyOf({
    pelvis,
    torso: [pitch, twist, roll],
    armL: aL,
    armR: aR,
    feet: { L, R },
    head: [clamp(ballPitch * 0.7, -0.9, 0.5) * watch + roar * (1 - watch), clamp(ballYaw, -1.0, 1.0) * watch + (look.yaw - yaw) * (1 - watch) * 0.8, 0],
    face: fc,
    shrug: 0.2,
  });
};

// ---------------------------------------------------------------- the stadium
const netTex = () =>
  picture('so-net', 128, 128, (c, w, h) => {
    c.clearRect(0, 0, w, h);
    c.strokeStyle = 'rgba(250,250,250,0.95)';
    c.lineWidth = 3;
    for (let i = 0; i <= 8; i++) {
      c.beginPath();
      c.moveTo((i * w) / 8, 0);
      c.lineTo((i * w) / 8, h);
      c.stroke();
      c.beginPath();
      c.moveTo(0, (i * h) / 8);
      c.lineTo(w, (i * h) / 8);
      c.stroke();
    }
  });
const useNetMat = (rx: number, ry: number) =>
  useMemo(() => {
    const t = netTex().clone();
    t.needsUpdate = true;
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(rx, ry);
    return new THREE.MeshStandardMaterial({ map: t, transparent: true, alphaTest: 0.3, side: THREE.DoubleSide, roughness: 0.8 });
  }, [rx, ry]);

const Goal: React.FC<{ f: number }> = ({ f }) => {
  const back = useNetMat(GOAL_W / 0.9, GOAL_H / 0.9);
  const side = useNetMat(NET_D / 0.9, GOAL_H / 0.9);
  const top = useNetMat(GOAL_W / 0.9, NET_D / 0.9);
  const bg = useMemo(() => new THREE.PlaneGeometry(GOAL_W, GOAL_H, 36, 14), []);
  // the back net bulges where the ball hits and ripples out
  const base = useMemo(() => Float32Array.from(bg.attributes.position.array as Float32Array), [bg]);
  const pos = bg.attributes.position.array as Float32Array;
  const a = f - GOAL_F;
  const amp = a >= 0 ? 0.42 * Math.exp(-a * 0.11) : 0;
  for (let i = 0; i < pos.length; i += 3) {
    const x = base[i];
    const y = base[i + 1] + GOAL_H / 2;
    const d = Math.hypot(x - NET_HIT.x, y - NET_HIT.y);
    pos[i + 2] = amp > 0 ? -amp * Math.cos(d / 0.28 - a * 0.9) * Math.exp(-d / 0.9) * clamp(a / 1.5) : 0;
  }
  bg.attributes.position.needsUpdate = true;
  bg.computeVertexNormals();
  const post = { m: 0.1, r: 0.35 };
  return (
    <group>
      {[-GOAL_W / 2, GOAL_W / 2].map((x) => (
        <Cyl key={x} p={[x, GOAL_H / 2, GOAL_Z]} r={0.06} h={GOAL_H} c="#FAFAF8" o={post} />
      ))}
      <Cyl p={[0, GOAL_H, GOAL_Z]} rot={[0, 0, Math.PI / 2]} r={0.06} h={GOAL_W + 0.12} c="#FAFAF8" o={post} />
      {[-GOAL_W / 2, GOAL_W / 2].map((x) => (
        <Cyl key={`b${x}`} p={[x, GOAL_H / 2, BACK_Z]} r={0.03} h={GOAL_H} c="#E0E0E0" o={post} />
      ))}
      <mesh position={[0, GOAL_H / 2, BACK_Z]} geometry={bg} material={back} />
      {[-GOAL_W / 2, GOAL_W / 2].map((x) => (
        <mesh key={`s${x}`} position={[x, GOAL_H / 2, GOAL_Z - NET_D / 2]} rotation={[0, Math.PI / 2, 0]} material={side}>
          <planeGeometry args={[NET_D, GOAL_H]} />
        </mesh>
      ))}
      <mesh position={[0, GOAL_H, GOAL_Z - NET_D / 2]} rotation={[Math.PI / 2, 0, 0]} material={top}>
        <planeGeometry args={[GOAL_W, NET_D]} />
      </mesh>
    </group>
  );
};

/** mowed stripes, the goal line and the six-yard box */
const Pitch: React.FC = () => {
  const line = plain('#F6F6F2', { roughness: 0.7 });
  return (
    <>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.004, 0]} receiveShadow material={plain('#5FAE56', { roughness: 0.95 })}>
        <planeGeometry args={[120, 120]} />
      </mesh>
      {Array.from({ length: 12 }).map((_, i) => (
        <mesh key={i} rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.002, GOAL_Z - 4 + i * 4]} receiveShadow material={plain('#6CBE63', { roughness: 0.95 })}>
          <planeGeometry args={[120, 2]} />
        </mesh>
      ))}
      <mesh position={[0, 0.003, GOAL_Z]} material={line} receiveShadow>
        <boxGeometry args={[60, 0.004, 0.12]} />
      </mesh>
      <mesh position={[0, 0.003, GOAL_Z + 5.5]} material={line} receiveShadow>
        <boxGeometry args={[18.32, 0.004, 0.12]} />
      </mesh>
      {[-9.16, 9.16].map((x) => (
        <mesh key={x} position={[x, 0.003, GOAL_Z + 2.75]} material={line} receiveShadow>
          <boxGeometry args={[0.12, 0.004, 5.5]} />
        </mesh>
      ))}
    </>
  );
};

const SHIRTS = ['#F15F75', '#6A5BE0', '#FFD064', '#6ACC86', '#A98BFF', '#F88F4D', '#FFFFFF', '#2FA36B'];
const SKINS = ['#E8B08A', '#C58C65', '#875C3F', '#F2CFAE', '#A8714C'];
const CROWD = (() => {
  const r = rng(23);
  const out: { x: number; y: number; z: number; shirt: string; skin: string; ph: number; arms: boolean }[] = [];
  for (let row = 0; row < 6; row++)
    for (let i = 0; i < 34; i++) {
      out.push({
        x: -17 + i + (row % 2) * 0.5 + (r() - 0.5) * 0.2,
        y: 1.35 + row * 0.62,
        z: -15.2 - row * 0.9,
        shirt: SHIRTS[Math.floor(r() * SHIRTS.length)],
        skin: SKINS[Math.floor(r() * SKINS.length)],
        ph: r() * 6.28,
        arms: r() < 0.55,
      });
    }
  return out;
})();
const Crowd: React.FC<{ f: number }> = ({ f }) => {
  const cheer = seg(f, GOAL_F, GOAL_F + 5);
  const body = geo('so-body', () => new THREE.CapsuleGeometry(0.2, 0.32, 4, 8));
  const head = geo('so-head', () => new THREE.SphereGeometry(0.13, 12, 8));
  const arm = geo('so-arm', () => new THREE.CapsuleGeometry(0.05, 0.36, 3, 6));
  return (
    <>
      {CROWD.map((c, i) => {
        const jump = 0.04 * Math.max(0, Math.sin(f / 3 + c.ph)) + cheer * 0.22 * Math.max(0, Math.sin(f / 2.3 + c.ph));
        const up = c.arms && cheer > 0.3;
        return (
          <group key={i} position={[c.x, c.y + jump, c.z]}>
            <mesh position={[0, 0.36, 0]} geometry={body} material={plain(c.shirt, { roughness: 0.85 })} />
            <mesh position={[0, 0.84, 0]} geometry={head} material={plain(c.skin, { roughness: 0.7 })} />
            {up &&
              [-1, 1].map((s) => (
                <mesh key={s} position={[s * 0.24, 0.92, 0]} rotation={[0, 0, s * -0.35]} geometry={arm} material={plain(c.skin, { roughness: 0.7 })} />
              ))}
          </group>
        );
      })}
    </>
  );
};

const Stands: React.FC<{ f: number }> = ({ f }) => (
  <>
    {/* ad boards along the end line */}
    <group position={[0, 0, -11.5]}>
      <Box p={[0, 0.5, 0]} s={[40, 1.0, 0.12]} c="#1E1A3A" r={0} />
      {[-12, -4, 4, 12].map((x, i) => (
        <Sign key={x} p={[x, 0.5, 0.07]} w={7.2} h={0.82} text={i % 2 ? 'NO EXCUSES' : 'WINTER ARC'} bg="#7254DC" fg="#FFD064" depth={0} border={null} radius={0} />
      ))}
    </group>
    {/* tiers */}
    {Array.from({ length: 7 }).map((_, row) => (
      <Box key={row} p={[0, 0.6 + row * 0.62, -15.2 - row * 0.9]} s={[44, 1.2 + row * 0.0, 0.9]} c={row % 2 ? '#5E46C2' : '#6A52D0'} r={0} />
    ))}
    <Box p={[0, 1.1, -14.3]} s={[44, 0.25, 0.25]} c="#FFFFFF" r={0} />
    <Crowd f={f} />
    {/* back wall and roof */}
    <Box p={[0, 4.5, -21.4]} s={[46, 9, 0.4]} c="#4A3A9A" r={0} />
    <Box p={[0, 8.4, -18.6]} s={[46, 0.3, 6.4]} c="#E8E6F4" r={0} />
    {/* light towers */}
    {[-15, 15].map((x) => (
      <group key={x} position={[x, 0, -19]}>
        <Cyl p={[0, 7, 0]} r={0.22} h={14} c="#A3A2B9" o={{ m: 0.5, r: 0.4 }} />
        <Box p={[0, 14.3, 0.2]} s={[3.2, 1.4, 0.4]} c="#F0EBFB" r={0.04} />
        {[-1, 0, 1].map((k) => (
          <mesh key={k} position={[k * 0.95, 14.3, 0.42]} material={plain('#FFF4C8', { emissive: '#FFF0B0', emissiveIntensity: 1.2 })}>
            <circleGeometry args={[0.38, 20]} />
          </mesh>
        ))}
      </group>
    ))}
  </>
);

const CLOUDS = [
  { x: -18, y: 14, z: -38, s: 9 },
  { x: 6, y: 17, z: -40, s: 11 },
  { x: 22, y: 13, z: -36, s: 8 },
];

const StadiumSet: React.FC<{ f: number }> = ({ f }) => (
  <>
    <SunnyDay span={12} sun={[5, 10, 8]} sunC="#FFF1DC" sunI={2.9} sky={['#4B8EE8', '#A8D2F8', '#DDEFFB']} fog={['#D2E8F8', 40, 90]} hemi={['#D2E8FF', '#4E7A3A', 1.1]} back={['#FFE6C0', 0.9]} />
    <Clouds f={f} list={CLOUDS} i={0.85} />
    <Pitch />
    <Goal f={f} />
    <Stands f={f} />
  </>
);

// ---------------------------------------------------------------- props
const ballTex = () =>
  picture('so-ball', 512, 256, (c, w, h, r) => {
    c.fillStyle = '#F7F7F4';
    c.fillRect(0, 0, w, h);
    c.fillStyle = '#1E1E26';
    const spots: [number, number][] = [
      [0.1, 0.5],
      [0.3, 0.5],
      [0.5, 0.5],
      [0.7, 0.5],
      [0.9, 0.5],
      [0.0, 0.18],
      [0.2, 0.18],
      [0.4, 0.18],
      [0.6, 0.18],
      [0.8, 0.18],
      [0.0, 0.82],
      [0.2, 0.82],
      [0.4, 0.82],
      [0.6, 0.82],
      [0.8, 0.82],
      [0.5, 0.0],
      [0.5, 1.0],
    ];
    for (const [x, y] of spots) {
      c.beginPath();
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2 - Math.PI / 2 + r() * 0.2;
        const px = x * w + Math.cos(a) * 28;
        const py = y * h + Math.sin(a) * 22;
        if (i) c.lineTo(px, py);
        else c.moveTo(px, py);
      }
      c.closePath();
      c.fill();
    }
  });
const SBall: React.FC<{ p: THREE.Vector3; spin: number }> = ({ p, spin }) => {
  const m = useMemo(() => new THREE.MeshStandardMaterial({ map: ballTex(), roughness: 0.45 }), []);
  return <mesh position={p} rotation={[spin, 0.4, spin * 0.3]} material={m} castShadow geometry={geo('so-ballg', () => new THREE.SphereGeometry(0.11, 32, 20))} />;
};

const GRASS: Puff[] = Array.from({ length: 8 }).map((_, i) => ({
  at: v(SLID.x + 0.16 * (i % 2 ? 1 : -1), 0.05, 0.9 + i * 0.18),
  f0: KNEES + Math.round(i * 1.4),
  dir: v((i % 2 ? 1 : -1) * 0.5, 0.55, 0.2),
  life: 18,
  size: 0.08,
  grow: 0.4,
  alpha: 0.7,
  n: 5,
  rise: 0.05,
  seed: 50 + i,
}));
const BITS = (() => {
  const r = rng(77);
  return Array.from({ length: 26 }).map((_, i) => ({ f0: KNEES + 1 + Math.floor(i / 3), x: (r() < 0.5 ? -1 : 1) * (0.1 + r() * 0.2), vx: (r() - 0.5) * 1.6, vy: 1.4 + r() * 1.4, vz: 0.6 + r() * 0.8, c: r() < 0.6 ? '#4E9A46' : '#6C4A30', s: 0.018 + r() * 0.02 }));
})();
/** turf and grass flicked up by his knees */
const Turf: React.FC<{ f: number }> = ({ f }) => (
  <>
    {BITS.map((b, i) => {
      const a = (f - b.f0) / 30;
      if (a <= 0 || a > 0.55) return null;
      const o = pelvisAt(b.f0);
      const y = 0.04 + b.vy * a - 4.9 * a * a;
      if (y < 0) return null;
      return <mesh key={i} position={[o.x + b.x + b.vx * a, y, o.z + 0.1 + b.vz * a]} rotation={[f * 0.4 + i, i, 0]} material={plain(b.c, { roughness: 0.9 })} geometry={geo('so-bit', () => new THREE.BoxGeometry(1, 0.3, 0.6))} scale={b.s} />;
    })}
  </>
);

type Props = { f: number };
const SoccerProps: React.FC<{ shot: Shot; pose: Pose; props: Props; rig?: RigView; cast?: CastView[] }> = ({ props: { f } }) => {
  const ball = ballAt(f);
  const fast = f >= KICK && f < GOAL_F ? 1 : 0;
  return (
    <>
      <SBall p={ball} spin={f * (fast ? 1.1 : 0.35)} />
      {fast > 0 &&
        [1, 2, 3, 4].map((k) => {
          const back = ballAt(f - 0.35 * k);
          return f - 0.35 * k >= KICK ? <Halo key={k} p={back} s={0.3 - 0.04 * k} c="#FFFFFF" i={0.7 - 0.13 * k} id={`so-trail${k}`} /> : null;
        })}
      {f >= KICK && f < KICK + 6 && <Halo p={CONTACT} s={1.1 * (1 - (f - KICK) / 6)} c="#FFE08A" i={1.4} id="so-pop" />}
      {f >= GOAL_F && f < GOAL_F + 6 && <Halo p={NET_HIT.clone().add(v(0, 0, 0.2))} s={1.4 * (1 - (f - GOAL_F) / 6)} c="#FFFFFF" i={1.0} id="so-net" />}
      {f >= KNEES && <Puffs f={f} puffs={GRASS} tint={[0.85, 1.0, 0.8]} />}
      <Turf f={f} />
      {f >= GOAL_F + 2 && <Confetti f={f} f0={GOAL_F + 2} at={[0, 5.5, -2.5]} n={140} spread={4.5} up={0.8} seed={161} />}
    </>
  );
};

// ---------------------------------------------------------------- camera
export const soccerGolazo: ClipDef<Props> = {
  id: 'soccer-1-3d',
  set: 'custom',
  Set: ({ f }) => <StadiumSet f={f} />,
  envAt: [0, 1.6, 1],
  remap: makeRemap(),
  character: 'blender',
  camera: camDef(
    {
      az: [[0, -12], [CROUCH, -30], [KICK, -68], [GOAL_F, -40], [LAND, -12], [KNEES, -10], [STOP, -24], [135, -22]],
      y: [[0, 1.35], [CROUCH, 1.25], [KICK, 1.35], [GOAL_F, 1.5], [LAND, 1.3], [KNEES, 1.0], [STOP, 0.8], [135, 0.85]],
      dist: [[0, 5.0], [CROUCH, 5.2], [KICK, 6.8], [GOAL_F, 7.0], [LAND, 5.4], [KNEES, 4.4], [STOP, 3.5], [135, 3.6]],
      ty: [[0, 1.2], [CROUCH, 1.05], [KICK, 1.75], [GOAL_F, 1.6], [LAND, 1.1], [KNEES, 1.0], [STOP, 0.95], [135, 0.98]],
      tx: [[0, -0.2], [KICK, 0], [GOAL_F, -0.15], [LAND, 0], [135, 0]],
      tz: [[0, 0], [KICK, -0.3], [GOAL_F, -0.6], [LAND, -0.3], [KNEES, 0.8], [STOP, 2.3], [135, 2.35]],
      fov: [[0, 40], [KICK - 4, 38], [KICK + 4, 40], [GOAL_F, 38], [135, 40]],
    },
    [[KICK, 0.6], [GOAL_F, 0.4], [KNEES, 0.3]],
    [KICK],
  ),
  state: (shot: Shot) => ({ body: amaan(shot.t, shot.cam.az), props: { f: shot.f } }),
  Props: SoccerProps,
  words: [
    { f: KICK, text: 'WHAM!', x: 300, y: 520, size: 160, rot: -12, color: '#FFD064', dur: 16 },
    { f: GOAL_F, text: 'GOOOOAL!', x: 540, y: 330, size: 180, rot: -6, color: '#FFD064', dur: 40 },
  ],
  shorts: true,
  skirtStiff: 0.9,
  cardLift: 0.12,
  card: { kind: 'ribbon', title: 'GOLAZO!', start: CARD, color: SGREEN, dark: SGREEN_D, pts: '+0.5' },
  fx: fxHits([[KICK, 0.6], [GOAL_F, 0.5]], { bloom: 0.8 }),
};
