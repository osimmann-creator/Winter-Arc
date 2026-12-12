import React from 'react';
import * as THREE from 'three';
import { RigView } from '../blender/rig';
import { E, rng, seg } from '../kit/math';
import { ArmPose, armTrack, v } from '../kit/moves';
import { BodySpec, Pose, faceTimeline, makeRemap } from '../kit/rig';
import { CastView, ClipDef, Shot } from '../kit/stage';
import { ARM, Cyl, Sign, Sky, Tree, bodyOf, camDef, fxHits, mat, pelvisY, reach, stance } from './kit';
import { FONTS, Glitter, Halo, Snowfall, geo, metric, once, picture, snowMaps, soil, surface } from './look';

// joke-cleared-3d · Cleared to Play. A snowy clearing, a hole in the snow. An
// arm in a white cast (GET WELL scrawled down it) rises out of the hole and
// waves (6-30). CRACK! (30): the cast splits and shakes, then bursts into
// pieces (38). The arm ducks down and Phil pops up to his waist (POP! 42),
// fists up, then jumps right out and lands in front of the hole (65). The snow
// stops, the field turns green and flowers pop up all round (62-90). He rolls
// his healed wrist, grins (90) and hops (100). Card 120.

const RISE = 6;
const WAVE = 14;
const CRACK = 30;
const BURST = 38;
const POPUP = 40;
const POP = 42;
const JUMP = 52;
const LAND = 65;
const SPRING = 62;
const GRIN = 90;
const HOP = 100;
const CARD = 120;

const RED = '#D9644F';
const HOLE: [number, number] = [0, 0];
const STAND: [number, number] = [0, 0.62];

// ---------------------------------------------------------------- Phil
// right arm straight up out of the hole (left-arm space, mirrored for the right)
const upArm: ArmPose = { at: [0.16, 1.24, 0.06], axis: [0, 1, 0], pole: [1, -0.2, -0.4], shape: 'open', palm: [0, 0, 1] };
const roll: ArmPose = { at: [0.2, 0.42, 0.42], axis: [1, 0, 0.3], pole: [1, -0.6, -0.2], shape: 'fist', palm: [0, 1, 0] };
const armR = armTrack([[0, upArm], [BURST, upArm], [BURST + 2, ARM.surrender, 2], [POP, ARM.cheer, 2], [JUMP, ARM.wide, 3], [LAND + 2, ARM.hang, 4], [70, roll, 4], [84, ARM.flex, 4], [GRIN + 4, ARM.cheer, 4], [HOP + 12, ARM.wide, 5]]);
const armL = armTrack([[0, ARM.hang], [POPUP, ARM.surrender, 2], [POP, ARM.cheer, 2], [JUMP, ARM.wide, 3], [LAND + 2, ARM.hang, 4], [84, ARM.hips, 4], [GRIN + 4, ARM.cheer, 4], [HOP + 12, ARM.wide, 5]]);
const face = faceTimeline(
  [[0, 'strain'], [POP, 'happy'], [JUMP, 'grin'], [LAND, 'wow'], [70, 'focus'], [80, 'wow'], [GRIN, 'grin'], [HOP + 8, 'happy']],
  { blinks: [62, 76, 112, 140] },
);

/** where his pelvis is: under the snow with the arm up, up to his waist, the jump, standing */
// (kit units: about 0.75 m of real depth for the pelvis, the shoulder about a quarter metre under the snow)
const WAVE_Y = -0.42;
const pelvisAt = (t: number) => {
  const sY = pelvisY(1.0);
  const buried = -0.8;
  if (t < RISE) return v(HOLE[0], buried - 0.5, HOLE[1]);
  if (t < BURST) {
    // high enough that the raised arm clears the hole, the head still just under the lip
    const k = E.back(seg(t, RISE, RISE + 8));
    const sh = t >= CRACK ? 0.012 * Math.sin((t - CRACK) * 3.1) * (1 - seg(t, CRACK, BURST)) : 0;
    return v(HOLE[0] + sh, WAVE_Y - 0.5 * (1 - k), HOLE[1]);
  }
  if (t < POPUP) return v(HOLE[0], WAVE_Y + (buried - 0.4 - WAVE_Y) * E.in(seg(t, BURST, POPUP)), HOLE[1]);
  if (t < JUMP) {
    const k = E.back(seg(t, POPUP, POPUP + 7));
    const sq = t >= 47 && t < JUMP ? 0.03 * Math.sin(Math.PI * seg(t, 47, JUMP)) : 0;
    return v(HOLE[0], buried - 0.4 + 1.05 * k - sq, HOLE[1]);
  }
  if (t < LAND) {
    const k = seg(t, JUMP, LAND);
    const y0 = buried + 0.65;
    const y = y0 + (sY - y0) * k + 1.05 * Math.sin(Math.PI * k);
    return v(HOLE[0] + (STAND[0] - HOLE[0]) * k, y, HOLE[1] + (STAND[1] - HOLE[1]) * E.inOut(k));
  }
  const land = t < LAND + 6 ? 0.1 * Math.sin(Math.PI * seg(t, LAND, LAND + 6)) : 0;
  const hop = t >= HOP && t < HOP + 10 ? 0.28 * Math.sin(Math.PI * seg(t, HOP, HOP + 10)) : 0;
  const crouch = t >= HOP - 3 && t < HOP ? 0.05 * Math.sin(Math.PI * seg(t, HOP - 3, HOP)) : 0;
  return v(STAND[0], sY - land + hop - crouch, STAND[1]);
};

const phil = (t: number): BodySpec => {
  const fc = face(t);
  const pel = pelvisAt(t);
  const standing = t >= LAND;
  const hanging = {
    L: { at: v(pel.x + 0.1, pel.y - 0.9, pel.z - 0.02), yaw: 0.1, pitch: 0.4 },
    R: { at: v(pel.x - 0.1, pel.y - 0.88, pel.z + 0.02), yaw: -0.1, pitch: 0.5 },
  };
  const hopping = t >= HOP && t < HOP + 10;
  const feet = standing && !hopping ? stance(STAND[0], STAND[1], 0, 0.17) : hanging;
  // the wave: the whole raised arm rocks side to side four times
  const wave = t >= WAVE && t < CRACK ? Math.sin(((t - WAVE) / 8) * Math.PI * 2) : 0;
  const ar = armR(t);
  const arm = t < BURST ? { ...ar, at: [ar.at[0] + 0.14 * wave, ar.at[1] - 0.02 * Math.abs(wave), ar.at[2]] as [number, number, number] } : ar;
  const lookWrist = t >= 70 && t < 86 ? E.inOut(seg(t, 70, 74)) * (1 - E.inOut(seg(t, 84, 88))) : 0;
  fc.gaze = lookWrist ? [-0.3, -0.35] : [0, 0];
  const under = t < POPUP ? 1 - seg(t, BURST, POPUP) : 0;
  const b = bodyOf({
    pelvis: pel,
    torso: [t >= JUMP && t < LAND ? -0.1 : 0.02 + 0.08 * lookWrist + 0.05 * under, 0, 0.3 * under],
    armL: armL(t),
    armR: arm,
    feet,
    head: [0.25 * lookWrist + 0.5 * under, -0.3 * lookWrist, 0],
    face: fc,
    shrug: 0.12,
  });
  // the cast arm: straight up out of the middle of the hole, rocking side to side for the wave
  if (t < BURST) reach(b, 'R', v(HOLE[0] - 0.02 + 0.12 * wave, 1.023 + (pel.y - 0.73) * 1.527 + 1.24 - 0.02 * Math.abs(wave), HOLE[1] + 0.04), 1, 'open');
  return b;
};

// ---------------------------------------------------------------- the cast
const castTex = (cracked: boolean) =>
  picture(`clr-cast-${cracked ? 1 : 0}`, 256, 512, (c, w, h) => {
    c.fillStyle = '#FBFAF6';
    c.fillRect(0, 0, w, h);
    c.strokeStyle = '#E2DDE8';
    c.lineWidth = 12;
    for (const y of [0.25, 0.55, 0.8]) {
      c.beginPath();
      c.moveTo(0, h * y);
      c.lineTo(w, h * y - 20);
      c.stroke();
    }
    c.save();
    c.translate(w * 0.5, h * 0.5);
    c.rotate(-Math.PI / 2);
    c.fillStyle = '#E05A47';
    c.font = `64px ${FONTS.title}`;
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText('GET WELL', 0, 0);
    c.restore();
    if (cracked) {
      c.strokeStyle = '#341720';
      c.lineWidth = 7;
      c.lineJoin = 'round';
      c.beginPath();
      c.moveTo(20, 20);
      for (const [x, y] of [[90, 90], [50, 170], [140, 240], [100, 330], [190, 400], [150, 490]]) c.lineTo(x, y);
      c.stroke();
      c.lineWidth = 4;
      c.beginPath();
      c.moveTo(140, 240);
      c.lineTo(220, 210);
      c.moveTo(100, 330);
      c.lineTo(30, 360);
      c.stroke();
    }
  });
const UP = new THREE.Vector3(0, 1, 0);
/** a white cast along the forearm: from just under the hand toward the shoulder */
const Cast: React.FC<{ hand: THREE.Vector3; shoulder: THREE.Vector3; cracked: boolean; shake: number }> = ({ hand, shoulder, cracked, shake }) => {
  const dir = shoulder.clone().sub(hand).normalize();
  const mid = hand.clone().add(dir.clone().multiplyScalar(0.2));
  const q = new THREE.Quaternion().setFromUnitVectors(UP, dir.clone().negate());
  const m = once(`clrCastMat${cracked ? 1 : 0}`, () => new THREE.MeshStandardMaterial({ map: castTex(cracked), roughness: 0.85 }));
  return (
    <group position={mid} quaternion={q}>
      <group rotation={[0, 0, shake]}>
        <mesh material={m} castShadow geometry={geo('clrCast', () => new THREE.CylinderGeometry(0.06, 0.066, 0.3, 24, 1))} />
        <mesh position={[0, 0.15, 0]} material={m} geometry={geo('clrCastTop', () => new THREE.TorusGeometry(0.058, 0.01, 8, 24).rotateX(Math.PI / 2))} />
      </group>
    </group>
  );
};
const CHUNKS = (() => {
  const r = rng(13);
  return Array.from({ length: 6 }, (_, i) => ({ vx: (i % 2 ? 1 : -1) * (0.7 + r() * 0.8), vy: 2.2 + r() * 1.2, vz: (r() - 0.3) * 1.2, spin: (r() - 0.5) * 0.9, s: [0.05 + r() * 0.04, 0.08 + r() * 0.05, 0.02] as [number, number, number] }));
})();

// ---------------------------------------------------------------- flowers
const FLOWERS = (() => {
  const r = rng(271);
  const cols = ['#FF5FA2', '#FFD064', '#B47CF2', '#FFFFFF', '#F2853A'];
  const out: { x: number; z: number; c: string; s: number; at: number }[] = [];
  for (let i = 0; out.length < 34 && i < 200; i++) {
    const a = r() * Math.PI * 2;
    const d = 0.75 + r() * 3.2;
    const x = Math.cos(a) * d * 1.3;
    const z = Math.sin(a) * d - 0.4;
    if (Math.abs(x) < 0.5 && z > 0.2 && z < 1.2) continue;
    if (z > 2.2) continue;
    out.push({ x, z, c: cols[out.length % cols.length], s: 0.8 + r() * 0.5, at: 66 + out.length * 0.7 });
  }
  return out;
})();
const Flower: React.FC<{ c: string; s: number }> = ({ c, s }) => (
  <group scale={s}>
    <Cyl p={[0, 0.08, 0]} r={0.006} h={0.16} c="#3E8E4E" />
    <mesh position={[0.025, 0.07, 0]} rotation={[0, 0, -0.8]} scale={[1, 0.4, 0.6]} material={mat('#45B87A', { r: 0.7 })} geometry={geo('clrLeaf', () => new THREE.SphereGeometry(0.025, 10, 6))} />
    <group position={[0, 0.17, 0]} rotation={[0.5, 0, 0]}>
      {[0, 1, 2, 3, 4].map((k) => {
        const a = (k * Math.PI * 2) / 5;
        return <mesh key={k} position={[Math.cos(a) * 0.028, Math.sin(a) * 0.028, 0]} scale={[1, 1, 0.45]} material={mat(c, { r: 0.6 })} geometry={geo('clrPetal', () => new THREE.SphereGeometry(0.022, 10, 6))} />;
      })}
      <mesh position={[0, 0, 0.006]} scale={[1, 1, 0.6]} material={mat('#FFC93C', { r: 0.6 })} geometry={geo('clrBud', () => new THREE.SphereGeometry(0.017, 10, 6))} />
    </group>
  </group>
);

type Props = { f: number };
const ClearedProps: React.FC<{ shot: Shot; pose: Pose; props: Props; rig?: RigView; cast?: CastView[] }> = ({ props: { f }, rig }) => {
  const hand = rig?.sockets.R?.pos;
  const head = rig?.head;
  const pel = pelvisAt(f);
  // his right shoulder is at -x (facing us)
  const shoulder = v(pel.x - 0.17, pel.y + 0.52, pel.z);
  const shake = f >= CRACK && f < BURST ? 0.06 * Math.sin((f - CRACK) * 2.7) : 0;
  const spring = E.inOut(seg(f, SPRING, SPRING + 16));
  return (
    <>
      {hand && f >= RISE && f < BURST && <Cast hand={hand} shoulder={shoulder} cracked={f >= CRACK} shake={shake} />}
      {/* the cast bursts into chunks that fall onto the snow */}
      {f >= BURST &&
        f < BURST + 70 &&
        CHUNKS.map((c, i) => {
          const a = (f - BURST) / 30;
          const y0 = 0.4;
          const y = Math.max(0.02, y0 + c.vy * a - 4.9 * a * a);
          const settle = y <= 0.021;
          const tl = settle ? (c.vy + Math.sqrt(c.vy * c.vy + 4 * 4.9 * (y0 - 0.02))) / (2 * 4.9) : a;
          return (
            <mesh key={i} position={[c.vx * tl, y, c.vz * tl]} rotation={[c.spin * f * (settle ? 0 : 1) + i, i * 0.7, c.spin * tl * 20]} scale={c.s.map((x) => x * (1 - seg(f, BURST + 50, BURST + 70))) as [number, number, number]} material={mat('#FBFAF6', { r: 0.85 })} castShadow geometry={geo('clrChunk', () => new THREE.BoxGeometry(1, 1, 1))} />
          );
        })}
      {head && f >= POP && (
        <group position={[head.pos.x, head.pos.y + 0.46, head.pos.z]} scale={E.back(seg(f, POP, POP + 6)) * (f >= CARD - 6 ? 1 - seg(f, CARD - 6, CARD) : 1)}>
          <Sign w={0.46} h={0.15} text="PHIL" bg={RED} fg="#FFFFFF" depth={0.03} glow={0.2} radius={40} />
        </group>
      )}
      {/* the hole: a dark mouth, a soil ring, a snow lip that melts away */}
      <group position={[HOLE[0], 0, HOLE[1]]}>
        <mesh position={[0, 0.006, 0]} rotation={[-Math.PI / 2, 0, 0]} material={mat('#0E0A08', { r: 1 })} geometry={geo('clrHole', () => new THREE.CircleGeometry(0.3, 32))} />
        <mesh position={[0, 0.03, 0]} rotation={[-Math.PI / 2, 0, 0]} scale={[1, 1, 0.6]} castShadow receiveShadow material={surface('soil', soil(), { bumpScale: 1.2 })} geometry={geo('clrSoil', () => new THREE.TorusGeometry(0.34, 0.08, 10, 36))} />
        {spring < 0.99 && (
          <mesh position={[0, 0.04 - 0.05 * spring, 0]} rotation={[-Math.PI / 2, 0, 0]} scale={[1, 1, 1 - spring]} castShadow receiveShadow material={surface('snowField', snowMaps(11), { bumpScale: 1.1 })} geometry={geo('clrLip', () => new THREE.TorusGeometry(0.48, 0.1, 10, 40))} />
        )}
      </group>
      {FLOWERS.map((fl, i) => {
        const k = E.back(seg(f, fl.at, fl.at + 7));
        if (k <= 0.001) return null;
        return (
          <group key={i} position={[fl.x, 0, fl.z]} rotation={[0, i * 1.3, 0.04 * Math.sin(f * 0.12 + i)]} scale={k * 1.6}>
            <Flower c={fl.c} s={fl.s} />
          </group>
        );
      })}
    </>
  );
};

// ---------------------------------------------------------------- the clearing, snow then spring
const grassTex = () =>
  picture('clr-grass', 512, 512, (c, w, h, r) => {
    c.fillStyle = '#62B356';
    c.fillRect(0, 0, w, h);
    for (let i = 0; i < 9000; i++) {
      c.fillStyle = r() < 0.5 ? 'rgba(40,110,40,0.35)' : 'rgba(180,230,130,0.3)';
      c.fillRect(r() * w, r() * h, 2, 4 + r() * 4);
    }
  }, 5);
const PINES: [number, number, number][] = (() => {
  const r = rng(517);
  const out: [number, number, number][] = [];
  for (let i = 0; i < 40; i++) {
    const z = -3.2 - r() * 12;
    const x = (r() - 0.5) * (9 + -z * 1.2);
    out.push([x, z, 0.9 + r() * 0.9]);
  }
  return out;
})();
const MOUNDS: [number, number, number][] = [[-2.8, -1.4, 1.5], [3.0, -1.0, 1.2], [-2.2, 1.9, 0.9], [2.4, 2.1, 1.0]];

const Set: React.FC<{ f: number }> = ({ f }) => {
  const snow = surface('snowField', snowMaps(11), { bumpScale: 1.1 });
  const k = E.inOut(seg(f, SPRING, SPRING + 16));
  const grass = grassTex();
  grass.wrapS = grass.wrapT = THREE.RepeatWrapping;
  grass.repeat.set(16, 12);
  const top = new THREE.Color('#7D8DA6').lerp(new THREE.Color('#3E86E0'), k);
  const mid = new THREE.Color('#C3CBD6').lerp(new THREE.Color('#AEDBFF'), k);
  const fogC = new THREE.Color('#C3CBD6').lerp(new THREE.Color('#CDEBFF'), k);
  const mound = new THREE.Color('#F4F6FA').lerp(new THREE.Color('#5DAE52'), k);
  const pine = new THREE.Color('#244A36').lerp(new THREE.Color('#2F7A45'), k);
  return (
    <>
      <color attach="background" args={[fogC.getStyle()]} />
      <fog attach="fog" args={[fogC.getStyle(), 9, 32]} />
      <Sky top={`#${top.getHexString()}`} mid={`#${mid.getHexString()}`} low={k > 0.5 ? '#E4F4FF' : '#E8EEF4'} />
      <directionalLight position={[3, 6, 3]} color="#FFF0D6" intensity={1.2 + 1.8 * k} castShadow shadow-mapSize={[2048, 2048]} shadow-bias={-0.0004} shadow-normalBias={0.04} shadow-radius={2 + 4 * (1 - k)}>
        <orthographicCamera attach="shadow-camera" args={[-6, 6, 6, -6, 1, 30]} />
      </directionalLight>
      <hemisphereLight args={['#C8D6EA', k > 0.5 ? '#6A8A4A' : '#F2F4F8', 1.25 - 0.25 * k]} />
      <directionalLight position={[1.5, 2.5, 6]} color="#DCE6FF" intensity={0.8} />
      <Halo p={[-6, 9, -24]} s={10} c="#FFE2A0" i={0.1 + 0.8 * k} id="clrSun" />
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, -6]} geometry={geo('clrGround', () => metric(new THREE.PlaneGeometry(60, 44, 1, 1), 2.2))} material={snow} receiveShadow />
      {k > 0.001 && (
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.004, -6]} receiveShadow geometry={geo('clrGrassGeo', () => new THREE.PlaneGeometry(60, 44))}>
          <meshStandardMaterial map={grass} roughness={0.95} transparent opacity={k} depthWrite={false} />
        </mesh>
      )}
      {MOUNDS.map(([x, z, s], i) => (
        <mesh key={i} position={[x, -0.05, z]} scale={[1.8 * s, 0.35 * s, 1.1 * s]} receiveShadow castShadow>
          <sphereGeometry args={[0.6, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2]} />
          <meshStandardMaterial color={mound} roughness={0.9} />
        </mesh>
      ))}
      {k < 0.98 && <Glitter f={f} n={600} area={[-4, 4, -3, 3]} seed={97} tint={[3 * (1 - k), 3 * (1 - k), 3.2 * (1 - k)]} size={0.016} rate={0.3} />}
      {PINES.map(([x, z, s], i) => (k < 0.5 ? <Tree key={i} p={[x, 0, z]} s={s * 1.5} snow c={`#${pine.getHexString()}`} /> : <Tree key={i} p={[x, 0, z]} s={s * 1.5} c={`#${pine.getHexString()}`} />))}
      <Snowfall f={f} n={600} min={[-4, 0, -4]} size={[8, 4, 8]} fall={0.16} flake={[0.006, 0.013]} tint={[1.5, 1.5, 1.6]} alpha={0.85 * (1 - E.inOut(seg(f, 58, 68)))} wind={[0.06, 0.03]} seed={98} additive={false} />
    </>
  );
};

export const cleared: ClipDef<Props> = {
  id: 'joke-cleared-3d',
  set: 'custom',
  Set,
  envAt: [0, 1.4, 1.8],
  remap: makeRemap(),
  character: 'blender',
  camera: camDef(
    {
      az: [[0, 4], [CRACK, 2], [POP, 0], [LAND, -3], [GRIN, 2], [165, -2]],
      y: [[0, 1.0], [WAVE, 0.95], [CRACK, 0.9], [POP, 1.05], [JUMP, 1.3], [LAND, 1.4], [GRIN, 1.45], [165, 1.5]],
      dist: [[0, 4.0], [WAVE, 3.4], [CRACK, 2.9], [BURST, 3.3], [POP, 3.4], [JUMP, 4.2], [LAND, 4.4], [80, 4.0], [GRIN, 4.4], [CARD, 5.6], [165, 5.9]],
      ty: [[0, 0.3], [WAVE, 0.45], [CRACK, 0.45], [BURST, 0.5], [POP, 0.75], [JUMP, 1.3], [LAND, 1.2], [80, 1.25], [GRIN, 1.3], [CARD, 1.4], [165, 1.45]],
      tz: [[0, 0], [JUMP, 0.2], [LAND, 0.45], [165, 0.2]],
      fov: [[0, 40], [165, 40]],
    },
    [[CRACK, 0.3], [BURST, 0.5], [POP, 0.4], [LAND, 0.4]],
    [BURST, POP],
  ),
  state: ({ t, f }: Shot) => ({ body: phil(t), props: { f } }),
  Props: ClearedProps,
  bursts: [
    { burst: { t0: BURST, n: 30, speed: 1.2, up: 1.2, drag: 3, life: 18, size: 0.05, grow: 2, alpha: 0.6, floor: true, tint: [1.7, 1.7, 1.75] }, at: () => [v(HOLE[0], 0.45, HOLE[1])] },
    { burst: { t0: POPUP + 1, n: 36, speed: 1.1, up: 1.0, drag: 3, life: 20, size: 0.06, grow: 2, alpha: 0.6, floor: true, tint: [1.6, 1.65, 1.75] }, at: () => [v(HOLE[0], 0.08, HOLE[1])] },
    { burst: { t0: LAND, n: 30, speed: 0.9, up: 0.6, drag: 3, life: 16, size: 0.05, grow: 2, alpha: 0.5, floor: true, tint: [1.5, 1.55, 1.6] }, at: () => [v(STAND[0], 0.05, STAND[1])] },
  ],
  words: [
    { f: CRACK, text: 'CRACK!', x: 300, y: 1180, size: 140, rot: -10, dur: 18 },
    { f: POP, text: 'POP!', x: 800, y: 1120, size: 150, rot: 8, color: '#FFD064', dur: 16 },
  ],
  shorts: true,
  cardLift: 0.12,
  card: { kind: 'ribbon', title: 'CLEARED|TO PLAY', start: CARD, pts: '1', unit: 'WRIST', caption: 'OFF THE INJURY REPORT', color: RED, dark: '#963B2C', light: '#FFE0D8' },
  fx: fxHits([[CRACK, 0.3], [BURST, 0.5], [POP, 0.5]], { exp: 0.95 }),
};
