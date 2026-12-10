import React, { useMemo } from 'react';
import * as THREE from 'three';
import { RigView, Socket } from '../blender/rig';
import { clamp, seg } from '../kit/math';
import { ArmPose, v } from '../kit/moves';
import { BodySpec, faceTimeline, makeRemap } from '../kit/rig';
import { CastView, ClipDef, Shot } from '../kit/stage';
import { ARM, Box, Cyl, Sign, bodyOf, camDef, fxHits, mat, swingArms, walk } from './kit';
import { wallWithHoles } from '../kit/build';
import { Cone, FONTS, Halo, Puff, Puffs, Slab, WetGround, brick, geo, glow, metric, neonTex, once, picture, plain, slabs, surface } from './look';
import { OnHead, Shades } from './wear';

// joke-partners-3d · Partners in Crime. Night outside the 24/7 gym: the
// doors slide open (2), the alarm light starts spinning (WEE-OOO 4) and two
// Flexanders in shades stroll out side by side in slow motion (8-118, a step
// every 12), each with a duffel bag of points; coins spill out every 8
// frames (40-96). Card at 120.

const DOORS = 2;
const CARD = 120;
const DOOR_Z = -2.2;
const COINS = [40, 48, 56, 64, 72, 80, 88, 96];

const walker = (x: number, side: 1 | -1, delay: number) => {
  const W = { t0: 8 + delay, t1: 118, from: [x, DOOR_Z - 0.4] as [number, number], to: [x, 1.1] as [number, number], step: 12, lift: 0.08 };
  const face = faceTimeline([[0, 'cocky'], [60, 'smile'], [80, 'cocky']], { blinks: [30 + delay * 3, 96] });
  const body = (t: number): BodySpec => {
    const w = walk(t, W);
    const arms = swingArms(w.phase, w.speed);
    // the outer hand carries the bag (a heavy, slow swing)
    const carry: ArmPose = { ...ARM.carry, at: [0.36, -0.29, 0.08 + 0.04 * Math.cos(Math.PI * w.phase) * w.speed] };
    const sway = 0.05 * Math.sin(Math.PI * w.phase) * w.speed;
    return bodyOf({
      pelvis: w.pelvis,
      torso: [-0.05, w.yaw + sway, -0.05 * side],
      armL: side > 0 ? carry : arms.L,
      armR: side < 0 ? carry : arms.R,
      feet: w.feet,
      head: [-0.06, -sway - 0.08 * side, 0.05 * side],
      face: face(t),
      shrug: 0.16,
    });
  };
  /** where his bag is at frame f (for a coin that leaves it then) */
  const bagAt = (f: number) => {
    const g = walk(f, W).pelvis;
    return v(g.x + side * 0.37, 0.5, g.z + 0.04);
  };
  return { body, bagAt };
};
const right = walker(0.46, 1, 0); // the main rig (his left hand, the outer one, holds the bag)
const left = walker(-0.46, -1, 2);
const WALKERS = [right, left];

// ---------------------------------------------------------------- props
const Bag: React.FC<{ hand: Socket; f: number; seed: number; side: number }> = ({ hand, f, seed, side }) => {
  const sw = Math.sin(f * 0.16 + seed) * 0.06;
  // carried by its straps, the long side (with PTS on it) turned out to the camera
  return (
    <group position={hand.pos} rotation={[0, 0, sw]}>
      <group position={[side * 0.1, -0.24, 0.02]}>
        <Box s={[0.5, 0.26, 0.24]} c="#24305A" r={0.07} o={{ r: 0.75 }} />
        <Box p={[0, 0.13, 0]} s={[0.4, 0.025, 0.03]} c="#C9A24A" r={0.008} o={{ m: 0.7, r: 0.3 }} />
        <Sign p={[0, -0.01, 0.123]} w={0.3} h={0.14} text="PTS" bg="#FFD064" fg="#341720" depth={0} radius={30} />
      </group>
      <Cyl p={[side * 0.02, -0.06, 0.02]} r={0.01} h={0.18} c="#24305A" rot={[0, 0, side * 0.5]} />
      <Cyl p={[side * 0.17, -0.06, 0.02]} r={0.01} h={0.18} c="#24305A" rot={[0, 0, -side * 0.5]} />
    </group>
  );
};
/** A coin hopping out of a bag at f0, then bouncing and rolling to a stop. */
const coinAt = (from: THREE.Vector3, f: number, f0: number, i: number) => {
  const a = (f - f0) / 30;
  const vy = 1.9;
  const T = (vy + Math.sqrt(vy * vy + 2 * 9.8 * from.y)) / 9.8;
  const fly = Math.min(a, T);
  const y = a < T ? from.y + vy * a - 4.9 * a * a : 0.012 + 0.08 * Math.abs(Math.sin((a - T) * 11)) * Math.exp(-(a - T) * 6);
  const dx = (i % 2 ? 1 : -1) * (0.25 + 0.1 * (i % 3));
  return { pos: v(from.x + dx * fly, Math.max(0.012, y), from.z + 0.5 * fly + 0.2 * Math.max(0, a - T) * Math.exp(-(a - T) * 2)), spin: a * 25, landed: a >= T + 0.5 };
};

type Props = { f: number };
const PartnersProps: React.FC<{ shot: Shot; props: Props; rig?: RigView; cast?: CastView[] }> = ({ props: { f }, rig, cast }) => {
  const heads = [rig?.head, cast?.[0]?.rig?.head];
  const bags = [rig?.sockets.L, cast?.[0]?.rig?.sockets.R];
  // the alarm: a red beacon over the doors, its beam sweeping round
  const ang = f * 0.42;
  const on = f >= 4;
  return (
    <>
      {heads.map((h, i) => (
        <OnHead key={i} head={h} at={[0, 0.043, 0.117]}>
          <Shades />
        </OnHead>
      ))}
      {bags.map((b, i) => b && <Bag key={i} hand={b} f={f} seed={i * 2} side={i === 0 ? 1 : -1} />)}
      {COINS.map((c, k) => {
        if (f < c) return null;
        const co = coinAt(WALKERS[k % 2].bagAt(c), f, c, k);
        return <Cyl key={c} p={[co.pos.x, co.pos.y, co.pos.z]} r={0.05} h={0.012} c="#F5C84A" rot={co.landed ? [0, 0, 0] : [co.spin, 0, co.spin * 0.5]} o={{ m: 0.9, r: 0.25, e: '#8A5A08', ei: 0.3 }} />;
      })}
      <mesh position={[0, 2.66, DOOR_Z + 0.44]} material={mat('#FF3040', { e: '#FF1020', ei: on ? 3.5 + Math.sin(ang * 2) : 0.2, r: 0.3 })}>
        <sphereGeometry args={[0.11, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2]} />
      </mesh>
      <spotLight position={[0, 2.55, DOOR_Z + 0.42]} target-position={[Math.sin(ang) * 4, 0.4, DOOR_Z + 0.42 + Math.cos(ang) * 4]} angle={0.42} penumbra={0.5} color="#FF2030" intensity={on ? 40 : 0} distance={10} decay={1.6} />
      {on && Math.cos(ang) > -0.2 && <Cone from={[0, 2.52, DOOR_Z + 0.44]} to={[Math.sin(ang) * 2.6, 0.9, DOOR_Z + 0.44 + Math.max(0.3, Math.cos(ang)) * 2.6]} r={0.9} r0={0.06} color="#FF2A3A" k={0.22} />}
      <Halo p={[0, 2.56, DOOR_Z + 0.5]} s={0.7} c="#FF2030" i={on ? 0.6 + 0.4 * Math.max(0, Math.cos(ang)) : 0} id="beacon" />
    </>
  );
};

// ---------------------------------------------------------------- the set: the 24/7 gym at night, police on the way
const FACE_Z = DOOR_Z + 0.32; // the brick front; the doors sit back in the opening
const INSIDE = { x0: -3.2, x1: 3.2, z0: DOOR_Z - 6.2, z1: DOOR_Z - 0.05, h: 3.3 };
/** red and blue, from police cars arriving off to the right */
export const siren = (f: number) => {
  const p = (f % 16) / 16;
  const pulse = (c: number) => Math.pow(Math.max(0, Math.sin(Math.PI * clamp((p - c) / 0.4))), 0.6);
  const on = clamp((f - 6) / 10);
  return { red: pulse(0) * on, blue: pulse(0.5) * on };
};

const wallSign = () =>
  picture('noDaysOff', 1024, 256, (c, w, h) => {
    c.fillStyle = '#4B2A8C';
    c.fillRect(0, 0, w, h);
    c.font = `150px ${FONTS.title}`;
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillStyle = '#FFFFFF';
    c.fillText('NO DAYS OFF', w / 2, h / 2 + 8);
  });
const poster = () =>
  picture('gymPoster', 256, 384, (c, w, h) => {
    const g = c.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#FF5CA8');
    g.addColorStop(1, '#6A3AE0');
    c.fillStyle = g;
    c.fillRect(0, 0, w, h);
    c.fillStyle = '#FFFFFF';
    c.font = `64px ${FONTS.title}`;
    c.textAlign = 'center';
    c.fillText('OPEN', w / 2, 120);
    c.fillText('24/7', w / 2, 200);
    c.font = `34px ${FONTS.title}`;
    c.fillText('NO EXCUSES', w / 2, 300);
  });

const Gym: React.FC<{ f: number }> = ({ f }) => {
  const open = seg(f, DOORS, DOORS + 10);
  const brickDark = surface('brickDark', brick({ h: 12, s: 34, l: 24, mortar: '#4A4644', seed: 14, soot: 0.25 }), { bumpScale: 1.5 });
  const steel = plain('#2A2C34', { metalness: 0.85, roughness: 0.35 });
  const alu = plain('#B9BEC8', { metalness: 1, roughness: 0.28 });
  const glass = once('doorGlass', () => new THREE.MeshStandardMaterial({ color: '#C8E4FF', transparent: true, opacity: 0.16, roughness: 0.02, metalness: 0.1, envMapIntensity: 3, depthWrite: false }));
  const rubber = surface('gymRubber', slabs({ base: '#2A2A30', seed: 17 }), { bumpScale: 0.5, color: '#9A9AA8' });
  const inWall = once('gymWall', () => new THREE.MeshStandardMaterial({ color: '#D9DCE6', roughness: 0.8, emissive: '#B8C4E0', emissiveIntensity: 0.55, side: THREE.BackSide }));
  const panel = glow('#E8F2FF', 5);
  const facadeGeo = useMemo(() => {
    const holes = [{ c: 0, w: 1.34, y0: 0, y1: 2.55 }, { c: -1.55, w: 1.3, y0: 0.55, y1: 2.35 }, { c: 1.55, w: 1.3, y0: 0.55, y1: 2.35 }];
    const g = wallWithHoles(-5, 5, 0, 5.6, holes, 0.36);
    g.translate(0, 0, FACE_Z - 0.36);
    return metric(g, 1.7);
  }, []);
  const neon = once('neonGym', () => new THREE.MeshBasicMaterial({ map: neonTex('24/7 GYM', '#FF4FA8', { w: 1024, h: 300 }), color: new THREE.Color(2.6, 2.4, 2.5), transparent: true, depthWrite: false }));
  const neonOpen = once('neonOpen', () => new THREE.MeshBasicMaterial({ map: neonTex('OPEN', '#45D4FF', { w: 512, h: 220, font: 'title' }), color: new THREE.Color(2.6, 2.6, 2.6), transparent: true, depthWrite: false }));
  const buzz = 0.85 + 0.15 * Math.sin(f * 2.3) * Math.sin(f * 0.7);
  return (
    <group>
      {/* the brick front with the doorway and two windows */}
      <mesh geometry={facadeGeo} material={brickDark} castShadow receiveShadow />
      <Slab p={[0, 2.6, FACE_Z + 0.02]} s={[1.6, 0.12, 0.08]} m={steel} />
      {[-1.55, 1.55].map((x) => (
        <group key={x}>
          <Slab p={[x, 0.5, FACE_Z - 0.05]} s={[1.42, 0.1, 0.36]} m={steel} />
          <Slab p={[x, 2.4, FACE_Z - 0.02]} s={[1.4, 0.1, 0.1]} m={steel} />
          {[-0.63, 0.63].map((dx) => (
            <Slab key={dx} p={[x + dx, 1.45, FACE_Z - 0.2]} s={[0.05, 1.8, 0.06]} m={alu} />
          ))}
          <mesh position={[x, 1.45, FACE_Z - 0.2]} material={glass} renderOrder={3}>
            <planeGeometry args={[1.26, 1.8]} />
          </mesh>
        </group>
      ))}
      {/* the doors slide apart */}
      {[-1, 1].map((sd) => (
        <group key={sd} position={[sd * (0.31 + 0.6 * open), 1.24, DOOR_Z + 0.02]}>
          <mesh material={glass} renderOrder={3}>
            <planeGeometry args={[0.6, 2.42]} />
          </mesh>
          {[-0.29, 0.29].map((dx) => (
            <Slab key={dx} p={[dx, 0, 0]} s={[0.035, 2.46, 0.05]} m={alu} rot={[0, 0, 0]} />
          ))}
          {[-1.21, 1.21].map((dy) => (
            <Slab key={dy} p={[0, dy, 0]} s={[0.6, 0.05, 0.05]} m={alu} rot={[0, 0, 0]} />
          ))}
          <Slab p={[-sd * 0.22, 0, 0.04]} s={[0.025, 0.5, 0.03]} m={alu} rot={[0, 0, 0]} />
        </group>
      ))}
      {/* the neon sign, its glow on the bricks */}
      <Slab p={[0, 3.2, FACE_Z + 0.04]} s={[2.0, 0.66, 0.06]} m={plain('#16121E', { roughness: 0.6 })} />
      <mesh position={[0, 3.2, FACE_Z + 0.08]} material={neon}>
        <planeGeometry args={[1.95, 0.57]} />
      </mesh>
      <Halo p={[0, 3.2, FACE_Z + 0.25]} s={2.6} c="#FF3C9C" i={0.32 * buzz} id="neonGlow" />
      <pointLight position={[0, 3.2, FACE_Z + 0.5]} color="#FF4FA8" intensity={3.2 * buzz} distance={4.5} decay={2} />
      {/* OPEN in the left window, a poster in the right one */}
      <mesh position={[-1.55, 1.9, FACE_Z - 0.24]} material={neonOpen}>
        <planeGeometry args={[0.8, 0.34]} />
      </mesh>
      <mesh position={[1.55, 1.35, FACE_Z - 0.24]} material={once('poster', () => new THREE.MeshStandardMaterial({ map: poster(), roughness: 0.6, emissive: '#FFFFFF', emissiveMap: poster(), emissiveIntensity: 0.35 }))}>
        <planeGeometry args={[0.5, 0.75]} />
      </mesh>
      {/* inside: rubber floor, bright panels, mirrors, kit */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.002, (INSIDE.z0 + INSIDE.z1) / 2]} geometry={geo('gymFloor', () => metric(new THREE.PlaneGeometry(INSIDE.x1 - INSIDE.x0, INSIDE.z1 - INSIDE.z0), 2.4))} material={rubber} receiveShadow />
      <mesh position={[0, INSIDE.h / 2, (INSIDE.z0 + INSIDE.z1) / 2]} material={inWall}>
        <boxGeometry args={[INSIDE.x1 - INSIDE.x0, INSIDE.h, INSIDE.z1 - INSIDE.z0]} />
      </mesh>
      {[-1.8, -3.4, -5.0].map((dz) =>
        [-1.4, 1.4].map((x) => (
          <mesh key={`${dz}${x}`} position={[x, INSIDE.h - 0.01, DOOR_Z + dz]} rotation={[Math.PI / 2, 0, 0]} material={panel}>
            <planeGeometry args={[1.2, 0.5]} />
          </mesh>
        )),
      )}
      <mesh position={[0, 2.35, INSIDE.z0 + 0.02]} material={once('noDaysOff', () => new THREE.MeshBasicMaterial({ map: wallSign(), color: new THREE.Color(1.3, 1.3, 1.3) }))}>
        <planeGeometry args={[3.6, 0.9]} />
      </mesh>
      <mesh position={[0, 1.05, INSIDE.z0 + 0.03]} material={plain('#5A6478', { metalness: 1, roughness: 0.08, envMapIntensity: 1.5 })}>
        <planeGeometry args={[5.2, 1.5]} />
      </mesh>
      {/* a dumbbell rack on the left, a squat rack on the right, a bench in the middle */}
      <group position={[-2.6, 0, DOOR_Z - 3.2]}>
        <Slab p={[0, 0.45, 0]} s={[0.5, 0.06, 2.4]} m={steel} rot={[0, 0, 0]} />
        <Slab p={[0, 0.85, 0]} s={[0.5, 0.06, 2.4]} m={steel} rot={[0, 0, 0]} />
        {Array.from({ length: 10 }, (_, i) => (
          <group key={i} position={[0, i % 2 ? 0.92 : 0.52, -1.05 + Math.floor(i / 2) * 0.5]}>
            {[-0.14, 0.14].map((dx) => (
              <mesh key={dx} position={[dx, 0, 0]} rotation={[0, 0, Math.PI / 2]} material={plain('#1A1A20', { roughness: 0.6 })}>
                <cylinderGeometry args={[0.075, 0.075, 0.08, 14]} />
              </mesh>
            ))}
          </group>
        ))}
      </group>
      <group position={[2.4, 0, DOOR_Z - 4.2]}>
        {[[-0.5, -0.5], [0.5, -0.5], [-0.5, 0.5], [0.5, 0.5]].map(([x, z], i) => (
          <Slab key={i} p={[x, 1.2, z]} s={[0.08, 2.4, 0.08]} m={steel} rot={[0, 0, 0]} />
        ))}
        <mesh position={[0, 1.45, 0.5]} rotation={[0, 0, Math.PI / 2]} material={alu}>
          <cylinderGeometry args={[0.016, 0.016, 1.8, 10]} />
        </mesh>
        {[-0.82, 0.82].map((x) => (
          <mesh key={x} position={[x, 1.45, 0.5]} rotation={[0, 0, Math.PI / 2]} material={plain('#2A2A32', { roughness: 0.5 })}>
            <cylinderGeometry args={[0.22, 0.22, 0.06, 26]} />
          </mesh>
        ))}
      </group>
      <Slab p={[0.2, 0.45, DOOR_Z - 3.0]} s={[0.32, 0.08, 1.2]} m={plain('#5A2FA8', { roughness: 0.6 })} rot={[0, 0, 0]} />
      <Slab p={[0.2, 0.22, DOOR_Z - 3.0]} s={[0.08, 0.44, 0.9]} m={steel} rot={[0, 0, 0]} />
    </group>
  );
};

const StreetBits: React.FC<{ f: number }> = ({ f }) => {
  const can = plain('#4A4E58', { metalness: 0.7, roughness: 0.45 });
  // steam rising out of a grate, a puff every 7 frames
  const puffs: Puff[] = useMemo(() => Array.from({ length: 26 }, (_, k) => ({ at: new THREE.Vector3(1.25 + 0.1 * Math.sin(k * 1.7), 0.03, -0.55 + 0.08 * Math.cos(k * 2.3)), f0: -60 + k * 9, dir: new THREE.Vector3(0.05, 0.25, 0.02), life: 80, size: 0.32, grow: 2.6, alpha: 0.2, n: 5, rise: 0.55, seed: 300 + k })), []);
  return (
    <>
      {/* a bin by the left window, a grate breathing steam */}
      <group position={[-1.0, 0, FACE_Z + 0.35]}>
        <mesh position={[0, 0.42, 0]} material={can} castShadow receiveShadow>
          <cylinderGeometry args={[0.24, 0.21, 0.84, 24, 1, true]} />
        </mesh>
        <mesh position={[0, 0.86, 0]} material={can} castShadow>
          <cylinderGeometry args={[0.26, 0.26, 0.05, 24]} />
        </mesh>
      </group>
      <Slab p={[1.25, 0.004, -0.55]} s={[0.7, 0.01, 0.45]} m={plain('#14141A', { metalness: 0.8, roughness: 0.5 })} shadow={false} />
      <Puffs f={f} puffs={puffs} tint={[0.75, 0.75, 0.85]} />
    </>
  );
};

const Set: React.FC<{ f: number }> = ({ f }) => {
  const s = siren(f);
  const wet = slabs({ base: '#5E5C62', seed: 19, wet: true });
  return (
    <>
      <color attach="background" args={['#06060C']} />
      <fogExp2 attach="fog" args={['#0C0E1E', 0.045]} />
      {/* ---- light: the gym blazes out of the doorway behind them; police lights from the right; a sodium lamp from the left */}
      <spotLight position={[0, 2.95, DOOR_Z - 3.6]} target-position={[0, 0, DOOR_Z + 4]} angle={0.62} penumbra={0.55} color="#EAF2FF" intensity={70} distance={0} decay={2} castShadow shadow-mapSize={[2048, 2048]} shadow-bias={-0.0006} shadow-radius={3} />
      <pointLight position={[3.0, 1.4, 3.4]} color="#FF1A30" intensity={16 * s.red} distance={0} decay={2} />
      <pointLight position={[2.6, 1.5, 3.9]} color="#2050FF" intensity={20 * s.blue} distance={0} decay={2} />
      <pointLight position={[-2.8, 3.4, 1.9]} color="#FFAA55" intensity={9} distance={0} decay={2} />
      <hemisphereLight args={['#2A3366', '#0A0810', 0.4]} />
      <directionalLight position={[-3, 6, -6]} color="#8090D0" intensity={0.5} />
      <Gym f={f} />
      <WetGround maps={wet} tile={2.4} y={0} size={[20, 14]} at={[0, 4.4]} strength={1.1} bumpScale={0.6} color="#B8B8C8" res={0.5} ripple={0.01} />
      <StreetBits f={f} />
    </>
  );
};

export const partners: ClipDef<Props> = {
  id: 'joke-partners-3d',
  set: 'custom',
  Set,
  envAt: [0, 1.4, 1.0],
  remap: makeRemap(),
  character: 'blender',
  cast: [({ t }) => left.body(t)],
  camera: camDef(
    {
      az: [[0, 10], [60, 0], [118, -10], [165, -12]],
      y: [[0, 0.65], [118, 0.55], [165, 0.6]],
      dist: [[0, 4.8], [60, 4.6], [118, 4.4], [165, 4.8]],
      ty: [[0, 1.35], [118, 1.3], [165, 1.3]],
      tz: [[0, DOOR_Z - 0.3], [118, 1.0], [165, 1.1]],
      fov: [[0, 40], [165, 40]],
    },
    [[DOORS, 0.2]],
  ),
  state: ({ t, f }: Shot) => ({ body: right.body(t), props: { f } }),
  Props: PartnersProps,
  words: [
    { f: 4, text: 'WEE-OOO!', x: 540, y: 620, size: 120, rot: -4, color: '#FF6B7A' },
    { f: 14, text: 'SLO-MO', x: 540, y: 2080, size: 110, rot: 0, color: '#FFD064', dur: 100 },
  ],
  shorts: true,
  cardLift: 0.12,
  card: { kind: 'ribbon', title: 'PARTNERS IN CRIME', start: CARD, pts: '2', unit: 'WITNESSES', caption: 'THEY VOUCH FOR EACH OTHER', color: '#B45AC8', dark: '#7A3590', light: '#F1D6F7' },
  fx: fxHits([], { bloom: 1.0 }),
};
