import React from 'react';
import * as THREE from 'three';
import { RigView } from '../blender/rig';
import { E, clamp, rng, seg } from '../kit/math';
import { ArmPose, blendArm, v } from '../kit/moves';
import { BodySpec, EXPR, FootSpec, faceTimeline, makeRemap } from '../kit/rig';
import { ClipDef, Shot } from '../kit/stage';
import { ARM, Box, Cyl, Sky, bodyOf, camDef, footAt, fxHits, mat, pelvisY, reach, walk } from './kit';
import { Glitter, Halo, Slab, Snowfall, geo, glow, metric, once, planks, slabs, snowMaps, snowSoft, surface } from './look';
import { Spruce, Window, siding } from './suburb';

// joke-basement-3d · Operation Basement. Night, the back of Dean's townhouse:
// siding, shutters, a snowy patio, the fences of the neighbours' yards, the AC
// unit with a black cat on it (the only witness). The upstairs light goes out
// (6). The basement's sliding glass door slides open just a crack (12-26) and
// Dean squeezes into the gap sideways (24-36)... and sticks (36-66, HNNG 42).
// POP (68): he shoots out onto the patio, spinning, and lands in a crouch
// (82), then tiptoes off into the dark (84 on). The cat blinks (60) and, at
// 104, looks away. Card at 120.

const LIGHTS_OUT = 6;
const SLIDE0 = 12;
const SLIDE1 = 26;
const IN0 = 22;
const STUCK = 36;
const HNNG = 42;
const POP = 68;
const LAND = 82;
const TIP = 86;
const BLINK = 60;
const AWAY = 104;
const CARD = 120;

Object.assign(EXPR, {
  sneak: { lid: 0.32, lidLow: 0.3, lidTilt: 0.05, browY: 0.012, browAng: 0.1, mouth: 'grin', mouthScale: 0.85, blush: 0.35 },
});

// ---------------------------------------------------------------- the door
const DOOR_W = 1.8; // the opening, x -0.9 to 0.9
const DOOR_H = 2.1;
const X1 = DOOR_W / 2;
const CRACK = 0.36; // how far the panel slides: "just a crack"
/** the sliding panel's offset (it slides left, behind the fixed one), rattling while he's stuck, knocked open by the pop */
const slideAt = (f: number) => {
  const open = -CRACK * E.sine(seg(f, SLIDE0, SLIDE1));
  const rattle = f > HNNG - 2 && f < POP ? 0.012 * Math.sin(f * 2.6) * Math.sin(Math.PI * seg(f, HNNG - 2, POP)) : 0;
  const knock = -0.26 * E.out(seg(f, POP, POP + 3)) + 0.04 * Math.sin(Math.PI * seg(f, POP + 3, POP + 9));
  return open + rattle + knock;
};
const GAP_X = X1 - CRACK / 2; // the middle of the crack
const gapEdge = (f: number) => X1 + slideAt(f) - 0.02; // where the sliding panel's edge is

// ---------------------------------------------------------------- Dean
const LAND_AT = v(1.12, 0, 1.85);
const TIPTOE = { t0: TIP, t1: TIP + 48, from: [LAND_AT.x, LAND_AT.z] as [number, number], to: [3.7, 2.35] as [number, number], step: 6, lift: 0.17, width: 0.15 };
const deanFace = faceTimeline(
  [[0, 'focus'], [IN0 + 2, 'grit'], [STUCK, 'strain'], [HNNG, 'pop'], [HNNG + 6, 'strain'], [POP - 6, 'wince'], [POP, 'panic'], [LAND, 'wince'], [TIP - 2, 'sneak']],
  { blinks: [16, 92, 112] },
);
const sneak = (s: number): ArmPose => ({ at: [0.3, 0.3 + 0.04 * s, 0.28 + 0.12 * s], axis: [0, 0, 1], pole: [1, -0.4, -0.5], shape: 'open', palm: [0, -1, 0.3] });
const pushOut: ArmPose = { at: [0.42, 0.2, 0.4], axis: [0, 1, 0], pole: [1, -0.4, -0.3], shape: 'open', palm: [0, 0, 1] };

const SIDEWAYS = Math.PI / 2; // facing +x: chest to the crack's edge, his right side out to the patio
const left = (yaw: number) => v(Math.cos(yaw), 0, -Math.sin(yaw));
const fwd = (yaw: number) => v(Math.sin(yaw), 0, Math.cos(yaw));
const flat = (x: number, z: number, yaw: number, pitch = 0): FootSpec => footAt(v(x, 0.077, z), yaw, pitch);

/** where he is in the gap, from inside (-z) to wedged (z 0) */
const squeezeZ = (t: number) => {
  if (t < IN0) return -1.25;
  const u = seg(t, IN0, STUCK);
  const back = (x: number) => 1 + 2.4 * (x - 1) ** 3 + 1.4 * (x - 1) ** 2; // back-out ease
  const z = -1.25 + 1.17 * back(u); // ends straddling the glass: half in, half out
  const windUp = -0.07 * E.sine(seg(t, POP - 6, POP - 1));
  return z + windUp;
};

const deanBody = (t: number): BodySpec => {
  const face = deanFace(t);
  // ---- inside and squeezing in, then stuck
  if (t < POP) {
    const z = squeezeZ(t);
    const stuck = seg(t, STUCK - 2, STUCK + 2);
    const strain = t > STUCK ? Math.sin(Math.PI * seg(t, STUCK, POP)) : 0;
    const jit = 0.012 * Math.sin(t * 3.1) * strain;
    const pelvis = v(GAP_X + jit, pelvisY(0.99 - 0.02 * strain), z);
    const roll = 0.05 * Math.sin(t * 2.2) * strain;
    const feet = {
      L: flat(GAP_X - 0.02, Math.min(z - 0.2, -0.18), SIDEWAYS - 0.1),
      R: flat(GAP_X + 0.03, z + 0.24 * clamp((t - IN0) / 8), SIDEWAYS + 0.12),
    };
    const b = bodyOf({
      pelvis,
      torso: [0.04 + 0.05 * strain, SIDEWAYS + 0.06 * strain, roll],
      armL: blendArm(ARM.hang, pushOut, stuck),
      armR: blendArm(ARM.hang, pushOut, stuck),
      feet,
      head: [-0.04, -0.75 * E.sine(seg(t, IN0 + 4, STUCK)) + 0.08 * Math.sin(t * 0.9) * strain, 0.08 * strain],
      face,
      shrug: 0.25 + 0.25 * strain,
    });
    if (t > STUCK - 4) {
      const w = E.sine(seg(t, STUCK - 4, STUCK));
      // his right hand grips the outside of the frame, his left shoves at the sliding panel's edge
      reach(b, 'R', v(X1 + 0.07, 1.32, 0.05), w, 'grip');
      reach(b, 'L', v(gapEdge(t) - 0.04, 1.18 + 0.02 * Math.sin(t * 1.7), -0.12), w, 'open');
    }
    return b;
  }
  // ---- POP: out through the crack, spinning, legs tucked, arms flailing; down in a crouch
  if (t < TIP) {
    const u = seg(t, POP, LAND);
    const start = v(GAP_X, 0, 0.04);
    const g = start.clone().lerp(LAND_AT, E.out(u));
    const air = Math.sin(Math.PI * u);
    const crouch = t >= LAND ? 1 - E.sine(seg(t, LAND + 1, TIP)) : 0;
    const realY = t < LAND ? 1.0 + 0.85 * air : 0.99 - 0.24 * crouch;
    const yaw = SIDEWAYS + Math.PI * 2 * E.out(u);
    const flail = 0.5 + 0.5 * Math.sin(t * 1.4);
    const fl = blendArm(ARM.wide, ARM.panic, flail);
    const fr = blendArm(ARM.panic, ARM.wide, flail);
    const lft = left(yaw);
    const bk = fwd(yaw).multiplyScalar(-0.12);
    const ankle = (side: number) => {
      const s = lft.clone().multiplyScalar(0.15 * side);
      if (t >= LAND) return flat(LAND_AT.x + s.x, LAND_AT.z + s.z, yaw + 0.12 * side);
      const y = Math.max(0.077, realY - 0.62 - 0.08 * side * Math.sin(t * 1.4));
      return footAt(v(g.x + s.x + bk.x, y, g.z + s.z + bk.z), yaw, 0.6);
    };
    const land = t >= LAND ? 1 - E.sine(seg(t, LAND, LAND + 3)) : 0;
    return bodyOf({
      pelvis: v(g.x, pelvisY(realY), g.z),
      torso: [t < LAND ? -0.15 * air : 0.35 * crouch, yaw, 0.12 * Math.sin(t * 0.9) * air],
      armL: t < LAND ? fl : blendArm(ARM.wide, sneak(0), E.sine(seg(t, LAND + 1, TIP))),
      armR: t < LAND ? fr : blendArm(ARM.wide, sneak(0), E.sine(seg(t, LAND + 1, TIP))),
      feet: { L: ankle(1), R: ankle(-1) },
      head: [0.1 * land, 0, 0],
      face,
      shrug: 0.3,
    });
  }
  // ---- tiptoe off into the dark: low, high knees, on his toes, a look back at the house
  const w = walk(t, TIPTOE);
  const lower = 0.07;
  const bob = 0.03 * Math.abs(Math.sin(Math.PI * w.phase));
  const pelvis = v(w.pelvis.x, pelvisY(0.99 - lower + bob), w.pelvis.z);
  const toe = (f0: FootSpec): FootSpec => ({ ...f0, at: f0.at.clone(), pitch: Math.max(f0.pitch, 0.55) });
  const s = Math.cos(Math.PI * w.phase);
  const look = t < AWAY ? -0.85 * E.sine(seg(t, TIP, TIP + 6)) : -0.85 + 0.85 * E.sine(seg(t, AWAY + 2, AWAY + 8));
  return bodyOf({
    pelvis,
    torso: [0.3, w.yaw, 0.05 * s],
    armL: sneak(s),
    armR: sneak(-s),
    feet: { L: toe(w.feet.L), R: toe(w.feet.R) },
    head: [-0.1, look, 0],
    face,
    shrug: 0.35,
  });
};
/** a point near his middle (for the cat's eyes) */
const deanAt = (t: number) => deanBody(t).pelvis;

// ---------------------------------------------------------------- the cat on the AC unit
const AC = v(2.25, 0, 0.42);
const Cat: React.FC<{ f: number }> = ({ f }) => {
  const fur = mat('#16161C', { r: 0.9 });
  const top = AC.clone().add(v(0, 0.74, 0.02));
  const d = deanAt(f);
  const follow = clamp(Math.atan2(d.x - top.x, d.z - top.z), -1.3, 1.3);
  const away = E.sine(seg(f, AWAY, AWAY + 5));
  const yaw = follow * (1 - away) + -1.25 * away;
  const blink = Math.max(0, 1 - Math.abs(f - BLINK) / 2.2);
  const eyeY = Math.max(0.08, (1 - blink) * (1 - 0.88 * away));
  const tail = 0.25 * Math.sin(f * 0.18);
  return (
    <group position={top} rotation={[0, -0.5, 0]}>
      <mesh position={[0, 0.13, 0]} scale={[0.11, 0.16, 0.14]} material={fur} castShadow>
        <sphereGeometry args={[1, 20, 14]} />
      </mesh>
      <mesh position={[0, 0.04, 0.04]} scale={[0.13, 0.06, 0.15]} material={fur} castShadow>
        <sphereGeometry args={[1, 16, 10]} />
      </mesh>
      {/* the tail curled round, its tip twitching */}
      <group position={[0, 0.03, -0.12]} rotation={[0, tail, 0]}>
        <mesh rotation={[Math.PI / 2, 0, 0]} material={fur}>
          <torusGeometry args={[0.12, 0.02, 8, 20, Math.PI * 1.1]} />
        </mesh>
      </group>
      <group position={[0, 0.32, 0.05]} rotation={[0, yaw + 0.5, 0]}>
        <mesh scale={[0.085, 0.075, 0.08]} material={fur} castShadow>
          <sphereGeometry args={[1, 20, 14]} />
        </mesh>
        {[-1, 1].map((s) => (
          <mesh key={s} position={[s * 0.06, 0.085, -0.005]} rotation={[0, 0, -s * 0.28]} material={fur}>
            <coneGeometry args={[0.032, 0.075, 4]} />
          </mesh>
        ))}
        {[-1, 1].map((s) => (
          <mesh key={s} position={[s * 0.038, 0.015, 0.085]} scale={[0.022, 0.022 * eyeY, 0.01]} material={glow('#B8FF6A', 2.6)}>
            <sphereGeometry args={[1, 12, 8]} />
          </mesh>
        ))}
        <mesh position={[0, -0.02, 0.095]} material={mat('#3A2A30')}>
          <sphereGeometry args={[0.008, 8, 6]} />
        </mesh>
      </group>
    </group>
  );
};

// ---------------------------------------------------------------- the yard
const MOON = new THREE.Vector3(-0.42, 0.62, 0.66).normalize();
const WALL = siding(38, 20, 70, 3);
const NEXT_L = siding(32, 22, 62, 4);
const NEXT_R = siding(150, 10, 48, 5);
const FENCE_X = 6.0; // wide enough that the camera, swung round to the right, stays inside the yard

const Fence: React.FC<{ x: number; z0: number; z1: number; gate?: [number, number] }> = ({ x, z0, z1, gate }) => {
  const boards = surface('ob-fence', planks({ hue: 28, sat: 22, light: 34, n: 1, seed: 7, weather: 0.6 }), { bumpScale: 1, color: '#8E8478' });
  const n = Math.round((z1 - z0) / 0.16);
  return (
    <group>
      {Array.from({ length: n }, (_, i) => {
        const z = z0 + (i + 0.5) * 0.16;
        if (gate && z > gate[0] && z < gate[1]) return null;
        const h = 1.8 + 0.03 * Math.sin(i * 2.1);
        return <Slab key={i} p={[x, h / 2, z]} s={[0.03, h, 0.145]} m={boards} tile={2} />;
      })}
      {[0.4, 1.5].map((y) => (
        <Box key={y} p={[x - 0.04, y, (z0 + z1) / 2]} s={[0.05, 0.09, z1 - z0]} c="#5E554C" r={0.01} />
      ))}
      <mesh position={[x, 1.83, (z0 + z1) / 2]} scale={[0.07, 0.04, (z1 - z0) / 2]} material={snowSoft(31)}>
        <sphereGeometry args={[1, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2]} />
      </mesh>
    </group>
  );
};

/** the back wall, with the basement door's opening and two rows of windows; the neighbours' walls carry on either side */
const Wall: React.FC<{ f: number }> = ({ f }) => {
  const lit = f < LIGHTS_OUT;
  const foundation = surface('ob-found', slabs({ base: '#8C8A86', seed: 17 }), { bumpScale: 0.6 });
  return (
    <group>
      {/* Dean's house: siding all round the door */}
      <Slab p={[-(FENCE_X + X1) / 2 - 0.02, 3.3, -0.1]} s={[FENCE_X - X1 - 0.04, 6.6, 0.2]} m={WALL} tile={1.4} />
      <Slab p={[(FENCE_X + X1) / 2 + 0.02, 3.3, -0.1]} s={[FENCE_X - X1 - 0.04, 6.6, 0.2]} m={WALL} tile={1.4} />
      <Slab p={[0, (6.6 + DOOR_H) / 2, -0.1]} s={[DOOR_W + 0.1, 6.6 - DOOR_H, 0.2]} m={WALL} tile={1.4} />
      <Slab p={[-(FENCE_X + X1) / 2, 0.15, 0.01]} s={[FENCE_X - X1, 0.3, 0.05]} m={foundation} tile={1.2} />
      <Slab p={[(FENCE_X + X1) / 2, 0.15, 0.01]} s={[FENCE_X - X1, 0.3, 0.05]} m={foundation} tile={1.2} />
      {/* the neighbours */}
      <Slab p={[-FENCE_X - 3.6, 3.3, -0.25]} s={[7.2, 6.6, 0.2]} m={NEXT_L} tile={1.4} />
      <Slab p={[FENCE_X + 3.6, 3.3, -0.05]} s={[7.2, 6.6, 0.2]} m={NEXT_R} tile={1.4} />
      {/* the eaves, the gutter, a few icicles */}
      <Box p={[0, 6.68, 0.18]} s={[2 * FENCE_X + 14.4, 0.2, 0.5]} c="#2A2E3A" r={0.03} />
      <Box p={[0, 6.56, 0.42]} s={[2 * FENCE_X + 14.4, 0.12, 0.12]} c="#E8E6E0" r={0.03} />
      {Array.from({ length: 26 }, (_, i) => {
        const x = -6 + i * 0.47 + 0.13 * Math.sin(i * 3.1);
        const h = 0.1 + 0.22 * Math.abs(Math.sin(i * 1.7));
        return (
          <mesh key={i} position={[x, 6.5 - h / 2, 0.44]} rotation={[Math.PI, 0, 0]} material={once('ob-ice', () => new THREE.MeshStandardMaterial({ color: '#DDEBFF', roughness: 0.1, metalness: 0.1, transparent: true, opacity: 0.85 }))}>
            <coneGeometry args={[0.025, h, 6]} />
          </mesh>
        );
      })}
      {/* upstairs (the middle one is lit until the light goes out), the kitchen floor (dark) */}
      {[-1.5, 0.75, 2.9].map((x, i) => (
        <Window key={x} p={[x, 5.0, 0.0]} w={0.9} h={1.15} lit={lit && i === 1} night shutter="#22283A" />
      ))}
      {[-1.5, 2.9].map((x) => (
        <Window key={x} p={[x, 3.1, 0.0]} w={0.9} h={1.15} night shutter="#22283A" />
      ))}
      {lit && <pointLight position={[0.75, 5.0, 0.9]} color="#FFC07A" intensity={9} distance={6} decay={1.6} />}
      {lit && <Halo p={[0.75, 5.0, 0.25]} s={1.6} c="#FFB868" i={0.35} id="ob-lit" />}
      {/* the neighbour on the right is still up: a warm window over the fence */}
      <Window p={[FENCE_X + 2.0, 3.1, 0.15]} w={0.9} h={1.15} lit night shutter="#3A2A22" />
      <Window p={[FENCE_X + 2.0, 5.0, 0.15]} w={0.9} h={1.15} night shutter="#3A2A22" />
      <Window p={[-FENCE_X - 2.2, 5.0, -0.1]} w={0.9} h={1.15} night shutter="#2A3A2E" />
      <pointLight position={[FENCE_X + 2.0, 3.1, 1.4]} color="#FFB870" intensity={7} distance={8} decay={1.5} />
      {/* the porch lamp by the door (off), the hose reel */}
      <group position={[-1.25, 2.0, 0.02]}>
        <Box s={[0.14, 0.24, 0.1]} c="#1A1A20" r={0.02} />
        <mesh position={[0, -0.02, 0.07]} material={mat('#3A3A44', { r: 0.2, m: 0.3 })}>
          <sphereGeometry args={[0.05, 12, 8]} />
        </mesh>
      </group>
      <group position={[-2.3, 0.75, 0.1]}>
        <Cyl r={0.26} h={0.14} c="#2E6B3A" rot={[Math.PI / 2, 0, 0]} n={20} />
        <mesh rotation={[0, 0, 0]} material={mat('#3B8A4A', { r: 0.6 })}>
          <torusGeometry args={[0.2, 0.035, 8, 24]} />
        </mesh>
      </group>
    </group>
  );
};

/** the sliding glass door: aluminium frame, a fixed left panel, the right one sliding behind it; the dark basement behind */
const Door: React.FC<{ f: number }> = ({ f }) => {
  const alu = mat('#B8BCC4', { m: 0.8, r: 0.32 });
  const glass = once('ob-glass', () => new THREE.MeshStandardMaterial({ color: '#8FA4C8', roughness: 0.04, metalness: 0.2, transparent: true, opacity: 0.22, depthWrite: false, envMapIntensity: 2.4, side: THREE.DoubleSide }));
  const slide = slideAt(f);
  const Panel: React.FC<{ x: number; z: number }> = ({ x, z }) => (
    <group position={[x, DOOR_H / 2, z]}>
      <mesh material={glass}>
        <planeGeometry args={[X1 - 0.04, DOOR_H - 0.08]} />
      </mesh>
      <Box p={[-(X1 - 0.02) / 2, 0, 0]} s={[0.05, DOOR_H, 0.05]} material={alu} r={0.01} />
      <Box p={[(X1 - 0.02) / 2, 0, 0]} s={[0.05, DOOR_H, 0.05]} material={alu} r={0.01} />
      <Box p={[0, DOOR_H / 2 - 0.03, 0]} s={[X1, 0.06, 0.05]} material={alu} r={0.01} />
      <Box p={[0, -DOOR_H / 2 + 0.04, 0]} s={[X1, 0.08, 0.05]} material={alu} r={0.01} />
    </group>
  );
  return (
    <group>
      {/* the frame */}
      <Box p={[-X1 - 0.04, DOOR_H / 2, -0.08]} s={[0.08, DOOR_H + 0.08, 0.22]} material={alu} r={0.01} />
      <Box p={[X1 + 0.04, DOOR_H / 2, -0.08]} s={[0.08, DOOR_H + 0.08, 0.22]} material={alu} r={0.01} />
      <Box p={[0, DOOR_H + 0.04, -0.08]} s={[DOOR_W + 0.16, 0.08, 0.22]} material={alu} r={0.01} />
      <Box p={[0, 0.015, -0.08]} s={[DOOR_W + 0.16, 0.03, 0.24]} c="#6A6E76" r={0.008} />
      <Panel x={-X1 / 2} z={-0.04} />
      <group position={[slide, 0, 0]}>
        <Panel x={X1 / 2} z={-0.12} />
        <Box p={[0.06, 1.05, -0.08]} s={[0.025, 0.24, 0.03]} c="#2A2A30" r={0.008} />
      </group>
      {/* the basement: dark, a couch, a lamp, the stairs up */}
      <mesh position={[0, 1.3, -2.4]} material={mat('#121424', { r: 0.95, side: THREE.BackSide })}>
        <boxGeometry args={[4.4, 2.6, 4.4]} />
      </mesh>
      <Box p={[-1.0, 0.3, -3.6]} s={[1.8, 0.6, 0.8]} c="#2A2440" r={0.12} />
      <Box p={[-1.0, 0.75, -3.95]} s={[1.8, 0.5, 0.2]} c="#2A2440" r={0.08} />
      {Array.from({ length: 7 }, (_, i) => (
        <Box key={i} p={[1.6, 0.11 + i * 0.22, -1.6 - i * 0.26]} s={[0.9, 0.05, 0.3]} c="#3A3040" r={0.01} />
      ))}
      <pointLight position={[0.3, 1.9, -1.6]} color="#5A6AA8" intensity={1.2} distance={4} decay={2} />
    </group>
  );
};

const Set: React.FC<{ f: number }> = ({ f }) => {
  const snow = surface('ob-snow', snowMaps(11), { bumpScale: 0.9, color: '#D8E2F4' });
  const patio = surface('ob-patio', slabs({ base: '#7E7A74', seed: 23 }), { bumpScale: 0.8, color: '#C8CCD8' });
  const r = rng(8);
  return (
    <>
      <color attach="background" args={['#070A1C']} />
      <fog attach="fog" args={['#0C1230', 14, 46]} />
      <Sky top="#03050F" mid="#121C44" low="#1E2A58" stars={420} moon={[-12, 17, -30]} />
      <Halo p={[-12, 17, -30]} s={9} c="#A8B8FF" i={0.5} id="ob-moon" />
      {/* light: a cold moon over the left fence, the sky's faint blue, the neighbour's warm window */}
      <directionalLight position={MOON.clone().multiplyScalar(14).add(v(1.2, 0, 1))} target-position={[1.2, 0.8, 1]} color="#A4B8FF" intensity={1.9} castShadow shadow-mapSize={[4096, 4096]} shadow-bias={-0.0004} shadow-normalBias={0.04} shadow-radius={4}>
        <orthographicCamera attach="shadow-camera" args={[-7, 7, 7, -7, 1, 40]} />
      </directionalLight>
      <hemisphereLight args={['#3C4C8A', '#141A2E', 0.32]} />
      <directionalLight position={[3, 2, 9]} color="#7486C8" intensity={0.55} />
      <directionalLight position={[6, 3, -4]} color="#8FA0E0" intensity={0.5} />
      {/* the patio, the snowy lawn beyond it */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.004, 1.5]} geometry={geo('ob-patio', () => metric(new THREE.PlaneGeometry(2 * FENCE_X, 3), 1.2))} material={patio} receiveShadow />
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, 12]} geometry={geo('ob-lawn', () => metric(new THREE.PlaneGeometry(60, 21), 2.4))} material={snow} receiveShadow />
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.002, 0]} geometry={geo('ob-under', () => new THREE.PlaneGeometry(80, 80))} material={snow} receiveShadow />
      {/* snow drifted along the patio's edge and against the wall */}
      {[-1, 1].map((s) => (
        <mesh key={s} position={[s * (FENCE_X + X1) / 2, 0, 0.05]} scale={[(FENCE_X - X1) / 2 - 0.1, 0.12, 0.16]} material={snowSoft(33)} receiveShadow>
          <sphereGeometry args={[1, 24, 8, 0, Math.PI * 2, 0, Math.PI / 2]} />
        </mesh>
      ))}
      <Glitter f={f} n={900} area={[-4.2, 4.2, 3.1, 9]} seed={61} tint={[4, 4.4, 6]} size={0.014} rate={0.25} />
      <Wall f={f} />
      <Door f={f} />
      <Fence x={-FENCE_X} z0={0} z1={7.5} />
      <Fence x={FENCE_X} z0={0} z1={7.5} gate={[2.0, 3.0]} />
      {/* the AC unit (the cat's seat), the grill under its cover, two patio chairs, a sled */}
      <group position={AC}>
        <Box p={[0, 0.36, 0]} s={[0.76, 0.72, 0.72]} c="#9EA2A8" r={0.04} o={{ m: 0.4, r: 0.45 }} />
        <mesh position={[0, 0.725, 0]} rotation={[-Math.PI / 2, 0, 0]} material={mat('#3A3C42', { r: 0.6 })}>
          <circleGeometry args={[0.26, 28]} />
        </mesh>
        {[-0.2, -0.1, 0, 0.1, 0.2].map((x) => (
          <Box key={x} p={[x, 0.38, 0.365]} s={[0.012, 0.6, 0.01]} c="#6A6E76" r={0.004} shadow={false} />
        ))}
      </group>
      <group position={[-2.6, 0, 1.1]} rotation={[0, 0.4, 0]}>
        <mesh position={[0, 0.62, 0]} scale={[0.36, 0.55, 0.3]} material={mat('#1E2230', { r: 0.7 })} castShadow>
          <sphereGeometry args={[1, 20, 12]} />
        </mesh>
        <Cyl p={[0, 0.25, 0]} r={0.3} h={0.5} c="#1E2230" o={{ r: 0.7 }} />
        <mesh position={[0, 1.08, 0]} scale={[0.3, 0.07, 0.24]} material={snowSoft(34)}>
          <sphereGeometry args={[1, 14, 6, 0, Math.PI * 2, 0, Math.PI / 2]} />
        </mesh>
      </group>
      {[[-1.7, 2.3, 0.5], [-0.9, 2.55, -0.3]].map(([x, z, yaw], i) => (
        <group key={i} position={[x, 0, z]} rotation={[0, yaw, 0]}>
          <Box p={[0, 0.42, 0]} s={[0.5, 0.05, 0.5]} c="#2B3A4A" r={0.02} />
          <Box p={[0, 0.72, -0.24]} s={[0.5, 0.55, 0.04]} c="#2B3A4A" r={0.02} />
          {[[-0.22, -0.22], [0.22, -0.22], [-0.22, 0.22], [0.22, 0.22]].map(([a, b]) => (
            <Cyl key={`${a}${b}`} p={[a, 0.2, b]} r={0.015} h={0.4} c="#2B3A4A" n={6} />
          ))}
          <mesh position={[0, 0.45, 0]} scale={[0.24, 0.05, 0.24]} material={snowSoft(35)}>
            <sphereGeometry args={[1, 14, 6, 0, Math.PI * 2, 0, Math.PI / 2]} />
          </mesh>
        </group>
      ))}
      <group position={[-FENCE_X + 0.25, 0.5, 4.2]} rotation={[0.12, 0, -0.35]}>
        <Box s={[0.05, 1.0, 0.45]} c="#C9302C" r={0.02} />
      </group>
      {/* beyond the yard: spruces and the next row of houses, far off */}
      {Array.from({ length: 12 }, (_, i) => (
        <Spruce key={i} p={[-12 + i * 2.2 + r() * 0.8, 0, 13 + r() * 4]} s={1.8 + r()} rot={i} />
      ))}
      <Cat f={f} />
      <Snowfall f={f} n={700} min={[-3, 0, -0.6]} size={[8, 5, 7]} fall={0.14} flake={[0.007, 0.015]} tint={[0.9, 0.95, 1.2]} alpha={0.75} wind={[0.08, 0.02]} seed={66} />
    </>
  );
};

// ---------------------------------------------------------------- camera: the whole back of the house, in on the door, then along with him
const POP_AT = v(GAP_X, 1.2, 0.2);
type Props = { f: number };
const NoProps: React.FC<{ shot: Shot; props: Props; rig?: RigView }> = () => null;

export const basement: ClipDef<Props> = {
  id: 'joke-basement-3d',
  set: 'custom',
  Set,
  envAt: [0.6, 1.2, 1.6],
  remap: makeRemap(),
  character: 'blender',
  camera: camDef(
    {
      az: [[0, 18], [30, 42], [66, 44], [76, 32], [90, 25], [165, 20]],
      y: [[0, 2.3], [30, 1.85], [40, 1.7], [66, 1.7], [84, 1.75], [165, 1.8]],
      dist: [[0, 8.6], [12, 8.4], [32, 6.0], [40, 5.7], [66, 5.6], [74, 6.4], [90, 6.4], [165, 6.8]],
      ty: [[0, 3.1], [14, 3.0], [32, 1.5], [40, 1.35], [66, 1.35], [78, 1.3], [90, 1.15], [165, 1.15]],
      tx: [[0, 0.95], [32, 1.05], [66, 1.05], [74, 1.1], [84, 1.25], [100, 1.9], [120, 2.5], [165, 2.7]],
      tz: [[0, 0.0], [40, 0.0], [66, 0.0], [72, 0.9], [78, 1.5], [84, 1.75], [120, 1.9], [165, 1.9]],
      fov: [[0, 44], [165, 44]],
    },
    [[HNNG, 0.35], [POP, 1.2], [LAND, 0.5]],
    [POP],
  ),
  state: ({ t }: Shot) => ({ body: deanBody(t), props: { f: t } }),
  Props: NoProps,
  bursts: [
    { burst: { t0: POP, n: 70, speed: 1.8, up: 0.4, drag: 3, life: 22, size: 0.1, grow: 2.6, alpha: 0.35, tint: [1.0, 1.08, 1.3] }, at: () => [POP_AT] },
    { burst: { t0: LAND, n: 80, speed: 1.4, up: 0.6, drag: 3, life: 20, size: 0.08, grow: 2.4, alpha: 0.45, tint: [1.1, 1.18, 1.4] }, at: () => [LAND_AT.clone().add(v(0, 0.08, 0))] },
  ],
  words: [
    { f: SLIDE0, text: 'SHHHK...', x: 330, y: 1480, size: 92, rot: -4, color: '#C9D6F2' },
    { f: HNNG, text: 'HNNG!', x: 760, y: 760, size: 120, rot: 8, color: '#FFD064' },
    { f: POP, text: 'POP!', x: 620, y: 720, size: 170, rot: -8, color: '#EE5982' },
  ],
  shorts: true,
  skirtStiff: 0.75,
  cardLift: 0.1,
  card: { kind: 'ribbon', title: 'OPERATION BASEMENT', start: CARD, pts: '0', unit: 'WITNESSES', caption: 'DEAN SNUCK OUT FOR POINTS', color: '#EE5982', dark: '#A83560', light: '#FFD6E2' },
  fx: fxHits([[HNNG, 0.3], [POP, 1.1], [LAND, 0.4]], { bloom: 0.75, exp: 0.95 }),
};
