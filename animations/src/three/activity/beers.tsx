import React from 'react';
import * as THREE from 'three';
import { RigView } from '../blender/rig';
import { E, clamp, rng, seg } from '../kit/math';
import { ARMS, ArmPose, armTrack, v } from '../kit/moves';
import { BodySpec, Pose, faceTimeline, lookAt, makeRemap } from '../kit/rig';
import { CastView, ClipDef, Shot } from '../kit/stage';
import { Box, Confetti, Cyl, bodyOf, camDef, fxHits, pelvisY, stance } from '../jokes/kit';
import { Halo, Puff, Puffs, Slab, brick, geo, glow, neonTex, once, planks, plain, surface } from '../jokes/look';
import { OnHead } from '../jokes/wear';

// beers-1-3d · Cheers Fellas. A brick-walled pub after hours: bottles glowing
// on the back bar, pendant lamps, THE FELLAS in pink neon. He's behind the bar
// with a full mug; three of the fellas' arms swing in from off camera with
// theirs (14-26), he raises his and CLINK, CHEERS! (30), foam flying. Then he
// chugs the whole thing, GLUG GLUG GLUG (44-74), slams back up with a foam
// moustache and a flex, AHHH! (78). Card 88, a wink (116). Same beats as the
// cartoon beers-1.

const RAISE = 22;
const CLINK = 30;
const CHUG0 = 44;
const DRAIN0 = 50;
const DRAIN1 = 72;
const AHH = 78;
const CARD = 88;
const WINK = 116;

const GOLD = '#E39A2E';
const GOLD_D = '#A8661A';
const Z = -0.2;
const BAR_Z = 0.42;
const BAR_H = 1.06;

// ---------------------------------------------------------------- him
const HOLD: ArmPose = { at: [0.24, 0.3, 0.44], axis: [0, 1, 0], pole: [1, -0.6, -0.1], shape: 'fist' };
const TOAST: ArmPose = { at: [0.26, 0.98, 0.36], axis: [0, 1, 0], pole: [1, -0.2, -0.4], shape: 'fist' };
const CHUG: ArmPose = { at: [0.1, 0.74, 0.4], axis: [0, 1, 0], pole: [1, -0.5, 0], shape: 'fist' };
const DOWN: ArmPose = { at: [0.42, 0.2, 0.4], axis: [0, 1, 0], pole: [1, -0.5, -0.2], shape: 'fist' };
const armR = armTrack([[0, HOLD], [RAISE - 6, HOLD, 1], [RAISE, TOAST, 6], [CLINK + 8, TOAST, 1], [CHUG0, CHUG, 6], [DRAIN1 + 2, CHUG, 1], [AHH - 1, DOWN, 4]]);
const armL = armTrack([[0, ARMS.hips], [AHH - 2, ARMS.hips, 1], [AHH, ARMS.flexBig, 3], [CARD + 4, ARMS.flex, 8], [CARD + 26, ARMS.hips, 10]]);
const face = faceTimeline(
  [[0, 'smile'], [12, 'cocky'], [RAISE, 'grin'], [CLINK + 10, 'smile'], [CHUG0, 'kiss'], [AHH, 'wow'], [AHH + 8, 'happy'], [CARD + 6, 'grin'], [CARD + 20, 'cocky']],
  { blinks: [10, 38, 100, 128], wink: { t: WINK, side: 'R' } },
);

const tiltAt = (t: number) => {
  // the mug's lean back toward his face: toast (a little), chug (bottoms up as it drains)
  const toast = 0.12 * E.inOut(seg(t, RAISE - 2, CLINK)) * (1 - seg(t, CLINK + 6, CHUG0));
  const sip = E.inOut(seg(t, CHUG0, CHUG0 + 6));
  const drain = E.inOut(seg(t, DRAIN0 - 2, DRAIN1));
  const back = 1 - E.out(seg(t, DRAIN1 + 2, AHH));
  return toast + (1.35 * sip + 0.65 * drain) * back;
};

const him = (t: number, camAz: number): BodySpec => {
  const look = lookAt(camAz, 1);
  const fc = face(t);
  const chug = E.inOut(seg(t, CHUG0 - 2, CHUG0 + 6)) * (1 - E.out(seg(t, DRAIN1 + 2, AHH)));
  const drain = E.inOut(seg(t, DRAIN0, DRAIN1));
  const toast = E.inOut(seg(t, RAISE - 4, RAISE + 4)) * (1 - seg(t, CLINK + 8, CHUG0));
  const ahh = E.back(seg(t, AHH - 1, AHH + 5));
  const gulp = t > DRAIN0 && t < DRAIN1 ? Math.sin((t - DRAIN0) / 1.6) : 0;
  const jolt = t >= CLINK ? Math.exp(-(t - CLINK) / 3) * Math.sin((t - CLINK) * 1.6) : 0;
  fc.gaze = [clamp(-look.yaw * 0.4, -0.4, 0.4), 0.25 * toast];
  return bodyOf({
    pelvis: v(0, pelvisY(0.99) - 0.025 * ahh * (1 - seg(t, AHH + 6, AHH + 14)), Z),
    torso: [0.04 - 0.08 * toast - 0.1 * chug - 0.06 * drain + 0.08 * ahh * (1 - seg(t, AHH + 6, CARD)), 0.04 * Math.sin(t / 18) - 0.08 * chug, 0.02 * jolt],
    armL: armL(t),
    armR: armR(t),
    feet: stance(0, Z, 0, 0.21),
    head: [0.03 - 0.22 * toast - 0.3 * chug - 0.22 * drain + 0.025 * gulp + 0.12 * ahh * (1 - seg(t, AHH + 4, AHH + 12)), look.yaw * (1 - chug) - 0.12 * chug, 0.05 * jolt],
    face: fc,
    shrug: 0.12 + 0.18 * toast + 0.12 * ahh,
  });
};

// ---------------------------------------------------------------- the mug
const amber = () => once('bfBeer', () => new THREE.MeshPhysicalMaterial({ color: '#F2A23A', roughness: 0.15, clearcoat: 1, transparent: true, opacity: 0.9, emissive: '#7A3C04', emissiveIntensity: 0.55 }));
const foamM = () => once('bfFoam', () => new THREE.MeshStandardMaterial({ color: '#FFF8EC', roughness: 0.85, emissive: '#3A3022', emissiveIntensity: 0.3 }));
const glassM = () => once('bfGlass', () => new THREE.MeshPhysicalMaterial({ color: '#FFFFFF', roughness: 0.05, transparent: true, opacity: 0.24, clearcoat: 1, side: THREE.DoubleSide, depthWrite: false, envMapIntensity: 1.8 }));
const MH = 0.17;
const MR = 0.058;
/** a pint mug: its handle at the origin, the glass to +x, standing along +y */
const Mug: React.FC<{ level: number }> = ({ level }) => {
  const h = (MH - 0.03) * clamp(level);
  const bumps = geo('bfBump', () => new THREE.SphereGeometry(1, 10, 8));
  return (
    <group>
      <group position={[0.026 + MR, 0, 0]}>
        {/* the beer, then the foam on it */}
        {level > 0.02 && (
          <mesh position={[0, -MH / 2 + 0.016 + h / 2, 0]} material={amber()}>
            <cylinderGeometry args={[MR - 0.007, MR - 0.009, h, 28]} />
          </mesh>
        )}
        {level > 0.08 && (
          <group position={[0, -MH / 2 + 0.016 + h, 0]}>
            <mesh position={[0, 0.012, 0]} material={foamM()}>
              <cylinderGeometry args={[MR - 0.004, MR - 0.006, 0.028, 28]} />
            </mesh>
            {[0, 1, 2, 3, 4, 5].map((i) => {
              const a = i * 1.1;
              return <mesh key={i} position={[Math.cos(a) * 0.03, 0.026, Math.sin(a) * 0.03]} scale={[0.024, 0.014, 0.024]} geometry={bumps} material={foamM()} />;
            })}
          </group>
        )}
        {/* the glass: thick bottom, open top, dimples suggested by the clearcoat */}
        <mesh position={[0, -MH / 2 + 0.008, 0]} material={glassM()}>
          <cylinderGeometry args={[MR, MR, 0.016, 28]} />
        </mesh>
        <mesh material={glassM()} renderOrder={3}>
          <cylinderGeometry args={[MR, MR - 0.002, MH, 28, 1, true]} />
        </mesh>
        <mesh position={[0, MH / 2, 0]} rotation={[Math.PI / 2, 0, 0]} material={glassM()}>
          <torusGeometry args={[MR, 0.004, 6, 28]} />
        </mesh>
      </group>
      {/* handle */}
      <mesh position={[0.026, 0, 0]} rotation={[0, 0, Math.PI / 2]} material={glassM()}>
        <torusGeometry args={[0.05, 0.011, 8, 18, Math.PI]} />
      </mesh>
    </group>
  );
};
/** turn a mug so its glass points along `side` (horizontal), standing up, leaning back by `tilt` about the side axis */
const mugQ = (side: THREE.Vector3, tilt = 0) => {
  const x = v(side.x, 0, side.z).normalize();
  const y = v(0, 1, 0);
  const z = x.clone().cross(y).normalize();
  const q = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z));
  return new THREE.Quaternion().setFromAxisAngle(x, -tilt).multiply(q);
};

// ---------------------------------------------------------------- the fellas: an arm each, swinging in from off camera
type Fella = { off: THREE.Vector3; at: THREE.Vector3; from: THREE.Vector3; t0: number; t1: number; sleeve: string; cuff: string; skin: string };
const FELLAS: Fella[] = [
  { off: v(-1.5, -0.95, 0.95), at: v(-0.19, -0.03, 0.06), from: v(-1.0, -0.4, 0.6), t0: 14, t1: 40, sleeve: '#D23C58', cuff: '#2F1622', skin: '#F2C7A5' },
  { off: v(1.6, -0.75, 0.7), at: v(0.2, 0.02, 0.04), from: v(1.1, -0.3, 0.4), t0: 16, t1: 42, sleeve: '#6A5BE0', cuff: '#C6DFF9', skin: '#C58C65' },
  { off: v(1.1, 1.05, -1.1), at: v(0.06, 0.13, -0.14), from: v(0.8, 0.8, -0.8), t0: 18, t1: 44, sleeve: '#4FB874', cuff: '#FFFFFF', skin: '#875C3F' },
];
const Limb: React.FC<{ a: THREE.Vector3; b: THREE.Vector3; r: number; r2?: number; m: THREE.Material }> = ({ a, b, r, r2, m }) => {
  const d = b.clone().sub(a);
  const q = new THREE.Quaternion().setFromUnitVectors(v(0, 1, 0), d.clone().normalize());
  return (
    <mesh position={a.clone().add(b).multiplyScalar(0.5)} quaternion={q} scale={[1, d.length(), 1]} material={m} castShadow geometry={geo(`bfLimb|${r}|${r2 ?? r}`, () => new THREE.CylinderGeometry(r2 ?? r, r, 1, 16))} />
  );
};
const FellaArm: React.FC<{ fe: Fella; f: number; mine: THREE.Vector3 }> = ({ fe, f, mine }) => {
  const k = E.out(seg(f, fe.t0, fe.t0 + 10)) * (1 - E.in(seg(f, fe.t1, fe.t1 + 9)));
  if (k <= 0.001) return null;
  const wob = f > CLINK ? Math.sin((f - CLINK) * 1.4) * 0.035 * Math.exp(-(f - CLINK) / 4) : 0;
  const goal = mine.clone().add(fe.at).add(v(0, wob, 0));
  const start = mine.clone().add(fe.from).add(fe.from.clone().multiplyScalar(0.8));
  const hand = start.clone().lerp(goal, k);
  const shoulder = mine.clone().add(fe.off);
  const dir = hand.clone().sub(shoulder).normalize();
  const cuff = hand.clone().sub(dir.clone().multiplyScalar(0.16));
  const wrist = hand.clone().sub(dir.clone().multiplyScalar(0.07));
  const sleeve = plain(fe.sleeve, { roughness: 0.8 });
  const skin = once(`bfSkin|${fe.skin}`, () => new THREE.MeshPhysicalMaterial({ color: fe.skin, roughness: 0.55, sheen: 0.4, sheenColor: new THREE.Color('#FFD8C0') }));
  // the mug's glass points from the fist toward the middle of the clink
  const side = mine.clone().add(v(0, 0.05, 0)).sub(hand);
  return (
    <group>
      <Limb a={shoulder} b={cuff} r={0.075} r2={0.07} m={sleeve} />
      <Limb a={cuff.clone().sub(dir.clone().multiplyScalar(0.02))} b={cuff.clone().add(dir.clone().multiplyScalar(0.03))} r={0.078} m={plain(fe.cuff, { roughness: 0.7 })} />
      <Limb a={cuff} b={wrist} r={0.043} r2={0.04} m={skin} />
      <mesh position={hand} scale={[0.05, 0.055, 0.045]} material={skin} castShadow geometry={geo('bfFist', () => new THREE.SphereGeometry(1, 16, 12))} />
      <group position={hand} quaternion={mugQ(side, 0.08 * Math.sin(f * 0.3))}>
        <Mug level={1} />
      </group>
    </group>
  );
};

const SPLASH: Puff[] = Array.from({ length: 10 }).map((_, i) => {
  const a = (i / 10) * Math.PI * 2;
  return { at: v(0, 0, 0), f0: CLINK, dir: v(Math.cos(a) * 1.4, 1.6 + 0.8 * Math.sin(i * 2.3), Math.sin(a) * 1.0), life: 18 + (i % 3) * 4, size: 0.07, grow: 0.8, alpha: 0.95, n: 5, rise: -0.4, seed: 600 + i };
});
const DROPS: Puff[] = Array.from({ length: 8 }).map((_, i) => {
  const a = (i / 8) * Math.PI * 2 + 0.3;
  return { at: v(0, 0, 0), f0: CLINK + 1, dir: v(Math.cos(a) * 1.8, 1.2 + 0.6 * Math.cos(i * 1.9), Math.sin(a) * 1.2), life: 16, size: 0.035, grow: 0.2, alpha: 1, n: 3, rise: -0.9, seed: 700 + i };
});
const shift = (ps: Puff[], at: THREE.Vector3) => ps.map((p) => ({ ...p, at: at.clone() }));

type Props = { f: number };
const BeersProps: React.FC<{ shot: Shot; pose: Pose; props: Props; rig?: RigView; cast?: CastView[] }> = ({ props: { f }, rig }) => {
  const hand = rig?.sockets.R;
  const head = rig?.head;
  const level = 1 - E.inOut(seg(f, DRAIN0, DRAIN1));
  const tilt = tiltAt(f);
  const q = mugQ(v(1, 0, 0.15), tilt);
  // the middle of his mug (where the clink happens)
  const mine = hand ? hand.pos.clone().add(v(0.026 + MR, 0.02, 0).applyQuaternion(q)) : v(-0.2, 2.0, 0.15);
  const clinkAt = mine.clone().add(v(0, MH / 2, 0));
  return (
    <>
      {hand && (
        <group position={hand.pos} quaternion={q}>
          <Mug level={level} />
        </group>
      )}
      {FELLAS.map((fe, i) => (
        <FellaArm key={i} fe={fe} f={f} mine={mine} />
      ))}
      {f >= CLINK && f < CLINK + 12 && <Halo p={clinkAt} s={0.9 * Math.sin((Math.PI * (f - CLINK)) / 12)} c="#FFD064" i={1.3} id="bf-clink" />}
      {f >= CLINK && <Puffs f={f} puffs={shift(SPLASH, clinkAt)} tint={[1.15, 1.12, 1.06]} />}
      {f >= CLINK && <Puffs f={f} puffs={shift(DROPS, clinkAt)} tint={[1.3, 0.85, 0.35]} />}
      {/* the foam moustache */}
      {f >= DRAIN1 + 4 && (
        <OnHead head={head} at={[0, -0.058, 0.118]} rot={[0.1, 0, 0]}>
          {[-0.032, -0.012, 0.012, 0.032].map((x, i) => (
            <mesh key={x} position={[x, 0.004 * (i % 2), -Math.abs(x) * 0.5]} scale={0.014 * E.back(seg(f, DRAIN1 + 4 + i, DRAIN1 + 8 + i))} material={foamM()} geometry={geo('bfBump', () => new THREE.SphereGeometry(1, 10, 8))} />
          ))}
        </OnHead>
      )}
      {f >= CARD + 2 && <Confetti f={f} f0={CARD + 2} at={[0, 3.6, Z + 0.5]} n={100} spread={2.2} up={0.9} seed={57} />}
    </>
  );
};

// ---------------------------------------------------------------- the set: the pub
const BOTTLE_C = ['#3F8A44', '#6A3A1E', '#5A4ED0', '#E8A040', '#C8304E', '#9ED0F0', '#6A4CC8', '#2E6E4A'];
const BOTTLES = (() => {
  const r = rng(31);
  const out: { x: number; y: number; h: number; rr: number; c: string }[] = [];
  [1.36, 1.78, 2.2].forEach((y) => {
    let x = -2.4;
    while (x < 2.4) {
      const rr = 0.032 + r() * 0.016;
      out.push({ x: x + rr, y, h: 0.2 + r() * 0.12, rr, c: BOTTLE_C[Math.floor(r() * BOTTLE_C.length)] });
      x += rr * 2 + 0.03 + r() * 0.06;
    }
  });
  return out;
})();
const bottleMat = (c: string) => once(`bfBottle|${c}`, () => new THREE.MeshPhysicalMaterial({ color: c, roughness: 0.12, clearcoat: 1, transparent: true, opacity: 0.88, emissive: c, emissiveIntensity: 0.35 }));

const Pendant: React.FC<{ f: number; x: number; z: number; i: number }> = ({ f, x, z, i }) => {
  const sw = Math.sin(f / 20 + i) * 0.03;
  return (
    <group position={[x, 3.4, z]} rotation={[0, 0, sw]}>
      <Cyl p={[0, -0.25, 0]} r={0.006} h={0.5} c="#111111" n={6} />
      <mesh position={[0, -0.56, 0]} material={plain('#1E4A3A', { metalness: 0.6, roughness: 0.35, side: THREE.DoubleSide })}>
        <cylinderGeometry args={[0.05, 0.2, 0.16, 24, 1, true]} />
      </mesh>
      <mesh position={[0, -0.63, 0]} scale={0.045} material={glow('#FFD58A', 3.5)} geometry={geo('bfBulb', () => new THREE.SphereGeometry(1, 12, 10))} />
      <Halo p={[0, -0.66, 0]} s={0.5} c="#FFC870" i={0.8} id="bf-pend" />
      <pointLight position={[0, -0.7, 0]} color="#FFC07A" intensity={6} distance={5} decay={2} />
    </group>
  );
};

const Set: React.FC<{ f: number }> = ({ f }) => {
  const wall = surface('bfBrick', brick({ h: 14, s: 46, l: 28, mortar: '#3A2A22', seed: 21, soot: 0.18 }), { bumpScale: 0.9, roughness: 0.9 });
  const wood = surface('bfWood', planks({ hue: 22, sat: 48, light: 22, n: 5, seed: 8, gloss: 0.6 }), { bumpScale: 0.4, roughness: 0.4 });
  const dark = surface('bfDark', planks({ hue: 18, sat: 40, light: 14, n: 9, seed: 3 }), { bumpScale: 0.5, roughness: 0.6 });
  const neonOn = f % 46 < 2 ? 0.35 : 1;
  return (
    <>
      <color attach="background" args={['#1A0E0A']} />
      <fogExp2 attach="fog" args={['#2A1610', 0.05]} />
      {/* light: warm key, pendants, neon pink spill, bottle glow */}
      <spotLight position={[-2.0, 3.4, 3.4]} target-position={[0, 1.3, Z]} angle={0.42} penumbra={0.7} color="#FFD2A8" intensity={60} distance={0} decay={2} castShadow shadow-mapSize={[2048, 2048]} shadow-bias={-0.0006} shadow-radius={3} />
      <pointLight position={[0, 2.8, -1.7]} color="#FF4FA8" intensity={10 * neonOn} distance={6} decay={2} />
      <pointLight position={[1.8, 1.6, -1.4]} color="#FFB060" intensity={6} distance={4} decay={2} />
      <pointLight position={[-1.8, 1.6, -1.4]} color="#FFB060" intensity={6} distance={4} decay={2} />
      <directionalLight position={[2, 4, -4]} color="#FF9A70" intensity={0.6} />
      <hemisphereLight args={['#8A5A40', '#1A0C08', 0.5]} />
      {/* floor, back wall, ceiling beam */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, 0]} receiveShadow material={dark}>
        <planeGeometry args={[12, 8]} />
      </mesh>
      <Slab p={[0, 2.2, -2.3]} s={[9, 4.4, 0.2]} m={wall} tile={1.4} />
      {/* back bar: shelves, a glow strip under each, the bottles */}
      {[1.36, 1.78, 2.2].map((y) => (
        <group key={y}>
          <Slab p={[0, y - 0.025, -1.98]} s={[5.2, 0.05, 0.34]} m={wood} tile={1} />
          <mesh position={[0, y - 0.055, -1.84]} material={glow('#FFB060', 2.4)}>
            <boxGeometry args={[5.1, 0.01, 0.01]} />
          </mesh>
        </group>
      ))}
      {BOTTLES.map((b, i) => (
        <group key={i} position={[b.x, b.y, -2.02 + (i % 3) * 0.05]}>
          <mesh position={[0, b.h * 0.36, 0]} material={bottleMat(b.c)}>
            <cylinderGeometry args={[b.rr, b.rr, b.h * 0.72, 16]} />
          </mesh>
          <mesh position={[0, b.h * 0.8, 0]} material={bottleMat(b.c)}>
            <cylinderGeometry args={[b.rr * 0.32, b.rr, b.h * 0.18, 12]} />
          </mesh>
          <mesh position={[0, b.h * 0.95, 0]} material={bottleMat(b.c)}>
            <cylinderGeometry args={[b.rr * 0.3, b.rr * 0.3, b.h * 0.12, 8]} />
          </mesh>
          <mesh position={[0, b.h * 0.36, b.rr + 0.001]} material={plain(i % 2 ? '#F4ECD8' : '#E8D4A8', { roughness: 0.7 })}>
            <planeGeometry args={[b.rr * 1.3, b.h * 0.26]} />
          </mesh>
        </group>
      ))}
      {/* THE FELLAS in neon */}
      <group position={[0, 2.88, -2.18]}>
        <Slab p={[0, 0, -0.01]} s={[2.4, 0.86, 0.02]} m={plain('#1A0A10', { roughness: 0.5 })} />
        <mesh position={[0, 0.1, 0.01]} material={once('bfNeon1', () => new THREE.MeshBasicMaterial({ map: neonTex('THE FELLAS', '#FF5FA8', { w: 1024, h: 260, font: 'title' }), color: new THREE.Color(2.0, 1.8, 1.9), transparent: true, depthWrite: false }))} scale={[neonOn, neonOn, 1]}>
          <planeGeometry args={[2.2, 0.56]} />
        </mesh>
        <mesh position={[0, -0.28, 0.01]} material={once('bfNeon2', () => new THREE.MeshBasicMaterial({ map: neonTex('EST. WINTER ARC', '#FFE3F0', { w: 1024, h: 140, font: 'title' }), color: new THREE.Color(1.6, 1.6, 1.6), transparent: true, depthWrite: false }))}>
          <planeGeometry args={[1.5, 0.2]} />
        </mesh>
        <Halo p={[0, 0.1, 0.2]} s={2.6 * neonOn} c="#FF4FA8" i={0.35} id="bf-neon" />
      </group>
      <Pendant f={f} x={-1.15} z={0.1} i={0} />
      <Pendant f={f} x={1.15} z={0.1} i={1} />
      {/* the bar: polished top, panelled front, brass foot rail, a tap tower */}
      <group position={[0, 0, BAR_Z]}>
        <Slab p={[0, BAR_H - 0.03, 0]} s={[4.2, 0.06, 0.66]} m={wood} tile={1.2} />
        <Slab p={[0, (BAR_H - 0.06) / 2, 0.12]} s={[4.1, BAR_H - 0.06, 0.4]} m={dark} tile={1} />
        <Cyl p={[0, 0.22, 0.42]} r={0.022} h={4.2} c="#C89A48" o={{ m: 0.95, r: 0.25 }} rot={[0, 0, Math.PI / 2]} n={12} />
        <group position={[0.62, BAR_H, -0.08]}>
          <Cyl p={[0, 0.2, 0]} r={0.04} h={0.4} c="#D8DCE4" o={{ m: 1, r: 0.15 }} n={18} />
          <Cyl p={[0, 0.38, 0]} r={0.022} h={0.34} c="#D8DCE4" o={{ m: 1, r: 0.15 }} rot={[0, 0, Math.PI / 2]} n={12} />
          {[-0.13, 0, 0.13].map((x, i) => (
            <group key={x} position={[x, 0.38, 0.03]}>
              <Cyl p={[0, -0.05, 0.02]} r={0.008} h={0.07} c="#D8DCE4" o={{ m: 1, r: 0.15 }} n={8} />
              <Box p={[0, 0.07, 0]} s={[0.032, 0.14, 0.032]} c={[GOLD, '#D23C58', '#4FB874'][i]} r={0.012} o={{ r: 0.35 }} />
            </group>
          ))}
        </group>
        {/* a couple of coasters and a bowl of peanuts */}
        <Cyl p={[-0.7, BAR_H + 0.003, 0.05]} r={0.055} h={0.004} c="#E8D8B0" n={24} />
        <Cyl p={[-0.95, BAR_H + 0.03, -0.05]} r={0.09} r2={0.06} h={0.06} c="#F4F0E8" n={24} o={{ r: 0.3 }} />
      </group>
    </>
  );
};

export const cheersFellas: ClipDef<Props> = {
  id: 'beers-1-3d',
  set: 'custom',
  Set,
  envAt: [0, 1.5, 1.2],
  remap: makeRemap(),
  character: 'blender',
  camera: camDef(
    {
      az: [[0, -6], [RAISE, 0], [CLINK + 6, 0], [CHUG0, 22], [DRAIN0, 30], [DRAIN1, 32], [AHH, 6], [135, -4]],
      y: [[0, 1.6], [RAISE, 1.72], [CLINK, 1.8], [CHUG0, 1.72], [DRAIN1, 1.72], [AHH, 1.55], [CARD, 1.5], [135, 1.5]],
      dist: [[0, 3.3], [RAISE, 3.1], [CLINK, 2.8], [CLINK + 8, 3.0], [CHUG0, 2.3], [DRAIN1, 2.15], [AHH, 2.9], [CARD, 3.4], [135, 3.6]],
      ty: [[0, 1.6], [RAISE, 1.78], [CLINK, 1.9], [CLINK + 8, 1.85], [CHUG0, 1.72], [DRAIN1, 1.74], [AHH, 1.6], [CARD, 1.8], [135, 1.85]],
      tx: [[0, 0], [CLINK, -0.08], [CHUG0, -0.02], [135, 0]],
      tz: [[0, Z], [135, Z]],
      fov: [[0, 42], [135, 42]],
    },
    [[CLINK, 1.0], [AHH, 0.5]],
    [CLINK],
  ),
  state: (shot: Shot) => ({ body: him(shot.t, shot.cam.az), props: { f: shot.f } }),
  Props: BeersProps,
  words: [
    { f: CLINK, text: 'CHEERS!', x: 540, y: 520, size: 180, rot: -5, color: '#FFD064', dur: 26 },
    { f: DRAIN0, text: 'GLUG', x: 260, y: 820, size: 86, rot: -10, color: '#FFE1AD', dur: 12 },
    { f: DRAIN0 + 8, text: 'GLUG', x: 820, y: 760, size: 86, rot: 10, color: '#FFE1AD', dur: 12 },
    { f: DRAIN0 + 16, text: 'GLUG', x: 280, y: 700, size: 86, rot: -8, color: '#FFE1AD', dur: 12 },
    { f: AHH, text: 'AHHH!', x: 540, y: 1240, size: 150, rot: 4, color: '#FFFFFF', dur: 20 },
  ],
  shorts: true,
  skirtStiff: 0.9,
  cardLift: 0.12,
  card: { kind: 'ribbon', title: 'CHEERS FELLAS', start: CARD, color: GOLD, dark: GOLD_D, pts: '+1' },
  fx: fxHits([[CLINK, 0.6], [AHH, 0.3]], { bloom: 0.8 }),
};
