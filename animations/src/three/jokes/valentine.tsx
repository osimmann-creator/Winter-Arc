import React from 'react';
import * as THREE from 'three';
import { RigView } from '../blender/rig';
import { E, noise1, rng, seg } from '../kit/math';
import { ArmPose, armTrack, blendArm, v } from '../kit/moves';
import { BodySpec, Pose, faceTimeline, makeRemap } from '../kit/rig';
import { CastView, ClipDef, Shot } from '../kit/stage';
import { ARM, Box, Cyl, Sign, bodyOf, camDef, fxHits, pelvisY, sitAt, stance, swingArms, walk } from './kit';
import { Cone, Halo, geo, metric, once, picture, planks, plain, stucco, surface } from './look';

// joke-valentine-3d · Valentine's Day. Sunday evening, a cozy living room in
// pinks: lamp on, dusk in the window, chips on the coffee table. He's alone on
// the couch scrolling his phone (0-28). A heart-tipped arrow flies in (22) and
// THUNKs into the cushion beside him (30). He jumps (34), hearts pop all
// around him (36-54), he grins, drops the phone, springs up (62) and sprints
// for the front door (64), yanks it open (74) and he's gone. SLAM! (92). The
// arrow still wobbles in the empty couch. Card 120: a date is 4 points.

const SCROLL1 = 28;
const FLY0 = 22;
const THUNK = 30;
const STARTLE = 34;
const HEARTS = 36;
const UP = 62;
const RUN = 64;
const DOOR = 74;
const GONE = 88;
const SLAM = 92;
const CARD = 120;

const PINK = '#EE5982';
const SEAT = { x: -0.68, z: -0.4 };
const COUCH = { x: -0.3, z: -0.42 };
const WALL_X = 2.3;
const DOOR_Z = 0.15;
const STAND = { x: -0.62, z: 0.42 };
const HIT = v(0.08, 0.5, -0.4); // where the arrow's tip ends up, in the cushion
const FROM = v(3.6, 2.7, 2.4);

// ---------------------------------------------------------------- him
const knee: ArmPose = { at: [0.2, -0.2, 0.36], axis: [0, 0, 1], pole: [1, -0.4, 0], shape: 'open', palm: [0, -1, 0] };
const arL = armTrack([[0, knee], [STARTLE - 1, knee, 1], [STARTLE, ARM.panic, 2], [HEARTS + 6, ARM.hang, 6], [UP - 3, ARM.hang, 1], [UP, ARM.cheer, 2]]);
const arR = armTrack([[0, ARM.phone], [STARTLE - 1, ARM.phone, 1], [STARTLE, ARM.panic, 2], [HEARTS + 6, knee, 6], [UP - 3, knee, 1], [UP, ARM.cheer, 2]]);
const face = faceTimeline(
  [[0, 'focus'], [12, 'breath'], [20, 'focus'], [THUNK, 'pop'], [STARTLE + 2, 'panic'], [HEARTS + 2, 'wow'], [44, 'kiss'], [52, 'happy'], [56, 'cocky'], [UP, 'grin'], [RUN + 4, 'strain']],
  { blinks: [8, 18, 48, 70] },
);
const RUNW = { t0: RUN, t1: GONE, from: [STAND.x, STAND.z] as [number, number], to: [WALL_X + 1.15, DOOR_Z] as [number, number], step: 3, run: true, width: 0.12 };

const him = (t: number): BodySpec => {
  const fc = face(t);
  const sit = sitAt(SEAT.x, SEAT.z, 0, 0.45, 0, 0.5, 0.15);
  if (t < UP) {
    const hop = t >= STARTLE && t < STARTLE + 6 ? 0.14 * Math.sin(Math.PI * seg(t, STARTLE, STARTLE + 6)) : 0;
    const lookAt = E.inOut(seg(t, THUNK + 1, STARTLE + 3)) * (1 - E.inOut(seg(t, 54, 58)));
    const scroll = t < THUNK ? 1 : 0;
    fc.gaze = scroll ? [0.05, -0.55] : lookAt > 0.5 ? [0.6, -0.2] : t >= 56 ? [0, 0] : [0.2, 0.3];
    const slouch = 1 - E.inOut(seg(t, THUNK, STARTLE + 2));
    return bodyOf({
      pelvis: sit.pelvis.clone().add(v(0.03 * slouch, hop - 0.03 * slouch, 0.06 * slouch)),
      torso: [0.18 * scroll - 0.18 * slouch * 0 - 0.1 * (1 - slouch), 0.08 * slouch, 0.06 * slouch],
      armL: arL(t),
      armR: arR(t),
      feet: { L: { ...sit.feet.L, at: sit.feet.L.at.clone().add(v(0, hop * 0.5, 0)) }, R: { ...sit.feet.R, at: sit.feet.R.at.clone().add(v(0, hop * 0.5, 0)) } },
      head: [0.42 * scroll + 0.004 * Math.sin(t * 0.9) - 0.05 * lookAt, 0.6 * lookAt + (t >= 44 && t < 56 ? 0.12 * Math.sin((t - 44) * 0.4) : 0), (t >= 44 && t < 56 ? 0.14 : 0) - 0.04 * scroll],
      face: fc,
      shrug: t >= STARTLE && t < HEARTS + 4 ? 0.6 : 0.12,
    });
  }
  if (t >= GONE + 2) return bodyOf({ pelvis: v(60, pelvisY(1.0), 0), torso: [0, 0, 0], armL: ARM.hang, armR: ARM.hang, feet: stance(60, 0, 0, 0.17), face: fc });
  // up off the couch with a little jump, then the sprint out the door
  const w = walk(t, RUNW);
  const up = E.out(seg(t, UP, RUN + 1));
  const jump = 0.18 * Math.sin(Math.PI * seg(t, UP, RUN + 1));
  const standP = sit.pelvis.clone().lerp(v(STAND.x, pelvisY(1.0), STAND.z), up).add(v(0, jump, 0));
  const st = stance(STAND.x, STAND.z, 0.6, 0.17);
  const arms = swingArms(w.phase, w.speed, true);
  const k = seg(t, RUN, RUN + 3);
  fc.gaze = [0.2, 0];
  return bodyOf({
    pelvis: t < RUN ? standP : w.pelvis,
    torso: [t < RUN ? 0.1 : 0.38, t < RUN ? 0.6 * up : w.yaw, 0],
    armL: t < RUN ? ARM.cheer : blendArm(ARM.cheer, arms.L, k),
    armR: t < RUN ? ARM.cheer : blendArm(ARM.cheer, arms.R, k),
    feet:
      t < RUN
        ? { L: { ...sit.feet.L, at: sit.feet.L.at.clone().lerp(st.L.at, up).add(v(0, jump * 0.8, 0)) }, R: { ...sit.feet.R, at: sit.feet.R.at.clone().lerp(st.R.at, up).add(v(0, jump * 0.8, 0)) } }
        : w.feet,
    head: [-0.08, 0, 0],
    face: fc,
    shrug: 0.2,
  });
};

// ---------------------------------------------------------------- props: phone, arrow, hearts
const heartShape = () => {
  const s = new THREE.Shape();
  s.moveTo(0, -0.5);
  s.bezierCurveTo(-0.15, -0.35, -0.62, -0.08, -0.55, 0.22);
  s.bezierCurveTo(-0.5, 0.52, -0.12, 0.56, 0, 0.28);
  s.bezierCurveTo(0.12, 0.56, 0.5, 0.52, 0.55, 0.22);
  s.bezierCurveTo(0.62, -0.08, 0.15, -0.35, 0, -0.5);
  return s;
};
const heartGeo = () =>
  geo('vaHeart', () => {
    const g = new THREE.ExtrudeGeometry(heartShape(), { depth: 0.22, bevelEnabled: true, bevelThickness: 0.12, bevelSize: 0.1, bevelSegments: 5, curveSegments: 24 });
    g.center();
    return g;
  });
const heartMat = () => once('vaHeartMat', () => new THREE.MeshPhysicalMaterial({ color: PINK, roughness: 0.25, clearcoat: 1, clearcoatRoughness: 0.15, emissive: '#7A1030', emissiveIntensity: 0.25 }));

const arrowAt = (f: number) => {
  const k = seg(f, FLY0, THUNK);
  const tip = FROM.clone().lerp(HIT, k);
  tip.y += 0.5 * Math.sin(Math.PI * k) * (1 - k);
  const dir = HIT.clone().sub(FROM).normalize();
  return { tip, dir, flying: f >= FLY0 && f < THUNK, stuck: f >= THUNK };
};
const Arrow: React.FC<{ f: number }> = ({ f }) => {
  const a = arrowAt(f);
  if (!a.flying && !a.stuck) return null;
  const q = new THREE.Quaternion().setFromUnitVectors(v(1, 0, 0), a.dir);
  // the wobble once it sticks: a swing around the tip, dying away
  const wob = a.stuck ? 0.3 * Math.exp(-(f - THUNK) / 7) * Math.sin((f - THUNK) * 1.7) : 0;
  const side = new THREE.Vector3(0, 1, 0).cross(a.dir).normalize();
  const qw = new THREE.Quaternion().setFromAxisAngle(side, wob).multiply(q);
  return (
    <group position={a.tip} quaternion={qw}>
      {/* the shaft runs back along -x from the tip */}
      <mesh position={[-0.5, 0, 0]} rotation={[0, 0, Math.PI / 2]} material={plain('#C99A5E', { roughness: 0.6 })} castShadow geometry={geo('vaShaft', () => new THREE.CylinderGeometry(0.009, 0.009, 0.9, 10))} />
      <mesh position={[0.0, 0, 0]} rotation={[0, 0, -Math.PI / 2]} material={plain('#B8BEC8', { metalness: 0.9, roughness: 0.25 })} geometry={geo('vaTipCone', () => new THREE.ConeGeometry(0.022, 0.08, 12))} />
      <mesh position={[-0.06, 0, 0]} rotation={[0, Math.PI / 2, -Math.PI / 2]} scale={0.11} material={heartMat()} castShadow geometry={heartGeo()} />
      {[0, 1, 2].map((i) => (
        <mesh key={i} position={[-0.88, 0, 0]} rotation={[(i * Math.PI * 2) / 3, 0, 0]} material={plain('#FFB3C8', { roughness: 0.8, side: THREE.DoubleSide })} geometry={geo('vaFletch', () => {
          const s = new THREE.Shape();
          s.moveTo(-0.07, 0);
          s.lineTo(0.06, 0);
          s.lineTo(0.0, 0.045);
          s.lineTo(-0.1, 0.05);
          s.closePath();
          return new THREE.ShapeGeometry(s);
        })} />
      ))}
      {a.flying && <Cone from={[-0.9, 0, 0]} to={[-2.0, 0, 0]} r={0.06} r0={0.012} color="#FF8AB0" k={0.7} />}
    </group>
  );
};

const SPOTS: [number, number, number][] = [
  [-1.15, 1.6, -0.2], [-0.55, 1.85, -0.3], [0.05, 1.45, -0.2], [-1.45, 1.15, -0.1], [-0.05, 1.0, 0.1], [-0.85, 2.15, -0.4], [0.45, 1.9, -0.5],
];
const Hearts: React.FC<{ f: number }> = ({ f }) => (
  <>
    {SPOTS.map((p, i) => {
      const f0 = HEARTS + i * 3;
      if (f < f0) return null;
      const pop = E.back(seg(f, f0, f0 + 9)) * (1 + (i % 3) * 0.25);
      const off = seg(f, 58 + i * 2, 74 + i * 2);
      const s = 0.16 * pop * (1 - off);
      if (s < 0.002) return null;
      const bob = 0.03 * Math.sin(f * 0.25 + i);
      return (
        <group key={i} position={[p[0], p[1] + 0.1 * seg(f, f0, f0 + 9) + 0.5 * E.in(off) + bob, p[2]]} rotation={[0, 0.35 + 0.2 * Math.sin(f * 0.1 + i), (i % 2 ? 0.2 : -0.2) + 0.08 * Math.sin(f * 0.2 + i * 2)]} scale={s}>
          <mesh material={heartMat()} castShadow geometry={heartGeo()} />
        </group>
      );
    })}
  </>
);

const PhoneMesh: React.FC<{ lit: boolean }> = ({ lit }) => (
  <group>
    <Box s={[0.075, 0.15, 0.01]} c="#15151A" r={0.008} />
    <mesh position={[0, 0, 0.0055]} material={plain('#BFD4FF', { emissive: '#B9A7FF', emissiveIntensity: lit ? 1.3 : 0.1 })} geometry={geo('vaPhoneScreen', () => new THREE.PlaneGeometry(0.065, 0.135))} />
  </group>
);

const VaProps: React.FC<{ shot: Shot; pose: Pose; props: { f: number }; rig?: RigView; cast?: CastView[] }> = ({ props: { f }, rig }) => {
  const hr = rig?.sockets.R;
  return (
    <>
      <Arrow f={f} />
      <Hearts f={f} />
      {f < UP && hr && (
        <group position={hr.pos} quaternion={hr.q}>
          <group position={[0.02, -0.02, 0.02]} rotation={[0, 0, Math.PI / 2]}>
            <PhoneMesh lit />
          </group>
        </group>
      )}
      {/* he drops it on the couch on his way up */}
      {f >= UP && (
        <group position={[SEAT.x + 0.05, 0.485 + 0.18 * (1 - E.in(seg(f, UP, UP + 4))), SEAT.z + 0.05]} rotation={[-Math.PI / 2 + 0.6 * (1 - seg(f, UP, UP + 4)), 0, 0.5]}>
          <PhoneMesh lit={f < 110} />
        </group>
      )}
      {f >= HEARTS && f < 74 && <pointLight position={[-0.6, 1.6, 0.2]} color="#FF6F9C" intensity={3 * E.out(seg(f, HEARTS, HEARTS + 8)) * (1 - seg(f, 60, 74))} distance={3} decay={2} />}
    </>
  );
};

// ---------------------------------------------------------------- the room
const duskTex = () =>
  picture('va-dusk', 512, 512, (c, w, h, r) => {
    const g = c.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#3D3A8A');
    g.addColorStop(0.55, '#B56AA6');
    g.addColorStop(1, '#F6A47C');
    c.fillStyle = g;
    c.fillRect(0, 0, w, h);
    c.fillStyle = 'rgba(255,240,210,0.95)';
    c.beginPath();
    c.arc(w * 0.3, h * 0.25, 22, 0, Math.PI * 2);
    c.fill();
    for (let i = 0; i < 40; i++) {
      c.fillStyle = `rgba(255,255,255,${0.4 + r() * 0.5})`;
      c.fillRect(r() * w, r() * h * 0.4, 2, 2);
    }
    // rooftops and trees across the street
    c.fillStyle = '#2A1E40';
    for (let x = -20; x < w; x += 90 + r() * 60) {
      const bh = 90 + r() * 80;
      c.fillRect(x, h - bh, 80, bh);
      c.beginPath();
      c.moveTo(x - 8, h - bh);
      c.lineTo(x + 40, h - bh - 40);
      c.lineTo(x + 88, h - bh);
      c.fill();
      c.fillStyle = 'rgba(255,200,120,0.9)';
      c.fillRect(x + 20, h - bh + 30, 14, 16);
      c.fillStyle = '#2A1E40';
    }
  });
const frameTex = () =>
  picture('va-frame', 256, 200, (c, w, h) => {
    c.fillStyle = '#FFF3F6';
    c.fillRect(0, 0, w, h);
    c.fillStyle = PINK;
    c.beginPath();
    c.moveTo(w / 2, h * 0.78);
    c.bezierCurveTo(w * 0.2, h * 0.55, w * 0.22, h * 0.2, w / 2, h * 0.38);
    c.bezierCurveTo(w * 0.78, h * 0.2, w * 0.8, h * 0.55, w / 2, h * 0.78);
    c.fill();
  });

const Couch: React.FC = () => {
  const fab = once('vaFabric', () => new THREE.MeshPhysicalMaterial({ color: '#6F9FEA', roughness: 0.92, sheen: 1, sheenColor: new THREE.Color('#CFE0FF'), sheenRoughness: 0.5 }));
  const fab2 = once('vaFabric2', () => new THREE.MeshPhysicalMaterial({ color: '#8DB6F5', roughness: 0.9, sheen: 1, sheenColor: new THREE.Color('#E3EEFF'), sheenRoughness: 0.5 }));
  const cush = geo('vaCush', () => new RoundedBox(0.96, 0.16, 0.6, 0.06));
  return (
    <group position={[COUCH.x, 0, COUCH.z]}>
      <Box p={[0, 0.2, 0]} s={[2.1, 0.26, 0.76]} c="#5E8FE0" r={0.05} o={{ r: 0.9 }} />
      {[-1, 1].map((s) => (
        <mesh key={s} position={[s * 0.49, 0.405, 0.06]} geometry={cush} material={fab2} castShadow receiveShadow />
      ))}
      <mesh position={[0, 0.68, -0.31]} rotation={[-0.12, 0, 0]} geometry={geo('vaBack', () => new RoundedBox(2.0, 0.56, 0.2, 0.08))} material={fab} castShadow receiveShadow />
      {[-1, 1].map((s) => (
        <mesh key={s} position={[s * 1.0, 0.43, 0]} geometry={geo('vaArm', () => new RoundedBox(0.2, 0.46, 0.78, 0.08))} material={fab} castShadow receiveShadow />
      ))}
      {[[-0.95, -0.3], [0.95, -0.3], [-0.95, 0.3], [0.95, 0.3]].map(([x, z], i) => (
        <Cyl key={i} p={[x, 0.035, z]} r={0.03} r2={0.02} h={0.07} c="#7A4524" />
      ))}
      {/* throw pillows */}
      <mesh position={[-0.75, 0.62, -0.12]} rotation={[-0.3, 0.3, 0.15]} geometry={geo('vaPillow', () => new RoundedBox(0.36, 0.34, 0.12, 0.06))} material={plain('#FFB3C8', { roughness: 0.95 })} castShadow />
      <mesh position={[0.72, 0.62, -0.12]} rotation={[-0.3, -0.3, -0.12]} geometry={geo('vaPillow', () => new RoundedBox(0.36, 0.34, 0.12, 0.06))} material={plain('#F7E5EC', { roughness: 0.95 })} castShadow />
    </group>
  );
};
class RoundedBox extends THREE.BufferGeometry {
  constructor(w: number, h: number, d: number, r: number) {
    super();
    const g = new THREE.BoxGeometry(w, h, d, 6, 6, 6);
    const p = g.attributes.position as THREE.BufferAttribute;
    const hw = w / 2 - r;
    const hh = h / 2 - r;
    const hd = d / 2 - r;
    const t = new THREE.Vector3();
    for (let i = 0; i < p.count; i++) {
      t.set(p.getX(i), p.getY(i), p.getZ(i));
      const c = new THREE.Vector3(Math.max(-hw, Math.min(hw, t.x)), Math.max(-hh, Math.min(hh, t.y)), Math.max(-hd, Math.min(hd, t.z)));
      const n = t.clone().sub(c);
      if (n.lengthSq() > 1e-9) n.normalize().multiplyScalar(r);
      t.copy(c).add(n);
      p.setXYZ(i, t.x, t.y, t.z);
    }
    this.copy(g as unknown as THREE.BufferGeometry);
    this.attributes.position.needsUpdate = true;
    this.computeVertexNormals();
  }
}

const Set: React.FC<{ f: number }> = ({ f }) => {
  const floor = surface('vaFloor', planks({ hue: 28, light: 52, sat: 34, n: 8, seed: 5, gloss: 1 }), { roughness: 0.5, bumpScale: 0.4 });
  const wall = surface('vaWall', stucco('#E9AFC2', 21), { roughness: 0.95, bumpScale: 0.25 });
  const dusk = once('vaDusk', () => new THREE.MeshBasicMaterial({ map: duskTex() }));
  const frame = once('vaFrameMat', () => new THREE.MeshStandardMaterial({ map: frameTex(), roughness: 0.6 }));
  const open = f < DOOR ? 0 : f < SLAM - 4 ? 1.65 * E.out(seg(f, DOOR, DOOR + 5)) : 1.65 * (1 - E.in(seg(f, SLAM - 4, SLAM)));
  const bounce = f >= SLAM ? 0.04 * Math.exp(-(f - SLAM) / 4) * Math.sin((f - SLAM) * 2.2) : 0;
  const outside = open / 1.65;
  const flick = 0.9 + 0.1 * noise1(f * 0.5, 2);
  const r = rng(4);
  const bulbs = Array.from({ length: 16 }, (_, i) => ({ x: -2.0 + i * 0.25, y: 2.35 - 0.12 * Math.sin((Math.PI * (i % 8)) / 7), c: ['#FFD9A0', '#FF9FC0'][i % 2], ph: r() * 6 }));
  return (
    <>
      <color attach="background" args={['#1A0E1C']} />
      <hemisphereLight args={['#FFD6E4', '#5A2A3A', 0.55]} />
      {/* the floor lamp: the warm key light, with shadows */}
      <pointLight position={[-1.75, 1.55, -0.55]} color="#FFC98A" intensity={5.5} distance={0} decay={2} castShadow shadow-mapSize={[2048, 2048]} shadow-bias={-0.0008} shadow-normalBias={0.05} />
      {/* soft front fill, and the cool-pink dusk through the window */}
      <spotLight position={[0.6, 2.6, 3.2]} target-position={[-0.6, 0.8, -0.4]} angle={0.6} penumbra={0.9} color="#FFE8EE" intensity={16} distance={0} decay={2} castShadow shadow-mapSize={[2048, 2048]} shadow-bias={-0.0006} shadow-normalBias={0.05} />
      <directionalLight position={[1.4, 2.4, -4]} color="#C79BFF" intensity={0.8} />
      {/* evening light through the open door */}
      {outside > 0.01 && <spotLight position={[WALL_X + 1.4, 2.0, DOOR_Z]} target-position={[0.4, 0, DOOR_Z + 0.3]} angle={0.5} penumbra={0.6} color="#FFB27A" intensity={30 * outside} distance={0} decay={2} />}
      {/* floor, rug, walls */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} material={floor} receiveShadow geometry={geo('vaFloorGeo', () => metric(new THREE.PlaneGeometry(10, 10), 1.8))} />
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[-0.3, 0.006, 0.55]} scale={[1.6, 1, 0.75]} receiveShadow material={plain(PINK, { roughness: 1 })} geometry={geo('vaRug', () => new THREE.CircleGeometry(1, 48))} />
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[-0.3, 0.008, 0.55]} scale={[1.6, 1, 0.75]} material={plain('#FFB3C8', { roughness: 1 })} geometry={geo('vaRugRing', () => new THREE.RingGeometry(0.7, 0.78, 48))} />
      <mesh position={[0, 1.4, -1.1]} material={wall} receiveShadow geometry={geo('vaBackWall', () => metric(new THREE.PlaneGeometry(9, 2.8), 1.6))} />
      <mesh position={[-2.6, 1.4, 1.5]} rotation={[0, Math.PI / 2, 0]} material={wall} receiveShadow geometry={geo('vaLeft', () => metric(new THREE.PlaneGeometry(6, 2.8), 1.6))} />
      <mesh position={[0, 2.8, 1.5]} rotation={[Math.PI / 2, 0, 0]} material={plain('#F4E4EA', { roughness: 1 })} geometry={geo('vaCeil', () => new THREE.PlaneGeometry(9, 6))} />
      {/* baseboards */}
      <Box p={[0, 0.06, -1.09]} s={[9, 0.12, 0.02]} c="#FFF3F6" r={0.005} />
      {/* the right wall, with the front door */}
      <group>
        <mesh position={[WALL_X, 1.4, DOOR_Z - 0.46 - 1.5]} rotation={[0, -Math.PI / 2, 0]} material={wall} receiveShadow geometry={geo('vaR1', () => metric(new THREE.PlaneGeometry(3, 2.8), 1.6))} />
        <mesh position={[WALL_X, 1.4, DOOR_Z + 0.46 + 2.0]} rotation={[0, -Math.PI / 2, 0]} material={wall} receiveShadow geometry={geo('vaR2', () => metric(new THREE.PlaneGeometry(4, 2.8), 1.6))} />
        <mesh position={[WALL_X, 2.46, DOOR_Z]} rotation={[0, -Math.PI / 2, 0]} material={wall} geometry={geo('vaR3', () => metric(new THREE.PlaneGeometry(0.92, 0.68), 1.6))} />
        {[-1, 1].map((s) => (
          <Box key={s} p={[WALL_X - 0.02, 1.06, DOOR_Z + s * 0.48]} s={[0.08, 2.14, 0.06]} c="#FFF3F6" r={0.01} />
        ))}
        <Box p={[WALL_X - 0.02, 2.13, DOOR_Z]} s={[0.08, 0.07, 1.02]} c="#FFF3F6" r={0.01} />
        {/* the door, hinged at its back edge, swinging out */}
        <group position={[WALL_X, 0, DOOR_Z - 0.45]} rotation={[0, open + bounce, 0]}>
          <Box p={[-0.02, 1.06, 0.45]} s={[0.05, 2.1, 0.88]} c="#E9A06A" r={0.01} o={{ r: 0.5 }} />
          {[0.55, 1.5].map((y) => (
            <Box key={y} p={[-0.05, y, 0.45]} s={[0.02, y < 1 ? 0.75 : 0.85, 0.66]} c="#D98A54" r={0.01} />
          ))}
          <mesh position={[-0.07, 1.6, 0.45]} rotation={[0, -Math.PI / 2, 0]} scale={0.14} material={heartMat()} geometry={heartGeo()} />
          <mesh position={[-0.08, 1.0, 0.8]} material={plain('#FFD064', { metalness: 0.9, roughness: 0.3 })} geometry={geo('vaKnob', () => new THREE.SphereGeometry(0.035, 14, 10))} />
        </group>
        {/* the porch and the evening outside */}
        <mesh position={[WALL_X + 3.0, 1.6, DOOR_Z]} rotation={[0, -Math.PI / 2, 0]} material={dusk} geometry={geo('vaOutside', () => new THREE.PlaneGeometry(6, 4))} />
        <mesh position={[WALL_X + 1.5, 0.002, DOOR_Z]} rotation={[-Math.PI / 2, 0, 0]} material={plain('#6A4A5A', { roughness: 0.8 })} geometry={geo('vaPorch', () => new THREE.PlaneGeometry(3, 3))} />
      </group>
      {/* the window behind the couch, with curtains */}
      <group position={[1.35, 1.5, -1.08]}>
        <Box s={[0.95, 1.15, 0.05]} c="#FFF3F6" r={0.01} />
        <mesh position={[0, 0, 0.03]} material={dusk} geometry={geo('vaWin', () => new THREE.PlaneGeometry(0.85, 1.05))} />
        <Box p={[0, 0, 0.04]} s={[0.03, 1.05, 0.01]} c="#FFF3F6" r={0.003} />
        <Box p={[0, 0, 0.04]} s={[0.85, 0.03, 0.01]} c="#FFF3F6" r={0.003} />
        {[-1, 1].map((s) => (
          <mesh key={s} position={[s * 0.6, -0.05, 0.06]} scale={[1, 1, 0.35]} material={plain('#D94F78', { roughness: 0.95 })} castShadow geometry={geo('vaCurtain', () => {
            const g = new THREE.CylinderGeometry(0.12, 0.16, 1.4, 16, 1, true);
            return g;
          })} />
        ))}
        <Halo p={[0, 0, 0.3]} s={1.6} c="#C99BFF" i={0.25} id="vaWinGlow" />
      </group>
      {/* the heart picture over the couch and a string of bulbs */}
      <group position={[-0.55, 1.6, -1.07]}>
        <Box s={[0.6, 0.48, 0.04]} c="#FFFFFF" r={0.01} />
        <mesh position={[0, 0, 0.025]} material={frame} geometry={geo('vaFrameGeo', () => new THREE.PlaneGeometry(0.5, 0.38))} />
      </group>
      {bulbs.map((b, i) => (
        <group key={i} position={[b.x, b.y, -1.04]}>
          <mesh material={plain('#000', { emissive: b.c, emissiveIntensity: 2.2 + 0.6 * Math.sin(f * 0.15 + b.ph) })} geometry={geo('vaBulb', () => new THREE.SphereGeometry(0.025, 10, 8))} />
          {i % 3 === 0 && <Halo p={[0, 0, 0.04]} s={0.3} c={b.c} i={0.5} id={`vaBulbH${i % 2}`} />}
        </group>
      ))}
      {/* the floor lamp */}
      <group position={[-1.75, 0, -0.55]}>
        <Cyl p={[0, 0.02, 0]} r={0.16} h={0.04} c="#3A3A44" o={{ m: 0.7, r: 0.3 }} />
        <Cyl p={[0, 0.8, 0]} r={0.015} h={1.5} c="#C8A050" o={{ m: 0.9, r: 0.25 }} />
        <mesh position={[0, 1.6, 0]} material={plain('#FFE3B0', { emissive: '#FFC27A', emissiveIntensity: 0.9 * flick, side: THREE.DoubleSide, roughness: 0.9 })} geometry={geo('vaShade', () => new THREE.CylinderGeometry(0.15, 0.24, 0.3, 24, 1, true))} />
        <Halo p={[0, 1.55, 0.1]} s={1.1} c="#FFC27A" i={0.5 * flick} id="vaLampGlow" />
      </group>
      {/* a plant in the corner */}
      <group position={[1.95, 0, -0.75]}>
        <Cyl p={[0, 0.18, 0]} r={0.16} r2={0.12} h={0.36} c="#E9E2D6" />
        {Array.from({ length: 9 }, (_, i) => {
          const a = (i / 9) * Math.PI * 2;
          return <mesh key={i} position={[Math.sin(a) * 0.12, 0.62, Math.cos(a) * 0.12]} rotation={[Math.cos(a) * 0.5, 0, -Math.sin(a) * 0.5]} scale={[0.7, 1, 0.25]} material={plain('#3E8A55', { roughness: 0.7 })} castShadow geometry={geo('vaLeaf', () => new THREE.SphereGeometry(0.14, 10, 8))} />;
        })}
      </group>
      <Couch />
      {/* the coffee table: chips, a remote, a candle */}
      <group position={[-0.3, 0, 1.15]}>
        <Box p={[0, 0.4, 0]} s={[1.0, 0.05, 0.5]} c="#7A4524" r={0.015} o={{ r: 0.45 }} />
        {[[-0.44, -0.2], [0.44, -0.2], [-0.44, 0.2], [0.44, 0.2]].map(([x, z], i) => (
          <Cyl key={i} p={[x, 0.19, z]} r={0.022} h={0.38} c="#5A3418" />
        ))}
        <group position={[-0.22, 0.43, 0.02]}>
          <mesh material={plain('#FFFFFF', { roughness: 0.4 })} geometry={geo('vaBowl', () => new THREE.SphereGeometry(0.12, 20, 10, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2))} rotation={[Math.PI, 0, 0]} position={[0, 0.1, 0]} />
          {Array.from({ length: 9 }, (_, i) => (
            <mesh key={i} position={[Math.sin(i * 2.1) * 0.06, 0.09 + (i % 3) * 0.01, Math.cos(i * 2.1) * 0.06]} rotation={[i, i * 0.7, 0]} material={plain('#F2B33D', { roughness: 0.6 })} geometry={geo('vaChip', () => new THREE.CircleGeometry(0.035, 3))} />
          ))}
        </group>
        <Box p={[0.12, 0.44, 0.06]} s={[0.05, 0.02, 0.18]} c="#1A1A22" r={0.008} rot={[0, 0.4, 0]} />
        <group position={[0.32, 0.43, -0.08]}>
          <Cyl p={[0, 0.05, 0]} r={0.035} h={0.1} c="#FFF3F6" />
          <mesh position={[0, 0.125, 0]} scale={[1, 1.6 + 0.2 * Math.sin(f * 0.9), 1]} material={plain('#000', { emissive: '#FFB347', emissiveIntensity: 3 })} geometry={geo('vaFlame', () => new THREE.SphereGeometry(0.012, 8, 6))} />
          <Halo p={[0, 0.13, 0]} s={0.3} c="#FFB347" i={0.8 * flick} id="vaCandle" />
          <pointLight position={[0, 0.2, 0]} color="#FFB347" intensity={0.6 * flick} distance={1.5} decay={2} />
        </group>
      </group>
      {/* a little sign by the door */}
      <Sign p={[WALL_X - 0.02, 1.55, DOOR_Z - 0.95]} rot={[0, -Math.PI / 2, 0]} w={0.5} h={0.26} text="SUN|FEB 14" bg="#FFF3F6" fg={PINK} depth={0.02} />
    </>
  );
};

export const valentine: ClipDef<{ f: number }> = {
  id: 'joke-valentine-3d',
  set: 'custom',
  Set,
  envAt: [-0.3, 1.2, 0.4],
  remap: makeRemap(),
  character: 'blender',
  skirtStiff: 0.6,
  camera: camDef(
    {
      az: [[0, 14], [SCROLL1 - 8, 18], [FLY0 + 2, 24], [THUNK, 20], [STARTLE, 16], [58, 10], [UP, 12], [RUN + 2, -2], [DOOR, -22], [SLAM, -34], [104, -32], [CARD, -14], [165, -10]],
      y: [[0, 1.25], [FLY0, 1.4], [THUNK, 1.35], [STARTLE + 2, 1.3], [58, 1.35], [UP, 1.45], [DOOR, 1.5], [SLAM, 1.45], [CARD, 1.5], [165, 1.5]],
      dist: [[0, 2.5], [SCROLL1 - 8, 2.6], [FLY0 + 2, 4.0], [THUNK, 4.0], [STARTLE + 4, 3.6], [HEARTS + 6, 3.4], [58, 3.2], [UP, 3.5], [RUN + 4, 4.2], [DOOR, 4.6], [SLAM, 4.0], [104, 4.1], [CARD, 4.8], [165, 5.0]],
      ty: [[0, 0.85], [FLY0, 0.9], [THUNK, 0.85], [STARTLE + 4, 0.95], [HEARTS + 6, 1.25], [58, 1.15], [UP, 1.1], [DOOR, 1.1], [SLAM, 1.1], [CARD, 1.0], [165, 1.0]],
      tx: [[0, -0.62], [SCROLL1 - 8, -0.55], [FLY0 + 2, -0.28], [THUNK, -0.3], [STARTLE + 4, -0.38], [HEARTS + 6, -0.45], [58, -0.45], [UP, -0.4], [RUN + 4, 0.3], [DOOR, 1.1], [GONE, 1.6], [SLAM, 1.7], [104, 1.6], [CARD, 0.4], [165, 0.3]],
      tz: [[0, -0.25], [THUNK, -0.25], [UP, -0.1], [DOOR, 0.05], [SLAM, 0.1], [CARD, -0.1], [165, -0.1]],
      fov: [[0, 40], [165, 40]],
    },
    [[THUNK, 0.45], [STARTLE, 0.2], [SLAM, 0.7]],
    [THUNK, SLAM],
  ),
  state: ({ t, f }: Shot) => ({ body: him(t), props: { f } }),
  Props: VaProps,
  words: [
    { f: 3, text: 'scroll... scroll...', x: 560, y: 560, size: 70, rot: -4, color: '#FFE3EC', dur: 20 },
    { f: THUNK, text: 'THUNK!', x: 760, y: 1240, size: 140, rot: 8, color: '#FF9FC0', dur: 14 },
    { f: STARTLE + 1, text: '!!!', x: 260, y: 820, size: 150, rot: -8, dur: 10 },
    { f: 52, text: "wait... it's a SUNDAY", x: 540, y: 520, size: 74, rot: -4, color: '#FFD6E2', dur: 12 },
    { f: RUN, text: 'BRB', x: 700, y: 760, size: 130, rot: 6, color: '#FFD064', dur: 12 },
    { f: SLAM, text: 'SLAM!', x: 700, y: 980, size: 150, rot: -6, color: '#FFD064', dur: 18 },
  ],
  shorts: true,
  cardLift: 0.12,
  card: { kind: 'ribbon', title: "HAPPY VALENTINE'S DAY", start: CARD, pts: '4', unit: 'PTS', caption: "IT'S SUNDAY. A DATE IS 4.", color: PINK, dark: '#A83560', light: '#FFD6E2' },
  fx: fxHits([[THUNK, 0.4], [SLAM, 0.5]], { bloom: 0.7 }),
};
