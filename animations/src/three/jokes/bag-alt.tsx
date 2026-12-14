import React, { useMemo } from 'react';
import * as THREE from 'three';
import { RigView } from '../blender/rig';
import { E, clamp, seg } from '../kit/math';
import { ArmPose, armTrack, v } from '../kit/moves';
import { BodySpec, faceTimeline, makeRemap } from '../kit/rig';
import { CastView, ClipDef, Shot } from '../kit/stage';
import { turnTo } from './altkit';
import { ARM, Box, Sign, bodyOf, camDef, fxHits, pelvisY, reach, stance, swingArms, walk } from './kit';
import { FONTS, Halo, once, picture, plain, planks, surface } from './look';

// joke-bag-alt-3d · The Bag, take two. Dean, Connor and Dylan are tied on
// points, so they get bagged together. A kitchen at night, the fridge open
// and humming: a giant clear ziplock bag lies flat on the floor (3-WAY TIE.).
// Dean strolls in and stands on it (DEAN, 30), then Connor (CONNOR, 46). The
// bag's sides start to rise round them, and Dylan, late, sprints in from the
// dark and hops over the rim (WAIT FOR ME!!, DYLAN 75). The bag shoots up
// over their heads (78-90), the zip runs across the top (ZIIIIP 92-102), the
// plastic squeezes in round them, palms pressed to it, and a marker writes
// TIED on the label (104-112). Card 120, the same words as the first take.

const DEAN_IN = 30;
const CONNOR_IN = 46;
const RISE0 = 50;
const RUN0 = 55;
const HOP0 = 66;
const HOP1 = 74;
const UP0 = 78;
const UP1 = 90;
const ZIP0 = 92;
const ZIP1 = 102;
const WRITE0 = 104;
const WRITE1 = 112;
const CARD = 120;

const BLUE = '#3C8DFF';
type Who = 'dean' | 'connor' | 'dylan';
const X: Record<Who, number> = { dean: -0.5, connor: 0, dylan: 0.5 };
const COLOR: Record<Who, string> = { dean: '#EE5982', connor: '#2F66E6', dylan: '#1FA3A0' };
const ARRIVE: Record<Who, number> = { dean: DEAN_IN + 2, connor: CONNOR_IN + 2, dylan: HOP1 + 4 };

// ---------------------------------------------------------------- the bag
const W0 = 2.15;
const D0 = 1.15;
const TOP = 2.4;
/** the bag's height: flat, a slow rise to the knees while it waits for Dylan, then up over their heads */
const bagH = (f: number) => 0.02 + 0.4 * E.inOut(seg(f, RISE0, HOP0 - 2)) + (TOP - 0.42) * E.inOut(seg(f, UP0, UP1));
/** how far the plastic has squeezed in round them once it's sealed */
const squeeze = (f: number) => E.inOut(seg(f, ZIP1 - 2, ZIP1 + 8));
const bagW = (f: number) => W0 - 0.3 * squeeze(f);
const bagD = (f: number) => D0 - 0.22 * squeeze(f);
/** the zip's slider runs left to right along the top */
const zipX = (f: number) => -W0 / 2 + W0 * E.inOut(seg(f, ZIP0, ZIP1));

const bagGeo = () => {
  const g = new THREE.BufferGeometry();
  const NU = 64;
  const NV = 24;
  g.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array((NU + 1) * (NV + 1) * 3), 3));
  const idx: number[] = [];
  for (let i = 0; i < NU; i++)
    for (let j = 0; j < NV; j++) {
      const a = i * (NV + 1) + j;
      const b = a + NV + 1;
      idx.push(a, b, a + 1, b, b + 1, a + 1);
    }
  g.setIndex(idx);
  return { g, NU, NV };
};
/** the bag's walls this frame: a rounded box that pinches shut along the top where the zip has passed */
const shapeBag = (bag: { g: THREE.BufferGeometry; NU: number; NV: number }, f: number) => {
  const { g, NU, NV } = bag;
  const p = g.attributes.position as THREE.BufferAttribute;
  const H = bagH(f);
  const W = bagW(f);
  const D = bagD(f);
  const zx = zipX(f);
  const zipping = f >= ZIP0;
  for (let i = 0; i <= NU; i++) {
    const a = (i / NU) * Math.PI * 2;
    const c = Math.cos(a);
    const s = Math.sin(a);
    const x0 = (W / 2) * Math.sign(c) * Math.pow(Math.abs(c), 0.25);
    const z0 = (D / 2) * Math.sign(s) * Math.pow(Math.abs(s), 0.25);
    for (let j = 0; j <= NV; j++) {
      const u = j / NV;
      // closed where the slider has been, open (and gaping a touch) ahead of it
      const shut = zipping ? clamp((zx - x0) / 0.12 + 0.5) : 0;
      const pinch = shut * Math.pow(clamp((u - 0.62) / 0.38), 1.6);
      const flare = (1 - shut) * 0.04 * Math.pow(u, 3) * clamp(H - 0.5);
      // the plastic sags a little between floor and rim, and bulges round them once squeezed
      const sag = 1 - 0.03 * Math.sin(Math.PI * u) * clamp(H - 0.3) + 0.03 * squeeze(f) * Math.sin(Math.PI * u);
      const k = i * (NV + 1) + j;
      p.setXYZ(k, x0 * sag * (1 - 0.06 * pinch), 0.003 + H * u, z0 * sag * (1 - pinch) * (1 + flare));
    }
  }
  p.needsUpdate = true;
  g.computeVertexNormals();
  g.computeBoundingSphere();
};

const writeTex = () =>
  picture('bagalt-label', 512, 160, (c, w, h) => {
    c.clearRect(0, 0, w, h);
    c.font = `120px ${FONTS.sfx}`;
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillStyle = '#121418';
    c.save();
    c.translate(w / 2, h / 2 + 6);
    c.rotate(-0.04);
    c.fillText('TIED', 0, 0);
    c.restore();
  });

const Bag: React.FC<{ f: number }> = ({ f }) => {
  const bag = useMemo(bagGeo, []);
  shapeBag(bag, f);
  const plastic = once('bagalt-plastic', () => new THREE.MeshStandardMaterial({ color: '#EAF4FF', transparent: true, opacity: 0.075, roughness: 0.12, metalness: 0.1, side: THREE.DoubleSide, depthWrite: false, envMapIntensity: 2 }));
  const sheen = once('bagalt-sheen', () => new THREE.MeshBasicMaterial({ color: '#FFFFFF', transparent: true, opacity: 0.05, depthWrite: false, blending: THREE.AdditiveBlending }));
  const H = bagH(f);
  const W = bagW(f);
  const D = bagD(f);
  const zx = zipX(f);
  const zipped = f >= ZIP0;
  const shutTop = zipped ? 1 : 0;
  // the zip strips along the top edges (front and back); once zipped they meet in the middle
  const stripZ = (D / 2) * (1 - shutTop * clamp((zx + W / 2) / W)) + 0.004;
  const label = writeTex();
  const writeK = E.out(seg(f, WRITE0, WRITE1));
  label.repeat.set(Math.max(0.001, writeK), 1);
  const labelMat = once('bagalt-labelInk', () => new THREE.MeshBasicMaterial({ map: label, transparent: true, depthWrite: false, toneMapped: false }));
  const labelY = Math.min(H - 0.2, 2.2);
  const labelZ = D / 2 + 0.01;
  return (
    <group>
      <mesh geometry={bag.g} material={plastic} renderOrder={5} />
      {/* bright streaks where the plastic catches the light */}
      {H > 0.3 &&
        [-0.62, -0.1, 0.48].map((x, i) => (
          <mesh key={i} position={[x, H * (0.45 + 0.1 * i), D / 2 + 0.012]} scale={[0.06 + 0.03 * i, H * 0.7, 1]} material={sheen} renderOrder={6}>
            <planeGeometry />
          </mesh>
        ))}
      {/* the zip: two blue strips; the slider rides across */}
      {[1, -1].map((s) => (
        <mesh key={s} position={[0, H - 0.03, s * (zipped ? Math.max(0.012, stripZ) : D / 2 + 0.004)]} material={plain(BLUE, { roughness: 0.35, transparent: true, opacity: 0.85 })} renderOrder={6}>
          <boxGeometry args={[W * 0.98, 0.05, 0.012]} />
        </mesh>
      ))}
      {f >= ZIP0 - 4 && (
        <group position={[zx, H - 0.02, 0]}>
          <mesh material={plain('#2A5FD6', { roughness: 0.3 })} castShadow>
            <boxGeometry args={[0.12, 0.1, 0.1]} />
          </mesh>
          <Halo p={[0, 0.04, 0.06]} s={0.35} c="#BFE0FF" i={f < ZIP1 + 2 ? 0.7 : 0} id="bagalt-zipGlint" />
        </group>
      )}
      {/* the write-on label: a white strip, and TIED in marker */}
      {f >= UP1 - 1 && (
        <group position={[0, labelY, labelZ]}>
          <mesh material={once('bagalt-labelCard', () => new THREE.MeshBasicMaterial({ color: '#C9CED8', transparent: true, opacity: 0.92, depthWrite: false }))} renderOrder={6}>
            <planeGeometry args={[0.9, 0.3]} />
          </mesh>
          {[-0.09, 0.0, 0.09].map((y) => (
            <mesh key={y} position={[0, y - 0.02, 0.001]} material={plain('#9FB4D6', { roughness: 0.8 })} renderOrder={7}>
              <planeGeometry args={[0.84, 0.006]} />
            </mesh>
          ))}
          {writeK > 0 && (
            <mesh position={[-0.43 + 0.43 * writeK, 0, 0.003]} scale={[writeK, 1, 1]} material={labelMat} renderOrder={8}>
              <planeGeometry args={[0.86, 0.27]} />
            </mesh>
          )}
          {/* the marker tip, writing */}
          {f >= WRITE0 - 2 && f < WRITE1 + 6 && (
            <group position={[-0.39 + 0.78 * writeK, -0.02 + 0.05 * Math.sin(f * 1.7), 0.05]} rotation={[0.6, 0, -0.5]}>
              <mesh material={plain('#16181C', { roughness: 0.4 })}>
                <cylinderGeometry args={[0.022, 0.022, 0.22, 12]} />
              </mesh>
              <mesh position={[0, 0.13, 0]} material={plain('#D7263D', { roughness: 0.4 })}>
                <cylinderGeometry args={[0.024, 0.024, 0.05, 12]} />
              </mesh>
            </group>
          )}
        </group>
      )}
    </group>
  );
};

// ---------------------------------------------------------------- the three of them
const hipsCross: ArmPose = { at: [-0.08, 0.36, 0.22], axis: [-1, 0.1, 0], pole: [1, -0.6, -0.3], shape: 'open', palm: [0, 0, -1] };
const shrugUp: ArmPose = { at: [0.42, 0.1, 0.28], axis: [0, 1, 0], pole: [1, -0.4, -0.2], shape: 'open', palm: [0, 1, 0] };
const hopArms: ArmPose = { at: [0.5, 0.7, 0.2], axis: [0, 1, 0], pole: [1, -0.4, -0.2], shape: 'open', palm: [0, 0, 1] };

const WALK: Record<Who, { t0: number; t1: number; from: [number, number]; to: [number, number]; step: number; run?: boolean }> = {
  dean: { t0: 0, t1: DEAN_IN - 2, from: [-2.2, 0.05], to: [X.dean - 0.1, 0.05], step: 7 },
  connor: { t0: 18, t1: CONNOR_IN - 2, from: [2.7, 0.0], to: [X.connor + 0.1, 0.0], step: 7 },
  dylan: { t0: RUN0, t1: HOP0, from: [2.5, 0.05], to: [1.55, 0.05], step: 4, run: true },
};
const HOP_TO = 0.58;
const FACE: Record<Who, ReturnType<typeof faceTimeline>> = {
  dean: faceTimeline([[0, 'cocky'], [DEAN_IN + 2, 'grin'], [RISE0 + 2, 'focus'], [UP0, 'wow'], [ZIP0 + 2, 'panic'], [ZIP1 + 2, 'strain'], [WRITE1, 'wince']], { blinks: [18, 40, 62, 86, 116] }),
  connor: faceTimeline([[0, 'smile'], [CONNOR_IN + 2, 'cocky'], [RISE0 + 4, 'focus'], [UP0, 'wow'], [ZIP0 + 3, 'panic'], [ZIP1 + 2, 'strain'], [WRITE1, 'grit']], { blinks: [26, 58, 84, 114] }),
  dylan: faceTimeline([[0, 'panic'], [HOP0, 'strain'], [HOP1, 'smile'], [UP0 + 2, 'wow'], [ZIP0 + 3, 'panic'], [ZIP1 + 2, 'strain'], [WRITE1, 'grin']], { blinks: [80, 98, 118] }),
};
const ARMS_AFTER: Record<Who, { L: (t: number) => ArmPose; R: (t: number) => ArmPose }> = {
  dean: {
    L: armTrack([[0, ARM.hang], [DEAN_IN + 2, hipsCross, 6], [UP0, ARM.hang, 4], [ZIP0 + 2, ARM.panic, 4]]),
    R: armTrack([[0, ARM.hang], [DEAN_IN + 2, hipsCross, 6], [UP0, ARM.hang, 4], [ZIP0 + 2, ARM.panic, 4]]),
  },
  connor: {
    L: armTrack([[0, ARM.hang], [CONNOR_IN + 2, ARM.hips, 5], [RISE0 + 6, shrugUp, 5], [RISE0 + 14, ARM.hips, 5], [UP0, ARM.hang, 4], [ZIP0 + 2, ARM.forward, 4]]),
    R: armTrack([[0, ARM.hang], [CONNOR_IN + 2, ARM.hips, 5], [RISE0 + 6, shrugUp, 5], [RISE0 + 14, ARM.hips, 5], [UP0, ARM.hang, 4], [ZIP0 + 2, ARM.forward, 4]]),
  },
  dylan: {
    L: armTrack([[0, ARM.hang], [HOP0 - 1, hopArms, 3], [HOP1 + 1, ARM.cheer, 4], [UP0, ARM.hang, 4], [ZIP0 + 2, ARM.panic, 4]]),
    R: armTrack([[0, ARM.hang], [HOP0 - 1, hopArms, 3], [HOP1 + 1, ARM.hang, 4], [ZIP0 + 2, ARM.panic, 4]]),
  },
};

const guy = (who: Who, t: number): BodySpec => {
  const wk = WALK[who];
  const w = walk(t, wk);
  const walking = t >= wk.t0 && t < wk.t1;
  const x = X[who];
  const z = who === 'connor' ? 0 : 0.05;
  let pelvis = w.pelvis;
  let feet = w.feet;
  let yaw = w.yaw;
  let arms = walking ? swingArms(w.phase, w.speed, !!wk.run) : null;
  let settled = 0;
  if (who === 'dylan' && t >= HOP0 && t < HOP1 + 2) {
    // the hop over the side of the bag, still facing the way he ran
    const u = seg(t, HOP0, HOP1);
    const hx = 1.55 + (HOP_TO - 1.55) * E.inOut(u);
    const arc = Math.sin(Math.PI * u);
    const crouch = t < HOP0 + 2 ? 0.06 * Math.sin((Math.PI * (t - HOP0)) / 2) : 0;
    const land = t >= HOP1 ? 0.07 * Math.sin((Math.PI * (t - HOP1)) / 4) : 0;
    pelvis = v(hx, pelvisY(1.02 - crouch - land) + 0.45 * arc, z);
    const st = stance(hx, z, -Math.PI / 2, 0.15);
    const tuck = 0.55 * arc;
    feet = { L: { ...st.L, at: st.L.at.clone().add(v(0.1 * arc, tuck, 0)), pitch: 0.35 * arc }, R: { ...st.R, at: st.R.at.clone().add(v(0.04 * arc, tuck * 0.9, 0)), pitch: 0.35 * arc } };
    yaw = -Math.PI / 2;
    arms = null;
  } else if (!walking && t >= wk.t1) {
    // stop and turn round to face us
    const t0 = who === 'dylan' ? HOP1 + 2 : wk.t1;
    const from = who === 'dylan' ? stance(HOP_TO, z, -Math.PI / 2, 0.15) : walk(wk.t1, wk).feet;
    const y0 = who === 'dylan' ? -Math.PI / 2 : walk(wk.t1, wk).yaw;
    const tr = turnTo(t, t0, from, x, z, y0, 0, who === 'dean' ? 'R' : 'L');
    feet = tr.feet;
    pelvis = tr.pelvis;
    yaw = tr.yaw;
    settled = tr.k;
    // squeezed in by the plastic: everyone shuffles toward the middle
    const sq = squeeze(t);
    if (sq > 0) {
      const dx = -x * 0.22 * sq;
      pelvis = pelvis.clone().add(v(dx, -0.03 * sq, 0));
      feet = { L: { ...feet.L, at: feet.L.at.clone().add(v(dx - 0.02 * sq, 0, 0)) }, R: { ...feet.R, at: feet.R.at.clone().add(v(dx + 0.02 * sq, 0, 0)) } };
    }
    pelvis = pelvis.clone().add(v(0, 0.004 * Math.sin(t * 0.2 + x * 4) * settled, 0));
  }
  const after = ARMS_AFTER[who];
  // heads: they watch the rim come up, follow the zip across the top, then it's faces to the plastic
  const rimUp = E.inOut(seg(t, UP0, UP1 - 2)) * (1 - E.inOut(seg(t, ZIP1, ZIP1 + 5)));
  const zipLook = t >= ZIP0 && t < ZIP1 + 2 ? clamp((zipX(t) - x) * 0.6, -0.6, 0.6) : 0;
  const lookDown = E.inOut(seg(t, RISE0, RISE0 + 6)) * (1 - E.inOut(seg(t, UP0 - 4, UP0)));
  const fc = FACE[who](t);
  fc.gaze = rimUp > 0.4 ? [zipLook * 0.5, 0.4] : lookDown > 0.5 ? [0, -0.35] : [0, 0];
  const sq = squeeze(t);
  const b = bodyOf({
    pelvis,
    torso: [walking ? (wk.run ? 0.3 : 0.06) : 0.05 * lookDown + 0.06 * sq, yaw + 0.06 * Math.sin(t * 0.04 + x * 3) * settled, (x !== 0 ? -Math.sign(x) * 0.08 : 0) * sq],
    armL: arms ? arms.L : after.L(t),
    armR: arms ? arms.R : after.R(t),
    feet,
    head: [-0.45 * rimUp + 0.28 * lookDown + 0.1 * sq, zipLook + (walking ? (who === 'dylan' ? 0.5 : who === 'dean' ? 0.6 : -0.6) : 0.12 * Math.sin(t * 0.06 + x * 5) * settled) * (1 - rimUp), (x !== 0 ? -Math.sign(x) * 0.15 : 0.06) * sq],
    face: fc,
    shrug: 0.15 + 0.35 * sq,
  });
  // squeezed: palms pressed to the plastic
  if (sq > 0) {
    const W = bagW(t);
    const D = bagD(t);
    if (who === 'dean') reach(b, 'R', v(-W / 2 + 0.04, 1.35, 0.05), sq, 'open');
    if (who === 'dylan') reach(b, 'L', v(W / 2 - 0.04, 1.4, 0.08), sq, 'open');
    if (who === 'connor') {
      reach(b, 'L', v(0.2, 1.38, D / 2 - 0.03), sq, 'open');
      reach(b, 'R', v(-0.2, 1.32, D / 2 - 0.03), sq, 'open');
    }
  }
  return b;
};

// ---------------------------------------------------------------- the kitchen
const tileTex = () =>
  picture('bagalt-tiles', 512, 512, (c, w, h, r) => {
    const n = 4;
    for (let i = 0; i < n; i++)
      for (let j = 0; j < n; j++) {
        const l = (i + j) % 2 === 0 ? 228 : 46;
        const d = (r() - 0.5) * 10;
        c.fillStyle = `rgb(${l + d},${l + d},${l + 4 + d})`;
        c.fillRect((i * w) / n, (j * h) / n, w / n, h / n);
      }
    c.strokeStyle = 'rgba(120,120,130,0.6)';
    c.lineWidth = 3;
    for (let i = 0; i <= n; i++) {
      c.beginPath();
      c.moveTo((i * w) / n, 0);
      c.lineTo((i * w) / n, h);
      c.stroke();
      c.beginPath();
      c.moveTo(0, (i * h) / n);
      c.lineTo(w, (i * h) / n);
      c.stroke();
    }
  }, 3);
const Kitchen: React.FC<{ f: number }> = ({ f }) => {
  const tiles = once('bagalt-floor', () => {
    const t = tileTex().clone();
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(8, 8);
    t.needsUpdate = true;
    return new THREE.MeshStandardMaterial({ map: t, roughness: 0.25 });
  });
  const wall = plain('#2E3B4A', { roughness: 0.85 });
  const cab = plain('#E8E2D6', { roughness: 0.5 });
  const counter = plain('#3B3A40', { roughness: 0.3, metalness: 0.1 });
  const steel = plain('#B9BEC6', { roughness: 0.25, metalness: 0.8 });
  const hum = 0.96 + 0.04 * Math.sin(f * 0.9);
  const wood = surface('bagalt-wood', planks({ hue: 26, light: 22, sat: 35, n: 6, seed: 12, gloss: 1 }), { roughness: 0.6 });
  return (
    <>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, -1]} material={tiles} receiveShadow>
        <planeGeometry args={[12, 12]} />
      </mesh>
      {/* the back wall with a wide opening into the dark living room */}
      {[-2.6, 2.6].map((x) => (
        <mesh key={x} position={[x, 1.5, -3.0]} material={wall} receiveShadow>
          <boxGeometry args={[3.0, 3.0, 0.12]} />
        </mesh>
      ))}
      <mesh position={[0, 2.75, -3.0]} material={wall}>
        <boxGeometry args={[2.3, 0.5, 0.12]} />
      </mesh>
      <mesh position={[0, 1.2, -5.2]} material={plain('#0E1118', { roughness: 0.9 })}>
        <boxGeometry args={[6, 3, 0.1]} />
      </mesh>
      <mesh position={[0, 0.002, -4.1]} rotation={[-Math.PI / 2, 0, 0]} material={wood}>
        <planeGeometry args={[6, 2.2]} />
      </mesh>
      {/* the left counter: lower and upper cabinets, LED strip underneath the uppers */}
      <group position={[-2.35, 0, -2.2]} scale={[1, 1, 0.45]}>
        <Box p={[0, 0.45, 0]} s={[0.65, 0.9, 3.6]} material={cab} r={0.02} />
        <Box p={[0.02, 0.93, 0]} s={[0.7, 0.05, 3.7]} material={counter} r={0.01} />
        <Box p={[-0.1, 2.0, 0]} s={[0.4, 0.75, 3.6]} material={cab} r={0.02} />
        <mesh position={[0.12, 1.6, 0]} material={once('bagalt-led', () => new THREE.MeshBasicMaterial({ color: new THREE.Color('#FFC98A').multiplyScalar(2.5) }))}>
          <boxGeometry args={[0.02, 0.015, 3.5]} />
        </mesh>
        <Box p={[0.1, 1.08, 0.9]} s={[0.25, 0.25, 0.25]} c="#C9242E" r={0.04} />
        <Box p={[0.1, 1.0, -0.8]} s={[0.35, 0.12, 0.25]} c="#E9E4DA" r={0.03} />
      </group>
      <pointLight position={[-1.9, 1.5, -2.0]} color="#FFC98A" intensity={4} distance={3.5} decay={2} />
      {/* the fridge on the right, door open, glowing */}
      <group position={[2.25, 0, -1.6]}>
        <Box p={[0, 1.0, 0]} s={[0.85, 2.0, 0.8]} material={steel} r={0.04} />
        <mesh position={[-0.43, 1.0, 0.02]} rotation={[0, Math.PI / 2, 0]} material={once('bagalt-fridgeIn', () => new THREE.MeshBasicMaterial({ color: new THREE.Color('#DDF0FF').multiplyScalar(1.6) }))}>
          <planeGeometry args={[0.7, 1.85]} />
        </mesh>
        <group position={[-0.43, 0, 0.42]} rotation={[0, -1.25, 0]}>
          <Box p={[0, 1.0, 0.4]} s={[0.06, 1.95, 0.8]} material={steel} r={0.02} />
        </group>
        <pointLight position={[-0.9, 1.1, 0.1]} color="#CFE6FF" intensity={9 * hum} distance={5} decay={2} />
      </group>
      {/* a window on the left wall at the back: night outside */}
      <mesh position={[-1.4, 1.7, -2.93]} material={once('bagalt-night', () => new THREE.MeshBasicMaterial({ color: '#1C2E52' }))}>
        <planeGeometry args={[0.9, 0.9]} />
      </mesh>
      <Halo p={[-1.25, 1.95, -2.9]} s={0.3} c="#E6EEFF" i={0.6} id="bagalt-moon" />
      {/* pendant lamps over the middle of the room */}
      {[-0.8, 0.8].map((x) => (
        <group key={x} position={[x, 3.0, 0.2]}>
          <mesh position={[0, 0.25, 0]} material={plain('#111', {})}>
            <cylinderGeometry args={[0.006, 0.006, 0.5, 6]} />
          </mesh>
          <mesh material={plain('#1A1A1E', { roughness: 0.4, side: THREE.DoubleSide })}>
            <coneGeometry args={[0.22, 0.24, 24, 1, true]} />
          </mesh>
          <mesh position={[0, -0.1, 0]} material={once('bagalt-bulb', () => new THREE.MeshBasicMaterial({ color: new THREE.Color('#FFD9A0').multiplyScalar(2) }))}>
            <sphereGeometry args={[0.06, 16, 10]} />
          </mesh>
        </group>
      ))}
      <spotLight position={[0, 3.2, 1.4]} angle={0.75} penumbra={0.6} color="#FFE2BC" intensity={70} distance={9} decay={2} castShadow shadow-mapSize={[2048, 2048]} shadow-bias={-0.0004} />
      <directionalLight position={[2, 4, 6]} color="#E8E6FF" intensity={0.9} />
      <hemisphereLight args={['#B9C4E6', '#2A2630', 0.65]} />
    </>
  );
};
const Set: React.FC<{ f: number }> = ({ f }) => (
  <>
    <color attach="background" args={['#0C0F16']} />
    <Kitchen f={f} />
  </>
);

// ---------------------------------------------------------------- name tags, the bag
const Tag: React.FC<{ f: number; who: Who; rig?: RigView; name: string }> = ({ f, who, rig, name }) => {
  const k = E.back(seg(f, ARRIVE[who], ARRIVE[who] + 5)) * (1 - seg(f, UP0 - 2, UP0 + 2));
  const head = rig?.head?.pos;
  if (k <= 0.01 || !head) return null;
  return (
    <group position={[head.x, head.y + 0.34, head.z + 0.05]} scale={k}>
      <Sign w={0.5} h={0.17} text={name} bg={COLOR[who]} fg="#FFFFFF" depth={0.03} glow={0.25} radius={40} />
    </group>
  );
};
type Props = { f: number };
const BagProps: React.FC<{ shot: Shot; props: Props; rig?: RigView; cast?: CastView[] }> = ({ props: { f }, rig, cast }) => (
  <>
    <Bag f={f} />
    <Tag f={f} who="connor" rig={rig} name="CONNOR" />
    <Tag f={f} who="dean" rig={cast?.[0]?.rig} name="DEAN" />
    <Tag f={f} who="dylan" rig={cast?.[1]?.rig} name="DYLAN" />
  </>
);

export const bagAlt: ClipDef<Props> = {
  id: 'joke-bag-alt-3d',
  set: 'custom',
  Set,
  envAt: [0, 1.4, 1.4],
  remap: makeRemap(),
  character: 'blender',
  cast: [({ t }) => guy('dean', t), ({ t }) => guy('dylan', t)],
  camera: camDef(
    {
      az: [[0, 0], [DEAN_IN, -6], [CONNOR_IN, 4], [RUN0, 10], [HOP1, 8], [UP1, 2], [ZIP1, -4], [WRITE0, 0], [165, 0]],
      y: [[0, 1.5], [DEAN_IN, 1.7], [RUN0, 1.9], [HOP1, 1.9], [UP1, 2.4], [ZIP0 + 2, 2.6], [ZIP1, 2.3], [WRITE0, 2.0], [165, 1.9]],
      dist: [[0, 4.5], [DEAN_IN, 4.6], [RUN0, 6.0], [HOP1, 5.6], [UP1, 5.4], [ZIP0 + 2, 5.0], [WRITE0, 3.6], [WRITE1 + 4, 3.8], [165, 4.6]],
      ty: [[0, 0.5], [DEAN_IN, 1.0], [RUN0, 1.05], [HOP1, 1.1], [UP1, 1.5], [ZIP0 + 2, 1.9], [ZIP1, 1.7], [WRITE0, 1.85], [WRITE1 + 4, 1.75], [165, 1.3]],
      tx: [[0, -2.05], [DEAN_IN - 6, -0.6], [DEAN_IN, -0.3], [CONNOR_IN, 0.05], [RUN0, 0.6], [HOP0, 0.7], [HOP1 + 2, 0.4], [UP1, 0], [165, 0]],
      tz: [[0, 0], [RUN0, -0.3], [HOP1, -0.1], [165, 0]],
      fov: [[0, 40], [165, 40]],
    },
    [[DEAN_IN, 0.2], [HOP1, 0.4], [UP1, 0.3], [ZIP1, 0.4], [WRITE1, 0.4]],
  ),
  state: ({ t, f }: Shot) => ({ body: guy('connor', t), props: { f } }),
  Props: BagProps,
  words: [
    { f: 3, text: '3-WAY TIE.', x: 540, y: 360, size: 120, rot: -4, color: '#CFE6FF', dur: 16 },
    { f: RUN0 + 2, text: 'WAIT FOR ME!!', x: 700, y: 640, size: 96, rot: 6, color: '#BFF2EF', dur: 14 },
    { f: HOP1 + 1, text: 'BOING', x: 760, y: 1500, size: 90, rot: 8, color: '#FFE7C2', dur: 8 },
    { f: UP0 + 2, text: 'FWOOMP', x: 320, y: 820, size: 110, rot: -8, color: '#E6F4FF', dur: 10 },
    { f: ZIP0, text: 'ZIIIIIP', x: 540, y: 420, size: 150, rot: -4, color: '#9FC8FF', dur: 14 },
    { f: WRITE1 + 1, text: 'SEALED.', x: 540, y: 1720, size: 130, rot: 4, color: '#FFD064', dur: 14 },
  ],
  shorts: true,
  cardLift: 0.2,
  card: { kind: 'ribbon', title: 'THE BAG', start: CARD, pts: '=', unit: 'TIED', caption: 'DEAN = CONNOR = DYLAN', color: BLUE, dark: '#2459B8', light: '#DCEBFF' },
  fx: fxHits([[HOP1, 0.3], [ZIP1, 0.5], [WRITE1, 0.4]], { bloom: 0.9 }),
};
