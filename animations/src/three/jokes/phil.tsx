import React from 'react';
import * as THREE from 'three';
import { RigView } from '../blender/rig';
import { E, clamp, rng, seg } from '../kit/math';
import { ArmPose, armTrack, v } from '../kit/moves';
import { BodySpec, Pose, faceTimeline, makeRemap } from '../kit/rig';
import { CastView, ClipDef, Shot } from '../kit/stage';
import { ARM, Cyl, Sign, Sky, Tree, bodyOf, camDef, fxHits, mat, pelvisY, placer, stance } from './kit';
import { FONTS, Glitter, Halo, Slab, Snowfall, geo, metric, once, picture, planks, snowMaps, soil, surface } from './look';
import { OnHead } from './wear';

// joke-phil-3d · Punxsutawney Phil. A snowy clearing under a grey sky, a
// burrow with PHIL'S BURROW on a post. The ground rumbles (8), and Phil pops
// out (POP! 22), lands, stretches, very pleased with himself. The clouds part
// and the sun comes out (48). He looks down and sees his shadow on the snow
// (GASP! 58) and drops straight back down the hole (FWOOP 68), his hat a beat
// behind him. The clouds close again and a banner drops (82): FORECAST, 6 MORE
// WEEKS OF WINTER ARC. Card 122.

const RUMBLE = 8;
const POP = 22;
const LAND = 31;
const SUN = 48;
const SPOT = 58;
const HOP = 64;
const DIVE = 68;
const BANNER = 82;
const CARD = 122;

const FUR = '#A8692E';
const RED = '#D9644F';
const HOLE: [number, number] = [0, 0];
const STAND: [number, number] = [0.05, 0.55];
const SUN_POS = new THREE.Vector3(-3, 7, -12);

// ---------------------------------------------------------------- Phil
const stretch: ArmPose = { at: [0.34, 1.18, 0.02], axis: [0, 1, 0], pole: [1, -0.3, -0.4], shape: 'fist' };
const shade: ArmPose = { at: [0.06, 0.92, 0.3], axis: [1, 0, 0.2], pole: [1, -0.6, -0.2], shape: 'open', palm: [0, -1, 0] };
const armL = armTrack([[0, ARM.surrender], [POP, ARM.cheer, 2], [LAND, ARM.wide, 3], [36, stretch, 5], [44, ARM.hips, 5], [SUN + 1, shade, 4], [SPOT - 1, ARM.hang, 2], [SPOT + 1, ARM.panic, 2], [HOP, ARM.surrender, 3]]);
const armR = armTrack([[0, ARM.surrender], [POP, ARM.cheer, 2], [LAND, ARM.wide, 3], [36, stretch, 5], [44, ARM.hips, 5], [SPOT - 1, ARM.hips, 2], [SPOT + 1, ARM.panic, 2], [HOP, ARM.surrender, 3]]);
const face = faceTimeline(
  [[0, 'strain'], [POP, 'happy'], [LAND, 'grin'], [36, 'breath'], [40, 'wow'], [44, 'cocky'], [SUN, 'happy'], [SPOT, 'pop'], [SPOT + 3, 'panic'], [DIVE, 'panic']],
  { blinks: [34, 46, 54] },
);

/** pelvis height above the floor of the world: under the snow, the jump out, standing, the drop back in */
const phil = (t: number): BodySpec => {
  const fc = face(t);
  const sY = pelvisY(1.0);
  let pel: THREE.Vector3;
  let feet;
  let lean = 0.02;
  const P0 = placer(HOLE[0], HOLE[1], 0);
  const hanging = (p: THREE.Vector3, k = 1) => ({
    L: { at: v(p.x + 0.1, p.y - 0.9 * k, p.z - 0.02), yaw: 0.1, pitch: 0.4 },
    R: { at: v(p.x - 0.1, p.y - 0.88 * k, p.z + 0.02), yaw: -0.1, pitch: 0.5 },
  });
  if (t < POP - 1) {
    // under the snow, waiting
    pel = v(HOLE[0], -1.6, HOLE[1]);
    feet = hanging(pel);
  } else if (t < LAND) {
    // up and out in an arc, landing at the front edge
    const k = seg(t, POP - 1, LAND);
    const x = HOLE[0] + (STAND[0] - HOLE[0]) * k;
    const z = HOLE[1] + (STAND[1] - HOLE[1]) * E.inOut(k);
    const y = -1.6 + (sY + 1.6) * k + 1.25 * Math.sin(Math.PI * k);
    pel = v(x, y, z);
    feet = hanging(pel, 0.9 + 0.1 * k);
    lean = -0.08;
  } else if (t < HOP) {
    const land = t < LAND + 5 ? 0.08 * Math.sin(Math.PI * seg(t, LAND, LAND + 5)) : 0;
    const proud = t >= 44 && t < SPOT ? 0.02 : 0;
    pel = v(STAND[0], sY - land + proud, STAND[1]);
    feet = stance(STAND[0], STAND[1], 0, 0.17);
    lean = t >= SPOT ? 0.25 * seg(t, SPOT, SPOT + 3) : t >= 36 && t < 44 ? -0.12 * Math.sin(Math.PI * seg(t, 36, 44)) : 0.02;
  } else if (t < DIVE) {
    // a little hop back over the hole
    const k = seg(t, HOP, DIVE);
    pel = v(STAND[0] + (HOLE[0] - STAND[0]) * k, sY + 0.5 * Math.sin(Math.PI * k * 0.9), STAND[1] + (HOLE[1] - STAND[1]) * k);
    feet = hanging(pel, 0.95);
  } else {
    // FWOOP: straight down
    const k = E.in(seg(t, DIVE, DIVE + 5));
    pel = v(HOLE[0], sY + 0.35 - (sY + 2.2) * k, HOLE[1]);
    feet = hanging(pel);
  }
  void P0;
  const lookDown = t >= SPOT - 2 && t < HOP ? E.inOut(seg(t, SPOT - 2, SPOT + 1)) : 0;
  const lookAround = t >= LAND + 4 && t < 44 ? Math.sin(((t - LAND - 4) / 10) * Math.PI) * 0.5 : 0;
  fc.gaze = lookDown ? [0, -0.6] : t >= SUN && t < SPOT ? [-0.2, 0.4] : [lookAround * 0.4, 0];
  return bodyOf({
    pelvis: pel,
    torso: [lean, 0, 0],
    armL: armL(t),
    armR: armR(t),
    feet,
    head: [0.34 * lookDown + (t >= SUN && t < SPOT - 2 ? -0.25 : 0), lookAround, 0],
    face: fc,
    shrug: t >= SPOT && t < DIVE ? 0.45 : 0.12,
  });
};

// ---------------------------------------------------------------- props
const furTex = () =>
  picture('phil-fur', 256, 256, (c, w, h, r) => {
    c.fillStyle = FUR;
    c.fillRect(0, 0, w, h);
    for (let i = 0; i < 1400; i++) {
      const x = r() * w;
      const y = r() * h;
      c.strokeStyle = r() < 0.5 ? 'rgba(60,30,10,0.35)' : 'rgba(230,180,120,0.3)';
      c.lineWidth = 1.5;
      c.beginPath();
      c.moveTo(x, y);
      c.lineTo(x + (r() - 0.5) * 6, y + 6 + r() * 6);
      c.stroke();
    }
  });
/** a furry groundhog hat with little round ears */
const FurHat: React.FC = () => {
  const fur = once('philFur', () => new THREE.MeshStandardMaterial({ map: furTex(), roughness: 0.95 }));
  return (
    <group>
      <mesh position={[0, 0.02, 0]} scale={[1, 0.72, 1.06]} material={fur} castShadow geometry={geo('philHat', () => new THREE.SphereGeometry(0.125, 24, 14, 0, Math.PI * 2, 0, Math.PI / 2))} />
      <mesh position={[0, 0.0, 0]} material={mat('#7A4A22', { r: 0.9 })} geometry={geo('philBand', () => new THREE.CylinderGeometry(0.128, 0.13, 0.04, 24, 1, true))} />
      {[-1, 1].map((s) => (
        <group key={s} position={[s * 0.085, 0.085, -0.01]}>
          <mesh scale={[1, 1, 0.55]} material={fur} geometry={geo('philEar', () => new THREE.SphereGeometry(0.035, 12, 8))} />
          <mesh position={[0, 0, 0.012]} scale={[0.6, 0.6, 0.4]} material={mat('#E8A890', { r: 0.8 })} geometry={geo('philEarIn', () => new THREE.SphereGeometry(0.035, 12, 8))} />
        </group>
      ))}
    </group>
  );
};

const PhilProps: React.FC<{ shot: Shot; pose: Pose; props: { f: number }; rig?: RigView; cast?: CastView[] }> = ({ props: { f }, rig }) => {
  const head = rig?.head;
  // the hat: on his head, then left hanging in the air for a beat after he drops, then gone
  const HANG = DIVE + 3;
  let hat: React.ReactNode = null;
  if (head && f < HANG) {
    hat = (
      <OnHead head={head} at={[0, 0.08, -0.01]} rot={[-0.1, 0, 0]}>
        <FurHat />
      </OnHead>
    );
  } else if (f < DIVE + 14) {
    const a = seg(f, HANG + 3, DIVE + 13);
    const y = 1.62 + 0.1 * Math.sin(Math.PI * seg(f, HANG, HANG + 3)) - 1.9 * E.in(a);
    hat = (
      <group position={[HOLE[0], y + 0.1, HOLE[1]]} rotation={[0, f * 0.2, 0]}>
        <FurHat />
      </group>
    );
  }
  const shook = f >= RUMBLE && f < POP ? 0.02 * Math.sin(f * 3.3) : 0;
  const up = f >= BANNER ? clamp(E.back(seg(f, BANNER, BANNER + 10))) : 0;
  return (
    <>
      {hat}
      {/* the hole: a dark mouth, a ring of dug-up soil and a lip of snow */}
      <group position={[HOLE[0] + shook, 0, HOLE[1]]}>
        <mesh position={[0, 0.006, 0]} rotation={[-Math.PI / 2, 0, 0]} material={mat('#0E0A08', { r: 1 })} geometry={geo('philHole', () => new THREE.CircleGeometry(0.3, 32))} />
        <mesh position={[0, 0.03, 0]} rotation={[-Math.PI / 2, 0, 0]} scale={[1, 1, 0.6]} castShadow receiveShadow material={surface('soil', soil(), { bumpScale: 1.2 })} geometry={geo('philSoil', () => new THREE.TorusGeometry(0.34, 0.08, 10, 36))} />
        <mesh position={[0, 0.04, 0]} rotation={[-Math.PI / 2, 0, 0]} castShadow receiveShadow material={surface('snowField', snowMaps(11), { bumpScale: 1.1 })} geometry={geo('philLip', () => new THREE.TorusGeometry(0.48, 0.1, 10, 40))} />
      </group>
      {head && f >= POP + 2 && f < DIVE + 2 && (
        <group position={[head.pos.x, head.pos.y + 0.48, head.pos.z]} scale={E.back(seg(f, POP + 2, POP + 7)) * (1 - seg(f, DIVE - 2, DIVE + 2))}>
          <Sign w={0.46} h={0.15} text="PHIL" bg={RED} fg="#FFFFFF" depth={0.03} glow={0.2} radius={40} />
        </group>
      )}
      {/* the forecast banner on two ropes */}
      {up > 0 && (
        <group position={[0, 4.4 - 2.45 * up, -0.6]} rotation={[0, 0, (1 - up) * 0.2 + 0.03 * Math.sin((f - BANNER) * 0.4) * Math.exp(-(f - BANNER) / 14)]}>
          {[-1.05, 1.05].map((x) => (
            <Cyl key={x} p={[x, 1.5, 0]} r={0.012} h={2.6} c="#5A4030" />
          ))}
          <Sign p={[0, 0.38, 0.02]} w={2.3} h={0.32} text="FORECAST" bg="#5C7CF0" fg="#FFFFFF" depth={0.05} radius={24} />
          <Sign p={[0, -0.12, 0]} w={2.3} h={0.66} text="6 MORE WEEKS|OF WINTER ARC" bg="#FFFDF6" depth={0.06} radius={24} />
        </group>
      )}
    </>
  );
};

// ---------------------------------------------------------------- the clearing
const knobSign = () =>
  picture('phil-sign', 512, 256, (c, w, h) => {
    c.clearRect(0, 0, w, h);
    c.fillStyle = '#FFF1D6';
    c.font = `96px ${FONTS.title}`;
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText("PHIL'S", w / 2, h * 0.32);
    c.fillText('BURROW', w / 2, h * 0.72);
  });
const CLOUDS = (() => {
  const r = rng(44);
  return Array.from({ length: 14 }, (_, i) => ({ dx: (r() - 0.5) * 7, dy: (r() - 0.5) * 3, s: 4 + r() * 4, side: i % 2 ? 1 : -1 }));
})();
const PINES: [number, number, number][] = (() => {
  const r = rng(517);
  const out: [number, number, number][] = [];
  for (let i = 0; i < 40; i++) {
    const z = -3.2 - r() * 12;
    const x = (r() - 0.5) * (9 + -z * 1.2);
    if (Math.abs(x + 1.2) < 1.2 && z > -8) continue;
    out.push([x, z, 0.9 + r() * 0.9]);
  }
  return out;
})();

/** 0 overcast, 1 full sun: out at SUN, back in after the dive */
const sunK = (f: number) => E.inOut(seg(f, SUN - 3, SUN + 5)) * (1 - E.inOut(seg(f, DIVE + 6, BANNER + 2)));

const Set: React.FC<{ f: number }> = ({ f }) => {
  const snow = surface('snowField', snowMaps(11), { bumpScale: 1.1 });
  const wood = surface('philWood', planks({ hue: 24, light: 26, sat: 36, n: 3, seed: 57 }), { bumpScale: 0.6 });
  const k = sunK(f);
  const rumble = f >= RUMBLE && f < POP ? 1 : 0;
  const open = E.inOut(seg(f, SUN - 4, SUN + 6)) * (1 - E.inOut(seg(f, DIVE + 6, BANNER + 2)));
  const top = new THREE.Color('#6E7F98').lerp(new THREE.Color('#3E78D8'), k);
  const mid = new THREE.Color('#B9C2CE').lerp(new THREE.Color('#A8D2FF'), k);
  return (
    <>
      <color attach="background" args={['#B9C2CE']} />
      <fog attach="fog" args={[mid.getStyle(), 8, 32]} />
      <Sky top={`#${top.getHexString()}`} mid={`#${mid.getHexString()}`} low="#E8EEF4" />
      {/* the sun behind the clouds, the clouds sliding apart */}
      <mesh position={SUN_POS.clone().multiplyScalar(2)}>
        <sphereGeometry args={[1.4, 24, 16]} />
        <meshBasicMaterial color={new THREE.Color(5, 4.4, 3.2).multiplyScalar(0.4 + 0.6 * k)} fog={false} />
      </mesh>
      <Halo p={SUN_POS.clone().multiplyScalar(2)} s={12 + 10 * k} c="#FFE2A0" i={0.25 + 0.8 * k} id="philSunGlare" />
      {CLOUDS.map((c, i) => (
        <Halo key={i} p={SUN_POS.clone().multiplyScalar(1.9).add(v(c.dx + c.side * 9 * open, c.dy, 1))} s={c.s} c="#DDE3EA" i={0.9 - 0.3 * open} id={`philCloud${i % 4}`} />
      ))}
      {/* light: soft and grey, then a hard low sun from behind him that throws his shadow at the camera */}
      <directionalLight position={SUN_POS} color="#FFE3B8" intensity={0.5 + 5.5 * k} castShadow shadow-mapSize={[4096, 4096]} shadow-bias={-0.0004} shadow-normalBias={0.04} shadow-radius={2 + 6 * (1 - k)}>
        <orthographicCamera attach="shadow-camera" args={[-6, 6, 6, -6, 1, 40]} />
      </directionalLight>
      <hemisphereLight args={['#C8D6EA', '#F2F4F8', 1.25 - 0.45 * k]} />
      <directionalLight position={[1.5, 2.5, 6]} color="#DCE6FF" intensity={0.9 - 0.3 * k} />
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, -6]} geometry={geo('philGround', () => metric(new THREE.PlaneGeometry(60, 44, 1, 1), 2.2))} material={snow} receiveShadow />
      {[[-2.8, -1.4, 1.5], [3.0, -1.0, 1.2], [-1.9, 1.9, 0.9], [2.4, 2.1, 1.0]].map(([x, z, s], i) => (
        <mesh key={i} position={[x, -0.05, z]} scale={[1.8 * s, 0.35 * s, 1.1 * s]} material={snow} receiveShadow castShadow>
          <sphereGeometry args={[0.6, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2]} />
        </mesh>
      ))}
      <Glitter f={f} n={700} area={[-4, 4, -3, 3]} seed={97} tint={[6, 6, 6.4].map((x) => x * (0.3 + 0.7 * k)) as [number, number, number]} size={0.016} rate={0.3} />
      {PINES.map(([x, z, s], i) => (
        <Tree key={i} p={[x, 0, z]} s={s * 1.5} snow c="#244A36" />
      ))}
      {/* the burrow's sign on two posts, and a tiny mailbox */}
      <group position={[-1.15, 0, -0.55]} rotation={[0, 0.3, 0]}>
        {[-0.5, 0.5].map((x) => (
          <Slab key={x} p={[x, 0.62, 0]} s={[0.08, 1.24, 0.08]} m={wood} tile={1} rot={[0, 0, 0]} />
        ))}
        <Slab p={[0, 1.08, 0.05]} s={[1.2, 0.44, 0.05]} m={wood} tile={1} rot={[0, 0, 0]} />
        <mesh position={[0, 1.08, 0.08]} material={once('philSignText', () => new THREE.MeshStandardMaterial({ map: knobSign(), transparent: true, roughness: 0.8 }))} geometry={geo('philSignGeo', () => new THREE.PlaneGeometry(1.1, 0.4))} />
        <Slab p={[0, 1.32, 0.05]} s={[1.22, 0.05, 0.09]} m={snow} shadow={false} round={0.015} rot={[0, 0, 0]} />
      </group>
      <group position={[0.9, 0, -0.35]} rotation={[0, -0.35, 0]}>
        <Cyl p={[0, 0.3, 0]} r={0.02} h={0.6} c="#4A3A2A" />
        <mesh position={[0, 0.66, 0]} rotation={[Math.PI / 2, 0, 0]} material={mat(RED, { r: 0.5 })} castShadow geometry={geo('philBox', () => new THREE.CylinderGeometry(0.07, 0.07, 0.22, 16, 1, false, 0, Math.PI))} />
        <mesh position={[0, 0.6, 0]} material={mat(RED, { r: 0.5 })} castShadow geometry={geo('philBoxBase', () => new THREE.BoxGeometry(0.14, 0.12, 0.22))} />
        <Sign p={[0, 0.62, 0.115]} w={0.12} h={0.05} text="PHIL" bg="#FFFDF6" depth={0.004} border={null} />
      </group>
      {/* snow kicked up by the rumble */}
      {rumble > 0 && <Halo p={[HOLE[0], 0.15, HOLE[1]]} s={0.6 + 0.3 * Math.sin(f * 2)} c="#FFFFFF" i={0.5} id="philRumble" />}
      <Snowfall f={f} n={500 + 400 * (f >= DIVE + 6 ? 1 : 0)} min={[-4, 0, -4]} size={[8, 4, 8]} fall={0.16} flake={[0.006, 0.013]} tint={[1.5, 1.5, 1.6]} alpha={0.85} wind={[0.06, 0.03]} seed={98} additive={false} />
    </>
  );
};

export const philClip: ClipDef<{ f: number }> = {
  id: 'joke-phil-3d',
  set: 'custom',
  Set,
  envAt: [0, 1.4, 1.8],
  remap: makeRemap(),
  character: 'blender',
  camera: camDef(
    {
      az: [[0, 4], [POP, 2], [LAND, 6], [SUN, 10], [SPOT - 2, 4], [SPOT + 2, 2], [DIVE, 0], [BANNER, 0], [165, -4]],
      y: [[0, 1.3], [RUMBLE, 0.9], [POP, 1.1], [LAND, 1.3], [SUN, 1.6], [SPOT - 2, 1.95], [SPOT + 4, 1.9], [HOP, 1.4], [DIVE + 6, 0.9], [BANNER, 1.5], [165, 1.5]],
      dist: [[0, 4.6], [RUMBLE, 3.4], [POP, 4.0], [LAND, 3.4], [44, 3.0], [SUN, 4.2], [SPOT - 2, 3.3], [SPOT + 4, 3.0], [HOP, 4.4], [DIVE + 6, 3.4], [BANNER, 6.2], [CARD, 6.3], [165, 6.4]],
      ty: [[0, 0.5], [RUMBLE, 0.25], [POP, 1.3], [LAND, 1.2], [SUN, 1.6], [SPOT - 2, 0.7], [SPOT + 4, 0.75], [HOP, 1.5], [DIVE, 1.3], [DIVE + 6, 0.4], [BANNER, 1.7], [CARD, 1.6], [165, 1.6]],
      tz: [[0, 0], [LAND, 0.4], [SPOT, 0.7], [HOP, 0.3], [DIVE + 6, 0], [BANNER, -0.3], [165, -0.3]],
      fov: [[0, 40], [165, 40]],
    },
    [[RUMBLE, 0.25], [POP, 0.5], [SPOT, 0.4], [DIVE + 3, 0.5]],
    [POP, SPOT],
  ),
  state: ({ t, f }: Shot) => ({ body: phil(t), props: { f } }),
  Props: PhilProps,
  bursts: [
    { burst: { t0: POP, n: 40, speed: 1.2, up: 1.0, drag: 3, life: 20, size: 0.06, grow: 2, alpha: 0.6, floor: true, tint: [1.6, 1.65, 1.75] }, at: () => [v(HOLE[0], 0.08, HOLE[1])] },
    { burst: { t0: DIVE + 4, n: 36, speed: 1.0, up: 0.9, drag: 3, life: 18, size: 0.06, grow: 2, alpha: 0.6, floor: true, tint: [1.6, 1.65, 1.75] }, at: () => [v(HOLE[0], 0.08, HOLE[1])] },
  ],
  words: [
    { f: RUMBLE, text: 'rumble', x: 300, y: 1300, size: 96, rot: -6, dur: 13 },
    { f: POP, text: 'POP!', x: 790, y: 760, size: 160, rot: 8, color: '#FFD064', dur: 14 },
    { f: SPOT + 1, text: 'GASP!', x: 300, y: 640, size: 160, rot: -8, dur: 14 },
    { f: DIVE + 3, text: 'FWOOP', x: 760, y: 1250, size: 140, rot: 6, color: '#CFE8FF', dur: 14 },
  ],
  shorts: true,
  cardLift: 0.12,
  card: { kind: 'ribbon', title: 'PUNXSUTAWNEY PHIL', start: CARD, pts: '6', unit: 'WEEKS', caption: 'PHIL HAS EMERGED', color: FUR, dark: '#7A4A22', light: '#F3DEC3' },
  fx: fxHits([[POP, 0.5], [SPOT, 0.6]], { exp: 0.95 }),
};
