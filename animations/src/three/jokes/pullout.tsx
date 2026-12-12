import React from 'react';
import * as THREE from 'three';
import { RigView } from '../blender/rig';
import { E, Key, keys, noise1, seg } from '../kit/math';
import { ArmPose, blendArm } from '../kit/moves';
import { faceTimeline, makeRemap } from '../kit/rig';
import { CastView, ClipDef, Shot } from '../kit/stage';
import { ARM, Box, Cyl, Sign, bodyOf, camDef, footAt, fxHits, pelvisY, placer } from './kit';
import { FONTS, Halo, geo, metric, once, picture, planks, plain, stucco, surface } from './look';

// joke-pullout-3d · The Pull-Out. 6:00 AM at Jake's, first light through the
// curtains. The guest sleeps on the pull-out sofa bed (Zzz). BOING (20): the
// metal bar comes up through the thin mattress and bounces him. He rolls over,
// right onto the other bar: BOING! (34). Then the whole bed folds up on him
// like a taco (46, SNAP! 50), just his feet sticking out, wiggling. A review
// pops up: JAKE'S PLACE, one star out of five, "MY BACK..." (66, star 72). Card 120.

const BOING1 = 20;
const ROLL = 28;
const BOING2 = 34;
const FOLD = 46;
const SNAP = 50;
const REVIEW = 66;
const STAR = 72;
const WIGGLES = [60, 76, 92, 106];
const CARD = 120;

const PURPLE = '#7A5A8A';
const MT = 0.47; // mattress top
const BED_Z0 = -1.0;
const BED_Z1 = 0.62;
const BED_W = 1.4;
const HINGE = 0.3; // the taco folds about these two lines
const BAR = [-0.32, 0.14]; // the bars under the mattress (z)
const X0 = 0.02;
const Z0 = -0.06;
const HEAD = 0; // lying along +z, feet toward the camera

// ---------------------------------------------------------------- the guest
const belly: ArmPose = { at: [0.12, 0.08, 0.2], axis: [-1, 0.3, 0], pole: [1, -0.2, -0.5], shape: 'open', palm: [0, 0, -1] };
const flail: ArmPose = { ...ARM.wide, at: [0.55, 0.5, 0.25] };
const face = faceTimeline(
  [[0, 'breath'], [BOING1, 'pop'], [24, 'panic'], [ROLL, 'wince'], [BOING2, 'pop'], [38, 'panic'], [FOLD, 'wow'], [SNAP, 'wince']],
  { blinks: [] },
);
/** each boing: up fast, a drop, a little bounce */
const hop = (t: number, at: number, h: number) => {
  if (t < at || t > at + 14) return 0;
  const u = t - at;
  if (u < 4) return h * E.out(u / 4);
  if (u < 9) return h * (1 - E.in((u - 4) / 5));
  return h * 0.18 * Math.sin((Math.PI * (u - 9)) / 5);
};
const shift: Key[] = [[0, 0], [ROLL, 0], [BOING2, -0.08, E.inOut], [FOLD, -0.06]];
const roll: Key[] = [[0, 0], [ROLL, 0], [32, 0.32, E.inOut], [BOING2, 0.22], [42, 0.05, E.inOut], [FOLD, 0]];
const guest = (t: number) => {
  const up = hop(t, BOING1, 0.1) + hop(t, BOING2, 0.16);
  const x = X0 + keys(shift, t);
  const P = placer(x, Z0, HEAD);
  const breathe = t < BOING1 ? 0.006 * Math.sin(t * 0.35) : 0;
  const pelvis = P(0, pelvisY(MT + 0.13) + up + breathe, 0);
  // curled a little at each boing: knees up, the head and shoulders lift
  const curl = hop(t, BOING1, 1) * 0.5 + hop(t, BOING2, 1) * 0.9 / 0.2 * 0.2;
  const knees = Math.min(1, curl);
  const wig = WIGGLES.reduce((a, w) => a + (t >= w && t < w + 8 ? Math.sin((t - w) * 2.4) * (1 - (t - w) / 8) : 0), 0);
  const tuck = seg(t, FOLD - 2, SNAP);
  // lying on his back the knees bend up toward the ceiling and a little out, never across each other
  const foot = (side: number) => ({
    ...footAt(
      P(side * (0.13 + 0.05 * knees - 0.03 * tuck), MT + 0.09 + 0.08 * knees + up * 0.6, 0.86 - 0.12 * knees),
      HEAD + side * 0.18 + 0.35 * wig * side,
      -1.3 + 0.25 * wig,
    ),
    pole: new THREE.Vector3(side * 0.35, 1, 0.25).normalize(),
  });
  const armK = seg(t, BOING1, BOING1 + 3) * (1 - seg(t, 26, 30)) + seg(t, BOING2, BOING2 + 3) * (1 - seg(t, 40, 44));
  const arm = (base: ArmPose) => blendArm(base, flail, Math.min(1, armK));
  const fc = face(t);
  fc.gaze = t < BOING1 ? [0, 0] : [0.15 * Math.sin(t * 0.5), 0.3];
  return bodyOf({
    pelvis,
    torso: [-1.5 + 0.28 * curl, HEAD, keys(roll, t) + noise1(t * 0.05, 3) * 0.01],
    armL: arm(t >= FOLD - 4 ? blendArm(ARM.hang, belly, tuck) : ARM.hang),
    armR: arm(t >= FOLD - 4 ? blendArm(ARM.hang, belly, tuck) : ARM.hang),
    feet: { L: foot(1), R: foot(-1) },
    head: [0.12 + 0.25 * curl, 0.15 * Math.sin(t * 0.05) * (t < BOING1 ? 1 : 0), 0],
    face: fc,
    shrug: 0.05,
  });
};

// ---------------------------------------------------------------- the bed
const fold = (f: number) => {
  if (f < FOLD) return 0;
  if (f < SNAP) return 1.92 * E.in(seg(f, FOLD, SNAP));
  return 1.92 + 0.12 * Math.exp(-(f - SNAP) / 3) * Math.cos((f - SNAP) * 1.3);
};
const bump = (f: number, at: number) => {
  const u = f - at;
  if (u < -1 || u > 10) return 0;
  return u < 3 ? E.back(Math.max(0, (u + 1) / 4)) : 1 - E.in(seg(u, 3, 10));
};
const reviewTex = () =>
  picture('po-review', 760, 460, (c, w, h) => {
    c.clearRect(0, 0, w, h);
    c.fillStyle = '#341720';
    c.beginPath();
    c.roundRect(14, 18, w - 20, h - 24, 40);
    c.fill();
    c.fillStyle = '#FFFFFF';
    c.beginPath();
    c.roundRect(6, 6, w - 20, h - 24, 40);
    c.fill();
    c.fillStyle = '#341720';
    c.font = `84px ${FONTS.title}`;
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText("JAKE'S PLACE", w / 2 - 6, 96);
    c.fillStyle = PURPLE;
    c.font = `54px ${FONTS.title}`;
    c.fillText('"MY BACK..."', w / 2 - 6, 362);
  });
const starShape = (() => {
  const s = new THREE.Shape();
  for (let i = 0; i <= 10; i++) {
    const a = Math.PI / 2 + (i * Math.PI) / 5;
    const r = i % 2 ? 0.4 : 1;
    if (i === 0) s.moveTo(Math.cos(a) * r, Math.sin(a) * r);
    else s.lineTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  return new THREE.ExtrudeGeometry(s, { depth: 0.25, bevelEnabled: true, bevelSize: 0.08, bevelThickness: 0.08, bevelSegments: 2 });
})();
const clockTex = () =>
  picture('po-clock', 256, 128, (c, w, h) => {
    c.fillStyle = '#120E16';
    c.fillRect(0, 0, w, h);
    c.fillStyle = '#FF4A3A';
    c.font = `78px ${FONTS.title}`;
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText('6:00', w / 2 - 14, h / 2 + 4);
    c.font = `26px ${FONTS.title}`;
    c.fillText('AM', w - 30, h - 26);
  });
/** a soft mattress slab: rounded edges, a quilted top */
const slab = (key: string, w: number, d: number, hgt: number) =>
  geo(key, () => {
    const g = new THREE.BoxGeometry(w, hgt, d, 12, 2, 16);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
      const ex = Math.abs(x) / (w / 2), ez = Math.abs(z) / (d / 2);
      const edge = Math.max(ex, ez);
      if (y > 0) p.setY(i, y - 0.03 * Math.pow(edge, 6) + 0.006 * Math.sin(x * 22) * Math.sin(z * 22));
      else p.setY(i, y + 0.015 * Math.pow(edge, 6));
    }
    g.computeVertexNormals();
    return g;
  });
type Props = { f: number };
const PullProps: React.FC<{ shot: Shot; props: Props; rig?: RigView }> = ({ props: { f } }) => {
  const a = fold(f);
  const sheet = plain('#E9E4F2', { roughness: 0.95 });
  const ticking = plain('#D8D2E6', { roughness: 0.9 });
  const metal = plain('#8A8696', { metalness: 0.8, roughness: 0.35 });
  const len = BED_Z1 - BED_Z0;
  const midZ = (BED_Z0 + BED_Z1) / 2;
  const flapW = BED_W / 2 - HINGE;
  const snapK = f >= SNAP ? 1 : 0;
  const squash = f >= SNAP ? 1 - 0.06 * Math.exp(-(f - SNAP) / 3) * Math.cos((f - SNAP) * 1.5) : 1;
  const rk = f >= REVIEW ? E.back(seg(f, REVIEW, REVIEW + 8)) : 0;
  const sk = f >= STAR ? E.back(seg(f, STAR, STAR + 6)) : 0;
  const reviewMat = once('poReviewMat', () => new THREE.MeshBasicMaterial({ map: reviewTex(), transparent: true, toneMapped: false, depthWrite: false }));
  const flap = (side: number) => (
    <group key={side} position={[side * HINGE, MT, midZ]} rotation={[0, 0, side * a]}>
      <mesh position={[side * flapW / 2, -0.07, 0]} material={sheet} castShadow receiveShadow geometry={slab('poFlap', flapW, len, 0.14)} />
      <Box p={[side * flapW / 2, -0.155, 0]} s={[flapW, 0.02, len - 0.04]} c="#5A5464" r={0.004} />
      {[-len / 2 + 0.03, len / 2 - 0.03].map((z) => (
        <Cyl key={z} p={[side * flapW / 2, -0.16, z]} r={0.012} h={flapW} c="#8A8696" rot={[0, 0, Math.PI / 2]} o={{ m: 0.8, r: 0.35 }} />
      ))}
    </group>
  );
  return (
    <>
      <group position={[0, 0, 0]} scale={[1, squash, 1]}>
        {/* the sofa it pulls out of */}
        <group position={[0, 0, BED_Z0 - 0.22]}>
          <Box p={[0, 0.5, -0.12]} s={[1.86, 0.98, 0.34]} c="#6A5A86" r={0.08} o={{ r: 0.9 }} />
          {[-1, 1].map((s) => (
            <Box key={s} p={[s * 0.85, 0.36, 0.25]} s={[0.2, 0.66, 0.98]} c="#5E4E7A" r={0.07} o={{ r: 0.9 }} />
          ))}
          <Box p={[0, 0.14, 0.25]} s={[1.5, 0.22, 0.6]} c="#4E4066" r={0.03} o={{ r: 0.9 }} />
          {[-0.4, 0.4].map((x) => (
            <Box key={x} p={[x, 1.02, -0.02]} s={[0.62, 0.36, 0.18]} c="#8A78A8" r={0.08} o={{ r: 0.95 }} />
          ))}
        </group>
        {/* the folding frame and its bars, the legs */}
        <Box p={[0, MT - 0.155, midZ]} s={[HINGE * 2, 0.02, len - 0.04]} c="#5A5464" r={0.004} />
        {BAR.map((z, i) => (
          <mesh key={i} position={[0, MT - 0.135 + 0.06 * bump(f, i ? BOING2 : BOING1), z]} rotation={[0, 0, Math.PI / 2]} material={metal} geometry={geo('poBar', () => new THREE.CylinderGeometry(0.014, 0.014, BED_W - 0.06, 10))} />
        ))}
        {[BED_Z0 + 0.05, BED_Z1 - 0.05].flatMap((z) => [-1, 1].map((s) => (
          <Cyl key={`${z}${s}`} p={[s * (BED_W / 2 - 0.06), (MT - 0.16) / 2, z]} r={0.014} h={MT - 0.16} c="#8A8696" o={{ m: 0.8, r: 0.35 }} />
        )))}
        {/* the mattress: a flat middle under him, two flaps that fold up */}
        <mesh position={[0, MT - 0.07, midZ]} material={sheet} castShadow receiveShadow geometry={slab('poMid', HINGE * 2, len, 0.14)} />
        {BAR.map((z, i) => {
          const k = bump(f, i ? BOING2 : BOING1);
          return k > 0.001 ? <mesh key={i} position={[0, MT - 0.02, z]} scale={[0.5, 0.11 * k, 0.12]} material={ticking} geometry={geo('poLump', () => new THREE.SphereGeometry(1, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2))} /> : null;
        })}
        {flap(-1)}
        {flap(1)}
        {/* the pillow, a thin blanket over his legs */}
        <mesh position={[X0, MT + 0.05, BED_Z0 + 0.2]} scale={[0.32, 0.06, 0.16]} material={plain('#FFFFFF', { roughness: 0.95 })} castShadow geometry={geo('poPillow', () => new THREE.SphereGeometry(1, 20, 12))} />
      </group>
      {/* dust off the snap */}
      {snapK > 0 && f < SNAP + 16 && [-1, 1].map((s) => {
        const k = seg(f, SNAP, SNAP + 16);
        return <Halo key={s} p={[s * (0.8 + 0.5 * k), MT + 0.1 + 0.2 * k, 0.1]} s={0.5 + 0.8 * k} c="#E8E0F0" i={0.6 * (1 - k)} id={`poDust${s}`} />;
      })}
      {/* Zzz from the pillow end while he sleeps */}
      {[0, 14].flatMap((t0) => [0, 1].map((i) => {
        const k = seg(f, t0 + i * 6, t0 + i * 6 + 14);
        if (k <= 0 || k >= 1 || f >= BOING1) return null;
        return (
          <group key={`${t0}${i}`} position={[X0 + 0.15 + 0.2 * k + 0.1 * i, MT + 0.4 + 0.35 * k + 0.1 * i, BED_Z0 + 0.25]} scale={Math.sin(Math.PI * k) * (0.8 + 0.25 * i)} rotation={[0, 0, 0.15]}>
            <Sign w={0.14} h={0.14} text={i ? 'z' : 'Z'} bg="#FFFFFF" fg="#341720" depth={0.02} radius={50} />
          </group>
        );
      }))}
      {/* the review */}
      {rk > 0.01 && (
        <group position={[0.05, 1.55, 0.05]} rotation={[-0.12, 0.35, 0.02]} scale={rk}>
          <mesh material={reviewMat} renderOrder={6} geometry={geo('poReviewGeo', () => new THREE.PlaneGeometry(0.95, 0.575))} />
          {[0, 1, 2, 3, 4].map((i) => {
            const gold = i === 0;
            const s = gold ? 0.055 * (sk > 0 ? sk : 0.001) : 0.055;
            return (
              <mesh key={i} position={[-0.3 + i * 0.15, 0.0, 0.01]} scale={[s, s, 0.04]} material={gold ? plain('#FFD064', { emissive: '#FFB020', emissiveIntensity: 0.9, metalness: 0.3, roughness: 0.3 }) : plain('#E6E1EE', { roughness: 0.6 })} geometry={starShape} renderOrder={7} />
            );
          })}
          {sk > 0 && f < STAR + 14 && <Halo p={[-0.3, 0, 0.05]} s={0.35 * (1 + seg(f, STAR, STAR + 14))} c="#FFD064" i={0.9 * (1 - seg(f, STAR, STAR + 14))} id="poStarGlow" />}
        </group>
      )}
    </>
  );
};

// ---------------------------------------------------------------- the living room at dawn
const viewTex = () =>
  picture('po-dawn', 256, 320, (c, w, h) => {
    const g = c.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#5A6FB8');
    g.addColorStop(0.55, '#E8A0B4');
    g.addColorStop(0.8, '#FFC890');
    g.addColorStop(1, '#FFE2A8');
    c.fillStyle = g;
    c.fillRect(0, 0, w, h);
    c.fillStyle = '#3A3058';
    for (let i = 0; i < 9; i++) c.fillRect(i * 30, h - 40 - ((i * 37) % 60), 26, 120);
  });
const Set: React.FC<{ f: number }> = () => {
  const wall = surface('poWall', stucco('#D8CBE6', 61), { bumpScale: 0.25, roughness: 0.9 });
  const floor = surface('poFloor', planks({ hue: 28, light: 48, sat: 34, n: 8, seed: 19, gloss: 0.3 }), { bumpScale: 0.4, roughness: 0.6 });
  const view = once('poViewMat', () => new THREE.MeshBasicMaterial({ map: viewTex() }));
  const clock = once('poClockMat', () => new THREE.MeshBasicMaterial({ map: clockTex(), toneMapped: false }));
  return (
    <>
      <color attach="background" args={['#C8B8DA']} />
      <hemisphereLight args={['#DCD4F0', '#6A5068', 0.85]} />
      {/* first light, low and warm, through the window on the left */}
      <directionalLight position={[-3.2, 1.6, 0.4]} color="#FFC890" intensity={2.4} castShadow shadow-mapSize={[2048, 2048]} shadow-bias={-0.0004} shadow-normalBias={0.03}>
        <orthographicCamera attach="shadow-camera" args={[-3, 3, 3, -3, 0.5, 12]} />
      </directionalLight>
      <directionalLight position={[1.5, 2.5, 4]} color="#B8B0E8" intensity={0.6} />
      <pointLight position={[1.25, 0.75, -0.95]} color="#FF6A50" intensity={0.35} distance={0} decay={2} />
      <mesh rotation={[-Math.PI / 2, 0, 0]} material={floor} receiveShadow geometry={geo('poFloorGeo', () => metric(new THREE.PlaneGeometry(8, 6), 1.2))} />
      <mesh position={[0, 0.006, -0.1]} rotation={[-Math.PI / 2, 0, 0]} material={plain('#5E6A9A', { roughness: 0.95 })} receiveShadow geometry={geo('poRug', () => new THREE.PlaneGeometry(2.4, 2.2))} />
      {/* back wall, a frame, a floor lamp switched off */}
      <group position={[0, 0, -1.65]}>
        <mesh position={[0, 1.8, 0]} material={wall} receiveShadow geometry={geo('poWallGeo', () => metric(new THREE.PlaneGeometry(8, 3.6), 1.6))} />
        <Box p={[0, 0.06, 0.01]} s={[8, 0.12, 0.03]} c="#B8A6CC" r={0.005} />
        <group position={[0, 1.95, 0.03]}>
          <Box p={[0, 0, 0]} s={[0.8, 0.56, 0.04]} c="#341720" r={0.01} />
          <Box p={[0, 0, 0.02]} s={[0.7, 0.46, 0.01]} c="#F2C0A0" />
          <Box p={[0, -0.05, 0.03]} s={[0.4, 0.2, 0.01]} c="#7A5A8A" />
        </group>
        <group position={[-1.35, 0, 0.3]}>
          <Cyl p={[0, 0.8, 0]} r={0.014} h={1.6} c="#2A2430" />
          <Cyl p={[0, 0.02, 0]} r={0.14} h={0.03} c="#2A2430" />
          <mesh position={[0, 1.66, 0]} material={plain('#F2E6D0', { roughness: 0.8, side: THREE.DoubleSide })} geometry={geo('poShade', () => new THREE.CylinderGeometry(0.13, 0.2, 0.26, 24, 1, true))} />
        </group>
      </group>
      {/* the window on the left wall, curtains half drawn */}
      <group position={[-1.95, 0, -0.2]} rotation={[0, Math.PI / 2, 0]}>
        <mesh position={[0, 1.8, -0.01]} material={wall} geometry={geo('poWallL', () => metric(new THREE.PlaneGeometry(6, 3.6), 1.6))} />
        <group position={[0, 1.65, 0.02]}>
          <Box p={[0, 0, 0]} s={[1.1, 1.3, 0.05]} c="#FFFFFF" r={0.02} />
          <mesh position={[0, 0, 0.03]} material={view} geometry={geo('poView', () => new THREE.PlaneGeometry(0.98, 1.18))} />
          <Box p={[0, 0, 0.05]} s={[0.04, 1.18, 0.03]} c="#FFFFFF" r={0.005} />
          {[-1, 1].map((s) => (
            <Box key={s} p={[s * 0.55, -0.05, 0.12]} s={[0.36, 1.6, 0.04]} c="#8A6AA0" r={0.02} o={{ r: 0.95 }} />
          ))}
        </group>
        <Halo p={[0, 1.65, 0.4]} s={1.8} c="#FFD0A0" i={0.35} id="poWindowGlow" />
      </group>
      {/* the side table and the alarm clock: 6:00 AM */}
      <group position={[1.25, 0, -0.95]}>
        <Box p={[0, 0.27, 0]} s={[0.42, 0.54, 0.38]} c="#8A5A3A" r={0.02} o={{ r: 0.6 }} />
        <Box p={[0, 0.62, 0.02]} s={[0.24, 0.13, 0.1]} c="#1E1A24" r={0.02} />
        <mesh position={[0, 0.62, 0.072]} material={clock} geometry={geo('poClockFace', () => new THREE.PlaneGeometry(0.2, 0.1))} />
        <Cyl p={[-0.12, 0.6, -0.08]} r={0.04} h={0.12} c="#F2F0F6" o={{ r: 0.2 }} />
      </group>
    </>
  );
};

export const pullout: ClipDef<Props> = {
  id: 'joke-pullout-3d',
  set: 'custom',
  Set,
  envAt: [0, 1.2, 1.4],
  remap: makeRemap(),
  character: 'blender',
  skirtStiff: 0.97,
  // the hem lies on the mattress instead of hanging down through it
  skirtFloor: () => MT + 0.01,
  shorts: true,
  camera: camDef(
    {
      az: [[0, 28], [40, 24], [SNAP, 20], [REVIEW, 16], [165, 14]],
      y: [[0, 1.75], [SNAP, 1.6], [165, 1.55]],
      dist: [[0, 3.3], [BOING2, 3.0], [SNAP, 3.4], [REVIEW, 3.6], [CARD, 3.9], [165, 4.0]],
      ty: [[0, 0.6], [BOING2, 0.65], [SNAP, 0.7], [REVIEW, 1.0], [165, 1.0]],
      tx: [[0, 0.0], [165, 0.05]],
      tz: [[0, -0.1], [SNAP, 0.0], [165, 0.05]],
      fov: [[0, 42], [165, 42]],
    },
    [[BOING1, 0.2], [BOING2, 0.3], [SNAP, 0.55], [STAR, 0.15]],
    [SNAP],
  ),
  state: ({ t, f }: Shot) => ({ body: guest(t), props: { f } }),
  Props: PullProps as React.FC<{ shot: Shot; props: Props; rig?: RigView; cast?: CastView[] }>,
  words: [
    { f: 21, text: 'BOING', x: 380, y: 980, size: 110, rot: -8, color: '#FFD064', dur: 18 },
    { f: 35, text: 'BOING!', x: 700, y: 900, size: 140, rot: 10, color: '#FFD064', dur: 18 },
    { f: 51, text: 'SNAP!', x: 540, y: 820, size: 190, rot: -6, color: '#FF8FB1', dur: 26 },
  ],
  cardLift: 0.1,
  card: { kind: 'ribbon', title: 'THE PULL-OUT', start: CARD, pts: '1', unit: 'STAR', caption: 'WOULD NOT RECOMMEND', color: PURPLE, dark: '#523A60', light: '#EADCF4' },
  fx: fxHits([[SNAP, 0.5]], { bloom: 0.8 }),
};
