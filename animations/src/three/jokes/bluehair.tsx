import React, { useMemo } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { RigView } from '../blender/rig';
import { E, noise1, rng, seg } from '../kit/math';
import { ArmPose, armTrack, v } from '../kit/moves';
import { faceTimeline, lookAt, makeRemap } from '../kit/rig';
import { ClipDef, Shot } from '../kit/stage';
import { ARM, Box, Lights, Sign, bodyOf, camDef, fxHits, pelvisY, stance } from './kit';
import { FONTS, Halo, geo, metric, once, picture, plain, slabs, surface } from './look';
import { OnHead } from './wear';

// joke-bluehair-3d · Blue Hair. Connor leads the week: he is double-biceps
// flexing on the #1 podium in front of a temple when a shadow falls (uh oh.
// 16) and a giant amphora swoops in and tips (POUR 28, SPLOOSH!). Drenched in
// blue dye, he shakes it off (SHAKE 50), checks a hand mirror (66): blue hair.
// He loves it (OBSESSED. 78) and points up, #1, with a wink (100). Card at 112.

const UHOH = 16;
const POUR = 28;
const SHAKE = 50;
const MIRROR = 66;
const LOVE = 78;
const NUMBER1 = 100;
const CARD = 112;
const BLUE = '#2F66E6';
const BLUE_D = '#1F47C2';
const BLUE_L = '#9FD0FF';
const TOP = 0.72; // top of the #1 block
const KV = 1.527; // world metres per rig unit (as in the kit)
const Z = 0;

// ---------------------------------------------------------------- him
const mirrorArm: ArmPose = { at: [0.2, 0.66, 0.42], axis: [0, 1, 0], pole: [1, -0.7, 0], shape: 'grip', palm: [-1, 0, 0] };
const drip: ArmPose = { at: [0.52, 0.12, 0.22], axis: [0, 0, 1], pole: [0.4, -1, -0.3], shape: 'open', palm: [0, -1, 0.2] };
const look: ArmPose = { at: [0.4, 0.3, 0.2], axis: [0, 0, 1], pole: [1, -0.4, -0.3], shape: 'open', palm: [0, 0, 1] };
const armL = armTrack([[0, ARM.flex], [12, ARM.flexBig, 6], [UHOH + 2, look, 6], [POUR + 1, drip, 3], [SHAKE + 12, ARM.hang, 6], [MIRROR - 4, mirrorArm, 7]]);
const armR = armTrack([[0, ARM.flex], [12, ARM.flexBig, 6], [UHOH + 2, look, 6], [POUR + 1, drip, 3], [SHAKE + 12, ARM.hips, 6], [LOVE, ARM.hips, 1], [NUMBER1 - 4, ARM.pointUp, 5]]);
const face = faceTimeline(
  [[0, 'grin'], [UHOH - 2, 'wow'], [POUR, 'wince'], [SHAKE - 2, 'grit'], [SHAKE + 12, 'wow'], [MIRROR + 4, 'happy'], [LOVE - 2, 'kiss'], [NUMBER1 - 4, 'grin']],
  { blinks: [40, 90], wink: { t: NUMBER1 + 4, side: 'L' } },
);

const shakeK = (t: number) => seg(t, SHAKE, SHAKE + 2) * (1 - seg(t, SHAKE + 12, SHAKE + 15));
const body = (t: number, camAz: number) => {
  const soak = E.out(seg(t, POUR, POUR + 4)) * (1 - E.inOut(seg(t, SHAKE - 2, SHAKE + 12)));
  const sk = shakeK(t);
  const wob = Math.sin(t * 1.6);
  const pop = E.back(seg(t, LOVE - 3, LOVE + 3)) * (1 - seg(t, NUMBER1 - 6, NUMBER1));
  const pelvis = v(0, pelvisY(1.02 + TOP) - 0.07 * soak + 0.02 * pop + Math.sin(t * 0.22) * 0.004, Z);
  const up = E.inOut(seg(t, UHOH - 4, UHOH + 4)) * (1 - E.out(seg(t, POUR, POUR + 3)));
  const toMirror = E.inOut(seg(t, MIRROR - 2, MIRROR + 6)) * (1 - E.inOut(seg(t, NUMBER1 - 6, NUMBER1)));
  const la = lookAt(camAz, 1);
  const fc = face(t);
  fc.gaze = up > 0.3 ? [0.15, 0.4] : toMirror > 0.5 ? [0.3, 0.05] : la.gaze;
  const feet = stance(0, Z, 0.08 * toMirror, 0.2);
  feet.L.at.y += TOP / KV;
  feet.R.at.y += TOP / KV;
  return bodyOf({
    pelvis,
    torso: [-0.06 + 0.12 * soak - 0.05 * up, 0.06 * sk * wob + 0.25 * toMirror + noise1(t * 0.04, 2) * 0.02, 0.05 * sk * Math.sin(t * 1.6 + 1)],
    armL: armL(t),
    armR: armR(t),
    feet,
    head: [-0.55 * up + 0.18 * soak - 0.06 * toMirror, 0.55 * sk * wob + 0.22 * toMirror + la.yaw * 0.4 * (1 - toMirror) * (1 - sk), 0.1 * sk * Math.sin(t * 1.6 + 0.6) + 0.08 * pop],
    face: fc,
    shrug: 0.12 + 0.35 * soak + 0.1 * up,
  });
};

// ---------------------------------------------------------------- the amphora
const H = 0.78; // height
const PROFILE: [number, number][] = [
  [0.0, 0.0], [0.07, 0.0], [0.09, 0.03], [0.07, 0.07], [0.12, 0.16], [0.2, 0.3], [0.23, 0.42], [0.21, 0.52], [0.15, 0.6], [0.09, 0.64], [0.07, 0.7], [0.07, 0.74], [0.1, 0.76], [0.1, 0.78], [0.06, 0.78], [0.055, 0.7],
];
const bandTex = () =>
  picture('amphora-band', 1024, 512, (c, w, h) => {
    c.fillStyle = '#D9733F';
    c.fillRect(0, 0, w, h);
    c.fillStyle = '#241417';
    c.fillRect(0, h * 0.36, w, h * 0.3);
    // a meander along the band's edges, and running figures in the band
    c.strokeStyle = '#241417';
    c.lineWidth = 10;
    for (const y of [h * 0.3, h * 0.72]) {
      c.beginPath();
      for (let x = 0; x < w; x += 40) {
        c.moveTo(x, y);
        c.lineTo(x, y - 18);
        c.lineTo(x + 26, y - 18);
        c.lineTo(x + 26, y - 6);
        c.lineTo(x + 12, y - 6);
      }
      c.stroke();
    }
    c.fillStyle = '#D9733F';
    for (let i = 0; i < 6; i++) {
      const x = 80 + i * 170;
      c.beginPath();
      c.arc(x, h * 0.42, 14, 0, Math.PI * 2);
      c.fill();
      c.fillRect(x - 10, h * 0.45, 20, 46);
      c.save();
      c.translate(x, h * 0.55);
      c.rotate(0.5);
      c.fillRect(-6, 0, 12, 44);
      c.restore();
      c.save();
      c.translate(x, h * 0.55);
      c.rotate(-0.6);
      c.fillRect(-6, 0, 12, 44);
      c.restore();
      c.save();
      c.translate(x, h * 0.47);
      c.rotate(-1.2);
      c.fillRect(-5, 0, 10, 40);
      c.restore();
    }
    c.font = `46px ${FONTS.title}`;
    c.textAlign = 'center';
    c.fillStyle = '#F3A06D';
    c.fillText('NIKH', w / 2, h * 0.92);
  });

const Amphora: React.FC = () => {
  const clay = once('amphoraClay', () => new THREE.MeshStandardMaterial({ map: bandTex(), roughness: 0.55, side: THREE.DoubleSide }));
  const handle = plain('#D9733F', { roughness: 0.55 });
  return (
    <group>
      <mesh castShadow material={clay} geometry={geo('amphora', () => new THREE.LatheGeometry(PROFILE.map(([r, y]) => new THREE.Vector2(r, y)), 48))} />
      {[1, -1].map((s) => (
        <mesh key={s} castShadow material={handle} position={[s * 0.13, 0.62, 0]} rotation={[0, s > 0 ? 0 : Math.PI, 0]} geometry={geo('amphoraHandle', () => new THREE.TorusGeometry(0.075, 0.016, 10, 24, Math.PI * 1.2))} />
      ))}
    </group>
  );
};
/** Where the amphora is, how far it is tipped, and where its mouth is. */
const amphoraAt = (f: number) => {
  const inK = E.out(seg(f, 10, 24));
  const outK = E.in(seg(f, POUR + 16, POUR + 28));
  const pos = v(THREE.MathUtils.lerp(2.6, 0.62, inK) + 2.4 * outK, THREE.MathUtils.lerp(5.6, 3.38, inK) + 3.2 * outK, 0.15 + 0.1 * inK);
  const tip = THREE.MathUtils.lerp(-0.3, 0.45, inK) + 1.75 * E.inOut(seg(f, POUR - 6, POUR)) - 1.4 * outK;
  const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, tip + 0.03 * Math.sin(f * 0.7)));
  const mouth = v(0, H, 0).applyQuaternion(q).add(pos);
  return { pos, q, mouth, tip };
};

// ---------------------------------------------------------------- the dye
const dyeMat = () => once('blueDye', () => new THREE.MeshStandardMaterial({ color: BLUE, roughness: 0.12, metalness: 0, envMapIntensity: 1.6, emissive: BLUE_D, emissiveIntensity: 0.25 }));
const Stream: React.FC<{ from: THREE.Vector3; to: THREE.Vector3; f: number; k: number }> = ({ from, to, f, k }) => {
  const g = useMemo(() => {
    const mid = from.clone().lerp(to, 0.45).add(v(0.06 * Math.sin(f * 1.3), 0.08, 0.04 * Math.cos(f * 0.9)));
    const curve = new THREE.CatmullRomCurve3([from.clone().add(v(-0.04, -0.02, 0)), mid, to]);
    return new THREE.TubeGeometry(curve, 24, 0.045 * k, 10, false);
  }, [from, to, f, k]);
  return <mesh geometry={g} material={dyeMat()} castShadow />;
};
type Drop = { d: THREE.Vector3; s: number; life: number };
const makeDrops = (n: number, seed: number, speed: number, up: number): Drop[] => {
  const r = rng(seed);
  return Array.from({ length: n }, () => {
    const a = r() * Math.PI * 2;
    const sp = speed * (0.5 + r() * 0.7);
    return { d: v(Math.cos(a) * sp, up * (0.4 + r() * 0.8), Math.sin(a) * sp * 0.8), s: 0.0045 + r() * 0.0055, life: 0.9 + r() * 0.5 };
  });
};
const SPLASH = makeDrops(34, 11, 1.6, 1.8);
const FLING = [makeDrops(22, 12, 2.2, 1.2), makeDrops(22, 13, 2.2, 1.2), makeDrops(18, 14, 2.0, 1.0)];
const Drops: React.FC<{ f: number; f0: number; at: THREE.Vector3; drops: Drop[] }> = ({ f, f0, at, drops }) => {
  const a = (f - f0) / 30;
  if (a <= 0) return null;
  return (
    <>
      {drops.map((d, i) => {
        if (a > d.life) return null;
        const p = at.clone().add(d.d.clone().multiplyScalar(a)).add(v(0, -4.9 * a * a, 0));
        if (p.y < 0.02) return null;
        const vel = d.d.clone().add(v(0, -9.8 * a, 0));
        const q = new THREE.Quaternion().setFromUnitVectors(v(0, 1, 0), vel.clone().normalize());
        return <mesh key={i} position={p} quaternion={q} scale={[d.s, d.s * 2.4, d.s]} material={dyeMat()} geometry={geo('dropBall', () => new THREE.SphereGeometry(1, 12, 8))} />;
      })}
    </>
  );
};

// ---------------------------------------------------------------- his hair turns blue
/** The hair texture, re-dyed: the strands' lightness kept, brightened, in blue (its alpha kept for the cut-outs). */
const blueHairMap = (orig: THREE.Texture): THREE.Texture | null => {
  const img = orig.image as CanvasImageSource & { width: number; height: number };
  if (!img || !img.width) return null;
  const cv = document.createElement('canvas');
  cv.width = img.width;
  cv.height = img.height;
  const c = cv.getContext('2d')!;
  c.drawImage(img, 0, 0);
  const d = c.getImageData(0, 0, cv.width, cv.height);
  for (let i = 0; i < d.data.length; i += 4) {
    const L = (0.3 * d.data[i] + 0.59 * d.data[i + 1] + 0.11 * d.data[i + 2]) / 255;
    const l = Math.min(1, Math.pow(L, 0.9) * 1.25);
    d.data[i] = 255 * Math.min(1, 0.02 + 0.14 * l * l);
    d.data[i + 1] = 255 * Math.min(1, 0.1 + 0.34 * l);
    d.data[i + 2] = 255 * Math.min(1, 0.42 + 0.52 * l);
  }
  c.putImageData(d, 0, 0);
  const t = new THREE.CanvasTexture(cv);
  t.flipY = orig.flipY;
  t.colorSpace = orig.colorSpace;
  t.wrapS = orig.wrapS;
  t.wrapT = orig.wrapT;
  t.channel = orig.channel;
  t.anisotropy = 8;
  return t;
};
const HairTint: React.FC<{ k: number }> = ({ k }) => {
  // runs just before each frame is drawn, once the rig is in the scene
  useFrame(({ scene }) => scene.traverse((o) => {
    const m = (o as THREE.Mesh).material as THREE.MeshStandardMaterial | undefined;
    if (!m || Array.isArray(m) || m.name !== 'Flexander_Hair') return;
    if (!m.userData.orig) m.userData.orig = { map: m.map, blue: null, c: m.color.clone() };
    const o0 = m.userData.orig;
    // made once the strands' image has loaded (it may not have on the first frame)
    if (!o0.blue && o0.map) o0.blue = blueHairMap(o0.map);
    // the swap happens under the dye, mid-shake; the colour dips a little either side of it
    const want = k > 0.5 && o0.blue ? o0.blue : o0.map;
    if (m.map !== want) {
      m.map = want;
      m.needsUpdate = true;
    }
    // the strands' own brown tint would grey the blue, so the dyed map gets a white base
    if (m.map === o0.blue) m.color.set('#FFFFFF');
    else m.color.copy(o0.c);
    m.color.multiplyScalar(1 - 0.35 * Math.sin(Math.PI * k));
  }));
  return null;
};

const HandMirror: React.FC = () => (
  <group>
    <mesh position={[0, 0.16, 0]} castShadow material={plain('#D9A63A', { metalness: 0.9, roughness: 0.3 })} geometry={geo('mirrorRim', () => new THREE.TorusGeometry(0.075, 0.012, 10, 36))} />
    <mesh position={[0, 0.16, -0.004]} rotation={[0, Math.PI, 0]} material={plain('#D9A63A', { metalness: 0.9, roughness: 0.3 })} geometry={geo('mirrorGlass', () => new THREE.CircleGeometry(0.075, 36))} />
    <mesh position={[0, 0.16, 0.002]} material={plain('#E6F0FF', { metalness: 1, roughness: 0.04, envMapIntensity: 2 })} geometry={geo('mirrorGlass', () => new THREE.CircleGeometry(0.075, 36))} />
    <mesh position={[0, 0.04, 0]} castShadow material={plain('#D9A63A', { metalness: 0.9, roughness: 0.3 })} geometry={geo('mirrorHandle', () => new THREE.CylinderGeometry(0.013, 0.016, 0.12, 12))} />
  </group>
);

type Props = { f: number };
const BlueProps: React.FC<{ shot: Shot; props: Props; rig?: RigView }> = ({ props: { f }, rig }) => {
  const head = rig?.head;
  const am = amphoraAt(f);
  const top = head ? v(0, 0.11, 0).applyQuaternion(head.q).add(head.pos) : v(0, 2.5, Z);
  const pour = seg(f, POUR - 2, POUR) * (1 - seg(f, POUR + 12, POUR + 15));
  const goo = seg(f, POUR + 1, POUR + 4) * (1 - seg(f, SHAKE + 2, SHAKE + 12));
  const hair = E.inOut(seg(f, POUR + 6, SHAKE + 10));
  const shine = E.out(seg(f, SHAKE + 12, SHAKE + 16)) * (1 - seg(f, MIRROR + 10, MIRROR + 30));
  const puddle = E.out(seg(f, POUR + 2, POUR + 14));
  const hand = rig?.sockets.L;
  const mirrorK = seg(f, MIRROR - 6, MIRROR - 2) * (1 - seg(f, NUMBER1 - 6, NUMBER1 - 3));
  return (
    <>
      <HairTint k={hair} />
      <group position={am.pos} quaternion={am.q}>
        <Amphora />
      </group>
      {pour > 0.05 && <Stream from={am.mouth} to={top} f={f} k={pour} />}
      {goo > 0.02 && head && (
        <OnHead head={head} at={[0, 0.07, -0.01]}>
          <mesh scale={[0.112, 0.06 * goo + 0.01, 0.12]} material={dyeMat()} geometry={geo('gooCap', () => new THREE.SphereGeometry(1, 24, 16))} />
          {[[-0.075, 0.9], [-0.045, 0.6], [-0.012, 0.8], [0.03, 0.5], [0.062, 0.9], [0.088, 0.7]].map(([x, sp], i) => {
            const len = Math.min(0.16, 0.012 + ((f - POUR) / 30) * 0.22 * sp) * goo;
            return (
              <mesh key={i} position={[x, -0.02 - len / 2, 0.085 - Math.abs(x) * 0.25]} scale={[0.011, len / 2 + 0.004, 0.009]} material={dyeMat()} geometry={geo('gooDrip', () => new THREE.SphereGeometry(1, 12, 10))} />
            );
          })}
        </OnHead>
      )}
      <Drops f={f} f0={POUR} at={top} drops={SPLASH} />
      {FLING.map((d, i) => (
        <Drops key={i} f={f} f0={SHAKE + 2 + i * 4} at={top.clone().add(v(0, -0.06, 0))} drops={d} />
      ))}
      {puddle > 0.02 && (
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0.02, TOP + 0.004, Z + 0.08]} scale={[0.46 * puddle, 0.3 * puddle, 1]} material={dyeMat()} receiveShadow geometry={geo('puddle', () => new THREE.CircleGeometry(1, 40))} />
      )}
      {shine > 0.02 && <Halo p={top.clone().add(v(0, 0.02, -0.12))} s={0.4 * shine} c={BLUE_L} i={0.7 * shine} id="hairShine" />}
      {mirrorK > 0.02 && hand && (
        <group position={hand.pos.clone().add(v(0, -0.05, 0))} rotation={[0.15, head ? Math.atan2(head.pos.x - hand.pos.x, head.pos.z - hand.pos.z) : 0, 0]} scale={0.4 + 0.6 * mirrorK}>
          <HandMirror />
        </group>
      )}
      {f >= LOVE && f < LOVE + 24 &&
        [0, 1, 2, 3].map((i) => {
          const a = seg(f, LOVE + i * 4, LOVE + 10 + i * 4);
          return a > 0 && a < 1 ? <Halo key={i} p={top.clone().add(v([-0.3, 0.28, -0.2, 0.34][i], [0.0, 0.08, -0.25, -0.1][i], 0.1))} s={0.14 * Math.sin(Math.PI * a)} c={i % 2 ? '#FFFFFF' : BLUE_L} i={2} id={`tw${i}`} /> : null;
        })}
    </>
  );
};

// ---------------------------------------------------------------- the set: a podium in a temple courtyard
const skyTex = () =>
  picture('bh-sky', 64, 512, (c, w, h) => {
    const g = c.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#4F86F0');
    g.addColorStop(0.5, '#8FC0FA');
    g.addColorStop(0.85, '#D9EEFF');
    g.addColorStop(1, '#F6F0FF');
    c.fillStyle = g;
    c.fillRect(0, 0, w, h);
  });
const cloudTex = () =>
  picture('bh-cloud', 512, 256, (c, w, h, r) => {
    for (let i = 0; i < 22; i++) {
      const x = w * (0.15 + 0.7 * r());
      const y = h * (0.45 + 0.25 * r());
      const rad = 40 + 70 * r();
      const g = c.createRadialGradient(x, y, 0, x, y, rad);
      g.addColorStop(0, 'rgba(255,255,255,0.85)');
      g.addColorStop(1, 'rgba(255,255,255,0)');
      c.fillStyle = g;
      c.fillRect(0, 0, w, h);
    }
  });
const Column: React.FC<{ x: number; z: number; h: number; m: THREE.Material }> = ({ x, z, h, m }) => (
  <group position={[x, 0, z]}>
    <mesh position={[0, 0.12, 0]} material={m} castShadow receiveShadow geometry={geo('colBase', () => new THREE.BoxGeometry(0.78, 0.24, 0.78))} />
    <mesh position={[0, h / 2, 0]} material={m} castShadow receiveShadow geometry={geo(`colShaft${h}`, () => new THREE.CylinderGeometry(0.26, 0.31, h - 0.4, 20))} />
    <mesh position={[0, h - 0.1, 0]} material={m} castShadow receiveShadow geometry={geo('colCap', () => new THREE.BoxGeometry(0.76, 0.2, 0.76))} />
  </group>
);

const Set: React.FC<{ f: number }> = ({ f }) => {
  const marble = plain('#E6D8CA', { roughness: 0.45 });
  const floor = surface('bh-plaza', slabs({ base: '#B9AA9C', seed: 23 }), { bumpScale: 0.5, roughness: 0.6 });
  const sky = once('bh-skyMat', () => new THREE.MeshBasicMaterial({ map: skyTex(), side: THREE.BackSide, fog: false, depthWrite: false }));
  const cloud = once('bh-cloudMat', () => new THREE.MeshBasicMaterial({ map: cloudTex(), transparent: true, fog: false, depthWrite: false }));
  const colH = 5.2;
  return (
    <>
      <color attach="background" args={['#9CC8FA']} />
      <fog attach="fog" args={['#BFD8F6', 18, 50]} />
      <Lights sun={[0.55, 0.85, 0.75]} sunC="#FFF0D8" sunI={2.5} sky="#CFE6FF" ground="#B89A86" hemiI={0.7} rim="#BFD8FF" rimI={1.0} span={4} fill={0.6} />
      <mesh geometry={geo('bh-skyDome', () => new THREE.SphereGeometry(60, 24, 16))} material={sky} renderOrder={-10} />
      {[[-14, 13, -40, 22], [10, 17, -44, 26], [24, 9, -38, 18], [-30, 20, -46, 24], [0, 24, -48, 30]].map(([x, y, z, w], i) => (
        <mesh key={i} position={[x + ((f * 0.02 * (i + 1)) % 4), y, z]} material={cloud} geometry={geo('bh-cloudPlane', () => new THREE.PlaneGeometry(1, 0.5))} scale={[w, w, 1]} />
      ))}
      {/* the plaza */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, -4]} geometry={geo('bh-floor', () => metric(new THREE.PlaneGeometry(40, 30), 2.4))} material={floor} receiveShadow />
      {/* the temple behind: steps, a row of columns, the beam and the pediment */}
      <group position={[0, 0, -7.5]}>
        {[0, 1, 2].map((i) => (
          <mesh key={i} position={[0, 0.15 + i * 0.3, -i * 0.45]} material={marble} receiveShadow geometry={geo(`bh-step${i}`, () => new THREE.BoxGeometry(13 - i * 0.6, 0.3, 2.4))} />
        ))}
        {[-5, -3, -1, 1, 3, 5].map((x) => (
          <group key={x} position={[0, 0.9, -1.0]}>
            <Column x={x} z={0} h={colH} m={marble} />
          </group>
        ))}
        <mesh position={[0, 0.9 + colH + 0.3, -1.0]} material={marble} castShadow geometry={geo('bh-beam', () => new THREE.BoxGeometry(12.4, 0.6, 1.2))} />
        <Box p={[0, 0.9 + colH + 0.68, -0.38]} s={[12.4, 0.16, 0.06]} c="#3A6AD9" r={0.01} />
        <mesh position={[0, 0.9 + colH + 0.6, -1.0]} material={marble} geometry={geo('bh-pediment', () => {
          const s = new THREE.Shape([new THREE.Vector2(-6.3, 0), new THREE.Vector2(6.3, 0), new THREE.Vector2(0, 1.5)]);
          return new THREE.ExtrudeGeometry(s, { depth: 1.0, bevelEnabled: false }).translate(0, 0, -0.5);
        })} />
        <mesh position={[0, 0.9, -2.2]} material={plain('#8A6A58', { roughness: 0.9 })} geometry={geo('bh-cella', () => new THREE.BoxGeometry(11, colH, 0.3))} />
      </group>
      {/* olive trees in big pots, either side */}
      {[[-3.4, -3.2], [3.6, -3.6]].map(([x, z], i) => (
        <group key={i} position={[x, 0, z]}>
          <mesh position={[0, 0.35, 0]} castShadow material={plain('#C0643A', { roughness: 0.7 })} geometry={geo('bh-pot', () => new THREE.CylinderGeometry(0.42, 0.3, 0.7, 24))} />
          <mesh position={[0, 1.1, 0]} castShadow material={plain('#6E5240', { roughness: 0.9 })} geometry={geo('bh-trunk', () => new THREE.CylinderGeometry(0.06, 0.09, 1.2, 10))} />
          {[[0, 1.9, 0, 0.62], [0.35, 1.7, 0.1, 0.45], [-0.32, 1.75, -0.05, 0.48], [0.05, 2.25, -0.1, 0.4]].map(([a, b, c, s], k) => (
            <mesh key={k} position={[a, b, c]} scale={[s, s * 0.8, s]} castShadow material={plain(k % 2 ? '#7E9A5A' : '#6B8A4C', { roughness: 0.85 })} geometry={geo('bh-leaves', () => new THREE.IcosahedronGeometry(1, 2))} />
          ))}
        </group>
      ))}
      {/* the podium: 2, 1, 3 */}
      <group position={[0, 0, Z]}>
        <Box p={[0, TOP / 2, 0]} s={[1.0, TOP, 0.9]} c="#F2C14E" r={0.03} o={{ m: 0.35, r: 0.35 }} />
        <Box p={[-1.0, 0.24, 0.05]} s={[1.0, 0.48, 0.8]} c="#DCD8EA" r={0.03} o={{ m: 0.25, r: 0.4 }} />
        <Box p={[1.0, 0.17, 0.05]} s={[1.0, 0.34, 0.8]} c="#E8B48A" r={0.03} o={{ m: 0.25, r: 0.4 }} />
        <Sign p={[0, TOP * 0.55, 0.452]} w={0.5} h={0.42} text="1" bg="#F2C14E" fg="#FFFFFF" depth={0} font="sfx" border={null} />
        <Sign p={[-1.0, 0.27, 0.452]} w={0.4} h={0.3} text="2" bg="#DCD8EA" fg="#FFFFFF" depth={0} font="sfx" border={null} />
        <Sign p={[1.0, 0.19, 0.452]} w={0.36} h={0.26} text="3" bg="#E8B48A" fg="#FFFFFF" depth={0} font="sfx" border={null} />
      </group>
    </>
  );
};

export const bluehair: ClipDef<Props> = {
  id: 'joke-bluehair-3d',
  set: 'custom',
  Set,
  envAt: [0, 2.0, 2.2],
  remap: makeRemap(),
  character: 'blender',
  camera: camDef(
    {
      az: [[0, -4], [UHOH, 0], [POUR, 4], [SHAKE, 0], [MIRROR, 14], [LOVE, 18], [NUMBER1 - 4, 8], [165, 4]],
      y: [[0, 2.0], [UHOH, 2.35], [POUR, 2.6], [SHAKE, 2.55], [MIRROR + 4, 2.75], [NUMBER1 - 4, 2.4], [165, 2.3]],
      dist: [[0, 6.6], [UHOH, 6.0], [POUR, 5.2], [POUR + 12, 4.6], [SHAKE, 3.6], [MIRROR + 4, 2.4], [LOVE + 8, 2.2], [NUMBER1, 4.6], [165, 5.0]],
      ty: [[0, 1.85], [UHOH, 2.35], [POUR, 2.6], [POUR + 12, 2.45], [SHAKE, 2.5], [MIRROR + 4, 2.72], [LOVE + 8, 2.72], [NUMBER1, 2.25], [165, 2.15]],
      tx: [[0, 0], [UHOH, 0.15], [POUR, 0.1], [SHAKE, 0], [MIRROR + 4, 0.08], [165, 0]],
      tz: [[0, Z], [165, Z]],
      fov: [[0, 40], [165, 40]],
    },
    [[POUR, 1.0], [SHAKE + 2, 0.3], [LOVE, 0.4]],
    [POUR],
  ),
  state: ({ t, f, cam }: Shot) => ({ body: body(t, cam.az), props: { f } }),
  Props: BlueProps,
  words: [
    { f: UHOH + 3, text: 'uh oh.', x: 260, y: 1180, size: 110, rot: -8, dur: 12 },
    { f: POUR + 3, text: 'SPLOOSH!', x: 360, y: 700, size: 170, rot: -10, color: BLUE_L, dur: 22 },
    { f: SHAKE + 1, text: 'SHAKE SHAKE', x: 540, y: 560, size: 120, rot: 4, dur: 14 },
    { f: LOVE, text: 'OBSESSED.', x: 760, y: 640, size: 120, rot: 8, color: '#FBD3E0', dur: 22 },
  ],
  shorts: true,
  cardLift: 0.12,
  card: { kind: 'ribbon', title: 'BLUE HAIR', start: CARD, pts: '#1', unit: 'WEEK', caption: 'CONNOR LEADS THE WEEK', color: BLUE, dark: BLUE_D, light: BLUE_L },
  fx: fxHits([[POUR, 1.0], [LOVE, 0.5]], { bloom: 0.7, exp: 0.92 }),
};
