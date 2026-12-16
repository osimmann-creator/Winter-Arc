import React from 'react';
import * as THREE from 'three';
import { lerp } from '../kit/math';
import { ArmPose, v } from '../kit/moves';
import { BodySpec, Face, FootSpec } from '../kit/rig';
import { Box, Cyl, bodyOf, footAt, pelvisY, reach } from '../jokes/kit';
import { geo, plain } from '../jokes/look';

// A road bike for Flexander, and him riding it: the bike's own frame
// (position, pitch up a climb, side-to-side rock out of the saddle), the
// cranks turning, his feet on the pedals, his hands on the hoods.
// Bike-local: +z forward, +y up, his left is +x; the origin is the ground
// between the wheels.

export const WHEEL_R = 0.34;
const RA = v(0, WHEEL_R, -0.5);
const FA = v(0, WHEEL_R, 0.52);
const BB = v(0, 0.29, -0.05);
const ST = v(0, 0.86, -0.25);
const HT_TOP = v(0, 0.88, 0.38);
const HT_BOT = v(0, 0.72, 0.42);
const STEM = v(0, 0.93, 0.47);
const SADDLE = v(0, 0.955, -0.3);
const CRANK = 0.175;
/** where his palms sit on the hoods */
export const HOOD = (side: 1 | -1) => v(side * 0.2, 0.975, 0.56);
/** the pedal on his side at crank angle th (0 = his left pedal at the bottom; forward pedalling = th rising) */
export const pedalAt = (th: number, side: 1 | -1) => {
  const a = th + (side === 1 ? 0 : Math.PI);
  return v(side * 0.14, BB.y - CRANK * Math.cos(a), BB.z - CRANK * Math.sin(a));
};

/** the bike's frame in the world: at ground point g, nose-up pitch (rad), roll (his right down is +), yaw */
export const bikeMatrix = (g: THREE.Vector3, pitch: number, roll: number, yaw = 0) =>
  new THREE.Matrix4().compose(g, new THREE.Quaternion().setFromEuler(new THREE.Euler(-pitch, yaw, roll, 'YXZ')), new THREE.Vector3(1, 1, 1));

const UP = new THREE.Vector3(0, 1, 0);
const Tube: React.FC<{ a: THREE.Vector3; b: THREE.Vector3; r: number; c: string; o?: THREE.MeshStandardMaterialParameters; x?: number }> = ({ a, b, r, c, o, x = 0 }) => {
  const A = a.clone().add(v(x, 0, 0));
  const B = b.clone().add(v(x, 0, 0));
  const d = B.clone().sub(A);
  const len = d.length();
  const q = new THREE.Quaternion().setFromUnitVectors(UP, d.normalize());
  return (
    <mesh position={A.clone().add(B).multiplyScalar(0.5)} quaternion={q} scale={[r, len, r]} castShadow material={plain(c, { roughness: 0.35, metalness: 0.2, ...o })} geometry={geo('cy-tube', () => new THREE.CylinderGeometry(1, 1, 1, 14))} />
  );
};

const Wheel: React.FC<{ at: THREE.Vector3; spin: number; rim: string }> = ({ at, spin, rim }) => (
  <group position={at} rotation={[spin, 0, 0]}>
    <mesh rotation={[0, Math.PI / 2, 0]} castShadow material={plain('#1E1D24', { roughness: 0.85 })} geometry={geo('cy-tire', () => new THREE.TorusGeometry(WHEEL_R - 0.022, 0.022, 12, 48))} />
    <mesh rotation={[0, Math.PI / 2, 0]} material={plain(rim, { roughness: 0.3, metalness: 0.6 })} geometry={geo('cy-rim', () => new THREE.TorusGeometry(WHEEL_R - 0.06, 0.02, 8, 40))} />
    <Cyl r={0.03} h={0.1} c="#C9CBD4" rot={[0, 0, Math.PI / 2]} o={{ m: 0.8, r: 0.25 }} n={14} />
    {Array.from({ length: 16 }).map((_, i) => {
      const a = (i / 16) * Math.PI * 2;
      const L = WHEEL_R - 0.08;
      return <mesh key={i} position={[(i % 2 ? 1 : -1) * 0.012, (Math.cos(a) * L) / 2, (Math.sin(a) * L) / 2]} rotation={[a, 0, 0]} scale={[0.0035, L, 0.0035]} material={plain('#D8DAE2', { roughness: 0.3, metalness: 0.7 })} geometry={geo('cy-spoke', () => new THREE.CylinderGeometry(1, 1, 1, 4))} />;
    })}
  </group>
);

/** the bike, drawn in its own frame (put it inside a group with the bike's matrix) */
export const Bicycle: React.FC<{ th: number; spin: number; c?: string; c2?: string }> = ({ th, spin, c = '#24A6AF', c2 = '#F4F4F8' }) => {
  const ink = '#1E1D24';
  return (
    <group>
      <Wheel at={RA} spin={spin} rim={c2} />
      <Wheel at={FA} spin={spin} rim={c2} />
      {/* frame */}
      <Tube a={ST} b={HT_TOP} r={0.022} c={c} />
      <Tube a={BB} b={HT_BOT} r={0.028} c={c} />
      <Tube a={BB} b={ST} r={0.024} c={c} />
      <Tube a={HT_BOT} b={HT_TOP} r={0.03} c={c2} />
      {[-1, 1].map((s) => (
        <group key={s}>
          <Tube a={BB} b={RA} r={0.012} c={c} x={s * 0.055} />
          <Tube a={ST} b={RA} r={0.011} c={c} x={s * 0.05} />
          <Tube a={HT_BOT} b={FA} r={0.013} c={c2} x={s * 0.04} />
        </group>
      ))}
      {/* seat post and saddle */}
      <Tube a={ST} b={SADDLE.clone().add(v(0, -0.02, 0.01))} r={0.014} c="#2B2A3A" />
      <mesh position={SADDLE} scale={[0.07, 0.025, 0.14]} castShadow material={plain(ink, { roughness: 0.5 })} geometry={geo('cy-saddle', () => new THREE.SphereGeometry(1, 16, 10))} />
      <mesh position={SADDLE.clone().add(v(0, -0.004, -0.07))} scale={[0.07, 0.022, 0.06]} material={plain(ink, { roughness: 0.5 })} geometry={geo('cy-saddle', () => new THREE.SphereGeometry(1, 16, 10))} />
      {/* stem and drop bars */}
      <Tube a={HT_TOP} b={STEM} r={0.016} c="#2B2A3A" />
      <Tube a={v(-0.21, STEM.y, STEM.z)} b={v(0.21, STEM.y, STEM.z)} r={0.013} c={ink} />
      {[-1, 1].map((s) => (
        <group key={s}>
          <Tube a={v(s * 0.21, STEM.y, STEM.z)} b={v(s * 0.205, 0.95, 0.56)} r={0.013} c={ink} />
          <Tube a={v(s * 0.205, 0.95, 0.56)} b={v(s * 0.2, 0.83, 0.57)} r={0.013} c={ink} />
          <Tube a={v(s * 0.2, 0.83, 0.57)} b={v(s * 0.2, 0.8, 0.49)} r={0.013} c={ink} />
          <mesh position={HOOD(s as 1 | -1).add(v(0, -0.02, -0.01))} scale={[0.02, 0.035, 0.03]} material={plain('#2B2A3A', { roughness: 0.6 })} geometry={geo('cy-hood', () => new THREE.SphereGeometry(1, 10, 8))} />
        </group>
      ))}
      {/* bottle on the down tube */}
      <group position={[0, 0.5, 0.12]} rotation={[-0.95, 0, 0]}>
        <Cyl p={[0, 0, 0.035]} r={0.032} h={0.2} c={c2} n={14} o={{ r: 0.4 }} />
        <Cyl p={[0, 0.11, 0.035]} r={0.014} r2={0.02} h={0.03} c={c} n={10} />
      </group>
      {/* drivetrain: chainring on his right, cranks, pedals, chain */}
      <group position={BB}>
        <Cyl p={[-0.075, 0, 0]} r={0.105} h={0.008} c="#C9CBD4" rot={[0, 0, Math.PI / 2]} o={{ m: 0.85, r: 0.25 }} n={32} />
        <Cyl r={0.03} h={0.15} c="#C9CBD4" rot={[0, 0, Math.PI / 2]} o={{ m: 0.8, r: 0.3 }} n={14} />
      </group>
      <Tube a={BB.clone().add(v(0, 0.1, 0))} b={RA.clone().add(v(0, 0.04, 0))} r={0.005} c="#4A4A55" x={-0.075} />
      <Tube a={BB.clone().add(v(0, -0.1, 0))} b={RA.clone().add(v(0, -0.04, 0))} r={0.005} c="#4A4A55" x={-0.075} />
      <Cyl p={[-0.075, RA.y, RA.z]} r={0.045} h={0.02} c="#C9CBD4" rot={[0, 0, Math.PI / 2]} o={{ m: 0.85, r: 0.25 }} n={18} />
      {([1, -1] as const).map((s) => {
        const p = pedalAt(th, s);
        return (
          <group key={s}>
            <Tube a={v(s * 0.085, BB.y, BB.z)} b={v(s * 0.085, p.y, p.z)} r={0.012} c="#2B2A3A" />
            <Box p={[p.x, p.y, p.z]} s={[0.09, 0.018, 0.07]} c={ink} r={0.006} />
          </group>
        );
      })}
    </group>
  );
};

/** a road helmet, for OnHead */
export const Helmet: React.FC<{ c?: string; c2?: string }> = ({ c = '#24A6AF', c2 = '#F4F4F8' }) => (
  <group position={[0, 0.07, -0.02]} rotation={[-0.06, 0, 0]}>
    <mesh castShadow scale={[0.172, 0.18, 0.212]} material={plain(c, { roughness: 0.35, metalness: 0.1 })} geometry={geo('cy-helm', () => new THREE.SphereGeometry(1, 28, 14, 0, Math.PI * 2, 0, Math.PI / 2))} />
    {/* a tail at the back */}
    <mesh position={[0, 0.06, -0.17]} rotation={[0.5, 0, 0]} scale={[0.11, 0.08, 0.09]} castShadow material={plain(c, { roughness: 0.35, metalness: 0.1 })} geometry={geo('cy-helmTail', () => new THREE.SphereGeometry(1, 16, 10))} />
    {[-1, 0, 1].map((i) => (
      <mesh key={i} position={[i * 0.062, 0.168 - Math.abs(i) * 0.04, 0.01]} rotation={[0, 0, -i * 0.5]} scale={[0.014, 0.025, 0.13]} material={plain('#1E1D24', { roughness: 0.7 })} geometry={geo('cy-vent', () => new THREE.SphereGeometry(1, 8, 6))} />
    ))}
  </group>
);

export type RideOpts = {
  m: THREE.Matrix4; // the bike's frame
  upright: THREE.Matrix4; // the same frame without the side-to-side rock (his hips stay over the bike)
  th: number;
  stand: number; // 0 seated … 1 out of the saddle
  rock: number; // the bike's rock, for his hips' counter-sway
  torso: [number, number, number];
  head: [number, number, number];
  face: Face;
  armL: ArmPose;
  armR: ArmPose;
  grip: { L: number; R: number };
  yaw?: number;
  shrug?: number;
  lift?: number; // his hips up off the saddle a little (a bump)
};

/** his body on the bike */
export const ride = (o: RideOpts): BodySpec => {
  const yaw = o.yaw ?? 0;
  const W = (p: THREE.Vector3) => p.clone().applyMatrix4(o.m);
  // hips: seated on the saddle, or up out of it and forward over the cranks
  const seat = v(0, SADDLE.y + 0.11, SADDLE.z + 0.03);
  const up = v(-0.06 * o.rock, 1.1 + 0.02 * Math.sin(o.th * 2), -0.1);
  const hipL = seat.clone().lerp(up, o.stand).add(v(0, o.lift ?? 0, 0));
  const hip = hipL.applyMatrix4(o.upright);
  const pelvis = v(hip.x, pelvisY(hip.y), hip.z);
  const foot = (side: 1 | -1): FootSpec => {
    const a = o.th + (side === 1 ? 0 : Math.PI);
    const p = pedalAt(o.th, side);
    const ankle = W(p.clone().add(v(side * 0.005, 0.085, -0.085)));
    const f = footAt(ankle, yaw + side * 0.05, lerp(0.12, 0.3, o.stand) + 0.12 * Math.sin(a));
    f.pole = new THREE.Vector3(side * 0.15, 0.25, 1).normalize().applyAxisAngle(UP, yaw);
    return f;
  };
  const b = bodyOf({ pelvis, torso: o.torso, armL: o.armL, armR: o.armR, feet: { L: foot(1), R: foot(-1) }, head: o.head, face: o.face, shrug: o.shrug ?? 0.15 });
  if (o.grip.L > 0.001) reach(b, 'L', W(HOOD(1)), o.grip.L, 'grip');
  if (o.grip.R > 0.001) reach(b, 'R', W(HOOD(-1)), o.grip.R, 'grip');
  return b;
};

/** an arm on its way to the bars (his left; the right is mirrored), for the reach to pull from */
export const BARS: ArmPose = { at: [0.24, 0.12, 0.55], axis: [0, 0.2, 1], pole: [1, -0.6, -0.2], shape: 'grip', palm: [0, -1, 0] };
