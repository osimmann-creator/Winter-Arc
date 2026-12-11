import { createPortal } from '@react-three/fiber';
import React, { useMemo } from 'react';
import * as THREE from 'three';
import { RigView } from '../blender/rig';
import { E, clamp, rng, seg } from '../kit/math';
import { ArmPose, blendArm, v } from '../kit/moves';
import { BodySpec, faceTimeline, lookAt, makeRemap } from '../kit/rig';
import { CastView, ClipDef, Shot } from '../kit/stage';
import { ARM, bodyOf, camDef, footAt, fxHits, pelvisY, reach } from './kit';
import { FONTS, Halo, Maps, Snowfall, WetGround, blot, geo, grain, once, paint, picture, plain, planks } from './look';
import { Beanie, OnHead } from './wear';

// joke-crossing-3d · The Crossing. Night, heavy snow. Osim and two friends
// sit in a canoe drifting backwards toward a black island; nobody paddles,
// the paddle lies across the gunwales and they grin at us while the sky
// darkens and the camera creeps in (0-86). Thunder (84), a lightning flash
// (88, again at 99) lights TURN BACK on the shore: KRAKOOM! The grins turn
// to terror (92), arms up, they hop, "!" "!!" "!" (93/95/97), the canoe
// rocks, and the canoe keeps drifting on toward the island. Card at 120.

const THUNDER = 84;
const FLASH = 88;
const FLASH2 = 99;
const TERROR = 92;
const CARD = 120;

// ---------------------------------------------------------------- the canoe and where it is
const L = 5.6; // stem to stem
const W = 0.92; // beam at the middle
const SHEER = 0.42; // gunwale height over the water at the middle
const DEPTH = 0.4; // gunwale to keel at the middle
const SEAT_Y = 0.31;
const SEATS = [1.35, 0, -1.35]; // the front friend, Osim, the back friend (local z; the bow, +z, points at us)
const keelY = (z: number) => sheerY(z) - DEPTH * (1 - 0.45 * (2 * z / L) ** 2);
/** the inside bottom of the hull at z (feet go here) */
const floorAt = (z: number) => keelY(z) + 0.035;
const halfW = (z: number) => (W / 2) * Math.pow(Math.max(0, 1 - (2 * z / L) ** 2), 0.55);
const sheerY = (z: number) => SHEER + 0.17 * (2 * z / L) ** 4;

/** the canoe's place: drifting stern-first toward the island, rocking on the swell, shaken by the terror */
const boatAt = (f: number) => {
  const shake = f >= TERROR + 2 ? Math.exp(-(f - TERROR - 2) / 7) : 0;
  const roll = 0.028 * Math.sin((f / 30) * Math.PI * 2 * 0.55) + 0.05 * shake * Math.sin(f * 2.3) + 0.01 * Math.sin(f * 0.21 + 1);
  const pitch = 0.012 * Math.sin((f / 30) * Math.PI * 2 * 0.4 + 0.8) + 0.02 * shake * Math.sin(f * 1.7 + 1);
  const pos = v(0.15 * (f / 165), 0.012 * Math.sin((f / 30) * Math.PI * 2 * 0.5) - 0.025 * shake * Math.abs(Math.sin(f * 1.4)), 0.35 - 2.3 * (f / 165));
  const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(pitch, 0, roll, 'YXZ'));
  return { pos, q, roll, pitch };
};
const onBoat = (f: number, p: THREE.Vector3) => {
  const b = boatAt(f);
  return p.clone().applyQuaternion(b.q).add(b.pos);
};

// ---------------------------------------------------------------- the crew
type Crew = { seat: number; holdOn?: boolean; face: (t: number) => ReturnType<ReturnType<typeof faceTimeline>>; relaxed: (t: number) => { armL: ArmPose; armR: ArmPose; grabL?: THREE.Vector3; grabR?: THREE.Vector3; head: [number, number, number]; lean: [number, number] }; scared: { armL: ArmPose; armR: ArmPose }; delay: number };
const gunwale = (z: number, side: number) => v(side * (halfW(z) - 0.02), sheerY(z) + 0.035, z);
const arm = (at: [number, number, number], shape: ArmPose['shape'] = 'open'): ArmPose => ({ at, axis: [0, 0, 1], pole: [1, -0.1, -0.6], shape, palm: [0, -1, 0] });
const CREW: Crew[] = [
  {
    // the friend in the bow seat, nearest us: both hands on the gunwales, looking about
    seat: SEATS[0],
    face: faceTimeline([[0, 'grin'], [40, 'happy'], [62, 'grin'], [THUNDER, 'wow'], [TERROR + 1, 'panic']], { blinks: [22, 58, 79] }),
    relaxed: (t) => ({ armL: arm([0.45, -0.1, 0.1]), armR: arm([0.45, -0.1, 0.1]), grabL: gunwale(SEATS[0] + 0.12, 1), grabR: gunwale(SEATS[0] + 0.12, -1), head: [0.05, 0.25 * Math.sin(t * 0.045) - 0.12, 0.04], lean: [0.08, 0] }),
    scared: { armL: ARM.panic, armR: ARM.panic },
    delay: 0,
  },
  {
    // Osim in the middle: leaning back, gripping both gunwales, very pleased with himself; he holds on through the terror
    seat: SEATS[1],
    holdOn: true,
    face: faceTimeline([[0, 'grin'], [34, 'smile'], [52, 'grin'], [THUNDER, 'wow'], [TERROR, 'panic']], { blinks: [16, 48, 74] }),
    relaxed: () => ({ armL: arm([0.5, -0.05, -0.12]), armR: arm([0.5, -0.05, -0.12]), grabL: gunwale(-0.12, 1), grabR: gunwale(-0.12, -1), head: [0.02, 0, 0], lean: [-0.12, 0] }),
    scared: { armL: ARM.surrender, armR: ARM.surrender },
    delay: 1,
  },
  {
    // the friend in the stern seat, in the green beanie: both hands on the gunwales, holding on through the terror
    seat: SEATS[2],
    holdOn: true,
    face: faceTimeline([[0, 'happy'], [28, 'grin'], [66, 'smile'], [THUNDER, 'wow'], [TERROR + 2, 'panic']], { blinks: [10, 44, 70] }),
    relaxed: (t) => ({ armL: arm([0.5, -0.08, 0.0]), armR: arm([0.5, -0.08, 0.0]), grabL: gunwale(SEATS[2] + 0.08, 1), grabR: gunwale(SEATS[2] + 0.08, -1), head: [0.04, -0.15 + 0.12 * Math.sin(t * 0.05 + 2), -0.05], lean: [0.02, 0.04] }),
    scared: { armL: ARM.cheer, armR: ARM.panic },
    delay: 2,
  },
];

const crewBody = (c: Crew, f: number, t: number, camAz: number): BodySpec => {
  const b = boatAt(f);
  const local = (x: number, y: number, z: number) => onBoat(f, v(x, y, z));
  const seatP = local(0, SEAT_Y + 0.11, c.seat);
  const pelvis = v(seatP.x, pelvisY(seatP.y), seatP.z);
  // the thunder: a flinch and a look up; the terror: recoil and a hop off the seat
  const flinch = E.sine(seg(t, THUNDER, THUNDER + 4)) * (1 - seg(t, TERROR, TERROR + 3));
  const scare = E.out(seg(t, TERROR + c.delay * 0.5, TERROR + c.delay * 0.5 + 4));
  const hopT = t - (TERROR + c.delay);
  const hop = hopT > 0 && hopT < 8 ? Math.sin((Math.PI * hopT) / 8) * 0.07 : 0;
  pelvis.y += hop / 1.5;
  const rel = c.relaxed(t);
  const look = lookAt(camAz, 1 - flinch);
  const head: [number, number, number] = [rel.head[0] * (1 - flinch) - 0.32 * flinch - 0.12 * scare, (rel.head[1] + look.yaw * 0.4) * (1 - scare) + 0.25 * flinch * (c.seat > 0 ? -1 : 1), rel.head[2] * (1 - scare)];
  const face = c.face(t);
  if (flinch > 0.5 && scare < 0.5) face.gaze = [0, 0.3];
  const tremble = scare * 0.04 * Math.sin(f * 2.6 + c.seat);
  const body = bodyOf({
    pelvis,
    torso: [rel.lean[0] * (1 - scare) - 0.16 * scare + b.pitch, rel.lean[1] * (1 - scare), b.roll + tremble],
    armL: blendArm(rel.armL, c.scared.armL, scare),
    armR: blendArm(rel.armR, c.scared.armR, scare),
    feet: {
      L: footAt(local(0.14, floorAt(c.seat + 0.42) + 0.077, c.seat + 0.42), 0.12),
      R: footAt(local(-0.14, floorAt(c.seat + 0.42) + 0.077, c.seat + 0.42), -0.12),
    },
    head,
    face,
    shrug: 0.12 + 0.18 * scare + 0.1 * flinch,
  });
  // hands wrapped round the gunwales; those who hold on keep gripping, white-knuckled, through the terror
  const hold = c.holdOn ? 1 : 1 - scare;
  if (rel.grabL) reach(body, 'L', onBoat(f, rel.grabL), hold, 'grip');
  if (rel.grabR) reach(body, 'R', onBoat(f, rel.grabR), hold, 'grip');
  return body;
};

// ---------------------------------------------------------------- the canoe
const hullGeo = () =>
  geo('cr-hull', () => {
    const NU = 72;
    const NA = 28;
    const pos: number[] = [];
    const uv: number[] = [];
    const idx: number[] = [];
    for (let i = 0; i <= NU; i++) {
      const z = -L / 2 + (L * i) / NU;
      const u = (2 * z) / L;
      const hw = halfW(z);
      const top = sheerY(z);
      const keel = top - DEPTH * (1 - 0.45 * u * u);
      let arc = 0;
      let prev: [number, number] | null = null;
      for (let j = 0; j <= NA; j++) {
        const a = (Math.PI * j) / NA;
        const c = Math.cos(a);
        const s = Math.sin(a);
        const x = hw * Math.sign(c) * Math.pow(Math.abs(c), 0.7);
        const y = top - (top - keel) * Math.pow(s, 0.45);
        if (prev) arc += Math.hypot(x - prev[0], y - prev[1]);
        prev = [x, y];
        pos.push(x, y, z);
        uv.push(z / 1.4, arc / 1.4);
      }
    }
    for (let i = 0; i < NU; i++)
      for (let j = 0; j < NA; j++) {
        const a = i * (NA + 1) + j;
        const b = a + NA + 1;
        idx.push(a, b, a + 1, b, b + 1, a + 1);
      }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    g.computeVertexNormals();
    return g;
  });
const railGeo = (side: number, z0: number, z1: number, r: number, dy = 0, key = '') =>
  geo(`cr-rail|${side}|${z0}|${z1}|${r}|${dy}|${key}`, () => {
    const pts: THREE.Vector3[] = [];
    for (let k = 0; k <= 40; k++) {
      const z = z0 + ((z1 - z0) * k) / 40;
      pts.push(v(side * halfW(z), sheerY(z) + dy, z));
    }
    return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 60, r, 8, false);
  });
const ribGeo = (z: number) =>
  geo(`cr-rib|${z}`, () => {
    const u = (2 * z) / L;
    const hw = halfW(z) - 0.012;
    const top = sheerY(z) - 0.02;
    const keel = top - (DEPTH - 0.02) * (1 - 0.45 * u * u);
    const pts: THREE.Vector3[] = [];
    for (let j = 0; j <= 16; j++) {
      const a = (Math.PI * j) / 16;
      const c = Math.cos(a);
      pts.push(v(hw * Math.sign(c) * Math.pow(Math.abs(c), 0.7), top - (top - keel) * Math.pow(Math.sin(a), 0.45), z));
    }
    return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 24, 0.012, 5, false);
  });
/** the paddle nobody uses, lying across the gunwales */
const Paddle: React.FC = () => {
  const wood = plain('#C99A5E', { roughness: 0.55 });
  return (
    <group position={[0.05, sheerY(0.82) + 0.05, 0.82]} rotation={[0, 0.18, 0]}>
      <mesh rotation={[0, 0, Math.PI / 2]} material={wood} castShadow>
        <cylinderGeometry args={[0.018, 0.018, 1.3, 12]} />
      </mesh>
      <mesh position={[0.78, 0, 0]} scale={[0.3, 0.012, 0.15]} material={wood} castShadow>
        <sphereGeometry args={[1, 20, 10]} />
      </mesh>
      <mesh position={[-0.66, 0, 0]} rotation={[0, 0, Math.PI / 2]} material={wood}>
        <cylinderGeometry args={[0.03, 0.03, 0.1, 10]} />
      </mesh>
      {/* snow settling on it */}
      <mesh position={[0.1, 0.02, 0]} rotation={[0, 0, Math.PI / 2]} scale={[1, 1, 0.6]} material={snowMat()}>
        <cylinderGeometry args={[0.016, 0.016, 0.9, 8]} />
      </mesh>
      <mesh position={[0.78, 0.012, 0]} scale={[0.24, 0.012, 0.11]} material={snowMat()}>
        <sphereGeometry args={[1, 16, 8]} />
      </mesh>
    </group>
  );
};
const snowMat = () => plain('#E8EEF8', { roughness: 0.9, emissive: '#3A4660', emissiveIntensity: 0.25 });
/** a storm lantern on the bow: the only warm light out here */
const Lantern: React.FC<{ f: number }> = ({ f }) => {
  const flick = 0.88 + 0.08 * Math.sin(f * 1.3) * Math.sin(f * 0.37 + 1) + 0.04 * Math.sin(f * 3.1);
  const tin = plain('#2E2A26', { metalness: 0.8, roughness: 0.45 });
  const z = 2.5;
  const y = sheerY(z) + 0.02;
  return (
    <group position={[0, y, z]}>
      <mesh position={[0, 0.02, 0]} material={tin} castShadow>
        <cylinderGeometry args={[0.07, 0.08, 0.04, 16]} />
      </mesh>
      <mesh position={[0, 0.12, 0]} material={once('cr-glass', () => new THREE.MeshStandardMaterial({ color: '#FFE0A8', emissive: '#FFB54A', emissiveIntensity: 3, transparent: true, opacity: 0.85, roughness: 0.1 }))}>
        <cylinderGeometry args={[0.05, 0.05, 0.16, 16]} />
      </mesh>
      <mesh position={[0, 0.12, 0]} material={once('cr-flame', () => new THREE.MeshBasicMaterial({ color: new THREE.Color(6, 3.6, 1.4) }))}>
        <sphereGeometry args={[0.018, 10, 8]} />
      </mesh>
      {[0, 1, 2, 3].map((k) => (
        <mesh key={k} position={[Math.cos((k * Math.PI) / 2) * 0.055, 0.12, Math.sin((k * Math.PI) / 2) * 0.055]} material={tin}>
          <cylinderGeometry args={[0.006, 0.006, 0.17, 6]} />
        </mesh>
      ))}
      <mesh position={[0, 0.23, 0]} material={tin} castShadow>
        <coneGeometry args={[0.075, 0.07, 16]} />
      </mesh>
      <mesh position={[0, 0.255, 0]} material={tin}>
        <torusGeometry args={[0.05, 0.006, 6, 20, Math.PI]} />
      </mesh>
      <pointLight position={[0, 0.16, -0.05]} color="#FFAE55" intensity={2.6 * flick} distance={8} decay={1.7} />
      <Halo p={[0, 0.13, 0]} s={0.55} c="#FFB050" i={0.55 * flick} id="cr-lantern" />
    </group>
  );
};
const Canoe: React.FC<{ f: number }> = ({ f }) => {
  const b = boatAt(f);
  const hull = once('cr-hullMat', () => {
    const m = planks({ hue: 22, sat: 48, light: 34, n: 10, seed: 91, gloss: 1, weather: 0.3 });
    return new THREE.MeshStandardMaterial({ map: m.map, bumpMap: m.bump, roughnessMap: m.rough, roughness: 0.85, bumpScale: 0.6, side: THREE.DoubleSide, color: '#E0B08A' });
  });
  const rail = plain('#C47B42', { roughness: 0.5 });
  const seat = plain('#B9824E', { roughness: 0.6 });
  const ribs = useMemo(() => Array.from({ length: 13 }, (_, k) => -2.1 + k * 0.35), []);
  return (
    <group position={b.pos} quaternion={b.q}>
      <mesh geometry={hullGeo()} material={hull} castShadow receiveShadow />
      {[-1, 1].map((s) => (
        <group key={s}>
          <mesh geometry={railGeo(s, -L / 2 + 0.06, L / 2 - 0.06, 0.026)} material={rail} castShadow />
          {/* snow lying along the rails where nobody's hand is */}
          {[[-2.55, -1.75], [-0.9, -0.45], [0.35, 0.95], [1.75, 2.15]].map(([z0, z1]) => (
            <mesh key={z0} geometry={railGeo(s, z0, z1, 0.022, 0.024, 'snow')} material={snowMat()} />
          ))}
        </group>
      ))}
      {ribs.map((z) => (
        <mesh key={z} geometry={ribGeo(z)} material={rail} receiveShadow />
      ))}
      {SEATS.map((z) => (
        <group key={z}>
          <mesh position={[0, SEAT_Y, z]} material={seat} castShadow receiveShadow>
            <boxGeometry args={[2 * halfW(z) - 0.03, 0.035, 0.26]} />
          </mesh>
          <mesh position={[0, SEAT_Y + 0.022, z - 0.11]} material={snowMat()}>
            <boxGeometry args={[2 * halfW(z) - 0.08, 0.012, 0.04]} />
          </mesh>
        </group>
      ))}
      {/* decks at both ends, with snow on them */}
      {[-1, 1].map((s) => (
        <group key={s}>
          <mesh position={[0, sheerY(s * 2.55) - 0.01, s * 2.55]} rotation={[-Math.PI / 2, 0, 0]} material={seat}>
            <circleGeometry args={[0.16, 3, s > 0 ? -Math.PI / 2 - 0.5 : Math.PI / 2 - 0.5, 1]} />
          </mesh>
        </group>
      ))}
      {/* a little water and slush in the bottom */}
      <mesh position={[0, floorAt(0) - 0.012, 0]} rotation={[-Math.PI / 2, 0, 0]} scale={[1, 1, 1]} material={plain('#1C2632', { roughness: 0.08, metalness: 0.2 })}>
        <planeGeometry args={[0.34, 3.6]} />
      </mesh>
      <Paddle />
      <Lantern f={f} />
    </group>
  );
};

// ---------------------------------------------------------------- the island
const hash3 = (x: number, y: number, z: number, s: number) => {
  const h = Math.sin(x * 127.1 + y * 311.7 + z * 74.7 + s * 19.3) * 43758.5453;
  return h - Math.floor(h);
};
const vnoise = (x: number, y: number, z: number, s = 0) => {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const zi = Math.floor(z);
  const xf = x - xi;
  const yf = y - yi;
  const zf = z - zi;
  const sm = (t: number) => t * t * (3 - 2 * t);
  const u = sm(xf);
  const w = sm(yf);
  const q = sm(zf);
  const l = (a: number, b: number, t: number) => a + (b - a) * t;
  const c = (dx: number, dy: number, dz: number) => hash3(xi + dx, yi + dy, zi + dz, s);
  return l(l(l(c(0, 0, 0), c(1, 0, 0), u), l(c(0, 1, 0), c(1, 1, 0), u), w), l(l(c(0, 0, 1), c(1, 0, 1), u), l(c(0, 1, 1), c(1, 1, 1), u), w), q) * 2 - 1;
};
const fbm = (x: number, y: number, z: number, s = 0) => vnoise(x, y, z, s) * 0.55 + vnoise(x * 2.1, y * 2.1, z * 2.1, s + 1) * 0.28 + vnoise(x * 4.3, y * 4.3, z * 4.3, s + 2) * 0.17;

const ISLE: [number, number, number] = [2.0, 0, -15];
const islandGeo = () =>
  geo('cr-island', () => {
    const g = new THREE.IcosahedronGeometry(1, 6);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const d = v(p.getX(i), p.getY(i), p.getZ(i)).normalize();
      const r = 1 + 0.32 * fbm(d.x * 1.6, d.y * 1.6, d.z * 1.6, 3) + 0.08 * vnoise(d.x * 7, d.y * 7, d.z * 7, 9);
      // higher toward the right, like a broken tooth
      const lift = 0.75 + 0.55 * clamp((d.x + 0.4) / 1.2);
      let y = d.y * r * 2.9 * lift;
      if (y < -0.2) y = -0.2 - (y + 0.2) * 0.05;
      p.setXYZ(i, d.x * r * 7.5, y, d.z * r * 3.6);
    }
    g.computeVertexNormals();
    return g;
  });
type Branch = { a: THREE.Vector3; b: THREE.Vector3; r0: number; r1: number };
const deadTree = () => {
  const out: Branch[] = [];
  const r = rng(41);
  const grow = (a: THREE.Vector3, dir: THREE.Vector3, len: number, rad: number, depth: number) => {
    const b = a.clone().add(dir.clone().multiplyScalar(len));
    out.push({ a, b, r0: rad, r1: rad * 0.62 });
    if (depth === 0) return;
    const n = depth > 2 ? 2 : 2 + (r() < 0.4 ? 1 : 0);
    for (let k = 0; k < n; k++) {
      const yaw = r() * Math.PI * 2;
      const tilt = 0.35 + r() * 0.55;
      const d = dir.clone().applyAxisAngle(v(Math.cos(yaw), 0, Math.sin(yaw)), tilt).normalize();
      grow(b, d, len * (0.55 + r() * 0.2), rad * 0.6, depth - 1);
    }
  };
  grow(v(0, 0, 0), v(0.08, 1, 0).normalize(), 1.5, 0.13, 4);
  return out;
};
const UP = new THREE.Vector3(0, 1, 0);
const Tree: React.FC = () => {
  const parts = useMemo(deadTree, []);
  const m = plain('#0E0B12', { roughness: 0.9 });
  return (
    <>
      {parts.map((p, i) => {
        const d = p.b.clone().sub(p.a);
        const q = new THREE.Quaternion().setFromUnitVectors(UP, d.clone().normalize());
        return (
          <mesh key={i} position={p.a.clone().add(p.b).multiplyScalar(0.5)} quaternion={q} material={m} castShadow>
            <cylinderGeometry args={[p.r1, p.r0, d.length(), 7]} />
          </mesh>
        );
      })}
    </>
  );
};
const signTex = () =>
  picture('cr-turnback', 512, 256, (c, w, h, r) => {
    c.fillStyle = '#B88A52';
    c.fillRect(0, 0, w, h);
    for (let i = 0; i < 5; i++) {
      c.fillStyle = `rgba(${90 + r() * 30},${55 + r() * 20},25,0.35)`;
      c.fillRect(0, (i * h) / 5, w, 3);
    }
    for (let i = 0; i < 400; i++) {
      c.strokeStyle = `rgba(70,40,18,${0.05 + r() * 0.12})`;
      c.beginPath();
      const y = r() * h;
      c.moveTo(0, y);
      c.lineTo(w, y + (r() - 0.5) * 8);
      c.stroke();
    }
    c.font = `92px ${FONTS.title}`;
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillStyle = '#B81E2A';
    c.save();
    c.translate(w / 2, h / 2);
    c.rotate(-0.03);
    c.fillText('TURN', 0, -50);
    c.fillText('BACK', 0, 52);
    c.restore();
    // dripping paint
    for (let i = 0; i < 9; i++) {
      const x = 90 + r() * 330;
      c.fillStyle = 'rgba(184,30,42,0.85)';
      c.fillRect(x, h / 2 + 80 + r() * 10, 4, 10 + r() * 28);
    }
  }, 5);
const Island: React.FC<{ lit: number }> = ({ lit }) => {
  const rock = once('cr-rock', () => new THREE.MeshStandardMaterial({ color: '#17131E', roughness: 0.95, flatShading: false }));
  const board = once('cr-board', () => new THREE.MeshStandardMaterial({ map: signTex(), roughness: 0.8, emissive: '#FFFFFF', emissiveMap: signTex(), emissiveIntensity: 0 }));
  board.emissiveIntensity = 0.02 + 0.9 * lit;
  const post = plain('#2A1A10', { roughness: 0.9 });
  return (
    <group position={ISLE}>
      <mesh geometry={islandGeo()} material={rock} receiveShadow />
      <group position={[3.4, 2.75, -0.4]} scale={1.25}>
        <Tree />
      </group>
      {/* the sign on the shore, crooked */}
      <group position={[-3.0, 0.15, 3.9]} rotation={[0, 0.12, -0.1]}>
        {[-0.5, 0.5].map((x) => (
          <mesh key={x} position={[x, 0.6, -0.02]} material={post}>
            <boxGeometry args={[0.1, 1.5, 0.1]} />
          </mesh>
        ))}
        <mesh position={[0, 1.15, 0.04]} material={board}>
          <boxGeometry args={[1.7, 0.85, 0.05]} />
        </mesh>
      </group>
    </group>
  );
};

// ---------------------------------------------------------------- sky, clouds, lightning
const skyTex = () =>
  picture('cr-sky', 8, 512, (c, w, h) => {
    const g = c.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#04050B');
    g.addColorStop(0.3, '#0C1020');
    g.addColorStop(0.47, '#252E48');
    g.addColorStop(0.5, '#2C3550');
    g.addColorStop(0.56, '#111725');
    g.addColorStop(1, '#0A0D16');
    c.fillStyle = g;
    c.fillRect(0, 0, w, h);
  });
const cloudTex = () =>
  picture('cr-clouds', 1024, 512, (c, w, h, r) => {
    c.clearRect(0, 0, w, h);
    for (let i = 0; i < 260; i++) {
      const x = r() * w;
      const y = h * (0.25 + 0.6 * r() * r());
      const rad = 30 + r() * 120;
      const g = c.createRadialGradient(x, y, 0, x, y, rad);
      const l = 140 + r() * 100;
      g.addColorStop(0, `rgba(${l},${l + 6},${l + 20},${0.16 + r() * 0.12})`);
      g.addColorStop(1, `rgba(${l},${l},${l + 10},0)`);
      c.fillStyle = g;
      c.fillRect(x - rad, y - rad, rad * 2, rad * 2);
    }
    // the bottom fades out into the haze
    c.globalCompositeOperation = 'destination-in';
    const fade = c.createLinearGradient(0, 0, 0, h);
    fade.addColorStop(0, 'rgba(0,0,0,0)');
    fade.addColorStop(0.2, 'rgba(0,0,0,1)');
    fade.addColorStop(0.8, 'rgba(0,0,0,1)');
    fade.addColorStop(1, 'rgba(0,0,0,0)');
    c.fillStyle = fade;
    c.fillRect(0, 0, w, h);
    const side = c.createLinearGradient(0, 0, w, 0);
    side.addColorStop(0, 'rgba(0,0,0,0)');
    side.addColorStop(0.1, 'rgba(0,0,0,1)');
    side.addColorStop(0.9, 'rgba(0,0,0,1)');
    side.addColorStop(1, 'rgba(0,0,0,0)');
    c.fillStyle = side;
    c.fillRect(0, 0, w, h);
  }, 17);
/** the bolt: a jagged ribbon with a few forks, from the clouds down behind the island */
const boltGeo = () =>
  geo('cr-bolt', () => {
    const r = rng(23);
    const pos: number[] = [];
    const strip = (pts: THREE.Vector3[], w: number) => {
      for (let i = 0; i < pts.length - 1; i++) {
        const a = pts[i];
        const b = pts[i + 1];
        const d = b.clone().sub(a);
        const n = v(-d.y, d.x, 0).normalize().multiplyScalar(w * (1 - (i / pts.length) * 0.6));
        pos.push(a.x - n.x, a.y - n.y, a.z, a.x + n.x, a.y + n.y, a.z, b.x + n.x, b.y + n.y, b.z, a.x - n.x, a.y - n.y, a.z, b.x + n.x, b.y + n.y, b.z, b.x - n.x, b.y - n.y, b.z);
      }
    };
    const jag = (a: THREE.Vector3, b: THREE.Vector3, n: number, amp: number) => {
      const pts = [a];
      for (let i = 1; i < n; i++) {
        const p = a.clone().lerp(b, i / n);
        p.x += (r() - 0.5) * amp;
        p.y += (r() - 0.5) * amp * 0.3;
        pts.push(p);
      }
      pts.push(b);
      return pts;
    };
    const main = jag(v(5.5, 17, -26), v(3.8, 2.4, -22), 14, 2.2);
    strip(main, 0.12);
    for (const k of [4, 7, 10]) {
      const a = main[k];
      strip(jag(a, a.clone().add(v((r() - 0.3) * 3, -2.5 - r() * 2, 0)), 6, 1.0), 0.05);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    return g;
  });
/** how bright the lightning is at frame f: a far flicker on the thunder, the big double flash, a smaller one */
const flashAt = (f: number) => {
  const big = f >= FLASH ? (f < FLASH + 1 ? 1 : f < FLASH + 2 ? 0.3 : f < FLASH + 3 ? 0.8 : Math.exp(-(f - FLASH - 3) / 1.8) * 0.6) : 0;
  const small = f >= FLASH2 ? (f < FLASH2 + 1 ? 0.65 : f < FLASH2 + 2 ? 0.2 : Math.exp(-(f - FLASH2 - 2) / 2.2) * 0.5) : 0;
  const far = f >= THUNDER - 2 && f < THUNDER + 2 ? 0.12 * (1 - Math.abs(f - THUNDER) / 2) : 0;
  return big + small + far;
};

const waterMaps = (): Maps =>
  paint('cr-water', 1024, 1024, 33, (k, w, h, r) => {
    k.c.fillStyle = '#18222E';
    k.c.fillRect(0, 0, w, h);
    for (let i = 0; i < 50; i++) blot(k.c, w, h, r() * w, r() * h, 60 + r() * 200, r() < 0.5 ? '8,12,18' : '40,54,70', 0.1);
    grain(k.c, w, h, r, 6);
    // swells (long, across) and chop (short, crossing): integer wave counts so it tiles
    const d = k.b.getImageData(0, 0, w, h);
    const a = d.data;
    const ph = Array.from({ length: 6 }, () => r() * Math.PI * 2);
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        const X = x / w;
        const Y = y / h;
        const s = 0.5 * Math.sin(2 * Math.PI * (Y * 5 + 0.3 * Math.sin(2 * Math.PI * X * 2 + ph[0])) + ph[1]) + 0.3 * Math.sin(2 * Math.PI * (Y * 11 + X * 3) + ph[2]) + 0.22 * Math.sin(2 * Math.PI * (Y * 17 - X * 7) + ph[3]) + 0.12 * Math.sin(2 * Math.PI * (Y * 31 + X * 13) + ph[4]);
        const val = 128 + 70 * s;
        const i = (y * w + x) * 4;
        a[i] = a[i + 1] = a[i + 2] = val;
        a[i + 3] = 255;
      }
    k.b.putImageData(d, 0, 0);
    grain(k.b, w, h, r, 10);
    k.g.fillStyle = '#2A2A2A';
    k.g.fillRect(0, 0, w, h);
    for (let i = 0; i < 30; i++) blot(k.g, w, h, r() * w, r() * h, 40 + r() * 160, '90,90,90', 0.25);
    grain(k.g, w, h, r, 14);
  });

/** TURN BACK stays lit a moment after each flash */
const signLit = (f: number) => (f >= FLASH ? 0.95 * Math.exp(-Math.max(0, f - FLASH - 1) / 7) : 0) + (f >= FLASH2 ? 0.7 * Math.exp(-Math.max(0, f - FLASH2 - 1) / 6) : 0);

/** how far the night has closed in (the sky darkens through the drift) */
const darkAt = (f: number) => 1 - 0.45 * E.in(clamp(f / 108));

const Set: React.FC<{ f: number }> = ({ f }) => {
  const fl = flashAt(f);
  const dk = darkAt(f);
  const water = waterMaps();
  for (const t of [water.map, water.bump, water.rough]) t?.offset.set(f * 0.0006, -f * 0.0016);
  const sky = once('cr-skyMat', () => new THREE.MeshBasicMaterial({ map: skyTex(), side: THREE.BackSide, fog: false, depthWrite: false }));
  sky.color.setRGB(0.7 * dk + 1.6 * fl, 0.7 * dk + 1.7 * fl, 0.75 * dk + 2.1 * fl);
  const clouds = once('cr-cloudMat', () => new THREE.MeshBasicMaterial({ map: cloudTex(), transparent: true, depthWrite: false, fog: false }));
  clouds.color.setRGB(0.2 * dk + 2.6 * fl, 0.23 * dk + 2.7 * fl, 0.32 * dk + 3.1 * fl);
  const bolt = once('cr-boltMat', () => new THREE.MeshBasicMaterial({ color: new THREE.Color(7, 7, 6), side: THREE.DoubleSide, fog: false, transparent: true }));
  const boltOn = (f >= FLASH && f < FLASH + 6 && f !== FLASH + 1) || (f >= FLASH2 && f < FLASH2 + 4 && f !== FLASH2 + 1);
  bolt.opacity = boltOn ? clamp(fl * 1.4) : 0;
  return (
    <>
      <color attach="background" args={['#05060C']} />
      <fogExp2 attach="fog" args={['#1A2134', 0.028]} />
      <mesh material={sky} renderOrder={-10}>
        <sphereGeometry args={[42, 32, 24]} />
      </mesh>
      {/* the moon, smothered in cloud, off to the left */}
      <Halo p={[-14, 12, -30]} s={14} c="#8FA2D8" i={0.12 * dk} id="cr-moon" />
      <mesh position={[4, 8.5, -32]} material={clouds} scale={[70, 20, 1]}>
        <planeGeometry />
      </mesh>
      <mesh position={[-6, 6.5, -28]} material={clouds} scale={[-50, 12, 1]}>
        <planeGeometry />
      </mesh>
      {boltOn && (
        <>
          <mesh geometry={boltGeo()} material={bolt} renderOrder={4} />
          <Halo p={[4.6, 8, -24]} s={18} c="#C8D4FF" i={0.5 * fl} id="cr-boltGlow" />
        </>
      )}
      {/* ---- light: a cold moon from the left, a rim off the water behind, the lantern up front; lightning floods it all */}
      <directionalLight position={[4, 7, 5]} color="#9DB0E6" intensity={1.3 * dk} castShadow shadow-mapSize={[2048, 2048]} shadow-bias={-0.0005} shadow-normalBias={0.02}>
        <orthographicCamera attach="shadow-camera" args={[-4, 4, 4, -4, 1, 30]} />
      </directionalLight>
      <directionalLight position={[3, 3, -9]} color="#6C84C4" intensity={1.0 * dk + 6 * fl} />
      <directionalLight position={[1, 9, 6]} color="#DDE6FF" intensity={3.2 * fl} />
      <hemisphereLight args={['#33416A', '#07090F', 0.4 * dk + 1.1 * fl]} />
      <Island lit={signLit(f)} />
      <WetGround maps={water} tile={3.2} y={0} size={[90, 90]} at={[0, -20]} color="#9AA8BC" strength={1.25} bumpScale={0.5} res={0.5} rough={0.35} ripple={0.03} />
      <Canoe f={f} />
      <Snowfall f={f} n={1500} min={[-4, -0.2, -6]} size={[8, 6, 9.5]} fall={1.0} flake={[0.01, 0.026]} wind={[-0.45, 0.12]} tint={[0.75 + 1.2 * fl, 0.8 + 1.2 * fl, 0.95 + 1.2 * fl]} alpha={0.9} seed={88} />
      <Snowfall f={f} n={900} min={[-12, -0.2, -26]} size={[24, 12, 20]} fall={1.0} flake={[0.03, 0.06]} wind={[-0.6, 0.1]} tint={[0.6 + fl, 0.66 + fl, 0.8 + fl]} alpha={0.75} seed={89} />
    </>
  );
};

// ---------------------------------------------------------------- the props: the friends' hats; the lightning flash
type Props = { f: number };
const CrossingProps: React.FC<{ shot: Shot; props: Props; rig?: RigView; cast?: CastView[] }> = ({ cast }) => (
  <>
    <OnHead head={cast?.[1]?.rig?.head} at={[0, 0.045, -0.012]} rot={[-0.16, 0, 0]}>
      <Beanie c="#2FA36B" dark="#1F7A4D" />
    </OnHead>
  </>
);
const Flash: React.FC<{ shot: Shot; scene: THREE.Scene }> = ({ shot: { f }, scene }) => {
  const mats = useMemo(() => ({ white: new THREE.MeshBasicMaterial({ color: new THREE.Color(2.4, 2.5, 2.8), transparent: true, depthTest: false, depthWrite: false, toneMapped: false }) }), []);
  mats.white.opacity = f === FLASH ? 0.45 : f === FLASH2 ? 0.3 : 0;
  return createPortal(
    <>
      {mats.white.opacity > 0.001 && (
        <mesh material={mats.white} renderOrder={10} position={[0, 0, -1]} scale={[8, 8, 1]}>
          <planeGeometry />
        </mesh>
      )}
    </>,
    scene,
  );
};

export const crossing: ClipDef<Props> = {
  id: 'joke-crossing-3d',
  set: 'custom',
  Set,
  envAt: [0, 1.2, 1.6],
  remap: makeRemap(),
  character: 'blender',
  cast: [({ f, t, cam }) => crewBody(CREW[0], f, t, cam.az), ({ f, t, cam }) => crewBody(CREW[2], f, t, cam.az)],
  camera: camDef(
    {
      az: [[0, 13], [86, 9], [165, 9]],
      y: [[0, 2.05], [86, 1.85], [165, 1.85]],
      dist: [[0, 6.8], [86, 5.7], [165, 5.6]],
      ty: [[0, 0.95], [165, 0.95]],
      tx: [[0, 0.0], [165, 0.05]],
      tz: [[0, 0.1], [86, -0.35], [165, -0.6]],
      fov: [[0, 36], [165, 36]],
    },
    [[FLASH, 0.9], [TERROR + 2, 0.5]],
  ),
  state: ({ f, t, cam }: Shot) => ({ body: crewBody(CREW[1], f, t, cam.az), props: { f } }),
  Props: CrossingProps,
  Overlay: Flash,
  words: [
    { f: FLASH, text: 'KRAKOOM!', x: 540, y: 400, size: 150, rot: -6, color: '#FFF6B8' },
    { f: 93, text: '!', x: 230, y: 980, size: 120, rot: -10, color: '#FFD064', dur: 18 },
    { f: 95, text: '!!', x: 560, y: 720, size: 140, rot: 0, color: '#FFD064', dur: 16 },
    { f: 97, text: '!', x: 880, y: 830, size: 120, rot: 8, color: '#FFD064', dur: 14 },
  ],
  shorts: true,
  skirtStiff: 0.75,
  cardLift: 0.12,
  card: { kind: 'ribbon', title: 'THE CROSSING', start: CARD, pts: '3', unit: 'MEN', caption: 'IN LOVING MEMORY (THEY’RE FINE)', color: '#3A4766', dark: '#232A45', light: '#C9D6F2' },
  fx: fxHits([[FLASH, 1.0], [FLASH2, 0.5]], { bloom: 0.9, exp: 1.0 }),
};
