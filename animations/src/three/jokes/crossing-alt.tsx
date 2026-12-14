import React from 'react';
import * as THREE from 'three';
import { RigView } from '../blender/rig';
import { E, clamp, rng, seg } from '../kit/math';
import { ArmPose, armTrack, blendArm, v } from '../kit/moves';
import { BodySpec, FootSpec, faceTimeline, makeRemap } from '../kit/rig';
import { CastView, ClipDef, Shot } from '../kit/stage';
import { local } from './altkit';
import { ARM, ankleY, bodyOf, camDef, fxHits, pelvisY, reach } from './kit';
import { FONTS, Halo, Maps, Snowfall, WetGround, blot, geo, grain, once, paint, picture, plain } from './look';
import { Beanie, Cap, OnHead, Shades } from './wear';

// joke-crossing-alt-3d · The Crossing, take two. Same three men, same bad
// idea, new water: a frozen lake at dusk. They stand on the ice in a line,
// pleased with themselves, crouch and shove off (8-14) and glide backwards
// across the lake toward the dark island, nobody looking where they're
// going: arms folded, hands on hips, a wave at us, shades on (14-80). The
// ice goes crk... (80): a crack spreads out under them and they freeze and
// look down. A motion-sensor light on the island clicks on (88): THIN ICE /
// TURN BACK. They turn and see it, the faces drop, and they bunch up into a
// terrified huddle (94-104), the back one clinging to Osim's shoulders,
// while a second crack runs out (100) and they keep sliding on toward the
// sign. Card 120, the same card as the first take.

const PUSH = 8;
const GO = 13;
const CRACK = 80;
const LIGHT = 88;
const LOOK = 89;
const TERROR = 94;
const CRACK2 = 100;
const CARD = 120;
const NAVY = '#3A4766';

// ---------------------------------------------------------------- where they are on the ice
/** how far the three have slid backwards (they glide toward -z, the island) */
const slideZ = (t: number) => {
  // a crouch, a shove, then a long glide that slowly loses speed but never stops
  const u = Math.max(0, t - GO);
  const shove = 0.55 * (1 - Math.exp(-u / 6));
  return -(shove + 0.021 * u - 0.000025 * u * u);
};
const ISLE_Z = -11;
const SIGN = v(-1.15, 0, ISLE_Z + 2.2);

type Who = 0 | 1 | 2; // 0 the front friend (beanie), 1 Osim, 2 the back friend (cap)
/** each man's spot in the line, and where he ends up in the huddle */
const SPOT: Record<Who, { x: number; z: number; hx: number; hz: number; yaw: number }> = {
  0: { x: 0.42, z: 0.95, hx: 0.3, hz: 0.38, yaw: 0.08 },
  1: { x: 0, z: 0, hx: 0, hz: 0, yaw: 0 },
  2: { x: -0.45, z: -0.95, hx: -0.24, hz: -0.4, yaw: -0.06 },
};
const huddleK = (who: Who, t: number) => E.inOut(seg(t, TERROR + who, TERROR + who + 9));
const spot = (who: Who, t: number) => {
  const s = SPOT[who];
  const k = huddleK(who, t);
  return { x: s.x + (s.hx - s.x) * k, z: s.z + (s.hz - s.z) * k + slideZ(t) };
};

// ---------------------------------------------------------------- arms
const crossed: ArmPose = { at: [-0.08, 0.36, 0.22], axis: [-1, 0.1, 0], pole: [1, -0.6, -0.3], shape: 'open', palm: [0, 0, -1] };
const wave = (t: number): ArmPose => ({ at: [0.5, 0.95, 0.22], axis: [0.2 * Math.sin(t * 0.7), 1, 0], pole: [1, -0.4, -0.2], shape: 'open', palm: [0, 0, 1] });
const flung: ArmPose = { at: [0.45, -0.05, -0.25], axis: [0, -1, -0.3], pole: [1, 0.3, 0.2], shape: 'open', palm: [0, 0, -1] };
const balance: ArmPose = { at: [0.6, 0.12, 0.05], axis: [1, 0, 0], pole: [0.2, -1, -0.3], shape: 'open', palm: [0, -1, 0] };
const fistsUp: ArmPose = { at: [0.14, 0.62, 0.3], axis: [0, 1, 0], pole: [1, -0.8, 0], shape: 'fist' };

const ARMS_OF: Record<Who, { L: (t: number) => ArmPose; R: (t: number) => ArmPose }> = {
  // the front friend: arms out for the shove, then folded, then hands to his face
  0: {
    L: armTrack([[0, ARM.hang], [PUSH - 2, flung, 4], [GO + 2, balance, 5], [GO + 12, crossed, 7], [CRACK + 1, balance, 4], [TERROR, ARM.panic, 4]]),
    R: armTrack([[0, ARM.hang], [PUSH - 2, flung, 4], [GO + 2, balance, 5], [GO + 12, crossed, 7], [CRACK + 1, balance, 4], [TERROR, ARM.panic, 4]]),
  },
  // Osim: hands on hips, very pleased; at the terror both fists up at his chin
  1: {
    L: armTrack([[0, ARM.hips], [PUSH - 2, flung, 4], [GO + 2, balance, 5], [GO + 10, ARM.hips, 7], [CRACK + 1, balance, 4], [TERROR + 1, fistsUp, 4]]),
    R: armTrack([[0, ARM.hips], [PUSH - 2, flung, 4], [GO + 2, balance, 5], [GO + 10, ARM.hips, 7], [CRACK + 1, balance, 4], [TERROR + 1, fistsUp, 4]]),
  },
  // the back friend: a wave at us, then hands down; then he grabs Osim's shoulders (reach, below)
  2: {
    L: armTrack([[0, ARM.hang], [PUSH - 2, flung, 4], [GO + 2, balance, 5], [GO + 14, ARM.hang, 7], [CRACK + 1, balance, 4], [TERROR + 2, ARM.forward, 4]]),
    R: (t) => {
      const base = armTrack([[0, ARM.hang], [PUSH - 2, flung, 4], [GO + 2, balance, 5], [GO + 14, ARM.hang, 7], [CRACK + 1, balance, 4], [TERROR + 2, ARM.forward, 4]])(t);
      const w = seg(t, 24, 29) * (1 - seg(t, 44, 50));
      return w > 0 ? blendArm(base, wave(t), E.inOut(w)) : base;
    },
  },
};

const FACES: Record<Who, ReturnType<typeof faceTimeline>> = {
  0: faceTimeline([[0, 'grin'], [PUSH, 'grit'], [GO + 4, 'cocky'], [40, 'grin'], [CRACK, 'wow'], [LIGHT + 2, 'focus'], [TERROR, 'panic']], { blinks: [20, 52, 74] }),
  1: faceTimeline([[0, 'grin'], [PUSH, 'grit'], [GO + 4, 'grin'], [34, 'cocky'], [56, 'smile'], [CRACK, 'wow'], [LIGHT + 2, 'focus'], [TERROR + 1, 'panic']], { blinks: [16, 46, 70] }),
  2: faceTimeline([[0, 'happy'], [PUSH, 'grit'], [GO + 4, 'happy'], [30, 'grin'], [62, 'smile'], [CRACK, 'wow'], [LIGHT + 2, 'focus'], [TERROR + 2, 'panic']], { blinks: [12, 40, 66] }),
};

// ---------------------------------------------------------------- one man
const man = (who: Who, t: number): BodySpec => {
  const s = SPOT[who];
  const p = spot(who, t);
  const yaw = s.yaw * (1 - huddleK(who, t));
  const P = local(p.x, p.z, yaw);
  // the shove: knees bend (PUSH..GO), then they spring up and glide on bent knees
  const crouch = E.inOut(seg(t, PUSH - 2, PUSH + 3)) * (1 - E.out(seg(t, GO, GO + 5)));
  const glideBend = E.inOut(seg(t, GO, GO + 6)) * 0.02;
  const scared = E.inOut(seg(t, TERROR + who, TERROR + who + 6));
  const sway = 0.03 * Math.sin(t * 0.09 + who * 1.7) * seg(t, GO, GO + 10) * (1 - scared);
  const tremble = scared * 0.012 * Math.sin(t * 2.4 + who * 2);
  // the cracks: everybody freezes, knees soften
  const freeze = E.out(seg(t, CRACK, CRACK + 4));
  const dip = 0.09 * crouch + glideBend + 0.035 * freeze + 0.04 * scared;
  const pel = P(sway + tremble, 0, 0);
  pel.y = pelvisY(1.02 - dip);
  // feet: square stance that slides with him; a little scissor while gliding (balancing on the ice);
  // into the huddle he takes two quick little steps (the slide carries the rest)
  const scissor = 0.06 * Math.sin(t * 0.11 + who) * seg(t, GO + 4, GO + 14) * (1 - freeze);
  const stepUp = (k0: number) => {
    const u = seg(t, TERROR + who + k0, TERROR + who + k0 + 4);
    return 0.05 * Math.sin(Math.PI * u);
  };
  const width = 0.17 + 0.04 * crouch - 0.03 * scared;
  const foot = (side: 1 | -1): FootSpec => {
    const lift = stepUp(side === 1 ? 0 : 3);
    const at = P(side * width + sway * 0.4, 0, side * scissor - 0.02 * crouch);
    return { at: v(at.x, ankleY(0.077 + lift), at.z), yaw: yaw + 0.14 * side, pitch: 0 };
  };
  const feet = { L: foot(1), R: foot(-1) };
  // the head: looking about, looking down at the crack, over the shoulder at the light, then front again
  const lookDown = E.inOut(seg(t, CRACK + who * 0.7, CRACK + 4 + who * 0.7)) * (1 - E.inOut(seg(t, LOOK, LOOK + 4)));
  const back = E.inOut(seg(t, LOOK + who, LOOK + who + 4)) * (1 - E.inOut(seg(t, TERROR + who - 1, TERROR + who + 3)));
  const backSide = who === 2 ? -1 : 1; // which shoulder he looks over
  const idle = 0.28 * Math.sin(t * 0.05 + who * 2.1) * seg(t, GO, GO + 10) * (1 - freeze);
  const head: [number, number, number] = [
    -0.08 + 0.42 * lookDown - 0.05 * back + 0.1 * scared,
    idle * (1 - back) + backSide * 1.05 * back,
    0.04 * Math.sin(t * 0.07 + who) * (1 - freeze),
  ];
  const fc = FACES[who](t);
  if (lookDown > 0.5) fc.gaze = [0, -0.4];
  if (back > 0.5) fc.gaze = [backSide * 0.4, 0.05];
  const b = bodyOf({
    pelvis: pel,
    torso: [0.14 * crouch - 0.06 * (1 - crouch) * (1 - scared) + 0.12 * lookDown + 0.12 * scared, yaw + backSide * 0.45 * back, 0.02 * Math.sin(t * 0.09 + who) * (1 - freeze) + (who === 0 ? -0.06 : who === 2 ? 0.06 : 0) * scared],
    armL: ARMS_OF[who].L(t),
    armR: ARMS_OF[who].R(t),
    feet,
    head,
    face: fc,
    shrug: 0.12 + 0.35 * scared,
  });
  // the back friend grabs Osim's shoulders and peeks over
  if (who === 2) {
    const o = spot(1, t);
    const w = E.inOut(seg(t, TERROR + 4, TERROR + 9));
    if (w > 0) {
      reach(b, 'L', v(o.x + 0.17, 1.44, o.z - 0.05), w, 'grip');
      reach(b, 'R', v(o.x - 0.17, 1.44, o.z - 0.05), w, 'grip');
    }
  }
  return b;
};

// ---------------------------------------------------------------- the lake, the island, the sky
const iceMaps = (): Maps =>
  paint('crx-ice', 1024, 1024, 61, (k, w, h, r) => {
    k.c.fillStyle = '#5E7290';
    k.c.fillRect(0, 0, w, h);
    for (let i = 0; i < 70; i++) blot(k.c, w, h, r() * w, r() * h, 40 + r() * 220, r() < 0.55 ? '30,44,68' : '150,170,196', 0.12);
    // wind-blown snow in streaks
    for (let i = 0; i < 90; i++) {
      const x = r() * w;
      const y = r() * h;
      const len = 60 + r() * 260;
      const g = k.c.createLinearGradient(x, y, x + len, y + len * 0.1);
      g.addColorStop(0, 'rgba(235,240,250,0)');
      g.addColorStop(0.5, `rgba(235,240,250,${0.15 + r() * 0.25})`);
      g.addColorStop(1, 'rgba(235,240,250,0)');
      k.c.strokeStyle = g;
      k.c.lineWidth = 2 + r() * 10;
      k.c.beginPath();
      k.c.moveTo(x, y);
      k.c.lineTo(x + len, y + len * 0.1);
      k.c.stroke();
    }
    // old frozen cracks and bubbles
    for (let i = 0; i < 26; i++) {
      k.c.strokeStyle = `rgba(220,235,255,${0.15 + r() * 0.2})`;
      k.c.lineWidth = 1 + r() * 1.5;
      let x = r() * w;
      let y = r() * h;
      k.c.beginPath();
      k.c.moveTo(x, y);
      for (let j = 0; j < 8; j++) {
        x += (r() - 0.5) * 70;
        y += (r() - 0.5) * 70;
        k.c.lineTo(x, y);
      }
      k.c.stroke();
    }
    for (let i = 0; i < 200; i++) {
      k.c.fillStyle = `rgba(230,240,255,${0.2 + r() * 0.3})`;
      k.c.beginPath();
      k.c.arc(r() * w, r() * h, 1 + r() * 3, 0, Math.PI * 2);
      k.c.fill();
    }
    grain(k.c, w, h, r, 5);
    k.b.fillStyle = '#808080';
    k.b.fillRect(0, 0, w, h);
    grain(k.b, w, h, r, 6);
    k.g.fillStyle = '#303030';
    k.g.fillRect(0, 0, w, h);
    for (let i = 0; i < 60; i++) blot(k.g, w, h, r() * w, r() * h, 40 + r() * 160, '150,150,150', 0.3);
  });

/** fresh cracks: white lines branching out from the middle (alpha in the picture) */
const crackTex = (seed: number) =>
  picture(`crx-crack${seed}`, 1024, 1024, (c, w, h, r) => {
    c.clearRect(0, 0, w, h);
    const branch = (x: number, y: number, a: number, len: number, width: number, depth: number) => {
      c.strokeStyle = `rgba(235,248,255,${0.55 + 0.4 * (width / 6)})`;
      c.lineWidth = width;
      c.lineCap = 'round';
      c.beginPath();
      c.moveTo(x, y);
      let px = x;
      let py = y;
      const n = 8;
      for (let i = 0; i < n; i++) {
        a += (r() - 0.5) * 0.5;
        px += Math.cos(a) * (len / n);
        py += Math.sin(a) * (len / n);
        c.lineTo(px, py);
        if (depth > 0 && r() < 0.28) branch(px, py, a + (r() < 0.5 ? -1 : 1) * (0.5 + r() * 0.6), len * 0.5, width * 0.6, depth - 1);
      }
      c.stroke();
    };
    const arms = 9;
    for (let i = 0; i < arms; i++) branch(w / 2, h / 2, (i / arms) * Math.PI * 2 + r() * 0.4, 380 + r() * 120, 6, 2);
    // the star of shattered ice right in the middle
    const g = c.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, 90);
    g.addColorStop(0, 'rgba(240,250,255,0.55)');
    g.addColorStop(1, 'rgba(240,250,255,0)');
    c.fillStyle = g;
    c.fillRect(0, 0, w, h);
  }, seed);
const Crack: React.FC<{ at: THREE.Vector3; k: number; seed: number; size: number }> = ({ at, k, seed, size }) => {
  const m = once(`crx-crackMat${seed}`, () => new THREE.MeshBasicMaterial({ map: crackTex(seed), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, toneMapped: false }));
  m.color.setRGB(1.3, 1.45, 1.6);
  m.opacity = clamp(k * 3);
  if (k <= 0) return null;
  const s = size * (0.25 + 0.75 * E.out(clamp(k)));
  return (
    <mesh position={[at.x, 0.004, at.z]} rotation={[-Math.PI / 2, 0, seed]} scale={[s, s, 1]} material={m} renderOrder={2}>
      <planeGeometry />
    </mesh>
  );
};

const skyTex = () =>
  picture('crx-sky', 8, 512, (c, w, h) => {
    const g = c.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#0E1434');
    g.addColorStop(0.25, '#26285A');
    g.addColorStop(0.4, '#5A3A72');
    g.addColorStop(0.47, '#B4567A');
    g.addColorStop(0.5, '#F08E5C');
    g.addColorStop(0.52, '#3A3450');
    g.addColorStop(1, '#1A1E30');
    c.fillStyle = g;
    c.fillRect(0, 0, w, h);
  });

const Pine: React.FC<{ p: [number, number, number]; s: number }> = ({ p, s }) => {
  const needles = plain('#1B2A26', { roughness: 0.95 });
  const snow = plain('#DCE4F2', { roughness: 0.9 });
  const trunk = plain('#2B1D16', { roughness: 0.9 });
  return (
    <group position={p} scale={s}>
      <mesh position={[0, 0.3, 0]} material={trunk}>
        <cylinderGeometry args={[0.07, 0.1, 0.6, 8]} />
      </mesh>
      {[0, 1, 2, 3].map((i) => (
        <group key={i} position={[0, 0.7 + i * 0.55, 0]}>
          <mesh material={needles} castShadow geometry={geo(`crx-pine${i}`, () => new THREE.ConeGeometry(0.95 - i * 0.2, 1.05, 9))} />
          <mesh position={[0, 0.16, 0]} material={snow} geometry={geo(`crx-pineS${i}`, () => new THREE.ConeGeometry(0.62 - i * 0.14, 0.6, 9))} />
        </group>
      ))}
    </group>
  );
};

const signTex = () =>
  picture('crx-sign', 512, 300, (c, w, h, r) => {
    c.fillStyle = '#E9DFC8';
    c.fillRect(0, 0, w, h);
    for (let i = 0; i < 300; i++) {
      c.strokeStyle = `rgba(90,60,30,${0.05 + r() * 0.1})`;
      c.beginPath();
      const y = r() * h;
      c.moveTo(0, y);
      c.lineTo(w, y + (r() - 0.5) * 6);
      c.stroke();
    }
    c.fillStyle = '#B81E2A';
    c.fillRect(0, 0, w, 16);
    c.fillRect(0, h - 16, w, 16);
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.font = `62px ${FONTS.title}`;
    c.fillStyle = '#1C2230';
    c.fillText('THIN ICE', w / 2, 82);
    c.font = `96px ${FONTS.title}`;
    c.fillStyle = '#B81E2A';
    c.fillText('TURN BACK', w / 2, 190);
  }, 7);
/** the motion-sensor light on the sign: off, a flicker, then on */
const lightOn = (f: number) => (f < LIGHT ? 0 : f < LIGHT + 1 ? 0.7 : f < LIGHT + 2 ? 0.15 : f < LIGHT + 3 ? 1 : 0.92 + 0.08 * Math.sin(f * 1.3));

const Island: React.FC<{ f: number }> = ({ f }) => {
  const snow = plain('#C9D3E6', { roughness: 0.95 });
  const rock = plain('#2A2836', { roughness: 0.95 });
  const on = lightOn(f);
  const board = once('crx-board', () => new THREE.MeshStandardMaterial({ map: signTex(), roughness: 0.8, emissive: '#FFFFFF', emissiveMap: signTex(), emissiveIntensity: 0 }));
  // before the light clicks on the sign is just a dark board in the dusk
  board.emissiveIntensity = 0.7 * on;
  board.color.setScalar(0.025 + 0.975 * Math.min(1, on));
  const post = plain('#3A2618', { roughness: 0.9 });
  const lampLens = once('crx-lamp', () => new THREE.MeshBasicMaterial({ color: '#333' }));
  lampLens.color.setRGB(0.25 + 3 * on, 0.25 + 2.8 * on, 0.22 + 2.2 * on);
  const trees = React.useMemo(() => {
    const r = rng(41);
    return Array.from({ length: 13 }, () => ({ x: (r() - 0.5) * 11, z: ISLE_Z - 1.6 - r() * 2.4, s: 0.8 + r() * 0.9 }));
  }, []);
  return (
    <group>
      <mesh position={[0.6, -0.35, ISLE_Z - 1.4]} scale={[7.5, 1.6, 3.4]} material={snow} receiveShadow>
        <sphereGeometry args={[1, 40, 20]} />
      </mesh>
      <mesh position={[-2.6, 0.1, ISLE_Z + 0.2]} scale={[1.2, 0.6, 0.9]} rotation={[0.2, 0.6, 0]} material={rock}>
        <dodecahedronGeometry args={[1, 1]} />
      </mesh>
      {trees.map((t, i) => (
        <Pine key={i} p={[t.x, 0.6, t.z]} s={t.s} />
      ))}
      {/* the sign on its posts at the island's edge, and the light on top */}
      <group position={SIGN} rotation={[0, 0.12, 0.03]}>
        {[-0.75, 0.75].map((x) => (
          <mesh key={x} position={[x, 0.85, -0.03]} material={post} castShadow>
            <boxGeometry args={[0.1, 1.9, 0.1]} />
          </mesh>
        ))}
        <mesh position={[0, 1.45, 0.03]} material={board}>
          <boxGeometry args={[2.0, 1.17, 0.05]} />
        </mesh>
        <mesh position={[0, 2.12, 0.12]} rotation={[0.5, 0, 0]} material={plain('#1A1C22', { roughness: 0.5, metalness: 0.5 })}>
          <boxGeometry args={[0.34, 0.14, 0.18]} />
        </mesh>
        <mesh position={[0, 2.08, 0.21]} rotation={[0.5, 0, 0]} material={lampLens}>
          <boxGeometry args={[0.28, 0.1, 0.01]} />
        </mesh>
        {on > 0.01 && (
          <>
            <Halo p={[0, 2.08, 0.3]} s={0.9} c="#FFF1D0" i={0.9 * on} id="crx-lampGlow" />
            <pointLight position={[0, 2.0, 0.9]} color="#FFF0D8" intensity={14 * on} distance={7} decay={2} />
          </>
        )}
      </group>
    </group>
  );
};

const Set: React.FC<{ f: number }> = ({ f }) => {
  const ice = iceMaps();
  const sky = once('crx-skyMat', () => new THREE.MeshBasicMaterial({ map: skyTex(), side: THREE.BackSide, fog: false, depthWrite: false }));
  const dusk = 1 - 0.3 * E.in(clamp(f / 120));
  sky.color.setRGB(dusk, dusk, dusk);
  const shore = React.useMemo(() => {
    const r = rng(9);
    return Array.from({ length: 34 }, () => ({ x: (r() - 0.5) * 50, z: -26 - r() * 6, s: 1.4 + r() * 1.6 }));
  }, []);
  const o = spot(1, f);
  return (
    <>
      <color attach="background" args={['#1A1E30']} />
      <fogExp2 attach="fog" args={['#5E4C78', 0.022]} />
      <mesh material={sky} renderOrder={-10}>
        <sphereGeometry args={[55, 32, 24]} />
      </mesh>
      {/* where the sun just went down, behind the island */}
      <Halo p={[2.5, 1.2, -40]} s={26} c="#FF9A5A" i={0.55 * dusk} id="crx-sun" />
      <Halo p={[2.5, 0.6, -40]} s={9} c="#FFD2A0" i={0.5 * dusk} id="crx-sunCore" />
      {/* ---- light: the afterglow behind them (rim), a soft lilac sky in front (key), the lamp when it clicks on */}
      <directionalLight position={[3, 2.6, -12]} color="#FF9F6A" intensity={2.4 * dusk} />
      <directionalLight position={[-4, 6, 8]} color="#D9CCFF" intensity={1.7} castShadow shadow-mapSize={[2048, 2048]} shadow-bias={-0.0005} shadow-normalBias={0.02}>
        <orthographicCamera attach="shadow-camera" args={[-4, 4, 4, -4, 1, 30]} />
      </directionalLight>
      <directionalLight position={[5, 3, 6]} color="#FFC7A8" intensity={0.8} />
      <hemisphereLight args={['#8A8FD6', '#232440', 0.85]} />
      <pointLight position={[o.x + 0.4, 2.6, o.z + 2.6]} color="#FFE0C8" intensity={3.0} distance={6} decay={2} />
      <WetGround maps={ice} tile={4} y={0} size={[90, 90]} at={[0, -18]} color="#B8C6DE" strength={0.6} bumpScale={0.15} res={0.5} rough={0.25} ripple={0.002} />
      <Crack at={v(o.x, 0, o.z + 0.2)} k={seg(f, CRACK, CRACK + 7)} seed={1} size={3.2} />
      <Crack at={v(o.x - 0.6, 0, o.z - 0.6)} k={seg(f, CRACK2, CRACK2 + 6)} seed={2} size={4.6} />
      <Island f={f} />
      {shore.map((t, i) => (
        <Pine key={i} p={[t.x, 0, t.z]} s={t.s} />
      ))}
      <Snowfall f={f} n={700} min={[-4, 0, -8]} size={[8, 5, 12]} fall={0.35} flake={[0.008, 0.02]} wind={[0.15, 0.05]} tint={[1.1, 1.05, 1.15]} alpha={0.7} seed={31} />
    </>
  );
};

// ---------------------------------------------------------------- hats and shades
type Props = { f: number };
const CrxProps: React.FC<{ shot: Shot; props: Props; rig?: RigView; cast?: CastView[] }> = ({ rig, cast }) => (
  <>
    <OnHead head={rig?.head} at={[0, 0.043, 0.117]}>
      <Shades />
    </OnHead>
    <OnHead head={cast?.[0]?.rig?.head} at={[0, 0.09, -0.015]} rot={[-0.12, 0, 0]}>
      <Beanie c="#E0582F" dark="#A83C1E" />
    </OnHead>
    <OnHead head={cast?.[1]?.rig?.head} at={[0, 0.115, -0.01]} rot={[-0.08, 0, 0]}>
      <Cap c="#2F66E6" dark="#1C46A8" />
    </OnHead>
  </>
);

export const crossingAlt: ClipDef<Props> = {
  id: 'joke-crossing-alt-3d',
  set: 'custom',
  Set,
  envAt: [0, 1.4, 2],
  remap: makeRemap(),
  character: 'blender',
  cast: [({ t }) => man(0, t), ({ t }) => man(2, t)],
  camera: camDef(
    {
      az: [[0, 14], [GO, 12], [CRACK, 8], [LIGHT, 6], [TERROR, 4], [165, 2]],
      y: [[0, 2.3], [GO, 2.35], [CRACK, 2.6], [LIGHT + 2, 2.9], [TERROR + 2, 2.5], [165, 2.4]],
      dist: [[0, 5.6], [GO, 5.6], [CRACK, 4.7], [LIGHT + 2, 5.2], [TERROR + 2, 4.2], [165, 4.0]],
      ty: [[0, 1.3], [CRACK, 1.15], [LIGHT + 2, 1.55], [TERROR + 2, 1.3], [165, 1.3]],
      tx: [[0, 0], [165, 0]],
      tz: [[0, 0.1], [GO, slideZ(GO) + 0.1], [40, slideZ(40) + 0.1], [80, slideZ(80) + 0.1], [120, slideZ(120)], [165, slideZ(165)]],
      fov: [[0, 40], [165, 40]],
    },
    [[CRACK, 0.35], [LIGHT, 0.4], [TERROR, 0.5], [CRACK2, 0.6]],
  ),
  state: ({ t, f }: Shot) => ({ body: man(1, t), props: { f } }),
  Props: CrxProps,
  words: [
    { f: 22, text: 'smooth.', x: 760, y: 640, size: 100, rot: 6, color: '#FFE7C2', dur: 14 },
    { f: 52, text: 'WHO NEEDS A BOAT', x: 520, y: 520, size: 74, rot: -4, color: '#C9D6F2', dur: 16 },
    { f: CRACK + 1, text: 'crk…', x: 300, y: 1650, size: 110, rot: -8, color: '#E6F4FF', dur: 9 },
    { f: TERROR + 1, text: '!', x: 230, y: 980, size: 120, rot: -10, color: '#FFD064', dur: 16 },
    { f: TERROR + 3, text: '!!', x: 560, y: 760, size: 140, rot: 0, color: '#FFD064', dur: 14 },
    { f: TERROR + 5, text: '!', x: 880, y: 860, size: 120, rot: 8, color: '#FFD064', dur: 12 },
    { f: CRACK2, text: 'CRAAACK', x: 540, y: 1780, size: 150, rot: -5, color: '#E6F4FF', dur: 14 },
  ],
  shorts: true,
  skirtStiff: 0.75,
  cardLift: 0.12,
  card: { kind: 'ribbon', title: 'THE CROSSING', start: CARD, pts: '3', unit: 'MEN', caption: 'IN LOVING MEMORY (THEY’RE FINE)', color: NAVY, dark: '#232A45', light: '#C9D6F2' },
  fx: fxHits([[CRACK, 0.3], [LIGHT, 0.4], [CRACK2, 0.5]], { bloom: 0.9, exp: 1.05 }),
};
