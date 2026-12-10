import React from 'react';
import { RigView, Socket } from '../blender/rig';
import { E, rng, seg } from '../kit/math';
import { ArmPose, v } from '../kit/moves';
import { BodySpec, faceTimeline, makeRemap } from '../kit/rig';
import { CastView, ClipDef, Shot } from '../kit/stage';
import { ARM, Box, Cyl, Sign, Sky, bodyOf, camDef, fxHits, mat, pelvisY, stance } from './kit';
import { AirDef, Beam, motesInBeams } from '../kit/Atmosphere';
import { FONTS, Glitter, Halo, Puff, Puffs, Slab, Snowfall, bark, geo, metric, needles, once, picture, planks, snowMaps, soil, surface } from './look';
import * as THREE from 'three';
import { OnHead, TopHat } from './wear';

// joke-groundhog-3d · Groundhog Day. Three Flexanders in top hats wait round
// a hole in the snow (0-62), lean in (18), and wait some more (. . . at
// 20/30/40). Out of the hole pokes a little sign (64-74): BACK IN 6 WEEKS.
// WHAT?! (76): they recoil and their hats jump. Card at 120.

const LEAN = 18;
const SIGN = [64, 74];
const WHAT = 76;
const CARD = 120;
const HOLE: [number, number] = [0, 0.62];

const man = (x: number, z: number, delay: number, seed: number) => {
  const yaw = Math.atan2(HOLE[0] - x, HOLE[1] - z) * 0.6;
  const face = faceTimeline([[0, 'focus'], [LEAN + delay, 'breath'], [44 + delay, 'focus'], [SIGN[0] + 4, 'wow'], [WHAT, 'pop'], [WHAT + 3, 'panic'], [100 + delay, 'wow'], [112, 'panic']], { blinks: [10 + seed * 7, 36 + seed * 5, 92] });
  const clasp: ArmPose = { at: [0.14, -0.16, 0.26], axis: [1, 0, 0], pole: [1, 0.4, -0.4], shape: 'open', palm: [-1, 0, 0] };
  return (t: number): BodySpec => {
    const lean = E.sine(seg(t, LEAN + delay, LEAN + 8 + delay)) * (1 - E.out(seg(t, WHAT, WHAT + 4)));
    const back = E.out(seg(t, WHAT, WHAT + 4)) * (1 - 0.6 * seg(t, 96, 112));
    const peer = E.sine(seg(t, SIGN[0], SIGN[1])) * (1 - back);
    const arms = t < WHAT ? clasp : ARM.wide;
    return bodyOf({
      pelvis: v(x, pelvisY(1.02 - 0.03 * back) + Math.sin(t * 0.2 + seed) * 0.002, z - 0.06 * back),
      torso: [0.3 * lean + 0.12 * peer - 0.18 * back, yaw * (1 - back * 0.5), 0],
      armL: arms,
      armR: arms,
      feet: stance(x, z, yaw, 0.17),
      head: [0.35 * lean + 0.25 * peer - 0.12 * back, (seed - 1) * 0.08 * back, 0],
      face: face(t),
      shrug: 0.12 + 0.45 * back,
    });
  };
};
const middle = man(0, -0.35, 0, 1);
const leftMan = man(-0.66, 0.0, 2, 0);
const rightMan = man(0.66, 0.0, 1, 2);

/** each hat jumps off its head at WHAT and drops back on */
const Hat: React.FC<{ head?: Socket; f: number; k: number }> = ({ head, f, k }) => {
  const a = f - WHAT - k;
  const jump = a > 0 && a < 14 ? Math.sin((Math.PI * a) / 14) * 0.28 : 0;
  const spin = a > 0 && a < 14 ? Math.sin((Math.PI * a) / 14) * (k % 2 ? 0.5 : -0.5) : 0;
  return (
    <OnHead head={head} at={[0, 0.115 + jump, -0.01]} rot={[-0.06, spin, spin * 0.4]}>
      <TopHat band={['#C9242E', '#2F66E6', '#2E7A55'][k]} />
    </OnHead>
  );
};

type Props = { f: number };
/** Their breath in the cold: a puff every 40 frames or so from each, staggered. */
const Breath: React.FC<{ f: number; heads: (Socket | undefined)[] }> = ({ f, heads }) => {
  const puffs: Puff[] = [];
  heads.forEach((h, k) => {
    if (!h) return;
    const fwd = new THREE.Vector3(0, -0.02, 1).applyQuaternion(h.q);
    const at = h.pos.clone().add(new THREE.Vector3(0, -0.05, 0)).addScaledVector(fwd, 0.12);
    for (let j = 0; j < 5; j++) puffs.push({ at, f0: 6 + k * 13 + j * 38, dir: fwd.clone().multiplyScalar(0.35).add(new THREE.Vector3(0, 0.05, 0)), life: 40, size: 0.08, grow: 4, alpha: 0.16, n: 6, rise: 0.08, seed: 500 + k * 10 + j });
  });
  return <Puffs f={f} puffs={puffs} tint={[1.15, 1.12, 1.12]} />;
};
const HogProps: React.FC<{ shot: Shot; props: Props; rig?: RigView; cast?: CastView[] }> = ({ props: { f }, rig, cast }) => {
  const up = E.out(seg(f, SIGN[0], SIGN[1]));
  const wiggle = f > SIGN[1] ? Math.sin((f - SIGN[1]) * 0.8) * 0.08 * Math.exp(-(f - SIGN[1]) / 10) : 0;
  return (
    <>
      <Hat head={rig?.head} f={f} k={0} />
      <Hat head={cast?.[0]?.rig?.head} f={f} k={1} />
      <Hat head={cast?.[1]?.rig?.head} f={f} k={2} />
      {/* the hole and the sign that comes out of it */}
      <mesh position={[HOLE[0], 0.006, HOLE[1]]} rotation={[-Math.PI / 2, 0, 0]} material={mat('#0E0A08', { r: 1 })}>
        <circleGeometry args={[0.26, 32]} />
      </mesh>
      <mesh position={[HOLE[0], 0.03, HOLE[1]]} rotation={[-Math.PI / 2, 0, 0]} scale={[1, 1, 0.6]} castShadow receiveShadow material={surface('soil', soil(), { bumpScale: 1.2 })}>
        <torusGeometry args={[0.3, 0.07, 10, 36]} />
      </mesh>
      <mesh position={[HOLE[0], 0.03, HOLE[1]]} rotation={[-Math.PI / 2, 0, 0]} castShadow receiveShadow material={surface('snowField', snowMaps(11), { bumpScale: 1.1 })}>
        <torusGeometry args={[0.42, 0.08, 10, 40]} />
      </mesh>
      <Breath f={f} heads={[rig?.head, cast?.[0]?.rig?.head, cast?.[1]?.rig?.head]} />
      {up > 0 && (
        <group position={[HOLE[0], -0.42 + 0.86 * up, HOLE[1]]} rotation={[0, 0, wiggle]}>
          <Cyl p={[0, -0.12, 0]} r={0.018} h={0.5} c="#8A5A3A" />
          <Sign p={[0, 0.18, 0.02]} w={0.46} h={0.3} text="BACK IN|6 WEEKS" bg="#D9B07A" fg="#4A2A18" radius={12} depth={0.03} />
        </group>
      )}
    </>
  );
};

// ---------------------------------------------------------------- the set: Gobbler's Knob at sunrise
const SUN_DIR = new THREE.Vector3(-0.35, 0.2, -1).normalize();
const PINES: [number, number, number][] = (() => {
  const r = rng(812);
  const out: [number, number, number][] = [];
  for (let i = 0; i < 46; i++) {
    const z = -3.4 - r() * 13;
    const x = (r() - 0.5) * (8 + -z * 1.3);
    if (Math.abs(x + 1.4) < 0.9 && z > -9) continue; // a gap where the sun comes through
    out.push([x, z, 0.75 + r() * 0.75]);
  }
  return out;
})();
/** A spruce: tiers of needle cones, each with snow on top. */
const Pine: React.FC<{ p: [number, number, number] }> = ({ p: [x, z, s] }) => {
  const nd = surface('needles', needles(), { bumpScale: 1.2, color: '#9AB0A0' });
  const sn = surface('snowCap', snowMaps(13), { bumpScale: 0.4 });
  const bk = surface('bark', bark(), { bumpScale: 1 });
  const tiers = [0, 1, 2, 3, 4];
  return (
    <group position={[x, 0, z]} scale={s}>
      <mesh position={[0, 0.5, 0]} material={bk} castShadow>
        <cylinderGeometry args={[0.07, 0.11, 1.0, 8]} />
      </mesh>
      {tiers.map((i) => {
        const y = 0.75 + i * 0.62;
        const rad = 1.05 - i * 0.19;
        return (
          <group key={i} position={[0, y, 0]} rotation={[0, i * 0.7, 0]}>
            <mesh material={nd} castShadow receiveShadow>
              <coneGeometry args={[rad, 1.05, 9, 1]} />
            </mesh>
            <mesh position={[0, 0.16, 0]} scale={[0.86, 0.7, 0.86]} material={sn} castShadow>
              <coneGeometry args={[rad, 0.9, 9, 1, true]} />
            </mesh>
          </group>
        );
      })}
    </group>
  );
};
const knobSign = () =>
  picture('gobblersKnob', 512, 160, (c, w, h) => {
    c.font = `70px ${FONTS.title}`;
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillStyle = '#F3E2B8';
    c.fillText("GOBBLER'S KNOB", w / 2, h / 2 + 4);
  });

const Set: React.FC<{ f: number }> = ({ f }) => {
  const snow = surface('snowField', snowMaps(11), { bumpScale: 1.1 });
  const wood = surface('fenceWood', planks({ hue: 26, light: 34, sat: 18, n: 4, seed: 52, weather: 1 }), { bumpScale: 0.8 });
  const signWood = surface('signWood', planks({ hue: 22, light: 24, sat: 40, n: 3, seed: 53 }), { bumpScale: 0.6 });
  const sunAt = SUN_DIR.clone().multiplyScalar(30).add(new THREE.Vector3(0, 0, 0));
  return (
    <>
      <color attach="background" args={['#F2B48C']} />
      <fog attach="fog" args={['#E8B49A', 7, 30]} />
      <Sky top="#4A6AB0" mid="#E89AA0" low="#FFC890" />
      {/* the low sun behind the trees: its disc and glare */}
      <mesh position={sunAt}>
        <sphereGeometry args={[0.9, 24, 16]} />
        <meshBasicMaterial color={new THREE.Color(6, 4.2, 2.4)} fog={false} />
      </mesh>
      <Halo p={sunAt} s={14} c="#FFB070" i={0.7} id="sunGlare" />
      {/* ---- light: the sun behind them rims everything gold; the blue sky fills their faces */}
      <directionalLight position={[SUN_DIR.x * 20, SUN_DIR.y * 20, SUN_DIR.z * 20]} color="#FFB870" intensity={6.5} castShadow shadow-mapSize={[4096, 4096]} shadow-bias={-0.0004} shadow-normalBias={0.04} shadow-radius={3}>
        <orthographicCamera attach="shadow-camera" args={[-8, 8, 8, -8, 1, 50]} />
      </directionalLight>
      <hemisphereLight args={['#8FAEE8', '#E8DCEC', 0.45]} />
      <directionalLight position={[1.5, 2.2, 6]} color="#C8D4FF" intensity={0.75} />
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, -8]} geometry={geo('hogGround', () => metric(new THREE.PlaneGeometry(60, 40, 1, 1), 2.2))} material={snow} receiveShadow />
      {/* soft drifts */}
      {[[-3.2, -1.6, 1.6], [3.4, -1.2, 1.3], [-1.8, 1.8, 0.9], [2.6, 2.2, 1.1]].map(([x, z, k], i) => (
        <mesh key={i} position={[x, -0.05, z]} scale={[1.8 * k, 0.35 * k, 1.1 * k]} material={snow} receiveShadow castShadow>
          <sphereGeometry args={[0.6, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2]} />
        </mesh>
      ))}
      <Glitter f={f} n={900} area={[-4, 4, -3, 3]} seed={95} tint={[8, 7, 6]} size={0.016} rate={0.3} />
      {PINES.map((p, i) => (
        <Pine key={i} p={p} />
      ))}
      {/* a split-rail fence and the sign */}
      {[-3.6, -1.2, 1.2, 3.6].map((x) => (
        <Slab key={x} p={[x, 0.55, -2.7]} s={[0.12, 1.1, 0.12]} m={wood} tile={1.2} rot={[0, 0, 0]} />
      ))}
      {[0.45, 0.85].map((y) => (
        <Slab key={y} p={[0, y, -2.7]} s={[7.4, 0.09, 0.07]} m={wood} tile={1.2} />
      ))}
      <Slab p={[0, 0.9, -2.7]} s={[7.4, 0.03, 0.08]} m={snow} shadow={false} round={0.012} />
      <group position={[-2.1, 0, -2.2]} rotation={[0, 0.25, 0]}>
        {[-0.55, 0.55].map((x) => (
          <Slab key={x} p={[x, 0.7, 0]} s={[0.09, 1.4, 0.09]} m={signWood} tile={1} rot={[0, 0, 0]} />
        ))}
        <Slab p={[0, 1.2, 0.05]} s={[1.4, 0.42, 0.05]} m={signWood} tile={1} rot={[0, 0, 0]} />
        <mesh position={[0, 1.2, 0.08]} material={once('knobText', () => new THREE.MeshStandardMaterial({ map: knobSign(), transparent: true, roughness: 0.8 }))}>
          <planeGeometry args={[1.32, 0.4]} />
        </mesh>
        <Slab p={[0, 1.43, 0.05]} s={[1.42, 0.04, 0.09]} m={snow} shadow={false} round={0.015} rot={[0, 0, 0]} />
      </group>
      <Snowfall f={f} n={500} min={[-4, 0, -4]} size={[8, 4, 8]} fall={0.12} flake={[0.006, 0.013]} tint={[1.6, 1.4, 1.2]} alpha={0.8} wind={[0.05, 0.03]} seed={96} additive />
    </>
  );
};
/** Light coming through the gap in the trees, and ice crystals glittering in it. */
const hogAir = (): AirDef => {
  const beams: Beam[] = [-2.6, -1.9, -1.3, -0.6, 0.2].map((x, i) => ({ start: new THREE.Vector3(x - 1.2, 1.6 + i * 0.25, -8), dir: new THREE.Vector3(0.28, -0.14, 1).normalize(), len: 10, width: 0.5 + (i % 2) * 0.4, k: 0.55 }));
  return { beams, beamColor: '#FFC890', motes: motesInBeams(beams, 160, 0, 1.2, 77), moteTint: [3, 2.4, 1.8] };
};

export const groundhog: ClipDef<Props> = {
  id: 'joke-groundhog-3d',
  set: 'custom',
  Set,
  air: hogAir,
  envAt: [0, 1.4, 1.8],
  remap: makeRemap(),
  character: 'blender',
  cast: [({ t }) => leftMan(t), ({ t }) => rightMan(t)],
  camera: camDef(
    {
      az: [[0, 6], [SIGN[0], 2], [WHAT, 0], [165, -4]],
      y: [[0, 1.2], [LEAN, 1.1], [SIGN[0], 0.85], [SIGN[1], 0.7], [WHAT, 1.0], [165, 1.1]],
      dist: [[0, 6.6], [LEAN, 6.2], [SIGN[0], 4.8], [SIGN[1], 3.4], [WHAT, 4.6], [WHAT + 10, 6.0], [165, 6.4]],
      ty: [[0, 1.25], [LEAN, 1.15], [SIGN[0], 0.8], [SIGN[1], 0.55], [WHAT, 0.9], [WHAT + 10, 1.25], [165, 1.25]],
      tz: [[0, 0.1], [SIGN[1], HOLE[1]], [WHAT + 10, 0.1], [165, 0.1]],
      fov: [[0, 40], [165, 40]],
    },
    [[WHAT, 0.9], [SIGN[1], 0.3]],
    [WHAT],
  ),
  state: ({ t, f }: Shot) => ({ body: middle(t), props: { f } }),
  Props: HogProps,
  bursts: [{ burst: { t0: SIGN[0] + 2, n: 30, speed: 0.8, up: 0.3, drag: 3, life: 18, size: 0.05, grow: 2, alpha: 0.5, floor: true, tint: [1.6, 1.65, 1.75] }, at: () => [v(HOLE[0], 0.05, HOLE[1])] }],
  words: [
    { f: 20, text: '.', x: 540, y: 820, size: 140, rot: 0, dur: 9 },
    { f: 30, text: '. .', x: 540, y: 820, size: 140, rot: 0, dur: 9 },
    { f: 40, text: '. . .', x: 540, y: 820, size: 140, rot: 0, dur: 16 },
    { f: 77, text: 'WHAT?!', x: 540, y: 560, size: 220, rot: -6 },
  ],
  shorts: true,
  cardLift: 0.12,
  card: { kind: 'ribbon', title: 'GROUNDHOG DAY', start: CARD, pts: '6', unit: 'WEEKS', caption: 'PHIL HAS SPOKEN', color: '#8E5229', dark: '#5E331A', light: '#F2D9C2' },
  fx: fxHits([[WHAT, 0.9]], { exp: 0.88 }),
};
void Box;
