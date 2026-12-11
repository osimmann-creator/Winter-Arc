import React, { useMemo } from 'react';
import * as THREE from 'three';
import { RigView } from '../blender/rig';
import { E, clamp, rng, seg } from '../kit/math';
import { ArmPose, armTrack, blendArm, v } from '../kit/moves';
import { BodySpec, faceTimeline, makeRemap } from '../kit/rig';
import { CastView, ClipDef, Shot } from '../kit/stage';
import { ARM, Box, Sign, Walk, bodyOf, camDef, fxHits, pelvisY, reach, stance, swingArms, walk } from './kit';
import { FONTS, Halo, geo, metric, once, picture, plain, slabs, surface } from './look';
import { Cap, OnHead } from './wear';

// joke-nets-3d · The Nets Game. A subway platform under fluorescent tubes,
// the train in the station with its doors open. Jake and Gaurav sprint down
// the platform (0-46). DING DONG (30): the doors start to close, and shut
// (40) with the two of them still a few steps away. They hit the glass, NOOO!
// (48). The train pulls out (58) and takes off down the tunnel; the wind
// blows flyers past them. Then just the empty track. The board flips to
// NEXT TRAIN 47 MIN (94); "...the nets." Card 122.

const CHIME = 30;
const SHUT0 = 35;
const SHUT = 40;
const ARRIVE = 47;
const GO = 58;
const SLUMP = 90;
const BOARD = 94;
const CARD = 122;

const EDGE = -0.5; // the platform edge, and the train's side
const PURPLE = '#9B4BD6';
const ORANGE = '#F2853A';

/** how far the train has gone (+x) */
const trainX = (f: number) => (f < GO ? 0 : 0.052 * (f - GO) * (f - GO) * 0.5 + 0.004 * (f - GO));
const doorOpen = (f: number) => 1 - E.inOut(seg(f, SHUT0, SHUT));

// ---------------------------------------------------------------- the two of them
type Runner = { W: Walk; stop: [number, number]; seed: number };
const J: Runner = { W: { t0: 2, t1: ARRIVE, from: [-4.9, 0.85], to: [-0.3, 0.0], step: 3.4, run: true, width: 0.12 }, stop: [-0.3, 0.0], seed: 1 };
const G: Runner = { W: { t0: 10, t1: ARRIVE + 3, from: [-5.6, 1.35], to: [0.32, 0.05], step: 3.6, run: true, width: 0.12 }, stop: [0.32, 0.05], seed: 2 };

const glass: ArmPose = { at: [0.2, 0.62, 0.42], axis: [0, 1, 0], pole: [1, -0.6, -0.2], shape: 'open', palm: [0, 0, 1] };
const kneesStand: ArmPose = { at: [0.16, -0.42, 0.42], axis: [0, -1, 0.3], pole: [1, 0.3, -0.4], shape: 'open', palm: [0, -1, 0] };
const onHead: ArmPose = { at: [0.2, 0.98, 0.06], axis: [0, 0, 1], pole: [1, 0.2, -0.6], shape: 'open', palm: [0, -1, 0] };

const jFace = faceTimeline(
  [[0, 'grit'], [CHIME, 'strain'], [SHUT, 'panic'], [ARRIVE + 1, 'pop'], [GO, 'wow'], [GO + 14, 'wince'], [SLUMP, 'wince'], [CARD, 'breath']],
  { blinks: [20, 70, 84, 104] },
);
const gFace = faceTimeline(
  [[0, 'strain'], [CHIME, 'panic'], [ARRIVE + 1, 'pop'], [GO, 'panic'], [GO + 16, 'wince'], [SLUMP, 'strain'], [CARD, 'wince']],
  { blinks: [24, 76, 100] },
);

const runner = (t: number, R: Runner, fc: ReturnType<typeof jFace>, slump: ArmPose, lead: number): BodySpec => {
  const w = walk(t, R.W);
  const arms = swingArms(w.phase, w.speed, true);
  const k = E.inOut(seg(t, R.W.t1 - 4, R.W.t1 + 2)); // settling at the doors
  const yaw = w.yaw + (Math.PI - w.yaw) * k;
  const atGlass = seg(t, R.W.t1 - 1, R.W.t1 + 2) * (1 - seg(t, GO + 2, GO + 8));
  const watch = clamp((t - GO) / 14) * (1 - seg(t, SLUMP - 6, SLUMP));
  const sl = E.inOut(seg(t, SLUMP, SLUMP + 8));
  const armUp = blendArm(blendArm(ARM.hang, glass, atGlass), slump, sl);
  const armL = t < R.W.t1 - 3 ? arms.L : blendArm(arms.L, armUp, k);
  const armR = t < R.W.t1 - 3 ? arms.R : blendArm(arms.R, armUp, k);
  const base = t < R.W.t1 ? w.pelvis : v(R.stop[0], pelvisY(1.0), R.stop[1]);
  const bend = slump === kneesStand ? sl : 0.25 * sl;
  const b = bodyOf({
    pelvis: base.clone().add(v(0, -0.08 * bend + (t >= R.W.t1 && t < R.W.t1 + 4 ? -0.04 * Math.sin(Math.PI * seg(t, R.W.t1, R.W.t1 + 4)) : 0), 0.06 * bend)),
    torso: [(t < R.W.t1 ? 0.3 : 0.12 * atGlass) + 0.65 * bend, yaw + 0.5 * watch * lead, 0],
    armL,
    armR,
    feet: t < R.W.t1 ? w.feet : stance(R.stop[0], R.stop[1], Math.PI, 0.15),
    head: [0.05 + 0.2 * sl * (slump === onHead ? -0.6 : 1), 0.7 * watch, 0],
    face: fc,
    shrug: 0.2 + 0.3 * atGlass,
  });
  // hands flat on the door glass
  if (atGlass > 0.01) {
    reach(b, 'L', v(R.stop[0] - 0.17, 1.32, EDGE - 0.02), atGlass, 'open');
    reach(b, 'R', v(R.stop[0] + 0.17, 1.32, EDGE - 0.02), atGlass, 'open');
  }
  return b;
};
const jake = (t: number) => {
  const fc = jFace(t);
  fc.gaze = t < ARRIVE ? [0.1, 0] : t < GO ? [0, 0.05] : t < SLUMP ? [0.3, 0] : [0, -0.25];
  return runner(t, J, fc, kneesStand, 1);
};
const gaurav = (t: number) => {
  const fc = gFace(t);
  fc.gaze = t < ARRIVE ? [-0.1, 0] : t < GO ? [0, 0.05] : t < SLUMP ? [0.3, 0] : [0, 0.2];
  return runner(t, G, fc, onHead, 1);
};
void armTrack;

// ---------------------------------------------------------------- the train
const sideTex = () =>
  picture('nets-car-side', 1024, 512, (c, w, h) => {
    const g = c.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#D9DDE3');
    g.addColorStop(0.5, '#B9BEC6');
    g.addColorStop(1, '#8E939C');
    c.fillStyle = g;
    c.fillRect(0, 0, w, h);
    c.strokeStyle = 'rgba(80,86,96,0.35)';
    c.lineWidth = 2;
    for (let y = 8; y < h; y += 10) {
      c.beginPath();
      c.moveTo(0, y);
      c.lineTo(w, y);
      c.stroke();
    }
    c.fillStyle = '#E2342D';
    c.fillRect(0, h * 0.64, w, 18);
  });
const Car: React.FC<{ x: number; f: number; num: string }> = ({ x, f, num }) => {
  const side = once('netsSide', () => new THREE.MeshStandardMaterial({ map: sideTex(), metalness: 0.75, roughness: 0.32, envMapIntensity: 1.3 }));
  const win = plain('#BFE3FF', { emissive: '#FFE9C8', emissiveIntensity: 1.1, roughness: 0.1, metalness: 0.2 });
  const L = 6.4;
  const o = doorOpen(f);
  const doors = [-2.1, 0, 2.1];
  return (
    <group position={[x, 0, 0]}>
      {/* the body: a box with the side face toward the platform */}
      <mesh position={[0, 0.8, EDGE - 1.35]} castShadow receiveShadow material={plain('#9EA3AB', { metalness: 0.7, roughness: 0.35 })} geometry={geo('carBody', () => new THREE.BoxGeometry(6.4, 3.3, 2.66))} />
      <mesh position={[0, 0.8, EDGE + 0.005]} material={side} geometry={geo('carSide', () => metric(new THREE.PlaneGeometry(6.4, 3.3), 3.2))} />
      <Box p={[0, 2.5, EDGE - 1.35]} s={[6.3, 0.14, 2.5]} c="#7E838C" r={0.05} o={{ m: 0.7, r: 0.4 }} />
      {/* windows between the doors */}
      {[-3.05, -1.05, 1.05, 3.05].map((wx) => (
        <mesh key={wx} position={[wx * 0.98, 1.35, EDGE + 0.012]} material={win} geometry={geo('carWin', () => new THREE.PlaneGeometry(1.1, 0.72))} />
      ))}
      {doors.map((dx) => (
        <group key={dx} position={[dx, 0, EDGE + 0.02]}>
          {/* the lit doorway behind */}
          <mesh position={[0, 1.02, -0.05]} material={plain('#F6E7CC', { emissive: '#FFE2B0', emissiveIntensity: 1.3 })} geometry={geo('carDoorway', () => new THREE.PlaneGeometry(1.3, 2.0))} />
          {[-1, 1].map((s) => (
            <group key={s} position={[s * (0.33 + 0.62 * o), 1.02, 0.01]}>
              <Box s={[0.64, 2.0, 0.04]} c="#A7ACB4" r={0.01} o={{ m: 0.75, r: 0.3 }} />
              <mesh position={[0, 0.35, 0.022]} material={win} geometry={geo('carDoorWin', () => new THREE.PlaneGeometry(0.42, 0.7))} />
              <Box p={[-s * 0.31, 0, 0.025]} s={[0.03, 1.96, 0.02]} c="#1A1A1A" r={0.008} />
            </group>
          ))}
          {/* the door light: blinking orange while they close */}
          <mesh position={[0, 2.15, 0.03]} material={plain('#3A2A10', { emissive: '#FF9A2A', emissiveIntensity: f >= CHIME && f < SHUT + 2 && Math.floor(f / 3) % 2 === 0 ? 3 : 0.1 })} geometry={geo('doorLight', () => new THREE.CircleGeometry(0.05, 16))} />
        </group>
      ))}
      {/* route bullet and car number */}
      <mesh position={[-2.6, 2.05, EDGE + 0.015]} material={plain('#E2342D', { emissive: '#E2342D', emissiveIntensity: 0.5 })} geometry={geo('bullet', () => new THREE.CircleGeometry(0.16, 32))} />
      <Sign p={[-2.6, 2.05, EDGE + 0.02]} w={0.24} h={0.24} text="2" bg="#E2342D" fg="#FFFFFF" depth={0.002} border={null} radius={120} />
      <Sign p={[2.75, 2.05, EDGE + 0.02]} w={0.4} h={0.14} text={num} bg="#1C1C22" fg="#FFFFFF" depth={0.002} border={null} />
      {/* the undercarriage */}
      <Box p={[0, -0.85, EDGE - 1.35]} s={[5.8, 0.5, 2.2]} c="#202024" r={0.04} />
      {[-2.2, 2.2].map((wx) => (
        <group key={wx}>
          {[-1, 1].map((s) => (
            <mesh key={s} position={[wx + s * 0.5, -1.0, EDGE - 0.75]} rotation={[Math.PI / 2, 0, (f - GO) * 0.3 * (f > GO ? 1 : 0)]} material={plain('#2A2A2E', { metalness: 0.8, roughness: 0.4 })} geometry={geo('wheel', () => new THREE.CylinderGeometry(0.3, 0.3, 0.1, 20))} />
          ))}
        </group>
      ))}
      {L > 0 && <pointLight position={[0, 1.4, EDGE - 0.6]} color="#FFE2B0" intensity={3.5} distance={4} decay={2} />}
    </group>
  );
};

// ---------------------------------------------------------------- the station
const tileTex = () =>
  picture('nets-tile', 512, 512, (c, w, h, r) => {
    c.fillStyle = '#C9C6BE';
    c.fillRect(0, 0, w, h);
    const tw = 64;
    const th = 32;
    for (let y = 0; y < h; y += th)
      for (let x = 0; x < w; x += tw) {
        const l = 232 + r() * 14;
        c.fillStyle = `rgb(${l},${l - 2},${l - 8})`;
        c.fillRect(x + 2, y + 2, tw - 4, th - 4);
        c.fillStyle = 'rgba(255,255,255,0.5)';
        c.fillRect(x + 4, y + 4, tw - 12, 3);
      }
  });
const nameTex = () =>
  picture('nets-name', 1024, 160, (c, w, h) => {
    c.fillStyle = '#1C1C22';
    c.fillRect(0, 0, w, h);
    c.strokeStyle = '#E0C070';
    c.lineWidth = 8;
    c.strokeRect(8, 8, w - 16, h - 16);
    c.fillStyle = '#FFFFFF';
    c.font = `88px ${FONTS.title}`;
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText('BARCLAYS CTR', w / 2, h / 2 + 4);
  });
const Flyers: React.FC<{ f: number }> = ({ f }) => {
  const papers = useMemo(() => {
    const r = rng(77);
    return Array.from({ length: 9 }, () => ({ x0: -2.5 + r() * 2.0, z: 0.1 + r() * 1.2, f0: GO + 2 + r() * 10, spin: 3 + r() * 6, c: ['#FFFFFF', '#FFE79A', '#FF9A9A'][Math.floor(r() * 3)] }));
  }, []);
  return (
    <>
      {papers.map((p, i) => {
        const a = (f - p.f0) / 22;
        if (a < 0 || a > 1) return null;
        return (
          <mesh key={i} position={[p.x0 + 5 * a, 0.08 + 1.3 * Math.sin(Math.PI * a) * (0.6 + (i % 3) * 0.2), p.z - 0.6 * a]} rotation={[a * p.spin, a * p.spin * 0.7, a * 2]} material={plain(p.c, { side: THREE.DoubleSide, roughness: 0.9 })} geometry={geo('flyer', () => new THREE.PlaneGeometry(0.2, 0.28))} />
        );
      })}
    </>
  );
};

const NetsProps: React.FC<{ shot: Shot; props: { f: number }; rig?: RigView; cast?: CastView[] }> = ({ props: { f }, rig, cast }) => {
  const jHead = rig?.head;
  const gHead = cast?.[0]?.rig?.head;
  const x = trainX(f);
  const out = 1 - seg(f, CARD - 6, CARD);
  return (
    <>
      {x < 30 && [0, -6.7, -13.4].map((cx, i) => <Car key={i} x={cx + x} f={f} num={['8412', '8413', '8414'][i]} />)}
      <Flyers f={f} />
      <OnHead head={gHead} at={[0, 0.07, -0.01]} rot={[-0.12, 0, 0]}>
        <Cap c="#141414" dark="#FFFFFF" />
      </OnHead>
      {jHead && (
        <group position={[jHead.pos.x, jHead.pos.y + 0.38, jHead.pos.z]} scale={E.back(seg(f, 2, 7)) * out}>
          <Sign w={0.46} h={0.15} text="JAKE" bg={ORANGE} fg="#FFFFFF" depth={0.03} glow={0.2} radius={40} />
        </group>
      )}
      {gHead && (
        <group position={[gHead.pos.x, gHead.pos.y + 0.44, gHead.pos.z]} scale={E.back(seg(f, 6, 11)) * out}>
          <Sign w={0.6} h={0.15} text="GAURAV" bg={PURPLE} fg="#FFFFFF" depth={0.03} glow={0.2} radius={40} />
        </group>
      )}
    </>
  );
};

const Set: React.FC<{ f: number }> = ({ f }) => {
  const floor = surface('netsFloor', slabs({ base: '#8E8A84', seed: 31 }), { roughness: 0.6, bumpScale: 0.4, envMapIntensity: 0.8 });
  const tile = once('netsTile', () => {
    const t = tileTex();
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    return new THREE.MeshStandardMaterial({ map: t, roughness: 0.25, envMapIntensity: 1.2 });
  });
  const name = once('netsName', () => new THREE.MeshStandardMaterial({ map: nameTex(), roughness: 0.4, emissive: '#ffffff', emissiveMap: nameTex(), emissiveIntensity: 0.25 }));
  const tube = plain('#FFFFFF', { emissive: '#EAF4FF', emissiveIntensity: 3 });
  const flicker = f > GO && f < GO + 20 && Math.sin(f * 2.3) > 0.6 ? 0.7 : 1;
  const next = f >= BOARD ? '47 MIN' : f >= GO + 6 ? '--' : 'NOW';
  const flip = f >= BOARD ? E.back(seg(f, BOARD, BOARD + 4)) : 1;
  return (
    <>
      <color attach="background" args={['#050608']} />
      <fog attach="fog" args={['#0A0C10', 9, 24]} />
      {/* light: cold fluorescent tubes down the platform, a dim hemisphere, warm spill from the train */}
      <hemisphereLight args={['#9AA8C0', '#2A2620', 0.9]} />
      {[-4, -1.3, 1.4, 4.1].map((x) => (
        <pointLight key={x} position={[x, 2.8, 0.7]} color="#E8F2FF" intensity={7 * flicker} distance={0} decay={2} castShadow={x === -1.3} shadow-mapSize={[1024, 1024]} />
      ))}
      <directionalLight position={[2, 4, 5]} color="#C8D4FF" intensity={0.5} />
      {/* the platform: floor, yellow edge, the back wall with benches, the ceiling and tubes */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, 1.5 + EDGE / 2 + 0.75]} material={floor} receiveShadow geometry={geo('netsFloorGeo', () => metric(new THREE.PlaneGeometry(24, 4.5), 1.8))} />
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.004, EDGE + 0.3]} material={plain('#F2C530', { roughness: 0.6 })} receiveShadow geometry={geo('netsEdge', () => new THREE.PlaneGeometry(24, 0.5))} />
      <Box p={[0, -0.6, EDGE - 0.02]} s={[24, 1.2, 0.06]} c="#3A3632" r={0.01} />
      <mesh position={[0, 1.6, 3.4]} rotation={[0, Math.PI, 0]} material={tile} geometry={geo('netsBackWall', () => metric(new THREE.PlaneGeometry(24, 3.2), 2.4))} />
      <mesh position={[0, 1.6, -3.5]} material={tile} geometry={geo('netsFarWall', () => metric(new THREE.PlaneGeometry(24, 5.6), 2.4))} />
      {[-6, 0, 6].map((x) => (
        <mesh key={x} position={[x, 2.1, -3.48]} material={name} geometry={geo('netsNameGeo', () => new THREE.PlaneGeometry(2.4, 0.38))} />
      ))}
      {[-3, 3].map((x) => (
        <mesh key={x} position={[x, 2.1, 3.38]} rotation={[0, Math.PI, 0]} material={name} geometry={geo('netsNameGeo', () => new THREE.PlaneGeometry(2.4, 0.38))} />
      ))}
      <mesh position={[0, 3.2, 0]} rotation={[Math.PI / 2, 0, 0]} material={plain('#2A2A30', { roughness: 0.9 })} geometry={geo('netsCeil', () => new THREE.PlaneGeometry(24, 7))} />
      {[-4, -1.3, 1.4, 4.1].map((x) => (
        <group key={x} position={[x, 3.0, 0.7]}>
          <Box s={[1.3, 0.06, 0.16]} c="#3A3A40" r={0.01} />
          <mesh position={[0, -0.04, 0]} material={tube} geometry={geo('tubeGeo', () => new THREE.BoxGeometry(1.2, 0.04, 0.06))} />
          <Halo p={[0, -0.1, 0]} s={0.9} c="#EAF4FF" i={0.35 * flicker} id="netsTube" />
        </group>
      ))}
      {/* green steel columns between the tracks, and on the platform */}
      {[-7.5, -3.5, 0.5, 4.5, 8.5].map((x) => (
        <group key={x}>
          <Box p={[x, 0.4, -3.0]} s={[0.22, 5.2, 0.22]} c="#2E6B4A" r={0.01} o={{ r: 0.5, m: 0.3 }} />
          <Box p={[x + 1.8, 1.6, 2.3]} s={[0.22, 3.2, 0.22]} c="#2E6B4A" r={0.01} o={{ r: 0.5, m: 0.3 }} />
        </group>
      ))}
      {[-4.5, 0.6, 5.2].map((x) => (
        <group key={x} position={[x, 0, 3.0]}>
          <Box p={[0, 0.45, 0]} s={[1.6, 0.06, 0.42]} c="#7A5A3A" r={0.01} />
          <Box p={[0, 0.75, 0.2]} s={[1.6, 0.5, 0.05]} c="#7A5A3A" r={0.01} />
          {[-0.7, 0.7].map((s) => (
            <Box key={s} p={[s, 0.22, 0]} s={[0.06, 0.44, 0.38]} c="#2A2A30" r={0.01} />
          ))}
        </group>
      ))}
      {/* the track: ballast, sleepers, rails, the third rail */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -1.2, -2.0]} material={plain('#2A2724', { roughness: 1 })} receiveShadow geometry={geo('netsPit', () => new THREE.PlaneGeometry(24, 3.1))} />
      {Array.from({ length: 30 }, (_, i) => (
        <Box key={i} p={[-12 + i * 0.8, -1.16, -1.85]} s={[0.2, 0.08, 2.0]} c="#4A3A2C" r={0.01} shadow={false} />
      ))}
      {[-1.15, -2.55].map((z) => (
        <Box key={z} p={[0, -1.07, z]} s={[24, 0.1, 0.07]} c="#9A9AA2" r={0.01} o={{ m: 0.9, r: 0.25 }} shadow={false} />
      ))}
      <Box p={[0, -0.98, -3.05]} s={[24, 0.12, 0.14]} c="#5A4A30" r={0.01} shadow={false} />
      {/* the next-train board hanging over the platform */}
      <group position={[0.4, 2.55, 1.15]}>
        <Box p={[0, 0.3, 0]} s={[0.03, 0.3, 0.03]} c="#3A3A40" r={0.005} />
        <Box s={[1.1, 0.42, 0.1]} c="#111116" r={0.02} />
        {[1, -1].map((s) => (
          <group key={s} position={[0, 0, s * 0.055]} rotation={[0, s > 0 ? 0 : Math.PI, 0]}>
            <Sign p={[0, 0.11, 0]} w={0.9} h={0.12} text="NEXT TRAIN" bg="#111116" fg="#FFB04A" depth={0.002} border={null} glow={0.6} />
            <group position={[0, -0.07, 0]} scale={[1, flip, 1]}>
              <Sign w={0.9} h={0.2} text={next} bg="#111116" fg={f >= BOARD ? '#FF5A4A' : '#7CFF8A'} depth={0.002} border={null} glow={0.8} />
            </group>
          </group>
        ))}
      </group>
      {/* the poster for the game on the wall */}
      <Sign p={[-2.2, 1.55, 3.37]} rot={[0, Math.PI, 0]} w={0.9} h={1.2} text="NETS TONIGHT" bg="#141414" fg="#FFFFFF" depth={0.01} size={0.5} />
    </>
  );
};

export const nets: ClipDef<{ f: number }> = {
  id: 'joke-nets-3d',
  set: 'custom',
  Set,
  envAt: [0, 1.4, 0.5],
  remap: makeRemap(),
  character: 'blender',
  cast: [({ t }) => gaurav(t)],
  camera: camDef(
    {
      az: [[0, 72], [CHIME - 4, 64], [CHIME, 30], [SHUT, 24], [ARRIVE, 40], [GO - 2, 46], [GO + 2, 20], [GO + 20, 12], [SLUMP - 6, 12], [SLUMP - 2, 180], [165, 180]],
      y: [[0, 1.5], [CHIME, 1.6], [ARRIVE, 1.45], [GO + 4, 1.5], [SLUMP - 6, 1.5], [SLUMP - 2, 1.35], [165, 1.4]],
      dist: [[0, 4.2], [CHIME - 4, 4.0], [CHIME, 5.0], [SHUT, 4.6], [ARRIVE, 3.6], [GO - 2, 3.6], [GO + 2, 5.0], [GO + 20, 5.6], [SLUMP - 6, 5.6], [SLUMP - 2, 4.0], [CARD, 3.7], [165, 3.9]],
      ty: [[0, 1.15], [CHIME, 1.35], [ARRIVE, 1.3], [GO + 4, 1.2], [SLUMP - 2, 1.15], [165, 1.2]],
      tx: [[0, -3.6], [CHIME - 4, -2.4], [CHIME, -2.0], [SHUT, -1.0], [ARRIVE, 0.0], [GO + 2, 0.0], [GO + 20, 0.3], [SLUMP - 6, 0.2], [SLUMP - 2, 0.0], [165, 0.0]],
      tz: [[0, 0.6], [CHIME, 0.1], [ARRIVE, -0.1], [GO + 2, -0.4], [SLUMP - 6, -0.6], [SLUMP - 2, 0.1], [165, 0.2]],
      fov: [[0, 40], [165, 40]],
    },
    [[SHUT, 0.25], [ARRIVE, 0.4], [GO, 0.3], [GO + 8, 0.3]],
    [ARRIVE],
  ),
  state: ({ t, f }: Shot) => ({ body: jake(t), props: { f } }),
  Props: NetsProps,
  words: [
    { f: CHIME, text: 'DING DONG', x: 720, y: 600, size: 110, rot: 6, dur: 14 },
    { f: ARRIVE + 1, text: 'NOOO!', x: 330, y: 620, size: 150, rot: -8, color: '#FF9A3D', dur: 14 },
    { f: GO + 6, text: 'WHOOSH', x: 760, y: 1180, size: 150, rot: -4, dur: 18 },
    { f: BOARD - 1, text: '...the nets.', x: 540, y: 1560, size: 90, rot: -3, dur: 26 },
  ],
  shorts: true,
  cardLift: 0.12,
  card: { kind: 'ribbon', title: 'THE NETS GAME', start: CARD, pts: '7', unit: 'MISSED', caption: 'MISSED 7 = MISSED THE TRAIN', color: '#2A2A2A', dark: '#111111', light: '#E0E0E0' },
  fx: fxHits([[SHUT, 0.25], [ARRIVE, 0.35]], { bloom: 0.7 }),
};
