import React from 'react';
import * as THREE from 'three';
import { RigView } from '../blender/rig';
import { E, clamp, seg, spline } from '../kit/math';
import { ArmPose, blendArm, v } from '../kit/moves';
import { BodySpec, EXPR, faceTimeline, makeRemap } from '../kit/rig';
import { CastView, ClipDef, Shot } from '../kit/stage';
import { ARM, Box, Cyl, Sign, Sky, bodyOf, camDef, footAt, fxHits, mat, pelvisY, reach } from './kit';
import { Glitter, Halo, Slab, Snowfall, asphalt, geo, metric, once, snowMaps, snowSoft, surface } from './look';
import { Hills, House, Mailbox, Snowman, Spruce, StreetLamp } from './suburb';
import { OnHead, Shades } from './wear';

// joke-mycar-3d · My Car, My Rules. A snowy suburban street on a bright
// winter afternoon. The friend drives, in shades, one arm slung over the
// passenger seat; Osim rides shotgun, gripping the handle above the door.
// "MY CAR. MY RULES." (18). The car hits ice at 40 and fishtails down the
// street (SKRRRT, 64), swings round and noses into the snowbank: BONK (78).
// Snow bursts over the hood, both airbags go off in their faces (80), a
// clump of snow drops onto the roof (88), the bags sag (96) and stars circle
// two dazed heads (94 on). Card at 120.

const LINE = 18;
const ICE = 40;
const BONK = 78;
const BAGS = 80;
const DAZED = 86;
const CLUMP = 100;
const SAG = 96;
const STARS = 94;
const CARD = 120;

Object.assign(EXPR, {
  uneasy: { lid: 0.12, lidLow: 0.1, lidTilt: -0.22, browY: 0.022, browAng: -0.32, mouth: 'grit', mouthScale: 0.85, blush: 0.15 },
  dazed: { lid: 0.62, lidLow: 0.25, lidTilt: -0.12, browY: 0.004, browAng: -0.12, mouth: 'o', mouthScale: 0.6, blush: 0.05 },
});

// ---------------------------------------------------------------- the car and where it is
// The car's own frame: its nose to +x, its roof up, the passenger side to +z.
const SEAT_X = -0.24;
const SEAT_Y = 0.5;
const FLOOR_Y = 0.36;
const OSIM_Z = 0.45;
const DRIVER_Z = -0.45;
/** the steering wheel's middle, its tilt (back toward the driver) and size */
const WHEEL_C = v(0.4, 1.0, DRIVER_Z);
const WHEEL_TILT = 0.55;
const WHEEL_R = 0.18;

const SPEED = 0.275; // metres a frame down the street, before the ice
const P0 = v(-2, 0, 1.0); // where it is at ICE
const P1 = v(0.6, 0, 1.0);
const P2 = v(3.0, 0, 2.2); // where it stops in the snowbank
const bez = (u: number) => P0.clone().multiplyScalar((1 - u) ** 2).add(P1.clone().multiplyScalar(2 * (1 - u) * u)).add(P2.clone().multiplyScalar(u * u));
/** how far along the skid it is (it brakes, still moving when it hits) */
const skid = (u: number) => 1.8 * u - 1.1 * u * u + 0.3 * u * u * u;
const yawKeys: [number, number][] = [[ICE, 0], [48, 0.22], [57, -0.18], [66, -0.64], [72, -0.66], [BONK, -0.58]];

export type CarState = { pos: THREE.Vector3; yaw: number; pitch: number; roll: number; q: THREE.Quaternion; steer: number; spin: number };
const yawAt = (f: number) => (f <= ICE ? 0 : f <= BONK ? spline(yawKeys, f) : -0.58 + 0.035 * Math.sin(Math.PI * seg(f, BONK, BONK + 7)) * Math.exp(-(f - BONK) / 8));
const groundAt = (f: number) => {
  if (f <= ICE) return v(-13 + SPEED * f, 0, 1.0);
  if (f <= BONK) return bez(skid((f - ICE) / (BONK - ICE)));
  return P2.clone();
};
export const carAt = (f: number): CarState => {
  const yaw = yawAt(f);
  const fwd = v(Math.cos(yaw), 0, -Math.sin(yaw));
  const pos = groundAt(f);
  // the bounce back off the bank
  if (f > BONK) pos.add(fwd.clone().multiplyScalar(-(0.11 * E.out(seg(f, BONK, BONK + 4)) - 0.04 * E.sine(seg(f, BONK + 4, BONK + 12)))));
  // nose dips into the bank, rocks back, settles a little nose-down
  const pitch = f > BONK ? -0.07 * Math.sin(Math.PI * seg(f, BONK, BONK + 6)) + 0.03 * Math.sin(Math.PI * seg(f, BONK + 6, BONK + 14)) - 0.012 * seg(f, BONK, BONK + 10) : 0;
  // leaning out on the swings
  const dy = yawAt(f + 0.5) - yawAt(f - 0.5);
  const roll = f > ICE && f < BONK ? clamp(dy * 1.6, -0.05, 0.05) : f > BONK ? 0.015 * Math.sin(Math.PI * seg(f, BONK, BONK + 8)) : 0;
  const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(roll, yaw, pitch, 'YZX'));
  // the driver saws at the wheel once it slides
  const steer = f < ICE ? 0.03 * Math.sin(f * 0.08) : f < BONK ? 1.6 * Math.sin(((f - ICE) / 9) * Math.PI) * (1 - 0.3 * seg(f, ICE, BONK)) : 0.2;
  // the wheels' turn so far (radius 0.36)
  const dist = f <= ICE ? SPEED * f : SPEED * ICE + 5.4 * skid(seg(f, ICE, BONK));
  return { pos, yaw, pitch, roll, q, steer, spin: dist / 0.36 };
};
const onCar = (c: CarState, p: THREE.Vector3) => p.clone().applyQuaternion(c.q).add(c.pos);
const local = (f: number, x: number, y: number, z: number) => onCar(carAt(f), v(x, y, z));

/** the steering wheel's frame (turned by the steering) */
const wheelQ = (steer: number) =>
  new THREE.Quaternion()
    .setFromAxisAngle(v(0, 0, 1), -WHEEL_TILT)
    .multiply(new THREE.Quaternion().setFromAxisAngle(v(0, 1, 0), -Math.PI / 2))
    .multiply(new THREE.Quaternion().setFromAxisAngle(v(0, 0, 1), steer));
/** a point on the rim at angle a (0: the passenger side, PI/2: the top) */
const rimAt = (steer: number, a: number) => v(Math.cos(a) * WHEEL_R, Math.sin(a) * WHEEL_R, 0.02).applyQuaternion(wheelQ(steer)).add(WHEEL_C);
/** the steering wheel's face normal (toward the driver) */
const wheelN = v(0, 0, 1).applyQuaternion(wheelQ(0));

/** a car crash: how hard the bodies are thrown forward */
const lurchAt = (f: number) => (f >= BONK ? Math.sin(Math.PI * seg(f, BONK, BONK + 5)) * (f < BONK + 3 ? 1 : 0.8) : 0);
/** the airbags: 0 to 1 (with an overshoot), then sagging */
const bagAt = (f: number) => (f < BAGS ? 0 : Math.min(1.08, 1 - Math.exp(-(f - BAGS) / 1.1) * Math.cos((f - BAGS) * 1.1)) * (1 - 0.32 * E.sine(seg(f, SAG, SAG + 10))));

// ---------------------------------------------------------------- the two in the front seats
const osimFace = faceTimeline([[0, 'uneasy'], [LINE + 2, 'wince'], [LINE + 14, 'uneasy'], [ICE + 2, 'wow'], [48, 'panic'], [BONK, 'wince'], [DAZED, 'dazed']], { blinks: [8, 31, 104] });
const driverFace = faceTimeline([[0, 'cocky'], [LINE - 1, 'grin'], [LINE + 12, 'cocky'], [56, 'wow'], [64, 'panic'], [BONK, 'wince'], [DAZED, 'dazed']], { blinks: [12, 110] });
const grabArm = (at: [number, number, number]): ArmPose => ({ at, axis: [0, 1, 0], pole: [1, -0.5, -0.3], shape: 'grip' });

const seated = (f: number, t: number, who: 'osim' | 'driver'): BodySpec => {
  const c = carAt(f);
  const z = who === 'osim' ? OSIM_Z : DRIVER_Z;
  const yaw = Math.PI / 2 + c.yaw;
  const seat = onCar(c, v(SEAT_X, SEAT_Y + 0.11, z));
  const lurch = lurchAt(f);
  const shove = f >= BAGS ? E.out(seg(f, BAGS, BAGS + 3)) * (1 - 0.5 * seg(f, BAGS + 3, DAZED)) : 0;
  const daze = E.sine(seg(f, DAZED, DAZED + 6));
  const wob = daze * Math.sin(f * 0.35);
  const sway = f > ICE && f < BONK ? clamp((yawAt(f + 0.5) - yawAt(f - 0.5)) * 6, -0.25, 0.25) : 0;
  const pelvis = v(seat.x, pelvisY(seat.y), seat.z);
  const face = who === 'osim' ? osimFace(t) : driverFace(t);
  // the line: the driver turns to Osim and grins; Osim looks at him, then back at the road
  const talk = Math.sin(Math.PI * seg(t, LINE - 4, LINE + 16));
  const panicLook = seg(t, ICE + 1, ICE + 4) * (1 - seg(t, BONK, BONK + 2));
  let head: [number, number, number];
  let lean: number;
  if (who === 'driver') {
    head = [0.05 + 0.25 * lurch - 0.15 * shove + 0.18 * daze, -0.75 * talk + 0.4 * sway, -0.1 * talk + 0.12 * wob];
    lean = -0.12 * (1 - panicLook) + 0.1 * panicLook + 0.55 * lurch - 0.25 * shove + 0.1 * daze;
  } else {
    const glance = 0.65 * talk + 0.2 * Math.sin(t * 0.09) * (1 - panicLook) * (1 - talk);
    head = [0.08 - 0.08 * panicLook + 0.25 * lurch - 0.15 * shove + 0.2 * daze, glance - 0.3 * sway, 0.15 * wob];
    lean = 0.02 + 0.08 * panicLook + 0.6 * lurch - 0.25 * shove + 0.12 * daze;
    if (talk > 0.2) face.gaze = [0.4 * talk, 0];
  }
  const body = bodyOf({
    pelvis,
    torso: [lean - c.pitch, yaw + 0.15 * sway, -c.roll * 0.5 - 0.6 * sway * (who === 'osim' ? 1 : 0.6) + 0.05 * wob],
    armL: blendArm(who === 'osim' ? grabArm([0.3, 0.05, 0.3]) : grabArm([0.3, 0.5, 0.45]), ARM.knees, daze),
    armR: blendArm(who === 'osim' ? grabArm([0.3, 0.95, 0.1]) : grabArm([0.3, 0.5, 0.45]), ARM.knees, daze),
    feet: {
      L: footAt(onCar(c, v(SEAT_X + 0.8, FLOOR_Y + 0.137, z - 0.13)), yaw + 0.05),
      R: footAt(onCar(c, v(SEAT_X + 0.8, FLOOR_Y + 0.137, z + 0.13)), yaw - 0.05),
    },
    head,
    face,
    shrug: 0.12 + 0.2 * panicLook + 0.2 * lurch,
  });
  const drop = daze; // dazed: the hands slip off and fall to the lap
  if (who === 'driver') {
    // the left hand on the wheel at ten; the right slung over Osim's seat, back on the wheel at the skid
    reach(body, 'L', onCar(c, rimAt(c.steer, Math.PI - 0.75)), 1 - drop, 'grip');
    const slung = 1 - E.sine(seg(t, ICE - 2, ICE + 2));
    const over = onCar(c, v(SEAT_X - 0.3, 1.22, 0.12));
    const wheel = onCar(c, rimAt(c.steer, 0.75));
    reach(body, 'R', over.lerp(wheel, 1 - slung), 1 - drop, slung > 0.5 ? 'open' : 'grip');
  } else {
    // his right hand on the grab handle over the door the whole way; his left on the seat, then braced on the dash
    reach(body, 'R', onCar(c, v(-0.12, 1.5, 0.8)), 1 - drop, 'grip');
    const brace = E.out(seg(t, ICE + 2, ICE + 6));
    reach(body, 'L', onCar(c, v(-0.02, 0.56, 0.18)).lerp(onCar(c, v(0.6, 1.02, 0.24)), brace), 1 - drop, 'grip');
  }
  return body;
};

// ---------------------------------------------------------------- the car
// standard materials only: the physical ones (clearcoat, glass) render as NaN with this renderer and the bloom blacks out the frame
const paint = () => once('mc-paint', () => new THREE.MeshStandardMaterial({ color: '#C2252F', roughness: 0.24, metalness: 0.35, envMapIntensity: 1.6 }));
const glass = () => once('mc-glass', () => new THREE.MeshStandardMaterial({ color: '#CFE4F2', roughness: 0.04, metalness: 0, transparent: true, opacity: 0.14, depthWrite: false, envMapIntensity: 2.2, side: THREE.DoubleSide }));
const tint = () => once('mc-tint', () => new THREE.MeshStandardMaterial({ color: '#1A2230', roughness: 0.05, metalness: 0.2, transparent: true, opacity: 0.72, envMapIntensity: 2, side: THREE.DoubleSide }));
const trimM = () => mat('#1C1C22', { r: 0.55 });
const chrome = () => mat('#E4E6EC', { m: 0.95, r: 0.18 });

const Wheel: React.FC<{ x: number; z: number; spin: number; steer: number }> = ({ x, z, spin, steer }) => (
  <group position={[x, 0.36, z]} rotation={[0, steer, 0]}>
    <group rotation={[0, 0, -spin]}>
      <mesh rotation={[Math.PI / 2, 0, 0]} material={mat('#18181C', { r: 0.85 })} castShadow>
        <cylinderGeometry args={[0.36, 0.36, 0.26, 28]} />
      </mesh>
      <mesh rotation={[Math.PI / 2, 0, 0]} material={mat('#26262C', { r: 0.8 })}>
        <torusGeometry args={[0.3, 0.06, 10, 28]} />
      </mesh>
      {[-1, 1].map((s) => (
        <group key={s} position={[0, 0, s * 0.125]}>
          <mesh rotation={[Math.PI / 2, 0, 0]} material={chrome()}>
            <cylinderGeometry args={[0.22, 0.22, 0.02, 24]} />
          </mesh>
          {[0, 1, 2, 3, 4].map((i) => (
            <Box key={i} p={[0, 0, s * 0.012]} s={[0.05, 0.36, 0.012]} c="#9EA2AC" r={0.005} rot={[0, 0, (i * Math.PI * 2) / 5]} o={{ m: 0.8, r: 0.3 }} shadow={false} />
          ))}
          <Cyl p={[0, 0, s * 0.016]} r={0.05} h={0.02} c="#30323A" rot={[Math.PI / 2, 0, 0]} n={14} />
        </group>
      ))}
    </group>
  </group>
);

const Seat: React.FC<{ z: number }> = ({ z }) => {
  const fab = mat('#3A3540', { r: 0.95 });
  return (
    <group position={[SEAT_X, 0, z]}>
      <Box p={[0.02, SEAT_Y - 0.07, 0]} s={[0.54, 0.14, 0.5]} material={fab} r={0.05} />
      <group position={[-0.28, SEAT_Y - 0.02, 0]} rotation={[0, 0, 0.2]}>
        <Box p={[0, 0.38, 0]} s={[0.14, 0.76, 0.5]} material={fab} r={0.05} />
        <Box p={[0.01, 0.86, 0]} s={[0.12, 0.2, 0.28]} material={fab} r={0.05} />
        {[-1, 1].map((s) => (
          <Cyl key={s} p={[0, 0.78, s * 0.08]} r={0.012} h={0.08} c="#8A8C94" o={{ m: 0.8 }} />
        ))}
      </group>
    </group>
  );
};

const Airbag: React.FC<{ at: THREE.Vector3; dir: THREE.Vector3; k: number; r: number; sag: number }> = ({ at, dir, k, r, sag }) => {
  if (k <= 0.001) return null;
  const p = at.clone().add(dir.clone().multiplyScalar(r * 0.75 * k));
  p.y -= sag * r * 0.35;
  return (
    <mesh position={p} scale={[k * r * (1 - 0.15 * sag), k * r * (1 - 0.35 * sag), k * r]} material={once('mc-bag', () => new THREE.MeshStandardMaterial({ color: '#F2F0EA', roughness: 0.85 }))} castShadow>
      <sphereGeometry args={[1, 28, 18]} />
    </mesh>
  );
};

const Car: React.FC<{ f: number }> = ({ f }) => {
  const c = carAt(f);
  const pm = paint();
  const wsTilt = Math.atan2(0.67, 0.62);
  const bag = bagAt(f);
  const sag = E.sine(seg(f, SAG, SAG + 10));
  const clump = seg(f, CLUMP - 4, CLUMP);
  // the snow the bank leaves on the hood
  const hoodSnow = E.out(seg(f, BONK, BONK + 3));
  return (
    <group position={c.pos} quaternion={c.q}>
      {[[1.38, 0.84], [1.38, -0.84], [-1.38, 0.84], [-1.38, -0.84]].map(([x, z]) => (
        <Wheel key={`${x}${z}`} x={x} z={z} spin={c.spin} steer={x > 0 ? c.steer * 0.35 : 0} />
      ))}
      {/* wheel arches */}
      {[1.38, -1.38].flatMap((x) =>
        [1, -1].map((s) => (
          <mesh key={`${x}${s}`} position={[x, 0.36, s * 0.925]} rotation={[0, s > 0 ? 0 : Math.PI, 0]} material={mat('#0E0E12', { r: 0.9 })}>
            <circleGeometry args={[0.45, 24, 0, Math.PI]} />
          </mesh>
        )),
      )}
      {/* the body: hood and engine, cargo end, doors, sills */}
      <Box p={[1.55, 0.71, 0]} s={[1.42, 0.66, 1.84]} r={0.14} material={pm} />
      <Box p={[-1.75, 0.72, 0]} s={[1.02, 0.68, 1.84]} r={0.14} material={pm} />
      {[1, -1].map((s) => (
        <group key={s}>
          <Box p={[-0.2, 0.71, s * 0.88]} s={[2.14, 0.66, 0.08]} r={0.03} material={pm} />
          {[0.85, -0.55, -1.25].map((x) => (
            <Box key={x} p={[x, 0.72, s * 0.925]} s={[0.012, 0.6, 0.012]} c="#4A0E14" r={0.003} shadow={false} />
          ))}
          {[0.32, -1.02].map((x) => (
            <Box key={x} p={[x, 0.94, s * 0.93]} s={[0.2, 0.04, 0.03]} material={chrome()} r={0.012} shadow={false} />
          ))}
          <Box p={[-0.2, 0.43, s * 0.9]} s={[4.3, 0.12, 0.08]} material={trimM()} r={0.03} />
          {/* the side mirror */}
          <group position={[0.8, 1.12, s * 1.0]}>
            <Box s={[0.16, 0.13, 0.14]} r={0.04} material={pm} />
            <Box p={[-0.081, 0, 0]} s={[0.005, 0.1, 0.11]} material={chrome()} r={0.003} shadow={false} />
          </group>
          {/* rear side windows (closed, tinted), pillars */}
          <mesh position={[-1.2, 1.36, s * 0.875]} material={tint()}>
            <planeGeometry args={[1.18, 0.56]} />
          </mesh>
          <Box p={[-0.55, 1.36, s * 0.86]} s={[0.1, 0.64, 0.06]} material={trimM()} r={0.02} />
          <Box p={[-1.88, 1.36, s * 0.85]} s={[0.2, 0.66, 0.08]} material={pm} r={0.03} />
          {/* roof rail */}
          <Box p={[-0.9, 1.78, s * 0.68]} s={[1.9, 0.05, 0.05]} material={trimM()} r={0.02} />
        </group>
      ))}
      <Box p={[-0.2, 0.38, 0]} s={[2.2, 0.08, 1.76]} material={trimM()} r={0.02} />
      {/* the underbody, so nothing of the riders shows below the sills */}
      <Box p={[-0.2, 0.27, 0]} s={[2.1, 0.2, 1.7]} c="#121216" r={0.03} />
      {/* bumpers, grille, lights, plate */}
      <Box p={[2.27, 0.5, 0]} s={[0.16, 0.24, 1.88]} material={trimM()} r={0.06} />
      <Box p={[-2.27, 0.52, 0]} s={[0.16, 0.24, 1.88]} material={trimM()} r={0.06} />
      <Box p={[2.255, 0.8, 0]} s={[0.04, 0.2, 0.92]} c="#141418" r={0.02} />
      {[0.74, 0.86].map((y) => (
        <Box key={y} p={[2.275, y, 0]} s={[0.02, 0.025, 0.9]} material={chrome()} r={0.008} shadow={false} />
      ))}
      {[1, -1].map((s) => (
        <group key={s}>
          <Box p={[2.25, 0.88, s * 0.66]} s={[0.06, 0.14, 0.34]} c="#FFF6D8" r={0.03} o={{ e: '#FFF0C0', ei: 1.6 }} shadow={false} />
          <Box p={[-2.25, 0.88, s * 0.7]} s={[0.06, 0.14, 0.26]} c="#E0262B" r={0.03} o={{ e: '#FF2020', ei: 1.0 }} shadow={false} />
        </group>
      ))}
      <Sign p={[2.36, 0.5, 0]} rot={[0, Math.PI / 2, 0]} w={0.5} h={0.14} text="MY RULES" bg="#F4F2EC" fg="#1E2A6A" border={null} depth={0.01} radius={10} />
      <Sign p={[-2.36, 0.52, 0]} rot={[0, -Math.PI / 2, 0]} w={0.5} h={0.14} text="MY RULES" bg="#F4F2EC" fg="#1E2A6A" border={null} depth={0.01} radius={10} />
      {/* windshield and its pillars, roof, the hatch glass */}
      <group position={[0.515, 1.35, 0]} rotation={[0, Math.PI / 2, 0]}>
        <group rotation={[-wsTilt, 0, 0]}>
          <mesh material={glass()}>
            <planeGeometry args={[1.66, 0.92]} />
          </mesh>
          {[-1, 1].map((s) => (
            <Box key={s} p={[s * 0.85, 0, 0]} s={[0.08, 0.95, 0.07]} material={pm} r={0.02} />
          ))}
          <Box p={[0, -0.46, 0.01]} s={[1.7, 0.05, 0.04]} material={trimM()} r={0.01} shadow={false} />
        </group>
      </group>
      <Box p={[-0.88, 1.7, 0]} s={[2.2, 0.09, 1.76]} r={0.04} material={pm} />
      <Box p={[-0.88, 1.65, 0]} s={[2.12, 0.02, 1.68]} c="#CDC6BA" r={0.005} shadow={false} />
      <mesh position={[-1.99, 1.36, 0]} rotation={[0, -Math.PI / 2, 0]} material={tint()}>
        <planeGeometry args={[1.6, 0.6]} />
      </mesh>
      {/* inside: dash, console, wheel, seats, mirror, the handle Osim holds */}
      <Box p={[0.74, 0.88, 0]} s={[0.34, 0.3, 1.72]} c="#26262C" r={0.08} />
      <Box p={[0.9, 1.03, 0]} s={[0.3, 0.04, 1.6]} c="#202026" r={0.02} shadow={false} />
      <Box p={[0.1, 0.52, 0]} s={[0.9, 0.26, 0.24]} c="#24242A" r={0.05} />
      <group position={WHEEL_C} quaternion={wheelQ(c.steer)}>
        <mesh material={mat('#141418', { r: 0.5 })} castShadow>
          <torusGeometry args={[WHEEL_R, 0.022, 10, 32]} />
        </mesh>
        <Box s={[0.34, 0.04, 0.03]} c="#1E1E24" r={0.01} />
        <Cyl p={[0, 0, 0.02]} r={0.07} h={0.05} c="#202028" rot={[Math.PI / 2, 0, 0]} n={18} />
      </group>
      <mesh position={WHEEL_C.clone().add(v(0.14, -0.08, 0))} rotation={[0, 0, Math.PI / 2 + WHEEL_TILT]} material={mat('#18181C', { r: 0.6 })}>
        <cylinderGeometry args={[0.035, 0.05, 0.34, 10]} />
      </mesh>
      <Seat z={OSIM_Z} />
      <Seat z={DRIVER_Z} />
      <Box p={[0.3, 1.54, 0]} s={[0.04, 0.07, 0.24]} c="#1E1E24" r={0.015} />
      <group position={[0.29, 1.43, 0.02]} rotation={[0, 0, 0.15 * Math.sin(f * 0.25) * (f > ICE ? 2.5 : 1)]}>
        <Box p={[0, 0.04, 0]} s={[0.004, 0.08, 0.004]} c="#E8E2D0" r={0.001} shadow={false} />
        <mesh position={[0, -0.03, 0]} rotation={[0, Math.PI / 2, 0]} material={mat('#2FA36B', { r: 0.8 })}>
          <coneGeometry args={[0.035, 0.09, 3]} />
        </mesh>
      </group>
      <Box p={[-0.12, 1.56, 0.8]} s={[0.24, 0.03, 0.04]} c="#2A2A30" r={0.01} />
      {/* a soft bounce of daylight off the snow, inside (kept faint and high: close up it burns the faces out) */}
      <pointLight position={[-0.6, 1.62, 0]} color="#E8F0FF" intensity={0.25} distance={2.2} decay={1} />
      {/* the airbags */}
      <Airbag at={WHEEL_C.clone().add(wheelN.clone().multiplyScalar(0.06))} dir={wheelN} k={bag} r={0.25} sag={sag} />
      <Airbag at={v(0.62, 1.08, OSIM_Z)} dir={v(-1, 0.15, 0).normalize()} k={bag} r={0.3} sag={sag} />
      {/* snow thrown over the hood by the bank, and the clump that lands on the roof */}
      {hoodSnow > 0 &&
        [[1.9, 0.3, 0.28], [1.6, -0.35, 0.22], [2.1, -0.1, 0.32], [1.3, 0.55, 0.16], [1.45, 0.05, 0.2]].map(([x, z, r], i) => (
          <mesh key={i} position={[x, 1.03, z]} scale={[r * hoodSnow, r * 0.45 * hoodSnow, r * 1.1 * hoodSnow]} material={snowSoft(15)} castShadow receiveShadow>
            <sphereGeometry args={[1, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2]} />
          </mesh>
        ))}
      {f >= CLUMP - 4 && (
        <mesh
          position={[-0.95, f < CLUMP ? 1.74 + 4.2 * (1 - clump * clump) : 1.74, 0.1]}
          scale={f < CLUMP ? [0.36, 0.36, 0.36] : [0.62, 0.3 * (1 + 0.25 * Math.exp(-(f - CLUMP) / 2)), 0.52]}
          material={snowSoft(15)}
          castShadow
          receiveShadow
        >
          <sphereGeometry args={[1, 20, 12, 0, Math.PI * 2, 0, f < CLUMP ? Math.PI : Math.PI / 2]} />
        </mesh>
      )}
    </group>
  );
};

// ---------------------------------------------------------------- the street
const ROAD_W = 3.6; // half the road's width
const SUN = new THREE.Vector3(0.45, 0.62, 0.64).normalize();
const BANK = v(5.45, 0, 4.15);
const HOUSES = [
  { x: -24.5, z: -9.5, wall: [205, 28, 74] as [number, number, number], door: '#2B4A7A', shutter: '#2B3A55', seed: 3, garage: true },
  { x: -15.5, z: -9.5, wall: [42, 45, 82] as [number, number, number], door: '#B23A3A', shutter: '#5A3A2A', seed: 4, lights: true },
  { x: -6.5, z: -9.5, wall: [150, 16, 66] as [number, number, number], door: '#7A2E3A', shutter: '#2E4A3A', seed: 5, lights: true },
  { x: 2.5, z: -9.5, wall: [8, 30, 86] as [number, number, number], door: '#2E5A4A', shutter: '#3A2A2A', seed: 6, garage: true },
  { x: 11.5, z: -9.5, wall: [220, 16, 82] as [number, number, number], door: '#B23A3A', shutter: '#2B3A55', seed: 7 },
];

const Set: React.FC<{ f: number }> = ({ f }) => {
  const c = carAt(f);
  const snow = surface('mc-snowGround', snowMaps(11), { bumpScale: 0.9 });
  const road = surface('mc-road', asphalt({ seed: 9, puddles: 4, base: '#3A3B42' }), { bumpScale: 0.8, color: '#B4B8C4' });
  // no bump map on the banks: a bump map on a squashed dome gives NaN normals at its top, and the bloom spreads them over the whole frame
  const bankM = once('mc-bankM', () => {
    const m = snowMaps(12);
    return new THREE.MeshStandardMaterial({ map: m.map, roughnessMap: m.rough, roughness: 1 });
  });
  const shadowAt = c.pos.clone().add(v(0, 0.8, 0));
  return (
    <>
      <color attach="background" args={['#BFD7EE']} />
      <fog attach="fog" args={['#D4E2F0', 16, 62]} />
      <Sky top="#4F8ED6" mid="#BCD6EE" low="#DCE8F4" />
      <Halo p={SUN.clone().multiplyScalar(36)} s={16} c="#FFE2B8" i={0.35} id="mc-sun" />
      {/* ---- light: a low, bright winter sun over our shoulder; blue sky fill; snow bouncing it back up */}
      <directionalLight position={shadowAt.clone().add(SUN.clone().multiplyScalar(18))} target-position={shadowAt} color="#FFE6C8" intensity={4.2} castShadow shadow-mapSize={[4096, 4096]} shadow-bias={-0.0004} shadow-normalBias={0.04} shadow-radius={3}>
        <orthographicCamera attach="shadow-camera" args={[-7, 7, 7, -7, 1, 50]} />
      </directionalLight>
      <hemisphereLight args={['#9DBCEB', '#E6EEF8', 0.75]} />
      <directionalLight position={[-6, 5, -12]} color="#B8CCFF" intensity={0.9} />
      <directionalLight position={[4, 1.5, 9]} color="#F4F0FF" intensity={0.45} />
      {/* ---- the street: slushy asphalt, snowy verges, plowed banks along both curbs */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, 0]} geometry={geo('mc-road', () => metric(new THREE.PlaneGeometry(90, ROAD_W * 2), 3))} material={road} receiveShadow />
      {[-1, 1].map((s) => (
        <mesh key={s} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.015, s * (ROAD_W + 14)]} geometry={geo('mc-verge', () => metric(new THREE.PlaneGeometry(90, 28), 2.2))} material={snow} receiveShadow />
      ))}
      {[-1, 1].map((s) => (
        <mesh key={s} position={[0, 0, s * (ROAD_W + 0.6)]} scale={[45, 0.5, 0.9]} material={bankM} castShadow receiveShadow>
          <sphereGeometry args={[1, 64, 8, 0, Math.PI * 2, 0, Math.PI / 2]} />
        </mesh>
      ))}
      {/* the big plowed pile where the street bends */}
      <mesh position={BANK} scale={[2.1, 0.95, 1.45]} material={bankM} castShadow receiveShadow>
        <sphereGeometry args={[1, 40, 16, 0, Math.PI * 2, 0, Math.PI / 2]} />
      </mesh>
      {[[3.4, 4.6, 0.9, 0.6, 0.8], [7.0, 4.4, 1.1, 0.7, 0.9], [6.2, 5.2, 0.8, 0.5, 0.7]].map(([x, z, sx, sy, sz], i) => (
        <mesh key={i} position={[x, 0, z]} scale={[sx, sy, sz]} material={bankM} castShadow receiveShadow>
          <sphereGeometry args={[1, 24, 10, 0, Math.PI * 2, 0, Math.PI / 2]} />
        </mesh>
      ))}
      {/* tyre tracks in the slush, a dashed centre line peeking through */}
      {Array.from({ length: 22 }, (_, i) => (
        <mesh key={i} position={[-40 + i * 4, 0.006, 0]} rotation={[-Math.PI / 2, 0, 0]} material={mat('#D8C45A', { r: 0.8 })} receiveShadow>
          <planeGeometry args={[2, 0.12]} />
        </mesh>
      ))}
      <Glitter f={f} n={1200} area={[-12, 12, ROAD_W + 0.2, 9]} seed={41} tint={[8, 7.6, 7]} size={0.016} rate={0.3} />
      {/* ---- across the street: houses, front walks, spruces, mailboxes; a snowman in one yard */}
      {HOUSES.map((h) => (
        <React.Fragment key={h.x}>
          <House {...h} />
          <Slab p={[h.x + (h.garage ? -2.0 : 0), 0.02, (h.z + -ROAD_W - 1.2) / 2]} s={[1.2, 0.04, -h.z - ROAD_W - 1.2]} m={once('mc-walk', () => new THREE.MeshStandardMaterial({ color: '#C8CCD4', roughness: 0.9 }))} tile={1} />
          <Mailbox p={[h.x + 1.4, 0, -ROAD_W - 1.4]} yaw={0} c={['#2F3A4A', '#7A2E2E', '#2E4A3A'][Math.abs(Math.round(h.x)) % 3]} />
        </React.Fragment>
      ))}
      <Snowman p={[-3.4, 0, -6.4]} yaw={0.3} />
      {[[-20.0, -7.0, 1.5], [-11.0, -6.8, 1.3], [-1.8, -7.3, 1.6], [7.0, -7.0, 1.4], [-28, -8, 1.7], [16, -7.5, 1.5], [-19.5, -14, 2.2], [-10.5, -14.5, 2.4], [-2.0, -13.5, 2.1], [7.2, -14, 2.3], [15, -14, 2.0]].map(([x, z, s], i) => (
        <Spruce key={i} p={[x, 0, z]} s={s} rot={i} />
      ))}
      {Array.from({ length: 26 }, (_, i) => {
        const x = -36 + i * 2.9 + (i % 3) * 0.7;
        const z = -22 - (i % 4) * 2.2;
        return <Spruce key={`b${i}`} p={[x, 0, z]} s={2.4 + (i % 5) * 0.35} rot={i * 0.7} />;
      })}
      <Hills hills={[[-30, -36, 26, 7, 8], [4, -38, 30, 9, 8], [34, -35, 22, 6, 8]]} c="#D9E4F0" />
      <StreetLamp p={[-10.6, 0, -ROAD_W - 1.1]} />
      <StreetLamp p={[8.2, 0, -ROAD_W - 1.1]} />
      {/* ---- our side of the street: a hedge under snow and a lamp */}
      <StreetLamp p={[-3.0, 0, ROAD_W + 1.6]} />
      {[-16, -8, 10].map((x) => (
        <Spruce key={x} p={[x, 0, ROAD_W + 3.2]} s={1.3} rot={x} />
      ))}
      <Car f={f} />
      <Snowfall f={f} n={700} min={[c.pos.x - 6, 0, c.pos.z - 4]} size={[12, 5, 10]} fall={0.22} flake={[0.008, 0.017]} tint={[1.3, 1.32, 1.4]} alpha={0.85} wind={[0.15, 0.04]} seed={44} />
    </>
  );
};

// ---------------------------------------------------------------- props: the shades, the bubble, the stars
const dizzy = (() => {
  const s = new THREE.Shape();
  for (let i = 0; i <= 10; i++) {
    const a = Math.PI / 2 + (i * Math.PI) / 5;
    const r = i % 2 ? 0.022 : 0.05;
    if (i === 0) s.moveTo(Math.cos(a) * r, Math.sin(a) * r);
    else s.lineTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  return new THREE.ExtrudeGeometry(s, { depth: 0.012, bevelEnabled: false });
})();
type Props = { f: number };
const CarProps: React.FC<{ shot: Shot; props: Props; rig?: RigView; cast?: CastView[] }> = ({ shot, props: { f }, rig, cast }) => {
  const driverHead = cast?.[0]?.rig?.head;
  // the shades knocked crooked by the airbag
  const knock = E.out(seg(f, BAGS, BAGS + 3));
  const pop = f >= LINE ? Math.min(1.1, 1 - Math.exp(-(f - LINE) / 2.2) * Math.cos((f - LINE) * 0.9)) * (1 - seg(f, LINE + 22, LINE + 25)) : 0;
  const bubbleAt = local(f, -0.1, 2.28, -0.15);
  const toCam = Math.atan2(shot.cam.pos.x - bubbleAt.x, shot.cam.pos.z - bubbleAt.z);
  const gold = mat('#FFC93A', { e: '#FFB020', ei: 1.5, m: 0.5, r: 0.3 });
  return (
    <>
      <OnHead head={driverHead} at={[0.012 * knock, 0.043 - 0.03 * knock, 0.117 + 0.01 * knock]} rot={[0.15 * knock, 0, 0.32 * knock]}>
        <Shades />
      </OnHead>
      {pop > 0.001 && (
        <group position={bubbleAt} rotation={[0, toCam, 0]} scale={pop}>
          <Sign w={1.08} h={0.46} text="MY CAR.|MY RULES." bg="#FFFFFF" fg="#C2252F" radius={60} depth={0.02} glow={0.35} />
          <mesh position={[0.18, -0.28, 0]} rotation={[0, 0, 0.5]} material={mat('#FFFFFF', { e: '#FFFFFF', ei: 0.35 })}>
            <coneGeometry args={[0.07, 0.18, 3]} />
          </mesh>
        </group>
      )}
      {f > STARS &&
        [rig?.head?.pos, driverHead?.pos].map(
          (head, k) =>
            head &&
            [0, 1, 2].map((i) => {
              const a = f * 0.24 + (i * Math.PI * 2) / 3 + k;
              return <mesh key={`${k}${i}`} geometry={dizzy} material={gold} position={[head.x + Math.cos(a) * 0.2, head.y + 0.26 + Math.sin(a * 2) * 0.02, head.z + Math.sin(a) * 0.2]} rotation={[0, a, 0]} scale={clamp((f - STARS) / 6)} />;
            }),
        )}
    </>
  );
};

// ---------------------------------------------------------------- the camera follows the car, then settles on the wreck
const cabinAt = (f: number) => local(f, SEAT_X + 0.1, 0, 0);
const track = (k: 'x' | 'z'): [number, number][] => [0, 8, 16, 24, 32, 40, 46, 52, 58, 64, 70, 76, BONK, 165].map((f) => [f, cabinAt(Math.min(f, BONK + 12))[k]]);
const NOSE = local(BONK, 2.3, 0.7, 0);
const ROOF = local(CLUMP, -0.95, 1.8, 0.1);

export const mycar: ClipDef<Props> = {
  id: 'joke-mycar-3d',
  set: 'custom',
  Set,
  envAt: [0, 1.5, 0.4], // over the road: next to the sunlit banks the captured light blew the riders' skin out
  remap: makeRemap(),
  character: 'blender',
  cast: [({ f, t }) => seated(f, t, 'driver')],
  camera: camDef(
    {
      az: [[0, 20], [30, 22], [ICE, 25], [60, 31], [BONK, 36], [110, 38], [165, 38]],
      y: [[0, 1.95], [BONK, 1.95], [165, 2.0]],
      dist: [[0, 5.4], [ICE, 5.3], [BONK, 5.3], [110, 4.9], [165, 4.8]],
      ty: [[0, 1.22], [165, 1.18]],
      tx: track('x'),
      tz: track('z'),
      fov: [[0, 44], [165, 44]],
    },
    [[BONK, 1.3], [CLUMP, 0.35]],
    [BONK],
  ),
  state: ({ f, t }: Shot) => ({ body: seated(f, t, 'osim'), props: { f } }),
  Props: CarProps,
  bursts: [
    { burst: { t0: BONK, n: 140, speed: 2.6, up: 0.7, drag: 2.6, life: 30, size: 0.14, grow: 2.8, alpha: 0.5, tint: [1.5, 1.55, 1.65] }, at: () => [NOSE, NOSE.clone().add(v(0.4, 0.2, -0.5))] },
    { burst: { t0: CLUMP, n: 60, speed: 1.2, up: 0.4, drag: 3, life: 20, size: 0.09, grow: 2.4, alpha: 0.4, tint: [1.5, 1.55, 1.65] }, at: () => [ROOF] },
  ],
  words: [
    { f: 64, text: 'SKRRRT!', x: 300, y: 560, size: 120, rot: -12 },
    { f: BONK, text: 'BONK!', x: 600, y: 470, size: 170, rot: 6, color: '#FFE45C' },
  ],
  shorts: true,
  skirtStiff: 0.75,
  cardLift: 0.1,
  card: { kind: 'ribbon', title: 'MY CAR, MY RULES', start: CARD, pts: '1', unit: 'CRASH', caption: 'MY CAR. MY RULES. MY FAULT.', color: '#D9434A', dark: '#962830', light: '#FFD3D6' },
  fx: fxHits([[BONK, 1.1], [CLUMP, 0.3]], { bloom: 0.55, exp: 0.98 }),
};
