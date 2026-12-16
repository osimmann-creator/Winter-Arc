import * as THREE from 'three';
import { E, Key, clamp, lerp, seg } from '../kit/math';
import { ArmPose, blendArm, v } from '../kit/moves';
import { BodySpec, Face, FootSpec, lookAt } from '../kit/rig';
import { Shot } from '../kit/stage';
import { ARM, ankleY, bodyOf, pelvisY } from '../jokes/kit';
import { RunPose, makeRun, pumpArms } from './gait';

// Flexander running a whole run clip: the stride (synced to the clip's
// footfalls), a braking skid, a squash and a spring up into a finish pose.
// Each clip can change any part of him on any frame with `hook`.

export type Parts = {
  pelvis: THREE.Vector3;
  torso: [number, number, number];
  armL: ArmPose;
  armR: ArmPose;
  feet: { L: FootSpec; R: FootSpec };
  head: [number, number, number];
  face: Face;
  shrug: number;
};
export type RunnerSpec = {
  falls: number[];
  speed: Key[];
  from: [number, number];
  yaw?: number;
  sprint?: number;
  /** he plants his lead foot and skids from here */
  skid: number;
  /** crouch, then spring up into the finish pose */
  squash: number;
  up: number;
  /** the finish pose's arms (default: both up in a V) */
  end?: { L: ArmPose; R: ArmPose };
  face: (t: number) => Face;
  /** change anything about him on a frame (r is the stride at t) */
  hook?: (t: number, p: Parts, r: RunPose, shot: Shot) => Parts;
};

const balance: ArmPose = { at: [0.62, 0.42, 0.08], axis: [0, 1, 0.2], pole: [1, -0.4, -0.5], shape: 'open', palm: [0, -0.4, 1] };
const crouch: ArmPose = { at: [0.34, 0.08, 0.34], axis: [0, 1, 0.3], pole: [1, -0.5, -0.4], shape: 'fist' };
export const blendFoot = (a: FootSpec, b: FootSpec, k: number): FootSpec => ({ at: a.at.clone().lerp(b.at, k), yaw: lerp(a.yaw, b.yaw, k), pitch: lerp(a.pitch, b.pitch, k) });

export const makeRunner = (s: RunnerSpec) => {
  const yaw = s.yaw ?? 0;
  const run = makeRun({ falls: s.falls, speed: s.speed, from: s.from, yaw, sprint: s.sprint ?? 0.3, width: 0.1 });
  const last = s.speed[s.speed.length - 1][0];
  const ground = (f: number) => run(Math.min(f, last)).ground;
  const fwd = { x: Math.sin(yaw), z: Math.cos(yaw) };
  const side = { x: Math.cos(yaw), z: -Math.sin(yaw) };
  const at = (g: { x: number; z: number }, x: number, z: number) => ({ x: g.x + side.x * x + fwd.x * z, z: g.z + side.z * x + fwd.z * z });
  const SK = s.skid;
  /** the skid: lead foot (his left) braced out in front, the right trailing, both sliding as he slows */
  const skidFeet = (t: number) => {
    const g = run(t).ground;
    const brace = E.out(seg(t, SK, SK + 3));
    const together = E.inOut(seg(t, s.squash - 3, s.squash + 1));
    const hop = Math.max(0, Math.sin(Math.PI * seg(t, s.up - 1, s.up + 5))) * 0.1;
    const l = at(g, 0.14 + 0.04 * (1 - together), lerp(0.42 * brace, 0.02, together));
    const r = at(g, -0.15, lerp(-0.22, -0.02, together));
    const L: FootSpec = { at: v(l.x, ankleY(0.077 + hop), l.z), yaw: yaw + 0.12, pitch: -0.35 * brace * (1 - together) };
    const R: FootSpec = { at: v(r.x, ankleY(0.077 + hop + 0.02 * (1 - together)), r.z), yaw: yaw - 0.18, pitch: 0.4 * (1 - together) };
    return { L, R, g, hop };
  };
  const end = s.end ?? { L: ARM.cheer, R: ARM.cheer };
  const body = (shot: Shot): BodySpec => {
    const { t, cam } = shot;
    const fc = s.face(t);
    const r = run(t);
    const pace = r.pace;
    let pelvis = r.pelvis.clone();
    let feet = r.feet;
    let torso: [number, number, number] = [0.06 + 0.2 * pace, yaw + 0.07 * Math.sin(Math.PI * r.phase) * (0.6 + 0.4 * pace), 0];
    const pump = pumpArms(r.phase, pace);
    let aL = pump.L;
    let aR = pump.R;
    let head: [number, number, number] = [-0.06 - 0.1 * pace, -(torso[1] - yaw) * 0.8, 0];
    let shrug = 0.12;
    if (t >= SK - 2) {
      const k2 = skidFeet(t);
      const k = E.inOut(seg(t, SK - 2, SK + 2));
      feet = { L: blendFoot(r.feet.L, k2.L, k), R: blendFoot(r.feet.R, k2.R, k) };
      const sink = 0.1 * E.out(seg(t, SK, SK + 4)) * (1 - E.inOut(seg(t, s.squash - 2, s.squash + 2)));
      const squash = 0.08 * Math.sin(Math.PI * seg(t, s.squash - 2, s.up));
      const settle = 0.02 * Math.sin(Math.PI * seg(t, s.up + 5, s.up + 11));
      const back = at(k2.g, 0, -0.05 * k);
      pelvis = v(back.x, pelvisY(1.0 - sink - squash - settle + k2.hop * 1.6), back.z);
      pelvis.lerp(r.pelvis, 1 - k);
      const lean = lerp(0.24, -0.2, E.out(seg(t, SK - 1, SK + 3)));
      const upright = lerp(lean, 0.05, E.inOut(seg(t, s.squash - 4, s.squash)));
      torso = [lerp(upright, -0.06, E.out(seg(t, s.up - 1, s.up + 3))), yaw + 0.04 * Math.sin(t * 0.2) * seg(t, s.up, s.up + 8), 0];
      const flail = (ph: number): ArmPose => ({ ...balance, at: [balance.at[0], balance.at[1] + 0.06 * Math.sin(t * 1.3 + ph), balance.at[2]] });
      const kb = E.out(seg(t, SK - 1, SK + 3));
      aL = blendArm(pump.L, flail(0), kb);
      aR = blendArm(pump.R, flail(2), kb);
      const kc = E.inOut(seg(t, s.squash - 4, s.squash));
      aL = blendArm(aL, crouch, kc);
      aR = blendArm(aR, crouch, kc);
      const kv = clamp(E.back(seg(t, s.up - 1, s.up + 4)), 0, 1.1);
      aL = blendArm(aL, end.L, kv);
      aR = blendArm(aR, end.R, kv);
      const la = lookAt(cam.az - yaw, E.inOut(seg(t, s.up, s.up + 6)));
      head = [lerp(-0.12, -0.08, kv), la.yaw, 0];
      if (t > s.up) fc.gaze = la.gaze;
      shrug = lerp(0.12, 0.35, E.out(seg(t, SK, SK + 3))) * (1 - Math.min(1, kv)) + 0.2 * Math.min(1, kv);
    }
    let p: Parts = { pelvis, torso, armL: aL, armR: aR, feet, head, face: fc, shrug };
    if (s.hook) p = s.hook(t, p, r, shot);
    return bodyOf({ pelvis: p.pelvis, torso: p.torso, armL: p.armL, armR: p.armR, feet: p.feet, head: p.head, face: p.face, shrug: p.shrug });
  };
  return { run, ground, body, zAt: (f: number) => ground(f).z, xAt: (f: number) => ground(f).x };
};
