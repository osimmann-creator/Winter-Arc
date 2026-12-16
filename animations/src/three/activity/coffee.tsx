import React, { useMemo } from 'react';
import * as THREE from 'three';
import { RigView } from '../blender/rig';
import { E, Key, clamp, lerp, rng, seg } from '../kit/math';
import { ARMS, ArmPose, blendArm, v } from '../kit/moves';
import { faceTimeline, makeRemap } from '../kit/rig';
import { CastView, ClipDef, Shot } from '../kit/stage';
import { Box, Confetti, Cyl, Sign, camDef, fxHits } from '../jokes/kit';
import { Puff, Puffs, geo, once, plain } from '../jokes/look';
import { Street } from './pigeon';
import { makeRunner } from './runner';

// run-10-3d · Coffee Run. A city sidewalk in the morning. He jogs up to a
// coffee cart, the vendor holds out a cup, one espresso? (16), SNATCH! (22),
// one sip... (29), ZING!! (36): his eyes pop, he shudders, and he turbo
// sprints off, ZOOOM! (42), the wind taking the vendor's hat. SKRRT! (74), and
// he raises the cup to us in a toast (82), a wink. Card 96. Same beats, words
// and footsteps as the cartoon run-10.

const ARRIVE = 14;
const GRAB = 22;
const SIP0 = 27;
const ZING = 36;
const BOOST = 40;
const SKID = 74;
const POSE = 82;
const CARD = 96;

const BLUE = '#5C7CF0';
const BLUE_D = '#3550B8';

const FALLS = [6.5, 12.6, 18.6, 24.5, 30.3, 35.8, 41.3, 45.0, 48.1, 51.2, 54.3, 57.4, 60.5, 63.6, 66.7, 69.8, 72.9, 77.0];
const SPEED: Key[] = [
  [0, 0.12], [ARRIVE - 2, 0.1], [ARRIVE + 2, 0.004, E.out], [BOOST - 1, 0.004], [BOOST + 3, 0.36, E.in], [SKID - 4, 0.34], [SKID + 6, 0.03, E.out], [SKID + 10, 0, E.out],
];
const Z0 = -6;

/** his left hand out to the cup the vendor holds over the counter */
const REACH: ArmPose = { at: [0.7, 0.5, 0.26], axis: [1, 0, 0.3], pole: [1, -0.6, -0.4], shape: 'grip', palm: [1, 0, 0] };
/** the cup held upright in front of his chest */
const HOLD: ArmPose = { at: [0.22, 0.42, 0.4], axis: [0, 1, 0], pole: [1, -0.6, 0], shape: 'grip', palm: [-1, 0, 0] };
/** the cup up at his lips */
const SIP: ArmPose = { at: [0.08, 0.66, 0.3], axis: [0, 1, 0], pole: [1, -0.5, -0.2], shape: 'grip', palm: [-1, 0, 0] };
/** the toast: cup raised high */
const TOAST: ArmPose = { at: [0.34, 1.1, 0.24], axis: [0, 1, 0], pole: [1, -0.3, -0.2], shape: 'grip', palm: [-1, 0, 0] };

const face = faceTimeline(
  [[0, 'smile'], [ARRIVE, 'happy'], [GRAB - 2, 'grin'], [SIP0 + 1, 'kiss'], [ZING - 1, 'pop'], [BOOST + 2, 'strain'], [SKID - 1, 'grit'], [POSE - 1, 'grin'], [110, 'cocky']],
  { blinks: [10, 66, 114, 128], wink: { t: 99, side: 'L' } },
);

const sipK = (t: number) => E.inOut(seg(t, SIP0, SIP0 + 4)) * (1 - E.inOut(seg(t, ZING - 3, ZING)));

const runner = makeRunner({
  falls: FALLS,
  speed: SPEED,
  from: [0, Z0],
  skid: SKID,
  squash: POSE - 2,
  up: POSE,
  end: { L: TOAST, R: ARMS.flex },
  face,
  hook: (t, p) => {
    // eyes on the cart as he comes up to it
    const look = E.inOut(seg(t, ARRIVE - 4, ARRIVE)) * (1 - E.inOut(seg(t, GRAB + 1, GRAB + 4)));
    if (look > 0.001) {
      p.head = [p.head[0] + 0.05 * look, p.head[1] + 0.55 * look, p.head[2]];
      p.face.gaze = [lerp(p.face.gaze[0], 0.45, look), p.face.gaze[1]];
    }
    // the left arm: reach, snatch, sip, then hold it steady
    if (t >= GRAB - 6 && t < POSE) {
      const reach = E.inOut(seg(t, GRAB - 6, GRAB - 1)) * (1 - E.inOut(seg(t, GRAB, GRAB + 4)));
      const hold = E.inOut(seg(t, GRAB, GRAB + 4)) * (1 - E.inOut(seg(t, POSE - 4, POSE - 1)));
      let arm = p.armL;
      if (hold > 0.001) arm = blendArm(arm, blendArm(HOLD, SIP, sipK(t)), hold);
      if (reach > 0.001) arm = blendArm(arm, REACH, reach);
      p.armL = arm;
    }
    // the sip: head back a touch
    const s = sipK(t);
    if (s > 0.001) {
      p.head = [p.head[0] - 0.14 * s, p.head[1] + 0.1 * s, p.head[2]];
      p.face.gaze = [p.face.gaze[0], lerp(p.face.gaze[1], -0.2, s)];
    }
    // ZING: a full-body shudder
    const z = seg(t, ZING, ZING + 1) * (1 - seg(t, BOOST - 1, BOOST + 2));
    if (z > 0.001) {
      p.head = [p.head[0] - 0.1 * z, p.head[1] + 0.12 * z * Math.sin(t * 3.3), p.head[2] + 0.1 * z * Math.sin(t * 2.7)];
      p.torso = [p.torso[0] - 0.08 * z, p.torso[1] + 0.06 * z * Math.sin(t * 3.1), p.torso[2]];
      p.pelvis = p.pelvis.clone().add(v(0.03 * z * Math.sin(t * 3.7), 0.02 * z, 0));
      p.shrug = lerp(p.shrug, 0.7, z);
    }
    return p;
  },
});
const { zAt } = runner;
const STOP_Z = zAt(98);

// ---------------------------------------------------------------- the cart and the vendor
const CART_X = 1.0;
const CART_Z = zAt(GRAB) + 0.15;
const VH = v(CART_X + 0.62 - 0.695, 1.22, CART_Z + 0.22); // the cup in the vendor's hand

const Cup: React.FC<{ f: number; steam?: number }> = ({ f, steam = 1 }) => (
  <group>
    <mesh position={[0, 0.075, 0]} material={plain('#FBF7EF', { roughness: 0.6 })} castShadow geometry={geo('cf-cup', () => new THREE.CylinderGeometry(0.046, 0.034, 0.15, 20))} />
    <mesh position={[0, 0.072, 0]} material={plain('#A8693C', { roughness: 0.85 })} geometry={geo('cf-sleeve', () => new THREE.CylinderGeometry(0.0445, 0.04, 0.055, 20))} />
    <mesh position={[0, 0.155, 0]} material={plain('#2E7A52', { roughness: 0.5 })} geometry={geo('cf-lid', () => new THREE.CylinderGeometry(0.046, 0.05, 0.018, 20))} />
    <mesh position={[0, 0.168, 0]} material={plain('#2E7A52', { roughness: 0.5 })} geometry={geo('cf-lidTop', () => new THREE.CylinderGeometry(0.036, 0.046, 0.012, 20))} />
    {steam > 0.01 &&
      [0, 1, 2, 3].map((i) => {
        const u = (f * 0.035 + i / 4) % 1;
        const o = Math.round(4 * steam * Math.sin(Math.PI * u)) / 4;
        if (o <= 0) return null;
        const m = once(`cf-steam${o}`, () => new THREE.MeshBasicMaterial({ color: '#FFFFFF', transparent: true, opacity: 0.35 * o, depthWrite: false }));
        return <mesh key={i} position={[0.02 * Math.sin(f * 0.2 + i * 2), 0.2 + 0.3 * u, 0]} scale={0.02 + 0.045 * u} material={m} geometry={geo('cf-steamBall', () => new THREE.SphereGeometry(1, 10, 8))} />;
      })}
  </group>
);

const Vendor: React.FC<{ f: number }> = ({ f }) => {
  const skin = plain('#E8B48A', { roughness: 0.6 });
  const ink = plain('#17151C', { roughness: 0.3 });
  const brown = plain('#5A3A26', { roughness: 0.7 });
  const holding = f < GRAB;
  // arm out with the cup, then a big wave goodbye
  const wave = seg(f, GRAB + 2, GRAB + 6);
  const armRot = holding ? -1.45 : lerp(-1.45, -2.7 + 0.35 * Math.sin(f * 0.8), wave);
  const blown = seg(f, BOOST + 1, BOOST + 4);
  const hatU = seg(f, BOOST + 1, BOOST + 34);
  return (
    <group position={[CART_X + 0.62, 0, CART_Z]} rotation={[0, -Math.PI / 2 - 0.25 * blown * (1 - seg(f, BOOST + 10, BOOST + 22)), 0]}>
      <mesh position={[0, 1.05, 0]} material={plain('#2E7A52', { roughness: 0.7 })} castShadow geometry={geo('cf-vBody', () => new THREE.CapsuleGeometry(0.24, 0.5, 8, 18))} />
      <mesh position={[0, 1.08, 0.12]} material={plain('#F4EEDF', { roughness: 0.8 })} geometry={geo('cf-apron', () => new THREE.SphereGeometry(0.2, 16, 12))} scale={[0.9, 1.3, 0.55]} />
      <group position={[0, 1.66, 0]}>
        <mesh material={skin} castShadow geometry={geo('cf-vHead', () => new THREE.SphereGeometry(0.17, 24, 18))} />
        {[-1, 1].map((s) => (
          <group key={s}>
            <mesh position={[s * 0.06, 0.035, 0.15]} material={ink} geometry={geo('cf-vEye', () => new THREE.SphereGeometry(0.02, 10, 8))} scale={[1, 1.3 + 0.5 * blown, 1]} />
            <mesh position={[s * 0.055, -0.05, 0.155]} rotation={[0, 0, s * 0.35]} material={brown} geometry={geo('cf-stache', () => new THREE.SphereGeometry(0.05, 12, 8))} scale={[1.2, 0.45, 0.55]} />
            <mesh position={[s * 0.065, 0.085, 0.14]} rotation={[0, 0, -s * 0.2 - s * 0.3 * blown]} material={brown} geometry={geo('cf-vBrow', () => new THREE.BoxGeometry(0.06, 0.014, 0.02))} />
          </group>
        ))}
        <mesh position={[0, -0.01, 0.17]} material={plain('#E39A7E', { roughness: 0.5 })} geometry={geo('cf-vNose', () => new THREE.SphereGeometry(0.035, 12, 10))} />
        {blown > 0.3 && <mesh position={[0, -0.1, 0.15]} material={plain('#7A2340', { roughness: 0.6 })} geometry={geo('cf-vMouth', () => new THREE.SphereGeometry(0.03, 10, 8))} scale={[1, 1.2, 0.5]} />}
        {/* his paper hat, until the wind takes it */}
        <group position={[-0.9 * hatU, 0.15 + 1.4 * Math.sin(Math.PI * Math.min(1, hatU * 1.4)) * (1 - 0.3 * hatU) - 1.2 * hatU * hatU, -2.2 * hatU]} rotation={[3 * hatU, 5 * hatU, 1.2 * hatU]}>
          <Cyl r={0.15} r2={0.17} h={0.1} c="#FBF7EF" n={20} />
          <Box p={[0, 0.01, 0]} s={[0.35, 0.04, 0.36]} c="#2E7A52" r={0.01} />
        </group>
      </group>
      {/* his arm toward the street (holding the cup), the other on the counter */}
      <group position={[0.22, 1.42, 0.02]} rotation={[0, 0, 0]}>
        <group rotation={[armRot, 0, 0]}>
          <mesh position={[0, -0.33, 0]} material={plain('#2E7A52', { roughness: 0.7 })} castShadow geometry={geo('cf-vArm', () => new THREE.CapsuleGeometry(0.055, 0.55, 6, 12))} />
          <mesh position={[0, -0.68, 0]} material={skin} geometry={geo('cf-vHand', () => new THREE.SphereGeometry(0.06, 12, 10))} />
        </group>
      </group>
      <group position={[-0.24, 1.42, 0.02]} rotation={[-0.5, 0, 0.15]}>
        <mesh position={[0, -0.25, 0]} material={plain('#2E7A52', { roughness: 0.7 })} geometry={geo('cf-vArm2', () => new THREE.CapsuleGeometry(0.055, 0.4, 6, 12))} />
      </group>
    </group>
  );
};

const Cart: React.FC<{ f: number }> = ({ f }) => {
  const cream = '#F4E9D8';
  return (
    <group position={[CART_X, 0, CART_Z]}>
      <Box p={[0, 0.62, 0]} s={[0.72, 0.84, 1.7]} c={cream} r={0.05} o={{ r: 0.6 }} />
      <Box p={[0, 0.46, 0]} s={[0.74, 0.12, 1.72]} c="#2E7A52" r={0.02} />
      <Box p={[0, 1.06, 0]} s={[0.84, 0.05, 1.82]} c="#7A4E2C" r={0.02} o={{ r: 0.5 }} />
      {[-0.62, 0.62].map((z) => (
        <group key={z} position={[-0.38, 0.2, z]} rotation={[0, 0, Math.PI / 2]}>
          <Cyl r={0.2} h={0.08} c="#2B2A3A" n={20} />
          <Cyl r={0.09} h={0.09} c="#D8D8E0" n={8} />
        </group>
      ))}
      {/* the signs on the street side and the front */}
      <group position={[-0.37, 0.7, 0]} rotation={[0, -Math.PI / 2, 0]}>
        <Sign w={1.3} h={0.42} text="COFFEE" bg={cream} fg="#2E7A52" depth={0} radius={10} border={null} />
      </group>
      <group position={[0, 0.7, 0.86]}>
        <Sign w={0.6} h={0.36} text="☕" bg={cream} fg="#2E7A52" depth={0} radius={10} border={null} />
      </group>
      {/* espresso machine and two cups on the counter */}
      <Box p={[0.12, 1.26, -0.45]} s={[0.34, 0.36, 0.42]} c="#C9CBD4" r={0.04} o={{ m: 0.8, r: 0.25 }} />
      <Box p={[0.12, 1.47, -0.45]} s={[0.3, 0.06, 0.38]} c="#2B2A3A" r={0.02} />
      {[0.25, 0.45].map((z, i) => (
        <group key={z} position={[-0.15, 1.085, z]} scale={0.8}>
          <Cup f={f + i * 13} steam={0.6} />
        </group>
      ))}
      {/* the umbrella */}
      <Cyl p={[0.2, 1.75, 0]} r={0.025} h={1.4} c="#D8D8E0" o={{ m: 0.7, r: 0.3 }} />
      <mesh position={[0.2, 2.55, 0]} material={plain('#2E7A52', { roughness: 0.6 })} castShadow geometry={geo('cf-umb', () => new THREE.ConeGeometry(1.15, 0.42, 8, 1, true))} />
      <mesh position={[0.2, 2.549, 0]} rotation={[0, Math.PI / 8, 0]} material={plain('#FBF7EF', { roughness: 0.6, side: THREE.DoubleSide })} geometry={geo('cf-umb2', () => new THREE.ConeGeometry(1.152, 0.42, 8, 1, true, 0, Math.PI / 4))} />
      <mesh position={[0.2, 2.549, 0]} rotation={[0, Math.PI / 8 + Math.PI / 2, 0]} material={plain('#FBF7EF', { roughness: 0.6, side: THREE.DoubleSide })} geometry={geo('cf-umb2', () => new THREE.ConeGeometry(1.152, 0.42, 8, 1, true, 0, Math.PI / 4))} />
      <mesh position={[0.2, 2.549, 0]} rotation={[0, Math.PI / 8 + Math.PI, 0]} material={plain('#FBF7EF', { roughness: 0.6, side: THREE.DoubleSide })} geometry={geo('cf-umb2', () => new THREE.ConeGeometry(1.152, 0.42, 8, 1, true, 0, Math.PI / 4))} />
      <mesh position={[0.2, 2.549, 0]} rotation={[0, Math.PI / 8 + Math.PI * 1.5, 0]} material={plain('#FBF7EF', { roughness: 0.6, side: THREE.DoubleSide })} geometry={geo('cf-umb2', () => new THREE.ConeGeometry(1.152, 0.42, 8, 1, true, 0, Math.PI / 4))} />
      <mesh position={[0.2, 2.8, 0]} material={plain('#2E7A52', { roughness: 0.5 })} geometry={geo('cf-umbTop', () => new THREE.SphereGeometry(0.05, 10, 8))} />
    </group>
  );
};

/** the café behind the cart, on the building line */
const Cafe: React.FC = () => (
  <group position={[5.25, 0, CART_Z + 1]}>
    <Box p={[0, 2.85, 0]} s={[0.9, 0.08, 4.2]} c="#2E7A52" r={0.02} rot={[0, 0, -0.35]} />
    {Array.from({ length: 7 }).map((_, i) => (
      <Box key={i} p={[-0.02, 2.86, -1.8 + i * 0.6]} s={[0.9, 0.085, 0.3]} c="#FBF7EF" r={0.01} rot={[0, 0, -0.35]} />
    ))}
    <group position={[-0.06, 3.5, 0]} rotation={[0, -Math.PI / 2, 0]}>
      <Sign w={2.6} h={0.6} text="CAFÉ" bg="#2E7A52" fg="#FBF7EF" depth={0} radius={12} />
    </group>
    <Box p={[-0.04, 1.3, 0]} s={[0.06, 2.0, 3.0]} c="#3A4A5A" r={0.02} o={{ m: 0.4, r: 0.15 }} />
  </group>
);

const Streaks: React.FC<{ f: number }> = ({ f }) => {
  const list = useMemo(() => {
    const r = rng(43);
    return Array.from({ length: 24 }, () => ({ x: (r() < 0.5 ? -1 : 1) * (0.45 + r() * 1.2), y: 0.3 + r() * 1.7, o: r() * 4, len: 0.5 + r() * 0.7 }));
  }, []);
  const k = seg(f, BOOST, BOOST + 4) * (1 - seg(f, SKID - 4, SKID + 2));
  if (k <= 0) return null;
  const z = zAt(f);
  const m = once('cf-streak', () => new THREE.MeshBasicMaterial({ color: '#FFF6E0', transparent: true, opacity: 0.45, depthWrite: false, blending: THREE.AdditiveBlending }));
  return (
    <>
      {list.map((s, i) => {
        const p = (s.o + f * 0.55) % 4;
        const a = Math.sin((Math.PI * p) / 4) * k;
        return <mesh key={i} position={[s.x, s.y, z + 2.2 - p * 1.4]} material={m} scale={[0.012 * a + 0.0001, 0.012 * a + 0.0001, s.len]} geometry={geo('cf-streakGeo', () => new THREE.BoxGeometry(1, 1, 1))} />;
      })}
    </>
  );
};

const DUST: Puff[] = (() => {
  const out: Puff[] = [];
  out.push({ at: v(0, 0.05, zAt(BOOST) - 0.2), f0: BOOST + 1, dir: v(0, 0.3, -1), life: 26, size: 0.18, grow: 2.4, alpha: 0.4, n: 7, rise: 0.12, seed: 3 });
  for (let f0 = SKID; f0 <= SKID + 8; f0 += 1.5) {
    const z = zAt(f0);
    const fade = 1 - seg(f0, SKID + 2, SKID + 8);
    out.push({ at: v(0.16, 0.06, z + 0.4), f0, dir: v(0.5, 0.35, -0.9), life: 28, size: 0.2, grow: 2.2, alpha: 0.28 * fade + 0.05, n: 5, rise: 0.15, seed: Math.round(f0 * 3) });
    out.push({ at: v(-0.15, 0.06, z - 0.2), f0: f0 + 0.7, dir: v(-0.5, 0.3, -0.8), life: 24, size: 0.16, grow: 2.0, alpha: 0.22 * fade + 0.04, n: 4, rise: 0.12, seed: Math.round(f0 * 7) });
  }
  return out;
})();

type Props = { f: number };
const CoffeeProps: React.FC<{ shot: Shot; props: Props; rig?: RigView; cast?: CastView[] }> = ({ props: { f }, rig }) => {
  const hand = rig?.sockets.L?.pos;
  // the cup: in the vendor's hand, snatched into his, then wherever his left hand goes
  let at = VH.clone();
  if (hand && f >= GRAB - 1) at = VH.clone().lerp(hand.clone().add(v(0, -0.02, 0.02)), E.inOut(seg(f, GRAB - 1, GRAB + 1)));
  const s = sipK(f);
  const lean = f > BOOST && f < SKID ? -0.25 : 0;
  return (
    <>
      <Cart f={f} />
      <Vendor f={f} />
      <Cafe />
      <group position={at} rotation={[-1.1 * s + lean, 0, 0.55 * s]} scale={1.3}>
        <Cup f={f} steam={1 - s} />
      </group>
      <Streaks f={f} />
      <Puffs f={f} puffs={DUST} tint={[0.86, 0.86, 0.88]} />
      {f >= CARD - 2 && <Confetti f={f} f0={CARD - 2} at={[0, 3.4, STOP_Z - 0.4]} n={80} spread={2.2} up={1.2} seed={11} />}
    </>
  );
};

const TZ: [number, number][] = [0, 8, 14, 22, 30, 36, 40, 46, 54, 62, 70, 76, 84, 100, 135].map((f) => [f, zAt(f)]);

export const coffee: ClipDef<Props> = {
  id: 'run-10-3d',
  set: 'custom',
  Set: Street,
  envAt: [0, 1.4, 2],
  remap: makeRemap(),
  character: 'blender',
  camera: camDef(
    {
      az: [[0, -14], [ARRIVE, -17], [GRAB + 2, -16], [SIP0, -12], [ZING, -10], [BOOST + 6, -6], [SKID, 10], [135, 18]],
      y: [[0, 1.6], [ARRIVE, 1.7], [SIP0 + 2, 1.75], [BOOST + 4, 1.6], [SKID, 1.6], [135, 1.75]],
      dist: [[0, 6.0], [ARRIVE, 6.6], [GRAB + 2, 6.3], [SIP0 + 3, 3.7], [ZING + 2, 3.5], [BOOST, 4.2], [BOOST + 8, 6.4], [SKID, 5.8], [POSE + 4, 4.9], [135, 5.3]],
      ty: [[0, 1.15], [ARRIVE, 1.2], [SIP0 + 3, 1.5], [ZING + 2, 1.5], [BOOST + 6, 1.15], [SKID, 1.15], [POSE + 4, 1.3], [135, 1.35]],
      tx: [[0, 0.35], [ARRIVE, 0.75], [GRAB + 2, 0.65], [SIP0 + 3, 0.12], [BOOST + 6, 0], [135, 0]],
      tz: TZ,
      fov: [[0, 38], [135, 38]],
    },
    [[ZING, 0.35], [BOOST + 1, 0.25], [POSE, 0.25]],
    [ZING, POSE],
  ),
  state: (shot: Shot) => ({ body: runner.body(shot), props: { f: shot.f } }),
  Props: CoffeeProps as React.FC<{ shot: Shot; props: Props; rig?: RigView; cast?: CastView[] }>,
  words: [
    { f: ARRIVE + 2, text: 'one espresso?', x: 800, y: 640, size: 80, rot: 6, dur: 7 },
    { f: GRAB, text: 'SNATCH!', x: 760, y: 560, size: 120, rot: 8, color: '#FFD064', dur: 12 },
    { f: SIP0 + 2, text: 'sip...', x: 290, y: 760, size: 90, rot: -8, dur: 8 },
    { f: ZING, text: 'ZING!!', x: 540, y: 470, size: 170, rot: -6, color: '#FFD064', dur: 9 },
    { f: BOOST + 4, text: 'ZOOOM!', x: 300, y: 1180, size: 150, rot: -8, dur: 16 },
    { f: SKID, text: 'SKRRT!', x: 800, y: 1300, size: 120, rot: 10, dur: 14 },
  ],
  shorts: true,
  cardLift: 0.12,
  card: { kind: 'ribbon', title: 'COFFEE RUN', start: CARD, color: BLUE, dark: BLUE_D, pts: '+1.5' },
  fx: fxHits([[ZING, 0.35], [BOOST + 1, 0.25], [POSE, 0.25]], { bloom: 0.6 }),
};

void clamp;
