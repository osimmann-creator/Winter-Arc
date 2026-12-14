import React, { useMemo } from 'react';
import * as THREE from 'three';
import { RigView } from '../blender/rig';
import { E, noise1, rng, seg } from '../kit/math';
import { ArmPose, armTrack, blendArm, v } from '../kit/moves';
import { BodySpec, faceTimeline, makeRemap } from '../kit/rig';
import { CastView, ClipDef, Shot } from '../kit/stage';
import { ARM, Box, Cyl, Sign, Sky, bodyOf, camDef, fxHits, pelvisY, reach, stance, swingArms, walk } from './kit';
import { Halo, Puff, Puffs, Slab, WetGround, brick, geo, neonTex, once, plain, slabs, surface } from './look';
import { Beanie, OnHead, Shades } from './wear';

// joke-kickedout-3d and joke-kickedout2-3d · Kicked Out, two takes at the
// same bar that the app swaps between.
//  1 (not let in): Gaurav struts up to the bar (0-28). He goes for the door
//    and the bouncer's hand comes up: NOPE. (32). C'MON BRO... (44), hands
//    out. The bouncer shakes his head and points down the street: NOT
//    TONIGHT. (58). Gaurav's shoulders drop (66), he turns and trudges off
//    (76-112), one hopeful look back (96). Card 120.
//  2 (kicked out): music thumping behind the shut door (0-10). WHAM (10): the
//    door bursts open and the bouncer shoves Gaurav out; he stumbles across the
//    pavement (10-26). AND STAY OUT! (28). Gaurav turns back: ONE MORE SONG?
//    (38). The bouncer walks back in, SLAM (56). Gaurav stands alone, a rain
//    cloud gathers over him (64), and he shuffles off (78-112). Card 120.

const CARD = 120;
const PURPLE = '#9B4BD6';
const FACE_Z = -1.4; // the bar's front wall (its street face)
const DOOR_X0 = 0.45;
const DOOR_X1 = 1.45;
const DOOR_H = 2.25;
const DOOR_C = (DOOR_X0 + DOOR_X1) / 2;

// ---------------------------------------------------------------- shared poses
const stop: ArmPose = { at: [0.2, 0.62, 0.52], axis: [0, 1, 0], pole: [1, -0.6, -0.1], shape: 'open', palm: [0, 0, 1] };
const folded: ArmPose = { at: [-0.06, 0.3, 0.3], axis: [-1, 0, 0.1], pole: [1, -0.3, -0.5], shape: 'fist' };
const thumb: ArmPose = { at: [0.62, 0.42, 0.2], axis: [1, 0.1, 0.2], pole: [0.2, -1, -0.3], shape: 'point' };
const plead: ArmPose = { at: [0.26, 0.12, 0.44], axis: [0, 0.3, 1], pole: [1, -0.4, -0.3], shape: 'open', palm: [0, 1, 0.2] };
const push: ArmPose = { at: [0.2, 0.36, 0.55], axis: [0, 1, 0.2], pole: [1, -0.5, -0.2], shape: 'open', palm: [0, 0, 1] };
const flail: ArmPose = { at: [0.48, 0.72, 0.2], axis: [0.3, 1, 0], pole: [1, -0.6, -0.1], shape: 'open', palm: [0, 0, 1] };
const pockets: ArmPose = { at: [0.22, -0.2, 0.14], axis: [0, -1, 0.2], pole: [1, 0.3, -0.4], shape: 'fist' };

// ---------------------------------------------------------------- the bar front
const neonTitle = () => once('koNeon', () => new THREE.MeshBasicMaterial({ map: neonTex('THE BAR', '#C46CFF', { w: 1024, h: 300 }), color: new THREE.Color(2.6, 2.4, 2.7), transparent: true, depthWrite: false }));
const neonOpen = () => once('koOpen', () => new THREE.MeshBasicMaterial({ map: neonTex('OPEN', '#FF4FA8', { w: 512, h: 220, font: 'title' }), color: new THREE.Color(2.6, 2.6, 2.6), transparent: true, depthWrite: false }));
const DANCERS = (() => {
  const r = rng(41);
  return Array.from({ length: 7 }, () => ({ x: -2.6 + r() * 1.8, z: FACE_Z - 0.9 - r() * 1.6, h: 1.4 + r() * 0.3, ph: r() * 6, c: ['#FF4FA8', '#7A5CFF', '#45D4FF'][Math.floor(r() * 3)] }));
})();
/** The bar: a brick front with a window full of dancing shadows, the door (open: 0 shut … 1 thrown wide), neon over it, a rope and an awning. */
const Bar: React.FC<{ f: number; open: number; inside: number }> = ({ f, open, inside }) => {
  const brickM = surface('koBrick', brick({ h: 8, s: 38, l: 30, mortar: '#5A4E4A', seed: 23, soot: 0.2 }), { bumpScale: 1.3 });
  const dark = plain('#15111C', { roughness: 0.6 });
  const steel = plain('#2A2C34', { metalness: 0.8, roughness: 0.35 });
  const brass = plain('#D9A84A', { metalness: 0.95, roughness: 0.25 });
  const beat = 0.75 + 0.25 * Math.max(0, Math.sin(f * 0.83));
  const buzz = 0.88 + 0.12 * Math.sin(f * 2.3) * Math.sin(f * 0.7);
  const t = 0.36;
  const wz = FACE_Z - t / 2;
  return (
    <group>
      {/* the front wall, with holes for the door and the big window */}
      <Slab p={[-4.6, 2.8, wz]} s={[3.2, 5.6, t]} m={brickM} tile={1.6} />
      <Slab p={[(-3.0 + DOOR_X0) / 2, 0.35, wz]} s={[DOOR_X0 + 3.0, 0.7, t]} m={brickM} tile={1.6} />
      <Slab p={[(-3.0 + DOOR_X0) / 2, 3.95, wz]} s={[DOOR_X0 + 3.0, 3.3, t]} m={brickM} tile={1.6} />
      <Slab p={[-0.05, 1.5, wz]} s={[1.0, 1.6, t]} m={brickM} tile={1.6} />
      <Slab p={[DOOR_C, (DOOR_H + 5.6) / 2, wz]} s={[DOOR_X1 - DOOR_X0, 5.6 - DOOR_H, t]} m={brickM} tile={1.6} />
      <Slab p={[(DOOR_X1 + 6.2) / 2, 2.8, wz]} s={[6.2 - DOOR_X1, 5.6, t]} m={brickM} tile={1.6} />
      {/* the window: a frame, dim purple light inside, people dancing in silhouette */}
      <group>
        <Slab p={[-1.8, 0.7, FACE_Z - 0.05]} s={[2.4, 0.08, 0.3]} m={steel} />
        <Slab p={[-1.8, 2.3, FACE_Z - 0.05]} s={[2.4, 0.08, 0.1]} m={steel} />
        {[-3.0, -1.8, -0.6].map((x) => (
          <Slab key={x} p={[x, 1.5, FACE_Z - 0.06]} s={[0.06, 1.6, 0.08]} m={steel} />
        ))}
        <mesh position={[-1.8, 1.5, FACE_Z - 0.14]} material={once('koGlass', () => new THREE.MeshStandardMaterial({ color: '#C8B4FF', transparent: true, opacity: 0.14, roughness: 0.03, metalness: 0.2, envMapIntensity: 2.5, depthWrite: false }))} renderOrder={3}>
          <planeGeometry args={[2.4, 1.6]} />
        </mesh>
        <mesh position={[-1.8, 1.6, FACE_Z - 2.8]} material={once('koInside', () => new THREE.MeshBasicMaterial({ color: new THREE.Color('#7A3CC8').multiplyScalar(0.9) }))}>
          <planeGeometry args={[4, 3]} />
        </mesh>
        <pointLight position={[-1.8, 1.9, FACE_Z - 1.0]} color="#B060FF" intensity={3.5 * beat} distance={0} decay={2} />
        {DANCERS.map((d, i) => {
          const bob = 0.06 * Math.abs(Math.sin(f * 0.42 + d.ph));
          const sway = 0.12 * Math.sin(f * 0.21 + d.ph);
          return (
            <group key={i} position={[d.x, bob, d.z]} rotation={[0, 0, sway]}>
              <mesh position={[0, d.h * 0.55, 0]} material={once('koShadowBody', () => new THREE.MeshBasicMaterial({ color: '#1A0E2A' }))} geometry={geo('koDancer', () => new THREE.CapsuleGeometry(0.17, 0.7, 6, 12))} />
              <mesh position={[0, d.h, 0]} material={once('koShadowBody', () => new THREE.MeshBasicMaterial({ color: '#1A0E2A' }))} geometry={geo('koDancerHead', () => new THREE.SphereGeometry(0.12, 14, 10))} />
              {i % 2 === 0 && <mesh position={[0.2, d.h + 0.15 + 0.1 * Math.sin(f * 0.42 + d.ph), 0]} rotation={[0, 0, -0.5]} material={once('koShadowBody', () => new THREE.MeshBasicMaterial({ color: '#1A0E2A' }))} geometry={geo('koArm', () => new THREE.CapsuleGeometry(0.05, 0.45, 4, 8))} />}
            </group>
          );
        })}
        <mesh position={[-1.8, 1.95, FACE_Z - 0.2]} material={neonOpen()}>
          <planeGeometry args={[0.8, 0.34]} />
        </mesh>
      </group>
      {/* the door frame and the door, hinged on its left, swinging out onto the street */}
      <Slab p={[DOOR_X0 - 0.04, DOOR_H / 2, FACE_Z + 0.02]} s={[0.08, DOOR_H + 0.08, 0.06]} m={steel} />
      <Slab p={[DOOR_X1 + 0.04, DOOR_H / 2, FACE_Z + 0.02]} s={[0.08, DOOR_H + 0.08, 0.06]} m={steel} />
      <Slab p={[DOOR_C, DOOR_H + 0.04, FACE_Z + 0.02]} s={[DOOR_X1 - DOOR_X0 + 0.16, 0.08, 0.06]} m={steel} />
      {/* hinged on the right so the door swings out of Gaurav's way when he's thrown out */}
      <group position={[DOOR_X1, 0, FACE_Z - 0.04]} rotation={[0, 1.75 * open, 0]}>
        <Box p={[-(DOOR_X1 - DOOR_X0) / 2, DOOR_H / 2, 0]} s={[DOOR_X1 - DOOR_X0 - 0.02, DOOR_H - 0.02, 0.07]} c="#4A1E2E" r={0.01} o={{ r: 0.45 }} />
        <Box p={[-(DOOR_X1 - DOOR_X0) / 2, 1.55, 0.04]} s={[0.36, 0.5, 0.02]} c="#2A1018" r={0.01} />
        <mesh position={[-(DOOR_X1 - DOOR_X0) / 2, 1.55, 0.052]} material={plain('#FFB8E0', { emissive: '#C46CFF', emissiveIntensity: 1.6 * beat })} geometry={geo('koPort', () => new THREE.CircleGeometry(0.11, 24))} />
        <Box p={[-(DOOR_X1 - DOOR_X0 - 0.12), 1.05, 0.06]} s={[0.04, 0.4, 0.05]} material={brass} r={0.015} />
      </group>
      {/* inside the doorway: a purple glow, brighter as the door opens */}
      <mesh position={[DOOR_C, DOOR_H / 2, FACE_Z - 1.2]} material={once('koDoorway', () => new THREE.MeshBasicMaterial({ color: new THREE.Color('#9A50E8') }))}>
        <planeGeometry args={[1.4, DOOR_H + 0.2]} />
      </mesh>
      <Slab p={[DOOR_C, -0.02, FACE_Z - 0.7]} s={[1.1, 0.04, 1.3]} m={dark} />
      {open > 0.02 && <pointLight position={[DOOR_C, 1.6, FACE_Z - 0.4]} color="#C070FF" intensity={7 * open * beat} distance={0} decay={2} />}
      {open > 0.02 && <Halo p={[DOOR_C, 1.3, FACE_Z + 0.1]} s={2.4} c="#B060FF" i={0.35 * open * beat} id="koDoorGlow" />}
      {inside > 0 && <pointLight position={[DOOR_C, 1.2, FACE_Z - 0.6]} color="#FF60C0" intensity={2.5 * inside * beat} distance={3} decay={2} />}
      {/* the neon over the door */}
      <Slab p={[DOOR_C - 0.6, 3.05, FACE_Z + 0.05]} s={[2.3, 0.7, 0.06]} m={dark} />
      <mesh position={[DOOR_C - 0.6, 3.05, FACE_Z + 0.09]} material={neonTitle()}>
        <planeGeometry args={[2.25, 0.62]} />
      </mesh>
      <Halo p={[DOOR_C - 0.6, 3.05, FACE_Z + 0.3]} s={3} c="#B45CFF" i={0.3 * buzz} id="koNeonGlow" />
      <pointLight position={[DOOR_C - 0.6, 3.0, FACE_Z + 0.6]} color="#C46CFF" intensity={5 * buzz} distance={0} decay={2} />
      {/* a short awning over the door, and a lamp on each side of it */}
      <mesh position={[DOOR_C, 2.55, FACE_Z + 0.35]} rotation={[0.32, 0, 0]} material={plain('#2A1C3A', { roughness: 0.7 })} castShadow geometry={geo('koAwning', () => new THREE.BoxGeometry(1.5, 0.04, 0.8))} />
      {[DOOR_X0 - 0.3, DOOR_X1 + 0.3].map((x) => (
        <group key={x} position={[x, 1.95, FACE_Z + 0.08]}>
          <Box p={[0, 0, 0]} s={[0.12, 0.2, 0.1]} c="#1E1A24" r={0.02} />
          <mesh position={[0, 0, 0.06]} material={plain('#FFE6B0', { emissive: '#FFC870', emissiveIntensity: 2.6 })} geometry={geo('koLampBulb', () => new THREE.SphereGeometry(0.04, 12, 8))} />
          <pointLight position={[0, -0.05, 0.25]} color="#FFC27A" intensity={1.8} distance={0} decay={2} />
        </group>
      ))}
      {/* the velvet rope along the wall, left of the door */}
      {[-0.15, 0.35].map((x) => (
        <group key={x} position={[x, 0, FACE_Z + 0.55]}>
          <Cyl p={[0, 0.02, 0]} r={0.12} h={0.04} c="#D9A84A" o={{ m: 0.95, r: 0.25 }} />
          <Cyl p={[0, 0.48, 0]} r={0.025} h={0.92} c="#D9A84A" o={{ m: 0.95, r: 0.25 }} />
          <mesh position={[0, 0.96, 0]} material={brass} geometry={geo('koKnob', () => new THREE.SphereGeometry(0.045, 14, 10))} />
        </group>
      ))}
      <RopeSag a={v(-0.15, 0.9, FACE_Z + 0.55)} b={v(0.35, 0.9, FACE_Z + 0.55)} />
      {[-0.15].map((x) => (
        <RopeSag key={x} a={v(x, 0.9, FACE_Z + 0.55)} b={v(x - 0.5, 0.9, FACE_Z + 0.55)} />
      ))}
      <group position={[-0.65, 0, FACE_Z + 0.55]}>
        <Cyl p={[0, 0.02, 0]} r={0.12} h={0.04} c="#D9A84A" o={{ m: 0.95, r: 0.25 }} />
        <Cyl p={[0, 0.48, 0]} r={0.025} h={0.92} c="#D9A84A" o={{ m: 0.95, r: 0.25 }} />
        <mesh position={[0, 0.96, 0]} material={brass} geometry={geo('koKnob', () => new THREE.SphereGeometry(0.045, 14, 10))} />
      </group>
    </group>
  );
};
const RopeSag: React.FC<{ a: THREE.Vector3; b: THREE.Vector3 }> = ({ a, b }) => {
  const g = useMemo(() => {
    const pts = Array.from({ length: 12 }, (_, i) => {
      const k = i / 11;
      return a.clone().lerp(b, k).add(v(0, -0.16 * Math.sin(Math.PI * k), 0));
    });
    return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 24, 0.022, 8, false);
  }, [a.x, a.y, a.z, b.x, b.y, b.z]);
  return <mesh geometry={g} material={plain('#A3122E', { roughness: 0.75 })} castShadow />;
};

/** The street: wet pavement, a curb and road, the buildings either side, a lamp, steam from a grate. */
const Street: React.FC<{ f: number; open: number; inside: number }> = ({ f, open, inside }) => {
  const wet = slabs({ base: '#5E5C66', seed: 29, wet: true });
  const puffs: Puff[] = useMemo(() => Array.from({ length: 24 }, (_, k) => ({ at: new THREE.Vector3(-2.1 + 0.1 * Math.sin(k * 1.7), 0.03, 0.6 + 0.08 * Math.cos(k * 2.3)), f0: -60 + k * 9, dir: new THREE.Vector3(0.05, 0.25, 0.02), life: 80, size: 0.3, grow: 2.6, alpha: 0.16, n: 5, rise: 0.55, seed: 500 + k })), []);
  return (
    <>
      <color attach="background" args={['#07060E']} />
      <fogExp2 attach="fog" args={['#0E0C1E', 0.05]} />
      <Sky top="#05050F" mid="#1C1638" low="#120E22" stars={120} />
      {/* light: a sodium street lamp from the left, a cool moon rim from behind, a soft fill */}
      <pointLight position={[-3.0, 3.4, 1.6]} color="#FFAA55" intensity={11} distance={0} decay={2} castShadow shadow-mapSize={[2048, 2048]} shadow-bias={-0.0005} />
      <directionalLight position={[3, 6, -5]} color="#8090D0" intensity={0.55} />
      <directionalLight position={[1.2, 2.2, 6]} color="#E8E0FF" intensity={0.5} />
      <hemisphereLight args={['#2E2A5A', '#0A0810', 0.55]} />
      <Bar f={f} open={open} inside={inside} />
      <WetGround maps={wet} tile={2.4} y={0} size={[20, 12]} at={[0, 3.6]} strength={1.0} bumpScale={0.6} color="#B8B4C8" res={0.5} ripple={0.01} />
      <Slab p={[0, -0.07, 5.0]} s={[20, 0.14, 0.2]} m={plain('#8A8696', { roughness: 0.8 })} />
      {/* the street lamp */}
      <group position={[-3.0, 0, 1.6]}>
        <Cyl p={[0, 1.75, 0]} r={0.05} h={3.5} c="#22222C" o={{ m: 0.6, r: 0.4 }} />
        <Box p={[0.2, 3.5, 0]} s={[0.5, 0.08, 0.16]} c="#22222C" r={0.02} />
        <mesh position={[0.35, 3.44, 0]} material={plain('#FFD8A0', { emissive: '#FFB060', emissiveIntensity: 3 })} geometry={geo('koStreetBulb', () => new THREE.SphereGeometry(0.07, 12, 8))} />
        <Halo p={[0.35, 3.4, 0.05]} s={1.4} c="#FFB060" i={0.45} id="koLampHalo" />
      </group>
      {/* a bin and a steaming grate */}
      <group position={[2.3, 0, FACE_Z + 0.35]}>
        <mesh position={[0, 0.42, 0]} material={plain('#3A3E48', { metalness: 0.7, roughness: 0.45 })} castShadow receiveShadow geometry={geo('koBin', () => new THREE.CylinderGeometry(0.24, 0.21, 0.84, 24, 1, true))} />
        <mesh position={[0, 0.86, 0]} material={plain('#3A3E48', { metalness: 0.7, roughness: 0.45 })} castShadow geometry={geo('koBinLid', () => new THREE.CylinderGeometry(0.26, 0.26, 0.05, 24))} />
      </group>
      <Slab p={[-2.1, 0.004, 0.6]} s={[0.7, 0.01, 0.45]} m={plain('#14141A', { metalness: 0.8, roughness: 0.5 })} shadow={false} />
      <Puffs f={f} puffs={puffs} tint={[0.8, 0.7, 0.9]} />
    </>
  );
};

// ---------------------------------------------------------------- the people's dress
/** The bouncer: shades and a black beanie, and a SECURITY tag while he's in shot. */
const BouncerKit: React.FC<{ rig?: RigView; f: number; tag: [number, number] }> = ({ rig, f, tag }) => (
  <>
    <OnHead head={rig?.head} at={[0, 0.043, 0.117]}>
      <Shades />
    </OnHead>
    <OnHead head={rig?.head} at={[0, 0.062, -0.02]} rot={[-0.3, 0, 0]}>
      <Beanie c="#1A1A22" dark="#0E0E14" />
    </OnHead>
    {rig?.head && f >= tag[0] && f < tag[1] && (
      <group position={[rig.head.pos.x, rig.head.pos.y + 0.42, rig.head.pos.z + 0.05]} scale={E.back(seg(f, tag[0], tag[0] + 6)) * (1 - E.in(seg(f, tag[1] - 6, tag[1])))}>
        <Sign w={0.62} h={0.15} text="SECURITY" bg="#1E1A24" fg="#FFD064" depth={0.03} glow={0.25} radius={40} />
      </group>
    )}
  </>
);
const GauravTag: React.FC<{ rig?: RigView; f: number; tag: [number, number] }> = ({ rig, f, tag }) =>
  rig?.head && f >= tag[0] && f < tag[1] ? (
    <group position={[rig.head.pos.x, rig.head.pos.y + 0.34, rig.head.pos.z + 0.05]} scale={E.back(seg(f, tag[0], tag[0] + 6)) * (1 - E.in(seg(f, tag[1] - 6, tag[1])))}>
      <Sign w={0.6} h={0.15} text="GAURAV" bg={PURPLE} fg="#FFFFFF" depth={0.03} glow={0.2} radius={40} />
    </group>
  ) : null;

/** A small dark rain cloud over his head with drizzle (k: how formed it is). */
const RainCloud: React.FC<{ at: THREE.Vector3; f: number; k: number }> = ({ at, f, k }) => {
  if (k <= 0.01) return null;
  const drops = Array.from({ length: 14 }, (_, i) => {
    const ph = ((f * 0.09 + i * 0.37) % 1 + 1) % 1;
    return v(at.x - 0.22 + ((i * 0.31) % 0.44), at.y - 0.05 - ph * 0.9, at.z - 0.1 + ((i * 0.17) % 0.2));
  });
  return (
    <group>
      <group position={at} scale={k}>
        {[[-0.14, 0, 0, 0.13], [0, 0.05, 0, 0.16], [0.15, 0, 0.02, 0.12], [0.05, -0.02, 0.08, 0.12]].map(([x, y, z, r], i) => (
          <mesh key={i} position={[x, y, z]} material={plain('#4A4E5E', { roughness: 0.95 })} geometry={geo('koCloud', () => new THREE.SphereGeometry(1, 18, 12))} scale={r} />
        ))}
      </group>
      {k > 0.6 &&
        drops.map((d, i) => (
          <mesh key={i} position={d} material={plain('#9FC0FF', { emissive: '#6A8AD0', emissiveIntensity: 0.6, roughness: 0.2 })} geometry={geo('koDrop', () => new THREE.CylinderGeometry(0.006, 0.006, 0.07, 5))} />
        ))}
    </group>
  );
};

// ================================================================ 1 · not let in
const A = { STOP: 28, NOPE: 32, PLEAD: 42, NOT: 56, SLUMP: 66, TURN0: 72, GO0: 78, LOOK: 94, GO1: 165 };
const G_AT: [number, number] = [0.12, -0.42]; // where Gaurav stops, at the door
const B_AT: [number, number] = [0.98, -0.66]; // the bouncer, in front of the door
const G_YAW = 1.28; // facing the bouncer, a touch toward the camera
const B_YAW = -1.36;
const A_IN = { t0: 0, t1: A.STOP, from: [-2.4, -0.05] as [number, number], to: G_AT, step: 8 };
// a slow, sad walk that keeps him in shot through the end card
const A_OUT = { t0: A.GO0, t1: A.GO1, from: G_AT, to: [-1.45, 0.2] as [number, number], step: 14 };
const A_OUT_YAW = Math.atan2(A_OUT.to[0] - G_AT[0], A_OUT.to[1] - G_AT[1]); // about -1.24

const aFace = faceTimeline(
  [[0, 'cocky'], [A.STOP, 'smile'], [A.NOPE, 'wow'], [A.NOPE + 4, 'pop'], [A.PLEAD, 'grin'], [A.NOT, 'wow'], [A.SLUMP, 'wince'], [A.GO0, 'breath'], [A.LOOK, 'wow'], [A.LOOK + 8, 'wince']],
  { blinks: [12, 38, 70, 88, 108] },
);
const aArmL = armTrack([[0, ARM.hang], [A.PLEAD - 2, ARM.hang], [A.PLEAD + 2, plead, 4], [A.NOT, plead], [A.SLUMP, ARM.hang, 6], [A.GO0, pockets, 6]]);
const aArmR = armTrack([[0, ARM.hang], [A.STOP, ARM.hang], [A.NOPE - 2, ARM.forward, 4], [A.NOPE + 4, ARM.hang, 5], [A.PLEAD - 2, ARM.hang], [A.PLEAD + 2, plead, 4], [A.NOT, plead], [A.SLUMP, ARM.hang, 6], [A.GO0, pockets, 6]]);
const gauravA = (t: number): BodySpec => {
  const fc = aFace(t);
  let pelvis: THREE.Vector3;
  let feet: BodySpec['feet'];
  let yaw: number;
  let aL = aArmL(t);
  let aR = aArmR(t);
  let pitch = 0.03;
  let head: [number, number, number] = [0, 0, 0];
  let shrug = 0.1;
  if (t < A.STOP + 1) {
    const w = walk(t, A_IN);
    const sw = swingArms(w.phase, w.speed);
    yaw = w.yaw + (G_YAW - w.yaw) * E.inOut(seg(t, A.STOP - 6, A.STOP));
    pelvis = w.pelvis;
    feet = w.feet;
    aL = sw.L;
    aR = sw.R;
    // a little strut: shoulders swing, chin up
    head = [-0.08, 0.05 * Math.sin(Math.PI * w.phase), 0];
    return bodyOf({ pelvis, torso: [-0.02, yaw + 0.06 * Math.sin(Math.PI * w.phase) * w.speed, 0], armL: aL, armR: aR, feet, head, face: fc, shrug });
  }
  if (t < A.GO0) {
    // at the door: leans in for it, gets stopped, pleads, sags
    const turn = E.inOut(seg(t, A.TURN0, A.GO0));
    yaw = G_YAW + (A_OUT_YAW - G_YAW) * turn;
    const goIn = 0.08 * E.inOut(seg(t, A.STOP, A.NOPE)) * (1 - E.out(seg(t, A.NOPE, A.NOPE + 4)));
    const recoil = 0.05 * E.out(seg(t, A.NOPE, A.NOPE + 4)) * (1 - E.inOut(seg(t, A.PLEAD, A.PLEAD + 6)));
    const fwd = v(Math.sin(G_YAW), 0, Math.cos(G_YAW));
    const slump = E.inOut(seg(t, A.SLUMP, A.SLUMP + 6));
    pelvis = v(G_AT[0], pelvisY(1.02) - 0.02 * slump, G_AT[1]).add(fwd.clone().multiplyScalar(goIn - recoil));
    feet = stance(G_AT[0], G_AT[1], yaw, 0.17);
    pitch = 0.04 + 0.6 * goIn + 0.1 * E.inOut(seg(t, A.PLEAD, A.PLEAD + 4)) * (1 - slump) + 0.14 * slump;
    head = [-0.05 + 0.32 * slump, 0, 0.06 * Math.sin(t * 0.2) * (t >= A.PLEAD && t < A.NOT ? 1 : 0)];
    shrug = 0.1 + 0.3 * E.inOut(seg(t, A.PLEAD, A.PLEAD + 4)) * (1 - slump) - 0.05 * slump;
    fc.gaze = slump > 0.5 ? [0, 0.2] : [0, -0.05];
    return bodyOf({ pelvis, torso: [pitch, yaw, 0], armL: aL, armR: aR, feet, head, face: fc, shrug });
  }
  // trudging off down the street, hands in pockets, one hopeful look back
  const w = walk(t, A_OUT);
  const back = E.inOut(seg(t, A.LOOK - 4, A.LOOK + 2)) * (1 - E.inOut(seg(t, A.LOOK + 10, A.LOOK + 16)));
  return bodyOf({
    pelvis: w.pelvis.clone().add(v(0, -0.015, 0)),
    torso: [0.16, A_OUT_YAW + 0.25 * back, 0],
    armL: aL,
    armR: aR,
    feet: w.feet,
    head: [0.32 - 0.25 * back, 0.9 * back, 0],
    face: fc,
    shrug: 0.05,
  });
};
const bFaceA = faceTimeline([[0, 'focus'], [A.NOPE, 'grit'], [A.PLEAD, 'focus'], [A.NOT, 'grit'], [A.SLUMP + 6, 'focus']], { blinks: [16, 50, 84, 110] });
const bArmLA = armTrack([[0, folded], [A.NOT - 3, folded], [A.NOT + 1, thumb, 4], [A.NOT + 14, folded, 6]]);
const bArmRA = armTrack([[0, folded], [A.NOPE - 3, folded], [A.NOPE, stop, 3], [A.PLEAD + 6, stop], [A.PLEAD + 12, folded, 6]]);
const bouncerA = ({ t }: Shot): BodySpec => {
  const fc = bFaceA(t);
  // head shake on the "no", a nod toward the street with the thumb
  const shake = t >= A.NOT - 6 && t < A.NOT + 2 ? 0.28 * Math.sin((t - (A.NOT - 6)) * 1.3) : 0;
  const nod = 0.25 * E.inOut(seg(t, A.NOT, A.NOT + 4)) * (1 - E.inOut(seg(t, A.NOT + 12, A.NOT + 16)));
  // he watches Gaurav go
  const watch = E.inOut(seg(t, A.GO0, A.GO0 + 10));
  fc.gaze = [0.1 * watch, 0];
  return bodyOf({
    pelvis: v(B_AT[0], pelvisY(1.03) + 0.004 * Math.sin(t * 0.3), B_AT[1]),
    torso: [-0.03, B_YAW + 0.12 * nod + 0.15 * watch, 0],
    armL: bArmLA(t),
    armR: bArmRA(t),
    feet: stance(B_AT[0], B_AT[1], B_YAW, 0.21),
    head: [-0.06, shake + 0.35 * nod + 0.25 * watch, 0],
    face: fc,
    shrug: 0.06,
  });
};

const PropsA: React.FC<{ shot: Shot; props: { f: number }; rig?: RigView; cast?: CastView[] }> = ({ props: { f }, rig, cast }) => (
  <>
    <GauravTag rig={rig} f={f} tag={[3, 26]} />
    <BouncerKit rig={cast?.[0]?.rig} f={f} tag={[14, 34]} />
  </>
);
const SetA: React.FC<{ f: number }> = ({ f }) => <Street f={f} open={0} inside={0} />;

export const kickedout: ClipDef<{ f: number }> = {
  id: 'joke-kickedout-3d',
  set: 'custom',
  Set: SetA,
  envAt: [0, 1.4, 1.2],
  remap: makeRemap(),
  character: 'blender',
  cast: [bouncerA],
  camera: camDef(
    {
      az: [[0, -14], [A.STOP, -6], [A.NOPE, -4], [A.PLEAD, -10], [A.NOT, -2], [A.SLUMP, -8], [A.GO0, -14], [A.LOOK, -20], [CARD, -18], [165, -18]],
      y: [[0, 1.65], [A.STOP, 1.6], [A.PLEAD, 1.55], [A.SLUMP, 1.5], [A.GO0, 1.6], [165, 1.6]],
      dist: [[0, 5.8], [A.STOP, 4.6], [A.NOPE + 2, 3.9], [A.PLEAD, 3.5], [A.NOT, 3.8], [A.SLUMP, 3.3], [A.GO0, 4.6], [A.LOOK, 5.2], [CARD, 5.4], [165, 5.6]],
      ty: [[0, 1.2], [A.STOP, 1.3], [A.PLEAD, 1.35], [A.SLUMP, 1.3], [A.GO0, 1.2], [165, 1.2]],
      tx: [[0, -0.9], [A.STOP, 0.45], [A.PLEAD, 0.4], [A.NOT, 0.5], [A.SLUMP, 0.25], [A.GO0, -0.15], [A.LOOK, -0.35], [CARD, -0.65], [165, -0.95]],
      tz: [[0, -0.2], [A.STOP, -0.5], [A.GO0, -0.3], [165, -0.1]],
      fov: [[0, 40], [165, 40]],
    },
    [[A.NOPE, 0.4], [A.NOT, 0.3]],
    [A.NOPE],
  ),
  state: ({ t, f }: Shot) => ({ body: gauravA(t), props: { f } }),
  Props: PropsA as React.FC<{ shot: Shot; props: { f: number }; rig?: RigView; cast?: CastView[] }>,
  words: [
    { f: A.NOPE, text: 'NOPE.', x: 760, y: 640, size: 150, rot: 6, color: '#FFD064', dur: 14 },
    { f: A.PLEAD + 2, text: "C'MON BRO...", x: 380, y: 620, size: 96, rot: -5, color: '#E8C8FF', dur: 14 },
    { f: A.NOT, text: 'NOT TONIGHT.', x: 640, y: 560, size: 110, rot: 4, color: '#FFD064', dur: 16 },
  ],
  shorts: true,
  skirtStiff: 0.5,
  cardLift: 0.1,
  card: { kind: 'ribbon', title: 'KICKED OUT', start: CARD, pts: '0', unit: 'ENTRY', caption: 'NOT EVEN LET IN', color: PURPLE, dark: '#5E2A8A', light: '#F0D4FA' },
  fx: fxHits([[A.NOPE, 0.4]], { bloom: 0.85 }),
};

// ================================================================ 2 · kicked out
const K = { WHAM: 10, LAND: 26, STAY: 28, TURN: 32, BEG: 38, BACK: 46, SLAM: 56, ALONE: 60, CLOUD: 64, GO0: 80, GO1: 165 };
const G_IN: [number, number] = [DOOR_C - 0.05, FACE_Z - 0.55];
const G_LAND: [number, number] = [0.05, 0.12];
const B_IN: [number, number] = [DOOR_C + 0.02, FACE_Z - 1.1];
const B_OUT: [number, number] = [DOOR_C + 0.05, FACE_Z + 0.6];
const K_SHOVE = { t0: K.WHAM - 2, t1: K.LAND, from: G_IN, to: G_LAND, step: 4.2, run: true };
const K_SHOVE_YAW = Math.atan2(G_LAND[0] - G_IN[0], G_LAND[1] - G_IN[1]); // about -0.47
const G_BACK_YAW = Math.atan2(B_OUT[0] - G_LAND[0], B_OUT[1] - G_LAND[1]) - 2 * Math.PI; // turned round to face the door (unwrapped: he turns to his right)
// a slow, sad shuffle that keeps him in shot through the end card
const K_OFF = { t0: K.GO0, t1: K.GO1, from: G_LAND, to: [-1.4, 0.5] as [number, number], step: 14 };
const K_OFF_YAW = Math.atan2(K_OFF.to[0] - G_LAND[0], K_OFF.to[1] - G_LAND[1]) - 2 * Math.PI;
const B_STEP = { t0: K.WHAM - 2, t1: K.WHAM + 10, from: B_IN, to: B_OUT, step: 5 };
const B_HOME = { t0: K.BACK, t1: K.SLAM - 3, from: B_OUT, to: B_IN, step: 5 };

const kFace = faceTimeline(
  [[0, 'pop'], [K.WHAM, 'panic'], [K.LAND, 'wow'], [K.TURN + 2, 'wince'], [K.BEG, 'grin'], [K.SLAM, 'pop'], [K.ALONE + 2, 'wince'], [K.CLOUD + 4, 'breath'], [K.GO0, 'wince']],
  { blinks: [6, 44, 72, 92, 110] },
);
const kArmL = armTrack([[0, flail], [K.LAND - 2, flail], [K.LAND + 2, ARM.hang, 5], [K.BEG - 2, ARM.hang], [K.BEG + 2, plead, 4], [K.SLAM, plead], [K.SLAM + 4, ARM.hang, 6], [K.GO0, pockets, 8]]);
const kArmR = armTrack([[0, flail], [K.LAND - 2, flail], [K.LAND + 2, ARM.hang, 5], [K.BEG - 2, ARM.hang], [K.BEG + 2, ARM.pointUp, 4], [K.SLAM, ARM.pointUp], [K.SLAM + 4, ARM.hang, 6], [K.GO0, pockets, 8]]);
const gauravK = (t: number): BodySpec => {
  const fc = kFace(t);
  if (t < K.LAND + 1) {
    // shoved out of the door, stumbling across the pavement
    const w = walk(Math.max(t, K.WHAM - 2), K_SHOVE);
    const k = seg(t, K.WHAM - 2, K.LAND);
    const pitch = 0.3 * Math.sin(Math.PI * Math.min(1, k * 1.2));
    return bodyOf({
      pelvis: w.pelvis.clone().add(v(0, -0.04 * Math.sin(Math.PI * k), 0)),
      torso: [pitch, K_SHOVE_YAW + 0.1 * Math.sin(t * 0.9) * (1 - k), 0.08 * Math.sin(t * 0.7)],
      armL: kArmL(t),
      armR: kArmR(t),
      feet: { L: { ...w.feet.L, yaw: K_SHOVE_YAW + 0.1 }, R: { ...w.feet.R, yaw: K_SHOVE_YAW - 0.1 } },
      head: [-0.15, 0.12 * Math.sin(t * 0.8), 0],
      face: fc,
      shrug: 0.35,
    });
  }
  if (t < K.GO0) {
    // turns back to the door, begs for one more song, watches it slam, stands there as the cloud comes
    const turn = E.inOut(seg(t, K.TURN, K.TURN + 6));
    const off = E.inOut(seg(t, K.GO0 - 6, K.GO0));
    const yaw = K_SHOVE_YAW + (G_BACK_YAW - K_SHOVE_YAW) * turn + (K_OFF_YAW - G_BACK_YAW) * off;
    const beg = E.inOut(seg(t, K.BEG, K.BEG + 4)) * (1 - E.inOut(seg(t, K.SLAM, K.SLAM + 4)));
    const flinch = 0.06 * Math.sin(Math.PI * seg(t, K.SLAM, K.SLAM + 5));
    const sad = E.inOut(seg(t, K.ALONE, K.ALONE + 10));
    const fwd = v(Math.sin(G_BACK_YAW), 0, Math.cos(G_BACK_YAW));
    const settle = 0.03 * Math.sin(Math.PI * seg(t, K.LAND, K.LAND + 5));
    fc.gaze = [0, sad > 0.5 ? 0.25 : -0.05];
    return bodyOf({
      pelvis: v(G_LAND[0], pelvisY(1.02) - settle - 0.02 * sad, G_LAND[1]).add(fwd.clone().multiplyScalar(0.06 * beg - flinch)),
      torso: [0.04 + 0.12 * beg + 0.16 * sad, yaw, 0],
      armL: kArmL(t),
      armR: kArmR(t),
      feet: stance(G_LAND[0], G_LAND[1], yaw, 0.17),
      head: [-0.12 * beg + 0.38 * sad, 0, 0.08 * Math.sin(t * 0.25) * beg],
      face: fc,
      shrug: 0.1 + 0.25 * beg - 0.04 * sad,
    });
  }
  // shuffles off down the street under his cloud
  const w = walk(t, K_OFF);
  return bodyOf({
    pelvis: w.pelvis.clone().add(v(0, -0.018, 0)),
    torso: [0.18, K_OFF_YAW, 0],
    armL: kArmL(t),
    armR: kArmR(t),
    feet: { L: { ...w.feet.L, yaw: K_OFF_YAW + 0.1 }, R: { ...w.feet.R, yaw: K_OFF_YAW - 0.1 } },
    head: [0.38, 0, 0],
    face: fc,
    shrug: 0.05,
  });
};
const bFaceK = faceTimeline([[0, 'grit'], [K.STAY, 'grit'], [K.BEG + 4, 'focus'], [K.BACK, 'cocky']], { blinks: [20, 40] });
const bArmLK = armTrack([[0, push], [K.WHAM + 5, push], [K.WHAM + 9, ARM.hang, 4], [K.STAY - 3, ARM.hang], [K.STAY, thumb, 3], [K.STAY + 10, folded, 6]]);
const bArmRK = armTrack([[0, push], [K.WHAM + 5, push], [K.WHAM + 9, ARM.hang, 4], [K.STAY + 6, folded, 6]]);
const B_OUT_YAW = Math.atan2(G_LAND[0] - B_OUT[0], G_LAND[1] - B_OUT[1]); // facing Gaurav, about -0.8
const bouncerK = ({ t }: Shot): BodySpec => {
  const fc = bFaceK(t);
  if (t < K.BACK) {
    const w = walk(t, B_STEP);
    const turnTo = E.inOut(seg(t, K.WHAM + 8, K.WHAM + 14));
    const yaw = w.yaw + (B_OUT_YAW - w.yaw) * turnTo;
    const b = bodyOf({
      pelvis: w.pelvis,
      torso: [0.1 * (1 - turnTo), yaw, 0],
      armL: bArmLK(t),
      armR: bArmRK(t),
      feet: t < K.WHAM + 11 ? w.feet : stance(B_OUT[0], B_OUT[1], yaw, 0.21),
      head: [-0.05, 0.3 * E.inOut(seg(t, K.STAY, K.STAY + 3)) * (1 - E.inOut(seg(t, K.STAY + 10, K.STAY + 14))), 0],
      face: fc,
      shrug: 0.06,
    });
    // the shove: both palms on his back until he's out the door
    const g = gauravK(t);
    const back = (g.pelvis as THREE.Vector3).clone().add(v(-Math.sin(K_SHOVE_YAW) * 0.16, 0.42, -Math.cos(K_SHOVE_YAW) * 0.16));
    const k = t < K.WHAM ? 1 : 1 - E.inOut(seg(t, K.WHAM + 1, K.WHAM + 5));
    if (k > 0.01) {
      reach(b, 'L', back.clone().add(v(0.1, 0, 0)), k, 'open');
      reach(b, 'R', back.clone().add(v(-0.1, 0, 0)), k, 'open');
    }
    return b;
  }
  // back inside: he turns and walks in
  const w = walk(t, B_HOME);
  const yaw = B_OUT_YAW + (w.yaw - B_OUT_YAW) * E.inOut(seg(t, K.BACK, K.BACK + 5));
  return bodyOf({
    pelvis: w.pelvis,
    torso: [0.02, yaw, 0],
    armL: bArmLK(t),
    armR: bArmRK(t),
    feet: { L: { ...w.feet.L, yaw: yaw + 0.1 }, R: { ...w.feet.R, yaw: yaw - 0.1 } },
    head: [0, 0, 0],
    face: fc,
    shrug: 0.06,
  });
};
const doorK = (f: number) => (f < K.WHAM - 1 ? 0 : f < K.SLAM - 4 ? E.out(seg(f, K.WHAM - 1, K.WHAM + 2)) * (1 - 0.15 * E.inOut(seg(f, K.WHAM + 4, K.WHAM + 14))) : 0.85 * (1 - E.in(seg(f, K.SLAM - 4, K.SLAM))));
const cloudK = (f: number) => E.back(seg(f, K.CLOUD, K.CLOUD + 10));

const PropsK: React.FC<{ shot: Shot; props: { f: number }; rig?: RigView; cast?: CastView[] }> = ({ props: { f }, rig, cast }) => {
  const head = rig?.head?.pos;
  return (
    <>
      <GauravTag rig={rig} f={f} tag={[K.LAND, K.BEG]} />
      <BouncerKit rig={cast?.[0]?.rig} f={f} tag={[K.WHAM + 6, K.STAY + 4]} />
      {head && <RainCloud at={v(head.x, head.y + 0.5 + 0.02 * Math.sin(f * 0.2), head.z + 0.03)} f={f} k={cloudK(f)} />}
    </>
  );
};
const SetK: React.FC<{ f: number }> = ({ f }) => <Street f={f} open={doorK(f)} inside={f < K.WHAM ? 1 : 0} />;

export const kickedout2: ClipDef<{ f: number }> = {
  id: 'joke-kickedout2-3d',
  set: 'custom',
  Set: SetK,
  envAt: [0, 1.4, 1.2],
  remap: makeRemap(),
  character: 'blender',
  cast: [bouncerK],
  camera: camDef(
    {
      az: [[0, -8], [K.WHAM, -6], [K.LAND, -10], [K.BEG, -6], [K.SLAM, -10], [K.ALONE, -4], [K.GO0, -10], [CARD, -16], [165, -16]],
      y: [[0, 1.65], [K.LAND, 1.6], [K.BEG, 1.55], [K.ALONE, 1.65], [K.GO0, 1.7], [165, 1.7]],
      dist: [[0, 4.4], [K.WHAM, 4.6], [K.LAND, 4.4], [K.BEG, 3.8], [K.SLAM, 4.2], [K.ALONE, 3.4], [K.CLOUD + 10, 3.6], [K.GO0, 4.4], [CARD, 5.2], [165, 5.4]],
      ty: [[0, 1.2], [K.WHAM, 1.2], [K.LAND, 1.3], [K.ALONE, 1.45], [K.GO0, 1.4], [165, 1.3]],
      tx: [[0, 0.9], [K.WHAM, 0.75], [K.LAND, 0.4], [K.BEG, 0.45], [K.SLAM, 0.5], [K.ALONE, 0.1], [K.GO0, -0.05], [CARD, -0.55], [165, -0.9]],
      tz: [[0, -1.0], [K.WHAM, -0.8], [K.LAND, -0.3], [K.ALONE, 0.0], [165, 0.2]],
      fov: [[0, 40], [165, 40]],
    },
    [[K.WHAM, 0.55], [K.SLAM, 0.45]],
    [K.WHAM, K.SLAM],
  ),
  state: ({ t, f }: Shot) => ({ body: gauravK(t), props: { f } }),
  Props: PropsK as React.FC<{ shot: Shot; props: { f: number }; rig?: RigView; cast?: CastView[] }>,
  words: [
    { f: K.WHAM, text: 'WHAM!', x: 700, y: 760, size: 150, rot: 8, color: '#FFD064', dur: 12 },
    { f: K.STAY, text: 'AND STAY OUT!', x: 660, y: 520, size: 100, rot: 4, color: '#FFD064', dur: 9 },
    { f: K.BEG + 1, text: 'ONE MORE SONG?', x: 380, y: 760, size: 92, rot: -5, color: '#E8C8FF', dur: 13 },
    { f: K.SLAM, text: 'SLAM', x: 760, y: 820, size: 140, rot: -6, color: '#FF8AB0', dur: 12 },
  ],
  shorts: true,
  skirtStiff: 0.5,
  cardLift: 0.1,
  card: { kind: 'ribbon', title: 'KICKED OUT', start: CARD, pts: '0', unit: 'SONGS', caption: 'AND STAY OUT, GAURAV', color: PURPLE, dark: '#5E2A8A', light: '#F0D4FA' },
  fx: fxHits([[K.WHAM, 0.5], [K.SLAM, 0.4]], { bloom: 0.85 }),
};
void noise1;
void blendArm;
