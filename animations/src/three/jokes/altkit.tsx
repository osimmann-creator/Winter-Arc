import * as THREE from 'three';
import { E, clamp, lerp, seg } from '../kit/math';
import { v } from '../kit/moves';
import { FootSpec } from '../kit/rig';
import { ankleY, pelvisY } from './kit';

// Small helpers for the alternate inside-joke clips: feet that take single
// planned steps (turning on the spot, a side step, a step back), and the
// pelvis that rides over them, so a body can shift its weight and turn
// without a full walk cycle.

/** A planned step: between t0 and t1 the foot lifts, moves to (x, z) and turns to yaw. y is the real ground height it lands on. */
export type Step = { t0: number; t1: number; x: number; z: number; yaw: number; y?: number; lift?: number };
export type FootStart = { x: number; z: number; yaw: number; y?: number };

/** One foot over a list of planned steps (in time order). */
export const stepFoot = (t: number, start: FootStart, steps: Step[]): FootSpec => {
  let cur = { x: start.x, z: start.z, yaw: start.yaw, y: start.y ?? 0 };
  for (const s of steps) {
    const to = { x: s.x, z: s.z, yaw: s.yaw, y: s.y ?? cur.y };
    if (t <= s.t0) break;
    if (t >= s.t1) {
      cur = to;
      continue;
    }
    const u = seg(t, s.t0, s.t1);
    const k = E.inOut(u);
    const moved = Math.hypot(to.x - cur.x, to.z - cur.z);
    const lift = (s.lift ?? 0.07) * clamp(moved / 0.1 + 0.3) * Math.sin(Math.PI * u);
    // heel peels up as it leaves, toes lead as it lands
    const pitch = (u < 0.5 ? 0.3 * Math.sin(Math.PI * 2 * u) : -0.12 * Math.sin(Math.PI * (2 * u - 1))) * clamp(moved / 0.12);
    return { at: v(lerp(cur.x, to.x, k), ankleY(lerp(cur.y, to.y, k) + 0.077 + lift), lerp(cur.z, to.z, k)), yaw: lerp(cur.yaw, to.yaw, k), pitch };
  }
  return { at: v(cur.x, ankleY(cur.y + 0.077), cur.z), yaw: cur.yaw, pitch: 0 };
};

/** Pelvis over the two feet: weight shifts toward the standing foot while the other is up; `h` is the real pelvis height. */
export const pelvisOver = (L: FootSpec, R: FootSpec, h = 1.02, bias = 0.5) => {
  const upL = L.at.y - ankleY(0.077);
  const upR = R.at.y - ankleY(0.077);
  // lean onto whichever foot is planted
  const w = clamp(bias + (upL - upR) * 6, 0.15, 0.85);
  const x = lerp(L.at.x, R.at.x, w);
  const z = lerp(L.at.z, R.at.z, w);
  const dip = Math.max(upL, upR) > 0.01 ? -0.012 : 0;
  return v(x, pelvisY(h) + dip, z);
};

/** A point in a body's own frame (x to his left, z ahead) at (x0, z0) facing yaw. */
export const local = (x0: number, z0: number, yaw: number) => (x: number, y: number, z: number) => {
  const c = Math.cos(yaw);
  const s = Math.sin(yaw);
  return new THREE.Vector3(x0 + x * c + z * s, y, z0 - x * s + z * c);
};

/** Shortest-way blend of two headings. */
export const yawLerp = (a: number, b: number, k: number) => {
  let d = b - a;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return a + d * k;
};

/**
 * A turn on the spot after a walk: from the feet where the walk left them to a
 * square stance at (x, z) facing yaw1, one foot then the other (each step 5 frames).
 * Returns the feet, the pelvis over them and the torso heading.
 */
export const turnTo = (t: number, t0: number, from: { L: FootSpec; R: FootSpec }, x: number, z: number, yaw0: number, yaw1: number, first: 'L' | 'R' = 'L', w = 0.16) => {
  const P = local(x, z, yaw1);
  const goal = { L: P(w, 0, 0), R: P(-w, 0, 0) };
  const second = first === 'L' ? 'R' : 'L';
  const start = (s: 'L' | 'R') => ({ x: from[s].at.x, z: from[s].at.z, yaw: from[s].yaw ?? yaw0 });
  const plan = (s: 'L' | 'R', a: number): Step[] => [{ t0: a, t1: a + 5, x: goal[s].x, z: goal[s].z, yaw: yaw1 + (s === 'L' ? 0.12 : -0.12), lift: 0.06 }];
  const feet = {
    [first]: stepFoot(t, start(first), plan(first, t0)),
    [second]: stepFoot(t, start(second), plan(second, t0 + 4)),
  } as { L: FootSpec; R: FootSpec };
  const k = E.inOut(seg(t, t0, t0 + 9));
  const pelvis = pelvisOver(feet.L, feet.R, 1.02);
  return { feet, pelvis, yaw: yawLerp(yaw0, yaw1, k), k };
};
