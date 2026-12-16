import React, { useMemo } from 'react';
import * as THREE from 'three';
import { RigView } from '../blender/rig';
import { E, clamp, rng, seg } from '../kit/math';
import { ARMS, ArmPose, armTrack, v } from '../kit/moves';
import { BodySpec, Pose, faceTimeline, lookAt, makeRemap } from '../kit/rig';
import { CastView, ClipDef, Shot } from '../kit/stage';
import { Box, Confetti, Cyl, Firework, Sky, bodyOf, camDef, fxHits, pelvisY, stance } from '../jokes/kit';
import { Halo, Slab, geo, glow, once, picture, planks, plain, stucco, surface } from '../jokes/look';
import { OnHead } from '../jokes/wear';
import { dirQ } from './court';

// date-1-3d · Date Night. A rooftop terrace at dusk: string lights, the city
// lighting up below, a candle and a glass of red on a white tablecloth. He
// stands behind the table with both hands behind his back, eyebrows going
// (0-13), then whips out a red rose (14), ting! off his smile (22), a wink
// (30). His heart thumps right out of his chest, BA-DUM (28) BA-DUM (44); he
// swoons with the rose under his nose (46-62), snaps the rose into his teeth
// (70) and hits a tango double biceps (72) as heart fireworks go up over the
// city (76, 86, 100). Card 96, one more wink (116). Same beats as the cartoon
// date-1.

const PRESENT = 14;
const TING = 22;
const WINK = 30;
const BEATS = [28, 44];
const SWOON = 46;
const MOUTH = 64;
const TEETH = 70;
const TANGO = 72;
const FIRE = [76, 86, 100];
const CARD = 96;
const WINK2 = 116;

const PINK = '#EE5982';
const PINK_D = '#A83560';
const Z = -0.25; // where he stands
const TABLE_Z = 0.42;
const TABLE_H = 0.76;

/** "ba-dum": a double thump every 16 frames */
const heartbeat = (f: number) => {
  const t = (((f - 26) % 16) + 16) % 16 / 16;
  return Math.exp(-Math.pow((t - 0.1) / 0.05, 2)) + 0.7 * Math.exp(-Math.pow((t - 0.32) / 0.05, 2));
};
const heartOn = (f: number) => seg(f, 26, 32) * (1 - seg(f, 64, 70));

// ---------------------------------------------------------------- him
const BEHIND: ArmPose = { at: [0.16, -0.12, -0.2], axis: [-1, 0, 0], pole: [1, 0.1, -0.8], shape: 'fist' };
// the rose held out to her, stem up in his fist
const OFFER: ArmPose = { at: [0.3, 0.3, 0.52], axis: [0, 1, 0.15], pole: [1, -0.6, -0.1], shape: 'grip' };
// the other hand out, palm up: for you
const TADA: ArmPose = { at: [0.52, 0.18, 0.34], axis: [0, 0.3, 1], pole: [0.6, -1, -0.2], shape: 'open', palm: [0, 1, 0.2] };
// the rose under his nose
const SNIFF: ArmPose = { at: [0.16, 0.38, 0.42], axis: [0, 1, 0.3], pole: [1, -0.7, -0.1], shape: 'grip' };
// hand on his heart
const HEART_HAND: ArmPose = { at: [0.1, 0.46, 0.22], axis: [0, 1, 0], pole: [1, -0.5, -0.3], shape: 'open', palm: [0, 0, -1] };
// bringing the rose up to his teeth
const TO_MOUTH: ArmPose = { at: [0.04, 0.74, 0.34], axis: [-1, 0.2, 0], pole: [1, -0.6, 0], shape: 'grip' };

const armR = armTrack([[0, BEHIND], [PRESENT - 2, BEHIND, 1], [PRESENT, OFFER, 3], [SWOON - 4, OFFER, 1], [SWOON, SNIFF, 6], [MOUTH - 2, SNIFF, 1], [MOUTH, TO_MOUTH, 5], [TEETH, TO_MOUTH, 1], [TEETH + 1, ARMS.flexBig, 3], [CARD + 4, ARMS.flex, 8]]);
const armL = armTrack([[0, BEHIND], [PRESENT - 1, BEHIND, 1], [PRESENT + 1, TADA, 4], [SWOON - 4, TADA, 1], [SWOON, HEART_HAND, 6], [TEETH, HEART_HAND, 1], [TEETH + 1, ARMS.flexBig, 3], [CARD + 4, ARMS.flex, 8]]);
const face1 = faceTimeline([[0, 'cocky'], [PRESENT, 'grin'], [TING + 4, 'smile'], [SWOON, 'kiss'], [MOUTH, 'smile'], [TEETH, 'grit']], { blinks: [8, 40], wink: { t: WINK, side: 'R' } });
const face2 = faceTimeline([[0, 'grit'], [CARD + 2, 'cocky']], { blinks: [104, 128], wink: { t: WINK2, side: 'R' } });

const him = (t: number, camAz: number): BodySpec => {
  const look = lookAt(camAz, 1);
  const fc = t < TEETH + 8 ? face1(t) : face2(t);
  // eyebrows going while he hides the rose
  fc.browY += 0.02 * Math.max(0, Math.sin((t * Math.PI * 2) / 6)) * (1 - seg(t, PRESENT - 2, PRESENT));
  fc.gaze = [clamp(-look.yaw * 0.4, -0.4, 0.4), 0];
  const sway = Math.sin(t / 14);
  const pres = E.back(seg(t, PRESENT, PRESENT + 5)) * (1 - seg(t, SWOON - 3, SWOON + 3));
  const swoon = E.inOut(seg(t, SWOON - 2, SWOON + 8)) * (1 - E.inOut(seg(t, MOUTH - 2, MOUTH + 4)));
  const tango = E.back(seg(t, TANGO - 2, TANGO + 4));
  const beat = t > 26 && t < 66 ? heartbeat(t) : 0;
  const stomp = Math.exp(-Math.max(0, t - TANGO) / 3) * (t >= TANGO ? 1 : 0);
  return bodyOf({
    pelvis: v(0.02 * sway, pelvisY(0.99) - 0.03 * stomp - 0.02 * swoon, Z),
    torso: [0.08 * pres - 0.14 * swoon - 0.06 * tango + 0.02 * beat, 0.04 * sway - 0.18 * tango * (1 - seg(t, CARD, CARD + 10)), 0.03 * sway + 0.1 * swoon],
    armL: armL(t),
    armR: armR(t),
    feet: stance(0, Z, 0, 0.2),
    head: [0.04 + 0.1 * pres - 0.26 * swoon + 0.04 * beat - 0.05 * tango, look.yaw * (1 - swoon) + 0.12 * tango * (1 - seg(t, CARD, CARD + 10)) + 0.06 * Math.sin(t / 3) * (1 - seg(t, 8, PRESENT)), -0.06 * sway + 0.18 * swoon + 0.08 * tango],
    face: fc,
    shrug: 0.12 + 0.2 * swoon + 0.15 * tango,
  });
};

// ---------------------------------------------------------------- props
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
  geo('dtHeart', () => {
    const g = new THREE.ExtrudeGeometry(heartShape(), { depth: 0.22, bevelEnabled: true, bevelThickness: 0.12, bevelSize: 0.1, bevelSegments: 5, curveSegments: 24 });
    g.center();
    return g;
  });
const heartMat = (k = 0.25) => once(`dtHeartMat|${k}`, () => new THREE.MeshPhysicalMaterial({ color: PINK, roughness: 0.25, clearcoat: 1, clearcoatRoughness: 0.15, emissive: '#7A1030', emissiveIntensity: k }));
const Heart: React.FC<{ p: THREE.Vector3 | [number, number, number]; s: number; rot?: [number, number, number]; k?: number }> = ({ p, s, rot = [0, 0, 0], k }) =>
  s > 0.001 ? (
    <group position={p} rotation={rot} scale={s}>
      <mesh material={heartMat(k)} geometry={heartGeo()} castShadow />
    </group>
  ) : null;

/** a long-stemmed red rose lying along +x, its bloom at x ≈ 0.44 */
const Rose: React.FC = () => {
  const stem = geo('dtStem', () => new THREE.TubeGeometry(new THREE.CatmullRomCurve3([v(0, 0, 0), v(0.14, 0.008, 0.004), v(0.28, -0.004, 0.0), v(0.41, 0.004, 0)]), 24, 0.0065, 8, false));
  const petalG = geo('dtPetal', () => new THREE.SphereGeometry(1, 14, 10));
  const red = once('dtRoseRed', () => new THREE.MeshPhysicalMaterial({ color: '#C8203E', roughness: 0.45, sheen: 1, sheenColor: new THREE.Color('#FF7088'), sheenRoughness: 0.4, emissive: '#3A0410', emissiveIntensity: 0.4 }));
  const deep = once('dtRoseDeep', () => new THREE.MeshPhysicalMaterial({ color: '#8E1230', roughness: 0.5, sheen: 1, sheenColor: new THREE.Color('#FF6080') }));
  const green = plain('#3F8A44', { roughness: 0.55 });
  const petals = 7;
  return (
    <group>
      <mesh geometry={stem} material={green} castShadow />
      {[[0.17, 1], [0.27, -1]].map(([x, s]) => (
        <mesh key={x} position={[x, 0.018 * s, 0.006]} rotation={[0.3 * s, 0, 0.7 * s]} scale={[0.032, 0.016, 0.005]} geometry={petalG} material={green} castShadow />
      ))}
      {/* green sepals under the bloom */}
      <mesh position={[0.405, 0, 0]} rotation={[0, 0, -Math.PI / 2]} material={green}>
        <coneGeometry args={[0.022, 0.03, 6]} />
      </mesh>
      <group position={[0.445, 0, 0]}>
        <mesh scale={[0.03, 0.026, 0.026]} geometry={petalG} material={deep} />
        {Array.from({ length: petals }, (_, i) => {
          const a = (i / petals) * Math.PI * 2;
          const ring = i % 2 ? 0.022 : 0.016;
          return (
            <group key={i} rotation={[a, 0, 0]}>
              <mesh position={[0.004 * (i % 2), ring, 0]} rotation={[0, 0, -0.5]} scale={[0.03, 0.012, 0.028]} geometry={petalG} material={red} castShadow />
            </group>
          );
        })}
        <mesh position={[0.016, 0, 0]} scale={[0.016, 0.02, 0.02]} geometry={petalG} material={red} />
      </group>
    </group>
  );
};

/** fireworks that burst into a heart */
const HeartWork: React.FC<{ f: number; f0: number; at: [number, number, number]; color: [number, number, number]; r?: number; n?: number }> = ({ f, f0, at, color, r = 1.3, n = 46 }) => {
  const mesh = useMemo(() => {
    const m = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 6, 4), new THREE.MeshBasicMaterial({ color: new THREE.Color(...color), transparent: true, toneMapped: false, fog: false }), n * 2);
    m.frustumCulled = false;
    return m;
  }, [n, color]);
  const age = f - f0;
  if (age < -10 || age > 36) return null;
  if (age < 0) {
    // the rocket going up
    const u = E.out((age + 10) / 10);
    const p = v(at[0], at[1] - 3.2 * (1 - u), at[2]);
    return <Halo p={p} s={0.35} c="#FFE2B0" i={1.2} id="dt-rocket" />;
  }
  const k = 1 - Math.exp(-age / 5);
  const fade = 1 - seg(age, 16, 36);
  (mesh.material as THREE.MeshBasicMaterial).opacity = fade;
  const mtx = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  for (let i = 0; i < n * 2; i++) {
    const a = ((i % n) / n) * Math.PI * 2;
    const inner = i >= n ? 0.62 : 1;
    const hx = 16 * Math.pow(Math.sin(a), 3) / 16;
    const hy = (13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a)) / 16;
    const p = v(at[0] + hx * r * k * inner, at[1] + hy * r * k * inner - 0.0022 * age * age, at[2]);
    const s = (0.05 * (1 - seg(age, 14, 36)) + 0.012) * (inner < 1 ? 0.75 : 1);
    mtx.compose(p, q, v(s, s, s));
    mesh.setMatrixAt(i, mtx);
  }
  mesh.instanceMatrix.needsUpdate = true;
  return (
    <>
      <primitive object={mesh} />
      <pointLight position={at} color={new THREE.Color(...color).multiplyScalar(0.3)} intensity={26 * Math.exp(-age / 6)} distance={30} decay={1.2} />
      <Halo p={at} s={3.4 * k * fade} c={new THREE.Color(...color).multiplyScalar(0.25)} i={0.7} id={`dt-hw${f0}`} />
    </>
  );
};

// the little hearts that float up around him
const FLOAT = Array.from({ length: 12 }, (_, i) => {
  const r = rng(40 + i);
  const side = i % 2 ? 1 : -1;
  return { x: side * (0.5 + r() * 0.75), z: Z - 0.4 - r() * 0.7, ph: i * 5, s: 0.045 + r() * 0.03, sp: 0.6 + r() * 0.8 };
});

type Props = { f: number };
const DateProps: React.FC<{ shot: Shot; pose: Pose; props: Props; rig?: RigView; cast?: CastView[] }> = ({ props: { f }, rig }) => {
  const hand = rig?.sockets.R;
  const head = rig?.head;
  const beat = f > 26 && f < 66 ? heartbeat(f) : 0;
  const hk = heartOn(f);
  // the rose: in his right fist (14-69), then in his teeth
  const inHand = f >= PRESENT && f < TEETH;
  const grow = E.back(seg(f, PRESENT, PRESENT + 4));
  const roseDir = v(-0.35, 1, 0.6).lerp(v(0.42, 1, 0.22), E.inOut(seg(f, SWOON - 4, SWOON + 4))).lerp(v(1, 0.15, 0.2), E.inOut(seg(f, MOUTH, TEETH)));
  const rq = dirQ(roseDir, v(0, 0, 1));
  const gripOff = v(0.1, 0, 0).applyQuaternion(rq);
  const chest = rig?.head ? rig.head.pos.clone().add(v(0.1, -0.3, 0.2)) : v(0.1, 1.3, Z + 0.25);
  return (
    <>
      {inHand && hand && (
        <group position={hand.pos.clone().sub(gripOff.multiplyScalar(grow))} quaternion={rq} scale={grow}>
          <Rose />
        </group>
      )}
      {f >= TEETH && (
        <OnHead head={head} at={[0, -0.085, 0.115]} rot={[0, 0.12, -0.08]}>
          <group position={[-0.17, 0, 0]}>
            <Rose />
          </group>
        </OnHead>
      )}
      {/* sparkle off the rose as it comes out, ting! off his smile */}
      {inHand && hand && f < PRESENT + 12 && <Halo p={hand.pos.clone().add(roseDir.clone().normalize().multiplyScalar(0.36))} s={0.2 * Math.sin((Math.PI * (f - PRESENT)) / 12)} c="#FFD064" i={1} id="dt-tw" />}
      {/* his heart thumping out of his chest */}
      {hk > 0.001 && (
        <>
          <Heart p={chest.clone().add(v(0, 0, 0.1 * hk))} s={0.13 * E.back(hk) * (0.9 + beat * 0.45)} rot={[0, 0.15 * Math.sin(f * 0.2), 0.08 * Math.sin(f * 0.3)]} k={0.3 + beat * 0.5} />
          <Halo p={chest.clone().add(v(0, 0, 0.15))} s={(0.5 + beat * 0.5) * hk} c={PINK} i={0.5} id="dt-beat" />
        </>
      )}
      {/* lovestruck: hearts circling his head while he swoons */}
      {head &&
        f >= SWOON - 2 &&
        f < MOUTH + 2 &&
        [0, 1, 2].map((i) => {
          const a = f * 0.22 + (i * Math.PI * 2) / 3;
          const k = E.back(seg(f, SWOON - 2 + i, SWOON + 4 + i)) * (1 - seg(f, MOUTH - 4, MOUTH + 2));
          return <Heart key={i} p={head.pos.clone().add(v(Math.cos(a) * 0.2, 0.28 + 0.02 * Math.sin(a * 2), Math.sin(a) * 0.2))} s={0.045 * k} rot={[0, -a, 0]} k={0.4} />;
        })}
      {/* hearts drifting up around him */}
      {f > 38 &&
        FLOAT.map((h, i) => {
          const u = (((f - 38 + h.ph) * h.sp) % 60) / 60;
          const s = h.s * Math.sin(Math.PI * u) * seg(f, 38, 46) * (1 - seg(f, 118, 134));
          return <Heart key={i} p={v(h.x + 0.06 * Math.sin(u * 6 + i), 0.9 + u * 2.2, h.z)} s={s} rot={[0, 0.4 * Math.sin(f * 0.08 + i), 0.2 * Math.sin(f * 0.12 + i)]} />;
        })}
      {/* fireworks over the city */}
      <HeartWork f={f} f0={FIRE[0]} at={[-1.5, 5.0, -11]} color={[3, 0.8, 1.8]} />
      <Firework f={f} f0={FIRE[1]} at={[1.7, 5.6, -12]} color={[3, 2.2, 0.6]} seed={7} r={1.6} />
      <HeartWork f={f} f0={FIRE[2]} at={[0.2, 6.2, -12.5]} color={[1.5, 1.1, 3]} r={1.6} />
      {f >= CARD + 2 && <Confetti f={f} f0={CARD + 2} at={[0, 3.6, Z + 0.5]} n={110} spread={2.2} up={0.9} seed={88} />}
    </>
  );
};

// ---------------------------------------------------------------- the set: a rooftop terrace at dusk
const windowsTex = (seed: number) =>
  picture(`dtWin|${seed}`, 128, 512, (c, w, h, r) => {
    c.fillStyle = '#000000';
    c.fillRect(0, 0, w, h);
    for (let y = 10; y < h; y += 22)
      for (let x = 8; x < w; x += 20) {
        if (r() < 0.42) continue;
        const warm = r();
        c.fillStyle = warm < 0.7 ? `hsl(${36 + r() * 10}, 95%, ${58 + r() * 20}%)` : warm < 0.9 ? `hsl(${200 + r() * 20}, 70%, ${70 + r() * 15}%)` : `hsl(${320 + r() * 20}, 80%, 70%)`;
        c.fillRect(x, y, 11, 13);
      }
  }, seed);

const CITY = (() => {
  const r = rng(77);
  const out: { x: number; z: number; w: number; h: number; d: number; c: string; seed: number }[] = [];
  for (let i = 0; i < 34; i++) {
    const z = -12 - r() * 22;
    const x = (r() - 0.5) * (10 + (-z) * 1.1);
    out.push({ x, z, w: 1.4 + r() * 2.6, h: z < -22 ? 1 + r() * 7 : -3 + r() * 3.5, d: 1.6 + r() * 2, c: ['#2E2258', '#3A2A68', '#271E4C', '#43306E'][Math.floor(r() * 4)], seed: 100 + i });
  }
  return out;
})();
const BASE = -26; // the street is far below the roof

const Bulbs: React.FC<{ f: number; y0: number; z: number; sag: number; k: number }> = ({ f, y0, z, sag, k }) => {
  const N = 15;
  const pts = Array.from({ length: N }, (_, i) => {
    const u = i / (N - 1);
    return v(-3.4 + u * 6.8, y0 - sag * 4 * u * (1 - u) + 0.04 * Math.sin(f / 18 + k), z);
  });
  const wire = useMemo(() => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p) => p.clone().add(v(0, 0.05, 0)))), 60, 0.006, 5, false), [y0, z, sag, k]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <>
      <mesh geometry={wire} material={plain('#1A1226', { roughness: 0.6 })} />
      {pts.map((p, i) => {
        const on = 0.75 + 0.25 * Math.sin(f / 4 + i * 1.7 + k);
        return (
          <group key={i}>
            <mesh position={p} scale={[0.032, 0.042, 0.032]} material={glow('#FFD58A', 3.2)} geometry={geo('dtBulb', () => new THREE.SphereGeometry(1, 12, 10))} />
            <Halo p={p} s={0.2 * on} c="#FFC870" i={0.7} id="dt-bulb" />
          </group>
        );
      })}
    </>
  );
};

const WineGlass: React.FC<{ p: [number, number, number] }> = ({ p }) => {
  const bowl = geo('dtBowl', () => new THREE.LatheGeometry([[0.004, 0], [0.03, 0.012], [0.045, 0.045], [0.044, 0.09], [0.038, 0.12]].map(([x, y]) => new THREE.Vector2(x, y)), 32));
  const wine = geo('dtWine', () => new THREE.LatheGeometry([[0.0, 0.004], [0.028, 0.014], [0.041, 0.045], [0.041, 0.055], [0.0, 0.055]].map(([x, y]) => new THREE.Vector2(x, y)), 32));
  const glass = once('dtGlass', () => new THREE.MeshPhysicalMaterial({ color: '#FFFFFF', roughness: 0.04, metalness: 0, transparent: true, opacity: 0.22, clearcoat: 1, side: THREE.DoubleSide, depthWrite: false, envMapIntensity: 1.6 }));
  const red = once('dtWineMat', () => new THREE.MeshPhysicalMaterial({ color: '#6E0A22', roughness: 0.1, clearcoat: 1, transparent: true, opacity: 0.92, emissive: '#2A0008', emissiveIntensity: 0.5 }));
  return (
    <group position={p}>
      <mesh position={[0, 0.004, 0]} material={glass}>
        <cylinderGeometry args={[0.035, 0.038, 0.006, 24]} />
      </mesh>
      <mesh position={[0, 0.05, 0]} material={glass}>
        <cylinderGeometry args={[0.004, 0.005, 0.09, 10]} />
      </mesh>
      <group position={[0, 0.094, 0]}>
        <mesh geometry={wine} material={red} />
        <mesh geometry={bowl} material={glass} renderOrder={2} />
      </group>
    </group>
  );
};

const Candle: React.FC<{ f: number; p: [number, number, number]; h: number; seed: number }> = ({ f, p, h, seed }) => {
  const fl = Math.sin(f * 0.9 + seed) * 0.12 + Math.sin(f * 2.3 + seed * 2) * 0.08;
  const top = v(p[0], p[1] + h, p[2]);
  return (
    <group>
      <Cyl p={[p[0], p[1] + h / 2, p[2]]} r={0.028} h={h} c="#FBF6EA" o={{ r: 0.45 }} n={20} />
      <mesh position={top.clone().add(v(0, 0.03, 0))} scale={[0.011, 0.028 * (1 + fl), 0.011]} material={glow('#FFC060', 4)} geometry={geo('dtFlame', () => new THREE.SphereGeometry(1, 10, 8))} />
      <Halo p={top.clone().add(v(0, 0.035, 0))} s={0.22 * (1 + fl * 0.5)} c="#FFB050" i={1} id="dt-flame" />
      <pointLight position={top.clone().add(v(0, 0.05, 0.02))} color="#FFAA55" intensity={1.6 * (1 + fl * 0.4)} distance={3.2} decay={2} />
    </group>
  );
};

const Table: React.FC<{ f: number }> = ({ f }) => {
  const cloth = once('dtCloth', () => new THREE.MeshStandardMaterial({ color: '#FBF8FF', roughness: 0.82 }));
  return (
    <group position={[0, 0, TABLE_Z]}>
      {/* the cloth: a top that hangs down into soft folds */}
      <Box p={[0, TABLE_H - 0.015, 0]} s={[1.5, 0.03, 0.86]} material={cloth} r={0.012} />
      <Box p={[0, TABLE_H - 0.24, 0.405]} s={[1.5, 0.46, 0.05]} material={cloth} r={0.01} />
      <Box p={[0, TABLE_H - 0.24, -0.405]} s={[1.5, 0.46, 0.05]} material={cloth} r={0.01} />
      {[-1, 1].map((s) => (
        <Box key={s} p={[s * 0.735, TABLE_H - 0.24, 0]} s={[0.05, 0.46, 0.86]} material={cloth} r={0.01} />
      ))}
      {/* a red runner down the middle that spills over the front */}
      <Box p={[0, TABLE_H + 0.002, 0]} s={[0.28, 0.008, 0.88]} c="#7E1028" r={0.003} o={{ r: 0.8 }} />
      <Box p={[0, TABLE_H - 0.12, 0.44]} s={[0.28, 0.24, 0.012]} c="#6E0C22" r={0.003} o={{ r: 0.8 }} />
      {/* candles, two glasses, a little vase */}
      <Candle f={f} p={[-0.48, TABLE_H, 0.14]} h={0.2} seed={1} />
      <Candle f={f} p={[-0.38, TABLE_H, 0.24]} h={0.13} seed={4} />
      <WineGlass p={[0.46, TABLE_H, 0.18]} />
      <WineGlass p={[0.3, TABLE_H, 0.3]} />
      <Cyl p={[0.0, TABLE_H + 0.004, 0.22]} r={0.11} h={0.008} c="#FFFFFF" o={{ r: 0.3 }} n={32} />
      <Cyl p={[0.0, TABLE_H + 0.012, 0.22]} r={0.075} h={0.008} c="#F0E8F8" o={{ r: 0.3 }} n={32} />
    </group>
  );
};

const Set: React.FC<{ f: number }> = ({ f }) => {
  const deck = surface('dtDeck', planks({ hue: 18, sat: 30, light: 26, n: 8, seed: 12, gloss: 0.3 }), { bumpScale: 0.6, roughness: 0.7 });
  const wall = surface('dtWall', stucco('#4A3466', 41), { bumpScale: 0.4, roughness: 0.9 });
  return (
    <>
      <color attach="background" args={['#2B215A']} />
      <fogExp2 attach="fog" args={['#8A4E8E', 0.036]} />
      <Sky top="#1E1848" mid="#D9668E" low="#F7A070" stars={90} />
      {/* the moon, low over the city */}
      <mesh position={[2.2, 6.4, -30]}>
        <circleGeometry args={[0.9, 40]} />
        <meshBasicMaterial color={new THREE.Color(2.2, 2.1, 1.8)} fog={false} />
      </mesh>
      <Halo p={[2.2, 6.4, -29.8]} s={5} c="#FFE6C8" i={0.35} id="dt-moon" />
      {/* light: a warm key on him, a lilac rim from the city, a dusk fill */}
      <spotLight position={[-2.2, 3.4, 3.6]} target-position={[0, 1.2, Z]} angle={0.42} penumbra={0.7} color="#FFD8B8" intensity={70} distance={0} decay={2} castShadow shadow-mapSize={[2048, 2048]} shadow-bias={-0.0006} shadow-radius={3} />
      <pointLight position={[2.4, 2.6, -2.2]} color="#B48CFF" intensity={16} distance={0} decay={2} />
      <pointLight position={[-2.6, 2.2, -1.8]} color="#FF6EA8" intensity={9} distance={0} decay={2} />
      <pointLight position={[0, 2.7, -1.2]} color="#FFC878" intensity={4} distance={5} decay={2} />
      <directionalLight position={[0, 4, -8]} color="#FF9AB8" intensity={0.8} />
      <hemisphereLight args={['#9C7AD8', '#3A2238', 0.55]} />
      {/* the deck and the parapet */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, 0.8]} receiveShadow material={deck}>
        <planeGeometry args={[12, 6.6]} />
      </mesh>
      <Slab p={[0, 0.5, -2.5]} s={[12, 1.0, 0.3]} m={wall} tile={2} />
      <Box p={[0, 1.02, -2.5]} s={[12, 0.06, 0.38]} c="#6A5088" r={0.01} o={{ r: 0.5 }} />
      <Cyl p={[0, 1.32, -2.45]} r={0.022} h={12} c="#C9B8E0" o={{ m: 0.8, r: 0.3 }} rot={[0, 0, Math.PI / 2]} n={10} />
      {[-3, -1.5, 0, 1.5, 3].map((x) => (
        <Cyl key={x} p={[x, 1.18, -2.45]} r={0.016} h={0.3} c="#C9B8E0" o={{ m: 0.8, r: 0.3 }} n={8} />
      ))}
      {/* planters with box hedges */}
      {[-1.9, 1.9].map((x, i) => (
        <group key={x} position={[x, 0, -2.05]}>
          <Box p={[0, 0.3, 0]} s={[1.1, 0.6, 0.5]} c="#2E2340" r={0.03} o={{ r: 0.8 }} />
          {[-0.34, 0, 0.34].map((dx, j) => (
            <mesh key={dx} position={[dx, 0.72 + 0.04 * ((i + j) % 2), 0]} scale={[0.22, 0.2, 0.2]} castShadow material={plain('#356A4A', { roughness: 0.9 })} geometry={geo('dtBush', () => new THREE.IcosahedronGeometry(1, 2))} />
          ))}
        </group>
      ))}
      {/* string-light posts and the strings */}
      {[-3.3, 3.3].map((x) => (
        <Cyl key={x} p={[x, 1.55, -1.6]} r={0.035} h={3.1} c="#2A1F38" o={{ m: 0.6, r: 0.4 }} n={10} />
      ))}
      <Bulbs f={f} y0={3.1} z={-1.7} sag={0.42} k={0} />
      <Bulbs f={f} y0={2.95} z={-0.7} sag={0.3} k={1} />
      <Table f={f} />
      {/* the city below and beyond */}
      {CITY.map((b, i) => (
        <group key={i} position={[b.x, BASE + (26 + b.h) / 2, b.z]}>
          <mesh material={once(`dtBld|${b.c}|${b.seed}`, () => new THREE.MeshStandardMaterial({ color: b.c, roughness: 0.85, emissive: '#ffffff', emissiveMap: windowsTex(b.seed), emissiveIntensity: 0.8 }))}>
            <boxGeometry args={[b.w, 26 + b.h, b.d]} />
          </mesh>
          {i % 4 === 0 && <mesh position={[0, (26 + b.h) / 2 + 0.3, 0]} scale={0.06} material={glow('#FF3A4A', 4)} geometry={geo('dtBeacon', () => new THREE.SphereGeometry(1, 8, 6))} />}
        </group>
      ))}
    </>
  );
};

export const dateNight: ClipDef<Props> = {
  id: 'date-1-3d',
  set: 'custom',
  Set,
  envAt: [0, 1.5, 1.2],
  remap: makeRemap(),
  character: 'blender',
  camera: camDef(
    {
      az: [[0, -8], [PRESENT, -4], [SWOON, 5], [MOUTH, 2], [TANGO, 0], [135, -5]],
      y: [[0, 1.52], [SWOON, 1.62], [TANGO, 1.42], [CARD, 1.36], [135, 1.36]],
      dist: [[0, 3.3], [PRESENT, 2.8], [WINK, 2.55], [SWOON, 2.3], [MOUTH, 2.5], [TANGO, 3.4], [CARD, 3.9], [135, 4.0]],
      ty: [[0, 1.42], [PRESENT, 1.48], [SWOON, 1.62], [MOUTH, 1.6], [TANGO, 1.52], [CARD, 1.95], [135, 2.0]],
      tx: [[0, 0], [135, 0]],
      tz: [[0, Z], [135, Z]],
      fov: [[0, 42], [135, 42]],
    },
    [[TANGO, 0.8]],
    [TANGO],
  ),
  state: (shot: Shot) => ({ body: him(shot.t, shot.cam.az), props: { f: shot.f } }),
  Props: DateProps,
  words: [
    { f: TING, text: 'ting!', x: 760, y: 760, size: 80, rot: -6, color: '#FFFFFF', dur: 14 },
    { f: BEATS[0], text: 'BA-DUM!', x: 250, y: 1000, size: 110, rot: -10, color: '#F484A9', dur: 16 },
    { f: BEATS[1], text: 'BA-DUM!', x: 820, y: 940, size: 120, rot: 8, color: '#F484A9', dur: 16 },
  ],
  shorts: true,
  skirtStiff: 0.9,
  cardLift: 0.12,
  card: { kind: 'ribbon', title: 'DATE NIGHT', start: CARD, color: PINK, dark: PINK_D, light: '#FBD3E2', pts: '+4' },
  fx: fxHits([[TANGO, 0.5], ...FIRE.map((x) => [x, 0.3] as [number, number])], { bloom: 0.85 }),
};
