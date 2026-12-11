import React, { useLayoutEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { RigView } from '../blender/rig';
import { E, clamp, rng, seg } from '../kit/math';
import { ArmPose, armTrack, blendArm, v } from '../kit/moves';
import { BodySpec, faceTimeline, makeRemap } from '../kit/rig';
import { CastView, ClipDef, Shot } from '../kit/stage';
import { ARM, Box, Confetti, Sign, Walk, bodyOf, camDef, fxHits, pelvisY, reach, stance, swingArms, walk } from './kit';
import { FONTS, Halo, geo, once, picture, plain, planks } from './look';
import { surface } from './look';
import { Cap, OnHead } from './wear';

// joke-liquor-3d · The Liquor Run. A late-night liquor store aisle under
// buzzing tubes and a pink neon sign. Gaurav strolls in with a basket (0-12),
// pulls a green bottle off the shelf (14), turns it over, "hmm...", puts it
// back (36). Pulls a purple one (47). The group chat keeps going: where r u,
// GAURAV!!, we leave in 5. 1 HOUR LATER (64): the clock has gone round, the
// basket is on the floor and he's still holding the same bottle, chin on his
// fist. The chat gives up. He puts it back (82), spots the gold one on the
// top shelf, grabs it (90) and holds it up: FOUND IT! Card 120.

const PICK1 = 14;
const BACK1 = 36;
const PICK2 = 47;
const LATER = 64;
const PUT2 = 82;
const FOUND = 90;
const CARD = 120;

const PURPLE = '#9B4BD6';
const SHELF_Z = -0.55; // the shelf's front edge
const ROW_Z = -0.68; // where the bottles stand
const BOARDS = [0.12, 0.5, 0.88, 1.26, 1.64, 2.02];
const SHELF_X0 = -4.2;
const SHELF_X1 = 2.2;
const AT: [number, number] = [0.02, 0.06]; // where he stands, facing the shelf

// the three bottles he handles: [x, board index]
const B1 = { x: 0.24, row: 3, c: '#2FA36B' };
const B2 = { x: 0.04, row: 2, c: '#7254DC' };
const B3 = { x: 0.36, row: 4, c: '#F5B23E' };
const slot = (b: { x: number; row: number }) => v(b.x, BOARDS[b.row] + 0.02, ROW_Z);
const grabAt = (b: { x: number; row: number }) => slot(b).add(v(0, 0.13, 0.07));

/** which bottle is in his hand, if any */
const held = (f: number) => (f >= PICK1 && f < BACK1 ? B1 : f >= PICK2 && f < PUT2 ? B2 : f >= FOUND ? B3 : null);

// ---------------------------------------------------------------- Gaurav
const W: Walk = { t0: 0, t1: 12, from: [-1.0, 0.5], to: AT, step: 6, width: 0.11 };
const FACE = 2.44; // facing the shelf, turned a little toward the camera
const inspect: ArmPose = { at: [0.12, 0.6, 0.36], axis: [0, 1, 0], pole: [1, -0.6, -0.2], shape: 'grip', palm: [-1, 0, 0.2] };
const inspect2: ArmPose = { at: [0.06, 0.64, 0.32], axis: [0.2, 1, 0], pole: [1, -0.6, -0.2], shape: 'grip', palm: [-1, 0, 0.2] };
const chin: ArmPose = { at: [0.04, 0.72, 0.26], axis: [0, 1, 0], pole: [1, -0.8, -0.1], shape: 'fist' };
const raise: ArmPose = { at: [0.24, 1.12, 0.22], axis: [0, 1, 0], pole: [1, -0.3, -0.3], shape: 'grip', palm: [-1, 0, 0] };
const armR = armTrack([[12, ARM.hang], [PICK1 + 1, inspect, 6], [24, inspect2, 8], [BACK1 + 2, ARM.hang, 5], [PICK2 + 1, inspect, 6], [LATER, inspect2, 1], [74, inspect, 6], [PUT2 + 2, ARM.hang, 3], [FOUND + 1, raise, 6]]);
const armL = armTrack([[12, ARM.carry], [LATER - 1, ARM.carry, 1], [LATER, chin, 1], [FOUND - 1, chin, 2], [FOUND + 1, ARM.cheer, 6]]);

/** a hand on the shelf: [start, peak, end, bottle] */
const REACHES: [number, number, number, { x: number; row: number }][] = [
  [PICK1 - 6, PICK1, PICK1 + 5, B1],
  [BACK1 - 5, BACK1, BACK1 + 5, B1],
  [PICK2 - 6, PICK2, PICK2 + 5, B2],
  [PUT2 - 5, PUT2, PUT2 + 3, B2],
  [PUT2 + 3, FOUND, FOUND + 4, B3],
];

const face = faceTimeline(
  [[0, 'smile'], [PICK1, 'focus'], [24, 'wince'], [BACK1, 'breath'], [PICK2, 'focus'], [LATER, 'breath'], [74, 'focus'], [PUT2, 'breath'], [FOUND - 2, 'wow'], [FOUND + 4, 'happy'], [CARD, 'grin']],
  { blinks: [10, 30, 58, 70, 78, 110] },
);

const gaurav = (t: number): BodySpec => {
  const w = walk(t, W);
  const sw = swingArms(w.phase, w.speed);
  const turn = E.inOut(seg(t, 8, 14));
  const toCam = E.inOut(seg(t, FOUND + 2, FOUND + 11));
  const yaw = w.yaw + (FACE - w.yaw) * turn - 1.3 * toCam;
  const fc = face(t);
  const looking = held(t) && t < FOUND ? 1 : 0;
  fc.gaze = t < 12 ? [-0.2, 0] : looking ? [-0.35, 0.05] : t >= FOUND ? [0, 0.1] : [0.1, 0.15];
  const walking = t < 12 ? 1 - seg(t, 9, 12) : 0;
  const aR = walking > 0 ? blendArm(armR(t), sw.R, walking) : armR(t);
  const aL = armL(t);
  const hop = t >= FOUND + 1 ? 0.06 * Math.sin(Math.PI * seg(t, FOUND + 1, FOUND + 7)) : 0;
  const settle = t >= 12 ? v(AT[0], pelvisY(1.0) + hop, AT[1]) : w.pelvis;
  const tilt = t >= 20 && t < BACK1 - 4 ? 0.16 * Math.sin(Math.PI * seg(t, 20, BACK1 - 4)) : t >= LATER && t < PUT2 - 4 ? 0.12 : 0;
  const b = bodyOf({
    pelvis: settle,
    torso: [0.06 + 0.08 * looking - 0.1 * toCam, yaw, 0.05 * tilt],
    armL: aL,
    armR: aR,
    feet: t < 12 ? w.feet : stance(AT[0], AT[1], yaw, 0.17),
    head: [looking ? -0.05 : t >= FOUND ? -0.12 : 0.02, looking ? -0.3 : 0, tilt],
    face: fc,
    shrug: 0.12 + 0.18 * (t >= LATER && t < PUT2 ? 1 : 0),
  });
  for (const [a, p, z, bt] of REACHES) {
    const k = t < p ? E.inOut(seg(t, a, p)) : 1 - E.inOut(seg(t, p, z));
    if (k > 0.001) reach(b, 'R', grabAt(bt), k, 'grip');
  }
  return b;
};

// ---------------------------------------------------------------- bottles
const BOTTLE_PTS = [
  [0, 0], [0.036, 0], [0.04, 0.008], [0.04, 0.17], [0.037, 0.192], [0.018, 0.228], [0.013, 0.25], [0.013, 0.282], [0.016, 0.285], [0.016, 0.3], [0, 0.3],
].map(([x, y]) => new THREE.Vector2(x, y));
const bottleGeo = () => geo('lqBottle', () => new THREE.LatheGeometry(BOTTLE_PTS, 20));
const labelGeo = () => geo('lqLabel', () => new THREE.CylinderGeometry(0.0412, 0.0412, 0.075, 20, 1, true));
const capGeo = () => geo('lqCap', () => new THREE.CylinderGeometry(0.0175, 0.0175, 0.03, 12));
const glassMat = (c: string) => plain(c, { roughness: 0.12, metalness: 0.15, envMapIntensity: 1.8, emissive: c, emissiveIntensity: 0.12 });

const PALETTE = ['#2FA36B', '#7254DC', '#E2384D', '#F5B23E', '#5C7CF0', '#A06343', '#EE5982', '#3B2A20', '#C9E6F0', '#8B1E3F'];
const SKIP = [B1, B2, B3];

const ShelfBottles: React.FC = () => {
  const items = useMemo(() => {
    const r = rng(19);
    const out: { m: THREE.Matrix4; c: THREE.Color; lab: THREE.Matrix4; cap: THREE.Matrix4 }[] = [];
    BOARDS.slice(0, 5).forEach((by, row) => {
      for (let x = SHELF_X0 + 0.12; x < SHELF_X1 - 0.08; x += 0.1 + r() * 0.025) {
        if (SKIP.some((b) => b.row === row && Math.abs(b.x - x) < 0.075)) continue;
        if (r() < 0.06) continue;
        const sy = 0.8 + r() * 0.35;
        const sx = 0.85 + r() * 0.3;
        const z = ROW_Z + (r() - 0.5) * 0.04 - (r() < 0.5 ? 0 : 0.12);
        const pos = v(x, by + 0.02, z);
        const q = new THREE.Quaternion().setFromAxisAngle(v(0, 1, 0), r() * 6.28);
        const s = v(sx, sy, sx);
        const m = new THREE.Matrix4().compose(pos, q, s);
        const lab = new THREE.Matrix4().compose(pos.clone().add(v(0, 0.1 * sy, 0)), q, s);
        const cap = new THREE.Matrix4().compose(pos.clone().add(v(0, 0.29 * sy, 0)), q, s);
        out.push({ m, c: new THREE.Color(PALETTE[Math.floor(r() * PALETTE.length)]), lab, cap });
      }
    });
    return out;
  }, []);
  const body = useRef<THREE.InstancedMesh>(null);
  const label = useRef<THREE.InstancedMesh>(null);
  const caps = useRef<THREE.InstancedMesh>(null);
  useLayoutEffect(() => {
    items.forEach((it, i) => {
      body.current?.setMatrixAt(i, it.m);
      body.current?.setColorAt(i, it.c);
      label.current?.setMatrixAt(i, it.lab);
      caps.current?.setMatrixAt(i, it.cap);
    });
    [body, label, caps].forEach((r) => {
      if (r.current) {
        r.current.instanceMatrix.needsUpdate = true;
        if (r.current.instanceColor) r.current.instanceColor.needsUpdate = true;
        r.current.computeBoundingSphere();
      }
    });
  }, [items]);
  const glass = once('lqGlassInst', () => new THREE.MeshStandardMaterial({ roughness: 0.12, metalness: 0.15, envMapIntensity: 1.8 }));
  return (
    <>
      <instancedMesh ref={body} args={[bottleGeo(), glass, items.length]} castShadow receiveShadow frustumCulled={false} />
      <instancedMesh ref={label} args={[labelGeo(), plain('#F6EFDF', { roughness: 0.7 }), items.length]} frustumCulled={false} />
      <instancedMesh ref={caps} args={[capGeo(), plain('#1E1A18', { roughness: 0.4, metalness: 0.5 }), items.length]} frustumCulled={false} />
    </>
  );
};

const OneBottle: React.FC<{ c: string; glowK?: number }> = ({ c, glowK = 0 }) => (
  <group>
    <mesh geometry={bottleGeo()} material={glowK > 0 ? plain(c, { roughness: 0.1, metalness: 0.35, envMapIntensity: 2, emissive: '#FFB020', emissiveIntensity: 0.25 + 0.6 * glowK }) : glassMat(c)} castShadow />
    <mesh position={[0, 0.1, 0]} geometry={labelGeo()} material={plain(glowK > 0 ? '#1A1A1A' : '#F6EFDF', { roughness: 0.6 })} />
    <mesh position={[0, 0.29, 0]} geometry={capGeo()} material={plain(glowK > 0 ? '#E8C25A' : '#1E1A18', { roughness: 0.35, metalness: 0.7 })} />
  </group>
);

// ---------------------------------------------------------------- props
const Basket: React.FC = () => (
  <group>
    <Box p={[0, 0.1, 0]} s={[0.34, 0.2, 0.22]} c="#D6332F" r={0.02} o={{ r: 0.45 }} />
    <Box p={[0, 0.205, 0]} s={[0.36, 0.02, 0.24]} c="#B0201F" r={0.008} />
    {[-1, 1].map((s) => (
      <mesh key={s} position={[s * 0.06, 0.2, 0]} rotation={[0, Math.PI / 2, 0]} material={plain('#2A2A2E', { roughness: 0.5 })} geometry={geo('lqHandle', () => new THREE.TorusGeometry(0.1, 0.009, 8, 20, Math.PI))} />
    ))}
    <group position={[-0.07, 0.16, 0.02]} rotation={[0.3, 0, 0.25]} scale={0.8}>
      <OneBottle c="#E2384D" />
    </group>
  </group>
);

const LqProps: React.FC<{ shot: Shot; props: { f: number }; rig?: RigView; cast?: CastView[] }> = ({ props: { f }, rig }) => {
  const head = rig?.head;
  const hr = rig?.sockets.R;
  const hl = rig?.sockets.L;
  const h = held(f);
  const out = 1 - seg(f, CARD - 6, CARD);
  const found = f >= FOUND ? seg(f, FOUND, FOUND + 6) : 0;
  const spark = found * (0.7 + 0.3 * Math.sin(f * 0.9));
  return (
    <>
      {/* the three bottles, on the shelf when he isn't holding them */}
      {SKIP.map((b, i) =>
        h === b ? null : (
          <group key={i} position={slot(b)} rotation={[0, 0.4 * i, 0]}>
            <OneBottle c={b.c} glowK={b === B3 ? 0.25 + 0.2 * Math.sin(f * 0.5) * seg(f, PUT2 - 4, PUT2) : 0} />
          </group>
        ),
      )}
      {h && hr && (
        <group position={hr.pos} quaternion={hr.q}>
          <group rotation={[0, 0, -Math.PI / 2]} position={[0, 0, 0]}>
            <group position={[0, -0.11, 0]}>
              <OneBottle c={h.c} glowK={h === B3 ? found : 0} />
            </group>
          </group>
        </group>
      )}
      {h === B3 && hr && f < CARD + 20 && (
        <>
          {[0, 1, 2, 3, 4, 5].map((i) => {
            const a = i * 1.05 + f * 0.12;
            const p = hr.pos.clone().add(v(Math.cos(a) * 0.22, 0.12 + 0.12 * Math.sin(a * 1.7), Math.sin(a) * 0.22));
            return <Halo key={i} p={p} s={0.07 + 0.05 * Math.abs(Math.sin(f * 0.6 + i))} c="#FFE07A" i={1.6 * spark} id={`lqSpark${i}`} />;
          })}
          <Halo p={hr.pos.clone().add(v(0, 0.1, 0))} s={0.8} c="#FFC84A" i={0.45 * spark} id="lqGlow" />
          <pointLight position={hr.pos.clone().add(v(0, 0.15, 0.15))} color="#FFC060" intensity={3 * found} distance={2.5} decay={2} />
        </>
      )}
      {f >= FOUND && <Confetti f={f} f0={FOUND + 1} at={[AT[0], 2.3, AT[1] + 0.2]} n={70} spread={1.0} up={2.2} seed={9} />}
      {/* the basket: in his hand, then on the floor after the hour */}
      {f < LATER && hl && (
        <group position={hl.pos.clone().add(v(0, -0.26, 0))} rotation={[0, -Math.PI + 0.3, 0]}>
          <Basket />
        </group>
      )}
      {f >= LATER && (
        <group position={[AT[0] - 0.42, 0, AT[1] + 0.22]} rotation={[0, 0.5, 0]}>
          <Basket />
        </group>
      )}
      <OnHead head={head} at={[0, 0.07, -0.01]} rot={[-0.12, 0, 0]}>
        <Cap c="#141414" dark="#FFFFFF" />
      </OnHead>
      {head && (
        <group position={[head.pos.x, head.pos.y + 0.44, head.pos.z]} scale={E.back(seg(f, 3, 8)) * out}>
          <Sign w={0.6} h={0.15} text="GAURAV" bg={PURPLE} fg="#FFFFFF" depth={0.03} glow={0.2} radius={40} />
        </group>
      )}
    </>
  );
};

// ---------------------------------------------------------------- the store
const tilesTex = () =>
  picture('lq-tiles', 512, 512, (c, w, h, r) => {
    const n = 8;
    const s = w / n;
    for (let y = 0; y < n; y++)
      for (let x = 0; x < n; x++) {
        const dark = (x + y) % 2 === 0;
        const l = (dark ? 70 : 228) + r() * 10;
        c.fillStyle = dark ? `rgb(${l + 18},${l - 6},${l + 40})` : `rgb(${l},${l - 6},${l + 6})`;
        c.fillRect(x * s, y * s, s, s);
        c.fillStyle = 'rgba(255,255,255,0.08)';
        c.fillRect(x * s + 3, y * s + 3, s - 6, 4);
      }
    c.strokeStyle = 'rgba(40,30,50,0.35)';
    c.lineWidth = 2;
    for (let i = 0; i <= n; i++) {
      c.beginPath();
      c.moveTo(i * s, 0);
      c.lineTo(i * s, h);
      c.stroke();
      c.beginPath();
      c.moveTo(0, i * s);
      c.lineTo(w, i * s);
      c.stroke();
    }
  });
const fridgeTex = () =>
  picture('lq-fridge', 512, 1024, (c, w, h, r) => {
    c.fillStyle = '#0E1A24';
    c.fillRect(0, 0, w, h);
    const rows = 6;
    for (let i = 0; i < rows; i++) {
      const y = 40 + i * ((h - 80) / rows);
      c.fillStyle = '#C8D6E0';
      c.fillRect(0, y + 130, w, 10);
      for (let x = 14; x < w - 30; x += 38 + r() * 6) {
        const cols = ['#E2384D', '#F5B23E', '#2F66E6', '#2FA36B', '#FFFFFF', '#C9A040'];
        c.fillStyle = cols[Math.floor(r() * cols.length)];
        c.fillRect(x, y + 50, 30, 80);
        c.fillStyle = 'rgba(255,255,255,0.35)';
        c.fillRect(x + 4, y + 54, 5, 70);
      }
    }
    const g = c.createLinearGradient(0, 0, w, 0);
    g.addColorStop(0, 'rgba(220,240,255,0.25)');
    g.addColorStop(0.5, 'rgba(220,240,255,0)');
    g.addColorStop(1, 'rgba(220,240,255,0.2)');
    c.fillStyle = g;
    c.fillRect(0, 0, w, h);
  });
const neonTex = () =>
  picture('lq-neon', 1024, 256, (c, w, h) => {
    c.fillStyle = '#000000';
    c.fillRect(0, 0, w, h);
    c.font = `170px ${FONTS.title}`;
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.shadowColor = '#FF4FA0';
    c.shadowBlur = 40;
    c.fillStyle = '#FFD3E8';
    c.fillText('LIQUOR', w / 2, h / 2 + 8);
    c.shadowBlur = 0;
    c.strokeStyle = '#FF6FB0';
    c.lineWidth = 5;
    c.strokeText('LIQUOR', w / 2, h / 2 + 8);
  });

const Clock: React.FC<{ f: number }> = ({ f }) => {
  // 9:00 to 10:01: an hour goes by in the cut
  const mins = 0 + 26 * E.in(seg(f, 0, LATER - 1)) + 34 * E.out(seg(f, LATER - 1, LATER + 8)) + 2 * seg(f, LATER + 8, CARD);
  const hourA = -(((9 + mins / 60) % 12) / 12) * Math.PI * 2;
  const minA = -((mins % 60) / 60) * Math.PI * 2;
  const wob = f >= LATER && f < LATER + 10 ? 0.08 * Math.sin(f * 2.2) * (1 - seg(f, LATER, LATER + 10)) : 0;
  return (
    <group position={[-1.8, 2.5, -0.15]} rotation={[0, Math.PI / 2, wob]} scale={1.3}>
      <Box p={[0, 0.3, 0]} s={[0.02, 0.36, 0.02]} c="#2A2A30" r={0.004} />
      <mesh rotation={[Math.PI / 2, 0, 0]} material={plain('#2A2A30', { metalness: 0.6, roughness: 0.3 })} geometry={geo('lqClockRim', () => new THREE.CylinderGeometry(0.22, 0.22, 0.05, 40))} />
      <mesh position={[0, 0, 0.026]} material={plain('#FFF8EC', { emissive: '#FFF3DA', emissiveIntensity: 0.35, roughness: 0.5 })} geometry={geo('lqClockFace', () => new THREE.CircleGeometry(0.19, 40))} />
      {Array.from({ length: 12 }, (_, i) => (
        <Box key={i} p={[Math.sin((i / 12) * Math.PI * 2) * 0.16, Math.cos((i / 12) * Math.PI * 2) * 0.16, 0.03]} rot={[0, 0, -(i / 12) * Math.PI * 2]} s={[0.012, i % 3 === 0 ? 0.04 : 0.02, 0.004]} c="#2A2A30" r={0.002} shadow={false} />
      ))}
      <group rotation={[0, 0, hourA]} position={[0, 0, 0.035]}>
        <Box p={[0, 0.05, 0]} s={[0.016, 0.11, 0.005]} c="#1A1A20" r={0.003} shadow={false} />
      </group>
      <group rotation={[0, 0, minA]} position={[0, 0, 0.04]}>
        <Box p={[0, 0.075, 0]} s={[0.011, 0.16, 0.005]} c={f >= LATER - 1 && f < LATER + 10 ? '#E2384D' : '#1A1A20'} r={0.003} shadow={false} />
      </group>
      <mesh position={[0, 0, 0.045]} material={plain('#E2384D')} geometry={geo('lqClockPin', () => new THREE.CircleGeometry(0.014, 12))} />
    </group>
  );
};

const Set: React.FC<{ f: number }> = ({ f }) => {
  const floor = once('lqFloor', () => {
    const t = tilesTex();
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(6, 3);
    t.anisotropy = 8;
    return new THREE.MeshStandardMaterial({ map: t, roughness: 0.22, metalness: 0.05, envMapIntensity: 1.1 });
  });
  const wood = surface('lqWood', planks({ hue: 24, light: 30, seed: 5, n: 6 }), { roughness: 0.55 });
  const fridge = once('lqFridge', () => new THREE.MeshStandardMaterial({ map: fridgeTex(), emissive: '#ffffff', emissiveMap: fridgeTex(), emissiveIntensity: 0.9, roughness: 0.15 }));
  const neon = once('lqNeon', () => new THREE.MeshBasicMaterial({ map: neonTex(), blending: THREE.AdditiveBlending, transparent: true, depthWrite: false }));
  const tube = plain('#FFFFFF', { emissive: '#FFF6E6', emissiveIntensity: 3 });
  const buzz = 0.85 + 0.15 * Math.sin(f * 3.1) * (Math.sin(f * 0.37) > 0.8 ? 1 : 0);
  const neonK = 0.85 + 0.15 * Math.sin(f / 3);
  const SW = SHELF_X1 - SHELF_X0;
  const SC = (SHELF_X0 + SHELF_X1) / 2;
  return (
    <>
      <color attach="background" args={['#120C18']} />
      <fog attach="fog" args={['#1A1222', 7, 16]} />
      {/* light: warm tubes overhead, a soft purple bounce, the neon's pink spill, the cold fridges at the end */}
      <hemisphereLight args={['#D8C8F0', '#3A2A30', 0.75]} />
      {[-2.6, -0.2, 2.2].map((x) => (
        <pointLight key={x} position={[x, 2.95, 0.45]} color="#FFEBCF" intensity={9 * buzz} distance={0} decay={2} castShadow={x === -0.2} shadow-mapSize={[1024, 1024]} shadow-bias={-0.0004} />
      ))}
      <directionalLight position={[3, 3.5, 4]} color="#E6DCFF" intensity={0.55} />
      <pointLight position={[-4.3, 2.5, 0.6]} color="#FF4FA0" intensity={4 * neonK} distance={5} decay={2} />
      <pointLight position={[-1.2, 1.9, 1.0]} color="#C77DFF" intensity={1.6} distance={4} decay={2} />
      <pointLight position={[-4.6, 1.4, 0.4]} color="#BFE4FF" intensity={4} distance={5} decay={2} />
      {/* floor, ceiling, the wall behind the shelf, the wall behind the camera */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[-1, 0, 0.6]} material={floor} receiveShadow geometry={geo('lqFloorGeo', () => new THREE.PlaneGeometry(12, 6))} />
      <mesh rotation={[Math.PI / 2, 0, 0]} position={[-1, 3.1, 0.6]} material={plain('#2B2233', { roughness: 0.9 })} geometry={geo('lqCeil', () => new THREE.PlaneGeometry(12, 6))} />
      <mesh position={[-1, 1.55, -1.0]} material={plain('#4B3B6E', { roughness: 0.8 })} geometry={geo('lqBackWall', () => new THREE.PlaneGeometry(12, 3.1))} />
      <mesh position={[-1, 1.55, 3.4]} rotation={[0, Math.PI, 0]} material={plain('#3B2B55', { roughness: 0.8 })} geometry={geo('lqFrontWall', () => new THREE.PlaneGeometry(12, 3.1))} />
      {[-2.6, -0.2, 2.2].map((x) => (
        <group key={x} position={[x, 3.04, 0.45]}>
          <Box s={[1.4, 0.06, 0.22]} c="#3A3440" r={0.01} />
          <mesh position={[0, -0.04, 0]} material={tube} geometry={geo('lqTube', () => new THREE.BoxGeometry(1.3, 0.035, 0.12))} />
          <Halo p={[0, -0.12, 0]} s={1.0} c="#FFF0D8" i={0.3 * buzz} id="lqTubeHalo" />
        </group>
      ))}
      {/* the shelf: back panel, sides, boards with price strips */}
      <group>
        <mesh position={[SC, 1.08, -0.96]} material={wood} receiveShadow geometry={geo('lqShelfBack', () => new THREE.BoxGeometry(SW, 2.16, 0.04))} />
        {BOARDS.map((y) => (
          <group key={y}>
            <mesh position={[SC, y, (SHELF_Z - 0.96) / 2]} material={wood} castShadow receiveShadow geometry={geo('lqBoard', () => new THREE.BoxGeometry(SW, 0.03, 0.41))} />
            <Box p={[SC, y - 0.03, SHELF_Z + 0.005]} s={[SW, 0.05, 0.012]} c="#F2E6C8" r={0.003} shadow={false} />
          </group>
        ))}
        {[SHELF_X0, -2.1, 0.0 - 0.95, 1.15, SHELF_X1].map((x, i) => (
          <Box key={i} p={[x, 1.08, -0.755]} s={[0.04, 2.16, 0.42]} c="#5A3A26" r={0.006} />
        ))}
        {/* yellow price tags on the strips */}
        {Array.from({ length: 26 }, (_, i) => {
          const row = i % 5;
          const x = SHELF_X0 + 0.3 + ((i * 0.53) % (SW - 0.5));
          return <Box key={i} p={[x, BOARDS[row] - 0.03, SHELF_Z + 0.013]} s={[0.07, 0.04, 0.006]} c={row === 4 && i % 3 === 0 ? '#FF5A4A' : '#FFD23A'} r={0.002} shadow={false} />;
        })}
        <ShelfBottles />
        <Sign p={[B3.x, BOARDS[4] - 0.03, SHELF_Z + 0.02]} w={0.13} h={0.05} text="$$$" bg="#FF5A4A" fg="#FFFFFF" depth={0.004} border={null} />
      </group>
      {/* the neon sign and the clock above the shelf */}
      <group position={[-4.85, 2.62, 0.6]} rotation={[0, Math.PI / 2, 0]}>
        <Box s={[1.3, 0.38, 0.04]} c="#140C1A" r={0.02} />
        <mesh position={[0, 0, 0.03]} material={neon} geometry={geo('lqNeonGeo', () => new THREE.PlaneGeometry(1.24, 0.31))} />
        <Halo p={[0, 0, 0.12]} s={1.9} c="#FF4FA0" i={0.4 * neonK} id="lqNeonHalo" />
      </group>
      <Clock f={f} />
      {/* the fridges at the end of the aisle */}
      <group position={[-4.75, 0, 0.6]} rotation={[0, Math.PI / 2, 0]}>
        {[-0.75, 0, 0.75].map((z) => (
          <group key={z} position={[z, 0, 0]}>
            <Box p={[0, 1.05, -0.05]} s={[0.74, 2.1, 0.1]} c="#2A2D34" r={0.01} o={{ m: 0.6, r: 0.35 }} />
            <mesh position={[0, 1.08, 0.01]} material={fridge} geometry={geo('lqFridgeDoor', () => new THREE.PlaneGeometry(0.64, 1.86))} />
            <Box p={[0.27, 1.08, 0.04]} s={[0.025, 0.5, 0.03]} c="#C8CCD4" r={0.008} o={{ m: 0.9, r: 0.2 }} />
          </group>
        ))}
        <Sign p={[0, 2.2, 0.02]} w={1.1} h={0.16} text="COLD BEER" bg="#0E2A44" fg="#BFE4FF" depth={0.02} glow={0.8} border={null} />
      </group>
      {/* a wine rack end cap and a stack of cases on the open side of the aisle */}
      <group position={[1.4, 0, 1.75]} rotation={[0, -0.3, 0]}>
        {[0, 1, 2].map((i) => (
          <Box key={i} p={[0, 0.17 + i * 0.33, 0]} s={[0.6, 0.32, 0.4]} c={['#C8A26A', '#B8925A', '#C8A26A'][i]} r={0.01} o={{ r: 0.85 }} />
        ))}
        <Sign p={[0, 0.5, 0.205]} w={0.42} h={0.14} text="SALE" bg="#E2384D" fg="#FFFFFF" depth={0.004} border={null} />
      </group>
      <group position={[-2.6, 0, 1.9]}>
        <Box p={[0, 0.45, 0]} s={[0.9, 0.9, 0.5]} c="#3A2A20" r={0.02} />
        {Array.from({ length: 8 }, (_, i) => (
          <group key={i} position={[-0.35 + i * 0.1, 0.9, 0]}>
            <OneBottle c={PALETTE[(i * 3) % PALETTE.length]} />
          </group>
        ))}
      </group>
    </>
  );
};
void clamp;

export const liquor: ClipDef<{ f: number }> = {
  id: 'joke-liquor-3d',
  set: 'custom',
  Set,
  envAt: [0, 1.4, 0.5],
  remap: makeRemap(),
  character: 'blender',
  camera: camDef(
    {
      az: [[0, 68], [12, 72], [PICK1, 78], [BACK1, 74], [PICK2, 80], [LATER - 1, 82], [LATER, 88], [LATER + 14, 85], [PUT2, 82], [FOUND, 74], [FOUND + 8, 64], [CARD, 60], [165, 62]],
      y: [[0, 1.55], [PICK1, 1.6], [LATER - 1, 1.55], [LATER, 1.7], [PUT2, 1.6], [FOUND, 1.7], [CARD, 1.55], [165, 1.55]],
      dist: [[0, 3.9], [12, 3.3], [PICK1 + 4, 2.6], [BACK1, 2.8], [PICK2 + 4, 2.5], [LATER - 1, 2.4], [LATER, 3.6], [LATER + 14, 3.3], [PUT2, 3.0], [FOUND, 2.7], [FOUND + 8, 3.1], [CARD, 3.4], [165, 3.6]],
      ty: [[0, 1.15], [12, 1.25], [PICK1 + 4, 1.45], [BACK1, 1.35], [PICK2 + 4, 1.4], [LATER - 1, 1.45], [LATER, 1.6], [LATER + 14, 1.5], [PUT2, 1.45], [FOUND, 1.65], [CARD, 1.45], [165, 1.45]],
      tx: [[0, -0.9], [12, -0.05], [PICK1 + 4, 0.1], [LATER - 1, 0.05], [LATER, -0.3], [LATER + 14, -0.2], [PUT2, 0.05], [FOUND, 0.05], [165, 0.0]],
      tz: [[0, 0.25], [12, -0.05], [PICK1 + 4, -0.2], [LATER, -0.15], [PUT2, -0.2], [FOUND, -0.1], [165, 0.0]],
      fov: [[0, 40], [165, 40]],
    },
    [[LATER, 0.3], [FOUND, 0.35]],
    [FOUND],
  ),
  state: ({ t, f }: Shot) => ({ body: gaurav(t), props: { f } }),
  Props: LqProps,
  words: [
    { f: PICK1 + 2, text: 'hmm...', x: 760, y: 700, size: 96, rot: 5, dur: 16 },
    { f: 24, text: 'where r u', x: 300, y: 380, size: 70, rot: -3, color: '#7CC4FF', dur: 20 },
    { f: BACK1 + 4, text: 'GAURAV!!', x: 340, y: 520, size: 110, rot: -6, color: '#7CC4FF', dur: 16 },
    { f: 52, text: 'we leave in 5', x: 720, y: 440, size: 70, rot: 4, color: '#7CC4FF', dur: 12 },
    { f: LATER, text: '1 HOUR LATER', x: 540, y: 1250, size: 130, rot: -3, color: '#FFD3E8', dur: 16 },
    { f: 72, text: "it's been an HOUR", x: 380, y: 400, size: 66, rot: -3, color: '#7CC4FF', dur: 14 },
    { f: 79, text: 'TIME CRUNCH BRO', x: 650, y: 520, size: 76, rot: 4, color: '#7CC4FF', dur: 12 },
    { f: 85, text: '??????', x: 360, y: 640, size: 90, rot: -5, color: '#7CC4FF', dur: 8 },
    { f: FOUND + 2, text: 'FOUND IT!', x: 540, y: 560, size: 150, rot: -5, color: '#FFD060', dur: 22 },
  ],
  shorts: true,
  cardLift: 0.12,
  card: { kind: 'ribbon', title: 'THE LIQUOR RUN', start: CARD, pts: '1', unit: 'HOUR', caption: 'GAURAV IS IN LAST', color: PURPLE, dark: '#5E2A8A', light: '#F0D4FA' },
  fx: fxHits([[FOUND, 0.3]], { bloom: 0.75 }),
};
