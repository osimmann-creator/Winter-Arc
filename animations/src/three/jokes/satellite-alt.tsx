import React from 'react';
import * as THREE from 'three';
import { RigView } from '../blender/rig';
import { E, clamp, rng, seg } from '../kit/math';
import { ArmPose, armTrack, blendArm, v } from '../kit/moves';
import { BodySpec, faceTimeline, makeRemap } from '../kit/rig';
import { CastView, ClipDef, Shot } from '../kit/stage';
import { ARM, Box, Cyl, Sky, Tree, ankleY, bodyOf, camDef, fxHits, pelvisY, stance } from './kit';
import { Halo, geo, once, picture, plain, planks, surface } from './look';
import { Beanie, Cap, OnHead } from './wear';

// joke-satellite-alt-3d · Satellite House, take two. Same Connor, same long
// way home, new launch: a snowy backyard on a bright winter afternoon, a
// trampoline, two of the boys watching with their drinks. Connor checks his
// watch (gotta head home, 6), then bounces, higher each time, beer still in
// hand (boing 16, BOING 28, BOIIING 42), sinks deep into the mat (58) and
// shoots straight up out of the yard (bye boys, 62) while the boys crane
// their necks. Space (70): the Earth below, and his little red cabin on a
// satellite with solar wings and a dish. He sails up, floats down onto the
// porch (96), takes a sip and raises the bottle: made it. see u guys. Card
// 122, the same card as the first take.

const C1 = 16;
const C2 = 28;
const C3 = 42;
const C4 = 58;
const LAUNCH = 62;
const SPACE = 70;
const LAND = 96;
const CARD = 122;
const M = 0.8; // the trampoline mat's height

// ---------------------------------------------------------------- Connor's bounces
const CONTACT = [C1, C2, C3, C4];
const APEX = [0.45, 0.95, 1.7];
const DIP = [0.1, 0.14, 0.18, 0.26];
const CT = 4; // frames on the mat each time
/** height of his feet over the mat (flight), how far the mat is pushed down (contact), and where in a flight he is */
const bounce = (t: number) => {
  for (let i = 0; i < CONTACT.length; i++) {
    const c = CONTACT[i];
    if (t >= c && t < c + CT) return { h: 0, dip: DIP[i] * Math.sin((Math.PI * (t - c)) / CT), u: -1, i };
    const next = CONTACT[i + 1];
    if (next !== undefined && t >= c + CT && t < next) {
      const u = (t - c - CT) / (next - c - CT);
      return { h: 4 * APEX[i] * u * (1 - u), dip: 0, u, i };
    }
  }
  if (t >= C4 + CT) {
    const s = t - C4 - CT;
    return { h: 0.55 * s + 0.09 * s * s, dip: 0, u: 0.2, i: 4 };
  }
  // before the first bounce: little knee bobs on the mat
  return { h: 0, dip: 0.025 * Math.max(0, Math.sin(t * 0.55)), u: -1, i: -1 };
};

// ---------------------------------------------------------------- space: the flight up to the house and the landing
const PORCH = v(0, 0, 0.55);
const flightAt = (t: number) => {
  const u = E.out(seg(t, SPACE, LAND));
  const from = v(-1.3, -7.5, -0.4);
  const p = from.clone().lerp(PORCH, u);
  p.x += 0.9 * Math.sin(Math.PI * u);
  p.y += 0.6 * Math.sin(Math.PI * u) * (1 - u);
  return p;
};

const hold: ArmPose = { at: [0.2, 0.3, 0.32], axis: [0, 1, 0], pole: [1, -0.6, -0.2], shape: 'grip', palm: [-1, 0, 0.2] };
const sip: ArmPose = { at: [0.05, 0.66, 0.2], axis: [0, 1, -0.5], pole: [1, -0.6, -0.2], shape: 'grip', palm: [-1, 0, 0] };
const watch: ArmPose = { at: [-0.02, 0.4, 0.36], axis: [1, 0, 0], pole: [1, -0.8, 0], shape: 'fist', palm: [0, 1, 0] };
const raiseBeer: ArmPose = { at: [0.3, 0.95, 0.24], axis: [0, 1, 0], pole: [1, -0.4, -0.3], shape: 'grip', palm: [-1, 0, 0] };
const back: ArmPose = { at: [0.35, -0.2, -0.22], axis: [0, -1, -0.3], pole: [1, 0.3, 0.2], shape: 'open', palm: [0, 0, -1] };
const fistUp: ArmPose = { at: [0.22, 1.16, 0.12], axis: [0, 1, 0], pole: [1, -0.3, -0.3], shape: 'fist' };
const wave = (t: number): ArmPose => ({ at: [0.5, 0.95, 0.22], axis: [0.25 * Math.sin(t * 0.8), 1, 0], pole: [1, -0.4, -0.2], shape: 'open', palm: [0, 0, 1] });

const cFace = faceTimeline(
  [[0, 'smile'], [6, 'focus'], [14, 'grin'], [C2, 'happy'], [C3, 'wow'], [C4, 'grit'], [LAUNCH, 'cocky'], [SPACE, 'happy'], [LAND, 'smile'], [104, 'grin']],
  { blinks: [10, 36, 76, 90, 112] },
);
const cArmR = armTrack([[0, hold], [LAND + 3, hold, 1], [LAND + 6, sip, 5], [108, raiseBeer, 6]]);

const connor = (t: number): BodySpec => {
  const fc = cFace(t);
  if (t >= SPACE) {
    // the flight: upright, one fist up, then he floats down onto the porch and settles
    const p = flightAt(t);
    const land = seg(t, LAND - 6, LAND);
    const settle = t >= LAND && t < LAND + 6 ? 0.06 * Math.sin((Math.PI * (t - LAND)) / 6) : 0;
    const dangle = 0.18 * (1 - E.inOut(land));
    const st = stance(p.x, p.z, 0, 0.15);
    const feet = {
      L: { ...st.L, at: v(st.L.at.x, ankleY(p.y + 0.077) + dangle, st.L.at.z - 0.05 * (1 - land)), pitch: 0.4 * (1 - land) },
      R: { ...st.R, at: v(st.R.at.x, ankleY(p.y + 0.077) + dangle * 1.4, st.R.at.z + 0.06 * (1 - land)), pitch: 0.5 * (1 - land) },
    };
    fc.gaze = t < LAND ? [0, 0.15] : [0, 0];
    return bodyOf({
      pelvis: v(p.x, pelvisY(1.02 + p.y - settle) + dangle * 0.6, p.z),
      torso: [0.08 * (1 - land) + 0.05 * (settle > 0 ? 1 : 0), 0.15 * (1 - land), 0],
      armL: t < LAND - 6 ? fistUp : armTrack([[0, fistUp], [LAND - 6, fistUp, 1], [LAND, ARM.wide, 4], [LAND + 10, ARM.hips, 6]])(t),
      armR: cArmR(t),
      feet,
      head: [t < LAND ? -0.15 : -0.05, 0.1 * Math.sin(t * 0.07), 0],
      face: fc,
      shrug: 0.15,
    });
  }
  const b = bounce(t);
  const crouch = b.dip * 1.5;
  const matY = M - b.dip;
  const y = matY + b.h;
  // in the air: knees tuck a little at the top, toes point; arms swing up on the way up
  const air = b.u >= 0 ? Math.sin(Math.PI * Math.min(1, b.u)) : 0;
  const up = b.u >= 0 ? Math.max(0, 1 - b.u * 2.2) : 0;
  const watching = seg(t, 5, 8) * (1 - seg(t, 12, 15));
  const lArm = t >= C4 + 2 ? fistUp : blendArm(blendArm(ARM.hang, back, b.u < 0 && t >= C1 ? 1 : 0), ARM.cheer, up);
  const armL = watching > 0 ? blendArm(lArm, watch, E.inOut(watching)) : lArm;
  const st = stance(0, 0, 0, 0.14);
  const tuck = 0.12 * air * Math.min(1, (b.i + 1) / 2);
  const feet = {
    L: { ...st.L, at: v(st.L.at.x, ankleY(y + 0.077) + tuck, st.L.at.z - 0.04 * air), pitch: 0.45 * air },
    R: { ...st.R, at: v(st.R.at.x, ankleY(y + 0.077) + tuck * 0.8, st.R.at.z + 0.03 * air), pitch: 0.45 * air },
  };
  fc.gaze = watching > 0.5 ? [0.1, -0.45] : [0, 0.05];
  return bodyOf({
    pelvis: v(0, pelvisY(1.02 + y - crouch), 0),
    torso: [0.12 * (crouch / 0.3) + 0.04 * air, 0.05 * Math.sin(t * 0.08), 0.03 * Math.sin(t * 0.21)],
    armL,
    armR: cArmR(t),
    feet,
    head: [0.35 * watching - 0.12 * air - (t >= LAUNCH ? 0.25 : 0), 0.15 * watching, 0],
    face: fc,
    shrug: 0.12 + 0.2 * air,
  });
};

// ---------------------------------------------------------------- the boys, watching from the front edge of the trampoline
const BOY = [
  { x: 0.78, z: 1.75, yaw: Math.PI + 0.35, face: faceTimeline([[0, 'smile'], [C3, 'wow'], [LAUNCH, 'pop']], { blinks: [20, 50] }) },
  { x: -0.82, z: 1.85, yaw: Math.PI - 0.3, face: faceTimeline([[0, 'grin'], [C3, 'wow'], [LAUNCH, 'panic']], { blinks: [14, 44] }) },
];
const shade: ArmPose = { at: [0.1, 0.92, 0.34], axis: [-1, 0.2, 0], pole: [1, -0.6, 0], shape: 'open', palm: [0, -1, 0] };
const boy = (i: number, t: number): BodySpec => {
  const B = BOY[i];
  if (t >= SPACE) return bodyOf({ pelvis: v(0, pelvisY(1.02) - 60, -60), torso: [0, 0, 0], armL: ARM.hang, armR: ARM.hang, feet: stance(0, -60, 0), face: B.face(t) });
  // heads follow Connor up
  const b = bounce(t);
  const cy = M + b.h + 1.6;
  const dist = Math.hypot(B.x, B.z);
  const pitch = -clamp(Math.atan2(cy - 1.65, dist) * 0.9, -0.2, 1.1);
  const L = i === 0 ? armTrack([[0, hold], [LAUNCH, hold, 1], [LAUNCH + 2, shade, 4]])(t) : armTrack([[0, ARM.hips], [LAUNCH, ARM.hips, 1], [LAUNCH + 2, ARM.hang, 1]])(t);
  const R = i === 1 ? (t >= LAUNCH + 1 ? blendArm(hold, wave(t), E.inOut(seg(t, LAUNCH + 1, LAUNCH + 5))) : hold) : armTrack([[0, ARM.hang], [C3 + 4, ARM.panic, 4], [LAUNCH + 4, ARM.hang, 6]])(t);
  const fc = B.face(t);
  fc.gaze = [0, 0.3];
  return bodyOf({
    pelvis: v(B.x, pelvisY(1.02) + 0.004 * Math.sin(t * 0.2 + i), B.z),
    torso: [-0.12 * clamp(-pitch), B.yaw, 0],
    armL: i === 0 ? L : blendArm(L, ARM.hips, 0),
    armR: R,
    feet: stance(B.x, B.z, B.yaw, 0.15),
    head: [pitch, 0.1 * Math.sin(t * 0.05 + i), 0],
    face: fc,
    shrug: 0.15,
  });
};

// ---------------------------------------------------------------- props: bottles
const Beer: React.FC = () => (
  <group>
    <mesh position={[0, -0.02, 0]} material={plain('#5A2E0E', { roughness: 0.15, metalness: 0.1, envMapIntensity: 1.6, emissive: '#3A1A06', emissiveIntensity: 0.3 })} geometry={geo('satAltBeer', () => new THREE.LatheGeometry([[0, 0], [0.03, 0], [0.032, 0.01], [0.032, 0.12], [0.014, 0.17], [0.012, 0.21], [0, 0.21]].map(([x, y]) => new THREE.Vector2(x, y)), 16))} castShadow />
    <mesh position={[0, 0.05, 0]} material={plain('#BFE2FF', { roughness: 0.6 })} geometry={geo('satAltLabel', () => new THREE.CylinderGeometry(0.0325, 0.0325, 0.05, 16, 1, true))} />
  </group>
);
const InHand: React.FC<{ s?: { pos: THREE.Vector3; q: THREE.Quaternion } }> = ({ s }) =>
  s ? (
    <group position={s.pos} quaternion={s.q}>
      <group rotation={[0, 0, -Math.PI / 2]}>
        <group position={[0, -0.07, 0]}>
          <Beer />
        </group>
      </group>
    </group>
  ) : null;

// ---------------------------------------------------------------- the backyard
const Trampoline: React.FC<{ f: number }> = ({ f }) => {
  const b = f < SPACE ? bounce(f) : { dip: 0 };
  const R = 1.15;
  const frame = plain('#1B1D22', { roughness: 0.4, metalness: 0.6 });
  const mat = plain('#15161A', { roughness: 0.85 });
  const pad = plain('#2F66E6', { roughness: 0.6 });
  const springs = Array.from({ length: 28 }, (_, i) => (i / 28) * Math.PI * 2);
  return (
    <group>
      <mesh position={[0, M, 0]} rotation={[Math.PI / 2, 0, 0]} material={pad} castShadow receiveShadow>
        <torusGeometry args={[R, 0.07, 10, 48]} />
      </mesh>
      {/* the mat sags where he lands */}
      <mesh position={[0, M - 0.02 - b.dip, 0]} rotation={[-Math.PI / 2, 0, 0]} material={mat} receiveShadow>
        <circleGeometry args={[R - 0.16, 40]} />
      </mesh>
      {springs.map((a, i) => (
        <mesh key={i} position={[Math.cos(a) * (R - 0.08), M - 0.01 - b.dip * 0.5, Math.sin(a) * (R - 0.08)]} rotation={[0, -a, Math.PI / 2 + b.dip * 0.6]} material={frame}>
          <cylinderGeometry args={[0.008, 0.008, 0.16, 5]} />
        </mesh>
      ))}
      {[0, 1, 2, 3, 4, 5].map((i) => {
        const a = (i / 6) * Math.PI * 2 + 0.3;
        return (
          <mesh key={i} position={[Math.cos(a) * R, M / 2, Math.sin(a) * R]} material={frame} castShadow>
            <cylinderGeometry args={[0.025, 0.025, M, 8]} />
          </mesh>
        );
      })}
    </group>
  );
};
const Backyard: React.FC<{ f: number }> = ({ f }) => {
  const snow = plain('#EEF3FA', { roughness: 0.9 });
  const fence = surface('satalt-fence', planks({ hue: 28, light: 36, sat: 28, n: 10, seed: 5, gloss: 0 }), { roughness: 0.85 });
  const trees = React.useMemo(() => {
    const r = rng(17);
    return Array.from({ length: 7 }, (_, i) => ({ x: -6 + i * 2 + (r() - 0.5), z: -6.5 - r() * 2, s: 1.4 + r() * 0.9 }));
  }, []);
  return (
    <>
      <Sky top="#3F86E0" mid="#BFDCF6" low="#EAF3FB" />
      <fog attach="fog" args={['#D6E6F6', 14, 40]} />
      <mesh rotation={[-Math.PI / 2, 0, 0]} material={snow} receiveShadow>
        <planeGeometry args={[60, 60]} />
      </mesh>
      {/* the back fence and the trees over it */}
      <mesh position={[0, 0.9, -4.2]} material={fence} receiveShadow>
        <boxGeometry args={[16, 1.8, 0.08]} />
      </mesh>
      <mesh position={[0, 1.83, -4.18]} material={plain('#F7FAFF', { roughness: 0.9 })}>
        <boxGeometry args={[16, 0.06, 0.14]} />
      </mesh>
      {trees.map((t, i) => (
        <Tree key={i} p={[t.x, 0, t.z]} s={t.s} snow />
      ))}
      {/* a snowman by the fence */}
      <group position={[-2.3, 0, -2.8]}>
        <mesh position={[0, 0.35, 0]} material={snow} castShadow>
          <sphereGeometry args={[0.36, 24, 16]} />
        </mesh>
        <mesh position={[0, 0.85, 0]} material={snow} castShadow>
          <sphereGeometry args={[0.25, 24, 16]} />
        </mesh>
        <mesh position={[0, 1.2, 0]} material={snow} castShadow>
          <sphereGeometry args={[0.17, 24, 16]} />
        </mesh>
        <mesh position={[0, 1.2, 0.17]} rotation={[Math.PI / 2, 0, 0]} material={plain('#F08A2E', {})}>
          <coneGeometry args={[0.03, 0.15, 10]} />
        </mesh>
      </group>
      <Trampoline f={f} />
      {/* bright winter afternoon: low sun, blue sky fill, a warm bounce off the snow */}
      <directionalLight position={[5, 6, 4]} color="#FFF1DC" intensity={2.6} castShadow shadow-mapSize={[2048, 2048]} shadow-bias={-0.0004} shadow-normalBias={0.02}>
        <orthographicCamera attach="shadow-camera" args={[-5, 5, 6, -4, 1, 30]} />
      </directionalLight>
      <directionalLight position={[-5, 3, 6]} color="#CFE2FF" intensity={0.9} />
      <hemisphereLight args={['#BFD8FF', '#FFFFFF', 0.75]} />
    </>
  );
};

// ---------------------------------------------------------------- space
const earthTex = () =>
  picture('satalt-earth', 1024, 512, (c, w, h, r) => {
    c.fillStyle = '#1E4FA8';
    c.fillRect(0, 0, w, h);
    for (let i = 0; i < 40; i++) {
      const x = r() * w;
      const y = h * (0.2 + 0.6 * r());
      const g = c.createRadialGradient(x, y, 0, x, y, 40 + r() * 90);
      g.addColorStop(0, 'rgba(74,140,82,0.95)');
      g.addColorStop(1, 'rgba(74,140,82,0)');
      c.fillStyle = g;
      c.fillRect(0, 0, w, h);
    }
    for (let i = 0; i < 120; i++) {
      c.fillStyle = `rgba(255,255,255,${0.12 + r() * 0.25})`;
      c.beginPath();
      c.ellipse(r() * w, r() * h, 20 + r() * 80, 5 + r() * 14, r(), 0, Math.PI * 2);
      c.fill();
    }
    c.fillStyle = 'rgba(255,255,255,0.9)';
    c.fillRect(0, 0, w, 26);
    c.fillRect(0, h - 26, w, 26);
  }, 4);
const roofGeo = () => {
  const sh = new THREE.Shape();
  sh.moveTo(-1.0, 0);
  sh.lineTo(1.0, 0);
  sh.lineTo(0, 0.62);
  sh.closePath();
  const g = new THREE.ExtrudeGeometry(sh, { depth: 1.3, bevelEnabled: false });
  g.translate(0, 0, -0.65);
  return g;
};
const Space: React.FC<{ f: number }> = ({ f }) => {
  const earth = once('satalt-earthMat', () => new THREE.MeshStandardMaterial({ map: earthTex(), roughness: 0.8 }));
  const red = plain('#B8323A', { roughness: 0.6 });
  const white = plain('#F2EEE6', { roughness: 0.6 });
  const metal = plain('#C9CED6', { roughness: 0.3, metalness: 0.8 });
  const panel = once('satalt-panel', () => {
    const t = picture('satalt-cells', 256, 128, (c, w, h) => {
      c.fillStyle = '#0E1F4A';
      c.fillRect(0, 0, w, h);
      c.strokeStyle = '#6F8FD8';
      c.lineWidth = 2;
      for (let x = 0; x <= w; x += 32) {
        c.beginPath();
        c.moveTo(x, 0);
        c.lineTo(x, h);
        c.stroke();
      }
      for (let y = 0; y <= h; y += 32) {
        c.beginPath();
        c.moveTo(0, y);
        c.lineTo(w, y);
        c.stroke();
      }
    });
    return new THREE.MeshStandardMaterial({ map: t, roughness: 0.25, metalness: 0.6 });
  });
  const windowGlow = once('satalt-window', () => new THREE.MeshBasicMaterial({ color: new THREE.Color('#FFC873').multiplyScalar(1.8) }));
  const spin = f * 0.0015;
  return (
    <>
      <Sky top="#010208" mid="#040817" low="#07102A" stars={1400} />
      <mesh position={[0, -46, -24]} rotation={[0.3, spin, 0.1]} material={earth}>
        <sphereGeometry args={[34, 64, 48]} />
      </mesh>
      <Halo p={[0, -12, -26]} s={76} c="#5AA6FF" i={0.35} id="satalt-atmo" />
      {/* the house on its platform: a little red cabin with a porch, a dish, solar wings */}
      <group position={[0, 0, 0]} rotation={[0, 0, 0.02 * Math.sin(f * 0.04)]}>
        <Cyl p={[0, -0.08, -0.2]} r={1.55} h={0.16} c="#8D939C" o={{ r: 0.35, m: 0.7 }} n={40} />
        <Cyl p={[0, -0.5, -0.2]} r={0.4} r2={0.9} h={0.7} c="#5F656E" o={{ r: 0.4, m: 0.7 }} n={24} />
        <Box p={[0, 0.62, -0.75]} s={[1.7, 1.25, 1.1]} material={red} r={0.03} />
        {/* the roof: a gable over the cabin */}
        <mesh position={[0, 1.25, -0.75]} material={plain('#3A2C2A', { roughness: 0.8 })} geometry={geo('satAltRoof', roofGeo)} castShadow />
        <mesh position={[0, 1.0, -0.75]} material={red}>
          <boxGeometry args={[1.7, 0.05, 1.1]} />
        </mesh>
        <Box p={[0.32, 0.5, -0.19]} s={[0.46, 0.95, 0.04]} c="#F2EEE6" r={0.02} />
        <Box p={[-0.45, 0.72, -0.19]} s={[0.45, 0.4, 0.04]} material={windowGlow} r={0.01} />
        <Box p={[0.32, 0.03, 0.05]} s={[0.6, 0.02, 0.4]} c="#5D3B26" r={0.01} />
        {/* the porch light */}
        <mesh position={[0.68, 1.02, -0.17]} material={once('satalt-bulb', () => new THREE.MeshBasicMaterial({ color: new THREE.Color('#FFD08A').multiplyScalar(3) }))}>
          <sphereGeometry args={[0.05, 12, 8]} />
        </mesh>
        <Halo p={[0.68, 1.02, -0.1]} s={0.6} c="#FFD08A" i={0.7} id="satalt-porch" />
        <pointLight position={[0.6, 1.1, 0.4]} color="#FFC98A" intensity={4} distance={4} decay={2} />
        {/* porch rail */}
        {[-1.2, -0.6, 0.6, 1.2].map((x) => (
          <Cyl key={x} p={[x, 0.28, 1.15]} r={0.02} h={0.56} c="#F2EEE6" />
        ))}
        <Box p={[-0.9, 0.56, 1.15]} s={[0.7, 0.04, 0.04]} material={white} r={0.01} />
        <Box p={[0.9, 0.56, 1.15]} s={[0.7, 0.04, 0.04]} material={white} r={0.01} />
        {/* the dish */}
        <group position={[-0.5, 1.72, -0.75]} rotation={[0.5, 0.6, 0]}>
          <mesh material={metal}>
            <sphereGeometry args={[0.28, 24, 12, 0, Math.PI * 2, 0, Math.PI * 0.35]} />
          </mesh>
        </group>
        {/* solar wings */}
        {[-1, 1].map((s) => (
          <group key={s} position={[s * 1.9, 0.55, -0.75]}>
            <mesh rotation={[0, 0, Math.PI / 2]} material={metal}>
              <cylinderGeometry args={[0.03, 0.03, 1.0, 8]} />
            </mesh>
            <mesh position={[s * 1.4, 0, 0]} rotation={[-0.4, 0, 0]} material={panel}>
              <boxGeometry args={[2.2, 0.03, 1.0]} />
            </mesh>
          </group>
        ))}
        <Box p={[0.55, 1.75, -0.9]} s={[0.18, 0.4, 0.18]} c="#6B4A3A" r={0.01} />
        {/* a puff from the chimney drifting off in zero-g */}
        <Halo p={[0.55, 2.1 + 0.002 * f, -0.9]} s={0.45} c="#DDE3EE" i={0.3} id="satalt-puff" />
      </group>
      <directionalLight position={[6, 4, 5]} color="#FFFFFF" intensity={3.0} castShadow shadow-mapSize={[2048, 2048]} shadow-bias={-0.0004} shadow-normalBias={0.02}>
        <orthographicCamera attach="shadow-camera" args={[-5, 5, 5, -5, 1, 30]} />
      </directionalLight>
      <directionalLight position={[-4, 2, 6]} color="#B8CCFF" intensity={0.8} />
      <hemisphereLight args={['#0A0F24', '#4A86E0', 0.9]} />
    </>
  );
};

const Set: React.FC<{ f: number }> = ({ f }) => (f < SPACE ? <Backyard f={f} /> : <Space f={f} />);

type Props = { f: number };
const SatProps: React.FC<{ shot: Shot; props: Props; rig?: RigView; cast?: CastView[] }> = ({ props: { f }, rig, cast }) => (
  <>
    <InHand s={rig?.sockets.R} />
    {f < SPACE && (
      <>
        <InHand s={cast?.[0]?.rig?.sockets.L} />
        <InHand s={cast?.[1]?.rig?.sockets.R} />
        <OnHead head={cast?.[0]?.rig?.head} at={[0, 0.09, -0.015]} rot={[-0.12, 0, 0]}>
          <Beanie c="#F2C14E" dark="#C28F22" />
        </OnHead>
        <OnHead head={cast?.[1]?.rig?.head} at={[0, 0.115, -0.01]} rot={[-0.08, 0, 0]}>
          <Cap c="#C9242E" dark="#8E1A22" />
        </OnHead>
      </>
    )}
  </>
);

export const satelliteAlt: ClipDef<Props> = {
  id: 'joke-satellite-alt-3d',
  set: 'custom',
  Set,
  envAt: [0, 1.6, 1.5],
  remap: makeRemap(),
  character: 'blender',
  cast: [({ t }) => boy(0, t), ({ t }) => boy(1, t)],
  camera: camDef(
    {
      az: [[0, 8], [C2, 4], [C4, 0], [LAUNCH + 4, -4], [SPACE - 1, -6], [SPACE, 22], [LAND - 8, 16], [LAND, 14], [CARD, 10], [165, 8]],
      y: [[0, 1.9], [C2, 2.0], [C3, 2.3], [C4, 1.7], [LAUNCH + 4, 1.4], [SPACE - 1, 1.3], [SPACE, 0.4], [LAND - 8, 1.0], [LAND, 1.4], [CARD, 1.6], [165, 1.6]],
      dist: [[0, 6.6], [C2, 6.8], [C3, 7.4], [C4, 6.6], [LAUNCH + 4, 6.2], [SPACE - 1, 6.2], [SPACE, 8.5], [LAND - 8, 6.0], [LAND, 4.6], [CARD, 4.4], [165, 4.6]],
      ty: [[0, 1.7], [C2, 2.0], [C3, 2.6], [C4, 2.0], [LAUNCH + 4, 3.6], [SPACE - 1, 4.6], [SPACE, -1.3], [LAND - 8, 0.6], [LAND, 1.15], [CARD, 1.2], [165, 1.2]],
      tx: [[0, 0], [165, 0]],
      tz: [[0, 0.4], [SPACE - 1, 0.4], [SPACE, 1.2], [LAND, 0.4], [165, 0.3]],
      fov: [[0, 40], [165, 40]],
    },
    [[C3, 0.25], [LAUNCH, 0.5], [SPACE, 0.4], [LAND, 0.35]],
  ),
  state: ({ t, f }: Shot) => ({ body: connor(t), props: { f } }),
  Props: SatProps,
  words: [
    { f: 6, text: 'gotta head home', x: 360, y: 520, size: 76, rot: -4, color: '#2F66E6', dur: 14 },
    { f: C1 + 1, text: 'boing', x: 780, y: 1250, size: 80, rot: 6, color: '#FFFFFF', dur: 8 },
    { f: C2 + 1, text: 'BOING', x: 300, y: 1450, size: 110, rot: -6, color: '#FFFFFF', dur: 9 },
    { f: C3 + 1, text: 'BOIIING', x: 760, y: 1400, size: 140, rot: 8, color: '#FFE15C', dur: 10 },
    { f: LAUNCH, text: 'bye boys', x: 330, y: 760, size: 84, rot: 5, color: '#2F66E6', dur: 8 },
    { f: LAND + 8, text: 'made it. see u guys', x: 540, y: 520, size: 74, rot: -3, color: '#7CC4FF', dur: 16 },
  ],
  shorts: true,
  skirtStiff: 0.8,
  cardLift: 0.12,
  card: { kind: 'ribbon', title: 'SATELLITE HOUSE', start: CARD, pts: '22K', unit: 'MILES', caption: 'CONNOR HEADS HOME', color: '#3D4FD6', dark: '#26308C', light: '#C9D0FF' },
  fx: fxHits([[LAUNCH, 0.4], [SPACE, 0.4], [LAND, 0.25]], { bloom: 0.8 }),
};
