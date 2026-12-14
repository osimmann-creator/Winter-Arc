import React from 'react';
import * as THREE from 'three';
import { RigView } from '../blender/rig';
import { E, noise1, seg } from '../kit/math';
import { ArmPose, armTrack, blendArm, v } from '../kit/moves';
import { BodySpec, faceTimeline, makeRemap } from '../kit/rig';
import { CastView, ClipDef, Shot } from '../kit/stage';
import { ARM, Box, Cyl, Sign, bodyOf, camDef, fxHits, pelvisY, reach, stance, swingArms, walk } from './kit';
import { FONTS, Halo, Slab, geo, once, picture, plain, planks, stucco, surface } from './look';

// joke-mayo-3d · Scared of Mayo. A warm kitchen at night, an island in the
// middle with one jar on it: MAYO. Dean strolls in through the open doorway
// from the hall, humming (0-26). He stops, looks down at the island (28)...
// MAYO? (32). AAAH! (36): he spins round, runs back out (44-58), ducks behind
// the wall beside the doorway and slowly peeks round the side of it (70-82),
// one hand on the edge, trembling. The lid pops (POP! 96): he whips back out
// of sight, then peeks out again, slower (104-116). Card 120.

const STOP = 26;
const SEE = 30;
const SCREAM = 36;
const TURN0 = 39;
const RUN0 = 45;
const RUN1 = 57;
const SIDE1 = 64;
const FACE1 = 70;
const PEEK0 = 72;
const PEEK1 = 84;
const POP = 96;
const PEEK2 = 104;
const CARD = 120;

const PINK = '#EE5982';
const WALL_Z = -1.2; // the back wall's middle (it is 0.12 thick)
const DOOR_L = -0.75; // the doorway's left and right edges
const DOOR_R = 0.15;
const DOOR_H = 2.12;
const ISLAND: [number, number] = [-0.15, 0.62]; // the island's middle (x, z)
const TOP = 0.92;
const JAR = v(-0.22, TOP, 0.5);
const IN_AT: [number, number] = [-0.3, -0.32]; // where he stops, inside the kitchen
const OUT_AT: [number, number] = [-0.3, -1.78]; // in the hall, just past the doorway
const HIDE: [number, number] = [0.4, -1.5]; // behind the wall, right of the doorway

const W_IN = { t0: 0, t1: STOP, from: [-0.3, -3.1] as [number, number], to: IN_AT, step: 8.5 };
const W_OUT = { t0: RUN0, t1: RUN1, from: IN_AT, to: OUT_AT, step: 4.6, run: true };
const W_SIDE = { t0: RUN1, t1: SIDE1, from: OUT_AT, to: HIDE, step: 4 };
// unwrapped so his yaw runs on without a jump: 0 (in) -> -pi (out) -> sideways -> -2pi (facing the kitchen again)
const SIDE_YAW = Math.atan2(HIDE[0] - OUT_AT[0], HIDE[1] - OUT_AT[1]) - 2 * Math.PI;
const HIDE_YAW = -2 * Math.PI;
const LEAN = 1; // which way a torso roll tips him (+: toward the doorway on his right)

// ---------------------------------------------------------------- Dean
const chest: ArmPose = { at: [0.12, 0.42, 0.3], axis: [0, 1, 0.2], pole: [1, -0.7, -0.2], shape: 'fist' };
const shock: ArmPose = { at: [0.32, 0.66, 0.34], axis: [0, 1, 0], pole: [1, -0.8, 0], shape: 'open', palm: [0, 0, 1] };
const armsL = armTrack([[0, ARM.hang], [SEE, ARM.hang], [SEE + 3, chest, 3], [SCREAM - 1, shock, 2], [TURN0 + 3, chest, 4], [SIDE1, chest], [FACE1, ARM.hang, 5], [PEEK0 + 2, chest, 6]]);
const armsR = armTrack([[0, ARM.hang], [SEE + 1, ARM.hang], [SCREAM - 1, shock, 2], [TURN0 + 3, chest, 4], [SIDE1, chest], [FACE1, ARM.hang, 5]]);
const face = faceTimeline(
  [[0, 'smile'], [STOP - 2, 'breath'], [SEE, 'wow'], [SEE + 3, 'pop'], [SCREAM, 'panic'], [RUN0 + 4, 'wince'], [PEEK0, 'wince'], [PEEK0 + 8, 'pop'], [PEEK1 + 4, 'wince'], [POP, 'panic'], [POP + 6, 'wince'], [PEEK2 + 4, 'pop'], [PEEK2 + 14, 'wince']],
  { blinks: [10, 22, 66, 90, 112] },
);
/** how far round the doorway he leans (0 hidden … 1 his whole head out) */
const peek = (t: number) => {
  if (t < PEEK0) return 0;
  if (t < POP) return 0.95 * E.inOut(seg(t, PEEK0, PEEK1)) + 0.05 * E.inOut(seg(t, PEEK1 + 2, POP - 2));
  if (t < PEEK2) return (1 - E.out(seg(t, POP, POP + 3))) * 1;
  return 0.75 * E.inOut(seg(t, PEEK2, PEEK2 + 12));
};
const shake = (t: number, amp: number) => (t >= PEEK0 ? noise1(t * 1.9, 3) * amp : 0);

const dean = (t: number): BodySpec => {
  const fc = face(t);
  let pelvis: THREE.Vector3;
  let feet: BodySpec['feet'];
  let yaw: number;
  let torso: [number, number, number];
  let head: [number, number, number] = [0, 0, 0];
  let aL = armsL(t);
  let aR = armsR(t);
  let shrug = 0.1;
  if (t < STOP + 1) {
    // strolling in from the hall, arms swinging, looking ahead
    const w = walk(t, W_IN);
    const sw = swingArms(w.phase, w.speed);
    pelvis = w.pelvis;
    feet = w.feet;
    yaw = w.yaw;
    aL = sw.L;
    aR = sw.R;
    torso = [0.03, yaw + 0.04 * Math.sin(Math.PI * w.phase) * w.speed, 0];
    head = [0.05 + 0.25 * E.inOut(seg(t, STOP - 6, STOP)), 0, 0];
    fc.gaze = [0, 0.05];
  } else if (t < RUN0) {
    // he sees it: looks down at the jar, freezes, screams with a jump, spins round
    const spin = E.inOut(seg(t, TURN0, RUN0));
    yaw = -Math.PI * spin;
    const jump = 0.07 * Math.sin(Math.PI * seg(t, SCREAM, SCREAM + 4)) + 0.04 * Math.sin(Math.PI * seg(t, TURN0, RUN0));
    const recoil = 0.06 * E.out(seg(t, SCREAM - 1, SCREAM + 2));
    pelvis = v(IN_AT[0], pelvisY(1.02) + jump, IN_AT[1] - recoil);
    feet = stance(IN_AT[0], IN_AT[1] - recoil, yaw, 0.17, jump > 0.02 ? 0.05 : 0);
    const lean = -0.12 * E.out(seg(t, SCREAM - 1, SCREAM + 2)) * (1 - spin);
    torso = [0.04 + lean + 0.1 * E.inOut(seg(t, SEE - 4, SEE)) * (1 - E.out(seg(t, SCREAM - 1, SCREAM + 1))), yaw, 0];
    head = [0.32 * (1 - E.out(seg(t, SCREAM - 1, SCREAM + 2))) + 0.05, 0, 0];
    fc.gaze = [0.05, -0.2];
    shrug = 0.1 + 0.35 * E.out(seg(t, SCREAM - 1, SCREAM + 2));
  } else if (t < RUN1) {
    // running back out through the doorway
    const w = walk(t, W_OUT);
    // a scared run: hands flapping up by his head, out of step with each other
    // (a low fist pump read as hands on his hips from behind)
    const c = Math.cos(Math.PI * w.phase) * w.speed;
    const flap = (s: number): ArmPose => ({ at: [0.32, 0.7 + 0.12 * s, 0.14 + 0.1 * s], axis: [0.2, 1, 0], pole: [1, -0.7, -0.1], shape: 'open', palm: [0, 0, 1] });
    pelvis = w.pelvis;
    feet = w.feet;
    yaw = -Math.PI;
    // ease in from the fists at his chest, and back to them before the shuffle
    const kk = E.inOut(Math.min(seg(t, RUN0, RUN0 + 3), 1 - seg(t, RUN1 - 3, RUN1)));
    aL = blendArm(aL, flap(c), kk);
    aR = blendArm(aR, flap(-c), kk);
    torso = [0.22 * w.speed, yaw, 0];
    head = [-0.05, 0, 0];
    shrug = 0.35;
    // feet face the way he runs
    feet = { L: { ...feet.L, yaw: yaw + 0.1 }, R: { ...feet.R, yaw: yaw - 0.1 } };
  } else if (t < SIDE1 + 1) {
    // a quick shuffle sideways behind the wall
    const w = walk(t, W_SIDE);
    const k = E.inOut(seg(t, RUN1, RUN1 + 4));
    yaw = -Math.PI + (SIDE_YAW + Math.PI) * k;
    pelvis = w.pelvis;
    feet = { L: { ...w.feet.L, yaw: yaw + 0.1 }, R: { ...w.feet.R, yaw: yaw - 0.1 } };
    torso = [0.12, yaw, 0];
    shrug = 0.35;
  } else {
    // behind the wall: turns to face the kitchen, back flat to the wall, then leans round the edge
    const k = E.inOut(seg(t, SIDE1, FACE1));
    yaw = SIDE_YAW + (HIDE_YAW - SIDE_YAW) * k;
    const p = peek(t);
    const breathe = 0.008 * Math.sin(t * 0.35);
    // lean toward the doorway (-x): hips slide a little, the upper body tips over
    pelvis = v(HIDE[0] - 0.07 * p, pelvisY(1.0) - 0.02 * p + breathe, HIDE[1]);
    feet = stance(HIDE[0], HIDE[1], yaw, 0.16);
    torso = [0.08 + 0.05 * p, yaw + 0.12 * p, LEAN * 0.42 * p + shake(t, 0.012)];
    head = [0.06 + 0.05 * p, -0.18 * p, -LEAN * 0.15 * p + shake(t + 5, 0.02)];
    fc.gaze = [-0.18 * p, -0.1 * p];
    shrug = 0.25 + 0.15 * p;
    aR = blendArm(ARM.hang, chest, k);
  }
  const b = bodyOf({ pelvis, torso, armL: aL, armR: aR, feet, head, face: fc, shrug });
  // a hand curled round the edge of the doorway as he peeks
  if (t >= FACE1) {
    const p = peek(t);
    if (p > 0.02) reach(b, 'R', v(DOOR_R + 0.025, 1.3 + 0.04 * p, WALL_Z - 0.04), Math.min(1, p * 1.4), 'grip');
  }
  return b;
};

// ---------------------------------------------------------------- the jar
// A real-looking 48 oz glass mayo jar (about 11 cm across, 18 cm tall): a clear
// glass body with rounded shoulders and a short threaded neck, the mayo inside
// showing through above and below the label, a wrap-round paper label and a
// ridged plastic screw lid.
const JAR_R = 0.056; // body radius (m)
const NECK_R = 0.047;
const NECK_TOP = 0.172;
const LID_H = 0.026;
const LID_R = 0.0505;
const LID_Y = NECK_TOP - LID_H / 2 + 0.004; // lid centre when screwed on
const LABEL_Y0 = 0.034;
const LABEL_Y1 = 0.122;

/** the outer glass: a lathe from the base, up the side, round the shoulder and up the neck */
const glassProfile = () => {
  const p: [number, number][] = [
    [0, 0.002], [JAR_R - 0.008, 0], [JAR_R - 0.002, 0.003], [JAR_R, 0.012],
    [JAR_R, 0.128], [JAR_R - 0.003, 0.142], [JAR_R - 0.009, 0.151], [NECK_R + 0.002, 0.155],
    [NECK_R, 0.158], [NECK_R, NECK_TOP], [NECK_R - 0.003, NECK_TOP], [NECK_R - 0.003, 0.159],
    [JAR_R - 0.012, 0.152], [JAR_R - 0.006, 0.143], [JAR_R - 0.003, 0.128], [JAR_R - 0.003, 0.012],
    [JAR_R - 0.008, 0.007], [0, 0.009],
  ];
  return new THREE.LatheGeometry(p.map(([r, y]) => new THREE.Vector2(r, y)), 64);
};
/** the mayo: fills the jar up to just under the shoulder, with a soft domed top */
const mayoProfile = () => {
  const r = JAR_R - 0.0035;
  const p: [number, number][] = [[0, 0.0095], [r - 0.005, 0.0095], [r, 0.014], [r, 0.134], [r - 0.006, 0.139], [r - 0.02, 0.142], [0, 0.143]];
  return new THREE.LatheGeometry(p.map(([x, y]) => new THREE.Vector2(x, y)), 48);
};
/** the screw lid: a cylinder whose rim is pressed into fine grip ridges */
const lidGeo = () => {
  const g = new THREE.CylinderGeometry(LID_R, LID_R, LID_H, 120, 2);
  const pos = g.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    const r = Math.hypot(x, z);
    if (r > LID_R * 0.98 && Math.abs(y) < LID_H / 2 - 0.002) {
      const a = Math.atan2(z, x);
      const k = 1 - 0.035 * (0.5 + 0.5 * Math.cos(a * 60));
      pos.setX(i, x * k);
      pos.setZ(i, z * k);
    }
  }
  g.computeVertexNormals();
  return g;
};
const labelTex = () =>
  picture('mayoLabel3', 1024, 256, (c, w, h) => {
    // cream paper with a navy band top and bottom and a thin gold line
    c.fillStyle = '#FBF7EA';
    c.fillRect(0, 0, w, h);
    c.fillStyle = '#1F3F8C';
    c.fillRect(0, 0, w, 30);
    c.fillRect(0, h - 30, w, 30);
    c.fillStyle = '#E3B23C';
    c.fillRect(0, 30, w, 5);
    c.fillRect(0, h - 35, w, 5);
    const front = (x: number) => {
      // a sunny yolk badge behind the name
      c.fillStyle = '#F6C343';
      c.beginPath();
      c.arc(x - 128, h / 2 + 4, 38, 0, Math.PI * 2);
      c.fill();
      c.fillStyle = '#FFFFFF';
      c.beginPath();
      c.ellipse(x - 128, h / 2 + 4, 26, 21, -0.3, 0, Math.PI * 2);
      c.fill();
      c.fillStyle = '#F2A81D';
      c.beginPath();
      c.arc(x - 125, h / 2 + 6, 11, 0, Math.PI * 2);
      c.fill();
      // "REAL" in a red ribbon, the big name, then "mayonnaise" and the size
      c.fillStyle = '#D6303E';
      c.fillRect(x - 80, 44, 140, 34);
      c.fillStyle = '#FFFFFF';
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.font = `26px ${FONTS.title}`;
      c.fillText('REAL', x - 10, 62);
      c.fillStyle = '#1F3F8C';
      c.font = `82px ${FONTS.title}`;
      c.fillText('MAYO', x + 14, h / 2 + 10);
      c.font = `22px ${FONTS.title}`;
      c.fillStyle = '#6B5A3A';
      c.fillText('MAYONNAISE  ·  48 FL OZ', x - 10, h - 54);
    };
    front(w * 0.25);
    front(w * 0.75);
    // faint paper creases so it isn't flat print
    c.globalAlpha = 0.05;
    c.fillStyle = '#000000';
    for (let i = 0; i < 6; i++) c.fillRect(((i * 173) % w), 35, 2, h - 70);
    c.globalAlpha = 1;
  });
const Jar: React.FC<{ f: number }> = ({ f }) => {
  const label = once('mayoLabelMat2', () => new THREE.MeshStandardMaterial({ map: labelTex(), roughness: 0.6 }));
  const glass = once('mayoGlass', () => new THREE.MeshPhysicalMaterial({ color: '#F4FBF8', roughness: 0.04, metalness: 0, transparent: true, opacity: 0.28, clearcoat: 1, clearcoatRoughness: 0.03, envMapIntensity: 2.2, specularIntensity: 1, depthWrite: false, side: THREE.DoubleSide }));
  const mayo = plain('#F2E9C9', { roughness: 0.38, envMapIntensity: 0.6 });
  const lidM = plain('#1F3F8C', { roughness: 0.32, envMapIntensity: 1.2 });
  const lidTop = plain('#2A4FA6', { roughness: 0.25, envMapIntensity: 1.3 });
  // the lid pops off at POP, spins up and lands upside down on the island
  const lk = Math.min(1, seg(f, POP, POP + 14));
  const popped = f >= POP;
  const lidY = !popped ? LID_Y : LID_Y * (1 - lk) + (LID_H / 2) * lk + Math.sin(Math.PI * lk) * 0.4;
  const lidX = !popped ? 0 : 0.17 * lk;
  const lidRot = !popped ? 0 : 3 * Math.PI * E.out(lk);
  const wob = f >= POP - 3 && f < POP ? 0.06 * Math.sin((f - POP) * 2.4) : f >= POP && f < POP + 8 ? 0.05 * Math.sin((f - POP) * 1.8) * (1 - (f - POP) / 8) : 0;
  return (
    <group position={JAR} rotation={[0, -Math.PI / 2 + 0.15, wob]}>
      <mesh material={mayo} castShadow receiveShadow geometry={geo('mayoFill', mayoProfile)} />
      <mesh position={[0, (LABEL_Y0 + LABEL_Y1) / 2, 0]} material={label} geometry={geo('mayoLabelGeo2', () => new THREE.CylinderGeometry(JAR_R + 0.0008, JAR_R + 0.0008, LABEL_Y1 - LABEL_Y0, 64, 1, true))} />
      <mesh material={glass} renderOrder={2} geometry={geo('mayoGlassGeo', glassProfile)} />
      {/* a soft contact shadow under the glass */}
      <mesh position={[0, 0.0005, 0]} rotation={[-Math.PI / 2, 0, 0]} material={once('mayoFoot', () => new THREE.MeshBasicMaterial({ color: '#000000', transparent: true, opacity: 0.22, depthWrite: false }))} geometry={geo('mayoFootGeo', () => new THREE.CircleGeometry(JAR_R * 1.05, 40))} />
      <group position={[lidX, lidY, 0]} rotation={[0, 0, lidRot]}>
        <mesh material={lidM} castShadow geometry={geo('mayoLidGeo', lidGeo)} />
        <mesh position={[0, LID_H / 2 + 0.0004, 0]} rotation={[-Math.PI / 2, 0, 0]} material={lidTop} geometry={geo('mayoLidTop', () => new THREE.CircleGeometry(LID_R * 0.9, 48))} />
      </group>
      {popped && f < POP + 10 && <Halo p={[0, 0.22, 0]} s={0.6 * (0.5 + seg(f, POP, POP + 10))} c="#FFFFFF" i={1.1 * (1 - seg(f, POP, POP + 10))} id="mayoPop" />}
    </group>
  );
};

type Props = { f: number };
const MayoProps: React.FC<{ shot: Shot; props: Props; rig?: RigView; cast?: CastView[] }> = ({ props: { f }, rig }) => (
  <>
    <Jar f={f} />
    {rig?.head && f >= 3 && f < PEEK0 - 6 && (
      <group position={[rig.head.pos.x, rig.head.pos.y + 0.34, rig.head.pos.z + 0.05]} scale={E.back(seg(f, 3, 9)) * (1 - E.in(seg(f, PEEK0 - 12, PEEK0 - 6)))}>
        <Sign w={0.42} h={0.15} text="DEAN" bg={PINK} fg="#FFFFFF" depth={0.03} glow={0.2} radius={40} />
      </group>
    )}
  </>
);

// ---------------------------------------------------------------- the kitchen
const Pendant: React.FC<{ x: number; z: number }> = ({ x, z }) => (
  <group position={[x, 0, z]}>
    <Cyl p={[0, 2.62, 0]} r={0.006} h={0.6} c="#222026" />
    <mesh position={[0, 2.27, 0]} material={plain('#1E2A2A', { roughness: 0.4, metalness: 0.5, side: THREE.DoubleSide })} castShadow={false} geometry={geo('mayoShade', () => new THREE.CylinderGeometry(0.05, 0.17, 0.16, 28, 1, true))} />
    <mesh position={[0, 2.21, 0]} material={plain('#FFE8BE', { emissive: '#FFD79A', emissiveIntensity: 3 })} geometry={geo('mayoBulb', () => new THREE.SphereGeometry(0.045, 14, 10))} />
    <pointLight position={[0, 2.14, 0]} color="#FFD8A0" intensity={2.4} distance={0} decay={2} castShadow shadow-mapSize={[1024, 1024]} shadow-bias={-0.0005} />
    <Halo p={[0, 2.18, 0.02]} s={0.55} c="#FFD9A0" i={0.4} id="mayoPendantHalo" />
  </group>
);
const Set: React.FC<{ f: number }> = () => {
  const wall = surface('mayoWall', stucco('#E9DCC6', 33), { bumpScale: 0.25, roughness: 0.9 });
  const hall = surface('mayoHall', stucco('#D8B98E', 35), { bumpScale: 0.25, roughness: 0.9 });
  const floor = surface('mayoFloor', planks({ hue: 30, sat: 38, light: 46, n: 7, seed: 12, gloss: 1 }), { bumpScale: 0.6, roughness: 0.55 });
  const tile = plain('#F4F1EA', { roughness: 0.3 });
  const cab = plain('#3E6B5E', { roughness: 0.55 });
  const top = plain('#EDEAE4', { roughness: 0.25, metalness: 0.02 });
  const wz = WALL_Z;
  return (
    <>
      <color attach="background" args={['#1A1622']} />
      {/* soft evening light from a window off to the left, fill from the camera, the pendants over the island */}
      <hemisphereLight args={['#FFF1DE', '#6A4A3A', 0.75]} />
      <directionalLight position={[-3, 3.6, 2.2]} color="#FFE2C0" intensity={1.6} castShadow shadow-mapSize={[2048, 2048]} shadow-bias={-0.0004} shadow-normalBias={0.03}>
        <orthographicCamera attach="shadow-camera" args={[-4, 4, 4, -4, 0.5, 14]} />
      </directionalLight>
      <directionalLight position={[1.5, 2.2, 6]} color="#FFF4EA" intensity={0.75} />
      <directionalLight position={[2.5, 3, -4]} color="#BFD0FF" intensity={0.5} />
      {/* the hall behind the doorway, lit by its own warm ceiling light */}
      <pointLight position={[-0.3, 2.3, -2.3]} color="#FFD2A0" intensity={4} distance={0} decay={2} />
      <pointLight position={[0.8, 1.6, -2.0]} color="#C8D4FF" intensity={0.6} distance={0} decay={2} />
      {/* floor through both rooms, ceiling */}
      <Slab p={[0, -0.05, -1]} s={[9, 0.1, 9]} m={floor} tile={1.6} />
      <Slab p={[0, 2.85, -1]} s={[9, 0.1, 9]} m={plain('#F2EEE6', { roughness: 0.9 })} shadow={false} />
      {/* the back wall, with the open doorway in it */}
      <Slab p={[(DOOR_L - 4) / 2, 1.425, wz]} s={[4 + DOOR_L, 2.85, 0.12]} m={wall} tile={2} />
      <Slab p={[(DOOR_R + 4) / 2, 1.425, wz]} s={[4 - DOOR_R, 2.85, 0.12]} m={wall} tile={2} />
      <Slab p={[(DOOR_L + DOOR_R) / 2, (DOOR_H + 2.85) / 2, wz]} s={[DOOR_R - DOOR_L, 2.85 - DOOR_H, 0.12]} m={wall} tile={2} />
      {/* door casing */}
      <Box p={[DOOR_L - 0.03, DOOR_H / 2, wz + 0.065]} s={[0.07, DOOR_H + 0.06, 0.03]} c="#F6F2EA" r={0.006} />
      <Box p={[DOOR_R + 0.03, DOOR_H / 2, wz + 0.065]} s={[0.07, DOOR_H + 0.06, 0.03]} c="#F6F2EA" r={0.006} />
      <Box p={[(DOOR_L + DOOR_R) / 2, DOOR_H + 0.03, wz + 0.065]} s={[DOOR_R - DOOR_L + 0.13, 0.07, 0.03]} c="#F6F2EA" r={0.006} />
      {/* skirting */}
      <Box p={[(DOOR_L - 4) / 2, 0.05, wz + 0.07]} s={[4 + DOOR_L, 0.1, 0.02]} c="#F6F2EA" r={0.004} shadow={false} />
      <Box p={[(DOOR_R + 4) / 2, 0.05, wz + 0.07]} s={[4 - DOOR_R, 0.1, 0.02]} c="#F6F2EA" r={0.004} shadow={false} />
      {/* the hall: side walls, a back wall with a framed picture and a runner */}
      <Slab p={[-1.35, 1.425, -2.6]} s={[0.12, 2.85, 2.7]} m={hall} tile={2} />
      <Slab p={[1.5, 1.425, -2.6]} s={[0.12, 2.85, 2.7]} m={hall} tile={2} />
      <Slab p={[0, 1.425, -3.6]} s={[3, 2.85, 0.12]} m={hall} tile={2} />
      <group position={[-0.3, 1.5, -3.53]}>
        <Box p={[0, 0, 0]} s={[0.7, 0.5, 0.03]} c="#2A2228" r={0.01} />
        <mesh position={[0, 0, 0.02]} material={plain('#E6B47A', { roughness: 0.8 })} geometry={geo('mayoPic', () => new THREE.PlaneGeometry(0.6, 0.4))} />
        <mesh position={[0.05, -0.05, 0.022]} material={plain('#4C7A9A', { roughness: 0.8 })} geometry={geo('mayoPic2', () => new THREE.CircleGeometry(0.12, 20))} />
      </group>
      <Box p={[-0.3, 0.006, -2.5]} s={[0.8, 0.012, 2.0]} c="#7A2E3A" r={0.004} shadow={false} />
      <mesh position={[-0.3, 2.78, -2.3]} material={plain('#FFF2D8', { emissive: '#FFE0A8', emissiveIntensity: 2 })} geometry={geo('mayoHallLamp', () => new THREE.CylinderGeometry(0.14, 0.14, 0.04, 24))} />
      {/* counters and cabinets along the back wall, right of the doorway */}
      <group>
        <Box p={[1.65, 0.45, wz + 0.37]} s={[2.4, 0.86, 0.6]} material={cab} r={0.01} />
        <Box p={[1.65, 0.9, wz + 0.38]} s={[2.45, 0.05, 0.64]} material={top} r={0.01} />
        {[0.75, 1.35, 1.95, 2.55].map((x) => (
          <Box key={x} p={[x, 0.68, wz + 0.68]} s={[0.12, 0.02, 0.02]} c="#C9B48A" r={0.004} o={{ m: 0.8, r: 0.3 }} shadow={false} />
        ))}
        <Slab p={[1.65, 1.2, wz + 0.065]} s={[2.4, 0.55, 0.01]} m={tile} tile={0.3} />
        <Box p={[1.65, 1.92, wz + 0.22]} s={[2.4, 0.7, 0.32]} material={cab} r={0.01} />
        {/* a kettle, a bowl of lemons, a plant */}
        <Cyl p={[0.9, 1.02, wz + 0.35]} r={0.08} r2={0.06} h={0.2} c="#C9242E" o={{ r: 0.3, m: 0.2 }} />
        <Cyl p={[1.75, 0.96, wz + 0.35]} r={0.07} r2={0.13} h={0.08} c="#F6F2EA" />
        {[[-0.04, 0.02], [0.04, -0.02], [0.0, 0.05]].map(([dx, dz], i) => (
          <mesh key={i} position={[1.75 + dx, 1.02, wz + 0.35 + dz]} material={plain('#F5D04A', { roughness: 0.5 })} geometry={geo('mayoLemon', () => new THREE.SphereGeometry(0.035, 14, 10))} scale={[1.2, 1, 1]} />
        ))}
        <Cyl p={[2.5, 1.0, wz + 0.32]} r={0.07} h={0.14} c="#B8643A" />
        <mesh position={[2.5, 1.18, wz + 0.32]} material={plain('#3F8A4A', { roughness: 0.8 })} castShadow geometry={geo('mayoPlant', () => new THREE.IcosahedronGeometry(0.15, 1))} />
      </group>
      {/* the fridge and a shelf on the left */}
      <group position={[-1.75, 0, wz + 0.4]}>
        <Box p={[0, 0.95, 0]} s={[0.78, 1.9, 0.68]} c="#D8DCE2" r={0.03} o={{ m: 0.5, r: 0.3 }} />
        <Box p={[0.3, 1.25, 0.35]} s={[0.03, 0.5, 0.03]} c="#8A9098" r={0.01} o={{ m: 0.9, r: 0.2 }} />
        <Box p={[0, 0.65, 0.345]} s={[0.76, 0.01, 0.01]} c="#9AA0A8" r={0.003} shadow={false} />
      </group>
      <Box p={[-2.6, 1.6, wz + 0.15]} s={[0.9, 0.04, 0.22]} c="#8A5A3A" r={0.01} />
      {/* the island in the middle of the room, three stools on the far side */}
      <group position={[ISLAND[0], 0, ISLAND[1]]}>
        <Box p={[0, 0.44, 0]} s={[1.5, 0.88, 0.78]} material={cab} r={0.015} />
        <Box p={[0, TOP - 0.025, 0]} s={[1.62, 0.05, 0.9]} material={top} r={0.012} />
        {[-0.55, 0, 0.55].map((x) => (
          <Box key={x} p={[x, 0.45, 0.395]} s={[0.4, 0.7, 0.01]} c="#4A7C6E" r={0.004} shadow={false} />
        ))}
        {[-0.55, 0, 0.55].map((x) => (
          <Box key={`k${x}`} p={[x, 0.7, 0.405]} s={[0.1, 0.018, 0.018]} c="#C9B48A" r={0.004} o={{ m: 0.8, r: 0.3 }} shadow={false} />
        ))}
      </group>
      <Pendant x={-0.55} z={ISLAND[1]} />
      <Pendant x={0.25} z={ISLAND[1]} />
      {/* the window light falling on the left wall */}
      <Halo p={[-3.2, 1.8, 0.2]} s={2.2} c="#FFD8A8" i={0.18} id="mayoWinGlow" />
      <Sign p={[2.2, 1.55, wz + 0.075]} w={0.4} h={0.28} text="HOME" bg="#FFF6E8" fg={PINK} depth={0.02} />
    </>
  );
};

export const mayo: ClipDef<Props> = {
  id: 'joke-mayo-3d',
  set: 'custom',
  Set,
  envAt: [0, 1.4, 1.4],
  remap: makeRemap(),
  character: 'blender',
  camera: camDef(
    {
      az: [[0, 6], [STOP, 4], [SEE + 4, 2], [RUN1, -4], [FACE1, -10], [PEEK0 + 4, -14], [CARD, -14], [165, -14]],
      y: [[0, 2.15], [STOP, 2.05], [SEE + 4, 1.95], [RUN1, 1.9], [FACE1, 1.7], [PEEK1, 1.6], [CARD, 1.6], [165, 1.6]],
      dist: [[0, 6.2], [STOP, 5.2], [SEE + 2, 4.5], [SCREAM + 4, 5.0], [RUN1, 5.4], [FACE1, 4.0], [PEEK1, 3.4], [POP, 3.4], [POP + 4, 3.7], [PEEK2 + 10, 3.3], [CARD, 3.7], [165, 3.9]],
      ty: [[0, 1.15], [STOP, 1.2], [SEE + 2, 1.2], [RUN1, 1.2], [FACE1, 1.2], [PEEK1, 1.25], [CARD, 1.2], [165, 1.2]],
      tx: [[0, -0.25], [STOP, -0.25], [RUN1, -0.15], [FACE1, 0.0], [PEEK1, 0.02], [165, 0.02]],
      tz: [[0, -0.8], [STOP, -0.3], [SEE + 2, -0.1], [RUN1, -0.7], [FACE1, -0.45], [PEEK1, -0.3], [165, -0.3]],
      fov: [[0, 40], [165, 40]],
    },
    [[SCREAM, 0.45], [POP, 0.35]],
    [SCREAM, POP],
  ),
  state: ({ t, f }: Shot) => ({ body: dean(t), props: { f } }),
  Props: MayoProps as React.FC<{ shot: Shot; props: Props; rig?: RigView; cast?: CastView[] }>,
  words: [
    { f: SEE + 1, text: 'mayo...?', x: 560, y: 760, size: 90, rot: -5, dur: 5 },
    { f: SCREAM, text: 'AAAAH!', x: 540, y: 600, size: 160, rot: 6, color: '#FF8AB0', dur: 16 },
    { f: POP, text: 'POP!', x: 360, y: 1450, size: 140, rot: -8, color: '#FFD064', dur: 12 },
  ],
  shorts: true,
  skirtStiff: 0.6,
  cardLift: 0.1,
  card: { kind: 'ribbon', title: 'SCARED OF MAYO', start: CARD, pts: '1', unit: 'JAR', caption: "IT'S JUST MAYO, DEAN", color: PINK, dark: '#B23A62', light: '#FFD6E4' },
  fx: fxHits([[SCREAM, 0.45], [POP, 0.35]], { bloom: 0.7 }),
};
