import * as THREE from 'three';
import { BodySpec, Pose, SK, shoulderLocal, torsoQuat } from '../kit/rig';

// What the Blender-Flexander versions of the gym clips share. The clips were
// authored for the kit's cartoon body (legs 0.62, arms 0.77 to the middle of
// the hand); the real model has legs 1.53x as long and arms a bit more than
// 0.7x as long (all measured from public/flexander/flexander.min.glb).

/** his leg length over the kit's: the rig scales every pelvis and ankle height offset by this */
export const KV = 1.527;
/** his standing pelvis height, and the kit's */
const REAL_PELVIS_Y = 1.0233;
const KIT_STAND_Y = 0.73;
/** upper arm + forearm + the palm's offset from the wrist, and the shoulder joint in torso space */
export const REAL_ARMS = { upper: 0.279, lower: 0.276 + 0.105, shoulderX: 0.225, shoulderY: 0.474, shoulderZ: 0.014 };

/** shoulder joint to palm with the arm nearly straight */
export const ARM_REACH = 0.63;
/** his arm over the kit's: a hand target that keeps the same angle off the shoulder lies this much nearer */
export const ARM_RATIO = (REAL_ARMS.upper + REAL_ARMS.lower) / (SK.upper + SK.lower);

/** The kit-space pelvis height that puts the real pelvis at world height `y`. */
export const kitY = (y: number) => KIT_STAND_Y + (y - REAL_PELVIS_Y) / KV;

type Keys = [number, number][];
/** Camera keys for a figure taller than the kit's: multiplied (low shots) ... */
export const higher = (ks: Keys, m = 1.15): Keys => ks.map(([f, val]) => [f, val * m]);
/** ... or moved up by `dy` (tall sets, where a multiple would climb too far) */
export const lifted = (ks: Keys, dy = 0.15): Keys => ks.map(([f, val]) => [f, val + dy]);

/**
 * Put his real palms on the clip's hand targets (weights 0..1 for the left and
 * right hand). A target is the kit's `at` moved to the real body unless the
 * hand gives a `goal` of its own in the world. `how` says how it is moved:
 * 'torso' keeps the same spot against his torso (a hand on the hip, a phone),
 * 'shoulder' keeps the arm's angle off his shoulder at his shorter reach
 * (a hand out in front, swinging, pushing a bar).
 */
export const reachHands = (b: BodySpec, wL = 1, wR = wL, how: 'torso' | 'shoulder' = 'torso'): BodySpec => {
  const shift = shiftOf(b);
  const q = torsoQuat(b.torso);
  const hand = (h: BodySpec['hands']['L'], w: number, side: 1 | -1) => {
    let goal = h.goal;
    if (!goal) {
      const sh = realPelvis(b.pelvis).add(new THREE.Vector3(side * REAL_ARMS.shoulderX, REAL_ARMS.shoulderY + b.shrug * 0.055, REAL_ARMS.shoulderZ).applyQuaternion(q));
      if (how === 'shoulder') {
        const kitSh = shoulderLocal(side, b.shrug).applyQuaternion(q).add(b.pelvis);
        goal = sh.clone().add(h.at.clone().sub(kitSh).multiplyScalar(ARM_RATIO));
      } else goal = h.at.clone().add(shift);
      // never further than his shorter arm reaches (a prop in the palm must stay in it)
      const d = goal.distanceTo(sh);
      if (d > ARM_REACH) goal = sh.add(goal.sub(sh).multiplyScalar(ARM_REACH / d));
    }
    return { ...h, reach: w, goal };
  };
  return { ...b, hands: { L: hand(b.hands.L, wL, 1), R: hand(b.hands.R, wR, -1) } };
};

// ---- the real body in world coordinates. The kit pose keeps its own pelvis (standing at 0.73); his real pelvis stands at 1.02 and moves kv times as far.
const v3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const NECK = v3(0, 0.58, 0.008);
const HEAD = v3(0, 0.681, 0.04);
/** teeth centre, in head space (rest orientation) */
export const MOUTH = v3(0, -0.036, 0.073);

/** Where the kit's pelvis is on the real body, in world coordinates. */
export const realPelvis = (p: THREE.Vector3) => v3(p.x, REAL_PELVIS_Y + (p.y - KIT_STAND_Y) * KV, p.z + 0.007);
/** Move from the kit pose's world to the real body's: the same spot relative to his torso. */
export const shiftOf = (b: Pick<BodySpec, 'pelvis'>) => realPelvis(b.pelvis).sub(b.pelvis);

/** A point in head space on the real body, given its (real) pelvis, torso and head rotations. */
export const realHeadAt = (pelvis: THREE.Vector3, torsoQ: THREE.Quaternion, headQ: THREE.Quaternion, local: THREE.Vector3) =>
  HEAD.clone().sub(NECK).add(local).applyQuaternion(headQ).add(NECK).applyQuaternion(torsoQ).add(pelvis);
export const realHeadOf = (b: BodySpec, local: THREE.Vector3) =>
  realHeadAt(realPelvis(b.pelvis), torsoQuat(b.torso), new THREE.Quaternion().setFromEuler(new THREE.Euler(b.head[0], b.head[1], b.head[2], 'YXZ')), local);
/** same, from a pose the stage has already read off the real skeleton (its pelvis is real) */
export const realHeadOfPose = (p: Pose, local: THREE.Vector3) => realHeadAt(p.pelvis, p.torsoQ, p.headQ, local);

/**
 * A kit pose's shoulders, on the kit body and on his real one, so something the
 * kit holds (a bar, a hammer) can be held the same way against his shoulders
 * (`relMid`) and a hand target the same way against its own shoulder (`rel`).
 * `dip` lowers his pelvis, for a prop that has to touch the floor.
 */
export const relFrame = (kb: BodySpec, dip = 0) => {
  const q = torsoQuat(kb.torso);
  const P = realPelvis(kb.pelvis);
  P.y -= dip;
  const up = kb.shrug * 0.055;
  const realSh = (s: 1 | -1) => P.clone().add(new THREE.Vector3(s * REAL_ARMS.shoulderX, REAL_ARMS.shoulderY + up, REAL_ARMS.shoulderZ).applyQuaternion(q));
  const kitSh = (s: 1 | -1) => kb.pelvis.clone().add(shoulderLocal(s, kb.shrug).applyQuaternion(q));
  const realMid = P.clone().add(new THREE.Vector3(0, REAL_ARMS.shoulderY + up, REAL_ARMS.shoulderZ).applyQuaternion(q));
  const kitMid = kb.pelvis.clone().add(new THREE.Vector3(0, SK.shoulderY + up, SK.shoulderZ).applyQuaternion(q));
  return {
    P,
    relMid: (at: THREE.Vector3) => realMid.clone().add(at.clone().sub(kitMid).multiplyScalar(ARM_RATIO)),
    rel: (at: THREE.Vector3, s: 1 | -1) => realSh(s).add(at.clone().sub(kitSh(s)).multiplyScalar(ARM_RATIO)),
  };
};
