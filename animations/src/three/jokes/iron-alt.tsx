import React, { useMemo } from 'react';
import * as THREE from 'three';
import { RigView } from '../blender/rig';
import { wallWithHoles } from '../kit/build';
import { E, keys, seg } from '../kit/math';
import { ArmPose, armTrack, v } from '../kit/moves';
import { BodySpec, faceTimeline, makeRemap } from '../kit/rig';
import { CastView, ClipDef, Shot } from '../kit/stage';
import { Step, local, pelvisOver, stepFoot, yawLerp } from './altkit';
import { ARM, Box, Car, Cyl, Sign, bodyOf, camDef, fxHits, reach } from './kit';
import { FONTS, Halo, Puff, Puffs, geo, metric, once, picture, planks, plain, stucco, surface } from './look';

// joke-iron-alt-3d · The Iron, take two. Same Saturday, same joke: the crew is
// outside honking and he will not be rushed. This time he irons in the front
// hall, his back to the coat hooks, the front door's glass full of morning sun
// and their car in the driveway flashing its lights. HONK (10): he lifts one
// finger, "one sec", without looking up. He lifts the shirt, turns round and
// hangs it on a hook (46-64), folds his arms: CRISP. (70). Leans in: one
// wrinkle (82), the clock over the hooks says 9:58 (90). He reaches back for
// the iron, presses it upright against the hanging shirt, a burst of steam
// (100), turns back round with the iron up like a pistol and a wink (118)
// while they lean on the horn. Card at 128.

const HONKS = [2, 28, 33, 104, 112];
const LIFT0 = 41;
const LIFT1 = 46;
const HANG0 = 60;
const HANG1 = 66;
const CRISP = 70;
const SPOT = 82;
const LATE = 90;
const GRAB = 92;
const PRESS0 = 99;
const PRESS1 = 108;
const TURN = 110;
const WINK = 121;
const CARD = 128;

const BOARD_Y = 0.9;
const BOARD_X = 0.12;
const BOARD_Z = -0.56;
const ME = { x: 0.2, z: -1.0 };
const WALL_Z = -1.66;
const HANG = v(0.2, 1.5, WALL_Z + 0.1);
const SPOT_AT = v(0.27, 1.43, WALL_Z + 0.13);
const IRON_REST = v(BOARD_X - 0.5, BOARD_Y + 0.01, BOARD_Z - 0.02);

// ---------------------------------------------------------------- feet, pelvis, heading
const startL = { x: ME.x + 0.18, z: ME.z, yaw: 0.12 };
const startR = { x: ME.x - 0.16, z: ME.z, yaw: -0.12 };
const stepsL: Step[] = [
  { t0: 46, t1: 51, x: 0.36, z: -1.14, yaw: 1.7 },
  { t0: 54, t1: 59, x: 0.03, z: -1.1, yaw: 3.26 },
  { t0: TURN + 3, t1: TURN + 8, x: 0.36, z: -0.98, yaw: 1.2 },
  { t0: TURN + 9, t1: TURN + 14, x: ME.x + 0.18, z: ME.z, yaw: 0.12 },
];
const stepsR: Step[] = [
  { t0: 50, t1: 55, x: 0.3, z: -0.92, yaw: 2.4 },
  { t0: 58, t1: 62, x: 0.37, z: -1.12, yaw: 3.02 },
  { t0: TURN, t1: TURN + 5, x: 0.34, z: -1.22, yaw: 2.1 },
  { t0: TURN + 6, t1: TURN + 11, x: ME.x - 0.16, z: ME.z - 0.04, yaw: -0.12 },
];
const feetAt = (t: number) => ({ L: stepFoot(t, startL, stepsL), R: stepFoot(t, startR, stepsR) });
const headingAt = (t: number) => {
  const f = feetAt(t);
  return yawLerp(f.L.yaw - 0.12, f.R.yaw + 0.12, 0.5);
};

// ---------------------------------------------------------------- the shirt's path and the iron's path
/** strokes that speed up as the clock runs */
const ironX = (f: number) => BOARD_X - 0.2 + 0.2 * Math.sin(f * 0.22 + f * f * 0.0016);
const ironing = (f: number) => f < LIFT0 - 3;
const ironPose = (f: number): { p: THREE.Vector3; q: THREE.Quaternion } => {
  const flat = new THREE.Quaternion();
  if (f < LIFT0 - 3) return { p: v(ironX(f), BOARD_Y + 0.012, BOARD_Z + 0.03 * Math.sin(f * 0.37)), q: flat };
  if (f < GRAB) {
    const k = E.inOut(seg(f, LIFT0 - 3, LIFT0));
    return { p: v(ironX(LIFT0 - 3), BOARD_Y + 0.012, BOARD_Z).lerp(IRON_REST, k).add(v(0, 0.04 * Math.sin(Math.PI * k), 0)), q: flat };
  }
  // upright, sole to the shirt, tip up
  const up = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(v(0, 1, 0), v(0, 0, 1), v(1, 0, 0)));
  const press = SPOT_AT.clone().add(v(0.0, 0.02, 0.035 + 0.01 * Math.sin(f * 1.3)));
  const lifted = local(ME.x, ME.z - 0.08, headingAt(f))(0.15, 1.45, 0.4);
  if (f < PRESS0) {
    const k = E.inOut(seg(f, GRAB + 1, PRESS0));
    const mid = IRON_REST.clone().lerp(press, k).add(v(0, 0.3 * Math.sin(Math.PI * k), 0));
    return { p: mid, q: flat.clone().slerp(up, E.inOut(seg(f, GRAB + 3, PRESS0 - 1))) };
  }
  if (f < PRESS1) return { p: press, q: up };
  // off the shirt and up like a pistol as he turns back round
  const k = E.inOut(seg(f, PRESS1, PRESS1 + 6));
  const end = local(ME.x, ME.z, headingAt(f))(0.3, 1.5, 0.35);
  const p = press.clone().lerp(f < TURN ? lifted : end, k).lerp(end, E.inOut(seg(f, TURN, TURN + 12)));
  const pistol = up.clone().multiply(new THREE.Quaternion().setFromAxisAngle(v(0, 0, 1), -0.3));
  return { p, q: up.clone().slerp(pistol, k) };
};
const handleOf = (pose: { p: THREE.Vector3; q: THREE.Quaternion }) => pose.p.clone().add(v(-0.01, 0.125, 0).applyQuaternion(pose.q));

const carryK = (f: number) => E.inOut(seg(f, LIFT0, LIFT1));
const hangK = (f: number) => E.inOut(seg(f, HANG0, HANG1));
/** where his hands hold the shirt's shoulders while he carries it (in front of his chest) */
const carryHands = (t: number) => {
  const feet = feetAt(t);
  const pel = pelvisOver(feet.L, feet.R);
  const P = local(pel.x, pel.z, headingAt(t));
  return { L: P(0.21, 1.38, 0.36), R: P(-0.21, 1.38, 0.36) };
};
const FLAT_L = v(BOARD_X + 0.02, BOARD_Y + 0.02, BOARD_Z - 0.12);
const FLAT_R = v(BOARD_X - 0.28, BOARD_Y + 0.02, BOARD_Z - 0.12);
const HUNG_L = HANG.clone().add(v(-0.19, 0.26, 0.03));
const HUNG_R = HANG.clone().add(v(0.19, 0.26, 0.03));
const shirtHands = (t: number) => {
  const c = carryHands(t);
  const k = carryK(t);
  const h = hangK(t);
  return {
    L: FLAT_L.clone().lerp(c.L, k).lerp(HUNG_L, h),
    R: FLAT_R.clone().lerp(c.R, k).lerp(HUNG_R, h),
  };
};

// ---------------------------------------------------------------- him
const oneSec: ArmPose = { at: [0.3, 0.74, 0.3], axis: [0, 0.6, 1], pole: [1, -0.6, -0.2], shape: 'point', palm: [0, 0, 1] };
const crossL: ArmPose = { at: [-0.08, 0.36, 0.22], axis: [-1, 0.1, 0], pole: [1, -0.6, -0.3], shape: 'open', palm: [0, 0, -1] };
const fingerGun: ArmPose = { at: [0.32, 0.48, 0.5], axis: [0, 0, 1], pole: [1, -0.6, -0.1], shape: 'point', palm: [-1, 0, 0] };
const armL = armTrack([[0, ARM.hang], [12, oneSec, 4], [25, ARM.hang, 5], [HANG1 + 1, crossL, 6], [SPOT - 4, ARM.hang, 6]]);
const armR = armTrack([[0, ARM.hang], [HANG1 + 1, crossL, 6], [SPOT - 4, ARM.hang, 6], [TURN + 10, fingerGun, 6]]);
const face = faceTimeline(
  [[0, 'happy'], [11, 'cocky'], [24, 'focus'], [LIFT1, 'smile'], [CRISP - 2, 'grin'], [SPOT, 'wow'], [SPOT + 8, 'focus'], [PRESS0, 'grit'], [PRESS1, 'cocky'], [TURN + 8, 'grin']],
  { blinks: [20, 38, 56, 77, 96], wink: { t: WINK, side: 'L' } },
);

const body = (t: number): BodySpec => {
  const feet = feetAt(t);
  const yaw = headingAt(t);
  const crisp = E.out(seg(t, CRISP - 3, CRISP + 2)) * (1 - E.inOut(seg(t, SPOT - 5, SPOT)));
  const lean = E.inOut(seg(t, SPOT - 5, SPOT + 1)) * (1 - E.inOut(seg(t, SPOT + 9, GRAB)));
  const grab = E.inOut(seg(t, GRAB - 2, GRAB + 3)) * (1 - E.inOut(seg(t, GRAB + 5, PRESS0)));
  const press = E.inOut(seg(t, PRESS0 - 3, PRESS0)) * (1 - E.inOut(seg(t, PRESS1, PRESS1 + 4)));
  const proud = E.back(seg(t, TURN + 12, TURN + 18));
  const pel = pelvisOver(feet.L, feet.R, 1.02 - 0.03 * grab);
  pel.add(local(0, 0, yaw)(0, 0, -0.035 * crisp + 0.05 * lean + 0.03 * press));
  pel.y += 0.012 * proud;
  const stroking = ironing(t) ? Math.cos(t * 0.22 + t * t * 0.0016) : 0;
  const fc = face(t);
  fc.gaze = t < LIFT0 ? [0, -0.32] : t < HANG1 ? [0, 0.05] : lean > 0.3 ? [0.05, -0.08] : [0, 0];
  const b = bodyOf({
    pelvis: pel,
    // ironing: leaning over the board; arms folded: leaning back; spotting: leaning in; grabbing the iron: twisting back to his left
    torso: [
      0.2 * (t < LIFT0 ? 1 : 0) + 0.2 * (1 - E.inOut(seg(t, LIFT0 - 4, LIFT1))) * (t < LIFT1 ? 1 : 0) - 0.06 * crisp + 0.2 * lean + 0.25 * grab + 0.1 * press - 0.04 * proud,
      yaw + 0.04 * stroking + 0.75 * grab - 0.15 * press,
      0,
    ],
    armL: armL(t),
    armR: armR(t),
    feet,
    head: [
      (t < LIFT0 ? 0.42 : 0.1) - 0.08 * crisp + 0.25 * lean + 0.15 * press - 0.08 * proud,
      0.03 * Math.sin(t * 0.09) + 0.4 * grab + 0.15 * crisp * Math.sin((t - CRISP) * 0.35) + 0.2 * proud,
      0.1 * proud,
    ],
    face: fc,
    shrug: 0.1 + 0.15 * crisp,
  });
  // the iron in his left hand from the grab on; his right flat on the shirt while ironing
  const iron = ironPose(t);
  if (t < LIFT0 - 1) {
    reach(b, 'R', handleOf(iron), 1, 'grip');
    const flat = v(BOARD_X + 0.28 + 0.02 * Math.sin(t * 0.2), BOARD_Y + 0.03, BOARD_Z + 0.02);
    if (t < 11 || t > 27) reach(b, 'L', flat, 1, 'open');
    else reach(b, 'L', flat, 1 - E.inOut(seg(t, 11, 15)) * (1 - E.inOut(seg(t, 23, 27))), 'open');
  } else if (t < HANG1 + 1) {
    const s = shirtHands(t);
    const w = E.inOut(seg(t, LIFT0 - 2, LIFT0));
    reach(b, 'L', s.L, w, 'grip');
    reach(b, 'R', handleOf(iron).lerp(s.R, w), 1, 'grip');
  } else if (t >= GRAB - 2) {
    reach(b, 'L', handleOf(iron), E.inOut(seg(t, GRAB - 2, GRAB + 2)), 'grip');
  }
  return b;
};

// ---------------------------------------------------------------- shirt, iron, board, hanger
const SHIRT = (() => {
  const s = new THREE.Shape();
  const P: [number, number][] = [[-0.08, 0.3], [-0.2, 0.27], [-0.31, 0.16], [-0.24, 0.08], [-0.18, 0.13], [-0.18, -0.3], [0.18, -0.3], [0.18, 0.13], [0.24, 0.08], [0.31, 0.16], [0.2, 0.27], [0.08, 0.3]];
  s.moveTo(...P[0]);
  P.slice(1).forEach((p) => s.lineTo(...p));
  s.quadraticCurveTo(0, 0.22, -0.08, 0.3);
  return s;
})();
const printTex = () =>
  picture('ironalt-print', 256, 256, (c, w, h) => {
    c.clearRect(0, 0, w, h);
    c.font = `150px ${FONTS.title}`;
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillStyle = '#FFD064';
    c.fillText('LV', w / 2, h * 0.52);
  });
const Shirt: React.FC<{ wrinkles: number; one: number; ring: number }> = ({ wrinkles, one, ring }) => {
  const g = useMemo(() => new THREE.ExtrudeGeometry(SHIRT, { depth: 0.012, bevelEnabled: true, bevelSize: 0.006, bevelThickness: 0.004, bevelSegments: 2 }), []);
  const print = once('ironalt-printMat', () => new THREE.MeshStandardMaterial({ map: printTex(), transparent: true, roughness: 0.8, depthWrite: false }));
  const ridge = plain('#5A3DBE', { roughness: 0.85 });
  const ridgeG = geo('ironalt-ridge', () => new THREE.SphereGeometry(1, 12, 8));
  return (
    <group>
      <mesh geometry={g} material={plain('#7254DC', { roughness: 0.85 })} castShadow receiveShadow />
      <mesh position={[0, 0.0, 0.0175]} material={print} geometry={geo('ironalt-printG', () => new THREE.PlaneGeometry(0.26, 0.26))} />
      {[[-0.08, 0.05, 0.4, 0.22], [0.06, -0.14, -0.5, 0.2], [0.02, 0.18, 0.2, 0.16], [-0.1, -0.2, -0.2, 0.14]].map(([x, y, r, l], i) =>
        wrinkles > 0.04 ? <mesh key={i} position={[x, y, 0.016]} rotation={[0, 0, r]} scale={[l / 2, 0.008 * wrinkles + 0.001, 0.008 * wrinkles + 0.001]} material={ridge} geometry={ridgeG} /> : null,
      )}
      {one > 0.04 && <mesh position={[0.07, -0.07, 0.017]} rotation={[0, 0, 0.6]} scale={[0.07, 0.012 * one + 0.001, 0.012 * one + 0.001]} material={ridge} castShadow geometry={ridgeG} />}
      {ring > 0.05 && <mesh position={[0.07, -0.07, 0.03]} scale={0.1 * ring + 0.006 * Math.sin(ring * 30)} material={plain('#FF3D5A', { emissive: '#FF2A48', emissiveIntensity: 0.8 })} geometry={geo('ironalt-circle', () => new THREE.TorusGeometry(1, 0.06, 8, 40))} />}
    </group>
  );
};
const ironGeo = () =>
  geo('ironalt-base', () => {
    const s = new THREE.Shape();
    s.moveTo(-0.13, -0.065);
    s.lineTo(0.08, -0.065);
    s.quadraticCurveTo(0.16, -0.03, 0.17, 0);
    s.quadraticCurveTo(0.16, 0.03, 0.08, 0.065);
    s.lineTo(-0.13, 0.065);
    s.closePath();
    return new THREE.ExtrudeGeometry(s, { depth: 0.03, bevelEnabled: true, bevelSize: 0.008, bevelThickness: 0.008, bevelSegments: 2 }).rotateX(-Math.PI / 2);
  });
const Iron: React.FC<{ hot: number }> = ({ hot }) => (
  <group>
    <mesh geometry={ironGeo()} material={plain('#DADDE6', { metalness: 0.9, roughness: 0.25 })} castShadow />
    <mesh position={[0, 0.045, 0]} geometry={geo('ironalt-shell', () => new THREE.SphereGeometry(1, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2))} scale={[0.13, 0.05, 0.06]} material={plain('#2FB59A', { roughness: 0.35 })} castShadow />
    <Box p={[-0.01, 0.12, 0]} s={[0.17, 0.03, 0.035]} c="#2B2A3A" r={0.012} />
    <Box p={[-0.085, 0.09, 0]} s={[0.025, 0.07, 0.03]} c="#2B2A3A" r={0.01} />
    <Box p={[0.06, 0.085, 0]} s={[0.025, 0.07, 0.03]} c="#2B2A3A" r={0.01} />
    <mesh position={[0.02, 0.098, 0.036]} geometry={geo('ironalt-led', () => new THREE.SphereGeometry(0.006, 8, 6))} material={plain('#FF5A3A', { emissive: '#FF3A1A', emissiveIntensity: 2 * hot })} />
  </group>
);
const Board: React.FC = () => {
  const top = once('ironalt-boardTop', () => {
    const t = picture('ironalt-cover', 512, 256, (c, w, h) => {
      c.fillStyle = '#FFF3E4';
      c.fillRect(0, 0, w, h);
      c.strokeStyle = '#F2A65A';
      c.lineWidth = 10;
      for (let x = -h; x < w; x += 40) {
        c.beginPath();
        c.moveTo(x, 0);
        c.lineTo(x + h, h);
        c.stroke();
      }
    });
    return new THREE.MeshStandardMaterial({ map: t, roughness: 0.9 });
  });
  const shape = useMemo(() => {
    const s = new THREE.Shape();
    s.moveTo(-0.66, -0.19);
    s.lineTo(0.38, -0.19);
    s.quadraticCurveTo(0.72, -0.12, 0.74, 0);
    s.quadraticCurveTo(0.72, 0.12, 0.38, 0.19);
    s.lineTo(-0.66, 0.19);
    s.closePath();
    return new THREE.ExtrudeGeometry(s, { depth: 0.035, bevelEnabled: true, bevelSize: 0.012, bevelThickness: 0.01, bevelSegments: 2 }).rotateX(-Math.PI / 2);
  }, []);
  const steel = plain('#9AA0B0', { metalness: 0.8, roughness: 0.35 });
  return (
    <group position={[BOARD_X, BOARD_Y - 0.035, BOARD_Z]}>
      <mesh geometry={shape} material={top} castShadow receiveShadow />
      {[-1, 1].map((s) => (
        <mesh key={s} position={[0.05, -BOARD_Y / 2, 0]} rotation={[0, 0, s * 0.55]} material={steel} castShadow geometry={geo('ironalt-leg', () => new THREE.CylinderGeometry(0.014, 0.014, 1.06, 10))} />
      ))}
      {[-1, 1].map((s) => (
        <Box key={s} p={[0.05 + s * 0.46, -BOARD_Y + 0.02, 0]} s={[0.05, 0.03, 0.34]} c="#5A5F70" r={0.01} />
      ))}
    </group>
  );
};
const Hanger: React.FC = () => (
  <group>
    <mesh position={[0, 0.3, 0]} rotation={[0, 0, 0]} material={plain('#B9874E', { roughness: 0.5 })} geometry={geo('ironalt-hook', () => new THREE.TorusGeometry(0.03, 0.005, 6, 16, Math.PI * 1.3))} />
    {[-1, 1].map((s) => (
      <mesh key={s} position={[s * 0.1, 0.24, 0]} rotation={[0, 0, s * 0.42 + Math.PI / 2]} material={plain('#B9874E', { roughness: 0.5 })} castShadow geometry={geo('ironalt-arm', () => new THREE.CylinderGeometry(0.008, 0.008, 0.24, 8))} />
    ))}
  </group>
);

type Props = { f: number };
const IronProps: React.FC<{ shot: Shot; props: Props; rig?: RigView; cast?: CastView[] }> = ({ props: { f } }) => {
  const k = carryK(f);
  const h = hangK(f);
  const hands = shirtHands(f);
  const mid = hands.L.clone().lerp(hands.R, 0.5);
  const flatPos = v(BOARD_X - 0.13, BOARD_Y + 0.004, BOARD_Z);
  const heldPos = mid.clone().add(v(0, -0.27, 0));
  const shirtPos = k < 1 ? flatPos.clone().lerp(heldPos, k) : heldPos;
  // flat it lies along the board; carried it hangs upright, its front to him; hung its front faces the room
  const heldYaw = headingAt(f) + Math.PI;
  const flatQ = new THREE.Quaternion().setFromEuler(new THREE.Euler(-Math.PI / 2, 0, Math.PI / 2));
  const heldQ = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, heldYaw, 0));
  const hungQ = new THREE.Quaternion();
  const shirtQ = flatQ.clone().slerp(heldQ, k).slerp(hungQ, h);
  const wrinkles = f < LIFT0 ? 1 - seg(f, 4, LIFT0 - 6) : 0;
  const one = E.out(seg(f, SPOT - 6, SPOT)) * (1 - seg(f, PRESS0 + 2, PRESS1 - 2));
  const ring = E.back(seg(f, SPOT, SPOT + 5)) * (1 - seg(f, PRESS0 - 4, PRESS0));
  const iron = ironPose(f);
  const puffs: Puff[] = useMemo(() => {
    const out: Puff[] = [];
    for (let f0 = 0; f0 < LIFT0 - 3; f0 += 5) out.push({ at: ironPose(f0).p.add(v(0.06, 0.05, 0)), f0, dir: v(0, 0.18, 0.04), life: 26, size: 0.07, grow: 3, alpha: 0.24, n: 3, rise: 0.3, seed: 900 + f0 });
    for (let f0 = PRESS0; f0 < PRESS1; f0 += 2) out.push({ at: SPOT_AT.clone().add(v(0, 0.0, 0.08)), f0, dir: v(0, 0.35, 0.45), life: 30, size: 0.1, grow: 4, alpha: 0.4, n: 5, rise: 0.4, seed: 950 + f0 });
    return out;
  }, []);
  const crisp = E.out(seg(f, CRISP, CRISP + 4)) * (1 - seg(f, CRISP + 6, CRISP + 10));
  return (
    <>
      <Board />
      <group position={shirtPos.clone().lerp(HANG, h)} quaternion={shirtQ}>
        <Shirt wrinkles={wrinkles} one={one} ring={ring} />
        {h > 0.98 && <Hanger />}
      </group>
      <group position={iron.p} quaternion={iron.q}>
        <Iron hot={ironing(f) || (f >= PRESS0 && f < PRESS1) ? 1 : 0.5} />
      </group>
      <Puffs f={f} puffs={puffs} tint={[1.25, 1.25, 1.3]} />
      {crisp > 0.02 && <Halo p={HANG.clone().add(v(0.22, 0.2, 0.12))} s={0.24 * crisp} c="#FFFFFF" i={0.9 * crisp} id="ironaltCrisp" />}
    </>
  );
};

// ---------------------------------------------------------------- the front hall
const DOOR_X = -1.25;
const clockFace = () =>
  picture('ironalt-clock', 512, 512, (c, w, h) => {
    c.fillStyle = '#FFFDF7';
    c.beginPath();
    c.arc(w / 2, h / 2, w * 0.48, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = '#2B2A3A';
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      c.save();
      c.translate(w / 2 + Math.sin(a) * w * 0.4, h / 2 - Math.cos(a) * h * 0.4);
      c.rotate(a);
      c.fillRect(-6, -18, 12, i % 3 ? 22 : 36);
      c.restore();
    }
    c.font = `54px ${FONTS.title}`;
    c.textAlign = 'center';
    c.fillStyle = '#2FB59A';
    c.fillText('SAT', w / 2, h * 0.68);
  });
const minutesAt = (f: number) => keys([[0, 0], [LIFT0, 30, E.in], [SPOT, 50], [LATE, 58], [165, 59]], f);
const Clock: React.FC<{ f: number }> = ({ f }) => {
  const m = minutesAt(f);
  const minA = -(m / 60) * Math.PI * 2;
  const hrA = -((9 + m / 60) / 12) * Math.PI * 2;
  const late = seg(f, LATE - 2, LATE + 2);
  const faceM = once('ironalt-clockFace', () => new THREE.MeshStandardMaterial({ map: clockFace(), roughness: 0.5 }));
  return (
    <group position={[0.2, 2.28, WALL_Z + 0.05]}>
      <mesh rotation={[Math.PI / 2, 0, 0]} material={plain('#C9A64A', { metalness: 0.7, roughness: 0.35 })} castShadow geometry={geo('ironalt-clockRim', () => new THREE.CylinderGeometry(0.2, 0.2, 0.05, 40))} />
      <mesh position={[0, 0, 0.026]} material={faceM} geometry={geo('ironalt-clockFaceG', () => new THREE.CircleGeometry(0.18, 40))} />
      <group position={[0, 0, 0.034]} rotation={[0, 0, hrA]}>
        <Box p={[0, 0.045, 0]} s={[0.018, 0.1, 0.006]} c="#2B2A3A" r={0.003} shadow={false} />
      </group>
      <group position={[0, 0, 0.04]} rotation={[0, 0, minA]}>
        <Box p={[0, 0.07, 0]} s={[0.011, 0.15, 0.006]} c={late > 0.5 ? '#E0303A' : '#2B2A3A'} r={0.003} shadow={false} />
      </group>
      {late > 0 && <Halo p={[0, 0, 0.08]} s={0.7 * late} c="#FF6A6A" i={0.6 * late * (0.7 + 0.3 * Math.sin(f * 0.9))} id="ironaltLate" />}
    </group>
  );
};

const Set: React.FC<{ f: number }> = ({ f }) => {
  const wall = surface('ironalt-wall', stucco('#E8DCC4', 29), { bumpScale: 0.6, roughness: 0.9 });
  const floor = surface('ironalt-floor', planks({ hue: 24, light: 36, sat: 38, n: 7, seed: 31, gloss: 1 }), { bumpScale: 0.6, roughness: 0.5, envMapIntensity: 1.1 });
  const wallGeo = useMemo(() => {
    const g = wallWithHoles(-5, 5, 0, 3.2, [{ c: DOOR_X, w: 1.0, y0: 0, y1: 2.15 }], 0.16);
    g.translate(0, 0, WALL_Z - 0.16);
    return metric(g, 1.5);
  }, []);
  const honk = Math.max(0, ...HONKS.map((h) => (f >= h && f < h + 7 ? Math.sin(((f - h) / 7) * Math.PI) : 0)));
  const glass = plain('#CFE8FF', { roughness: 0.05, metalness: 0.1, transparent: true, opacity: 0.18, depthWrite: false });
  return (
    <>
      <color attach="background" args={['#BFE3F5']} />
      {/* light: low morning sun through the door glass, a warm pendant overhead, a soft fill from the room */}
      <directionalLight position={[-3.8, 4.2, -8]} color="#FFD9A6" intensity={3.6} castShadow shadow-mapSize={[2048, 2048]} shadow-bias={-0.0004} shadow-normalBias={0.02}>
        <orthographicCamera attach="shadow-camera" args={[-5, 5, 5, -5, 1, 22]} />
      </directionalLight>
      <hemisphereLight args={['#FFF3E6', '#8A6A55', 0.8]} />
      <directionalLight position={[-1.5, 2.8, 5]} color="#FFF1E2" intensity={1.0} />
      <pointLight position={[0.2, 2.55, -0.5]} color="#FFC78E" intensity={4} distance={0} decay={2} castShadow shadow-mapSize={[1024, 1024]} shadow-bias={-0.001} />
      <pointLight position={[1.8, 1.6, 1.2]} color="#C8DAFF" intensity={1.4} distance={0} decay={2} />
      {/* floor and runner */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, 0]} geometry={geo('ironalt-floorG', () => metric(new THREE.PlaneGeometry(10, 6), 1.8))} material={floor} receiveShadow />
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[DOOR_X + 0.2, 0.004, -0.6]} material={plain('#3E5C8A', { roughness: 1 })} receiveShadow geometry={geo('ironalt-runner', () => new THREE.PlaneGeometry(0.95, 2.0))} />
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[DOOR_X + 0.2, 0.005, -0.6]} material={plain('#E8C77A', { roughness: 1 })} receiveShadow geometry={geo('ironalt-runner2', () => new THREE.PlaneGeometry(0.75, 1.8))} />
      {/* the back wall with the front door, and a side wall on the left */}
      <mesh geometry={wallGeo} material={wall} receiveShadow castShadow />
      <mesh position={[-2.6, 1.6, 0.5]} rotation={[0, Math.PI / 2, 0]} material={wall} receiveShadow geometry={geo('ironalt-side', () => metric(new THREE.PlaneGeometry(5, 3.2), 1.5))} />
      <Box p={[0, 0.07, WALL_Z + 0.02]} s={[10, 0.14, 0.04]} c="#FFFFFF" r={0.01} />
      {/* the door: a white frame round a big pane, open a crack */}
      <group position={[DOOR_X - 0.48, 0, WALL_Z - 0.05]} rotation={[0, 0.25, 0]}>
        <group position={[0.48, 0, 0]}>
          <Box p={[0, 0.45, 0]} s={[0.94, 0.9, 0.05]} c="#2FB59A" r={0.01} />
          <Box p={[0, 2.08, 0]} s={[0.94, 0.12, 0.05]} c="#2FB59A" r={0.01} />
          {[-1, 1].map((s) => <Box key={s} p={[s * 0.41, 1.5, 0]} s={[0.12, 1.1, 0.05]} c="#2FB59A" r={0.01} />)}
          <mesh position={[0, 1.5, 0]} material={glass} geometry={geo('ironalt-glass', () => new THREE.PlaneGeometry(0.72, 1.08))} />
          <mesh position={[0.36, 1.0, 0.05]} material={plain('#C9A64A', { metalness: 0.9, roughness: 0.3 })} geometry={geo('ironalt-knob', () => new THREE.SphereGeometry(0.03, 12, 10))} />
          <Sign p={[0, 0.55, 0.03]} w={0.5} h={0.16} text="WELCOME" bg="#FFF6E8" fg="#2B2A3A" depth={0.01} radius={30} />
        </group>
      </group>
      {[-1, 1].map((s) => <Box key={s} p={[DOOR_X + s * 0.53, 1.08, WALL_Z + 0.02]} s={[0.06, 2.2, 0.06]} c="#FFFFFF" r={0.01} />)}
      <Box p={[DOOR_X, 2.18, WALL_Z + 0.02]} s={[1.12, 0.08, 0.06]} c="#FFFFFF" r={0.01} />
      {/* outside: porch, lawn, the driveway and their car pointing at the house */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.02, -9]} material={plain('#8FBF6E', { roughness: 0.95 })} geometry={geo('ironalt-lawn', () => new THREE.PlaneGeometry(30, 14))} />
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[DOOR_X - 0.2, -0.01, -6]} material={plain('#B8B2AA', { roughness: 0.9 })} geometry={geo('ironalt-drive', () => new THREE.PlaneGeometry(3, 8))} />
      <group position={[DOOR_X - 0.3, 0.02 * honk, -6.2]} rotation={[0, -Math.PI / 2 + 0.15, 0.01 * honk]}>
        <Car c="#E8505A" c2="#2B2A3A" f={f} />
        {honk > 0 && [-1, 1].map((s) => <Halo key={s} p={[1.32, 0.5, s * 0.5]} s={0.9 * honk} c="#FFF2C0" i={1.8 * honk} id={`ironaltHl${s}`} />)}
      </group>
      <group position={[3.0, 0, -11]}>
        <Box p={[0, 1.6, 0]} s={[4, 3.2, 2]} c="#F2C4A8" r={0.05} />
        <Box p={[0, 3.4, 0]} s={[4.2, 0.4, 2.2]} c="#8A4A3A" r={0.05} />
      </group>
      {/* the coat hooks, the clock, a side table, a mirror, shoes */}
      <Box p={[0.2, 1.84, WALL_Z + 0.03]} s={[1.3, 0.12, 0.04]} c="#B9874E" r={0.01} />
      {[-0.4, -0.1, 0.2, 0.5, 0.8].map((x) => <Cyl key={x} p={[x, 1.82, WALL_Z + 0.09]} rot={[Math.PI / 2, 0, 0]} r={0.015} h={0.1} c="#C9A64A" o={{ m: 0.8, r: 0.3 }} />)}
      <group position={[-0.4, 1.55, WALL_Z + 0.12]}>
        <Box p={[0, 0.0, 0]} s={[0.32, 0.55, 0.1]} c="#3E5C8A" r={0.05} />
        <Box p={[0, 0.24, 0]} s={[0.24, 0.1, 0.1]} c="#2E4870" r={0.05} />
      </group>
      <group position={[0.82, 1.62, WALL_Z + 0.12]}>
        <Cyl r={0.13} r2={0.09} h={0.12} c="#E8505A" />
        <Cyl p={[0, -0.06, 0.04]} r={0.16} h={0.01} c="#E8505A" />
      </group>
      <Clock f={f} />
      <group position={[1.6, 0, WALL_Z + 0.25]}>
        <Box p={[0, 0.76, 0]} s={[0.9, 0.05, 0.38]} c="#B9874E" r={0.01} />
        {[-1, 1].map((s) => <Box key={s} p={[s * 0.4, 0.37, 0]} s={[0.05, 0.74, 0.32]} c="#9E7140" r={0.01} />)}
        <Cyl p={[-0.22, 0.84, 0]} r={0.12} r2={0.08} h={0.12} c="#2FB59A" />
        <mesh position={[-0.22, 1.08, 0]} material={plain('#3E8F4E', { roughness: 0.8 })} castShadow geometry={geo('ironalt-plant', () => new THREE.IcosahedronGeometry(0.2, 1))} />
        <Cyl p={[0.18, 0.81, 0]} r={0.1} r2={0.06} h={0.05} c="#F2EEE6" />
        <Box p={[0.18, 0.85, 0.02]} s={[0.06, 0.02, 0.03]} c="#C9A64A" o={{ m: 0.8, r: 0.3 }} />
        <group position={[0, 1.7, -0.15]}>
          <Box s={[0.7, 0.9, 0.04]} c="#C9A64A" r={0.02} o={{ m: 0.7, r: 0.3 }} />
          <mesh position={[0, 0, 0.025]} material={plain('#DDEBF2', { metalness: 1, roughness: 0.05 })} geometry={geo('ironalt-mirror', () => new THREE.PlaneGeometry(0.62, 0.82))} />
        </group>
      </group>
      {[[-0.55, 0.12], [-0.3, 0.06]].map(([x, z], i) => (
        <group key={i} position={[DOOR_X + 0.75 + x, 0, WALL_Z + 0.3 + z]} rotation={[0, 0.2 * i, 0]}>
          <Box p={[-0.06, 0.05, 0]} s={[0.1, 0.09, 0.28]} c={i ? '#FFFFFF' : '#E8505A'} r={0.04} />
          <Box p={[0.06, 0.05, 0]} s={[0.1, 0.09, 0.28]} c={i ? '#FFFFFF' : '#E8505A'} r={0.04} />
        </group>
      ))}
      {/* the pendant lamp */}
      <group position={[0.2, 2.6, -0.5]}>
        <Cyl p={[0, 0.3, 0]} r={0.006} h={0.6} c="#2B2A3A" />
        <Cyl r={0.05} r2={0.18} h={0.16} c="#2B2A3A" o={{ r: 0.4 }} />
        <Halo p={[0, -0.08, 0]} s={0.5} c="#FFC78E" i={0.7} id="ironaltPendant" />
      </group>
    </>
  );
};

export const ironAlt: ClipDef<Props> = {
  id: 'joke-iron-alt-3d',
  set: 'custom',
  Set,
  envAt: [0, 1.4, 0.3],
  remap: makeRemap(),
  character: 'blender',
  camera: camDef(
    {
      az: [[0, -6], [6, -9], [9, -26], [LIFT0, -22], [HANG1, 20], [CRISP + 6, 28], [SPOT - 3, 66], [SPOT + 6, 70], [LATE + 1, 50], [LATE + 5, 48], [PRESS0, 58], [PRESS1, 40], [TURN + 12, -4], [165, -8]],
      y: [[0, 1.45], [6, 1.45], [9, 1.45], [LIFT0, 1.5], [HANG1, 1.6], [SPOT - 3, 1.62], [SPOT + 6, 1.62], [LATE + 1, 1.9], [LATE + 5, 1.9], [PRESS0, 1.6], [TURN + 10, 1.5], [165, 1.5]],
      dist: [[0, 2.3], [6, 2.2], [9, 3.3], [LIFT0, 3.1], [HANG1, 3.4], [CRISP + 6, 3.0], [SPOT - 3, 1.45], [SPOT + 6, 1.35], [LATE + 1, 1.6], [LATE + 5, 1.6], [PRESS0, 2.2], [PRESS1, 2.6], [TURN + 12, 3.6], [165, 3.9]],
      ty: [[0, 1.3], [6, 1.3], [9, 1.15], [LIFT0, 1.25], [HANG1, 1.4], [SPOT - 3, 1.52], [SPOT + 6, 1.52], [LATE + 1, 1.98], [LATE + 5, 1.98], [PRESS0, 1.4], [TURN + 10, 1.3], [165, 1.25]],
      tx: [[0, -1.25], [6, -1.2], [9, 0.0], [LIFT0, 0.05], [HANG1, 0.15], [SPOT - 3, 0.22], [SPOT + 6, 0.22], [LATE + 1, 0.2], [LATE + 5, 0.2], [PRESS0, 0.15], [TURN + 10, 0.05], [165, 0.0]],
      tz: [[0, -1.7], [6, -1.7], [9, -0.8], [LIFT0, -0.9], [HANG1, -1.2], [SPOT - 3, -1.42], [SPOT + 6, -1.42], [LATE + 1, -1.55], [LATE + 5, -1.55], [PRESS0, -1.3], [TURN + 10, -0.95], [165, -0.9]],
      fov: [[0, 40], [165, 40]],
    },
    [[HONKS[0], 0.2], [HONKS[1], 0.2], [CRISP, 0.25], [SPOT, 0.35], [HONKS[3], 0.5]],
    [SPOT],
  ),
  state: ({ t, f }: Shot) => ({ body: body(t), props: { f } }),
  Props: IronProps,
  words: [
    { f: HONKS[0] + 1, text: 'HONK!', x: 420, y: 760, size: 130, rot: 8, dur: 10 },
    { f: 13, text: 'one sec.', x: 760, y: 1120, size: 90, rot: -6, color: '#BFF3E6', dur: 12 },
    { f: HONKS[1] + 1, text: 'HONK HONK!', x: 330, y: 700, size: 100, rot: -6, dur: 14 },
    { f: CRISP + 1, text: 'CRISP.', x: 560, y: 470, size: 150, rot: -6, dur: 12 },
    { f: SPOT, text: '...wait. one wrinkle.', x: 520, y: 1650, size: 80, rot: -3, dur: 10 },
    { f: LATE, text: '9:58', x: 760, y: 1060, size: 130, rot: -8, color: '#FF9AA6', dur: 12 },
    { f: HONKS[3] + 1, text: 'HONK!!!', x: 300, y: 600, size: 130, rot: 6, dur: 12 },
  ],
  shorts: true,
  cardLift: 0.12,
  cuts: [],
  card: { kind: 'ribbon', title: 'THE IRON', start: CARD, pts: 'SAT', unit: '9:58', caption: 'AYAAD IS IN LAST', color: '#7254DC', dark: '#4F35B0', light: '#DCD0FF' },
  fx: fxHits([[CRISP, 0.35], [SPOT, 0.5], [PRESS0, 0.3]], { bloom: 0.8, exp: 1.0 }),
};
