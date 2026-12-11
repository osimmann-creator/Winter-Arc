import React, { useMemo } from 'react';
import * as THREE from 'three';
import { RigView } from '../blender/rig';
import { wallWithHoles } from '../kit/build';
import { E, keys, noise1, seg } from '../kit/math';
import { v } from '../kit/moves';
import { BodySpec, faceTimeline, makeRemap } from '../kit/rig';
import { ClipDef, Shot } from '../kit/stage';
import { ARM, Box, Building, Car, Cyl, bodyOf, camDef, fxHits, pelvisY, reach, stance } from './kit';
import { FONTS, Halo, Puff, Puffs, geo, metric, once, picture, planks, plain, stucco, surface } from './look';

// joke-iron-3d · The Iron. Saturday morning: the crew's car is outside the
// window honking (15, 33, 37), the clock runs 9:00 to 9:58, and he is still
// ironing his shirt, calm as anything, strokes getting quicker. He lifts it
// up, CRISP. (66-70), then the camera pushes in: one wrinkle (84). 9:58
// (92). Back down, a few hard strokes, up again, proud, with a wink (100)
// while they lean on the horn (97). Card at 118.

const LIFT = 66;
const SPOT = 84;
const PROUD = 100;
const CARD = 118;
const HONKS = [15, 33, 37, 97];
const Z = 0;
const BOARD_Y = 0.9;
const BOARD_Z = 0.44;

const minutesAt = (f: number) => keys([[0, 0], [LIFT, 34, E.in], [SPOT, 40], [PROUD, 52, E.in], [165, 58]], f);
/** the iron's x over the shirt: strokes that speed up as the clock runs */
const ironX = (f: number) => {
  const ph = f < LIFT ? f * 0.2 + f * f * 0.0014 : (f - SPOT) * 0.55;
  return -0.16 + 0.17 * Math.sin(ph);
};
const ironing = (f: number) => (f < LIFT - 4 ? 1 : f > SPOT + 8 && f < PROUD - 4 ? 1 : 0);
const liftK = (f: number) => E.inOut(seg(f, LIFT - 5, LIFT + 3)) * (1 - E.inOut(seg(f, SPOT + 2, SPOT + 8))) + E.inOut(seg(f, PROUD - 4, PROUD + 3));
const IRON_REST = v(-0.5, BOARD_Y + 0.01, BOARD_Z - 0.02);
const ironAt = (f: number) => {
  const k = liftK(f);
  const on = v(ironX(f), BOARD_Y + 0.012 + (ironing(f) ? 0 : 0.03), BOARD_Z + 0.03 * Math.sin(f * 0.37));
  return on.lerp(IRON_REST, Math.min(1, k * 1.4));
};
const LIFT_L = v(0.22, 1.36, 0.36);
const LIFT_R = v(-0.22, 1.36, 0.36);

// ---------------------------------------------------------------- him
const face = faceTimeline(
  [[0, 'happy'], [20, 'focus'], [40, 'happy'], [LIFT, 'grin'], [SPOT - 2, 'focus'], [SPOT + 4, 'wow'], [SPOT + 10, 'focus'], [PROUD, 'grin']],
  { blinks: [10, 48, 76], wink: { t: PROUD + 5, side: 'L' } },
);
const body = (t: number): BodySpec => {
  const k = liftK(t);
  const proud = E.back(seg(t, PROUD, PROUD + 6));
  const spot = E.inOut(seg(t, SPOT - 2, SPOT + 3)) * (1 - E.inOut(seg(t, SPOT + 8, SPOT + 12)));
  const stroke = ironing(t) * Math.cos(t * 0.2 + t * t * 0.0014) * 0.04;
  const pelvis = v(0.02 + stroke * 0.5, pelvisY(1.02) - 0.025 * (1 - k) + 0.015 * proud + Math.sin(t * 0.21) * 0.004, Z);
  const fc = face(t);
  fc.gaze = k > 0.5 ? [0, spot > 0.3 ? -0.05 : 0.05] : [0, -0.34];
  const b = bodyOf({
    pelvis,
    torso: [0.2 * (1 - k) - 0.04 * proud + 0.06 * spot, -0.08 * stroke + noise1(t * 0.04, 2) * 0.02, 0],
    armL: ARM.hang,
    armR: ARM.hang,
    feet: stance(0.02, Z, 0, 0.18),
    head: [0.42 * (1 - k) + 0.12 * k - 0.1 * proud + 0.14 * spot, 0.03 * Math.sin(t * 0.09) + 0.12 * proud, 0.08 * proud],
    face: fc,
    shrug: 0.1 + 0.1 * spot,
  });
  // hands: the iron in his right, his left flat on the shirt; or both up holding the shirt by its shoulders
  const iron = ironAt(t).add(v(0, 0.13, 0));
  const flat = v(0.3 + 0.02 * Math.sin(t * 0.2), BOARD_Y + 0.03, BOARD_Z + 0.02);
  const up = 0.02 * proud;
  reach(b, 'R', iron.clone().lerp(LIFT_R.clone().add(v(0, up, 0)), k), 1, k > 0.5 ? 'grip' : 'grip');
  reach(b, 'L', flat.clone().lerp(LIFT_L.clone().add(v(0, up, 0)), k), 1, k > 0.5 ? 'grip' : 'open');
  return b;
};

// ---------------------------------------------------------------- the shirt, the iron, the board
const SHIRT = (() => {
  const s = new THREE.Shape();
  const P: [number, number][] = [[-0.08, 0.3], [-0.2, 0.27], [-0.31, 0.16], [-0.24, 0.08], [-0.18, 0.13], [-0.18, -0.3], [0.18, -0.3], [0.18, 0.13], [0.24, 0.08], [0.31, 0.16], [0.2, 0.27], [0.08, 0.3]];
  s.moveTo(...P[0]);
  P.slice(1).forEach((p) => s.lineTo(...p));
  s.quadraticCurveTo(0, 0.22, -0.08, 0.3);
  return s;
})();
const shirtTex = () =>
  picture('iron-shirt', 512, 512, (c, w, h) => {
    c.fillStyle = '#7254DC';
    c.fillRect(0, 0, w, h);
    c.font = `120px ${FONTS.title}`;
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillStyle = '#FFD064';
    c.fillText('WA', w / 2, h * 0.47);
  });
const Shirt: React.FC<{ wrinkles: number; one: number }> = ({ wrinkles, one }) => {
  const cloth = once('iron-shirtMat', () => new THREE.MeshStandardMaterial({ map: shirtTex(), roughness: 0.85 }));
  const g = useMemo(() => {
    const e = new THREE.ExtrudeGeometry(SHIRT, { depth: 0.012, bevelEnabled: true, bevelSize: 0.006, bevelThickness: 0.004, bevelSegments: 2 });
    // UVs from the outline's x/y, so the print lands on the chest
    const pos = e.attributes.position;
    const uv = e.attributes.uv;
    for (let i = 0; i < pos.count; i++) uv.setXY(i, pos.getX(i) / 0.62 + 0.5, pos.getY(i) / 0.62 + 0.5);
    return e;
  }, []);
  const ridge = plain('#5A3DBE', { roughness: 0.85 });
  return (
    <group>
      <mesh geometry={g} material={cloth} castShadow receiveShadow />
      {[[-0.08, 0.05, 0.4, 0.22], [0.06, -0.12, -0.5, 0.2], [0.02, 0.18, 0.2, 0.16], [-0.1, -0.2, -0.2, 0.14]].map(([x, y, r, l], i) =>
        wrinkles > 0.04 ? <mesh key={i} position={[x, y, 0.016]} rotation={[0, 0, r]} scale={[l / 2, 0.008 * wrinkles + 0.001, 0.008 * wrinkles + 0.001]} material={ridge} geometry={geo('iron-ridge', () => new THREE.SphereGeometry(1, 12, 8))} /> : null,
      )}
      {one > 0.04 && <mesh position={[0.05, -0.04, 0.016]} rotation={[0, 0, 0.6]} scale={[0.075, 0.013 * one + 0.001, 0.012 * one + 0.001]} material={ridge} castShadow geometry={geo('iron-ridge', () => new THREE.SphereGeometry(1, 12, 8))} />}
      {/* the one wrinkle, circled */}
      {one > 0.3 && <mesh position={[0.05, -0.04, 0.03]} scale={0.11 + 0.008 * Math.sin(one * 40)} material={plain('#FF3D5A', { emissive: '#FF2A48', emissiveIntensity: 0.8 })} geometry={geo('iron-circle', () => new THREE.TorusGeometry(1, 0.06, 8, 40))} />}
    </group>
  );
};
const ironGeo = () =>
  geo('iron-base', () => {
    const s = new THREE.Shape();
    s.moveTo(-0.13, -0.065);
    s.lineTo(0.08, -0.065);
    s.quadraticCurveTo(0.16, -0.03, 0.17, 0);
    s.quadraticCurveTo(0.16, 0.03, 0.08, 0.065);
    s.lineTo(-0.13, 0.065);
    s.closePath();
    return new THREE.ExtrudeGeometry(s, { depth: 0.03, bevelEnabled: true, bevelSize: 0.008, bevelThickness: 0.008, bevelSegments: 2 }).rotateX(-Math.PI / 2);
  });
const Iron: React.FC<{ hot: number }> = ({ hot }) => (
  <group>
    <mesh geometry={ironGeo()} material={plain('#DADDE6', { metalness: 0.9, roughness: 0.25 })} castShadow />
    <mesh position={[0, 0.045, 0]} geometry={geo('iron-shell', () => new THREE.SphereGeometry(1, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2))} scale={[0.13, 0.05, 0.06]} material={plain('#7254DC', { roughness: 0.35 })} castShadow />
    <Box p={[-0.01, 0.12, 0]} s={[0.17, 0.03, 0.035]} c="#2B2A3A" r={0.012} />
    <Box p={[-0.085, 0.09, 0]} s={[0.025, 0.07, 0.03]} c="#2B2A3A" r={0.01} />
    <Box p={[0.06, 0.085, 0]} s={[0.025, 0.07, 0.03]} c="#2B2A3A" r={0.01} />
    <mesh position={[0.02, 0.098, 0.036]} geometry={geo('iron-led', () => new THREE.SphereGeometry(0.006, 8, 6))} material={plain('#FF5A3A', { emissive: '#FF3A1A', emissiveIntensity: 2 * hot })} />
  </group>
);
const Board: React.FC = () => {
  const top = once('iron-boardTop', () => {
    const t = picture('iron-cover', 512, 256, (c, w, h) => {
      c.fillStyle = '#EAF2FF';
      c.fillRect(0, 0, w, h);
      c.fillStyle = '#9FC0F0';
      for (let x = 0; x < w; x += 32) for (let y = 0; y < h; y += 32) if (((x + y) / 32) % 2 === 0) c.fillRect(x + 10, y + 10, 10, 10);
    });
    return new THREE.MeshStandardMaterial({ map: t, roughness: 0.9 });
  });
  const shape = useMemo(() => {
    const s = new THREE.Shape();
    s.moveTo(-0.66, -0.19);
    s.lineTo(0.38, -0.19);
    s.quadraticCurveTo(0.72, -0.12, 0.74, 0);
    s.quadraticCurveTo(0.72, 0.12, 0.38, 0.19);
    s.lineTo(-0.66, 0.19);
    s.closePath();
    return new THREE.ExtrudeGeometry(s, { depth: 0.035, bevelEnabled: true, bevelSize: 0.012, bevelThickness: 0.01, bevelSegments: 2 }).rotateX(-Math.PI / 2);
  }, []);
  const steel = plain('#9AA0B0', { metalness: 0.8, roughness: 0.35 });
  return (
    <group position={[0, BOARD_Y - 0.035, BOARD_Z]}>
      <mesh geometry={shape} material={top} castShadow receiveShadow />
      {[-1, 1].map((s) => (
        <mesh key={s} position={[0.05, -BOARD_Y / 2, 0]} rotation={[0, 0, s * 0.55]} material={steel} castShadow geometry={geo('iron-leg', () => new THREE.CylinderGeometry(0.014, 0.014, 1.06, 10))} />
      ))}
      {[-1, 1].map((s) => (
        <Box key={s} p={[0.05 + s * 0.46, -BOARD_Y + 0.02, 0]} s={[0.05, 0.03, 0.34]} c="#5A5F70" r={0.01} />
      ))}
    </group>
  );
};

type Props = { f: number };
const IronProps: React.FC<{ shot: Shot; props: Props; rig?: RigView }> = ({ props: { f } }) => {
  const k = liftK(f);
  const at = ironAt(f);
  // the shirt: flat on the board, or hanging from his hands
  const flatPos = v(-0.04, BOARD_Y + 0.004, BOARD_Z);
  const upPos = LIFT_L.clone().lerp(LIFT_R, 0.5).add(v(0, -0.27, 0.02));
  const shirtPos = flatPos.clone().lerp(upPos, k);
  // flat, it lies along the board (sleeves over the edges); lifted, it hangs upright
  const shirtRot = new THREE.Euler(-Math.PI / 2 * (1 - k), 0, (Math.PI / 2) * (1 - k));
  const wrinkles = f < LIFT ? 1 - seg(f, 6, LIFT - 8) : 0;
  const one = E.out(seg(f, SPOT - 6, SPOT)) * (1 - seg(f, PROUD - 6, PROUD - 2));
  const puffs: Puff[] = useMemo(() => {
    const out: Puff[] = [];
    for (let f0 = 0; f0 < 165; f0 += 5) if (ironing(f0)) out.push({ at: ironAt(f0).add(v(0.06, 0.05, 0)), f0, dir: v(0, 0.18, 0.04), life: 26, size: 0.07, grow: 3, alpha: 0.26, n: 3, rise: 0.3, seed: 700 + f0 });
    return out;
  }, []);
  const crisp = E.out(seg(f, LIFT + 2, LIFT + 8)) * (1 - seg(f, LIFT + 10, SPOT - 2)) + E.out(seg(f, PROUD + 2, PROUD + 8)) * (1 - seg(f, PROUD + 14, CARD));
  return (
    <>
      <Board />
      <group position={shirtPos} rotation={shirtRot}>
        <Shirt wrinkles={wrinkles} one={one} />
      </group>
      <group position={at} rotation={[0, (k > 0.5 ? 0.4 : 0) + 0.05 * Math.sin(f * 0.37), 0]}>
        <Iron hot={ironing(f) ? 1 : 0.4} />
      </group>
      <Puffs f={f} puffs={puffs} tint={[1.2, 1.2, 1.25]} />
      {crisp > 0.02 && <Halo p={upPos.clone().add(v(0.2, 0.16, 0.08))} s={0.22 * crisp} c="#FFFFFF" i={0.9 * crisp} id="crisp" />}
    </>
  );
};

// ---------------------------------------------------------------- the room, the window, the street
const WALL_Z = -1.7;
const clockFace = () =>
  picture('iron-clock', 512, 512, (c, w, h) => {
    c.fillStyle = '#FFFDF7';
    c.beginPath();
    c.arc(w / 2, h / 2, w * 0.48, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = '#2B2A3A';
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      c.save();
      c.translate(w / 2 + Math.sin(a) * w * 0.4, h / 2 - Math.cos(a) * h * 0.4);
      c.rotate(a);
      c.fillRect(-6, -18, 12, i % 3 ? 22 : 36);
      c.restore();
    }
    c.font = `54px ${FONTS.title}`;
    c.textAlign = 'center';
    c.fillStyle = '#7254DC';
    c.fillText('SAT', w / 2, h * 0.68);
  });
const Clock: React.FC<{ f: number }> = ({ f }) => {
  const m = minutesAt(f);
  const minA = -(m / 60) * Math.PI * 2;
  const hrA = -((9 + m / 60) / 12) * Math.PI * 2;
  const late = seg(f, SPOT + 6, SPOT + 10);
  const faceM = once('iron-clockFace', () => new THREE.MeshStandardMaterial({ map: clockFace(), roughness: 0.5 }));
  return (
    <group position={[0.42, 2.38, WALL_Z + 0.06]}>
      <mesh rotation={[Math.PI / 2, 0, 0]} material={plain('#2B2A3A', { roughness: 0.4 })} castShadow geometry={geo('iron-clockRim', () => new THREE.CylinderGeometry(0.27, 0.27, 0.06, 40))} />
      <mesh position={[0, 0, 0.031]} material={faceM} geometry={geo('iron-clockFaceG', () => new THREE.CircleGeometry(0.24, 40))} />
      <group position={[0, 0, 0.04]} rotation={[0, 0, hrA]}>
        <Box p={[0, 0.06, 0]} s={[0.022, 0.14, 0.008]} c="#2B2A3A" r={0.004} shadow={false} />
      </group>
      <group position={[0, 0, 0.046]} rotation={[0, 0, minA]}>
        <Box p={[0, 0.09, 0]} s={[0.014, 0.2, 0.008]} c={late > 0.5 ? '#E0303A' : '#2B2A3A'} r={0.004} shadow={false} />
      </group>
      {late > 0 && <Halo p={[0, 0, 0.1]} s={0.9 * late} c="#FF6A6A" i={0.6 * late * (0.7 + 0.3 * Math.sin(f * 0.9))} id="clockLate" />}
    </group>
  );
};

const Set: React.FC<{ f: number }> = ({ f }) => {
  const wall = surface('iron-wall', stucco('#DCC8E8', 27), { bumpScale: 0.6, roughness: 0.9 });
  const floor = surface('iron-floor', planks({ hue: 30, light: 46, sat: 40, n: 8, seed: 77, gloss: 1 }), { bumpScale: 0.6, roughness: 0.55, envMapIntensity: 1.1 });
  const wallGeo = useMemo(() => {
    const g = wallWithHoles(-4, 4, 0, 4.6, [{ c: -0.9, w: 1.5, y0: 0.85, y1: 2.35 }], 0.18);
    g.translate(0, 0, WALL_Z - 0.18);
    return metric(g, 1.5);
  }, []);
  const honk = Math.max(0, ...HONKS.map((h) => (f >= h && f < h + 8 ? Math.sin(((f - h) / 8) * Math.PI) : 0)));
  const trim = plain('#FFF8F0', { roughness: 0.5 });
  return (
    <>
      <color attach="background" args={['#BFE3F5']} />
      {/* ---- light: morning sun pours in through the window; a warm lamp and a soft fill inside */}
      <directionalLight position={[-4.5, 5.5, -6]} color="#FFE7C2" intensity={3.2} castShadow shadow-mapSize={[2048, 2048]} shadow-bias={-0.0004} shadow-normalBias={0.02}>
        <orthographicCamera attach="shadow-camera" args={[-5, 5, 5, -5, 1, 20]} />
      </directionalLight>
      <hemisphereLight args={['#FFF4EC', '#9A7A66', 0.7]} />
      <directionalLight position={[1.5, 2.5, 6]} color="#FFF4EA" intensity={0.9} />
      <pointLight position={[2.2, 2.0, 0.8]} color="#FFC48A" intensity={3} distance={6} decay={1.5} />
      {/* the room */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, 0.5]} geometry={geo('iron-floorG', () => metric(new THREE.PlaneGeometry(8, 5), 1.8))} material={floor} receiveShadow />
      <mesh geometry={wallGeo} material={wall} receiveShadow castShadow />
      <Box p={[0, 0.07, WALL_Z + 0.02]} s={[8, 0.14, 0.04]} c="#FFF8F0" r={0.01} />
      {/* window frame and sill */}
      <group position={[-0.9, 1.6, WALL_Z]}>
        <mesh position={[0, -0.78, 0.06]} material={trim} castShadow geometry={geo('iron-sill', () => new THREE.BoxGeometry(1.75, 0.06, 0.2))} />
        {[-0.77, 0.77].map((x) => <mesh key={x} position={[x, 0, -0.08]} material={trim} geometry={geo('iron-jamb', () => new THREE.BoxGeometry(0.06, 1.56, 0.22))} />)}
        <mesh position={[0, 0.77, -0.08]} material={trim} geometry={geo('iron-head', () => new THREE.BoxGeometry(1.6, 0.06, 0.22))} />
        <mesh position={[0, 0, -0.1]} material={trim} geometry={geo('iron-mull', () => new THREE.BoxGeometry(0.04, 1.5, 0.04))} />
        {/* sheer curtains tied back */}
        {[-1, 1].map((s) => (
          <mesh key={s} position={[s * 0.92, -0.05, 0.05]} material={plain('#FFFFFF', { roughness: 0.95, transparent: true, opacity: 0.85 })} geometry={geo('iron-curtain', () => new THREE.CylinderGeometry(0.09, 0.16, 1.7, 14))} castShadow />
        ))}
      </group>
      {/* outside: the street, a house over the road, and their car at the curb */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.01, -8]} material={plain('#8FB874', { roughness: 0.95 })} geometry={geo('iron-lawn', () => new THREE.PlaneGeometry(30, 12))} />
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.0, -7.6]} material={plain('#5E5E66', { roughness: 0.9 })} geometry={geo('iron-road', () => new THREE.PlaneGeometry(30, 3))} />
      <group position={[-1.4, 0, -12.5]}>
        <Building x={0} z={0} w={4.5} h={4} c="#F2B8A0" roof="gable" roofC="#8A4A3A" win={{ rows: 2, cols: 3 }} door="#7254DC" seed={4} />
      </group>
      <group position={[2.6, 0, -12]}>
        <Building x={0} z={0} w={3.4} h={3.4} c="#A8D0E6" roof="gable" roofC="#4A5A7A" win={{ rows: 2, cols: 2 }} seed={5} />
      </group>
      <group position={[-1.0, 0.02 * honk, -7.8]} rotation={[0, 0, 0.01 * honk]}>
        <Car c="#E8505A" c2="#2B2A3A" f={f} />
        {honk > 0 && [-1, 1].map((s) => <Halo key={s} p={[1.32, 0.5, s * 0.5]} s={0.6 * honk} c="#FFF2C0" i={1.5 * honk} id={`hl${s}`} />)}
      </group>
      <Clock f={f} />
      {/* a bed corner and a nightstand with a lamp at the right, a poster at the left */}
      <group position={[2.5, 0, -0.9]}>
        <Box p={[0, 0.25, 0]} s={[1.6, 0.5, 1.6]} c="#E9E2F4" r={0.08} />
        <Box p={[0, 0.56, -0.55]} s={[1.4, 0.2, 0.42]} c="#FFFFFF" r={0.1} />
        <Box p={[0, 0.53, 0.25]} s={[1.62, 0.1, 1.1]} c="#7254DC" r={0.05} />
      </group>
      <group position={[1.45, 0, -1.35]}>
        <Box p={[0, 0.3, 0]} s={[0.45, 0.6, 0.4]} c="#C9A07A" r={0.03} />
        <Cyl p={[0, 0.75, 0]} r={0.05} r2={0.03} h={0.3} c="#D9A63A" o={{ m: 0.7, r: 0.3 }} />
        <Cyl p={[0, 0.98, 0]} r={0.16} r2={0.1} h={0.2} c="#FFF2D8" o={{ e: '#FFD9A0', ei: 0.8 }} />
      </group>
      <group position={[-2.6, 1.7, WALL_Z + 0.02]}>
        <Box s={[0.7, 0.95, 0.02]} c="#2B2A3A" r={0.01} />
        <Box p={[0, 0, 0.012]} s={[0.62, 0.87, 0.01]} c="#FFD064" r={0.005} />
      </group>
    </>
  );
};

export const iron: ClipDef<Props> = {
  id: 'joke-iron-3d',
  set: 'custom',
  Set,
  envAt: [0, 1.5, 1.4],
  remap: makeRemap(),
  character: 'blender',
  camera: camDef(
    {
      az: [[0, 8], [LIFT - 6, 4], [LIFT + 4, 0], [SPOT, -6], [SPOT + 10, -8], [PROUD, 2], [165, 6]],
      y: [[0, 1.55], [LIFT - 6, 1.55], [LIFT + 4, 1.5], [SPOT, 1.95], [SPOT + 10, 1.95], [PROUD, 1.5], [165, 1.5]],
      dist: [[0, 4.6], [LIFT - 6, 4.3], [LIFT + 4, 3.8], [SPOT, 1.75], [SPOT + 10, 1.65], [PROUD, 3.8], [165, 4.2]],
      ty: [[0, 1.3], [LIFT - 6, 1.3], [LIFT + 4, 1.38], [SPOT, 1.0], [SPOT + 10, 1.0], [PROUD, 1.35], [165, 1.3]],
      tx: [[0, -0.15], [LIFT - 6, -0.15], [LIFT + 4, 0], [SPOT, 0.05], [SPOT + 10, 0.05], [PROUD, 0], [165, -0.05]],
      tz: [[0, 0.1], [SPOT, 0.3], [SPOT + 10, 0.3], [PROUD, 0.15], [165, 0.1]],
      fov: [[0, 40], [165, 40]],
    },
    [[HONKS[0], 0.25], [HONKS[1], 0.25], [LIFT + 2, 0.3], [SPOT, 0.4], [HONKS[3], 0.5]],
    [SPOT],
  ),
  state: ({ t, f }: Shot) => ({ body: body(t), props: { f } }),
  Props: IronProps,
  words: [
    { f: HONKS[0] + 1, text: 'HONK!', x: 300, y: 560, size: 120, rot: 8, dur: 14 },
    { f: HONKS[1] + 1, text: 'HONK HONK!', x: 330, y: 700, size: 100, rot: -6, dur: 16 },
    { f: LIFT + 4, text: 'CRISP.', x: 540, y: 480, size: 150, rot: -6, dur: 13 },
    { f: SPOT, text: '...wait. one wrinkle.', x: 500, y: 400, size: 80, rot: -3, dur: 14 },
    { f: SPOT + 8, text: '9:58', x: 800, y: 640, size: 130, rot: -8, color: '#FF9AA6', dur: 16 },
    { f: HONKS[3] + 1, text: 'HONK!!!', x: 300, y: 600, size: 130, rot: 6, dur: 14 },
  ],
  shorts: true,
  cardLift: 0.12,
  card: { kind: 'ribbon', title: 'THE IRON', start: CARD, pts: 'SAT', unit: '9:58', caption: 'AYAAD IS IN LAST', color: '#7254DC', dark: '#4F35B0', light: '#DCD0FF' },
  fx: fxHits([[LIFT + 2, 0.4], [SPOT, 0.5]], { bloom: 0.8, exp: 1.0 }),
};
