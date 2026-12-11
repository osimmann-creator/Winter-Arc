import { createPortal } from '@react-three/fiber';
import React, { useMemo } from 'react';
import * as THREE from 'three';
import { RigView } from '../blender/rig';
import { E, Key, clamp, keys, rng, seg } from '../kit/math';
import { ArmPose, blendArm, v } from '../kit/moves';
import { BodySpec, faceTimeline, makeRemap } from '../kit/rig';
import { CastView, ClipDef, Shot } from '../kit/stage';
import { ARM, Ball, Box, Cyl, INK, Sign, bodyOf, camDef, footAt, fxHits, mat, pelvisY, reach, signTex, swingArms, walk } from './kit';
import { FONTS, Halo, Slab, Snowfall, WetGround, blot, glow, grain, once, paint, picture, plain } from './look';
import { Cap, OnHead } from './wear';

// joke-finalcall-3d · Final Call. A bright airport gate on a winter
// afternoon, low sun pouring through the big windows, the plane waiting
// outside. The gate agent barks FINAL CALL! into his mic (2) and the jet
// bridge doors start to slide shut (6). Osim sprints in with his roller bag
// (6-44, ZOOM! 16), flings the bag through the gap and dives after it (46-58),
// the doors SHUNK! shut behind his heels (62). The agent stamps his boarding
// pass and the HOAT GUARANTEE stamp slams onto the screen (74-82). Card at 120.

const CLOSE0 = 6;
const SLAM0 = 56;
const SHUT = 62;
const FLING = 44;
const DIVE = 46;
const STAMP = 74;
const CARD = 120;

// ---------------------------------------------------------------- the gate
const WALL_Z = -3.0; // the window wall's inside face
const WALL_T = 0.3;
const X0 = 0.6; // the jet bridge door's middle
const HW = 0.72; // half the door's opening
const DH = 2.3; // the door's height
const PW = HW + 0.06; // a door panel's width
const CEIL = 4.0;
const WIN_X: [number, number] = [-7.4, -0.4]; // the windows run along here
const WIN_Y: [number, number] = [0.42, 3.55];
const MULLIONS = [-7.4, -6.1, -4.8, -3.5, -2.2, -0.9];
const PODIUM = v(-0.95, 0, -2.1);
const PASS = v(-0.98, 1.075, -1.98); // the boarding pass on the counter
const STAMP_AT = v(-0.62, 1.075, -2.12); // the rubber stamp, waiting

/** half the gap between the door panels: they creep shut, then slam */
const gapAt = (f: number) => {
  if (f < CLOSE0) return HW;
  if (f < SLAM0) return HW - (HW - 0.3) * ((f - CLOSE0) / (SLAM0 - CLOSE0));
  return 0.3 * (1 - seg(f, SLAM0, SHUT) ** 3);
};
/** the FINAL CALL bar blinks every 8 frames */
const blinkOn = (f: number) => f >= 4 && f < 112 && Math.floor((f - 4) / 8) % 2 === 0;

// ---------------------------------------------------------------- Osim: the sprint, the fling, the dive
const RUN = { t0: 4, t1: 56, from: [0.2, 3.9] as [number, number], to: [0.5, -1.8] as [number, number], step: 4, run: true };
const runAt = (t: number) => walk(Math.min(t, DIVE), RUN);
const at46 = walk(DIVE, RUN);
const DOOR_AIM = v(X0 + 0.05, 0, WALL_Z - 0.6);
const DIR = (() => {
  const d = v(DOOR_AIM.x - at46.ground.x, 0, DOOR_AIM.z - at46.ground.z);
  return d.normalize();
})();
const DIVE_YAW = Math.atan2(DIR.x, DIR.z);
const SIDE = v(Math.cos(DIVE_YAW), 0, -Math.sin(DIVE_YAW)); // his left
/** how far along the dive he is, in metres from the launch point */
const diveS = (t: number) => {
  const d = clamp(t - DIVE, 0, 20);
  return 0.15 * d + 0.0085 * d * d;
};
const diveH: Key[] = [[DIVE, 0.99], [49, 1.1, E.out], [55, 0.66, E.in], [58, 0.3, E.in], [61, 0.2, E.out]];
const divePitch: Key[] = [[FLING, 0.25], [DIVE, 0.55, E.in], [49.5, 1.38, E.out], [58, 1.5], [61, 1.56]];
const superman: ArmPose = { at: [0.2, 1.16, 0.26], axis: [0, 1, 0], pole: [1, 0, -0.3], shape: 'open', palm: [0, 0, 1] };
/** where he is in the world (real metres): for the agent's eyes */
const osimAt = (t: number) => {
  if (t < DIVE) {
    const g = runAt(t).ground;
    return v(g.x, 1.0, g.z);
  }
  const s = diveS(t);
  return v(at46.ground.x + DIR.x * s, keys(diveH, t), at46.ground.z + DIR.z * s);
};
const osimFace = faceTimeline([[0, 'grit'], [FLING - 2, 'pop'], [DIVE + 2, 'panic']], { blinks: [22] });

/** the roller bag: pulled behind him on its wheels, then flung through the gap */
const BAG_TILT = 0.82; // leaned back toward his hand while it rolls
const bagAt = (t: number) => {
  if (t < FLING) {
    const w = runAt(t);
    const back = v(Math.sin(w.yaw), 0, Math.cos(w.yaw)).multiplyScalar(-1);
    const right = v(-Math.cos(w.yaw), 0, Math.sin(w.yaw));
    const bounce = 0.012 * Math.abs(Math.sin(Math.PI * w.phase));
    const wheels = v(w.ground.x, 0.04 + bounce, w.ground.z).add(back.multiplyScalar(0.92)).add(right.multiplyScalar(0.3));
    return { wheels, yaw: w.yaw, tilt: BAG_TILT, spin: 0 };
  }
  // let go: it rights itself and skids along the floor, ahead of him, through the doors
  const w = runAt(FLING);
  const back = v(Math.sin(w.yaw), 0, Math.cos(w.yaw)).multiplyScalar(-1);
  const right = v(-Math.cos(w.yaw), 0, Math.sin(w.yaw));
  const start = v(w.ground.x, 0.04, w.ground.z).add(back.multiplyScalar(0.92)).add(right.multiplyScalar(0.3));
  const d = clamp(t - FLING, 0, 24);
  const s = 0.55 * d - 0.004 * d * d;
  const aim = v(X0 - 0.08 - start.x, 0, WALL_Z - 2 - start.z).normalize();
  const hop = Math.sin(Math.PI * seg(t, FLING, FLING + 5)) * 0.18;
  return { wheels: start.clone().add(aim.multiplyScalar(s)).add(v(0, hop, 0)), yaw: Math.atan2(aim.x, aim.z), tilt: BAG_TILT * (1 - E.out(seg(t, FLING, FLING + 4))), spin: 0.9 * E.out(seg(t, FLING, FLING + 10)) };
};
/** the top of the bag's handle (his right hand holds it) */
const handleOf = (b: ReturnType<typeof bagAt>) => {
  const fwd = v(Math.sin(b.yaw), 0, Math.cos(b.yaw));
  return b.wheels.clone().add(fwd.multiplyScalar(Math.sin(b.tilt) * 1.0)).add(v(0, Math.cos(b.tilt) * 1.0, 0));
};

const osimBody = (t: number): BodySpec => {
  const run = runAt(t);
  const arms = swingArms(run.phase, run.speed, true);
  if (t < FLING) {
    const b = bodyOf({ pelvis: run.pelvis, torso: [0.26 * run.speed, run.yaw, 0], armL: arms.L, armR: ARM.hang, feet: run.feet, head: [-0.12, 0, 0], face: osimFace(t) });
    return reach(b, 'R', handleOf(bagAt(t)).add(v(0, 0.02, 0)), 1, 'grip');
  }
  // the fling and the dive: up off one foot, flat out, arms ahead, then a belly slide on the far side
  const k = E.sine(seg(t, FLING, DIVE + 3));
  const s = diveS(t);
  const h = keys(diveH, t);
  const base = t < DIVE ? v(run.pelvis.x, 0, run.pelvis.z) : v(at46.ground.x + DIR.x * s, 0, at46.ground.z + DIR.z * s);
  const pelvis = v(base.x, t < DIVE ? run.pelvis.y : pelvisY(h), base.z);
  const pitch = keys(divePitch, t);
  const yaw = run.yaw + (DIVE_YAW - run.yaw) * k;
  const fling: ArmPose = { at: [-0.05, 0.4, 0.6], axis: [0, 1, 0], pole: [1, -0.5, -0.3], shape: 'open', palm: [0, -0.3, 1] };
  const armR = t < DIVE ? blendArm(ARM.hang, fling, E.out(seg(t, FLING, FLING + 2))) : blendArm(fling, superman, E.sine(seg(t, DIVE, DIVE + 4)));
  const armL = blendArm(arms.L, superman, E.sine(seg(t, FLING + 1, DIVE + 4)));
  // legs trail out behind, toes pointed, a little flutter
  const trail = (side: number) => {
    const real = v(base.x, h, base.z);
    const kick = 0.06 * Math.sin((t - DIVE) * 1.3 + side);
    return real.clone().add(DIR.clone().multiplyScalar(-1.12)).add(SIDE.clone().multiplyScalar(0.1 * side)).add(v(0, 0.18 + kick, 0));
  };
  const kf = E.sine(seg(t, DIVE, DIVE + 4));
  const foot = (side: number, ft: BodySpec['feet']['L']) => {
    if (kf <= 0) return ft;
    const now = v(ft.at.x, 0, ft.at.z);
    const tp = trail(side);
    const goal = now.lerp(tp, kf);
    goal.y = (1 - kf) * 0.1 + kf * tp.y;
    return footAt(goal, yaw, 2.4 * kf);
  };
  const b = bodyOf({
    pelvis,
    torso: [pitch, yaw, 0],
    armL,
    armR,
    feet: { L: foot(1, run.feet.L), R: foot(-1, run.feet.R) },
    head: [-0.55 * kf, 0, 0],
    face: osimFace(t),
    shrug: 0.14,
  });
  if (t < FLING + 2) reach(b, 'R', handleOf(bagAt(FLING)).add(v(0, 0.02, 0)), 1 - seg(t, FLING, FLING + 2), 'grip');
  return b;
};

// ---------------------------------------------------------------- the gate agent (cast)
const AGENT = v(-0.95, 0, -2.66);
const AGENT_YAW = 0.32;
const agentFace = faceTimeline(
  [[0, 'grit'], [4, 'breath'], [7, 'grit'], [11, 'breath'], [14, 'grit'], [18, 'breath'], [22, 'grit'], [27, 'breath'], [31, 'grit'], [FLING, 'wow'], [52, 'panic'], [SHUT, 'wince'], [66, 'grit'], [STAMP, 'cocky']],
  { blinks: [38, 96, 110] },
);
const mic: ArmPose = { at: [0.06, 0.52, 0.36], axis: [0, 1, 0.3], pole: [1, -0.7, -0.2], shape: 'grip' };
const raise: ArmPose = { at: [0.3, 1.12, 0.32], axis: [0, 1, 0], pole: [1, -0.4, -0.3], shape: 'grip' };
const proud: ArmPose = { at: [0.28, 0.58, 0.46], axis: [0, 1, 0], pole: [1, -0.6, 0], shape: 'fist' };
const REST = v(-1.18, 1.07, -2.22); // his right hand resting on the counter
const agentBody = (t: number): BodySpec => {
  const turn = E.sine(seg(t, 46, 54)) * (1 - E.sine(seg(t, 64, 70)));
  const yaw = AGENT_YAW + 0.75 * turn;
  // eyes on Osim while he runs and dives, on the doors when they shut, then on us
  const o = osimAt(t);
  const want = Math.atan2(o.x - AGENT.x, o.z - AGENT.z);
  const follow = seg(t, 12, 18) * (1 - seg(t, 60, 64));
  const toDoor = Math.atan2(X0 - AGENT.x, WALL_Z - AGENT.z);
  let headYaw = follow * clamp(want - yaw, -1.2, 1.2) + seg(t, 60, 64) * (1 - seg(t, 66, 70)) * clamp(toDoor - yaw, -1.2, 1.2);
  headYaw += (1 - follow) * (1 - seg(t, 60, 70)) * -0.12 + seg(t, 66, 70) * -0.18;
  const flinch = t >= SHUT ? Math.exp(-(t - SHUT) / 4) : 0;
  const slam = t >= STAMP - 2 ? Math.sin(Math.PI * seg(t, STAMP - 2, STAMP + 6)) : 0;
  const pelvis = v(AGENT.x, pelvisY(1.023 - 0.05 * slam - 0.03 * flinch), AGENT.z);
  const surprise = Math.sin(Math.PI * seg(t, 46, 62));
  const armL = blendArm(mic, { ...mic, at: [0.22, 0.72, 0.3] }, surprise);
  const armR = t < 64 ? ARM.hang : t < 88 ? raise : blendArm(raise, proud, E.sine(seg(t, 88, 94)));
  const b = bodyOf({
    pelvis,
    torso: [0.1 + 0.18 * slam - 0.08 * surprise, yaw, 0],
    armL,
    armR,
    feet: { L: footAt(v(AGENT.x + 0.17, 0.077, AGENT.z + 0.04), AGENT_YAW + 0.15), R: footAt(v(AGENT.x - 0.17, 0.077, AGENT.z - 0.04), AGENT_YAW - 0.15) },
    head: [-0.06 + 0.12 * flinch, headYaw, 0],
    face: agentFace(t),
    shrug: 0.12 + 0.1 * flinch,
  });
  // the right hand: on the counter, picks up the stamp (60-64), up high, SLAM on the pass (72-74), holds it, lets go
  const pick = seg(t, 58, 63);
  const goal = t < 64 ? REST.clone().lerp(STAMP_AT.clone().add(v(0, 0.1, 0)), E.sine(pick)) : PASS.clone().add(v(0, 0.1, 0));
  const w = t < 64 ? 1 : t < 72 ? 1 - E.sine(seg(t, 64, 69)) : t < 88 ? E.in(seg(t, 72, STAMP)) : 1 - E.sine(seg(t, 88, 93));
  if (w > 0.001) reach(b, 'R', goal, w, t < 58 ? 'open' : 'grip');
  return b;
};

// ---------------------------------------------------------------- surfaces
const terrazzo = () =>
  paint('fc-terrazzo', 1024, 1024, 71, (k, w, h, r) => {
    k.c.fillStyle = '#C9D0D8';
    k.c.fillRect(0, 0, w, h);
    for (let i = 0; i < 30; i++) blot(k.c, w, h, r() * w, r() * h, 60 + r() * 220, r() < 0.5 ? '170,178,190' : '222,226,232', 0.18);
    // the chips
    for (let i = 0; i < 9000; i++) {
      const x = r() * w;
      const y = r() * h;
      const s = 1.5 + r() * r() * 7;
      const c = r();
      k.c.fillStyle = c < 0.45 ? 'rgba(90,96,110,0.55)' : c < 0.75 ? 'rgba(245,246,248,0.8)' : c < 0.88 ? 'rgba(126,110,160,0.5)' : 'rgba(180,150,110,0.5)';
      k.c.beginPath();
      k.c.ellipse(x, y, s, s * (0.5 + r() * 0.5), r() * 3, 0, Math.PI * 2);
      k.c.fill();
    }
    grain(k.c, w, h, r, 8);
    // polished, with scuffs where the feet go
    k.g.fillStyle = '#3C3C3C';
    k.g.fillRect(0, 0, w, h);
    for (let i = 0; i < 26; i++) blot(k.g, w, h, r() * w, r() * h, 50 + r() * 180, '120,120,120', 0.22);
    grain(k.g, w, h, r, 18);
    grain(k.b, w, h, r, 8);
    // the joints between the big tiles
    for (const x of [0, w / 2]) {
      k.c.fillStyle = 'rgba(70,76,88,0.7)';
      k.c.fillRect(x - 2, 0, 4, h);
      k.b.fillStyle = '#5A5A5A';
      k.b.fillRect(x - 2, 0, 4, h);
      k.g.fillStyle = '#9A9A9A';
      k.g.fillRect(x - 2, 0, 4, h);
    }
    for (const y of [0, h / 2]) {
      k.c.fillStyle = 'rgba(70,76,88,0.7)';
      k.c.fillRect(0, y - 2, w, 4);
      k.b.fillStyle = '#5A5A5A';
      k.b.fillRect(0, y - 2, w, 4);
      k.g.fillStyle = '#9A9A9A';
      k.g.fillRect(0, y - 2, w, 4);
    }
  });
const tarmac = () =>
  paint('fc-tarmac', 1024, 1024, 72, (k, w, h, r) => {
    k.c.fillStyle = '#B9C2CE';
    k.c.fillRect(0, 0, w, h);
    for (let i = 0; i < 40; i++) blot(k.c, w, h, r() * w, r() * h, 60 + r() * 260, r() < 0.55 ? '96,100,112' : '236,240,246', 0.3);
    grain(k.c, w, h, r, 14);
    k.g.fillStyle = '#B0B0B0';
    k.g.fillRect(0, 0, w, h);
    grain(k.g, w, h, r, 30);
  });
const skyTex = () =>
  picture('fc-sky', 64, 512, (c, w, h) => {
    const g = c.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#3F7FD0');
    g.addColorStop(0.32, '#7DB4EA');
    g.addColorStop(0.47, '#CFE7FA');
    g.addColorStop(0.5, '#F6E9D6');
    g.addColorStop(0.56, '#D9E2EC');
    g.addColorStop(1, '#C3CCD8');
    c.fillStyle = g;
    c.fillRect(0, 0, w, h);
  });
/** snowy hills and the far terminal, as a cut-out band on the horizon */
const hillsTex = () =>
  picture('fc-hills', 2048, 256, (c, w, h, r) => {
    c.clearRect(0, 0, w, h);
    const ridge = (y0: number, amp: number, col: string, n: number) => {
      c.fillStyle = col;
      c.beginPath();
      c.moveTo(0, h);
      for (let x = 0; x <= w; x += 8) {
        let y = y0;
        for (let i = 1; i <= n; i++) y -= (amp / i) * Math.sin((x / w) * Math.PI * 2 * i * 1.7 + i * 1.3);
        c.lineTo(x, y);
      }
      c.lineTo(w, h);
      c.fill();
    };
    ridge(140, 34, '#AFC0D8', 4);
    ridge(176, 22, '#C9D6E6', 5);
    // the far terminal and a control tower
    c.fillStyle = '#8D9AB0';
    c.fillRect(1180, 168, 520, 60);
    c.fillRect(1560, 70, 26, 120);
    c.fillRect(1538, 52, 70, 28);
    c.fillStyle = '#5E6A80';
    for (let x = 1190; x < 1690; x += 22) c.fillRect(x, 182, 12, 10);
    c.fillStyle = '#E6ECF4';
    c.fillRect(0, 214, w, 42);
    for (let i = 0; i < 400; i++) {
      c.fillStyle = `rgba(255,255,255,${0.2 + r() * 0.3})`;
      c.fillRect(r() * w, 200 + r() * 50, 2 + r() * 6, 1 + r() * 2);
    }
  });
const planeTex = () =>
  picture('fc-livery', 2048, 256, (c, w, h) => {
    c.fillStyle = '#F7F8FB';
    c.fillRect(0, 0, w, h);
    // the purple cheat line and the windows
    c.fillStyle = '#7254DC';
    c.fillRect(0, 150, w, 34);
    c.fillStyle = '#4F35B0';
    c.fillRect(0, 186, w, 8);
    c.fillStyle = '#2B3346';
    for (let x = 180; x < w - 60; x += 34) {
      c.beginPath();
      c.roundRect(x, 104, 16, 24, 7);
      c.fill();
    }
    // the door
    c.strokeStyle = '#B8C0CE';
    c.lineWidth = 5;
    c.strokeRect(1820, 60, 64, 120);
    c.font = `92px ${FONTS.title}`;
    c.fillStyle = '#7254DC';
    c.textBaseline = 'middle';
    c.fillText('WINTER ARC AIR', 420, 52);
  });
const tailTex = () =>
  picture('fc-tail', 256, 256, (c, w, h) => {
    const g = c.createLinearGradient(0, 0, w, h);
    g.addColorStop(0, '#8A6CF0');
    g.addColorStop(1, '#4F35B0');
    c.fillStyle = g;
    c.fillRect(0, 0, w, h);
    c.fillStyle = '#FFFFFF';
    c.font = `150px ${FONTS.title}`;
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText('W', w * 0.56, h * 0.56);
  });
const boardTex = () =>
  picture('fc-board', 1024, 256, (c, w, h) => {
    c.fillStyle = '#10131C';
    c.fillRect(0, 0, w, h);
    c.fillStyle = '#FFD064';
    c.font = `112px ${FONTS.title}`;
    c.textBaseline = 'middle';
    c.fillText('7', 40, 96);
    c.fillStyle = '#F4F6FA';
    c.font = `58px ${FONTS.title}`;
    c.fillText('WINTER ARC AIR', 150, 72);
    c.fillStyle = '#9FB2D6';
    c.font = `40px ${FONTS.title}`;
    c.fillText('FLIGHT WA 46 · BOARDING', 152, 128);
  });
const callTex = () => signTex('FINAL CALL', { w: 1024, h: 160, bg: '#E0263B', fg: '#FFFFFF', border: null, radius: 10 });

// ---------------------------------------------------------------- the plane outside
export const Plane: React.FC<{ p?: [number, number, number] }> = ({ p = [-9.5, 2.25, -16] }) => {
  const white = mat('#F2F4F8', { r: 0.35 });
  const livery = useMemo(() => new THREE.MeshStandardMaterial({ map: planeTex(), roughness: 0.4 }), []);
  const tail = useMemo(() => new THREE.MeshStandardMaterial({ map: tailTex(), roughness: 0.45, side: THREE.DoubleSide }), []);
  const R = 1.75;
  return (
    <group position={p}>
      {/* fuselage along x, nose to the right */}
      <mesh rotation={[0, 0, Math.PI / 2]} material={white} castShadow receiveShadow>
        <cylinderGeometry args={[R, R, 22, 40, 1, true]} />
      </mesh>
      <mesh position={[11, 0, 0]} scale={[2.4, 1, 1]} material={white}>
        <sphereGeometry args={[R, 32, 20, 0, Math.PI * 2, 0, Math.PI]} />
      </mesh>
      <mesh position={[11, -0.05, 0]} rotation={[0, 0, -Math.PI / 2]} scale={[1, 2.4, 1]} material={white}>
        <sphereGeometry args={[R, 32, 16, 0, Math.PI * 2, 0, Math.PI / 2]} />
      </mesh>
      {/* the cockpit windows */}
      <Box p={[13.6, 0.55, 1.05]} s={[0.9, 0.26, 0.3]} c="#1E2636" r={0.08} rot={[0, 0.5, -0.25]} />
      {/* the livery on the side facing us */}
      <mesh position={[0, 0.1, R + 0.01]} material={livery}>
        <planeGeometry args={[21.6, 2.7]} />
      </mesh>
      <mesh position={[0, 0.1, -R - 0.01]} rotation={[0, Math.PI, 0]} material={livery}>
        <planeGeometry args={[21.6, 2.7]} />
      </mesh>
      <mesh position={[-11, 0, 0]} rotation={[0, 0, Math.PI / 2]} scale={[1, 1, 1]} material={white}>
        <cylinderGeometry args={[R, 0.5, 6, 32, 1, true]} />
      </mesh>
      {/* the wing, sweeping toward us, and an engine under it */}
      {[1, -1].map((s) => (
        <mesh key={s} position={[-3.5, -0.9, 5.2 * s]} rotation={[0, 0.42 * s, 0]} material={white} castShadow>
          <boxGeometry args={[3.2, 0.22, 7.5]} />
        </mesh>
      ))}
      {[1, -1].map((s) => (
      <group key={s} position={[-2.6, -1.75, 4.2 * s]}>
        <mesh rotation={[0, 0, Math.PI / 2]} material={mat('#E4E8EF', { r: 0.3, m: 0.3 })} castShadow>
          <cylinderGeometry args={[0.85, 0.75, 3.0, 32]} />
        </mesh>
        <mesh position={[1.52, 0, 0]} rotation={[0, 0, Math.PI / 2]} material={mat('#252A36', { r: 0.6 })}>
          <circleGeometry args={[0.78, 32]} />
        </mesh>
        <mesh position={[1.4, 0, 0]} rotation={[0, Math.PI / 2, 0]} material={mat('#7254DC', { r: 0.5 })}>
          <torusGeometry args={[0.84, 0.06, 10, 40]} />
        </mesh>
      </group>
      ))}
      {/* the tail fin */}
      <mesh position={[-12.4, 3.0, 0]} rotation={[0, 0, 0.55]} material={tail} castShadow>
        <boxGeometry args={[3.0, 4.0, 0.18]} />
      </mesh>
      {/* gear */}
      <Cyl p={[8.5, -2.2, 0]} r={0.32} h={0.35} c="#1D1F26" rot={[Math.PI / 2, 0, 0]} />
      <Cyl p={[-3, -2.2, 0.9]} r={0.42} h={0.4} c="#1D1F26" rot={[Math.PI / 2, 0, 0]} />
      <Cyl p={[8.5, -1.6, 0]} r={0.06} h={1.2} c="#9AA3B2" />
    </group>
  );
};

// ---------------------------------------------------------------- the jet bridge door
const DoorPanel: React.FC<{ x: number; flip: number }> = ({ x, flip }) => {
  const glass = useMemo(() => new THREE.MeshStandardMaterial({ color: '#BFE2FF', emissive: '#9CCBF2', emissiveIntensity: 0.55, roughness: 0.08, metalness: 0.1 }), []);
  return (
    <group position={[x, DH / 2, WALL_Z - WALL_T / 2]}>
      <Box s={[PW, DH, 0.07]} c="#9AA6B8" r={0.015} o={{ r: 0.38, m: 0.35 }} />
      {/* the edge seal that meets the other panel */}
      <Box p={[(-flip * PW) / 2, 0, 0.0]} s={[0.05, DH, 0.09]} c="#2A2E38" r={0.01} />
      <Box p={[0, 0.48, 0.04]} s={[0.36, 0.62, 0.02]} c={INK} r={0.04} />
      <mesh position={[0, 0.48, 0.052]} material={glass}>
        <planeGeometry args={[0.3, 0.56]} />
      </mesh>
      <Box p={[0, -0.36, 0.04]} s={[0.44, 0.06, 0.03]} c="#C8D0DC" r={0.02} o={{ r: 0.3, m: 0.6 }} />
      <Box p={[0, -0.95, 0.04]} s={[PW - 0.06, 0.28, 0.015]} c="#7F8A9C" r={0.01} />
    </group>
  );
};

/** the jet bridge behind the door: a warm, carpeted tunnel to the plane */
const JetBridge: React.FC = () => (
  <group>
    <Box p={[X0, DH / 2, WALL_Z - WALL_T - 3.4]} s={[1.9, DH + 0.1, 6.8]} c="#D6D2CC" r={0.02} o={{ r: 0.8, side: THREE.BackSide }} shadow={false} />
    <Box p={[X0, 0.01, WALL_Z - WALL_T - 3.4]} s={[1.86, 0.02, 6.8]} c="#3B4766" r={0.005} o={{ r: 0.95 }} shadow={false} />
    {[0, 1, 2, 3].map((i) => (
      <mesh key={i} position={[X0, DH - 0.02, WALL_Z - WALL_T - 0.8 - i * 1.6]} rotation={[Math.PI / 2, 0, 0]} material={glow('#FFE9C8', 2.2)}>
        <planeGeometry args={[0.9, 0.18]} />
      </mesh>
    ))}
    <mesh position={[X0, DH / 2, WALL_Z - WALL_T - 6.7]} material={glow('#FFF2DE', 2.4)}>
      <planeGeometry args={[1.86, DH]} />
    </mesh>
    <pointLight position={[X0, DH - 0.3, WALL_Z - 1.4]} color="#FFD9A8" intensity={3.5} distance={5} decay={1.6} />
  </group>
);

// ---------------------------------------------------------------- the gate's furniture
const Seat: React.FC<{ p: [number, number, number]; yaw: number }> = ({ p, yaw }) => (
  <group position={p} rotation={[0, yaw, 0]}>
    <Box p={[0, 0.44, 0.02]} s={[0.5, 0.07, 0.46]} c="#2F66E6" r={0.03} o={{ r: 0.35 }} />
    <Box p={[0, 0.76, -0.2]} s={[0.5, 0.58, 0.07]} c="#2F66E6" r={0.03} o={{ r: 0.35 }} rot={[-0.12, 0, 0]} />
    <Box p={[0.27, 0.6, 0.02]} s={[0.04, 0.04, 0.42]} c="#B8C0CC" r={0.015} o={{ r: 0.25, m: 0.8 }} />
  </group>
);
const SeatRow: React.FC<{ x: number; z: number; n: number; yaw: number }> = ({ x, z, n, yaw }) => {
  const step = 0.56;
  const ax = Math.cos(yaw);
  const az = -Math.sin(yaw);
  return (
    <group>
      <Box p={[x + (ax * step * (n - 1)) / 2, 0.36, z + (az * step * (n - 1)) / 2]} s={[step * n, 0.06, 0.08]} c="#8C96A6" r={0.02} o={{ r: 0.3, m: 0.7 }} rot={[0, yaw, 0]} />
      {[0, n - 1].map((i) => (
        <Box key={i} p={[x + ax * step * i, 0.18, z + az * step * i]} s={[0.06, 0.36, 0.42]} c="#8C96A6" r={0.02} o={{ r: 0.3, m: 0.7 }} rot={[0, yaw, 0]} />
      ))}
      {Array.from({ length: n }, (_, i) => (
        <Seat key={i} p={[x + ax * step * i, 0, z + az * step * i]} yaw={yaw} />
      ))}
    </group>
  );
};
const Plant: React.FC<{ p: [number, number, number]; s?: number; seed?: number }> = ({ p, s = 1, seed = 3 }) => {
  const r = rng(seed);
  const leaves = Array.from({ length: 16 }, (_, i) => ({ a: (i / 16) * Math.PI * 2 + r() * 0.4, tilt: 0.35 + r() * 0.7, len: 0.45 + r() * 0.4, c: r() < 0.5 ? '#2E7D4A' : '#3F9A5B' }));
  return (
    <group position={p} scale={s}>
      <Cyl p={[0, 0.26, 0]} r={0.2} r2={0.24} h={0.52} c="#EDEFF3" o={{ r: 0.4 }} />
      <Cyl p={[0, 0.51, 0]} r={0.215} h={0.03} c="#4A3A2E" />
      {leaves.map((l, i) => (
        <group key={i} position={[0, 0.52, 0]} rotation={[0, l.a, 0]}>
          <mesh position={[0, (Math.cos(l.tilt) * l.len) / 2, (Math.sin(l.tilt) * l.len) / 2]} rotation={[l.tilt, 0, 0]} material={mat(l.c, { r: 0.55, side: THREE.DoubleSide })} castShadow>
            <planeGeometry args={[0.12, l.len]} />
          </mesh>
        </group>
      ))}
    </group>
  );
};
const Podium: React.FC = () => (
  <group position={[PODIUM.x, 0, PODIUM.z]}>
    <Box p={[0, 0.52, 0]} s={[1.05, 1.04, 0.52]} c="#7254DC" r={0.04} o={{ r: 0.45 }} />
    <Box p={[0, 1.055, -0.02]} s={[1.14, 0.04, 0.6]} c="#2B2540" r={0.015} o={{ r: 0.3 }} />
    <Box p={[0, 0.06, 0.02]} s={[1.07, 0.12, 0.52]} c="#3A2C7A" r={0.02} />
    <Sign p={[0, 0.66, 0.265]} w={0.8} h={0.36} text="GATE 7" bg="#FFFFFF" fg="#4F35B0" depth={0} />
    {/* the screen on the counter */}
    <group position={[-0.32, 1.2, -0.12]} rotation={[0, 0.3, 0]}>
      <Box s={[0.32, 0.22, 0.03]} c="#1C1F28" r={0.01} />
      <mesh position={[0, 0, -0.017]} rotation={[0, Math.PI, 0]} material={glow('#9CCBF2', 0.9)}>
        <planeGeometry args={[0.28, 0.18]} />
      </mesh>
      <Box p={[0, -0.13, 0.02]} s={[0.04, 0.08, 0.04]} c="#1C1F28" r={0.01} />
    </group>
  </group>
);
const BoardingPass: React.FC = () => (
  <mesh position={[PASS.x, PASS.y - 0.012, PASS.z]} rotation={[-Math.PI / 2, 0, 0.25]} material={once('fc-passMat', () => new THREE.MeshStandardMaterial({ map: signTex('WA 46|GATE 7', { w: 384, h: 192, bg: '#FFF8EC', fg: '#4F35B0', radius: 10, border: '#7254DC' }), roughness: 0.7 }))} receiveShadow>
    <planeGeometry args={[0.24, 0.12]} />
  </mesh>
);
const RubberStamp: React.FC = () => (
  <group>
    <Ball p={[0, 0.0, 0]} r={0.035} c="#6B3F22" o={{ r: 0.4 }} />
    <Cyl p={[0, -0.05, 0]} r={0.016} h={0.07} c="#6B3F22" o={{ r: 0.45 }} />
    <Box p={[0, -0.095, 0]} s={[0.11, 0.03, 0.07]} c="#3A2A1E" r={0.008} />
    <Box p={[0, -0.115, 0]} s={[0.1, 0.012, 0.06]} c="#D7263D" r={0.004} />
  </group>
);
const Mic: React.FC = () => (
  <group>
    <Cyl p={[0, -0.06, 0]} r={0.016} r2={0.02} h={0.16} c="#22252E" o={{ r: 0.35, m: 0.4 }} />
    <Ball p={[0, 0.045, 0]} r={0.033} c="#8F96A4" o={{ r: 0.35, m: 0.7 }} />
  </group>
);

// ---------------------------------------------------------------- the set
const Set: React.FC<{ f: number }> = ({ f }) => {
  const floor = terrazzo();
  const g = gapAt(f);
  const wall = plain('#DCE3EC', { roughness: 0.88 });
  const trim = plain('#4A5262', { roughness: 0.4, metalness: 0.5 });
  const glass = once('fc-glass', () => new THREE.MeshStandardMaterial({ color: '#D4ECFF', transparent: true, opacity: 0.1, roughness: 0.02, metalness: 0.2, depthWrite: false }));
  const sky = once('fc-skyMat', () => new THREE.MeshBasicMaterial({ map: skyTex(), side: THREE.BackSide, fog: false, depthWrite: false, color: new THREE.Color(1.08, 1.08, 1.08) }));
  const hills = once('fc-hillsMat', () => new THREE.MeshBasicMaterial({ map: hillsTex(), transparent: true, fog: false, depthWrite: false, color: new THREE.Color(1.05, 1.05, 1.08) }));
  const tm = tarmac();
  const outside = once('fc-tarmacMat', () => new THREE.MeshStandardMaterial({ map: tm.map, roughnessMap: tm.rough, roughness: 1 }));
  const board = once('fc-boardMat', () => new THREE.MeshBasicMaterial({ map: boardTex(), toneMapped: true, color: new THREE.Color(1.3, 1.3, 1.3) }));
  const call = once('fc-callMat', () => new THREE.MeshBasicMaterial({ map: callTex(), toneMapped: true }));
  call.color.setScalar(blinkOn(f) ? 2.2 : 0.22);
  const sunTarget = useMemo(() => {
    const o = new THREE.Object3D();
    o.position.set(-1, 0, 0.5);
    return o;
  }, []);
  const winW = WIN_X[1] - WIN_X[0];
  const winH = WIN_Y[1] - WIN_Y[0];
  return (
    <>
      <color attach="background" args={['#CFE0F2']} />
      <fog attach="fog" args={['#E3ECF5', 22, 60]} />
      <mesh material={sky} renderOrder={-10}>
        <sphereGeometry args={[55, 32, 24]} />
      </mesh>
      <mesh position={[-6, 3.6, -40]} scale={[120, 15, 1]} material={hills} renderOrder={-9}>
        <planeGeometry />
      </mesh>
      {/* the low winter sun, behind the plane */}
      <Halo p={[-26, 14, -44]} s={30} c="#FFE2B0" i={0.9} id="fc-sun" />
      <Halo p={[-26, 14, -44]} s={8} c="#FFF6E0" i={1.6} id="fc-sunCore" />
      {/* ---- light: the sun pours in through the windows; cool sky fill; warm ceiling lights */}
      <primitive object={sunTarget} />
      <directionalLight position={[-9, 7.5, -13.5]} target={sunTarget} color="#FFDDB0" intensity={3.0} castShadow shadow-mapSize={[4096, 4096]} shadow-bias={-0.0004} shadow-normalBias={0.03} shadow-radius={2}>
        <orthographicCamera attach="shadow-camera" args={[-11, 11, 11, -11, 1, 50]} />
      </directionalLight>
      <hemisphereLight args={['#D6E6FF', '#9A8C80', 0.95]} />
      <directionalLight position={[3, 3, 8]} color="#EEF3FF" intensity={0.55} />
      {[-1.6, 1.8].map((x) => (
        <pointLight key={x} position={[x, CEIL - 0.3, 0.6]} color="#FFF0DC" intensity={5} distance={9} decay={1.6} />
      ))}
      {/* ---- outside: tarmac in old snow, the plane, a tug */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[-6, -0.06, -30]} material={outside} receiveShadow>
        <planeGeometry args={[120, 54]} />
      </mesh>
      <Box p={[-6, -0.04, -9.5]} s={[24, 0.02, 0.16]} c="#F2C230" r={0.005} shadow={false} />
      <Plane />
      <Box p={[-4.2, 0.5, -10.5]} s={[1.6, 0.9, 1.0]} c="#F2C230" r={0.08} o={{ r: 0.5 }} />
      <Box p={[-4.4, 1.15, -10.5]} s={[0.7, 0.5, 0.9]} c="#30394C" r={0.05} />
      {/* ---- the window wall: sill, head, mullions, transom, glass */}
      <Slab p={[(WIN_X[0] + WIN_X[1]) / 2, WIN_Y[0] / 2, WALL_Z - WALL_T / 2]} s={[winW, WIN_Y[0], WALL_T]} m={wall} />
      <Slab p={[(WIN_X[0] + WIN_X[1]) / 2, (WIN_Y[1] + CEIL) / 2, WALL_Z - WALL_T / 2]} s={[winW, CEIL - WIN_Y[1], WALL_T]} m={wall} />
      {MULLIONS.map((x) => (
        <Slab key={x} p={[x, (WIN_Y[0] + WIN_Y[1]) / 2, WALL_Z - 0.08]} s={[0.12, winH, 0.16]} m={trim} />
      ))}
      <Slab p={[(WIN_X[0] + WIN_X[1]) / 2, 2.55, WALL_Z - 0.08]} s={[winW, 0.08, 0.14]} m={trim} />
      <Slab p={[(WIN_X[0] + WIN_X[1]) / 2, WIN_Y[0] + 0.03, WALL_Z - 0.06]} s={[winW, 0.06, 0.2]} m={trim} />
      <mesh position={[(WIN_X[0] + WIN_X[1]) / 2, (WIN_Y[0] + WIN_Y[1]) / 2, WALL_Z - 0.12]} material={glass} renderOrder={3}>
        <planeGeometry args={[winW, winH]} />
      </mesh>
      {/* ---- the door wall: around the opening, the header, the gate board */}
      <Slab p={[(WIN_X[1] + X0 - HW) / 2, CEIL / 2, WALL_Z - WALL_T / 2]} s={[X0 - HW - WIN_X[1], CEIL, WALL_T]} m={wall} />
      <Slab p={[(X0 + HW + 8) / 2, CEIL / 2, WALL_Z - WALL_T / 2]} s={[8 - X0 - HW, CEIL, WALL_T]} m={wall} />
      <Slab p={[X0, (DH + CEIL) / 2, WALL_Z - WALL_T / 2]} s={[2 * HW, CEIL - DH, WALL_T]} m={wall} />
      {/* the door frame */}
      <Box p={[X0, DH + 0.06, WALL_Z + 0.03]} s={[2 * HW + 0.24, 0.12, 0.08]} c="#3A4150" r={0.02} o={{ r: 0.35, m: 0.5 }} />
      {[-1, 1].map((s) => (
        <Box key={s} p={[X0 + s * (HW + 0.06), DH / 2, WALL_Z + 0.03]} s={[0.12, DH, 0.08]} c="#3A4150" r={0.02} o={{ r: 0.35, m: 0.5 }} />
      ))}
      <Box p={[X0, 0.006, WALL_Z - WALL_T / 2]} s={[2 * HW, 0.012, WALL_T + 0.1]} c="#7F8796" r={0.004} o={{ r: 0.3, m: 0.7 }} shadow={false} />
      <DoorPanel x={X0 - g - PW / 2} flip={-1} />
      <DoorPanel x={X0 + g + PW / 2} flip={1} />
      <JetBridge />
      {/* the gate board over the door, FINAL CALL blinking under it */}
      <group position={[X0, DH + 0.62, WALL_Z + 0.05]}>
        <Box p={[0, 0, -0.03]} s={[1.74, 0.78, 0.06]} c="#1A1D26" r={0.02} />
        <mesh position={[0, 0.1, 0.005]} material={board}>
          <planeGeometry args={[1.62, 0.405]} />
        </mesh>
        <mesh position={[0, -0.22, 0.005]} material={call}>
          <planeGeometry args={[1.62, 0.25]} />
        </mesh>
      </group>
      {blinkOn(f) && <Halo p={[X0, DH + 0.4, WALL_Z + 0.25]} s={1.6} c="#FF4058" i={0.25} id="fc-callGlow" />}
      {/* the big gate number on the wall, and an ad */}
      <Sign p={[2.15, 2.35, WALL_Z + 0.03]} w={0.7} h={0.7} text="7" bg="#7254DC" fg="#FFFFFF" radius={60} depth={0.03} />
      <Sign p={[3.6, 1.6, WALL_Z + 0.03]} w={1.3} h={1.9} text="FLY|WINTER|ARC" bg="#FFE9C8" fg="#7254DC" glow={0.35} depth={0.06} />
      {/* ---- ceiling, light strips, the side wall past the windows */}
      <Slab p={[0, CEIL + 0.1, 2.5]} s={[16, 0.2, 11.4]} m={plain('#EDF0F4', { roughness: 0.9 })} />
      {[-2.4, 0, 2.4].map((x) => (
        <mesh key={x} position={[x, CEIL - 0.01, 2.0]} rotation={[Math.PI / 2, 0, 0]} material={glow('#FFF6EA', 2.6)}>
          <planeGeometry args={[0.16, 9]} />
        </mesh>
      ))}
      <Slab p={[WIN_X[0] - 0.15, CEIL / 2, 2.5]} s={[0.3, CEIL, 11.4]} m={wall} />
      {/* ---- the floor, polished so the windows shine in it */}
      <WetGround maps={floor} tile={2.4} y={0} size={[18, 14]} at={[-0.5, 2.0]} color="#FFFFFF" strength={0.55} bumpScale={0.3} res={0.5} rough={0.55} ripple={0.004} />
      {/* ---- furniture */}
      <Podium />
      <BoardingPass />
      <SeatRow x={1.75} z={-2.3} n={4} yaw={0} />
      <SeatRow x={-3.0} z={-0.4} n={3} yaw={Math.PI / 2} />
      <Plant p={[3.95, 0, -2.45]} s={1.15} seed={5} />
      <Plant p={[-0.15, 0, -2.55]} s={0.95} seed={8} />
      {/* dust drifting in the sunbeams */}
      <Snowfall f={f} n={500} min={[-4, 0.2, -2.8]} size={[6, 3.6, 6]} fall={0.04} flake={[0.003, 0.007]} wind={[0.03, 0.02]} tint={[1.6, 1.4, 1.1]} alpha={0.5} seed={46} additive />
    </>
  );
};

// ---------------------------------------------------------------- the props: the bag, the mic, the stamp, the agent's cap
type Props = { f: number };
const GateProps: React.FC<{ shot: Shot; props: Props; rig?: RigView; cast?: CastView[] }> = ({ props: { f }, cast }) => {
  const bag = bagAt(f);
  const agent = cast?.[0]?.rig;
  const fwd = v(Math.sin(bag.yaw), 0, Math.cos(bag.yaw));
  const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(bag.tilt, bag.yaw + bag.spin, 0, 'YXZ'));
  // the mic in his left hand, its head toward his mouth
  const hand = agent?.sockets.L.pos;
  const mouth = agent?.head ? agent.head.pos.clone().add(v(0, 0.04, 0)).add(new THREE.Vector3(0, 0, 0.1).applyQuaternion(agent.head.q)) : undefined;
  const micQ = hand && mouth ? new THREE.Quaternion().setFromUnitVectors(v(0, 1, 0), mouth.clone().sub(hand).normalize()) : undefined;
  const held = f >= 61.5 && f < 93;
  const sR = agent?.sockets.R.pos;
  const stampPos = held && sR ? sR.clone().add(v(0, -0.01, 0)) : f >= 93 ? PASS.clone().add(v(0.06, 0.13, 0.02)) : STAMP_AT.clone().add(v(0, 0.12, 0));
  void fwd;
  return (
    <>
      {f < 64 && (
        <group position={bag.wheels} quaternion={q}>
          {/* wheels at the origin, the bag standing up its local y */}
          <Box p={[0, 0.33, -0.02]} s={[0.4, 0.58, 0.25]} c="#E0475B" r={0.05} o={{ r: 0.35 }} />
          {[-0.11, 0, 0.11].map((x) => (
            <Box key={x} p={[x, 0.33, 0.112]} s={[0.025, 0.54, 0.02]} c="#B8344A" r={0.008} shadow={false} />
          ))}
          <Box p={[0, 0.33, -0.15]} s={[0.3, 0.4, 0.02]} c="#C93A50" r={0.01} shadow={false} />
          {[-0.12, 0.12].map((x) => (
            <Cyl key={x} p={[x, 0.82, -0.14]} r={0.011} h={0.5} c="#A9B1BE" o={{ r: 0.25, m: 0.8 }} />
          ))}
          <Box p={[0, 1.04, -0.14]} s={[0.3, 0.035, 0.04]} c="#22252E" r={0.015} />
          {[-0.14, 0.14].map((x) => (
            <Cyl key={x} p={[x, 0.025, -0.12]} r={0.03} h={0.03} c="#1D1F26" rot={[0, 0, Math.PI / 2]} />
          ))}
          <Box p={[0, 0.66, 0.0]} s={[0.12, 0.04, 0.04]} c="#22252E" r={0.015} />
        </group>
      )}
      {hand && micQ && (
        <group position={hand} quaternion={micQ}>
          <Mic />
        </group>
      )}
      <group position={stampPos}>
        <RubberStamp />
      </group>
      <OnHead head={agent?.head} at={[0, 0.1, 0.0]} rot={[-0.14, 0, 0]}>
        <group scale={1.18}>
          <Cap c="#2B3F7A" dark="#1B2A55" />
        </group>
      </OnHead>
    </>
  );
};

// ---------------------------------------------------------------- the overlay: the HOAT GUARANTEE stamp
const STAMP_RED = '#D7263D';
const hoatTex = () =>
  picture(
    'fc-hoat',
    1080,
    660,
    (c, w, h, r) => {
      c.clearRect(0, 0, w, h);
      c.save();
      c.scale(w / 360, h / 220);
      c.strokeStyle = STAMP_RED;
      c.fillStyle = STAMP_RED;
      c.lineWidth = 12;
      c.beginPath();
      c.roundRect(9, 9, 342, 202, 30);
      c.stroke();
      c.lineWidth = 4;
      c.beginPath();
      c.roundRect(25, 25, 310, 170, 18);
      c.stroke();
      c.save();
      c.translate(88, 112);
      c.lineWidth = 7;
      c.beginPath();
      c.arc(0, 0, 58, 0, Math.PI * 2);
      c.stroke();
      c.beginPath();
      c.roundRect(-44, -8, 22, 56, 6);
      c.fill();
      c.fill(new Path2D('M-16 -6C-10-16-6-30-6-44C-6-58 12-60 13-44C14-32 11-18 9-10L33-10C46-10 48 2 40 6C48 10 46 20 38 22C46 26 44 36 36 37C42 41 38 48 30 48L-16 48Z'));
      c.strokeStyle = '#FFF6F6';
      c.lineWidth = 3.5;
      c.lineCap = 'round';
      c.stroke(new Path2D('M12 8H36M12 22H36M12 36H31'));
      c.restore();
      c.textAlign = 'center';
      c.textBaseline = 'alphabetic';
      const squeeze = (text: string, size: number, y: number) => {
        c.font = `${size}px ${FONTS.title}`;
        const m = c.measureText(text).width;
        c.save();
        c.translate(244, y);
        c.scale(168 / m, 1);
        c.fillText(text, 0, 0);
        c.restore();
      };
      squeeze('HOAT', 70, 120);
      squeeze('GUARANTEE', 25, 156);
      c.strokeStyle = STAMP_RED;
      c.lineWidth = 4;
      c.lineCap = 'round';
      c.beginPath();
      c.moveTo(178, 174);
      c.lineTo(310, 174);
      c.stroke();
      const star = new Path2D('M0 0l4.2 8.6 9.5 1.4-6.9 6.7 1.6 9.4-8.4-4.4-8.4 4.4 1.6-9.4-6.9-6.7 9.5-1.4z');
      for (const x of [214, 244, 274]) {
        c.save();
        c.translate(x, 36);
        c.scale(0.8, 0.8);
        c.fill(star);
        c.restore();
      }
      // worn ink: specks and two scratches knocked out
      c.globalCompositeOperation = 'destination-out';
      for (let i = 0; i < 70; i++) {
        c.beginPath();
        c.arc(r() * 360, r() * 220, 0.8 + r() * 2.6, 0, Math.PI * 2);
        c.fill();
      }
      c.lineWidth = 3;
      c.globalAlpha = 0.6;
      c.stroke(new Path2D('M30 170 Q120 150 200 178'));
      c.globalAlpha = 0.5;
      c.lineWidth = 2.5;
      c.stroke(new Path2D('M210 40 Q280 30 340 52'));
      c.restore();
    },
    46,
  );
const backOut = (u: number, s = 3) => 1 + (s + 1) * (u - 1) ** 3 + s * (u - 1) ** 2;
const PX = 2348 / (2 * 10 * Math.tan((10 * Math.PI) / 180)); // pixels per overlay unit
const StampOverlay: React.FC<{ shot: Shot; scene: THREE.Scene }> = ({ shot: { f }, scene }) => {
  const mats = useMemo(
    () => ({
      stamp: new THREE.MeshBasicMaterial({ map: hoatTex(), transparent: true, depthTest: false, depthWrite: false, toneMapped: false }),
      ring: new THREE.MeshBasicMaterial({ color: new THREE.Color(1.6, 1.6, 1.6), transparent: true, depthTest: false, depthWrite: false, toneMapped: false }),
    }),
    [],
  );
  if (f < STAMP) return null;
  const u = seg(f, STAMP, STAMP + 8);
  const fall = u ** 3;
  const scale = f < STAMP + 8 ? 3.2 + (0.88 - 3.2) * fall : 0.88 + 0.12 * backOut(seg(f, STAMP + 8, STAMP + 14));
  const rot = ((-22 + 14 * fall) * Math.PI) / 180;
  mats.stamp.opacity = clamp(fall * 1.4);
  const ru = seg(f, STAMP + 8, STAMP + 22);
  mats.ring.opacity = f >= STAMP + 8 ? 0.9 * (1 - E.out(ru)) : 0;
  const cx = 0;
  const cy = (1174 - 1720) / PX;
  const w = 900 / PX;
  const h = 550 / PX;
  const rs = (0.4 + 1.2 * E.out(ru)) * (420 / PX);
  return createPortal(
    <>
      {mats.ring.opacity > 0.001 && (
        <mesh material={mats.ring} renderOrder={-41} position={[cx, cy, -0.5]} scale={[rs, rs, 1]}>
          <ringGeometry args={[0.86, 1, 64]} />
        </mesh>
      )}
      <mesh material={mats.stamp} renderOrder={-40} position={[cx, cy, -0.4]} rotation={[0, 0, rot]} scale={[w * scale, h * scale, 1]}>
        <planeGeometry />
      </mesh>
    </>,
    scene,
  );
};

export const finalcall: ClipDef<Props> = {
  id: 'joke-finalcall-3d',
  set: 'custom',
  Set,
  envAt: [0, 1.4, 0.5],
  remap: makeRemap(),
  character: 'blender',
  cast: [({ t }) => agentBody(t)],
  camera: camDef(
    {
      az: [[0, 13], [60, 16], [165, 18]],
      y: [[0, 1.55], [165, 1.6]],
      dist: [[0, 8.2], [60, 7.8], [165, 7.5]],
      ty: [[0, 1.4], [165, 1.45]],
      tx: [[0, -0.15], [165, -0.2]],
      tz: [[0, -2.4], [165, -2.6]],
      fov: [[0, 46], [165, 46]],
    },
    [[SHUT, 0.7], [STAMP + 8, 0.9]],
  ),
  state: ({ t }: Shot) => ({ body: osimBody(t), props: { f: t } }),
  Props: GateProps,
  Overlay: StampOverlay,
  words: [
    { f: 2, text: 'FINAL CALL!', x: 330, y: 440, size: 120, rot: -5, color: '#FF5A6E', dur: 36 },
    { f: 16, text: 'ZOOM!', x: 260, y: 1480, size: 120, rot: -8, color: '#7CF2B0' },
    { f: SHUT, text: 'SHUNK!', x: 760, y: 1180, size: 140, rot: -6, color: '#FFD064' },
  ],
  shorts: true,
  cardLift: 0.12,
  card: { kind: 'ribbon', title: 'FINAL CALL', start: CARD, pts: '7', unit: 'PTS', caption: 'BOARDED. BARELY.', color: '#7254DC', dark: '#4F35B0', light: '#E2D9FF' },
  fx: fxHits([[SHUT, 0.7], [STAMP + 8, 0.8]], { bloom: 0.5, exp: 0.85 }),
};
