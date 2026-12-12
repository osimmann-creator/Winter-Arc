import React from 'react';
import * as THREE from 'three';
import { RigView } from '../blender/rig';
import { E, rng, seg } from '../kit/math';
import { ArmPose, armTrack, blendArm, v } from '../kit/moves';
import { faceTimeline, makeRemap } from '../kit/rig';
import { CastView, ClipDef, Shot } from '../kit/stage';
import { ARM, Box, Cyl, Sign, Sky, Tree, bodyOf, camDef, fxHits, mat, reach, sitAt } from './kit';
import { Glitter, Halo, Snowfall, geo, metric, once, picture, snowMaps, soil, surface } from './look';
import { OnHead, Shades } from './wear';

// joke-spring-3d · Early Spring. A grey morning over the groundhog hole, snow
// coming down. Phil pops out to his waist (12) and looks down for his shadow
// (24): nothing there, just a dotted outline and a ? (30). NO SHADOW! (40).
// On go the shades (54), the clouds roll off and the sun comes out (60), a
// beach chair and umbrella pop open right there in the snow (76), and Phil
// hops out and flops into it, arms behind his head (84-92). A glint off the
// shades (98). Card 120.

const POP = 12;
const LOOK = 24;
const Q = 30;
const NOSHADOW = 40;
const SHADES0 = 46;
const SHADES = 54;
const SUN = 60;
const CHAIR = 76;
const HOP0 = 82;
const HOP1 = 91;
const GLINT = 98;
const CARD = 120;

const RED = '#D9644F';
const HOLE: [number, number] = [0, 0];
const CHAIR_AT: [number, number] = [0.95, 0.3];
const CHAIR_YAW = -0.4;
const SEAT_Y = 0.3;
const OUTLINE_Z = 0.62;

// ---------------------------------------------------------------- Phil
const toFace: ArmPose = { at: [0.08, 0.72, 0.26], axis: [-0.5, 0.7, 0.3], pole: [1, -0.5, -0.2], shape: 'grip', palm: [-1, 0, 0] };
const behind: ArmPose = { at: [0.18, 0.86, -0.1], axis: [-1, 0.1, -0.2], pole: [1, 0.5, 0.1], shape: 'open', palm: [0, 0, 1] };
const armR = armTrack([[0, ARM.hang], [SHADES0, ARM.hang], [SHADES0 + 5, toFace, 5], [SHADES + 1, toFace], [SHADES + 6, ARM.hips, 5], [HOP0, ARM.hips], [HOP0 + 3, ARM.wide, 3], [HOP1 + 2, behind, 5]]);
const armL = armTrack([[0, ARM.hang], [HOP0, ARM.hang], [HOP0 + 3, ARM.wide, 3], [HOP1 + 3, behind, 5]]);
const face = faceTimeline(
  [[0, 'breath'], [POP, 'happy'], [LOOK, 'focus'], [Q, 'wow'], [NOSHADOW, 'grin'], [SHADES, 'cocky'], [SUN, 'smile'], [HOP0, 'happy'], [HOP1, 'cocky'], [GLINT, 'grin']],
  { blinks: [8, 20, 36, 70, 110] },
);
const SEAT = sitAt(CHAIR_AT[0], CHAIR_AT[1], CHAIR_YAW, SEAT_Y, 0, 0.62, 0.15);
const pelvisAt = (t: number) => {
  const buried = -0.86;
  const waist = -0.2;
  if (t < POP) return v(HOLE[0], buried - 0.6, HOLE[1]);
  if (t < HOP0) {
    const k = E.back(seg(t, POP, POP + 7));
    const sh = t >= SUN && t < SUN + 10 ? 0.01 * Math.sin((t - SUN) * 1.2) : 0;
    return v(HOLE[0], buried - 0.6 + (waist - buried + 0.6) * k + sh, HOLE[1]);
  }
  const k = seg(t, HOP0, HOP1);
  const y0 = waist;
  const y1 = SEAT.pelvis.y;
  const y = y0 + (y1 - y0) * k + 0.9 * Math.sin(Math.PI * k);
  const land = t >= HOP1 && t < HOP1 + 6 ? 0.04 * Math.sin(Math.PI * seg(t, HOP1, HOP1 + 6)) : 0;
  return v(HOLE[0] + (SEAT.pelvis.x - HOLE[0]) * E.inOut(k), y - land, HOLE[1] + (SEAT.pelvis.z - HOLE[1]) * E.inOut(k));
};
const phil = (t: number) => {
  const pel = pelvisAt(t);
  const air = seg(t, HOP0, HOP1);
  const yaw = CHAIR_YAW * E.inOut(air);
  const hanging = {
    L: { at: v(pel.x + 0.1, pel.y - 0.9, pel.z - 0.02), yaw: 0.1, pitch: 0.4 },
    R: { at: v(pel.x - 0.1, pel.y - 0.88, pel.z + 0.02), yaw: -0.1, pitch: 0.5 },
  };
  const tuck = Math.sin(Math.PI * air);
  const toSeat = E.inOut(seg(t, HOP0 + 2, HOP1));
  const foot = (s: 'L' | 'R') => {
    const a = hanging[s].at.clone().add(v(0, 0.35 * tuck, 0.25 * tuck));
    const b = (SEAT.feet[s].at as THREE.Vector3).clone();
    return { at: a.lerp(b, toSeat), yaw: hanging[s].yaw + (SEAT.feet[s].yaw - hanging[s].yaw) * toSeat, pitch: hanging[s].pitch * (1 - toSeat) };
  };
  const feet = t >= HOP1 ? SEAT.feet : t >= HOP0 ? { L: foot('L'), R: foot('R') } : hanging;
  const down = E.inOut(seg(t, LOOK, LOOK + 4)) * (1 - E.inOut(seg(t, NOSHADOW + 4, NOSHADOW + 10)));
  const sky = E.inOut(seg(t, SUN - 2, SUN + 4)) * (1 - E.inOut(seg(t, SUN + 14, SUN + 20)));
  const recline = E.inOut(seg(t, HOP1 - 1, HOP1 + 5));
  const fc = face(t);
  fc.gaze = down > 0.3 ? [0, -0.45] : sky > 0.3 ? [0.2, 0.4] : [0, 0];
  const b = bodyOf({
    pelvis: pel,
    torso: [0.06 + 0.28 * down - 0.08 * sky - 0.5 * recline - 0.15 * air, yaw, 0],
    armL: blendArm(armL(t), ARM.wide, 0.25 * air),
    armR: armR(t),
    feet,
    head: [0.4 * down - 0.35 * sky + 0.22 * recline, 0.12 * Math.sin(t * 0.08) * (1 - recline), 0],
    face: fc,
    shrug: 0.1,
  });
  // his elbows on the rim of the hole while he's up to his waist
  if (t >= POP + 4 && t < HOP0 + 2) {
    const w = E.inOut(seg(t, POP + 4, POP + 9)) * (1 - seg(t, HOP0 - 1, HOP0 + 2));
    reach(b, 'L', v(HOLE[0] + 0.4, 0.07, HOLE[1] + 0.12), w, 'open');
    if (t < SHADES0) reach(b, 'R', v(HOLE[0] - 0.4, 0.07, HOLE[1] + 0.12), w * (1 - seg(t, SHADES0 - 3, SHADES0)), 'open');
  }
  return b;
};

// ---------------------------------------------------------------- props
const OUTLINE = (() => {
  // a little groundhog-man shape of dots on the snow: head, shoulders, body
  const pts: [number, number][] = [];
  for (let i = 0; i < 14; i++) pts.push([0.11 * Math.cos((i / 14) * Math.PI * 2), 0.55 + 0.11 * Math.sin((i / 14) * Math.PI * 2)]);
  for (let i = 0; i < 26; i++) {
    const a = (i / 26) * Math.PI * 2;
    pts.push([0.24 * Math.cos(a), 0.18 + 0.26 * Math.sin(a)]);
  }
  return pts;
})();
const stripes = (key: string, a: string, b: string, n: number) =>
  picture(key, 256, 256, (c, w, h) => {
    for (let i = 0; i < n; i++) {
      c.fillStyle = i % 2 ? b : a;
      c.fillRect((i * w) / n, 0, w / n + 1, h);
    }
  });
const Chair: React.FC<{ k: number }> = ({ k }) => {
  const fabric = once('esChairMat', () => new THREE.MeshStandardMaterial({ map: stripes('es-chair', '#FF7A59', '#FFF2D8', 6), roughness: 0.8, side: THREE.DoubleSide }));
  return (
    <group position={[CHAIR_AT[0], 0, CHAIR_AT[1]]} rotation={[0, CHAIR_YAW, 0]} scale={k}>
      {/* the frame: two side rails and legs */}
      {[-1, 1].map((s) => (
        <group key={s} position={[s * 0.25, 0, 0]}>
          <Cyl p={[0, 0.17, 0.12]} r={0.012} h={0.36} c="#C9C2B4" rot={[0.5, 0, 0]} o={{ m: 0.6, r: 0.3 }} />
          <Cyl p={[0, 0.17, -0.12]} r={0.012} h={0.36} c="#C9C2B4" rot={[-0.5, 0, 0]} o={{ m: 0.6, r: 0.3 }} />
          <Cyl p={[0, 0.55, -0.32]} r={0.012} h={0.62} c="#C9C2B4" rot={[-0.45, 0, 0]} o={{ m: 0.6, r: 0.3 }} />
          <Cyl p={[0, 0.3, 0.06]} r={0.012} h={0.5} c="#C9C2B4" rot={[Math.PI / 2, 0, 0]} o={{ m: 0.6, r: 0.3 }} />
        </group>
      ))}
      {/* the sling seat and the reclined back */}
      <mesh position={[0, 0.27, 0.06]} rotation={[-Math.PI / 2 + 0.12, 0, 0]} material={fabric} castShadow geometry={geo('esSeat', () => new THREE.PlaneGeometry(0.5, 0.46, 1, 6))} />
      <mesh position={[0, 0.55, -0.3]} rotation={[-0.45, 0, 0]} material={fabric} castShadow geometry={geo('esBack', () => new THREE.PlaneGeometry(0.5, 0.6))} />
    </group>
  );
};
const Umbrella: React.FC<{ k: number; f: number }> = ({ k, f }) => {
  const canopy = once('esUmbMat', () => new THREE.MeshStandardMaterial({ map: stripes('es-umb', '#FFD064', '#FF7A59', 12), roughness: 0.7, side: THREE.DoubleSide }));
  return (
    <group position={[CHAIR_AT[0] + 0.3, 0, CHAIR_AT[1] - 0.95]} rotation={[-0.12, 0, -0.06]}>
      <Cyl p={[0, 1.05 * Math.min(1, k * 1.5), 0]} r={0.016} h={2.1 * Math.min(1, k * 1.5)} c="#F2F0E8" o={{ r: 0.4 }} />
      <group position={[0, 2.05, 0]} rotation={[0, f * 0.01, 0]} scale={[k, Math.max(0.05, k), k]}>
        <mesh position={[0, 0.12, 0]} material={canopy} castShadow geometry={geo('esCanopy', () => new THREE.ConeGeometry(0.85, 0.32, 12, 1, true))} />
      </group>
    </group>
  );
};
type Props = { f: number };
const SpringProps: React.FC<{ shot: Shot; props: Props; rig?: RigView }> = ({ props: { f }, rig }) => {
  const head = rig?.head;
  const hand = rig?.sockets.R?.pos;
  const ok = f >= Q - 4 ? E.inOut(seg(f, Q - 4, Q)) * (1 - seg(f, 56, 61)) : 0;
  const qk = f >= Q ? E.back(seg(f, Q, Q + 9)) * (1 - seg(f, 56, 61)) : 0;
  const ck = f >= CHAIR ? E.back(seg(f, CHAIR, CHAIR + 9)) : 0;
  const uk = f >= CHAIR + 2 ? E.back(seg(f, CHAIR + 2, CHAIR + 12)) : 0;
  const gk = f >= GLINT && f < GLINT + 14 ? Math.sin(Math.PI * seg(f, GLINT, GLINT + 14)) : 0;
  return (
    <>
      {/* the shades: in his hand on the way up, then on */}
      {hand && f >= SHADES0 + 3 && f < SHADES && (
        <group position={hand.clone().add(v(0, 0.05, 0.04))} rotation={[0, 0.3, 0]}>
          <Shades />
        </group>
      )}
      {f >= SHADES && (
        <OnHead head={head} at={[0, 0.043, 0.117]}>
          <Shades />
          {gk > 0 && <Halo p={[0.034, 0.005, 0.02]} s={0.25 * gk} c="#FFFFFF" i={1.6 * gk} id="esGlint" />}
        </OnHead>
      )}
      {/* where his shadow should be: a dotted outline and a ? */}
      {ok > 0.01 &&
        OUTLINE.map(([x, z], i) => (
          <mesh key={i} position={[HOLE[0] + x, 0.012, HOLE[1] + OUTLINE_Z + z]} rotation={[-Math.PI / 2, 0, 0]} material={mat('#3A3A55', { r: 1 })} scale={ok} geometry={geo('esDot', () => new THREE.CircleGeometry(0.018, 10))} />
        ))}
      {qk > 0.01 && (
        <group position={[HOLE[0], 0.42 + 0.03 * Math.sin(f * 0.3), HOLE[1] + OUTLINE_Z + 0.25]} scale={qk} rotation={[0, 0, 0.12 * Math.sin(f * 0.2)]}>
          <Sign w={0.24} h={0.3} text="?" bg="#FFD064" fg="#341720" depth={0.02} radius={30} glow={0.3} />
        </group>
      )}
      {ck > 0.001 && <Chair k={ck} />}
      {uk > 0.001 && <Umbrella k={uk} f={f} />}
      {head && f >= POP + 2 && (
        <group position={[head.pos.x, head.pos.y + 0.46, head.pos.z]} scale={E.back(seg(f, POP + 2, POP + 8)) * (f >= CARD - 6 ? 1 - seg(f, CARD - 6, CARD) : 1)}>
          <Sign w={0.46} h={0.15} text="PHIL" bg={RED} fg="#FFFFFF" depth={0.03} glow={0.2} radius={40} />
        </group>
      )}
      {/* the hole: a dark mouth, a soil ring, a snow lip */}
      <group position={[HOLE[0], 0, HOLE[1]]}>
        <mesh position={[0, 0.006, 0]} rotation={[-Math.PI / 2, 0, 0]} material={mat('#0E0A08', { r: 1 })} geometry={geo('esHole', () => new THREE.CircleGeometry(0.3, 32))} />
        <mesh position={[0, 0.03, 0]} rotation={[-Math.PI / 2, 0, 0]} scale={[1, 1, 0.6]} castShadow receiveShadow material={surface('soil', soil(), { bumpScale: 1.2 })} geometry={geo('esSoil', () => new THREE.TorusGeometry(0.34, 0.08, 10, 36))} />
        <mesh position={[0, 0.04, 0]} rotation={[-Math.PI / 2, 0, 0]} castShadow receiveShadow material={surface('snowField', snowMaps(11), { bumpScale: 1.1 })} geometry={geo('esLip', () => new THREE.TorusGeometry(0.48, 0.1, 10, 40))} />
      </group>
    </>
  );
};

// ---------------------------------------------------------------- the clearing, grey then sunny
const PINES: [number, number, number][] = (() => {
  const r = rng(733);
  const out: [number, number, number][] = [];
  for (let i = 0; i < 40; i++) {
    const z = -3.2 - r() * 12;
    const x = (r() - 0.5) * (9 + -z * 1.2);
    out.push([x, z, 0.9 + r() * 0.9]);
  }
  return out;
})();
const CLOUDS: { x: number; y: number; z: number; s: number; d: number }[] = (() => {
  const r = rng(61);
  return Array.from({ length: 9 }, (_, i) => ({ x: -9 + i * 2.3 + (r() - 0.5), y: 6 + r() * 2.5, z: -16 - r() * 4, s: 1.6 + r() * 1.2, d: i % 2 ? 1 : -1 }));
})();
const Set: React.FC<{ f: number }> = ({ f }) => {
  const snow = surface('snowField', snowMaps(11), { bumpScale: 1.1 });
  const k = E.inOut(seg(f, SUN, SUN + 16));
  const top = new THREE.Color('#7D8596').lerp(new THREE.Color('#3E86E0'), k);
  const mid = new THREE.Color('#B8BEC8').lerp(new THREE.Color('#AEDBFF'), k);
  const fogC = new THREE.Color('#B8BEC8').lerp(new THREE.Color('#D6EEFF'), k);
  const cloudC = new THREE.Color('#9AA0AC').lerp(new THREE.Color('#FFFFFF'), k);
  return (
    <>
      <color attach="background" args={[fogC.getStyle()]} />
      <fog attach="fog" args={[fogC.getStyle(), 9, 34]} />
      <Sky top={`#${top.getHexString()}`} mid={`#${mid.getHexString()}`} low={k > 0.5 ? '#E8F6FF' : '#E2E6EC'} />
      <directionalLight position={[3, 6, 3]} color="#FFEAC8" intensity={0.7 + 2.4 * k} castShadow shadow-mapSize={[2048, 2048]} shadow-bias={-0.0004} shadow-normalBias={0.04} shadow-radius={2 + 6 * (1 - k)}>
        <orthographicCamera attach="shadow-camera" args={[-6, 6, 6, -6, 1, 30]} />
      </directionalLight>
      <hemisphereLight args={['#C8D0DE', '#F2F4F8', 1.35 - 0.3 * k]} />
      <directionalLight position={[1.5, 2.5, 6]} color="#DCE6FF" intensity={0.7} />
      {/* the sun, and the clouds rolling off it */}
      <mesh position={[4, 9.5, -24]} material={mat('#FFF4C8', { r: 1 })} geometry={geo('esSun', () => new THREE.SphereGeometry(1.4, 24, 16))} />
      <Halo p={[4, 9.5, -23]} s={12} c="#FFE2A0" i={0.05 + 1.0 * k} id="esSunGlow" />
      {CLOUDS.map((c, i) => {
        const off = c.d * 14 * E.in(seg(f, SUN - 2 + (i % 3) * 2, SUN + 16 + (i % 3) * 2));
        return (
          <group key={i} position={[c.x + off, c.y, c.z]} scale={c.s}>
            {[[0, 0, 0, 1], [0.9, -0.15, 0.1, 0.75], [-0.9, -0.2, 0, 0.7], [0.3, 0.45, -0.1, 0.7]].map(([x, y, z, s], j) => (
              <mesh key={j} position={[x, y, z]} scale={s} geometry={geo('esCloud', () => new THREE.SphereGeometry(1, 16, 10))}>
                <meshStandardMaterial color={cloudC} roughness={1} />
              </mesh>
            ))}
          </group>
        );
      })}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, -6]} geometry={geo('esGround', () => metric(new THREE.PlaneGeometry(60, 44, 1, 1), 2.2))} material={snow} receiveShadow />
      <Glitter f={f} n={600} area={[-4, 4, -3, 3]} seed={71} tint={[1 + 2.5 * k, 1 + 2.5 * k, 1.1 + 2.5 * k]} size={0.016} rate={0.3} />
      {PINES.map(([x, z, s], i) => <Tree key={i} p={[x, 0, z]} s={s * 1.5} snow c="#244A36" />)}
      {/* a snowman someone left, for scale */}
      <group position={[-1.6, 0, -1.4]}>
        <mesh position={[0, 0.28, 0]} material={mat('#F8FAFC', { r: 0.9 })} castShadow geometry={geo('esSm1', () => new THREE.SphereGeometry(0.3, 20, 14))} />
        <mesh position={[0, 0.7, 0]} material={mat('#F8FAFC', { r: 0.9 })} castShadow geometry={geo('esSm2', () => new THREE.SphereGeometry(0.21, 20, 14))} />
        <mesh position={[0, 1.0, 0]} material={mat('#F8FAFC', { r: 0.9 })} castShadow geometry={geo('esSm3', () => new THREE.SphereGeometry(0.15, 20, 14))} />
        <Box p={[0, 1.0, 0.15]} s={[0.03, 0.03, 0.1]} c="#F2853A" r={0.01} />
      </group>
      <Snowfall f={f} n={600} min={[-4, 0, -4]} size={[8, 4, 8]} fall={0.16} flake={[0.006, 0.013]} tint={[1.5, 1.5, 1.6]} alpha={0.85 * (1 - E.inOut(seg(f, SUN - 2, SUN + 8)))} wind={[0.06, 0.03]} seed={72} additive={false} />
    </>
  );
};

export const spring: ClipDef<Props> = {
  id: 'joke-spring-3d',
  set: 'custom',
  Set,
  envAt: [0, 1.4, 1.8],
  remap: makeRemap(),
  character: 'blender',
  skirtStiff: 0.9,
  shorts: true,
  camera: camDef(
    {
      az: [[0, 6], [LOOK, 10], [NOSHADOW, 6], [SHADES, 2], [SUN, 0], [CHAIR, -6], [GLINT, -10], [165, -8]],
      y: [[0, 0.95], [LOOK, 1.1], [NOSHADOW, 1.0], [SHADES, 0.95], [SUN, 1.1], [CHAIR, 1.2], [GLINT, 1.15], [165, 1.25]],
      dist: [[0, 3.6], [POP + 8, 3.2], [LOOK, 3.0], [NOSHADOW, 3.3], [SHADES, 2.6], [SUN, 3.6], [70, 4.6], [CHAIR, 4.4], [HOP1, 4.5], [HOP1 + 5, 4.0], [GLINT, 3.4], [CARD, 4.2], [165, 4.5]],
      ty: [[0, 0.35], [POP + 8, 0.5], [LOOK, 0.4], [NOSHADOW, 0.4], [SHADES, 0.62], [SUN, 1.0], [70, 1.5], [CHAIR, 0.9], [HOP1, 1.0], [HOP1 + 5, 0.8], [GLINT, 0.75], [CARD, 0.9], [165, 0.95]],
      tx: [[0, 0], [CHAIR - 4, 0], [CHAIR, 0.35], [HOP1, 0.7], [165, 0.65]],
      tz: [[0, 0.1], [LOOK, 0.3], [NOSHADOW, 0.25], [SHADES, 0.05], [CHAIR, 0.15], [HOP1, 0.3], [165, 0.3]],
      fov: [[0, 40], [165, 40]],
    },
    [[POP, 0.3], [NOSHADOW, 0.15], [CHAIR, 0.2], [HOP1 + 9, 0.25]],
    [],
  ),
  state: ({ t, f }: Shot) => ({ body: phil(t), props: { f } }),
  Props: SpringProps as React.FC<{ shot: Shot; props: Props; rig?: RigView; cast?: CastView[] }>,
  bursts: [
    { burst: { t0: POP, n: 36, speed: 1.1, up: 1.0, drag: 3, life: 20, size: 0.06, grow: 2, alpha: 0.6, floor: true, tint: [1.6, 1.65, 1.75] }, at: () => [v(HOLE[0], 0.08, HOLE[1])] },
    { burst: { t0: HOP0 + 1, n: 30, speed: 0.9, up: 0.8, drag: 3, life: 18, size: 0.05, grow: 2, alpha: 0.55, floor: true, tint: [1.6, 1.65, 1.75] }, at: () => [v(HOLE[0], 0.08, HOLE[1])] },
  ],
  words: [{ f: NOSHADOW, text: 'NO SHADOW!', x: 540, y: 1150, size: 130, rot: -6, color: '#FFD064', dur: 26 }],
  cardLift: 0.12,
  card: { kind: 'ribbon', title: 'EARLY SPRING', start: CARD, pts: '3', unit: 'DAYS', caption: 'NO SHADOW', color: '#45B87A', dark: '#2E7E52', light: '#DDF6E6' },
  fx: fxHits([[POP, 0.3], [HOP1, 0.3]], { exp: 0.95 }),
};
