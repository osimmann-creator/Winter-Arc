import React, { useMemo } from 'react';
import * as THREE from 'three';
import { RigView } from '../blender/rig';
import { E, clamp, rng, seg } from '../kit/math';
import { ArmPose, armTrack, blendArm, v } from '../kit/moves';
import { BodySpec, Pose, faceTimeline, makeRemap } from '../kit/rig';
import { CastView, ClipDef, Shot } from '../kit/stage';
import { ARM, Box, Cyl, Sign, Sky, Tree, bodyOf, camDef, chestOf, fxHits, pelvisY, placer, reach, stance } from './kit';
import { Cone, FONTS, Halo, Puff, Puffs, geo, metric, once, picture, planks, plain, surface } from './look';
import { Beanie, Cap, OnHead } from './wear';

// joke-satellite-3d · Satellite House. A backyard deck at night under string
// lights. Connor and two of the boys clink bottles (CHEERS! 10). Connor
// checks his watch (32): gotta head home. He thumbs the strap of a jetpack,
// it lights (46) and he blasts off (50) while the boys stare up. Cut to space
// (66): the Earth below, and a little house on a satellite with solar wings.
// Connor flies up to it (76) and lands on the porch (96), beer still in hand:
// "made it. see u guys". Card 122: 22K MILES.

const CLINK = 10;
const WATCH = 32;
const IGNITE = 46;
const LIFT = 50;
const SPACE = 66;
const ARRIVE = 96;
const CARD = 122;

const BLUE = '#2F66E6';
const TOAST = v(0, 1.48, 0.12);

// ---------------------------------------------------------------- Connor
const hold: ArmPose = { at: [0.2, 0.3, 0.32], axis: [0, 1, 0], pole: [1, -0.6, -0.2], shape: 'grip', palm: [-1, 0, 0.2] };
const sip: ArmPose = { at: [0.05, 0.66, 0.2], axis: [0, 1, -0.5], pole: [1, -0.6, -0.2], shape: 'grip', palm: [-1, 0, 0] };
const watch: ArmPose = { at: [-0.02, 0.4, 0.36], axis: [1, 0, 0], pole: [1, -0.8, 0], shape: 'fist', palm: [0, 1, 0] };
const strap: ArmPose = { at: [0.12, 0.5, 0.14], axis: [0, 1, 0], pole: [1, -0.6, -0.2], shape: 'fist' };
const fistUp: ArmPose = { at: [0.22, 1.16, 0.12], axis: [0, 1, 0], pole: [1, -0.3, -0.3], shape: 'fist' };
const raiseBeer: ArmPose = { at: [0.3, 0.95, 0.24], axis: [0, 1, 0], pole: [1, -0.4, -0.3], shape: 'grip', palm: [-1, 0, 0] };
const cArmR = armTrack([[0, hold], [CLINK + 4, hold, 4], [18, sip, 5], [26, hold, 5], [ARRIVE + 2, hold, 1], [ARRIVE + 6, sip, 5], [108, raiseBeer, 6]]);
const cArmL = armTrack([[0, ARM.hang], [WATCH - 4, ARM.hang, 1], [WATCH, watch, 4], [40, strap, 4], [IGNITE + 2, ARM.hang, 3], [LIFT, fistUp, 3], [ARRIVE - 4, fistUp, 1], [ARRIVE, ARM.wide, 4], [ARRIVE + 10, ARM.hips, 6]]);
const cFace = faceTimeline(
  [[0, 'grin'], [CLINK, 'happy'], [20, 'smile'], [WATCH, 'focus'], [WATCH + 6, 'wince'], [40, 'cocky'], [IGNITE, 'wow'], [LIFT + 2, 'grit'], [SPACE, 'cocky'], [ARRIVE, 'happy'], [CARD, 'grin']],
  { blinks: [8, 28, 58, 84, 112] },
);

/** where Connor's pelvis is in the deck part: on the deck, then rising */
const liftY = (t: number) => (t < LIFT ? 0 : 0.06 * (t - LIFT) * (t - LIFT) * 0.5 + 0.05 * (t - LIFT));
/** the flight path in space, from far below to just over the porch */
const FLY0 = v(-2.4, -7.5, 1.6);
const PORCH = 0.14; // the porch deck's top
const FLY1 = v(0.05, PORCH + pelvisY(1.0) + 0.02, 0.55);
const flyAt = (t: number) => {
  const k = E.out(seg(t, SPACE + 4, ARRIVE));
  const p = FLY0.clone().lerp(FLY1, k);
  p.x += Math.sin(Math.PI * k) * 1.2;
  p.z += Math.sin(Math.PI * k) * 0.6;
  return p;
};

const connor = (t: number): BodySpec => {
  const fc = cFace(t);
  const crouch = t >= IGNITE - 2 && t < LIFT ? 0.05 * Math.sin(Math.PI * seg(t, IGNITE - 2, LIFT)) : 0;
  const shake = t >= IGNITE && t < LIFT + 4 ? 0.012 * Math.sin(t * 4.1) : 0;
  let pel: THREE.Vector3;
  let feet;
  let lean = 0.04;
  let yaw = 0;
  if (t < SPACE) {
    const y = liftY(t);
    pel = v(shake, pelvisY(1.0) - crouch + y, 0);
    if (y < 0.02) feet = stance(0, 0, 0, 0.17);
    else {
      const P = placer(0, 0, 0);
      const dangle = clamp(y / 0.4);
      feet = {
        L: { at: P(0.12 - 0.04 * dangle, 0.12 + y - 0.02 * dangle, -0.04 * dangle), yaw: 0.1, pitch: 0.5 * dangle },
        R: { at: P(-0.12 + 0.04 * dangle, 0.1 + y + 0.04 * dangle, 0.02 - 0.08 * dangle), yaw: -0.1, pitch: 0.6 * dangle },
      };
    }
  } else if (t < ARRIVE) {
    const p = flyAt(t);
    pel = p;
    lean = -0.12;
    yaw = 0.3 * (1 - seg(t, ARRIVE - 10, ARRIVE));
    const P = placer(p.x, p.z, yaw);
    feet = {
      L: { at: P(0.1, p.y - 0.92, -0.06).setY(p.y - 0.92), yaw: yaw + 0.1, pitch: 0.55 },
      R: { at: P(-0.1, p.y - 0.88, 0.02).setY(p.y - 0.88), yaw: yaw - 0.1, pitch: 0.65 },
    };
  } else {
    const land = t < ARRIVE + 5 ? 0.06 * Math.sin(Math.PI * seg(t, ARRIVE, ARRIVE + 5)) : 0;
    pel = v(FLY1.x, PORCH + pelvisY(1.0) - land, FLY1.z);
    feet = stance(FLY1.x, FLY1.z, 0, 0.17);
    feet.L.at.y += PORCH;
    feet.R.at.y += PORCH;
  }
  const lookWatch = t >= WATCH && t < 40 ? 1 : 0;
  fc.gaze = lookWatch ? [-0.1, -0.5] : t < WATCH ? [t < 20 ? -0.2 : 0.25, 0] : t >= LIFT && t < SPACE ? [0, 0.4] : [0, 0];
  const b = bodyOf({
    pelvis: pel,
    torso: [lean + 0.08 * lookWatch, yaw, 0],
    armL: cArmL(t),
    armR: cArmR(t),
    feet: feet!,
    head: [lookWatch ? 0.35 : t >= LIFT && t < SPACE ? -0.3 : 0, lookWatch ? 0.15 : 0, 0],
    face: fc,
    shrug: 0.12,
  });
  const k = t < CLINK ? E.inOut(seg(t, CLINK - 5, CLINK)) : 1 - E.inOut(seg(t, CLINK, CLINK + 5));
  if (k > 0.001) reach(b, 'R', TOAST.clone().add(v(0.05, 0, 0.03)), k, 'grip');
  return b;
};

// ---------------------------------------------------------------- the boys
type Bro = { x: number; z: number; yaw: number; seed: number };
const B1: Bro = { x: -0.72, z: -0.3, yaw: 0.65, seed: 1 };
const B2: Bro = { x: 0.74, z: -0.32, yaw: -0.65, seed: 2 };
const wave: ArmPose = { at: [0.5, 1.0, 0.24], axis: [0, 1, 0], pole: [1, -0.4, -0.3], shape: 'open', palm: [0, 0, 1] };
const bFace = faceTimeline([[0, 'happy'], [CLINK, 'grin'], [WATCH + 4, 'smile'], [IGNITE, 'wow'], [LIFT + 4, 'pop'], [SPACE, 'wow']], { blinks: [14, 36, 60] });
const bro = (t: number, B: Bro, armR: (t: number) => ArmPose, armL: (t: number) => ArmPose): BodySpec => {
  if (t >= SPACE) {
    // off in the other scene
    return bodyOf({ pelvis: v(60 + B.seed, pelvisY(1.0), 0), torso: [0, 0, 0], armL: ARM.hang, armR: ARM.hang, feet: stance(60 + B.seed, 0, 0, 0.17), face: bFace(t) });
  }
  const up = seg(t, LIFT, LIFT + 6);
  const fc = bFace(t + B.seed * 3);
  fc.gaze = t < LIFT ? [B.seed === 1 ? 0.3 : -0.3, 0] : [0, 0.5];
  const P = placer(B.x, B.z, B.yaw);
  const b = bodyOf({
    pelvis: P(0, pelvisY(1.0) - 0.04 * Math.sin(Math.PI * seg(t, IGNITE, IGNITE + 6)), -0.05 * up),
    torso: [0.03 - 0.12 * up, B.yaw - 0.4 * up * (B.seed === 1 ? 1 : -1), 0],
    armL: armL(t),
    armR: armR(t),
    feet: stance(B.x, B.z, B.yaw, 0.17),
    head: [-0.45 * up, 0, 0.1 * up * (B.seed === 1 ? 1 : -1)],
    face: fc,
    shrug: 0.15 + 0.25 * seg(t, IGNITE, IGNITE + 4),
  });
  const k = t < CLINK ? E.inOut(seg(t, CLINK - 5, CLINK)) : 1 - E.inOut(seg(t, CLINK, CLINK + 5));
  if (k > 0.001) reach(b, 'R', TOAST.clone().add(v(B.seed === 1 ? -0.06 : 0.06, 0.02, -0.02)), k, 'grip');
  return b;
};
const b1R = armTrack([[0, hold], [CLINK + 4, hold, 4], [IGNITE, hold, 1], [IGNITE + 3, ARM.surrender, 4]]);
const b1L = armTrack([[0, ARM.hang], [IGNITE, ARM.hang, 1], [IGNITE + 3, ARM.panic, 4], [LIFT + 8, wave, 4]]);
const b2R = armTrack([[0, hold], [CLINK + 4, hold, 4], [22, sip, 5], [30, hold, 5], [IGNITE + 2, hold, 1], [LIFT + 6, ARM.point, 4]]);
const b2L = armTrack([[0, ARM.hips], [IGNITE, ARM.hips, 1], [IGNITE + 3, ARM.panic, 4]]);

// ---------------------------------------------------------------- props
const Beer: React.FC = () => (
  <group>
    <mesh position={[0, -0.02, 0]} material={plain('#5A2E0E', { roughness: 0.15, metalness: 0.1, envMapIntensity: 1.6, emissive: '#3A1A06', emissiveIntensity: 0.3 })} geometry={geo('satBeer', () => new THREE.LatheGeometry([[0, 0], [0.03, 0], [0.032, 0.01], [0.032, 0.12], [0.014, 0.17], [0.012, 0.21], [0, 0.21]].map(([x, y]) => new THREE.Vector2(x, y)), 16))} castShadow />
    <mesh position={[0, 0.05, 0]} material={plain('#F4E3B0', { roughness: 0.6 })} geometry={geo('satLabel', () => new THREE.CylinderGeometry(0.0325, 0.0325, 0.05, 16, 1, true))} />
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

const Jetpack: React.FC<{ pose: Pose; f: number }> = ({ pose, f }) => {
  const back = chestOf(pose).add(v(0, -0.02, -0.19).applyQuaternion(pose.torsoQ));
  const on = f >= IGNITE && f < ARRIVE + 1;
  const flick = 0.85 + 0.15 * Math.sin(f * 2.7) + 0.1 * Math.sin(f * 5.3);
  const big = f >= LIFT ? 1 : 0.5 * seg(f, IGNITE, IGNITE + 3);
  return (
    <group position={back} quaternion={pose.torsoQ}>
      <Box p={[0, 0, -0.06]} s={[0.3, 0.36, 0.12]} c="#C8CDD6" r={0.04} o={{ m: 0.75, r: 0.3 }} />
      {[-1, 1].map((s) => (
        <group key={s} position={[s * 0.1, -0.04, -0.15]}>
          <Cyl r={0.06} h={0.42} c="#E2384D" o={{ m: 0.4, r: 0.3 }} />
          <mesh position={[0, 0.23, 0]} material={plain('#E2384D', { metalness: 0.4, roughness: 0.3 })} geometry={geo('satCap', () => new THREE.SphereGeometry(0.06, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2))} />
          <Cyl p={[0, -0.24, 0]} r={0.045} r2={0.06} h={0.08} c="#3A3A40" o={{ m: 0.8, r: 0.35 }} />
          {on && (
            <>
              <Cone from={[0, -0.28, 0]} to={[0, -0.28 - 0.7 * big * flick, 0]} r={0.09 * (0.6 + 0.4 * big)} r0={0.05} color="#FFB347" k={1.6} />
              <Cone from={[0, -0.28, 0]} to={[0, -0.28 - 0.38 * big * flick, 0]} r={0.05} r0={0.035} color="#FFF4C8" k={2.2} />
              <Halo p={[0, -0.36 - 0.1 * big, 0]} s={0.5 * big + 0.15} c="#FF9A3A" i={0.75 * flick} id={`satFl${s}`} />
            </>
          )}
        </group>
      ))}
      {on && <pointLight position={[0, -0.5, -0.2]} color="#FFA040" intensity={2.2 * flick * (0.4 + big)} distance={2.6} decay={2} />}
    </group>
  );
};

const SatProps: React.FC<{ shot: Shot; pose: Pose; props: { f: number }; rig?: RigView; cast?: CastView[] }> = ({ pose, props: { f }, rig, cast }) => {
  const head = rig?.head;
  const out = 1 - seg(f, CARD - 6, CARD);
  const blast: Puff[] = useMemo(
    () => [
      ...[-1, 1].map((s, i) => ({ at: v(s * 0.1, 0.05, -0.2), f0: IGNITE, dir: v(s * 1.6, 0.1, 0.4), life: 26, size: 0.22, grow: 3.2, alpha: 0.5, n: 10, rise: 0.25, seed: 900 + i })),
      { at: v(0, 0.05, -0.2), f0: LIFT, dir: v(0, 0.4, 0.8), life: 30, size: 0.3, grow: 3.6, alpha: 0.45, n: 12, rise: 0.3, seed: 905 },
    ],
    [],
  );
  const landPuff: Puff[] = useMemo(() => [-1, 1].map((s, i) => ({ at: v(FLY1.x + s * 0.2, 0.22, FLY1.z), f0: ARRIVE, dir: v(s * 1.2, 0.1, 0.3), life: 18, size: 0.12, grow: 2.6, alpha: 0.4, n: 6, rise: 0.1, seed: 920 + i })), []);
  return (
    <>
      <Jetpack pose={pose} f={f} />
      <InHand s={rig?.sockets.R} />
      {f < SPACE && cast?.map((c, i) => <InHand key={i} s={c.rig?.sockets.R} />)}
      {f < SPACE && <Puffs f={f} puffs={blast} tint={[1.05, 1.0, 0.98]} />}
      {f >= SPACE && <Puffs f={f} puffs={landPuff} tint={[1.0, 1.0, 1.05]} />}
      {f < SPACE && cast?.[0]?.rig?.head && (
        <OnHead head={cast[0].rig.head} at={[0, 0.07, -0.01]} rot={[-0.12, 0, 0]}>
          <Cap c="#E2384D" dark="#FFFFFF" />
        </OnHead>
      )}
      {f < SPACE && cast?.[1]?.rig?.head && (
        <OnHead head={cast[1].rig.head} at={[0, 0.05, -0.02]} rot={[-0.1, 0, 0]}>
          <Beanie c="#2FA36B" dark="#1F7A4D" />
        </OnHead>
      )}
      {head && (f < LIFT + 4 || f >= ARRIVE + 2) && (
        <group position={[head.pos.x, head.pos.y + 0.42, head.pos.z]} scale={(f < LIFT + 4 ? E.back(seg(f, 3, 8)) * (1 - seg(f, LIFT, LIFT + 4)) : E.back(seg(f, ARRIVE + 2, ARRIVE + 7))) * out}>
          <Sign w={0.62} h={0.15} text="CONNOR" bg={BLUE} fg="#FFFFFF" depth={0.03} glow={0.2} radius={40} />
        </group>
      )}
    </>
  );
};

// ---------------------------------------------------------------- the deck
const StringLights: React.FC<{ f: number }> = ({ f }) => {
  const bulbs = useMemo(() => {
    const out: { p: THREE.Vector3; c: string }[] = [];
    const runs: [THREE.Vector3, THREE.Vector3][] = [
      [v(-2.6, 2.7, -1.6), v(2.6, 2.7, -1.6)],
      [v(-2.6, 2.7, -1.6), v(-2.2, 2.5, 1.6)],
      [v(2.6, 2.7, -1.6), v(2.2, 2.5, 1.6)],
    ];
    const cols = ['#FFD27A', '#FFB46A', '#FFE9B0'];
    runs.forEach(([a, b], r) => {
      for (let i = 0; i <= 14; i++) {
        const k = i / 14;
        const p = a.clone().lerp(b, k);
        p.y -= Math.sin(Math.PI * k) * 0.38;
        out.push({ p, c: cols[(i + r) % 3] });
      }
    });
    return out;
  }, []);
  return (
    <>
      {bulbs.map((b, i) => (
        <group key={i} position={b.p}>
          <mesh material={plain(b.c, { emissive: b.c, emissiveIntensity: 2.4 })} geometry={geo('satBulb', () => new THREE.SphereGeometry(0.035, 10, 8))} />
          <Halo p={[0, 0, 0]} s={0.32} c={b.c} i={0.55 + 0.1 * Math.sin(f * 0.3 + i)} id={`satBulb${i % 3}`} />
        </group>
      ))}
    </>
  );
};

const Deck: React.FC<{ f: number }> = ({ f }) => {
  const wood = surface('satDeck', planks({ hue: 26, light: 38, seed: 13, n: 10 }), { roughness: 0.62, bumpScale: 0.5 });
  const siding = once('satSiding', () => {
    const t = picture('sat-siding', 256, 256, (c, w, h, r) => {
      c.fillStyle = '#3E5468';
      c.fillRect(0, 0, w, h);
      for (let y = 0; y < h; y += 32) {
        c.fillStyle = `rgba(255,255,255,${0.05 + r() * 0.04})`;
        c.fillRect(0, y, w, 4);
        c.fillStyle = 'rgba(0,0,0,0.25)';
        c.fillRect(0, y + 28, w, 4);
      }
    });
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(4, 2);
    return new THREE.MeshStandardMaterial({ map: t, roughness: 0.8 });
  });
  const flare = f >= IGNITE ? clamp((f - IGNITE) / 3) * Math.exp(-Math.max(0, f - LIFT - 4) / 10) : 0;
  return (
    <>
      <Sky top="#050A1E" mid="#16224A" low="#2A2F50" stars={260} moon={[-9, 14, -26]} />
      <fog attach="fog" args={['#121834', 9, 30]} />
      <hemisphereLight args={['#5A6FB0', '#2A2018', 0.55]} />
      <directionalLight position={[-6, 10, -8]} color="#9FB4FF" intensity={0.9} />
      <pointLight position={[0, 2.5, -0.4]} color="#FFC77A" intensity={7} distance={0} decay={2} castShadow shadow-mapSize={[1024, 1024]} shadow-bias={-0.0008} shadow-normalBias={0.05} />
      <pointLight position={[0, 1.6, 2.2]} color="#FFD9A0" intensity={2.5} distance={6} decay={2} />
      <pointLight position={[0, 0.3, -0.1]} color="#FF9A3A" intensity={12 * flare} distance={5} decay={2} />
      {/* the deck and the yard */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, 0]} material={wood} receiveShadow geometry={geo('satDeckGeo', () => metric(new THREE.PlaneGeometry(6.4, 4.4), 1.6))} />
      <Box p={[0, -0.12, 0]} s={[6.4, 0.22, 4.4]} c="#6A4A30" r={0.01} />
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.2, 0]} material={plain('#1E2A1C', { roughness: 1 })} receiveShadow geometry={geo('satLawn', () => new THREE.PlaneGeometry(60, 60))} />
      {/* railing */}
      {[-3.15, 3.15].map((x) => (
        <group key={x}>
          <Box p={[x, 0.95, 0]} s={[0.08, 0.06, 4.3]} c="#8A6444" r={0.01} />
          {Array.from({ length: 12 }, (_, i) => (
            <Box key={i} p={[x, 0.48, -2.05 + i * 0.37]} s={[0.05, 0.92, 0.05]} c="#8A6444" r={0.005} />
          ))}
        </group>
      ))}
      {/* the back of the house: siding, a glowing window, the sliding door */}
      <mesh position={[0, 1.8, -2.25]} material={siding} geometry={geo('satWall', () => new THREE.PlaneGeometry(8, 3.8))} />
      <group position={[-1.6, 1.55, -2.23]}>
        <Box s={[1.2, 1.0, 0.06]} c="#EDE6D8" r={0.01} />
        <mesh position={[0, 0, 0.035]} material={plain('#FFD9A0', { emissive: '#FFC47A', emissiveIntensity: 1.2 })} geometry={geo('satWin', () => new THREE.PlaneGeometry(1.06, 0.86))} />
        <Box p={[0, 0, 0.045]} s={[0.04, 0.86, 0.01]} c="#EDE6D8" r={0.004} />
      </group>
      <group position={[1.3, 1.08, -2.23]}>
        <Box s={[1.7, 2.16, 0.06]} c="#2A2D34" r={0.01} />
        <mesh position={[0, 0, 0.035]} material={plain('#30405A', { emissive: '#4A5A80', emissiveIntensity: 0.5, roughness: 0.1, metalness: 0.4 })} geometry={geo('satDoor', () => new THREE.PlaneGeometry(1.6, 2.06))} />
      </group>
      <StringLights f={f} />
      {/* the grill, the cooler, a little table */}
      <group position={[2.35, 0, -1.4]} rotation={[0, -0.5, 0]}>
        <Box p={[0, 0.85, 0]} s={[0.7, 0.35, 0.45]} c="#1E1E22" r={0.06} o={{ m: 0.5, r: 0.4 }} />
        {[-0.28, 0.28].map((x) => (
          <Box key={x} p={[x, 0.35, 0]} s={[0.05, 0.7, 0.4]} c="#2A2A2E" r={0.01} />
        ))}
      </group>
      <group position={[-2.3, 0, -1.2]} rotation={[0, 0.4, 0]}>
        <Box p={[0, 0.22, 0]} s={[0.6, 0.44, 0.4]} c="#2F66E6" r={0.04} o={{ r: 0.4 }} />
        <Box p={[0, 0.46, 0]} s={[0.62, 0.06, 0.42]} c="#F2F2F2" r={0.02} />
      </group>
      <group position={[-1.6, 0, 0.6]}>
        <Cyl p={[0, 0.7, 0]} r={0.32} h={0.04} c="#8A6444" />
        <Cyl p={[0, 0.35, 0]} r={0.03} h={0.7} c="#2A2A2E" />
        {[0, 1, 2].map((i) => (
          <group key={i} position={[-0.12 + i * 0.12, 0.72, 0.05 * i]}>
            <Beer />
          </group>
        ))}
      </group>
      {/* the yard: a fence and dark pines */}
      {Array.from({ length: 16 }, (_, i) => (
        <Box key={i} p={[-8 + i * 1.07, 0.7, -6.5]} s={[1.0, 1.8, 0.06]} c="#3A2E24" r={0.01} shadow={false} />
      ))}
      {[-6, -4.2, 4.5, 6.3, -2.8, 3.1].map((x, i) => (
        <Tree key={i} p={[x, -0.2, -8 - (i % 3)]} s={1.4 + (i % 2) * 0.4} c="#16241C" />
      ))}
    </>
  );
};

// ---------------------------------------------------------------- space
const earthTex = () =>
  picture('sat-earth', 1024, 512, (c, w, h, r) => {
    c.fillStyle = '#1A5BB8';
    c.fillRect(0, 0, w, h);
    for (let i = 0; i < 26; i++) {
      c.fillStyle = ['#3F9A52', '#5DAA5A', '#C9B074'][i % 3];
      c.beginPath();
      const x = r() * w;
      const y = h * 0.2 + r() * h * 0.6;
      c.ellipse(x, y, 30 + r() * 90, 20 + r() * 60, r() * 3, 0, Math.PI * 2);
      c.fill();
    }
    c.fillStyle = 'rgba(255,255,255,0.75)';
    for (let i = 0; i < 70; i++) {
      c.beginPath();
      c.ellipse(r() * w, r() * h, 20 + r() * 70, 5 + r() * 14, r() * 0.6, 0, Math.PI * 2);
      c.fill();
    }
  });
const panelTex = () =>
  picture('sat-panel', 256, 128, (c, w, h) => {
    c.fillStyle = '#16255C';
    c.fillRect(0, 0, w, h);
    c.strokeStyle = '#8AA6FF';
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
const Space: React.FC<{ f: number }> = ({ f }) => {
  const earth = once('satEarth', () => new THREE.MeshStandardMaterial({ map: earthTex(), roughness: 0.7, emissive: '#0A2244', emissiveIntensity: 0.4 }));
  const panel = once('satPanel', () => new THREE.MeshStandardMaterial({ map: panelTex(), metalness: 0.6, roughness: 0.25, emissive: '#2A3A90', emissiveIntensity: 0.25 }));
  const spin = f * 0.002;
  return (
    <>
      <Sky top="#010208" mid="#050A1C" low="#0A1430" stars={700} />
      <hemisphereLight args={['#8FA8FF', '#203050', 0.45]} />
      <directionalLight position={[8, 6, 5]} color="#FFF4E0" intensity={3.2} castShadow shadow-mapSize={[2048, 2048]} shadow-bias={-0.0005} shadow-normalBias={0.05} />
      <pointLight position={[0, -3, 2]} color="#4A8CFF" intensity={3} distance={12} decay={2} />
      {/* the sun far off, the Earth below */}
      <Halo p={[16, 10, -24]} s={9} c="#FFF2C8" i={1.1} id="satSun" />
      <mesh position={[3, -26, -14]} rotation={[0.3, spin, 0.2]} material={earth} geometry={geo('satEarthGeo', () => new THREE.SphereGeometry(22, 64, 32))} />
      <Halo p={[3, -6, -14]} s={34} c="#5AA0FF" i={0.35} id="satAtmo" />
      {/* the satellite: a round porch, the house, solar wings, a dish */}
      <group>
        <Cyl p={[0, 0.06, 0]} r={1.35} h={0.16} c="#B8BEC8" o={{ m: 0.85, r: 0.3 }} n={48} />
        <Cyl p={[0, -0.2, 0]} r={0.6} r2={0.9} h={0.4} c="#8A9098" o={{ m: 0.85, r: 0.35 }} n={32} />
        <Cyl p={[0, -0.55, 0]} r={0.2} h={0.4} c="#E2384D" o={{ m: 0.5, r: 0.3 }} />
        {Array.from({ length: 12 }, (_, i) => {
          const a = (i / 12) * Math.PI * 2;
          return <mesh key={i} position={[Math.cos(a) * 1.32, 0.16, Math.sin(a) * 1.32]} material={plain('#FF5A4A', { emissive: '#FF5A4A', emissiveIntensity: 1.4 * (Math.floor(f / 6 + i) % 4 === 0 ? 1 : 0.2) })} geometry={geo('satRim', () => new THREE.SphereGeometry(0.025, 8, 6))} />;
        })}
        <group position={[0, 0.14, -0.55]}>
          <Box p={[0, 0.5, 0]} s={[1.3, 1.0, 0.9]} c="#E8DCC4" r={0.02} />
          <mesh position={[0, 1.18, 0]} rotation={[0, Math.PI / 4, 0]} scale={[1.05, 0.45, 0.72]} material={plain('#C9483A', { roughness: 0.6 })} castShadow geometry={geo('satRoof', () => new THREE.ConeGeometry(1, 1, 4))} />
          <Box p={[0.3, 0.38, 0.455]} s={[0.36, 0.72, 0.02]} c="#2F66E6" r={0.01} />
          <mesh position={[0.3, 0.68, 0.47]} material={plain('#FFE2A0', { emissive: '#FFC86A', emissiveIntensity: 1.6 })} geometry={geo('satPorchLight', () => new THREE.SphereGeometry(0.03, 8, 6))} />
          <group position={[-0.32, 0.56, 0.455]}>
            <Box s={[0.36, 0.32, 0.02]} c="#FFFFFF" r={0.01} />
            <mesh position={[0, 0, 0.012]} material={plain('#FFD9A0', { emissive: '#FFC47A', emissiveIntensity: 1.3 })} geometry={geo('satHouseWin', () => new THREE.PlaneGeometry(0.3, 0.26))} />
          </group>
          <Sign p={[0, 0.9, 0.46]} w={0.5} h={0.12} text="HOME" bg="#FFF6E8" depth={0.01} />
          <pointLight position={[0.3, 0.6, 0.8]} color="#FFC86A" intensity={1.4} distance={2.5} decay={2} />
        </group>
        {/* a mailbox on the porch */}
        <group position={[-0.85, 0.14, 0.4]}>
          <Cyl p={[0, 0.3, 0]} r={0.02} h={0.6} c="#3A3A40" />
          <Box p={[0, 0.66, 0]} s={[0.14, 0.13, 0.24]} c="#2F66E6" r={0.04} />
        </group>
        {[-1, 1].map((s) => (
          <group key={s} position={[s * 1.4, 0.3, -0.5]}>
            <Box p={[s * 0.4, 0, 0]} s={[0.8, 0.05, 0.05]} c="#C8CDD6" r={0.01} o={{ m: 0.9, r: 0.2 }} />
            <mesh position={[s * 1.55, 0, 0]} rotation={[-Math.PI / 2 + 0.35, 0, 0]} material={panel} geometry={geo('satPanelGeo', () => new THREE.PlaneGeometry(1.6, 0.8))} />
            <mesh position={[s * 1.55, 0, 0]} rotation={[Math.PI / 2 + 0.35, 0, 0]} material={plain('#B8BEC8', { metalness: 0.8, roughness: 0.3 })} geometry={geo('satPanelGeo', () => new THREE.PlaneGeometry(1.6, 0.8))} />
          </group>
        ))}
        <group position={[0.45, 1.5, -0.75]} rotation={[0.5, 0.4, 0]}>
          <Cyl p={[0, -0.15, 0]} r={0.015} h={0.3} c="#C8CDD6" />
          <mesh rotation={[Math.PI, 0, 0]} material={plain('#EEF0F4', { metalness: 0.5, roughness: 0.3, side: THREE.DoubleSide })} geometry={geo('satDish', () => new THREE.SphereGeometry(0.22, 20, 10, 0, Math.PI * 2, 0, 0.9))} />
        </group>
      </group>
    </>
  );
};

const Set: React.FC<{ f: number }> = ({ f }) => (f < SPACE ? <Deck f={f} /> : <Space f={f} />);

export const satellite: ClipDef<{ f: number }> = {
  id: 'joke-satellite-3d',
  set: 'custom',
  Set,
  envAt: [0, 1.4, 0.8],
  remap: makeRemap(),
  character: 'blender',
  cuts: [SPACE],
  skirtFloor: (f) => (f < SPACE ? 0 : f < ARRIVE - 2 ? -100 : PORCH),
  cast: [({ t }) => bro(t, B1, b1R, b1L), ({ t }) => bro(t, B2, b2R, b2L)],
  camera: camDef(
    {
      az: [[0, 8], [CLINK, 4], [WATCH - 4, 10], [WATCH, 14], [IGNITE - 4, 10], [IGNITE, 4], [LIFT + 4, 0], [SPACE - 1, 0], [SPACE, 26], [80, 22], [ARRIVE - 4, 16], [ARRIVE + 8, 12], [CARD, 10], [165, 14]],
      y: [[0, 1.55], [CLINK, 1.6], [WATCH, 1.6], [IGNITE, 0.9], [LIFT + 4, 1.0], [SPACE - 1, 1.2], [SPACE, 0.4], [80, 0.8], [ARRIVE, 1.5], [CARD, 1.5], [165, 1.5]],
      dist: [[0, 5.4], [CLINK, 5.0], [WATCH - 6, 5.0], [WATCH + 4, 2.4], [40, 2.6], [IGNITE, 3.6], [LIFT + 4, 4.2], [SPACE - 1, 4.6], [SPACE, 7.0], [80, 6.0], [ARRIVE - 4, 4.6], [ARRIVE + 8, 3.6], [CARD, 4.0], [165, 4.2]],
      ty: [[0, 1.2], [CLINK, 1.35], [WATCH + 4, 1.5], [40, 1.4], [IGNITE, 1.2], [LIFT, 1.4], [LIFT + 6, 2.6], [SPACE - 1, 6.5], [SPACE, -2.5], [80, -0.6], [ARRIVE - 4, 1.0], [ARRIVE + 8, 1.25], [CARD, 1.2], [165, 1.2]],
      tx: [[0, 0], [WATCH, 0], [IGNITE, 0], [SPACE - 1, 0], [SPACE, -0.6], [80, -0.2], [ARRIVE, 0.0], [165, 0.0]],
      tz: [[0, -0.1], [SPACE - 1, 0], [SPACE, 0.3], [ARRIVE, 0.2], [165, 0.1]],
      fov: [[0, 40], [165, 40]],
    },
    [[IGNITE, 0.3], [LIFT, 0.45], [ARRIVE, 0.3]],
    [LIFT, ARRIVE],
  ),
  state: ({ t, f }: Shot) => ({ body: connor(t), props: { f } }),
  Props: SatProps,
  words: [
    { f: CLINK + 1, text: 'CHEERS!', x: 540, y: 620, size: 150, rot: -6, color: '#FFD064', dur: 16 },
    { f: WATCH + 2, text: 'gotta head home', x: 330, y: 520, size: 76, rot: -4, color: '#7CC4FF', dur: 14 },
    { f: IGNITE + 2, text: 'WHOOSH', x: 740, y: 1340, size: 160, rot: -8, dur: 18 },
    { f: LIFT + 2, text: 'bye boys', x: 330, y: 760, size: 80, rot: 5, color: '#7CC4FF', dur: 12 },
    { f: ARRIVE + 8, text: 'made it. see u guys', x: 540, y: 520, size: 74, rot: -3, color: '#7CC4FF', dur: 16 },
  ],
  shorts: true,
  cardLift: 0.12,
  card: { kind: 'ribbon', title: 'SATELLITE HOUSE', start: CARD, pts: '22K', unit: 'MILES', caption: 'CONNOR HEADS HOME', color: '#3D4FD6', dark: '#26308C', light: '#C9D0FF' },
  fx: fxHits([[LIFT, 0.35], [SPACE, 0.4], [ARRIVE, 0.25]], { bloom: 0.8 }),
};
void FONTS;
void blendArm;
void rng;
