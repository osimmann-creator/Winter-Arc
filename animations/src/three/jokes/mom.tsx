import React from 'react';
import * as THREE from 'three';
import { RigView } from '../blender/rig';
import { E, clamp, noise1, rng, seg } from '../kit/math';
import { ArmPose, armTrack, blendArm, v } from '../kit/moves';
import { BodySpec, Pose, faceTimeline, makeRemap } from '../kit/rig';
import { CastView, ClipDef, Shot } from '../kit/stage';
import { ARM, Box, Cyl, Sign, bodyOf, camDef, fxHits, pelvisY, sitAt, stance, swingArms, walk } from './kit';
import { Cone, FONTS, Halo, geo, metric, once, picture, planks, plain, stucco, surface } from './look';
import { OnHead } from './wear';

// joke-mom-3d · Jake's Mom. Sunday night in Jake's room: LED strip, posters,
// the TV glowing, Jake in his gaming chair mashing buttons. BANG (28): the
// door flies open and Mom's in the doorway, curlers in. JAAAAKE!!! (31): the
// controller goes flying. She marches in: 4.5 POINTS?! (44), ON A SUNDAY?!
// (52), GYM. NOW. (66), pointing at the door. He's up (90) and out of the room
// at a sprint (ZOOM 96-108). She puts her hands on her hips. Card 120.

const DOOR = 28;
const YELL = 31;
const SPIN0 = 33;
const IN0 = 34;
const IN1 = 44;
const POINTS = 44;
const SUNDAY = 52;
const GYM = 66;
const UP = 88;
const RUN = 93;
const OUT = 108;
const CARD = 120;

const PINK = '#EE5982';
const CHAIR = { x: 0.35, z: -0.2 };
const DOOR_Z = -0.4; // the door's middle, in the left wall
const WALL_X = -2.0;
const MOM_AT = { x: -0.95, z: 0.25 };

// ---------------------------------------------------------------- Jake
const chairYaw = (t: number) => -0.45 - 0.85 * E.back(seg(t, SPIN0, SPIN0 + 7)) + 0.04 * Math.sin(t * 0.3) * (t < DOOR ? 1 : 0);
const RUNW = { t0: RUN, t1: OUT + 4, from: [CHAIR.x - 0.2, CHAIR.z + 0.1] as [number, number], to: [WALL_X - 0.9, DOOR_Z - 0.15] as [number, number], step: 3, run: true, width: 0.12 };

const pad: ArmPose = { at: [0.12, 0.08, 0.36], axis: [1, 0, 0.2], pole: [1, -0.6, -0.2], shape: 'grip', palm: [0, 1, 0.3] };
const cower: ArmPose = { at: [0.2, 0.32, 0.3], axis: [0, 1, 0], pole: [1, -0.6, -0.2], shape: 'open', palm: [0, 0, 1] };
const jArmL = armTrack([[0, pad], [YELL - 1, pad, 1], [YELL, ARM.panic, 2], [YELL + 8, ARM.knees, 5], [GYM - 2, cower, 4], [UP, ARM.hang, 4]]);
const jArmR = armTrack([[0, pad], [YELL - 1, pad, 1], [YELL, ARM.panic, 2], [YELL + 8, ARM.knees, 5], [GYM - 2, cower, 4], [UP, ARM.hang, 4]]);
const jFace = faceTimeline(
  [[0, 'focus'], [12, 'grit'], [22, 'focus'], [YELL, 'panic'], [YELL + 8, 'wow'], [POINTS + 2, 'wince'], [SUNDAY + 2, 'panic'], [GYM + 2, 'wow'], [UP, 'grit'], [RUN + 4, 'strain']],
  { blinks: [8, 40, 58, 76] },
);

const jake = (t: number): BodySpec => {
  const fc = jFace(t);
  const yaw = chairYaw(t);
  const sit = sitAt(CHAIR.x, CHAIR.z, yaw, 0.5, 0, 0.48, 0.16);
  const jump = Math.sin(Math.PI * seg(t, YELL, YELL + 5)) * 0.16;
  if (t < UP) {
    const look = seg(t, YELL, SPIN0 + 4);
    fc.gaze = look > 0.5 ? [0, 0.05] : [-0.1, -0.05];
    return bodyOf({
      pelvis: sit.pelvis.clone().add(v(0, jump + 0.005 * Math.sin(t * 2.2) * (t < DOOR ? 1 : 0), 0)),
      torso: [t < DOOR ? 0.22 : -0.12 - 0.08 * E.out(seg(t, POINTS, POINTS + 4)) - 0.08 * E.out(seg(t, GYM, GYM + 4)), yaw, 0],
      armL: jArmL(t),
      armR: jArmR(t),
      feet: { L: { ...sit.feet.L, at: sit.feet.L.at.clone().add(v(0, jump * 0.6, 0)) }, R: { ...sit.feet.R, at: sit.feet.R.at.clone().add(v(0, jump * 0.6, 0)) } },
      head: [t < DOOR ? 0.12 : -0.05, t < YELL ? -0.05 : -0.25 * seg(t, YELL, YELL + 4) * (1 - seg(t, SPIN0, SPIN0 + 6)), 0],
      face: fc,
      shrug: t < DOOR ? 0.15 : 0.55,
    });
  }
  // up out of the chair, then gone
  const w = walk(t, RUNW);
  const up = E.inOut(seg(t, UP, RUN));
  const arms = swingArms(w.phase, w.speed, true);
  const standP = sit.pelvis.clone().lerp(v(CHAIR.x - 0.2, pelvisY(1.0), CHAIR.z + 0.1), up);
  const pelvis = t < RUN ? standP : w.pelvis;
  const st = stance(CHAIR.x - 0.2, CHAIR.z + 0.1, yaw, 0.17);
  const feet = t < RUN ? { L: { ...sit.feet.L, at: sit.feet.L.at.clone().lerp(st.L.at, up) }, R: { ...sit.feet.R, at: sit.feet.R.at.clone().lerp(st.R.at, up) } } : w.feet;
  fc.gaze = [0, 0];
  return bodyOf({
    pelvis,
    torso: [t < RUN ? 0.25 * up : 0.35, t < RUN ? yaw : w.yaw, 0],
    armL: t < RUN ? blendArm(ARM.hang, arms.L, up) : arms.L,
    armR: t < RUN ? blendArm(ARM.hang, arms.R, up) : arms.R,
    feet,
    head: [-0.1, 0, 0],
    face: fc,
    shrug: 0.3,
  });
};

// ---------------------------------------------------------------- Mom
const MOMW = { t0: IN0, t1: IN1, from: [WALL_X - 0.05, DOOR_Z] as [number, number], to: [MOM_AT.x, MOM_AT.z] as [number, number], step: 5, width: 0.12 };
const yell: ArmPose = { at: [0.12, 0.62, 0.3], axis: [0, 1, 0], pole: [1, -0.6, -0.2], shape: 'open', palm: [-1, 0, 0.3] };
const pointBack: ArmPose = { at: [0.6, 0.62, -0.05], axis: [1, 0.1, -0.4], pole: [0.2, -1, -0.3], shape: 'point' };
const mArmL = armTrack([[0, ARM.hang], [DOOR, ARM.hips, 2], [YELL, yell, 2], [IN0 + 2, ARM.hang, 4], [POINTS - 2, ARM.hips, 3], [GYM - 2, pointBack, 4], [GYM + 18, ARM.hips, 5]]);
const mArmR = armTrack([[0, ARM.hang], [DOOR, ARM.hips, 2], [YELL, yell, 2], [IN0 + 2, ARM.hang, 4], [POINTS - 2, ARM.point, 3], [SUNDAY - 1, ARM.shake, 3], [GYM - 2, ARM.hips, 4]]);
const mFace = faceTimeline(
  [[0, 'grit'], [YELL, 'pop'], [YELL + 10, 'grit'], [POINTS, 'strain'], [SUNDAY, 'pop'], [GYM, 'grit'], [OUT, 'cocky']],
  { blinks: [48, 82, 114] },
);
const mom = (t: number): BodySpec => {
  const fc = mFace(t);
  const w = walk(t, MOMW);
  const inWalk = t >= IN0 && t < IN1 + 2;
  const at = t < IN0 ? v(WALL_X - 0.05, 0, DOOR_Z) : inWalk ? w.pelvis : v(MOM_AT.x, 0, MOM_AT.z);
  const face = Math.atan2(CHAIR.x - at.x, CHAIR.z - at.z);
  const yaw = t < IN0 ? Math.PI / 2 : inWalk ? w.yaw : face;
  const lean = (t >= YELL && t < YELL + 6 ? 0.25 * Math.sin(Math.PI * seg(t, YELL, YELL + 6)) : 0) + (t >= POINTS && t < GYM + 10 ? 0.12 : 0);
  const watch = t > RUN ? clamp((t - RUN) / 10) : 0;
  fc.gaze = [0, -0.05];
  const arms = swingArms(w.phase, w.speed);
  return bodyOf({
    pelvis: t < IN0 ? v(at.x, pelvisY(1.02), at.z) : inWalk ? w.pelvis : v(at.x, pelvisY(1.02) + 0.004 * Math.sin(t * 0.3), at.z),
    torso: [lean, yaw + (t >= GYM - 2 && t < GYM + 18 ? -0.5 : 0) - 0.9 * watch, 0],
    armL: inWalk && t > IN0 + 2 ? arms.L : mArmL(t),
    armR: inWalk && t > IN0 + 2 ? arms.R : mArmR(t),
    feet: t < IN0 ? stance(at.x, at.z, yaw, 0.15) : inWalk ? w.feet : stance(MOM_AT.x, MOM_AT.z, face, 0.15),
    head: [t >= SUNDAY && t < SUNDAY + 6 ? 0.12 : -0.04, -0.5 * watch, t > OUT ? 0.12 * Math.sin(Math.PI * seg(t, OUT, OUT + 8)) : 0],
    face: fc,
    shrug: t >= YELL && t < YELL + 8 ? 0.6 : 0.2,
  });
};

// ---------------------------------------------------------------- props: controller, curlers, apron, spoon, tags
const Controller: React.FC = () => (
  <group>
    <Box s={[0.16, 0.035, 0.07]} c="#1C1C24" r={0.02} o={{ r: 0.4 }} />
    {[-1, 1].map((s) => (
      <Box key={s} p={[s * 0.065, -0.012, -0.03]} s={[0.05, 0.035, 0.07]} c="#1C1C24" r={0.02} rot={[0.3, 0, s * 0.2]} o={{ r: 0.4 }} />
    ))}
    {[['#E84A5F', 0.05, 0.0], ['#45B87A', 0.035, 0.015], ['#2F66E6', 0.035, -0.015]].map(([c, x, z], i) => (
      <mesh key={i} position={[x as number, 0.02, z as number]} material={plain(c as string, { emissive: c as string, emissiveIntensity: 0.6 })} geometry={geo('padBtn', () => new THREE.SphereGeometry(0.007, 8, 6))} />
    ))}
  </group>
);
const Curlers: React.FC = () => (
  <group>
    {[[-0.07, 0.1, 0.02], [0, 0.13, 0.03], [0.07, 0.1, 0.02], [-0.05, 0.11, -0.06], [0.05, 0.11, -0.06], [0, 0.08, -0.1]].map(([x, y, z], i) => (
      <mesh key={i} position={[x, y, z]} rotation={[0, 0, Math.PI / 2]} castShadow material={plain(i % 2 ? '#FF8AB0' : '#7AD0FF', { roughness: 0.4 })} geometry={geo('curler', () => new THREE.CylinderGeometry(0.03, 0.03, 0.09, 14))} />
    ))}
  </group>
);
const MomProps: React.FC<{ shot: Shot; props: { f: number }; rig?: RigView; cast?: CastView[] }> = ({ props: { f }, rig, cast }) => {
  const mHead = cast?.[0]?.rig?.head;
  const mPose: Pose | undefined = cast?.[0]?.pose;
  const mHand = cast?.[0]?.rig?.sockets.L;
  const jHead = rig?.head;
  const hl = rig?.sockets.L;
  const hr = rig?.sockets.R;
  // the controller: in both hands, then flying, then on the rug
  const fly = seg(f, YELL, YELL + 10);
  let pad: React.ReactNode = null;
  if (f < YELL && hl && hr) {
    pad = (
      <group position={hl.pos.clone().lerp(hr.pos, 0.5).add(v(0, 0.02, 0))} quaternion={hl.q.clone().slerp(hr.q, 0.5)} rotation-x={0}>
        <group rotation={[0, 0, Math.PI / 2]}>
          <Controller />
        </group>
      </group>
    );
  } else if (hl && hr) {
    const from = v(CHAIR.x + 0.1, 0.95, CHAIR.z + 0.4);
    const to = v(CHAIR.x + 0.55, 0.02, CHAIR.z + 0.75);
    const p = from.clone().lerp(to, fly);
    p.y += 0.9 * Math.sin(Math.PI * fly);
    pad = (
      <group position={p} rotation={[fly * 9, fly * 5, 0]}>
        <Controller />
      </group>
    );
  }
  void mPose;
  return (
    <>
      {pad}
      {mHead && (
        <OnHead head={mHead} at={[0, 0.07, -0.02]}>
          <Curlers />
        </OnHead>
      )}
      {mHand && (
        <group position={mHand.pos} quaternion={mHand.q}>
          <mesh rotation={[0, 0, Math.PI / 2]} position={[0.12, 0, 0]} castShadow material={plain('#B9874E', { roughness: 0.6 })} geometry={geo('spoonH', () => new THREE.CylinderGeometry(0.011, 0.011, 0.32, 10))} />
          <mesh position={[0.3, 0, 0]} scale={[0.06, 0.04, 0.015]} castShadow material={plain('#B9874E', { roughness: 0.6 })} geometry={geo('spoonB', () => new THREE.SphereGeometry(1, 16, 10))} />
        </group>
      )}
      {jHead && f < OUT - 2 && (
        <group position={[jHead.pos.x, jHead.pos.y + 0.38, jHead.pos.z]} scale={E.back(seg(f, 3, 8)) * (1 - seg(f, RUN + 2, RUN + 6))}>
          <Sign w={0.46} h={0.15} text="JAKE" bg="#F2853A" fg="#FFFFFF" depth={0.03} glow={0.2} radius={40} />
        </group>
      )}
      {mHead && f >= YELL && f < CARD && (
        <group position={[mHead.pos.x, mHead.pos.y + 0.42, mHead.pos.z]} scale={E.back(seg(f, YELL + 3, YELL + 8)) * (1 - seg(f, CARD - 6, CARD))}>
          <Sign w={0.78} h={0.15} text="JAKE'S MOM" bg={PINK} fg="#FFFFFF" depth={0.03} glow={0.2} radius={40} />
        </group>
      )}
    </>
  );
};

// ---------------------------------------------------------------- the room
const gameTex = () =>
  picture('mom-game', 512, 288, (c, w, h, r) => {
    const g = c.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#5B2BD6');
    g.addColorStop(0.55, '#E2477A');
    g.addColorStop(0.56, '#2A1840');
    g.addColorStop(1, '#120A20');
    c.fillStyle = g;
    c.fillRect(0, 0, w, h);
    c.fillStyle = '#FFD064';
    c.beginPath();
    c.arc(w * 0.5, h * 0.5, 46, Math.PI, 0);
    c.fill();
    c.strokeStyle = '#4FE3FF';
    c.lineWidth = 4;
    for (let i = -8; i <= 8; i++) {
      c.beginPath();
      c.moveTo(w / 2, h * 0.56);
      c.lineTo(w / 2 + i * 90, h);
      c.stroke();
    }
    for (let i = 0; i < 6; i++) {
      c.beginPath();
      const y = h * 0.56 + (i * i * 4 + 6);
      c.moveTo(0, y);
      c.lineTo(w, y);
      c.stroke();
    }
    c.fillStyle = '#FF3A5C';
    c.fillRect(w * 0.44, h * 0.74, 56, 26);
    c.font = `30px ${FONTS.title}`;
    c.fillStyle = '#FFFFFF';
    c.fillText('LAP 3/3', 16, 36);
    c.fillText('1ST', w - 80, 36);
    for (let i = 0; i < 30; i++) {
      c.fillStyle = `rgba(255,255,255,${r() * 0.6})`;
      c.fillRect(r() * w, r() * h * 0.5, 2, 2);
    }
  });
const posterTex = (key: string, a: string, b: string, text: string, sub: string) =>
  picture(`mom-poster-${key}`, 256, 360, (c, w, h) => {
    const g = c.createLinearGradient(0, 0, w, h);
    g.addColorStop(0, a);
    g.addColorStop(1, b);
    c.fillStyle = g;
    c.fillRect(0, 0, w, h);
    c.fillStyle = 'rgba(255,255,255,0.9)';
    c.font = `56px ${FONTS.title}`;
    c.textAlign = 'center';
    c.fillText(text, w / 2, h * 0.78);
    c.font = `26px ${FONTS.title}`;
    c.fillText(sub, w / 2, h * 0.9);
    c.beginPath();
    c.arc(w / 2, h * 0.38, 62, 0, Math.PI * 2);
    c.fill();
  });
const calTex = () =>
  picture('mom-cal', 256, 300, (c, w, h) => {
    c.fillStyle = '#FFF6EA';
    c.fillRect(0, 0, w, h);
    c.fillStyle = PINK;
    c.fillRect(0, 0, w, 80);
    c.fillStyle = '#FFFFFF';
    c.font = `56px ${FONTS.title}`;
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText('SUN', w / 2, 44);
    c.fillStyle = '#2A2230';
    c.font = `96px ${FONTS.title}`;
    c.fillText('6PM', w / 2, 190);
  });
const nightTex = () =>
  picture('mom-night', 512, 512, (c, w, h, r) => {
    const g = c.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#0A1030');
    g.addColorStop(1, '#2C2B5A');
    c.fillStyle = g;
    c.fillRect(0, 0, w, h);
    for (let x = 0; x < w; x += 40 + r() * 30) {
      const bh = 120 + r() * 220;
      c.fillStyle = '#141632';
      c.fillRect(x, h - bh, 34 + r() * 20, bh);
      for (let y = h - bh + 10; y < h; y += 18) if (r() < 0.4) {
        c.fillStyle = 'rgba(255,214,140,0.85)';
        c.fillRect(x + 6 + r() * 20, y, 5, 7);
      }
    }
    c.fillStyle = '#F4F0FF';
    c.beginPath();
    c.arc(w * 0.75, h * 0.2, 26, 0, Math.PI * 2);
    c.fill();
  });

const GamingChair: React.FC<{ yaw: number }> = ({ yaw }) => {
  const red = '#D6283C';
  const blk = '#1A1A22';
  return (
    <group position={[CHAIR.x, 0, CHAIR.z]} rotation={[0, yaw, 0]}>
      {Array.from({ length: 5 }, (_, i) => {
        const a = (i / 5) * Math.PI * 2;
        return <Box key={i} p={[Math.sin(a) * 0.18, 0.06, Math.cos(a) * 0.18]} s={[0.05, 0.04, 0.36]} c={blk} r={0.015} rot={[0, a, 0]} />;
      })}
      <Cyl p={[0, 0.25, 0]} r={0.03} h={0.36} c="#55555E" o={{ m: 0.8, r: 0.3 }} />
      <Box p={[0, 0.45, 0.02]} s={[0.5, 0.09, 0.5]} c={blk} r={0.04} />
      <Box p={[0, 0.455, 0.02]} s={[0.2, 0.1, 0.48]} c={red} r={0.03} />
      <group position={[0, 0.95, -0.24]} rotation={[-0.1, 0, 0]}>
        <Box s={[0.52, 0.95, 0.09]} c={blk} r={0.05} />
        <Box p={[0, 0, 0.03]} s={[0.2, 0.9, 0.05]} c={red} r={0.02} />
        <Box p={[0, 0.36, 0.05]} s={[0.3, 0.12, 0.08]} c={red} r={0.04} />
      </group>
      {[-1, 1].map((s) => (
        <Box key={s} p={[s * 0.27, 0.66, 0.02]} s={[0.06, 0.04, 0.34]} c={blk} r={0.015} />
      ))}
    </group>
  );
};

const Set: React.FC<{ f: number }> = ({ f }) => {
  const floor = surface('momFloor', planks({ hue: 26, light: 40, sat: 30, n: 8, seed: 12, gloss: 1 }), { roughness: 0.55, bumpScale: 0.4 });
  const wall = surface('momWall', stucco('#3B3560', 33), { roughness: 0.95, bumpScale: 0.3 });
  const hall = surface('momHall', stucco('#D9B98A', 35), { roughness: 0.95 });
  const game = once('momGame', () => new THREE.MeshBasicMaterial({ map: gameTex(), toneMapped: false }));
  const night = once('momNight', () => new THREE.MeshBasicMaterial({ map: nightTex() }));
  const open = f < DOOR ? 0 : 1.75 * E.out(seg(f, DOOR, DOOR + 3)) - 0.15 * Math.sin(Math.PI * seg(f, DOOR + 3, DOOR + 8)) * Math.exp(-(f - DOOR - 3) / 6);
  const hallK = f < DOOR ? 0 : E.out(seg(f, DOOR, DOOR + 3));
  const tvFlick = 0.85 + 0.15 * noise1(f * 0.6, 3);
  const led = ['#B44BFF', '#FF4FA0', '#4FA8FF'];
  const ledK = (f * 0.02) % 3;
  const ledC = new THREE.Color(led[Math.floor(ledK)]).lerp(new THREE.Color(led[(Math.floor(ledK) + 1) % 3]), ledK % 1);
  const r = rng(9);
  const books = Array.from({ length: 12 }, () => ({ w: 0.04 + r() * 0.03, h: 0.18 + r() * 0.08, c: ['#E2384D', '#2F66E6', '#45B87A', '#F5B23E', '#7254DC'][Math.floor(r() * 5)] }));
  return (
    <>
      <color attach="background" args={['#05040A']} />
      {/* light: LED strip colour, the TV's flicker on Jake, a desk lamp, and the hallway's warm flood when the door opens */}
      <hemisphereLight args={['#4A3E7A', '#20141C', 0.8]} />
      <pointLight position={[-0.35, 1.0, 0.85]} color="#7FA8FF" intensity={4.5 * tvFlick} distance={0} decay={2} />
      <pointLight position={[0.2, 2.5, -1.2]} color={ledC} intensity={5} distance={0} decay={2} />
      <pointLight position={[1.7, 1.2, -1.0]} color="#FFC27A" intensity={2.5} distance={0} decay={2} castShadow shadow-mapSize={[1024, 1024]} />
      <directionalLight position={[1.5, 3, 4]} color="#B8C0FF" intensity={0.6} castShadow shadow-mapSize={[1024, 1024]} />
      <spotLight position={[WALL_X - 1.0, 2.0, DOOR_Z]} target-position={[0, 0, 0.1]} angle={0.55} penumbra={0.5} color="#FFD29A" intensity={60 * hallK} distance={0} decay={2} castShadow />
      {hallK > 0.01 && <Cone from={[WALL_X - 0.4, 2.0, DOOR_Z]} to={[-0.6, 0, 0.0]} r={0.9} r0={0.45} color="#FFD7A8" k={0.12 * hallK} />}
      {/* floor, rug, walls, ceiling */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} material={floor} receiveShadow geometry={geo('momFloorGeo', () => metric(new THREE.PlaneGeometry(9, 9), 1.8))} />
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0.2, 0.005, 0.1]} receiveShadow geometry={geo('momRug', () => new THREE.CircleGeometry(1.1, 40))} material={plain('#2B2550', { roughness: 1 })} />
      <mesh position={[0.5, 1.5, -1.5]} material={wall} receiveShadow geometry={geo('momBack', () => metric(new THREE.PlaneGeometry(6, 3), 1.6))} />
      <mesh position={[2.6, 1.5, 0.5]} rotation={[0, -Math.PI / 2, 0]} material={wall} receiveShadow geometry={geo('momRight', () => metric(new THREE.PlaneGeometry(5, 3), 1.6))} />
      {/* the left wall with its doorway */}
      <group>
        <mesh position={[WALL_X, 1.5, DOOR_Z - 0.45 - 1.5]} rotation={[0, Math.PI / 2, 0]} material={wall} receiveShadow geometry={geo('momL1', () => metric(new THREE.PlaneGeometry(3, 3), 1.6))} />
        <mesh position={[WALL_X, 1.5, DOOR_Z + 0.45 + 2.0]} rotation={[0, Math.PI / 2, 0]} material={wall} receiveShadow geometry={geo('momL2', () => metric(new THREE.PlaneGeometry(4, 3), 1.6))} />
        <mesh position={[WALL_X, 2.52, DOOR_Z]} rotation={[0, Math.PI / 2, 0]} material={wall} geometry={geo('momL3', () => metric(new THREE.PlaneGeometry(0.9, 0.96), 1.6))} />
        {[-1, 1].map((s) => (
          <Box key={s} p={[WALL_X + 0.02, 1.02, DOOR_Z + s * 0.47]} s={[0.08, 2.08, 0.05]} c="#E9E2D6" r={0.01} />
        ))}
        <Box p={[WALL_X + 0.02, 2.07, DOOR_Z]} s={[0.08, 0.06, 0.99]} c="#E9E2D6" r={0.01} />
        {/* the door, hinged at the back edge, swinging into the room */}
        <group position={[WALL_X, 0, DOOR_Z - 0.44]} rotation={[0, -open, 0]}>
          <Box p={[0.02, 1.02, 0.44]} s={[0.04, 2.02, 0.86]} c="#EDE6DA" r={0.01} />
          <Sign p={[0.045, 1.5, 0.44]} rot={[0, Math.PI / 2, 0]} w={0.5} h={0.22} text="KEEP OUT" bg="#E2384D" fg="#FFFFFF" depth={0.005} />
          <mesh position={[0.06, 1.0, 0.78]} material={plain('#C9A64A', { metalness: 0.9, roughness: 0.3 })} geometry={geo('knob', () => new THREE.SphereGeometry(0.03, 12, 10))} />
        </group>
        {/* the hallway behind */}
        <mesh position={[WALL_X - 1.2, 1.5, DOOR_Z - 0.8]} material={hall} geometry={geo('hallBack', () => new THREE.PlaneGeometry(2.4, 3))} />
        <mesh position={[WALL_X - 1.6, 1.5, DOOR_Z]} rotation={[0, Math.PI / 2, 0]} material={hall} geometry={geo('hallSide', () => new THREE.PlaneGeometry(3, 3))} />
        <mesh position={[WALL_X - 1.2, 0.002, DOOR_Z]} rotation={[-Math.PI / 2, 0, 0]} material={plain('#7A5A3A', { roughness: 0.6 })} geometry={geo('hallFloor', () => new THREE.PlaneGeometry(2.4, 3))} />
        <Box p={[WALL_X - 1.58, 1.55, DOOR_Z]} s={[0.03, 0.4, 0.3]} c="#8A6A44" r={0.01} />
      </group>
      {/* the window, the calendar, posters, shelves */}
      <group position={[1.3, 1.65, -1.48]}>
        <Box s={[1.0, 1.0, 0.06]} c="#E9E2D6" r={0.01} />
        <mesh position={[0, 0, 0.035]} material={night} geometry={geo('momWin', () => new THREE.PlaneGeometry(0.9, 0.9))} />
        <Box p={[0, 0, 0.045]} s={[0.03, 0.9, 0.01]} c="#E9E2D6" r={0.003} />
        <Box p={[0, 0, 0.045]} s={[0.9, 0.03, 0.01]} c="#E9E2D6" r={0.003} />
      </group>
      <mesh position={[0.45, 1.85, -1.48]} rotation={[0, 0, 0.06]} material={once('momCal', () => new THREE.MeshStandardMaterial({ map: calTex(), roughness: 0.9 }))} geometry={geo('momCalGeo', () => new THREE.PlaneGeometry(0.3, 0.35))} />
      {[
        [-0.45, 1.75, posterTex('a', '#E2384D', '#7A1030', 'NETS', 'BROOKLYN')],
        [-1.2, 1.7, posterTex('b', '#2F66E6', '#101F5A', 'GG', 'NO DAYS OFF')],
      ].map(([x, y, tex], i) => (
        <mesh key={i} position={[x as number, y as number, -1.48]} rotation={[0, 0, i ? -0.04 : 0.03]} material={once(`momPoster${i}`, () => new THREE.MeshStandardMaterial({ map: tex as THREE.Texture, roughness: 0.7 }))} geometry={geo('momPosterGeo', () => new THREE.PlaneGeometry(0.5, 0.7))} />
      ))}
      <group position={[2.55, 1.35, -0.4]} rotation={[0, -Math.PI / 2, 0]}>
        <Box s={[1.0, 0.03, 0.24]} c="#5E4630" r={0.005} />
        {books.map((b, i) => (
          <Box key={i} p={[-0.45 + i * 0.075, 0.015 + b.h / 2, 0]} s={[b.w, b.h, 0.18]} c={b.c} r={0.005} />
        ))}
      </group>
      {/* the LED strip along the top of the walls */}
      <mesh position={[0.5, 2.55, -1.47]} material={plain('#000000', { emissive: ledC, emissiveIntensity: 3 })} geometry={geo('ledB', () => new THREE.BoxGeometry(6, 0.025, 0.02))} />
      <mesh position={[2.58, 2.55, 0.5]} material={plain('#000000', { emissive: ledC, emissiveIntensity: 3 })} geometry={geo('ledR', () => new THREE.BoxGeometry(0.02, 0.025, 5))} />
      {/* the bed in the corner */}
      <group position={[1.85, 0, -0.9]}>
        <Box p={[0, 0.22, 0]} s={[1.3, 0.36, 1.0]} c="#2A2440" r={0.04} />
        <Box p={[0, 0.44, 0.05]} s={[1.28, 0.12, 0.92]} c="#5B7BD6" r={0.06} o={{ r: 1 }} />
        <Box p={[-0.45, 0.53, 0]} s={[0.3, 0.12, 0.6]} c="#F2EEF8" r={0.05} o={{ r: 1 }} />
      </group>
      {/* the TV on its stand, facing Jake, and the console */}
      <group position={[-0.55, 0, 1.15]} rotation={[0, 2.55, 0]}>
        <Box p={[0, 0.25, 0]} s={[1.1, 0.5, 0.4]} c="#1E1C26" r={0.02} />
        <Box p={[0.3, 0.55, 0.0]} s={[0.12, 0.1, 0.3]} c="#F4F4F6" r={0.02} />
        <Box p={[0, 1.02, 0.0]} s={[1.2, 0.7, 0.05]} c="#0A0A10" r={0.01} />
        <mesh position={[0, 1.02, 0.027]} material={game} geometry={geo('momTv', () => new THREE.PlaneGeometry(1.14, 0.64))} />
        <Halo p={[0, 1.02, 0.25]} s={1.4} c="#7A6CFF" i={0.25 * tvFlick} id="momTvGlow" />
      </group>
      <GamingChair yaw={chairYaw(f)} />
      {/* a desk lamp and an energy drink on the shelf by the window */}
      <group position={[1.8, 0.75, -1.2]}>
        <Cyl p={[0, 0.02, 0]} r={0.07} h={0.04} c="#1A1A22" />
        <Halo p={[0, 0.4, 0]} s={0.5} c="#FFC27A" i={0.6} id="momLamp" />
      </group>
    </>
  );
};

export const momClip: ClipDef<{ f: number }> = {
  id: 'joke-mom-3d',
  set: 'custom',
  Set,
  envAt: [0, 1.2, 0],
  remap: makeRemap(),
  character: 'blender',
  cast: [({ t }) => mom(t)],
  camera: camDef(
    {
      az: [[0, 30], [DOOR - 1, 34], [DOOR + 1, 62], [YELL + 4, 58], [IN1, 45], [GYM, 40], [UP, 40], [RUN + 2, 55], [OUT, 60], [165, 50]],
      y: [[0, 1.2], [DOOR - 1, 1.2], [DOOR + 1, 1.45], [IN1, 1.4], [RUN, 1.5], [165, 1.45]],
      dist: [[0, 2.7], [DOOR - 1, 2.8], [DOOR + 1, 3.4], [YELL + 4, 3.2], [IN1, 4.6], [GYM - 2, 4.2], [GYM + 6, 4.0], [UP, 4.4], [RUN + 4, 5.0], [OUT, 4.4], [165, 4.6]],
      ty: [[0, 0.95], [DOOR - 1, 0.95], [DOOR + 1, 1.25], [IN1, 1.05], [RUN, 1.05], [165, 1.1]],
      tx: [[0, 0.2], [DOOR - 1, 0.15], [DOOR + 1, -1.85], [YELL + 4, -1.7], [IN1, -0.3], [GYM, -0.3], [UP, -0.3], [RUN + 2, -0.8], [OUT, -1.3], [165, -0.9]],
      tz: [[0, -0.15], [DOOR + 1, -0.4], [IN1, -0.05], [OUT, -0.2], [165, -0.1]],
      fov: [[0, 40], [165, 40]],
    },
    [[DOOR, 0.6], [YELL, 0.4], [SUNDAY, 0.2], [GYM, 0.25]],
    [DOOR, YELL],
  ),
  state: ({ t, f }: Shot) => ({ body: jake(t), props: { f } }),
  Props: MomProps,
  words: [
    { f: DOOR, text: 'BANG!', x: 260, y: 1500, size: 130, rot: -10, dur: 10 },
    { f: YELL, text: 'JAAAAKE!!!', x: 540, y: 420, size: 170, rot: -5, color: '#FF8AB0', dur: 13 },
    { f: POINTS, text: '4.5 POINTS?!', x: 320, y: 560, size: 96, rot: -6, color: '#FFD3E2', dur: 8 },
    { f: SUNDAY, text: 'ON A SUNDAY?!', x: 360, y: 560, size: 96, rot: 4, color: '#FFD3E2', dur: 14 },
    { f: GYM, text: 'GYM. NOW.', x: 360, y: 560, size: 130, rot: -5, color: '#FF5A64', dur: 20 },
    { f: RUN + 4, text: 'ZOOM', x: 760, y: 1500, size: 120, rot: -8, color: '#FFD064', dur: 14 },
  ],
  shorts: true,
  skirtStiff: 0.75,
  cardLift: 0.12,
  card: { kind: 'ribbon', title: "JAKE'S MOM", start: CARD, pts: 'SUN', unit: '6PM', caption: "JAKE'S STILL UNDER 7", color: PINK, dark: '#A83560', light: '#FFD3E2' },
  fx: fxHits([[DOOR, 0.5], [YELL, 0.3]], { bloom: 0.65 }),
};
