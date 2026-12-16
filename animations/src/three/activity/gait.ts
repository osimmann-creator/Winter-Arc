import * as THREE from 'three';
import { E, Key, clamp, keys, lerp } from '../kit/math';
import { ArmPose, v } from '../kit/moves';
import { FootSpec } from '../kit/rig';
import { ankleY, pelvisY } from '../jokes/kit';

// A running (or jogging) stride for the Blender Flexander along a straight
// line, with a speed that changes over the clip. The footfalls come from the
// cartoon clip's stride table (the same frames sound/cues.py plays footsteps
// on), so every foot lands on its sound. Between footfalls the stance foot
// stays put on the ground while the pelvis rolls over it, and the other foot
// swings up behind and forward to its next landing.

export type RunDef = {
  /** frames a foot lands on (left, right, left, ...) */
  falls: number[];
  /** speed along the path, metres per frame: [frame, m/f] */
  speed: Key[];
  /** where he starts (x, z) and the way he runs (radians, 0 = +z) */
  from: [number, number];
  yaw: number;
  /** speed (m/f) that counts as a full sprint (for lean, lift and arm pump) */
  sprint?: number;
  /** distance from his centre line to each foot */
  width?: number;
  /** the frame after which no foot leaves the ground (a stop) */
  stop?: number;
};

const DT = 0.05;
const T0 = -40;
const T1 = 260;

export const makeRun = (def: RunDef) => {
  // distance table
  const n = Math.round((T1 - T0) / DT);
  const D = new Float64Array(n + 1);
  for (let i = 1; i <= n; i++) {
    const t = T0 + (i - 0.5) * DT;
    D[i] = D[i - 1] + keys(def.speed, t) * DT;
  }
  // start at d = 0 on frame 0
  const d0 = (() => {
    const i = Math.round((0 - T0) / DT);
    return D[i];
  })();
  const dist = (t: number) => {
    const x = (clamp(t, T0, T1) - T0) / DT;
    const i = Math.min(n - 1, Math.floor(x));
    return lerp(D[i], D[i + 1], x - i) - d0;
  };
  const falls = def.falls;
  const first = falls[0];
  const gap0 = falls[1] - falls[0];
  const gapN = falls[falls.length - 1] - falls[falls.length - 2];
  /** steps taken by frame t (k at falls[k]; continues at the first and last gaps beyond the table) */
  const steps = (t: number) => {
    if (t <= first) return (t - first) / gap0;
    const last = falls.length - 1;
    if (t >= falls[last]) return last + (t - falls[last]) / gapN;
    let k = 0;
    while (falls[k + 1] <= t) k++;
    return k + (t - falls[k]) / (falls[k + 1] - falls[k]);
  };
  const fallAt = (k: number) => {
    if (k < 0) return first + k * gap0;
    if (k >= falls.length) return falls[falls.length - 1] + (k - falls.length + 1) * gapN;
    return falls[k];
  };
  const dir = { x: Math.sin(def.yaw), z: Math.cos(def.yaw) };
  const left = { x: Math.cos(def.yaw), z: -Math.sin(def.yaw) };
  const sprint = def.sprint ?? 0.3;
  const width = def.width ?? 0.11;
  const ground = (t: number) => {
    const d = dist(t);
    return { x: def.from[0] + dir.x * d, z: def.from[1] + dir.z * d };
  };
  const pace = (t: number) => clamp(keys(def.speed, t) / sprint);
  /** where the foot of step k lands: a little ahead of the pelvis, more so when fast */
  const plant = (k: number) => {
    const tl = fallAt(k);
    const g = ground(tl);
    const side = ((k % 2) + 2) % 2 === 0 ? 1 : -1;
    const ahead = 0.1 + 0.16 * pace(tl);
    return { x: g.x + dir.x * ahead + left.x * width * side, z: g.z + dir.z * ahead + left.z * width * side, side };
  };
  const lastK = def.stop !== undefined ? Math.floor(steps(def.stop)) : Infinity;
  const foot = (t: number, sideIdx: 0 | 1): FootSpec => {
    const s = steps(t);
    // this foot's latest landing
    let k = Math.floor(s);
    if ((((k - sideIdx) % 2) + 2) % 2 !== 0) k -= 1;
    if (k > lastK) k = lastK - ((((lastK - sideIdx) % 2) + 2) % 2);
    const p = pace(fallAt(k));
    // the stance lasts most of a step at a jog, about half of one at a sprint
    const stance = lerp(0.85, 0.55, p);
    const a = plant(k);
    const u = k + 2 > lastK && s > k + stance ? 0 : clamp((s - k - stance) / (2 - stance));
    if (u <= 0 || s < k + stance) {
      // planted: heel down, then rolling up onto the toes just before lift-off
      const roll = clamp((s - k - stance * 0.6) / (stance * 0.4));
      return { at: v(a.x, ankleY(0.077 + 0.03 * roll * (k + 2 > lastK ? 0 : 1)), a.z), yaw: def.yaw + 0.08 * a.side, pitch: (k + 2 > lastK ? 0 : 0.5) * roll };
    }
    const b = plant(k + 2);
    const pb = pace(fallAt(k + 2));
    // the swing: the heel kicks up behind, the knee drives through, the foot reaches out and comes down
    const along = E.sine(clamp((u - 0.15) / 0.85));
    const kick = Math.sin(Math.PI * clamp(u / 0.7)) * lerp(0.22, 0.42, pb);
    const reachOut = Math.sin(Math.PI * clamp((u - 0.45) / 0.55)) * lerp(0.08, 0.14, pb);
    const y = 0.077 + kick + reachOut;
    const pitch = lerp(0.9, 0.25, E.sine(u)) * (1 - E.in(clamp((u - 0.8) / 0.2))) - 0.15 * E.sine(clamp((u - 0.8) / 0.2));
    return { at: v(lerp(a.x, b.x, along), ankleY(y), lerp(a.z, b.z, along)), yaw: def.yaw + 0.08 * b.side, pitch };
  };
  return (t: number) => {
    const s = steps(t);
    const g = ground(t);
    const p = pace(t);
    const fr = ((s % 1) + 1) % 1;
    // lowest at mid-stance, highest in the flight before the next landing
    const bob = (0.022 + 0.035 * p) * -Math.cos(2 * Math.PI * (fr - 0.35));
    const stopped = def.stop !== undefined && t > def.stop ? 1 : 0;
    const pelvis = v(g.x, pelvisY(lerp(1.0, 0.975, p) + bob * (1 - stopped)), g.z);
    return { pelvis, feet: { L: foot(t, 0), R: foot(t, 1) }, yaw: def.yaw, phase: s, pace: p, ground: g, dist: dist(t), dir };
  };
};
export type RunPose = ReturnType<ReturnType<typeof makeRun>>;

/** Arms pumping with the stride: fists swinging fore and aft, wider and higher when fast. phase = steps taken. */
export const pumpArms = (phase: number, pace: number): { L: ArmPose; R: ArmPose } => {
  const c = Math.cos(Math.PI * phase);
  const amp = lerp(0.65, 1, pace);
  // elbows bent near a right angle: the fist comes up to the chest in front, back past the hip behind
  const arm = (k: number): ArmPose => {
    const u = 0.5 + 0.5 * k * amp; // 0 back … 1 forward
    return {
      at: [lerp(0.34, 0.24, u), lerp(0.12, 0.5 + 0.06 * pace, E.sine(u)), lerp(-0.26 - 0.08 * pace, 0.3 + 0.06 * pace, u)],
      axis: [0, 1, 0.3],
      pole: [0.8, -0.3, -1],
      shape: 'fist',
    };
  };
  return { L: arm(c), R: arm(-c) };
};

export const ZERO = new THREE.Vector3();
