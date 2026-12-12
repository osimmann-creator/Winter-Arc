import React from 'react';
import * as THREE from 'three';
import { RigView } from '../blender/rig';
import { E, noise1, rng, seg } from '../kit/math';
import { ArmPose, armTrack, blendArm, v } from '../kit/moves';
import { BodySpec, faceTimeline, makeRemap } from '../kit/rig';
import { CastView, ClipDef, Shot } from '../kit/stage';
import { ARM, Sign, bodyOf, camDef, fxHits, pelvisY, stance, swingArms, walk } from './kit';
import { Halo, geo, once } from './look';
import { Beanie, OnHead } from './wear';

// joke-volcano-3d · The Volcano. 4:59 AM, dark. Two headlamps zigzag up the
// black slope of a volcano (0-44). 5:00 AM (44): the camera pushes in on the
// summit as the sun comes up behind (48-90), and Dean and Dylan walk up over
// the last of the slope onto the rim in their headlamp beanies (to 74). They
// turn and throw their arms up (78). Then the crater behind them burps (92,
// BURP!): a blast of steam and both beanies blow clean off. Card 120.

const FIVE = 44;
const TOP = 74;
const TURN = 74;
const CHAMP = 78;
const BURP = 92;
const CARD = 120;

const RED = '#E05A47';
const RIM = -0.9; // the slope ends here; the summit ledge is flat from here on
const SLOPE = 0.4;
const ground = (x: number) => (x >= RIM ? 0 : x > RIM - 0.25 ? -SLOPE * ((RIM - x) ** 2) / 0.5 : -SLOPE * (RIM - 0.125 - x));
const CRATER_Z = -1.2;
type Who = { from: [number, number]; to: [number, number]; t0: number; face: number; c: string; dark: string; tag: string };
const DEAN: Who = { from: [-3.2, 0.45], to: [0.45, 0.25], t0: 24, face: 0.1, c: '#EE5982', dark: '#A83560', tag: 'DEAN' };
const DYLAN: Who = { from: [-3.9, 0.15], to: [-0.45, 0.05], t0: 20, face: -0.12, c: '#1FA3A0', dark: '#136E6C', tag: 'DYLAN' };

// ---------------------------------------------------------------- the climbers
const shield: ArmPose = { at: [0.12, 0.62, 0.3], axis: [0, 1, 0.3], pole: [1, -0.6, -0.1], shape: 'open', palm: [0, 0, -1] };
const faces = (seed: number) =>
  faceTimeline(
    [[0, 'strain'], [FIVE, 'focus'], [TOP - 2, 'wow'], [CHAMP, 'grin'], [BURP, 'panic'], [BURP + 10, 'wince'], [BURP + 20, 'wow']],
    { blinks: [10 + seed, 40 + seed, 66 + seed, 104 + seed] },
  );
const climber = (w: Who, seed: number) => {
  const face = faces(seed);
  const armR = armTrack([[0, ARM.hang], [CHAMP - 3, ARM.hang], [CHAMP, ARM.up, 3], [BURP - 1, ARM.up], [BURP + 2, shield, 3], [BURP + 14, shield], [BURP + 20, ARM.hang, 6]]);
  const armL = armTrack([[0, ARM.hang], [CHAMP - 2, ARM.hang], [CHAMP + 1, ARM.up, 3], [BURP - 1, ARM.up], [BURP + 3, ARM.wide, 3], [BURP + 20, ARM.hang, 6]]);
  return (t: number): BodySpec => {
    const W = { t0: w.t0, t1: TOP - (w === DEAN ? 2 : 4), from: w.from, to: w.to, step: 9, lift: 0.1 };
    const fc = face(t);
    const done = t >= W.t1;
    const turn = E.inOut(seg(t, TURN - 2, TURN + 6));
    const blast = t >= BURP ? Math.sin(Math.PI * seg(t, BURP, BURP + 12)) : 0;
    if (!done) {
      const s = walk(t, W);
      const gp = ground(s.pelvis.x);
      const pelvis = s.pelvis.clone().add(v(0, gp, 0));
      const feet = {
        L: { ...s.feet.L, at: (s.feet.L.at as THREE.Vector3).clone().add(v(0, ground((s.feet.L.at as THREE.Vector3).x), 0)) },
        R: { ...s.feet.R, at: (s.feet.R.at as THREE.Vector3).clone().add(v(0, ground((s.feet.R.at as THREE.Vector3).x), 0)) },
      };
      const climb = s.pelvis.x < RIM ? 1 : 1 - seg(s.pelvis.x, RIM, RIM + 0.4);
      const arms = swingArms(s.phase, s.speed);
      fc.gaze = [0, climb * -0.2];
      return bodyOf({ pelvis, torso: [0.05 + 0.22 * climb, s.yaw, 0], armL: arms.L, armR: arms.R, feet, head: [-0.1 * climb, 0, 0], face: fc, shrug: 0.08 });
    }
    const yaw = Math.PI / 2 + (w.face - Math.PI / 2) * turn;
    const st = stance(w.to[0], w.to[1], yaw, 0.17);
    const hop = t >= CHAMP && t < CHAMP + 9 ? 0.12 * Math.sin(Math.PI * seg(t, CHAMP, CHAMP + 9)) : 0;
    const lift = (f: typeof st.L) => ({ ...f, at: (f.at as THREE.Vector3).clone().add(v(0, hop * 0.9, 0)), pitch: hop > 0.02 ? 0.3 : 0 });
    fc.gaze = blast > 0.2 ? [0.2, 0] : [0, 0.05];
    return bodyOf({
      pelvis: v(w.to[0], pelvisY(1.02) + hop - 0.04 * blast, w.to[1]),
      torso: [0.02 + 0.18 * blast, yaw + noise1(t * 0.05, seed) * 0.02, 0.05 * blast],
      armL: blendArm(armL(t), ARM.wide, 0),
      armR: armR(t),
      feet: hop > 0 ? { L: lift(st.L), R: lift(st.R) } : st,
      head: [0.25 * blast, 0, 0],
      face: fc,
      shrug: 0.1 + 0.3 * blast,
    });
  };
};
const dean = climber(DEAN, 0);
const dylan = climber(DYLAN, 3);

// ---------------------------------------------------------------- props: the headlamp beanies
const Lamp: React.FC<{ on: number }> = ({ on }) => (
  <group position={[0, 0.03, 0.14]}>
    <mesh material={once('voLampBox', () => new THREE.MeshStandardMaterial({ color: '#2A2C3A', roughness: 0.4 }))} geometry={geo('voLampGeo', () => new THREE.BoxGeometry(0.05, 0.035, 0.025))} />
    <mesh position={[0, 0, 0.014]} material={once('voLampLens', () => new THREE.MeshBasicMaterial({ color: new THREE.Color(3, 2.9, 2.4), toneMapped: false }))} geometry={geo('voLens', () => new THREE.CircleGeometry(0.013, 16))} />
    {on > 0 && <Halo p={[0, 0, 0.03]} s={0.25 * on} c="#FFF4D8" i={0.9 * on} id="voLampGlow" />}
    {on > 0 && (
      <mesh position={[0, -0.05, 0.75]} rotation={[-Math.PI / 2 - 0.12, 0, 0]} material={once('voBeam', () => new THREE.MeshBasicMaterial({ color: '#FFF4D8', transparent: true, opacity: 0.08, depthWrite: false, side: THREE.DoubleSide, toneMapped: false }))} geometry={geo('voBeamGeo', () => new THREE.ConeGeometry(0.28, 1.5, 24, 1, true))} />
    )}
  </group>
);
type Props = { f: number };
const VolcanoProps: React.FC<{ shot: Shot; props: Props; rig?: RigView; cast?: CastView[] }> = ({ props: { f }, rig, cast }) => {
  const sun = E.inOut(seg(f, 48, 90));
  const lampOn = 1 - 0.7 * sun;
  const pairs: [RigView | undefined, Who][] = [[rig, DEAN], [cast?.[0]?.rig, DYLAN]];
  return (
    <>
      {pairs.map(([r, w], i) => {
        const head = r?.head;
        if (!head) return null;
        const off = f >= BURP;
        const a = (f - BURP) / 30;
        const flight = v((i ? -0.5 : 0.6) * a, 2.6 * a - 4.9 * a * a + 0.12, -1.2 * a);
        return (
          <React.Fragment key={i}>
            {!off && (
              <OnHead head={head} at={[0, 0.085, -0.025]} rot={[-0.22, 0, 0]}>
                <group scale={0.92}>
                  <Beanie c={w.c} dark={w.dark} />
                  <Lamp on={lampOn} />
                </group>
              </OnHead>
            )}
            {off && f < BURP + 40 && (
              <group position={head.pos.clone().add(flight)} rotation={[a * 9 * (i ? -1 : 1), a * 6, a * 7]}>
                <Beanie c={w.c} dark={w.dark} />
                <Lamp on={0} />
              </group>
            )}
            {f >= FIVE + 18 && (
              <group position={[head.pos.x, head.pos.y + 0.48, head.pos.z]} scale={E.back(seg(f, FIVE + 18 + i * 2, FIVE + 24 + i * 2))}>
                <Sign w={0.46} h={0.15} text={w.tag} bg={w.c} fg="#FFFFFF" depth={0.03} glow={0.2} radius={40} />
              </group>
            )}
          </React.Fragment>
        );
      })}
    </>
  );
};

// ---------------------------------------------------------------- the volcano at dawn
const coneGeo = () =>
  geo('voCone', () => {
    // the volcano: a wide cone with a lumpy surface and a crater cut in the top
    const g = new THREE.CylinderGeometry(1.6, 9, 5, 64, 16, true);
    const p = g.attributes.position;
    const r = rng(5);
    const bumps = Array.from({ length: 9 }, () => [r() * Math.PI * 2, 0.3 + r() * 0.5]);
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
      const a = Math.atan2(z, x);
      const n = bumps.reduce((s, [b, h]) => s + h * Math.cos(3 * (a - b)) * 0.08, 0) + 0.06 * Math.sin(y * 3 + a * 5);
      const k = 1 + n;
      p.setX(i, x * k);
      p.setZ(i, z * k);
    }
    g.computeVertexNormals();
    return g;
  });
const ROCKS = (() => {
  const r = rng(91);
  return Array.from({ length: 26 }, () => [(r() - 0.5) * 3.2, (r() - 0.5) * 1.4 + 0.4, 0.04 + r() * 0.1] as [number, number, number]);
})();
const Set: React.FC<{ f: number }> = ({ f }) => {
  const k = E.inOut(seg(f, 48, 90));
  const top = new THREE.Color('#0A0E24').lerp(new THREE.Color('#3A5CA8'), k);
  const mid = new THREE.Color('#1A1E3A').lerp(new THREE.Color('#F2A07A'), k);
  const low = new THREE.Color('#2A2440').lerp(new THREE.Color('#FFD08A'), k);
  const rock = once('voRock', () => new THREE.MeshStandardMaterial({ color: '#3A3236', roughness: 0.95, flatShading: true }));
  const burp = f >= BURP ? 1 - seg(f, BURP, BURP + 30) : 0;
  const glow = 0.6 + 0.2 * Math.sin(f * 0.2) + 2.5 * burp;
  return (
    <>
      <color attach="background" args={[mid.getStyle()]} />
      <fog attach="fog" args={[mid.getStyle(), 14, 60]} />
      {/* sky dome: a gradient sphere */}
      <mesh scale={50}>
        <sphereGeometry args={[1, 32, 16]} />
        <shaderMaterial
          side={THREE.BackSide}
          depthWrite={false}
          uniforms={{ top: { value: top }, mid: { value: mid }, low: { value: low } }}
          vertexShader="varying vec3 vp; void main(){ vp = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }"
          fragmentShader="uniform vec3 top; uniform vec3 mid; uniform vec3 low; varying vec3 vp; void main(){ float h = vp.y; vec3 c = h > 0.12 ? mix(mid, top, smoothstep(0.12, 0.6, h)) : mix(low, mid, smoothstep(-0.05, 0.12, h)); gl_FragColor = vec4(c, 1.0); }"
        />
      </mesh>
      {/* the sun coming up behind the far ridge, with stars fading out */}
      <mesh position={[9, -2 + 6 * k, -38]} material={once('voSunMat', () => new THREE.MeshBasicMaterial({ color: new THREE.Color(3, 2.4, 1.4), toneMapped: false, fog: false }))} geometry={geo('voSun', () => new THREE.SphereGeometry(2.2, 32, 16))} />
      <Halo p={[9, -2 + 6 * k, -36]} s={18} c="#FFC870" i={0.2 + 0.9 * k} id="voSunGlow" />
      {Array.from({ length: 50 }, (_, i) => {
        const r = rng(i + 200);
        return <mesh key={i} position={[(r() - 0.5) * 60, 6 + r() * 20, -40]} material={once('voStar', () => new THREE.MeshBasicMaterial({ color: '#FFFFFF', transparent: true, fog: false }))} scale={0.06 + r() * 0.06} geometry={geo('voStarGeo', () => new THREE.SphereGeometry(1, 6, 4))} visible={k < 0.7} />;
      })}
      <hemisphereLight args={[top.getStyle(), '#2A1A18', 0.35 + 0.8 * k]} />
      <directionalLight position={[6, 1.5 + 4 * k, -8]} color="#FFB070" intensity={0.3 + 2.6 * k} castShadow shadow-mapSize={[2048, 2048]} shadow-bias={-0.0004} shadow-normalBias={0.03}>
        <orthographicCamera attach="shadow-camera" args={[-5, 5, 5, -5, 0.5, 30]} />
      </directionalLight>
      <directionalLight position={[-2, 3, 6]} color="#8A9AE0" intensity={0.5 + 0.4 * k} />
      {/* lava glow from the crater, a flash when it burps */}
      <pointLight position={[0, 0.2, CRATER_Z - 0.3]} color="#FF6A2A" intensity={glow * 3} distance={0} decay={2} />
      {/* the mountain: its body below the summit, the ledge they stand on, the slope up on the left */}
      <mesh position={[0, -2.55, CRATER_Z]} material={rock} receiveShadow castShadow geometry={coneGeo()} />
      <mesh position={[0.5, -0.15, 0.3]} material={rock} receiveShadow geometry={geo('voLedge', () => new THREE.BoxGeometry(2.8, 0.3, 1.6, 8, 1, 6))} />
      <mesh position={[RIM - 1.6, -0.75, 0.3]} rotation={[0, 0, -Math.atan(SLOPE)]} material={rock} receiveShadow geometry={geo('voSlope', () => new THREE.BoxGeometry(3.6, 0.3, 1.6, 8, 1, 6))} />
      {ROCKS.map(([x, z, s], i) => (
        <mesh key={i} position={[x, ground(x) + s * 0.4, z]} scale={s} material={rock} castShadow geometry={geo('voPebble', () => new THREE.DodecahedronGeometry(1, 0))} rotation={[i, i * 2, 0]} />
      ))}
      {/* the crater mouth behind them, glowing, steaming */}
      <mesh position={[0, 0.02, CRATER_Z]} rotation={[-Math.PI / 2, 0, 0]} material={once('voLava', () => new THREE.MeshBasicMaterial({ color: new THREE.Color(2.4, 0.7, 0.2), toneMapped: false }))} geometry={geo('voLavaGeo', () => new THREE.CircleGeometry(1.25, 40))} />
      <mesh position={[0, 0.08, CRATER_Z]} rotation={[-Math.PI / 2, 0, 0]} material={rock} geometry={geo('voRimRing', () => new THREE.TorusGeometry(1.35, 0.18, 8, 40))} />
      <Halo p={[0, 0.5, CRATER_Z]} s={3.2} c="#FF7A3A" i={0.35 * glow} id="voCraterGlow" />
      {Array.from({ length: 6 }, (_, i) => {
        const age = ((f + i * 22) % 130) / 130;
        return <Halo key={i} p={[0.3 * Math.sin(i * 2.1) + 0.2 * age, 0.6 + 2.6 * age, CRATER_Z + 0.2 * Math.cos(i)]} s={0.9 + 1.6 * age} c="#D8CCD0" i={0.22 * Math.sin(Math.PI * age)} id={`voSteam${i}`} />;
      })}
      {burp > 0 && <Halo p={[0, 1.2 + 1.5 * (1 - burp), CRATER_Z]} s={4.5 * (1.3 - burp * 0.3)} c="#FFE0C0" i={0.9 * burp} id="voBurp" />}
    </>
  );
};

export const volcano: ClipDef<Props> = {
  id: 'joke-volcano-3d',
  set: 'custom',
  Set,
  envAt: [0, 1.4, 1.6],
  remap: makeRemap(),
  character: 'blender',
  camera: camDef(
    {
      az: [[0, 18], [FIVE, 14], [64, 6], [CHAMP, 4], [BURP, 2], [165, 4]],
      y: [[0, 0.6], [FIVE, 0.9], [64, 1.3], [165, 1.35]],
      dist: [[0, 13], [FIVE, 11], [64, 5.4], [TOP, 4.6], [CHAMP, 4.4], [BURP, 4.8], [CARD, 5.2], [165, 5.4]],
      ty: [[0, -1.4], [FIVE, -0.8], [64, 0.9], [TOP, 1.1], [BURP, 1.3], [CARD, 1.3], [165, 1.3]],
      tx: [[0, -2.2], [FIVE, -1.4], [64, -0.6], [TOP, 0.0], [165, 0.0]],
      tz: [[0, -0.2], [TOP, 0.1], [BURP, -0.1], [165, -0.1]],
      fov: [[0, 42], [165, 42]],
    },
    [[CHAMP, 0.15], [BURP, 0.55]],
    [BURP],
  ),
  state: ({ t, f }: Shot) => ({ body: dean(t), props: { f } }),
  cast: [({ t }) => dylan(t)],
  Props: VolcanoProps,
  bursts: [{ burst: { t0: BURP, n: 50, speed: 1.6, up: 2.6, drag: 2.5, life: 28, size: 0.09, grow: 2.5, alpha: 0.55, floor: false, tint: [1.4, 1.3, 1.3] }, at: () => [v(0, 0.5, CRATER_Z)] }],
  words: [
    { f: 0, text: '4:59 AM', x: 540, y: 420, size: 110, rot: -3, color: '#FFFFFF', dur: FIVE },
    { f: FIVE, text: '5:00 AM', x: 540, y: 420, size: 120, rot: 3, color: '#FFD064', dur: 24 },
    { f: BURP + 1, text: 'BURP!', x: 540, y: 700, size: 170, rot: -8, color: '#FF8A5A', dur: 24 },
  ],
  shorts: true,
  skirtStiff: 0.85,
  cardLift: 0.1,
  card: { kind: 'ribbon', title: 'THE VOLCANO', start: CARD, pts: '5', unit: 'AM', caption: 'UP BEFORE THE SUN', color: RED, dark: '#A8362A', light: '#FFE0D6' },
  fx: fxHits([[BURP, 0.5]], { bloom: 0.9 }),
};
