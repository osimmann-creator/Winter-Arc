import React from 'react';
import * as THREE from 'three';
import { RigView } from '../blender/rig';
import { E, clamp, noise1, rng, seg } from '../kit/math';
import { ArmPose, armTrack, blendArm, v } from '../kit/moves';
import { BodySpec, faceTimeline, makeRemap } from '../kit/rig';
import { CastView, ClipDef, Shot } from '../kit/stage';
import { ARM, Box, Cyl, Sign, bodyOf, camDef, fxHits, pelvisY, reach, sitAt, stance, swingArms, walk } from './kit';
import { FONTS, Halo, geo, metric, once, picture, planks, plain, stucco, surface } from './look';
import { turnTo } from './altkit';
import { OnHead } from './wear';

// joke-mom-alt-3d · Jake's Mom, take two. Sunday evening in the living room:
// Jake sunk into the couch with a bag of chips and the game on. Mom comes in
// from the kitchen (24), curlers in, remote in one hand and his gym bag in the
// other. She clicks the TV off (43) and stands right where the screen was.
// JAAAAKE!!! (48): the chips go everywhere. 4.5 POINTS?! (58), ON A SUNDAY?!
// (66), GYM. NOW. (80): she slings him the gym bag, he catches it (90), and
// he's off the couch and out the front door (99-114, SLAM). She turns the TV
// back on, to a workout show, hands on hips. Card 122, the same card.

const ENTER = 24;
const ARRIVE = 40;
const OFF = 43;
const YELL = 48;
const POINTS = 58;
const SUNDAY = 66;
const GYM = 80;
const TOSS = 84;
const CATCH = 91;
const UP = 94;
const RUN = 99;
const DOOR0 = 103;
const OUT = 114;
const SLAM = 117;
const ON = 127;
const CARD = 122;

const PINK = '#EE5982';
const SEAT = { x: 0.45, z: -0.48 };
const MOM_AT = { x: -0.75, z: 0.42 };
const KITCHEN = { x: -2.3, z: -0.9 };
const FRONT = { x: 2.4, z: 0.35 };
const TV = { x: -1.95, z: 1.35 };
const TV_YAW = Math.atan2(SEAT.x - TV.x, SEAT.z - TV.z);
const MOM_YAW = Math.atan2(SEAT.x - MOM_AT.x, SEAT.z - MOM_AT.z);

// ---------------------------------------------------------------- Jake
const munch: ArmPose = { at: [0.02, 0.6, 0.18], axis: [0, 1, 0], pole: [1, -0.7, -0.1], shape: 'grip', palm: [-1, 0, 0] };
const lap: ArmPose = { at: [0.06, 0.02, 0.3], axis: [1, 0, 0.2], pole: [1, -0.5, -0.3], shape: 'grip', palm: [0, 1, 0] };
const dip: ArmPose = { at: [-0.02, 0.1, 0.34], axis: [0, -1, 0.3], pole: [1, -0.5, -0.3], shape: 'grip', palm: [0, -1, 0] };
const hug: ArmPose = { at: [0.08, 0.3, 0.32], axis: [1, 0, 0], pole: [1, -0.6, -0.2], shape: 'grip', palm: [-1, 0, 0] };
const flinch: ArmPose = { at: [0.28, 0.62, 0.3], axis: [0, 1, 0], pole: [1, -0.6, -0.2], shape: 'open', palm: [0, 0, 1] };
const jArmL = armTrack([[0, lap], [YELL - 1, lap, 1], [YELL, ARM.panic, 2], [YELL + 8, ARM.knees, 5], [SUNDAY - 2, flinch, 3], [GYM + 4, ARM.catch, 4], [CATCH + 1, hug, 3]]);
const jArmR = armTrack([[0, dip], [6, munch, 4], [12, dip, 4], [17, munch, 4], [23, dip, 4], [31, munch, 4], [37, dip, 4], [YELL - 1, lap, 1], [YELL, ARM.panic, 2], [YELL + 8, ARM.knees, 5], [SUNDAY - 2, flinch, 3], [GYM + 4, ARM.catch, 4], [CATCH + 1, hug, 3]]);
const jFace = faceTimeline(
  [[0, 'smile'], [8, 'happy'], [20, 'smile'], [OFF, 'wow'], [YELL, 'panic'], [YELL + 8, 'wow'], [POINTS + 2, 'wince'], [SUNDAY + 2, 'panic'], [GYM + 2, 'wow'], [CATCH, 'grit'], [RUN + 3, 'strain']],
  { blinks: [10, 28, 54, 74, 86] },
);
const RUNW = { t0: RUN, t1: OUT, from: [SEAT.x + 0.1, SEAT.z + 0.55] as [number, number], to: [FRONT.x + 0.7, FRONT.z] as [number, number], step: 3, run: true, width: 0.12 };

const jake = (t: number): BodySpec => {
  const fc = jFace(t);
  const sit = sitAt(SEAT.x, SEAT.z, 0, 0.44, 0, 0.52, 0.12);
  const jump = Math.sin(Math.PI * seg(t, YELL, YELL + 5)) * 0.14;
  const atMom = t >= OFF ? 1 : 0;
  if (t < UP) {
    const slouch = t < OFF ? 1 : 1 - E.out(seg(t, OFF, OFF + 5));
    const tvYaw = -0.62;
    fc.gaze = [0, 0.05];
    return bodyOf({
      pelvis: sit.pelvis.clone().add(v(0, jump - 0.05 * slouch, 0.06 * slouch)),
      torso: [-0.28 * slouch + 0.12 * (1 - slouch) + 0.1 * E.out(seg(t, SUNDAY, SUNDAY + 4)) * 0 - 0.1 * E.out(seg(t, YELL, YELL + 3)) * (1 - seg(t, YELL + 6, YELL + 12)), -0.18, 0],
      armL: jArmL(t),
      armR: jArmR(t),
      feet: { L: { ...sit.feet.L, at: sit.feet.L.at.clone().add(v(0, jump * 0.5, 0)) }, R: { ...sit.feet.R, at: sit.feet.R.at.clone().add(v(0, jump * 0.5, 0)) } },
      head: [0.08 * slouch - 0.12 * atMom + 0.12 * E.out(seg(t, POINTS, POINTS + 3)) * (1 - seg(t, SUNDAY + 6, SUNDAY + 10)), tvYaw + 0.18 + 0.05 * Math.sin(t * 0.07) * slouch, 0],
      face: fc,
      shrug: t < OFF ? 0.1 : 0.5,
    });
  }
  // up off the couch with the bag, then out the front door
  const w = walk(t, RUNW);
  const up = E.inOut(seg(t, UP, RUN));
  const standAt = v(SEAT.x + 0.1, pelvisY(1.0), SEAT.z + 0.55);
  const pelvis = t < RUN ? sit.pelvis.clone().lerp(standAt, up) : w.pelvis;
  const st = stance(standAt.x, standAt.z, 0.3, 0.16);
  const feet = t < RUN ? { L: { ...sit.feet.L, at: sit.feet.L.at.clone().lerp(st.L.at, up) }, R: { ...sit.feet.R, at: sit.feet.R.at.clone().lerp(st.R.at, up) } } : w.feet;
  const arms = swingArms(w.phase, w.speed, true);
  fc.gaze = [0, 0];
  return bodyOf({
    pelvis,
    torso: [t < RUN ? 0.25 * up : 0.3, t < RUN ? 0.4 * up : w.yaw, 0],
    armL: hug,
    armR: t < RUN ? hug : blendArm(hug, arms.R, 0.7),
    feet,
    head: [-0.05, t < RUN ? -0.6 * (1 - up) : 0, 0],
    face: fc,
    shrug: 0.3,
  });
};

// ---------------------------------------------------------------- Mom
const MOMW = { t0: ENTER, t1: ARRIVE, from: [KITCHEN.x - 0.2, KITCHEN.z] as [number, number], to: [MOM_AT.x, MOM_AT.z] as [number, number], step: 5, width: 0.12 };
const carry: ArmPose = ARM.carry;
const windUp: ArmPose = { at: [0.42, -0.05, -0.38], axis: [0, -1, -0.3], pole: [1, 0.3, 0.2], shape: 'grip', palm: [0, 0, -1] };
const sling: ArmPose = { at: [0.2, 0.55, 0.55], axis: [0, 0.6, 1], pole: [1, -0.5, -0.2], shape: 'open', palm: [0, 1, 0] };
const remoteUp: ArmPose = { at: [0.25, 0.42, 0.42], axis: [0, 0.3, 1], pole: [1, -0.7, -0.1], shape: 'grip', palm: [-1, 0, 0] };
const mArmL = armTrack([[0, carry], [GYM - 1, carry, 1], [GYM + 1, windUp, 3], [TOSS - 1, sling, 3], [TOSS + 6, ARM.hips, 6]]);
const mArmR = armTrack([[0, remoteUp], [ARRIVE, remoteUp, 1], [YELL - 1, ARM.hips, 3], [POINTS - 2, ARM.point, 3], [SUNDAY - 2, ARM.shake, 3], [GYM - 2, ARM.hips, 4], [SLAM, ARM.hips, 1], [ON - 3, remoteUp, 3], [ON + 8, ARM.hips, 5]]);
const mFace = faceTimeline(
  [[0, 'grit'], [OFF, 'cocky'], [YELL, 'pop'], [YELL + 9, 'grit'], [POINTS, 'strain'], [SUNDAY, 'pop'], [GYM, 'grit'], [CATCH + 2, 'cocky'], [ON, 'smile']],
  { blinks: [30, 56, 76, 108, 128] },
);
const WALK_YAW = Math.atan2(MOM_AT.x - KITCHEN.x, MOM_AT.z - KITCHEN.z);
const TURN1 = SLAM - 3;
const TURN2 = TURN1 + 8;
const YAW1 = MOM_YAW - 1.55;
const YAW2 = MOM_YAW - 3.05;
/** where her feet and hips are, and which way she faces: the walk in, a two-step turn to face him, and after he's gone two turns round to the TV */
const momFeet = (t: number) => {
  if (t < ENTER) {
    return { feet: stance(KITCHEN.x - 0.2, KITCHEN.z, WALK_YAW, 0.15), pelvis: v(KITCHEN.x - 0.2, pelvisY(1.02), KITCHEN.z), yaw: WALK_YAW, walking: false };
  }
  if (t < ARRIVE) {
    const w = walk(t, MOMW);
    return { feet: w.feet, pelvis: w.pelvis, yaw: w.yaw, walking: true, w };
  }
  const end = walk(ARRIVE, MOMW).feet;
  const a = turnTo(t, ARRIVE, end, MOM_AT.x, MOM_AT.z, WALK_YAW, MOM_YAW, 'R', 0.15);
  if (t < TURN1) return { feet: a.feet, pelvis: a.pelvis, yaw: a.yaw, walking: false };
  const b = turnTo(t, TURN1, stance(MOM_AT.x, MOM_AT.z, MOM_YAW, 0.15), MOM_AT.x, MOM_AT.z, MOM_YAW, YAW1, 'R', 0.15);
  if (t < TURN2) return { feet: b.feet, pelvis: b.pelvis, yaw: b.yaw, walking: false };
  const c = turnTo(t, TURN2, stance(MOM_AT.x, MOM_AT.z, YAW1, 0.15), MOM_AT.x, MOM_AT.z, YAW1, YAW2, 'R', 0.15);
  return { feet: c.feet, pelvis: c.pelvis, yaw: c.yaw, walking: false };
};
const mom = (t: number): BodySpec => {
  const fc = mFace(t);
  const m = momFeet(t);
  const walking = m.walking;
  const lean = (t >= YELL && t < YELL + 7 ? 0.25 * Math.sin(Math.PI * seg(t, YELL, YELL + 7)) : 0) + (t >= POINTS && t < GYM ? 0.1 : 0) + (t >= TOSS - 2 && t < TOSS + 4 ? 0.15 * Math.sin(Math.PI * seg(t, TOSS - 2, TOSS + 4)) : 0);
  // she watches him go, head turning to follow
  const watch = t > RUN && t < TURN1 ? clamp((t - RUN) / 6) : t >= TURN1 ? 1 - seg(t, TURN1, TURN1 + 6) : 0;
  const ph = m.w ? swingArms(m.w.phase, m.w.speed) : null;
  fc.gaze = [0, -0.05];
  let b = bodyOf({
    pelvis: walking ? m.pelvis : m.pelvis.clone().add(v(0, 0.004 * Math.sin(t * 0.3), 0)),
    torso: [lean, m.yaw + (t >= TOSS - 4 && t < TOSS + 2 ? -0.35 * Math.sin(Math.PI * seg(t, TOSS - 4, TOSS + 2)) : 0), 0],
    armL: walking && ph ? blendArm(carry, ph.L, 0.25) : mArmL(t),
    armR: walking && ph && t < ARRIVE - 3 ? blendArm(remoteUp, ph.R, 0.2) : mArmR(t),
    feet: m.feet,
    head: [t >= SUNDAY && t < SUNDAY + 6 ? 0.12 : -0.04, (t >= ARRIVE - 1 && t < OFF + 3 ? -1.0 * Math.sin(Math.PI * seg(t, ARRIVE - 1, OFF + 3)) : 0) + 0.8 * watch, 0],
    face: fc,
    shrug: t >= YELL && t < YELL + 8 ? 0.6 : 0.2,
  });
  // the click: she points the remote back over her shoulder at the TV
  if (t >= ARRIVE - 1 && t < OFF + 4) {
    const k = Math.sin(Math.PI * seg(t, ARRIVE - 1, OFF + 4));
    const to = v(TV.x - MOM_AT.x, 0, TV.z - MOM_AT.z).normalize();
    b = reach(b, 'R', v(MOM_AT.x + 0.15 + to.x * 0.45, 1.3, MOM_AT.z + to.z * 0.45), 0.85 * k, 'grip');
  }
  return b;
};

// ---------------------------------------------------------------- props: remote, gym bag, chips, curlers, tags
const Remote: React.FC = () => (
  <group>
    <Box s={[0.17, 0.025, 0.05]} c="#1C1C24" r={0.012} o={{ r: 0.45 }} />
    <mesh position={[0.07, 0.014, 0]} material={plain('#E2384D', { emissive: '#E2384D', emissiveIntensity: 0.5 })} geometry={geo('momAltBtn', () => new THREE.SphereGeometry(0.008, 8, 6))} />
  </group>
);
const GymBag: React.FC = () => (
  <group>
    <mesh rotation={[0, 0, Math.PI / 2]} castShadow material={plain('#1F2B48', { roughness: 0.75 })} geometry={geo('momAltBag', () => new THREE.CapsuleGeometry(0.13, 0.32, 6, 14))} />
    <mesh rotation={[0, 0, Math.PI / 2]} position={[0, 0.005, 0]} material={plain(PINK, { roughness: 0.6 })} geometry={geo('momAltBagStripe', () => new THREE.CylinderGeometry(0.135, 0.135, 0.06, 18, 1, true))} />
    <mesh position={[0, 0.17, 0]} rotation={[Math.PI / 2, 0, 0]} material={plain('#11151F', { roughness: 0.6 })} geometry={geo('momAltStrap', () => new THREE.TorusGeometry(0.12, 0.012, 6, 16, Math.PI))} />
  </group>
);
const ChipBag: React.FC = () => (
  <group>
    <Box s={[0.2, 0.26, 0.07]} c="#F2B42E" r={0.03} o={{ r: 0.35, m: 0.3 }} />
    <Box p={[0, 0.02, 0.036]} s={[0.12, 0.08, 0.005]} c="#D6283C" r={0.01} />
  </group>
);
const Curlers: React.FC = () => (
  <group>
    {[[-0.07, 0.1, 0.02], [0, 0.13, 0.03], [0.07, 0.1, 0.02], [-0.05, 0.11, -0.06], [0.05, 0.11, -0.06], [0, 0.08, -0.1]].map(([x, y, z], i) => (
      <mesh key={i} position={[x, y, z]} rotation={[0, 0, Math.PI / 2]} castShadow material={plain(i % 2 ? '#FF8AB0' : '#7AD0FF', { roughness: 0.4 })} geometry={geo('momAltCurler', () => new THREE.CylinderGeometry(0.03, 0.03, 0.09, 14))} />
    ))}
  </group>
);
const CHIPS = (() => {
  const r = rng(31);
  return Array.from({ length: 22 }, () => ({ vx: (r() - 0.5) * 1.6, vy: 1.4 + r() * 1.6, vz: (r() - 0.2) * 1.2, s: 0.7 + r() * 0.6, spin: r() * 10 }));
})();
const Chips: React.FC<{ f: number }> = ({ f }) => {
  if (f < YELL) return null;
  const dt = (f - YELL) / 30;
  const from = v(SEAT.x + 0.05, 0.75, SEAT.z + 0.3);
  return (
    <>
      {CHIPS.map((c, i) => {
        const y = Math.max(0.01, from.y + c.vy * dt - 4.9 * dt * dt);
        const landed = y <= 0.011;
        return (
          <mesh key={i} position={[from.x + c.vx * Math.min(dt, 0.7), y, from.z + c.vz * Math.min(dt, 0.7)]} rotation={landed ? [-Math.PI / 2, 0, c.spin] : [dt * c.spin, dt * 7, 0]} scale={c.s} castShadow material={plain('#F5C84C', { roughness: 0.6 })} geometry={geo('momAltChip', () => new THREE.CircleGeometry(0.025, 7))} />
        );
      })}
    </>
  );
};
// the gym bag's flight from her hand to his
const bagFly = (f: number) => {
  const u = seg(f, TOSS, CATCH);
  const from = v(MOM_AT.x + 0.25, 1.35, MOM_AT.z - 0.15);
  const to = v(SEAT.x - 0.05, 1.0, SEAT.z + 0.42);
  const p = from.clone().lerp(to, E.inOut(u));
  p.y += 0.55 * Math.sin(Math.PI * u);
  return { p, spin: u * 5 };
};

const MomProps: React.FC<{ shot: Shot; props: { f: number }; rig?: RigView; cast?: CastView[] }> = ({ props: { f }, rig, cast }) => {
  const mHead = cast?.[0]?.rig?.head;
  const mL = cast?.[0]?.rig?.sockets.L;
  const mR = cast?.[0]?.rig?.sockets.R;
  const jHead = rig?.head;
  const jR = rig?.sockets.R;
  const jL = rig?.sockets.L;
  const InHand = ({ s, children, off = [0, -0.06, 0] }: { s?: { pos: THREE.Vector3; q: THREE.Quaternion }; children: React.ReactNode; off?: [number, number, number] }) =>
    s ? (
      <group position={s.pos} quaternion={s.q}>
        <group position={off}>{children}</group>
      </group>
    ) : null;
  let bag: React.ReactNode = null;
  if (f < TOSS) bag = <InHand s={mL} off={[0, -0.18, 0]}><GymBag /></InHand>;
  else if (f < CATCH) {
    const { p, spin } = bagFly(f);
    bag = (
      <group position={p} rotation={[0.3, spin, 0.4 * Math.sin(spin)]}>
        <GymBag />
      </group>
    );
  } else if (jL && jR) {
    bag = (
      <group position={jL.pos.clone().lerp(jR.pos, 0.5).add(v(0, 0.02, 0.06))} rotation={[0, 0.2, 0]}>
        <GymBag />
      </group>
    );
  }
  const chipFall = seg(f, YELL, YELL + 12);
  return (
    <>
      {bag}
      <InHand s={mR} off={[0, -0.03, 0.02]}>
        <group rotation={[0, 0, -Math.PI / 2]}>
          <Remote />
        </group>
      </InHand>
      {f < YELL ? (
        <InHand s={rig?.sockets.L} off={[0.0, -0.03, 0.06]}>
          <group rotation={[0.2, 0, -1.4]}>
            <ChipBag />
          </group>
        </InHand>
      ) : (
        <group position={[SEAT.x + 0.4 * chipFall + 0.2, 0.52 * (1 - chipFall) + 0.04, SEAT.z + 0.35 + 0.4 * chipFall]} rotation={[-1.4 * chipFall, 0.6, 0.3 + 1.2 * chipFall]}>
          <ChipBag />
        </group>
      )}
      <Chips f={f} />
      {jR && f < YELL && (f % 11 < 5) && (
        <mesh position={jR.pos.clone().add(v(0, 0.03, 0.02))} material={plain('#F5C84C', { roughness: 0.6 })} geometry={geo('momAltChip', () => new THREE.CircleGeometry(0.025, 7))} />
      )}
      {mHead && (
        <OnHead head={mHead} at={[0, 0.07, -0.02]}>
          <Curlers />
        </OnHead>
      )}
      {jHead && f < ARRIVE - 2 && (
        <group position={[jHead.pos.x, jHead.pos.y + 0.36, jHead.pos.z]} scale={E.back(seg(f, 3, 8)) * (1 - seg(f, ARRIVE - 5, ARRIVE - 2))}>
          <Sign w={0.46} h={0.15} text="JAKE" bg="#F2853A" fg="#FFFFFF" depth={0.03} glow={0.2} radius={40} />
        </group>
      )}
      {mHead && f >= ENTER + 4 && f < ARRIVE - 2 && (
        <group position={[mHead.pos.x, mHead.pos.y + 0.42, mHead.pos.z]} scale={E.back(seg(f, ENTER + 4, ENTER + 9))}>
          <Sign w={0.78} h={0.15} text="JAKE'S MOM" bg={PINK} fg="#FFFFFF" depth={0.03} glow={0.2} radius={40} />
        </group>
      )}
    </>
  );
};

// ---------------------------------------------------------------- the living room
const gameTex = () =>
  picture('momalt-game', 512, 288, (c, w, h) => {
    c.fillStyle = '#C9894A';
    c.fillRect(0, 0, w, h);
    c.strokeStyle = '#FFFFFF';
    c.lineWidth = 4;
    c.strokeRect(20, 30, w - 40, h - 60);
    c.beginPath();
    c.moveTo(w / 2, 30);
    c.lineTo(w / 2, h - 30);
    c.stroke();
    c.beginPath();
    c.arc(w / 2, h / 2, 40, 0, Math.PI * 2);
    c.stroke();
    c.fillStyle = '#16233F';
    c.fillRect(0, 0, w, 24);
    c.fillStyle = '#FFFFFF';
    c.font = `20px ${FONTS.title}`;
    c.fillText('BKN 98  ·  BOS 97   4TH 0:42', 12, 18);
    for (let i = 0; i < 10; i++) {
      c.fillStyle = i < 5 ? '#FFFFFF' : '#16233F';
      c.beginPath();
      c.arc(140 + (i % 5) * 50 + (i < 5 ? 0 : 60), 110 + (i < 5 ? 0 : 60) + (i % 2) * 30, 12, 0, Math.PI * 2);
      c.fill();
    }
  });
const workoutTex = () =>
  picture('momalt-workout', 512, 288, (c, w, h) => {
    const g = c.createLinearGradient(0, 0, w, h);
    g.addColorStop(0, '#FF7AA8');
    g.addColorStop(1, '#7A3CF0');
    c.fillStyle = g;
    c.fillRect(0, 0, w, h);
    c.fillStyle = '#FFFFFF';
    c.textAlign = 'center';
    c.font = `64px ${FONTS.title}`;
    c.fillText('SUNDAY', w / 2, h * 0.42);
    c.font = `78px ${FONTS.title}`;
    c.fillText('SWEAT', w / 2, h * 0.75);
  });
const snowTex = () =>
  picture('momalt-snow', 256, 512, (c, w, h, r) => {
    const g = c.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#16224A');
    g.addColorStop(0.7, '#3A5488');
    g.addColorStop(0.71, '#DCE6F6');
    g.addColorStop(1, '#C3D2EA');
    c.fillStyle = g;
    c.fillRect(0, 0, w, h);
    for (let i = 0; i < 90; i++) {
      c.fillStyle = `rgba(255,255,255,${0.4 + r() * 0.5})`;
      c.fillRect(r() * w, r() * h * 0.7, 2, 2);
    }
  });

const Couch: React.FC = () => {
  const fab = '#5D7A6A';
  const dark = '#4A6455';
  return (
    <group position={[0.25, 0, -0.6]}>
      <Box p={[0, 0.22, 0]} s={[2.1, 0.3, 0.85]} c={dark} r={0.06} o={{ r: 0.95 }} />
      {[-0.5, 0.5].map((x) => (
        <Box key={x} p={[x, 0.42, 0.05]} s={[1.0, 0.14, 0.72]} c={fab} r={0.07} o={{ r: 1 }} />
      ))}
      <Box p={[0, 0.68, -0.34]} s={[2.1, 0.62, 0.2]} c={dark} r={0.08} o={{ r: 0.95 }} />
      {[-1, 1].map((s) => (
        <Box key={s} p={[s * 1.0, 0.52, 0.0]} s={[0.2, 0.34, 0.85]} c={dark} r={0.08} o={{ r: 0.95 }} />
      ))}
      <Box p={[-0.65, 0.62, -0.2]} s={[0.42, 0.36, 0.14]} c="#E6B45A" r={0.07} rot={[-0.25, 0.2, 0.1]} o={{ r: 1 }} />
      <Box p={[0.75, 0.62, -0.2]} s={[0.38, 0.34, 0.14]} c="#C95B4A" r={0.07} rot={[-0.25, -0.2, -0.08]} o={{ r: 1 }} />
    </group>
  );
};

const Set: React.FC<{ f: number }> = ({ f }) => {
  const floor = surface('momAltFloor', planks({ hue: 30, light: 46, sat: 30, n: 8, seed: 21, gloss: 1 }), { roughness: 0.5, bumpScale: 0.4 });
  const wall = surface('momAltWall', stucco('#B9A788', 41), { roughness: 0.95, bumpScale: 0.3 });
  const game = once('momAltGame', () => new THREE.MeshBasicMaterial({ map: gameTex(), toneMapped: false }));
  const workout = once('momAltWorkout', () => new THREE.MeshBasicMaterial({ map: workoutTex(), toneMapped: false }));
  const snow = once('momAltSnow', () => new THREE.MeshBasicMaterial({ map: snowTex() }));
  const tvOn = f < OFF ? 1 : f < ON ? 0 : E.out(seg(f, ON, ON + 2));
  const flick = (0.85 + 0.15 * noise1(f * 0.6, 7)) * tvOn;
  const door = f < DOOR0 ? 0 : f < SLAM - 3 ? 1.5 * E.out(seg(f, DOOR0, DOOR0 + 4)) : 1.5 * (1 - E.in(seg(f, SLAM - 3, SLAM)));
  const outside = door / 1.5;
  const kitchenK = 1;
  return (
    <>
      <color attach="background" args={['#0B0A10']} />
      {/* light: warm lamps and the kitchen glow, the TV's cool flicker on the couch, cold blue from the open front door */}
      <hemisphereLight args={['#FFE7C8', '#3A2E28', 0.75]} />
      <pointLight position={[1.6, 1.6, -1.2]} color="#FFC27A" intensity={5} distance={0} decay={2} castShadow shadow-mapSize={[1024, 1024]} shadow-bias={-0.0005} />
      <directionalLight position={[1.0, 3.5, 4.5]} color="#FFE9D2" intensity={1.0} castShadow shadow-mapSize={[2048, 2048]} shadow-bias={-0.0004} shadow-normalBias={0.02} />
      <pointLight position={[TV.x + 0.5, 1.0, TV.z - 0.5]} color={f < ON ? '#8FB4FF' : '#FF8FC0'} intensity={5 * flick} distance={0} decay={2} />
      <spotLight position={[KITCHEN.x - 1.0, 2.1, KITCHEN.z]} target-position={[-0.6, 0, 0.0]} angle={0.6} penumbra={0.5} color="#FFD29A" intensity={35 * kitchenK} distance={0} decay={2} castShadow />
      {outside > 0.01 && <pointLight position={[FRONT.x - 0.3, 1.6, FRONT.z]} color="#9EC0FF" intensity={6 * outside} distance={0} decay={2} />}
      {/* floor, rug, walls */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} material={floor} receiveShadow geometry={geo('momAltFloorGeo', () => metric(new THREE.PlaneGeometry(10, 10), 1.8))} />
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[-0.2, 0.004, 0.35]} receiveShadow geometry={geo('momAltRug', () => new THREE.PlaneGeometry(2.8, 1.8))} material={plain('#8C3B3B', { roughness: 1 })} />
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[-0.2, 0.006, 0.35]} geometry={geo('momAltRug2', () => new THREE.PlaneGeometry(2.5, 1.5))} material={plain('#C9A877', { roughness: 1 })} />
      <mesh position={[0, 1.5, -2.0]} material={wall} receiveShadow geometry={geo('momAltBack', () => metric(new THREE.PlaneGeometry(6, 3), 1.6))} />
      {/* left wall with the kitchen doorway */}
      <mesh position={[-2.3, 1.5, KITCHEN.z - 0.5 - 0.75]} rotation={[0, Math.PI / 2, 0]} material={wall} receiveShadow geometry={geo('momAltL1', () => metric(new THREE.PlaneGeometry(1.5, 3), 1.6))} />
      <mesh position={[-2.3, 1.5, KITCHEN.z + 0.5 + 2.0]} rotation={[0, Math.PI / 2, 0]} material={wall} receiveShadow geometry={geo('momAltL2', () => metric(new THREE.PlaneGeometry(4, 3), 1.6))} />
      <mesh position={[-2.3, 2.55, KITCHEN.z]} rotation={[0, Math.PI / 2, 0]} material={wall} geometry={geo('momAltL3', () => metric(new THREE.PlaneGeometry(1.0, 0.9), 1.6))} />
      <mesh position={[-3.4, 1.5, KITCHEN.z]} rotation={[0, Math.PI / 2, 0]} material={plain('#F1D9AE', { roughness: 0.9 })} geometry={geo('momAltKitchen', () => new THREE.PlaneGeometry(3, 3))} />
      <mesh position={[-2.85, 0.003, KITCHEN.z]} rotation={[-Math.PI / 2, 0, 0]} material={plain('#E9E2D6', { roughness: 0.5 })} geometry={geo('momAltKFloor', () => new THREE.PlaneGeometry(1.2, 2))} />
      <Box p={[-3.2, 0.45, KITCHEN.z + 0.2]} s={[0.5, 0.9, 1.2]} c="#F4F1EA" r={0.02} />
      {/* right wall with the front door */}
      <mesh position={[FRONT.x, 1.5, FRONT.z - 0.5 - 1.5]} rotation={[0, -Math.PI / 2, 0]} material={wall} receiveShadow geometry={geo('momAltR1', () => metric(new THREE.PlaneGeometry(3, 3), 1.6))} />
      <mesh position={[FRONT.x, 1.5, FRONT.z + 0.5 + 1.5]} rotation={[0, -Math.PI / 2, 0]} material={wall} receiveShadow geometry={geo('momAltR2', () => metric(new THREE.PlaneGeometry(3, 3), 1.6))} />
      <mesh position={[FRONT.x, 2.55, FRONT.z]} rotation={[0, -Math.PI / 2, 0]} material={wall} geometry={geo('momAltR3', () => metric(new THREE.PlaneGeometry(1.0, 0.9), 1.6))} />
      <mesh position={[FRONT.x + 1.2, 1.5, FRONT.z]} rotation={[0, -Math.PI / 2, 0]} material={snow} geometry={geo('momAltOutside', () => new THREE.PlaneGeometry(3, 3))} />
      {[-1, 1].map((s) => (
        <Box key={s} p={[FRONT.x - 0.02, 1.05, FRONT.z + s * 0.5]} s={[0.08, 2.1, 0.06]} c="#F4F1EA" r={0.01} />
      ))}
      <Box p={[FRONT.x - 0.02, 2.1, FRONT.z]} s={[0.08, 0.06, 1.06]} c="#F4F1EA" r={0.01} />
      {/* the door, hinged at its back edge, swinging into the room toward the back wall */}
      <group position={[FRONT.x, 0, FRONT.z - 0.47]} rotation={[0, -door, 0]}>
        <Box p={[-0.02, 1.03, 0.46]} s={[0.05, 2.04, 0.9]} c="#7A2E2A" r={0.01} />
        <mesh position={[-0.06, 1.0, 0.82]} material={plain('#C9A64A', { metalness: 0.9, roughness: 0.3 })} geometry={geo('momAltKnob', () => new THREE.SphereGeometry(0.03, 12, 10))} />
        <Sign p={[-0.05, 1.6, 0.46]} rot={[0, -Math.PI / 2, 0]} w={0.36} h={0.36} text="HOME" bg="#2D6A4F" fg="#FFFFFF" depth={0.01} />
      </group>
      {/* coat hooks by the door */}
      <Box p={[FRONT.x - 0.04, 1.65, FRONT.z - 0.9]} s={[0.04, 0.08, 0.5]} c="#5E4630" r={0.01} />
      <Box p={[FRONT.x - 0.12, 1.35, FRONT.z - 0.8]} s={[0.12, 0.6, 0.3]} c="#2A3F6A" r={0.05} />
      {/* the window and the lamp behind the couch */}
      <group position={[-0.6, 1.65, -1.97]}>
        <Box s={[1.1, 1.0, 0.06]} c="#F4F1EA" r={0.01} />
        <mesh position={[0, 0, 0.035]} material={snow} geometry={geo('momAltWin', () => new THREE.PlaneGeometry(1.0, 0.9))} />
        <Box p={[0, 0, 0.045]} s={[0.03, 0.9, 0.01]} c="#F4F1EA" r={0.003} />
      </group>
      <group position={[1.7, 0, -1.4]}>
        <Cyl p={[0, 0.7, 0]} r={0.015} h={1.4} c="#2A2A2E" />
        <Cyl p={[0, 1.5, 0]} r={0.12} r2={0.2} h={0.26} c="#F4E3C2" o={{ r: 0.9, emissive: '#FFC27A', emissiveIntensity: 0.6 } as never} />
        <Halo p={[0, 1.5, 0.05]} s={0.7} c="#FFC27A" i={0.35} id="momAltLamp" />
      </group>
      {/* the calendar by the window */}
      <Sign p={[0.55, 1.85, -1.98]} rot={[0, 0, 0.04]} w={0.32} h={0.36} text="SUN 6PM" bg="#FFF6EA" fg={PINK} depth={0.005} />
      {/* coffee table */}
      <group position={[0.35, 0, 0.62]}>
        <Box p={[0, 0.38, 0]} s={[1.0, 0.05, 0.5]} c="#6B4630" r={0.015} />
        {[[-0.45, -0.2], [0.45, -0.2], [-0.45, 0.2], [0.45, 0.2]].map(([x, z], i) => (
          <Cyl key={i} p={[x, 0.18, z]} r={0.02} h={0.36} c="#4A3020" />
        ))}
        <Cyl p={[-0.25, 0.46, 0.05]} r={0.04} h={0.12} c="#3C8DFF" />
      </group>
      {/* the TV on its stand, angled at the couch */}
      <group position={[TV.x, 0, TV.z]} rotation={[0, TV_YAW, 0]}>
        <Box p={[0, 0.25, 0]} s={[1.2, 0.5, 0.42]} c="#2A231E" r={0.02} />
        <Box p={[0, 1.05, -0.02]} s={[1.24, 0.72, 0.05]} c="#0A0A10" r={0.01} />
        <mesh position={[0, 1.05, 0.006]} material={f < OFF ? game : f >= ON ? workout : plain('#07070B', { roughness: 0.2, metalness: 0.3 })} geometry={geo('momAltTv', () => new THREE.PlaneGeometry(1.16, 0.65))} />
        {tvOn > 0.01 && <Halo p={[0, 1.05, 0.25]} s={1.4} c={f < ON ? '#7AA2FF' : '#FF8FC0'} i={0.22 * flick} id="momAltTvGlow" />}
      </group>
      <Couch />
      {/* a plant in the corner */}
      <group position={[-1.9, 0, -1.6]}>
        <Cyl p={[0, 0.18, 0]} r={0.16} r2={0.2} h={0.36} c="#C46A3C" />
        {[0, 1, 2, 3, 4].map((i) => (
          <mesh key={i} position={[0.1 * Math.cos(i * 1.3), 0.7 + 0.08 * i, 0.1 * Math.sin(i * 1.3)]} rotation={[0.3 * Math.cos(i), i * 1.3, 0.5]} material={plain('#3F8A4F', { roughness: 0.8, side: THREE.DoubleSide })} geometry={geo('momAltLeaf', () => new THREE.SphereGeometry(0.2, 10, 6))} scale={[0.5, 1.2, 0.18]} />
        ))}
      </group>
    </>
  );
};

// the over-the-shoulder shot on Mom: the camera sits behind Jake's head
const OTS = { az: (MOM_YAW * 180) / Math.PI, tx: MOM_AT.x + 0.15, tz: MOM_AT.z, ty: 1.5 };

export const momAlt: ClipDef<{ f: number }> = {
  id: 'joke-mom-alt-3d',
  set: 'custom',
  Set,
  envAt: [0, 1.2, 0],
  remap: makeRemap(),
  character: 'blender',
  cast: [({ t }) => mom(t)],
  camera: camDef(
    {
      az: [[0, 14], [ENTER - 1, 10], [ENTER, 38], [ARRIVE - 3, 24], [ARRIVE - 2, OTS.az], [POINTS + 7, OTS.az + 4], [POINTS + 8, 6], [GYM - 9, 4], [GYM - 8, OTS.az], [TOSS + 2, OTS.az + 3], [TOSS + 3, 8], [UP, 6], [RUN + 2, -4], [OUT, -10], [OUT + 1, OTS.az], [165, OTS.az - 4]],
      y: [[0, 1.45], [ENTER - 1, 1.5], [ENTER, 1.5], [ARRIVE - 3, 1.5], [ARRIVE - 2, 1.92], [POINTS + 7, 1.9], [POINTS + 8, 1.4], [GYM - 9, 1.4], [GYM - 8, 1.92], [TOSS + 2, 1.9], [TOSS + 3, 1.2], [UP, 1.3], [RUN + 2, 1.45], [OUT, 1.5], [OUT + 1, 1.6], [165, 1.6]],
      dist: [[0, 2.9], [ENTER - 1, 2.6], [ENTER, 3.6], [ARRIVE - 3, 3.8], [ARRIVE - 2, 2.9], [POINTS + 7, 2.6], [POINTS + 8, 2.5], [GYM - 9, 2.3], [GYM - 8, 2.9], [TOSS + 2, 2.8], [TOSS + 3, 2.9], [UP, 3.3], [RUN + 2, 4.2], [OUT, 4.6], [OUT + 1, 3.0], [CARD, 3.1], [165, 3.3]],
      ty: [[0, 0.85], [ENTER - 1, 0.9], [ENTER, 1.2], [ARRIVE - 3, 1.15], [ARRIVE - 2, OTS.ty], [POINTS + 7, OTS.ty], [POINTS + 8, 0.95], [GYM - 9, 0.95], [GYM - 8, OTS.ty], [TOSS + 2, OTS.ty], [TOSS + 3, 0.95], [UP, 1.0], [RUN + 2, 1.05], [OUT, 1.1], [OUT + 1, 1.3], [165, 1.3]],
      tx: [[0, 0.35], [ENTER - 1, 0.4], [ENTER, -1.95], [ARRIVE - 3, -0.85], [ARRIVE - 2, OTS.tx], [POINTS + 7, OTS.tx], [POINTS + 8, 0.42], [GYM - 9, 0.42], [GYM - 8, OTS.tx], [TOSS + 2, OTS.tx], [TOSS + 3, 0.35], [UP, 0.45], [RUN + 2, 1.0], [OUT, 2.0], [OUT + 1, -0.95], [165, -1.05]],
      tz: [[0, -0.3], [ENTER - 1, -0.3], [ENTER, -0.7], [ARRIVE - 3, 0.25], [ARRIVE - 2, OTS.tz], [POINTS + 7, OTS.tz], [POINTS + 8, -0.25], [GYM - 9, -0.25], [GYM - 8, OTS.tz], [TOSS + 2, OTS.tz], [TOSS + 3, -0.15], [UP, -0.05], [RUN + 2, 0.15], [OUT, 0.35], [OUT + 1, 0.65], [165, 0.75]],
      fov: [[0, 40], [165, 40]],
    },
    [[OFF, 0.15], [YELL, 0.5], [SUNDAY, 0.25], [GYM, 0.3], [CATCH, 0.2], [SLAM, 0.4]],
    [YELL, SLAM],
  ),
  state: ({ t, f }: Shot) => ({ body: jake(t), props: { f } }),
  Props: MomProps,
  words: [
    { f: 8, text: 'crunch', x: 760, y: 980, size: 70, rot: 8, color: '#FFD064', dur: 8 },
    { f: OFF, text: 'click.', x: 300, y: 1240, size: 80, rot: -6, color: '#FFFFFF', dur: 6 },
    { f: YELL, text: 'JAAAAKE!!!', x: 540, y: 420, size: 170, rot: -5, color: '#FF8AB0', dur: 10 },
    { f: POINTS, text: '4.5 POINTS?!', x: 540, y: 470, size: 110, rot: -6, color: '#FFD3E2', dur: 8 },
    { f: SUNDAY, text: 'ON A SUNDAY?!', x: 540, y: 470, size: 110, rot: 4, color: '#FFD3E2', dur: 12 },
    { f: GYM, text: 'GYM. NOW.', x: 540, y: 470, size: 140, rot: -5, color: '#FF5A64', dur: 16 },
    { f: RUN + 3, text: 'ZOOM', x: 760, y: 1500, size: 120, rot: -8, color: '#FFD064', dur: 10 },
    { f: SLAM, text: 'SLAM', x: 790, y: 1480, size: 120, rot: 8, color: '#FFFFFF', dur: 8 },
  ],
  shorts: true,
  skirtStiff: 0.75,
  cardLift: 0.12,
  card: { kind: 'ribbon', title: "JAKE'S MOM", start: CARD, pts: 'SUN', unit: '6PM', caption: "JAKE'S STILL UNDER 7", color: PINK, dark: '#A83560', light: '#FFD3E2' },
  fx: fxHits([[YELL, 0.5], [SLAM, 0.3]], { bloom: 0.65 }),
};
