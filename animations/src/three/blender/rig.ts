import * as THREE from 'three';
import { BodySpec, Face, HandSpec, MouthShape, Pose, SK, Side, kneePole } from '../kit/rig';
import { Flexander, loadFlexander } from './flexander.js';

// The Blender Flexander (claude/FLEXANDER-3D.md) driven by the clips' own
// poses. The kit solves a cartoon body (short legs, long arms); here every
// limb of the real skeleton is turned to point the same way, the legs are
// solved again so his feet stay where the clip puts them, and the hands,
// fingers, head, eyes and face follow. Every bone is set to an absolute value
// each time, so nothing piles up from frame to frame.

const v = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const UP = v(0, 1, 0);
const Qe = (x: number, y: number, z: number) => new THREE.Quaternion().setFromEuler(new THREE.Euler(x, y, z, 'YXZ'));

/** The rotation that takes the frame (a1, a2) onto (b1, b2); the second vector of each is made perpendicular to the first. */
const frameMap = (a1: THREE.Vector3, a2: THREE.Vector3, b1: THREE.Vector3, b2: THREE.Vector3) => {
  const basis = (p: THREE.Vector3, q: THREE.Vector3) => {
    const x = p.clone().normalize();
    const y = q.clone().addScaledVector(x, -q.dot(x));
    if (y.lengthSq() < 1e-8) y.set(0, 0, 1).addScaledVector(x, -x.z);
    y.normalize();
    return new THREE.Matrix4().makeBasis(x, y, new THREE.Vector3().crossVectors(x, y));
  };
  const A = basis(a1, a2);
  const B = basis(b1, b2);
  return new THREE.Quaternion().setFromRotationMatrix(B.multiply(A.transpose()));
};

/** Which way a limb folds: the part of `next` across `bone`, nudged by the pole when the limb is straight. */
const fold = (bone: THREE.Vector3, next: THREE.Vector3, antiPole: THREE.Vector3) => {
  const c = next.clone().addScaledVector(bone, -next.dot(bone));
  const p = antiPole.clone().addScaledVector(bone, -antiPole.dot(bone));
  return c.addScaledVector(p, 0.08).normalize();
};

const twoBone = (root: THREE.Vector3, target: THREE.Vector3, a: number, b: number, pole: THREE.Vector3) => {
  const d = target.clone().sub(root);
  const len = THREE.MathUtils.clamp(d.length(), Math.abs(a - b) + 1e-3, (a + b) * 0.9995);
  const dir = d.normalize();
  const cos = (a * a + len * len - b * b) / (2 * a * len);
  const sin = Math.sqrt(Math.max(0, 1 - cos * cos));
  const perp = pole.clone().addScaledVector(dir, -pole.dot(dir)).normalize();
  const mid = root.clone().addScaledVector(dir, a * cos).addScaledVector(perp, a * sin);
  const end = root.clone().addScaledVector(dir, len);
  return { mid, end };
};

/** The face morphs (Smile, Grin, JawOpen, BrowsUp, BlinkL, BlinkR) for one of the kit's faces. Smiles stay soft. */
export const faceMorphs = (f: Face): Record<string, number> => {
  const lid = (x: number) => Math.pow(THREE.MathUtils.clamp((x - 0.15) / 0.85, 0, 1), 1.3);
  const s = f.mouthScale;
  const mouth: Record<MouthShape, Record<string, number>> = {
    smile: { Smile: 0.75 },
    grin: { Grin: 0.62 },
    smirk: { Smile: 0.45 },
    wow: { JawOpen: 0.5 * s },
    o: { JawOpen: 0.3 * s },
    grit: { Grin: 0.34, JawOpen: 0.03 },
    focus: {},
    kiss: { JawOpen: 0.05 },
  };
  return {
    Smile: 0,
    Grin: 0,
    JawOpen: 0,
    ...mouth[f.mouth],
    BrowsUp: THREE.MathUtils.clamp(f.browY / 0.028, 0, 1) * 0.85,
    BlinkL: lid(f.lidU[0]),
    BlinkR: lid(f.lidU[1]),
  };
};

type Rest = { q: THREE.Quaternion; p: THREE.Vector3; lq: THREE.Quaternion };
export type Socket = { pos: THREE.Vector3; q: THREE.Quaternion };
export type RigView = { sockets: { L: Socket; R: Socket }; samples: Map<number, { L: Socket; R: Socket }>; head?: Socket };

export class BlenderRig {
  flex: Flexander;
  root: THREE.Group;
  private bones: Record<string, THREE.Bone>;
  private rest: Record<string, Rest> = {};
  private world = new Map<string, THREE.Quaternion>();
  private rootInv: THREE.Matrix4;
  private len: { thigh: number; calf: number };
  private hipOffset: { l: THREE.Vector3; r: THREE.Vector3 };
  private armRest: Record<'l' | 'r', { upper: THREE.Vector3; lower: THREE.Vector3; foldU: THREE.Vector3; foldL: THREE.Vector3; toElbow: THREE.Vector3; palm: THREE.Vector3 }>;
  private legRest: Record<'l' | 'r', { thigh: THREE.Vector3; calf: THREE.Vector3; foldT: THREE.Vector3; foldC: THREE.Vector3 }>;
  /** per finger bone: rest, curled round a handle (flexander.js's grip), curled into an empty fist */
  private fingersRest: Record<'l' | 'r', [THREE.Bone, THREE.Quaternion, THREE.Quaternion, THREE.Quaternion][]>;
  /** vertical scale from the kit's body to this one (leg length ratio) */
  readonly kv: number;
  /** real arm bone lengths and where the palm socket sits in the hand bone's rest frame, for reach mode */
  private armGeo: Record<'l' | 'r', { upper: number; lower: number; sock: THREE.Vector3 }>;

  constructor(flex: Flexander) {
    this.flex = flex;
    this.root = flex.root;
    this.bones = flex.bones;
    this.root.updateMatrixWorld(true);
    for (const [name, b] of Object.entries(this.bones)) {
      this.rest[name] = { q: b.getWorldQuaternion(new THREE.Quaternion()), p: b.getWorldPosition(v()), lq: b.quaternion.clone() };
    }
    for (const e of flex.eyes) this.rest[e.name] = { q: e.getWorldQuaternion(new THREE.Quaternion()), p: e.getWorldPosition(v()), lq: e.quaternion.clone() };
    this.rootInv = this.bones.Root.matrixWorld.clone().invert();
    const R = this.rest;
    const dirOf = (a: string, b: string) => R[b].p.clone().sub(R[a].p).normalize();
    this.len = { thigh: R.calf_l.p.distanceTo(R.thigh_l.p), calf: R.foot_l.p.distanceTo(R.calf_l.p) };
    const pelvisInv = R.pelvis.q.clone().invert();
    this.hipOffset = { l: R.thigh_l.p.clone().sub(R.pelvis.p).applyQuaternion(pelvisInv), r: R.thigh_r.p.clone().sub(R.pelvis.p).applyQuaternion(pelvisInv) };
    this.kv = (this.len.thigh + this.len.calf) / (SK.thigh + SK.shin);
    const arm = (s: 'l' | 'r') => {
      const upper = dirOf(`upperarm_${s}`, `lowerarm_${s}`);
      const lower = dirOf(`lowerarm_${s}`, `hand_${s}`);
      // the palm faces where the fingers curl: +z of the finger bones
      const palm = v(0, 0, 1).applyQuaternion(R[`index_01_${s}`].q).add(v(0, 0, 1).applyQuaternion(R[`middle_01_${s}`].q)).normalize();
      return { upper, lower, foldU: fold(upper, lower, v(0, 0, 1)), foldL: fold(lower, upper.clone().negate(), v(0, 0, 1)), toElbow: lower.clone().negate(), palm };
    };
    this.armRest = { l: arm('l'), r: arm('r') };
    const geo = (s: 'l' | 'r') => {
      const sock = (s === 'l' ? flex.sockets.handL : flex.sockets.handR).getWorldPosition(v());
      return {
        upper: R[`upperarm_${s}`].p.distanceTo(R[`lowerarm_${s}`].p),
        lower: R[`lowerarm_${s}`].p.distanceTo(R[`hand_${s}`].p),
        sock: sock.sub(R[`hand_${s}`].p).applyQuaternion(R[`hand_${s}`].q.clone().invert()),
      };
    };
    this.armGeo = { l: geo('l'), r: geo('r') };
    const leg = (s: 'l' | 'r') => {
      const thigh = dirOf(`thigh_${s}`, `calf_${s}`);
      const calf = dirOf(`calf_${s}`, `foot_${s}`);
      return { thigh, calf, foldT: fold(thigh, calf, v(0, 0, -1)), foldC: fold(calf, thigh.clone().negate(), v(0, 0, -1)) };
    };
    this.legRest = { l: leg('l'), r: leg('r') };
    this.fingersRest = { l: [], r: [] };
    for (const s of ['l', 'r'] as const)
      for (const [b, curled] of flex._gripBones[s]) {
        // an empty fist closes further than a grip round a handle, the thumb most of all
        const rest = R[b.name].lq.clone();
        const rel = rest.clone().invert().multiply(curled);
        const angle = 2 * Math.acos(THREE.MathUtils.clamp(rel.w, -1, 1));
        const fist = rest.clone().multiply(new THREE.Quaternion().setFromAxisAngle(v(1, 0, 0), angle * (b.name.startsWith('thumb') ? 1.8 : 1.18)));
        this.fingersRest[s].push([b, rest, curled.clone(), fist]);
      }
  }

  private setWorld(name: string, q: THREE.Quaternion) {
    const b = this.bones[name];
    const pq = this.world.get(b.parent!.name) ?? this.rest[b.parent!.name]?.q ?? b.parent!.getWorldQuaternion(new THREE.Quaternion());
    b.quaternion.copy(pq.clone().invert().multiply(q));
    this.world.set(name, q.clone());
  }

  /** Pose the skeleton like the kit's body `b` (with its solved pose `p`) and set the face. */
  pose(b: BodySpec, p: Pose, morphs: Record<string, number> = faceMorphs(b.face)) {
    const R = this.rest;
    this.world.clear();
    const [pitch, yaw, roll] = b.torso;
    const footYaw = (b.feet.L.yaw + b.feet.R.yaw) / 2;
    const T = (w: number, yw: number) => Qe(pitch * w, THREE.MathUtils.lerp(footYaw, yaw, yw), roll * w);
    const torso = Qe(pitch, yaw, roll);

    // pelvis: where the kit puts it, its height offsets scaled to these longer legs
    const pelvisAt = v(p.pelvis.x, R.pelvis.p.y + (p.pelvis.y - SK.standY) * this.kv, p.pelvis.z + R.pelvis.p.z);
    this.bones.pelvis.position.copy(pelvisAt.clone().applyMatrix4(this.rootInv));
    const pelvisQ = T(0.35, 0.55).multiply(R.pelvis.q);
    this.setWorld('pelvis', pelvisQ);
    this.setWorld('spine_01', T(0.6, 0.75).multiply(R.spine_01.q));
    this.setWorld('spine_02', T(0.8, 0.9).multiply(R.spine_02.q));
    this.setWorld('spine_03', torso.clone().multiply(R.spine_03.q));
    this.setWorld('neck_01', torso.clone().multiply(new THREE.Quaternion().slerp(p.headQ, 0.45)).multiply(R.neck_01.q));
    this.setWorld('head', torso.clone().multiply(p.headQ).multiply(R.head.q));

    for (const side of [1, -1] as const) {
      const s = side > 0 ? 'l' : 'r';
      const k: Side = side > 0 ? p.L : p.R;
      const hand: HandSpec = side > 0 ? b.hands.L : b.hands.R;
      // shoulder
      const clav = torso.clone().multiply(new THREE.Quaternion().setFromAxisAngle(v(0, 0, 1), side * b.shrug * 0.16));
      this.setWorld(`clavicle_${s}`, clav.multiply(R[`clavicle_${s}`].q));
      // arm: each bone points along the kit's, folding the same way; with reach, his own arm is bent to put the palm on the target
      let d1 = k.elbow.clone().sub(k.shoulder).normalize();
      let d2 = k.grip.clone().sub(k.elbow).normalize();
      let te = k.elbow.clone().sub(k.grip).normalize();
      const reach = hand.reach ?? 0;
      if (reach > 0) {
        const r = this.reachArm(s, hand, d1, d2, te, k.axis);
        d1 = d1.lerp(r.d1, reach).normalize();
        d2 = d2.lerp(r.d2, reach).normalize();
        te = te.lerp(r.te, reach).normalize();
      }
      const { upperQ, lowerQ, handQ } = this.armQuats(s, d1, d2, te, hand, k.axis);
      this.setWorld(`upperarm_${s}`, upperQ);
      this.setWorld(`lowerarm_${s}`, lowerQ);
      this.setWorld(`hand_${s}`, handQ);
      // fingers
      for (const [bone, lq, curled, fist] of this.fingersRest[s]) {
        if (hand.shape === 'open' || (hand.shape === 'point' && bone.name.startsWith('index'))) bone.quaternion.copy(lq);
        else bone.quaternion.copy(hand.shape === 'grip' ? curled : fist);
      }

      // leg: solved again for this skeleton so the foot lands where the kit's does
      const L = this.legRest[s];
      const foot = side > 0 ? b.feet.L : b.feet.R;
      const hip = this.hipOffset[s].clone().applyQuaternion(pelvisQ).add(pelvisAt);
      let ankle = v(
        pelvisAt.x + (k.ankle.x - p.pelvis.x) * 0.91,
        R[`foot_${s}`].p.y + (k.ankle.y - SK.ankleH) * this.kv,
        pelvisAt.z + (k.ankle.z - p.pelvis.z),
      );
      if (foot.goal) ankle = ankle.lerp(foot.goal, foot.goalW ?? 1);
      const pole = (foot.pole ?? kneePole(side, foot.yaw ?? 0)).clone();
      const { mid: knee, end } = twoBone(hip, ankle, this.len.thigh, this.len.calf, pole);
      const t1 = knee.clone().sub(hip).normalize();
      const t2 = end.clone().sub(knee).normalize();
      const antiK = pole.clone().negate();
      this.setWorld(`thigh_${s}`, frameMap(L.thigh, L.foldT, t1, fold(t1, t2, antiK)).multiply(R[`thigh_${s}`].q));
      this.setWorld(`calf_${s}`, frameMap(L.calf, L.foldC, t2, fold(t2, t1.clone().negate(), antiK)).multiply(R[`calf_${s}`].q));
      const yawQ = new THREE.Quaternion().setFromAxisAngle(UP, foot.yaw);
      this.setWorld(`foot_${s}`, yawQ.clone().multiply(new THREE.Quaternion().setFromAxisAngle(v(1, 0, 0), foot.pitch)).multiply(R[`foot_${s}`].q));
      this.setWorld(`ball_${s}`, yawQ.clone().multiply(R[`ball_${s}`].q));
    }

    // eyes turn in the head: rest(head)^-1 * gaze * rest(eye)
    const gaze = Qe(b.face.gaze[1], b.face.gaze[0], 0);
    for (const e of this.flex.eyes) e.quaternion.copy(R.head.q.clone().invert().multiply(gaze).multiply(R[e.name].q));
    for (const [n, w] of Object.entries(morphs)) this.flex.setMorph(n, w);
    this.root.updateMatrixWorld(true);
  }

  /** Upper arm, forearm and hand world rotations for bones pointing along d1 / d2, the hand turned toward `te` (wrist to elbow). */
  private armQuats(s: 'l' | 'r', d1: THREE.Vector3, d2: THREE.Vector3, te: THREE.Vector3, hand: HandSpec, axis: THREE.Vector3) {
    const R = this.rest;
    const A = this.armRest[s];
    const anti = hand.pole.clone().negate();
    const upperQ = frameMap(A.upper, A.foldU, d1, fold(d1, d2, anti)).multiply(R[`upperarm_${s}`].q);
    let lowerQ = frameMap(A.lower, A.foldL, d2, fold(d2, d1.clone().negate(), anti)).multiply(R[`lowerarm_${s}`].q);
    // hand: its own frame from the kit; half of any twist goes into the forearm
    const natural = lowerQ.clone().multiply(R[`lowerarm_${s}`].q.clone().invert()).multiply(R[`hand_${s}`].q);
    const handQ = this.handTarget(s, te, axis, hand, natural);
    const rel = handQ.clone().multiply(natural.clone().invert());
    const axisPart = v(rel.x, rel.y, rel.z).projectOnVector(d2);
    const twist = new THREE.Quaternion(axisPart.x, axisPart.y, axisPart.z, rel.w).normalize();
    lowerQ = new THREE.Quaternion().slerp(twist, 0.5).multiply(lowerQ);
    return { upperQ, lowerQ, handQ };
  }

  /** His own arm bent so the palm socket lands on hand.at: shoulder joint from the bones posed so far, elbow toward the pole. */
  private reachArm(s: 'l' | 'r', hand: HandSpec, kd1: THREE.Vector3, kd2: THREE.Vector3, kte: THREE.Vector3, axis: THREE.Vector3) {
    this.root.updateMatrixWorld(true);
    const S = this.bones[`upperarm_${s}`].getWorldPosition(v());
    const g = this.armGeo[s];
    let d1 = kd1.clone();
    let d2 = kd2.clone();
    let te = kte.clone();
    for (let i = 0; i < 3; i++) {
      const { handQ } = this.armQuats(s, d1, d2, te, hand, axis);
      const wrist = (hand.goal ?? hand.at).clone().sub(g.sock.clone().applyQuaternion(handQ));
      const { mid, end } = twoBone(S, wrist, g.upper, g.lower, hand.pole);
      d1 = mid.clone().sub(S).normalize();
      d2 = end.clone().sub(mid).normalize();
      te = mid.clone().sub(end).normalize();
    }
    return { d1, d2, te };
  }

  /** The hand's world rotation: toward the elbow and out of the palm as the kit has them (the grip's sign is the one that twists the wrist least). */
  private handTarget(s: 'l' | 'r', toElbow: THREE.Vector3, axisIn: THREE.Vector3, hand: HandSpec, natural: THREE.Quaternion) {
    const A = this.armRest[s];
    const R = this.rest[`hand_${s}`].q;
    if (hand.palm) {
      const palm = hand.palm.clone().normalize();
      return frameMap(A.palm, A.toElbow, palm, toElbow).multiply(R);
    }
    const axis = axisIn.clone().normalize();
    const y = toElbow.clone().addScaledVector(axis, -toElbow.dot(axis)).normalize();
    const across = new THREE.Vector3().crossVectors(axis, y);
    const options = [across, across.clone().negate()].map((palm) => frameMap(A.toElbow, A.palm, toElbow, palm).multiply(R));
    return Math.abs(options[0].dot(natural)) >= Math.abs(options[1].dot(natural)) ? options[0] : options[1];
  }

  /** The kit's pose with this skeleton's joints, so props, chalk and sparkles find his real hands. */
  read(p: Pose): Pose {
    const at = (n: string) => this.bones[n].getWorldPosition(v());
    const side = (s: 'l' | 'r', k: Side, sock: THREE.Object3D): Side => ({
      ...k,
      shoulder: at(`upperarm_${s}`),
      elbow: at(`lowerarm_${s}`),
      grip: sock.getWorldPosition(v()),
      axis: v(1, 0, 0).applyQuaternion(sock.getWorldQuaternion(new THREE.Quaternion())),
      hip: at(`thigh_${s}`),
      knee: at(`calf_${s}`),
      ankle: at(`foot_${s}`),
    });
    return { ...p, pelvis: at('pelvis'), L: side('l', p.L, this.flex.sockets.handL), R: side('r', p.R, this.flex.sockets.handR) };
  }

  /** the head bone (hats and shades sit on it): its local +y runs up through the skull */
  headSocket(): Socket {
    return { pos: this.flex.head.getWorldPosition(v()), q: this.flex.head.getWorldQuaternion(new THREE.Quaternion()) };
  }

  sockets(): { L: Socket; R: Socket } {
    const s = (o: THREE.Object3D) => ({ pos: o.getWorldPosition(v()), q: o.getWorldQuaternion(new THREE.Quaternion()) });
    return { L: s(this.flex.sockets.handL), R: s(this.flex.sockets.handR) };
  }
}

let loading: Promise<BlenderRig> | null = null;
/** One copy of the model per page; the clips wait for it before drawing. */
export const loadBlenderRig = (url: string) => (loading ??= loadFlexander(url).then((f) => new BlenderRig(f)));
/** Another, separate copy of the model, for clips with more than one Flexander. */
export const loadExtraRig = (url: string) => loadFlexander(url).then((f) => new BlenderRig(f));
