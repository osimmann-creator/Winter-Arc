import React, { useMemo } from 'react';
import * as THREE from 'three';
import { RigView } from '../blender/rig';
import { E, clamp, rng, seg } from '../kit/math';
import { v } from '../kit/moves';
import { BodySpec, EXPR, faceTimeline, makeRemap } from '../kit/rig';
import { CastView, ClipDef, Shot } from '../kit/stage';
import { ARM, Ball, Box, Cyl, Sign, bodyOf, camDef, fxHits, mat, reach, signTex, sitAt } from './kit';
import { Halo, blot, glow, grain, once, paint, picture, surface } from './look';
import { Plane } from './finalcall';

// joke-worthit-3d · #worthit. Golden afternoon outside Flex Burger, our own
// burger stand. Osim sits at a checked table with a giant burger, eyes shut,
// chewing in bliss (2-36, MMM! 8, hearts 6/13/20). Behind him a plane climbs
// across the sky, trailing white (26-100): his flight. He turns and looks up
// at it (40), turns back to us and shrugs (68), and takes another huge bite:
// CHOMP! (88), crumbs everywhere. Card at 120.

const MMM = 8;
const PLANE0 = 26;
const PLANE1 = 100;
const LOOK = 40;
const SHRUG = 68;
const BITE = 86;
const CHOMP = 88;
const CARD = 120;

Object.assign(EXPR, {
  bliss: { lid: 1, lidLow: 0.45, lidTilt: -0.12, browY: 0.024, browAng: -0.22, mouth: 'smile', mouthScale: 1.05, blush: 0.9 },
  chew: { lid: 1, lidLow: 0.45, lidTilt: -0.12, browY: 0.02, browAng: -0.2, mouth: 'o', mouthScale: 0.7, blush: 0.9 },
});

// ---------------------------------------------------------------- the table and the seat
const SEAT = v(0, 0.46, -0.12);
const TABLE = v(0, 0.74, 0.5);
const B_BITE = v(0.0, 1.1, 0.2);
const B_LOW = v(0.0, 0.93, 0.34);
/** the size of the burger in his hands */
const BS = 0.68;

/** the plane: right to left across the sky, climbing a little */
const planeAt = (f: number) => {
  const u = seg(f, PLANE0, PLANE1);
  return v(-22 + 40 * u, 21 + 3 * u, -60);
};
/** the burger in his hands */
const burgerAt = (t: number) => {
  const down = E.sine(seg(t, 36, 43));
  const up = E.in(seg(t, 80, BITE + 1));
  const p = B_BITE.clone().lerp(B_LOW, down * (1 - up));
  const chew = t < 36 ? 0.008 * Math.sin(((t - 2) / 7) * Math.PI * 2) : t > 92 ? 0.008 * Math.sin(((t - 92) / 7) * Math.PI * 2) : 0;
  const shrug = Math.sin(Math.PI * seg(t, SHRUG - 2, SHRUG + 12));
  p.y += chew + 0.05 * shrug;
  const lunge = t >= BITE - 1 ? Math.sin(Math.PI * seg(t, BITE - 1, CHOMP + 3)) : 0;
  p.z -= 0.04 * lunge;
  return { p, tilt: -0.3 - 0.15 * (1 - down * (1 - up)) };
};
const osimFace = faceTimeline(
  [[0, 'bliss'], [5, 'chew'], [9, 'bliss'], [12, 'chew'], [16, 'bliss'], [19, 'chew'], [23, 'bliss'], [26, 'chew'], [30, 'bliss'], [LOOK - 1, 'wow'], [56, 'smile'], [SHRUG, 'cocky'], [BITE - 3, 'grin'], [CHOMP, 'grit'], [92, 'bliss'], [96, 'chew'], [100, 'bliss'], [103, 'chew'], [107, 'bliss']],
  { blinks: [] },
);
const osimBody = (t: number): BodySpec => {
  const s = sitAt(SEAT.x, SEAT.z, 0, SEAT.y, 0, 0.5, 0.15);
  // turning round to watch his plane go, then back to us
  const turn = E.sine(seg(t, LOOK, LOOK + 6)) * (1 - E.sine(seg(t, 62, 68)));
  const follow = seg(t, LOOK + 6, 62);
  const shrug = Math.sin(Math.PI * seg(t, SHRUG - 2, SHRUG + 14));
  const hop = Math.sin(Math.PI * seg(t, SHRUG, SHRUG + 6)) * 0.035;
  const chew = t < 36 || t > 92 ? 0.006 * Math.abs(Math.sin(((t - 2) / 7) * Math.PI)) : 0;
  const lunge = t >= BITE - 1 ? Math.sin(Math.PI * seg(t, BITE - 1, CHOMP + 3)) : 0;
  const pelvis = s.pelvis.clone().add(v(0, hop + chew, 0));
  const face = osimFace(t);
  if (turn > 0.01) face.gaze = [-0.3 * turn, 0.5 * turn];
  const b = bodyOf({
    pelvis,
    torso: [0.12 - 0.1 * turn + 0.12 * lunge, -0.5 * turn, 0],
    armL: ARM.forward,
    armR: ARM.forward,
    feet: s.feet,
    head: [0.08 - 0.62 * turn + 0.1 * lunge, -(1.05 - 0.35 * follow) * turn, 0.2 * shrug],
    face,
    shrug: 0.1 + 0.42 * shrug,
  });
  const bg = burgerAt(t);
  const side = new THREE.Vector3(BS * 0.138, -0.01, 0);
  reach(b, 'L', bg.p.clone().add(side), 1, 'grip');
  reach(b, 'R', bg.p.clone().sub(side).add(v(0, -0.02, 0)), 1, 'grip');
  return b;
};

// ---------------------------------------------------------------- surfaces
const tiles = () =>
  paint('wi-tiles', 1024, 1024, 81, (k, w, h, r) => {
    k.c.fillStyle = '#E9C08E';
    k.c.fillRect(0, 0, w, h);
    const n = 4;
    const sz = w / n;
    for (let i = 0; i < n; i++)
      for (let j = 0; j < n; j++) {
        const l = 0.9 + r() * 0.2;
        k.c.fillStyle = `rgb(${Math.round(226 * l)},${Math.round(178 * l)},${Math.round(124 * l)})`;
        k.c.fillRect(i * sz + 3, j * sz + 3, sz - 6, sz - 6);
        for (let q = 0; q < 6; q++) blot(k.c, w, h, i * sz + r() * sz, j * sz + r() * sz, 20 + r() * 60, r() < 0.5 ? '170,110,70' : '250,214,168', 0.12);
      }
    grain(k.c, w, h, r, 12);
    k.c.fillStyle = 'rgba(186,150,112,1)';
    k.b.fillStyle = '#4A4A4A';
    k.g.fillStyle = '#F0F0F0';
    for (let i = 0; i <= n; i++) {
      for (const c of [k.c, k.b, k.g]) {
        c.fillRect(i * sz - 3, 0, 6, h);
        c.fillRect(0, i * sz - 3, w, 6);
      }
    }
    k.g.globalAlpha = 1;
    grain(k.b, w, h, r, 18);
    grain(k.g, w, h, r, 30);
  });
const skyTex = () =>
  picture('wi-sky', 64, 512, (c, w, h) => {
    const g = c.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#4E96E0');
    g.addColorStop(0.3, '#86BFF0');
    g.addColorStop(0.47, '#D6ECFA');
    g.addColorStop(0.5, '#FFE6C4');
    g.addColorStop(0.53, '#F7D9B4');
    g.addColorStop(1, '#D8B892');
    c.fillStyle = g;
    c.fillRect(0, 0, w, h);
  });
const cloudTex = () =>
  picture('wi-cloud', 512, 256, (c, w, h, r) => {
    c.clearRect(0, 0, w, h);
    for (let i = 0; i < 26; i++) {
      const x = w * (0.18 + 0.64 * r());
      const y = h * (0.45 + 0.25 * r()) - Math.sin((x / w) * Math.PI) * h * 0.18;
      const rad = 30 + r() * 60;
      const g = c.createRadialGradient(x, y, 0, x, y, rad);
      const lit = 0.9 + 0.1 * r();
      g.addColorStop(0, `rgba(255,${Math.round(250 * lit)},${Math.round(244 * lit)},0.95)`);
      g.addColorStop(0.6, `rgba(250,240,232,0.6)`);
      g.addColorStop(1, 'rgba(240,232,228,0)');
      c.fillStyle = g;
      c.beginPath();
      c.arc(x, y, rad, 0, Math.PI * 2);
      c.fill();
    }
  });
const trailTex = () =>
  picture('wi-trail', 512, 32, (c, w, h) => {
    const g = c.createLinearGradient(0, 0, w, 0);
    g.addColorStop(0, 'rgba(255,255,255,0.95)');
    g.addColorStop(0.12, 'rgba(255,255,255,0.85)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    c.fillStyle = g;
    c.fillRect(0, 0, w, h);
    const v = c.createLinearGradient(0, 0, 0, h);
    v.addColorStop(0, 'rgba(0,0,0,1)');
    v.addColorStop(0.5, 'rgba(0,0,0,0)');
    v.addColorStop(1, 'rgba(0,0,0,1)');
    c.globalCompositeOperation = 'destination-out';
    c.fillStyle = v;
    c.fillRect(0, 0, w, h);
  });
const checkTex = () =>
  picture('wi-check', 512, 512, (c, w, h) => {
    const n = 8;
    const s = w / n;
    for (let i = 0; i < n; i++)
      for (let j = 0; j < n; j++) {
        c.fillStyle = (i + j) % 2 === 0 ? '#F08A7E' : i % 2 === 0 ? '#FFFFFF' : '#F7C2BA';
        c.fillRect(i * s, j * s, s, s);
      }
  });
const awningTex = () =>
  picture('wi-awning', 512, 128, (c, w, h) => {
    const n = 8;
    for (let i = 0; i < n; i++) {
      c.fillStyle = i % 2 === 0 ? '#E05A47' : '#FFF6EC';
      c.fillRect((i * w) / n, 0, w / n + 1, h);
    }
  });
const valanceTex = () =>
  picture('wi-valance', 1024, 96, (c, w, h) => {
    c.clearRect(0, 0, w, h);
    const n = 16;
    for (let i = 0; i < n; i++) {
      c.fillStyle = i % 2 === 0 ? '#E05A47' : '#FFF6EC';
      c.beginPath();
      c.moveTo((i * w) / n, 0);
      c.lineTo(((i + 1) * w) / n, 0);
      c.lineTo(((i + 1) * w) / n, h * 0.45);
      c.arc(((i + 0.5) * w) / n, h * 0.45, w / n / 2, 0, Math.PI);
      c.closePath();
      c.fill();
    }
  });
const frondTex = () =>
  picture('wi-frond', 128, 512, (c, w, h) => {
    c.clearRect(0, 0, w, h);
    c.strokeStyle = '#3E7A3A';
    c.lineWidth = 6;
    c.beginPath();
    c.moveTo(w / 2, 0);
    c.lineTo(w / 2, h);
    c.stroke();
    for (let y = 8; y < h; y += 14) {
      const len = (w / 2) * Math.sin((Math.PI * y) / h) * 0.95;
      for (const s of [-1, 1]) {
        c.strokeStyle = y % 28 ? '#45B87A' : '#3A9E66';
        c.lineWidth = 7;
        c.beginPath();
        c.moveTo(w / 2, y);
        c.lineTo(w / 2 + s * len, y + 26);
        c.stroke();
      }
    }
  });

// ---------------------------------------------------------------- the stand
const BurgerModel: React.FC<{ bitten?: boolean }> = ({ bitten }) => (
  <group>
    <Cyl p={[0, 0.02, 0]} r={0.13} r2={0.128} h={0.045} c="#E7A24B" o={{ r: 0.6 }} n={28} />
    <Cyl p={[0, 0.062, 0]} r={0.138} h={0.04} c="#6B3A22" o={{ r: 0.75 }} n={28} />
    <Box p={[0, 0.088, 0]} s={[0.25, 0.012, 0.25]} c="#FFC93C" r={0.004} rot={[0, 0.6, 0]} o={{ r: 0.4 }} />
    <Cyl p={[0, 0.1, 0]} r={0.145} h={0.014} c="#5DBB4A" o={{ r: 0.55 }} n={14} />
    <Cyl p={[0, 0.115, 0]} r={0.12} h={0.016} c="#E2483A" o={{ r: 0.45 }} n={24} />
    <mesh position={[0, 0.123, 0]} scale={[1, 0.62, 1]} material={mat('#E7A24B', { r: 0.55 })} castShadow>
      <sphereGeometry args={[0.132, 28, 14, 0, Math.PI * 2, 0, Math.PI / 2]} />
    </mesh>
    {Array.from({ length: 14 }, (_, i) => {
      const a = i * 2.4;
      const rr = 0.03 + 0.08 * ((i * 0.37) % 1);
      const y = 0.123 + 0.62 * Math.sqrt(Math.max(0, 0.132 ** 2 - rr * rr));
      return <Ball key={i} p={[Math.cos(a) * rr, y, Math.sin(a) * rr]} r={0.007} sy={0.55} c="#FFF4DA" shadow={false} />;
    })}
    {bitten && <Ball p={[0, 0.09, -0.13]} r={0.06} sy={1.1} c="#F2D39A" />}
  </group>
);
const PalmTree: React.FC<{ p: [number, number, number]; h?: number; lean?: number; seed?: number }> = ({ p, h = 5, lean = 0.3, seed = 2 }) => {
  const fr = useMemo(() => new THREE.MeshStandardMaterial({ map: frondTex(), alphaTest: 0.4, side: THREE.DoubleSide, roughness: 0.6 }), []);
  const r = rng(seed);
  const n = 12;
  const pts = Array.from({ length: n + 1 }, (_, i) => {
    const u = i / n;
    return v(Math.sin(u * 1.4) * lean * h * 0.35, u * h, 0);
  });
  const top = pts[n];
  const fronds = Array.from({ length: 9 }, (_, i) => ({ a: (i / 9) * Math.PI * 2 + r() * 0.3, droop: 0.3 + r() * 0.5, len: 1.6 + r() * 0.6 }));
  return (
    <group position={p}>
      {pts.slice(0, n).map((a, i) => {
        const b = pts[i + 1];
        const d = b.clone().sub(a);
        const q = new THREE.Quaternion().setFromUnitVectors(v(0, 1, 0), d.clone().normalize());
        const rad = 0.16 - 0.06 * (i / n);
        return (
          <mesh key={i} position={a.clone().add(b).multiplyScalar(0.5)} quaternion={q} material={mat(i % 2 ? '#A97848' : '#B88655', { r: 0.85 })} castShadow>
            <cylinderGeometry args={[rad * 0.92, rad * 1.06, d.length() * 1.02, 10]} />
          </mesh>
        );
      })}
      {fronds.map((f, i) => (
        <group key={i} position={top} rotation={[0, f.a, 0]}>
          <group rotation={[Math.PI / 2 - f.droop, 0, 0]}>
            <mesh position={[0, f.len / 2, 0]} material={fr} castShadow>
              <planeGeometry args={[0.6, f.len]} />
            </mesh>
          </group>
        </group>
      ))}
      <Ball p={[top.x, top.y - 0.15, top.z + 0.1]} r={0.1} c="#6B4A2A" />
      <Ball p={[top.x + 0.12, top.y - 0.18, top.z - 0.05]} r={0.1} c="#6B4A2A" />
    </group>
  );
};
const Stand: React.FC = () => {
  const aw = useMemo(() => new THREE.MeshStandardMaterial({ map: awningTex(), roughness: 0.75, side: THREE.DoubleSide }), []);
  const val = useMemo(() => new THREE.MeshStandardMaterial({ map: valanceTex(), transparent: true, alphaTest: 0.5, roughness: 0.75, side: THREE.DoubleSide }), []);
  const X = 2.3;
  const Z = -6.4;
  const W = 4.2;
  return (
    <group position={[X, 0, Z]} rotation={[0, -0.45, 0]}>
      {/* the walls and the kitchen inside */}
      <Box p={[0, 1.35, 0]} s={[W, 2.7, 2.2]} c="#FFF7EA" r={0.04} o={{ r: 0.8 }} />
      <Box p={[0, 0.25, 1.11]} s={[W + 0.04, 0.5, 0.04]} c="#7254DC" r={0.01} />
      <Box p={[0.3, 1.45, 1.06]} s={[2.6, 1.15, 0.2]} c="#2E2438" r={0.02} o={{ r: 0.9 }} />
      <mesh position={[0.3, 1.45, 1.17]} material={glow('#FFC27A', 0.55)}>
        <planeGeometry args={[2.5, 1.05]} />
      </mesh>
      <Box p={[0.3, 0.86, 1.2]} s={[2.8, 0.08, 0.36]} c="#E9DFC9" r={0.02} o={{ r: 0.5 }} />
      {/* a menu board inside, a glow on the counter */}
      <Sign p={[-0.45, 1.65, 1.19]} w={0.8} h={0.45} text="FLEX|COMBO" bg="#3A2E4A" fg="#FFD064" glow={0.7} depth={0} />
      <Sign p={[0.95, 1.65, 1.19]} w={0.7} h={0.45} text="FRIES" bg="#3A2E4A" fg="#FFFFFF" glow={0.5} depth={0} />
      <pointLight position={[0.3, 1.7, 1.6]} color="#FFB870" intensity={3} distance={4} decay={1.6} />
      <Sign p={[0.3, 2.25, 1.13]} w={1.6} h={0.28} text="ORDER HERE" bg="#3A2E4A" fg="#FFD064" depth={0.02} border={null} />
      {/* the striped awning with its scalloped edge */}
      <mesh position={[0, 2.62, 1.55]} rotation={[0.62, 0, 0]} material={aw} castShadow>
        <planeGeometry args={[W + 0.3, 1.1]} />
      </mesh>
      <mesh position={[0, 2.06, 1.98]} material={val} castShadow>
        <planeGeometry args={[W + 0.3, 0.3]} />
      </mesh>
      {/* the roof sign and the giant burger on it */}
      {[-1, 1].map((s) => (
        <Box key={s} p={[s * 1.05, 2.95, 0.5]} s={[0.08, 0.5, 0.08]} c="#3A2E4A" r={0.02} />
      ))}
      <Sign p={[0.0, 3.4, 0.55]} w={3.0} h={0.7} text="FLEX BURGER" bg="#7254DC" fg="#FFD064" glow={0.25} depth={0.12} />
      <group position={[-1.0, 3.75, 0.5]} scale={4.2}>
        <BurgerModel />
      </group>
    </group>
  );
};
const Chair: React.FC<{ p: [number, number, number]; yaw?: number }> = ({ p, yaw = 0 }) => (
  <group position={p} rotation={[0, yaw, 0]}>
    <Cyl p={[0, 0.45, 0]} r={0.21} h={0.03} c="#3E8ED8" o={{ r: 0.4, m: 0.4 }} n={24} />
    {[[1, 1], [1, -1], [-1, 1], [-1, -1]].map(([a, b]) => (
      <Cyl key={`${a}${b}`} p={[a * 0.13, 0.22, b * 0.13]} r={0.014} h={0.45} c="#B8C0CC" o={{ r: 0.3, m: 0.8 }} rot={[b * 0.08, 0, -a * 0.08]} />
    ))}
    <Box p={[0, 0.78, -0.2]} s={[0.4, 0.36, 0.03]} c="#3E8ED8" r={0.015} o={{ r: 0.4, m: 0.4 }} rot={[-0.15, 0, 0]} />
  </group>
);
const Table: React.FC<{ p: THREE.Vector3; cloth?: boolean; w?: number; d?: number }> = ({ p, cloth = true, w = 0.95, d = 0.7 }) => {
  const m = useMemo(() => {
    const t = checkTex().clone();
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(w * 2.4, d * 2.4);
    t.needsUpdate = true;
    return new THREE.MeshStandardMaterial({ map: t, roughness: 0.85 });
  }, [w, d]);
  return (
    <group position={[p.x, 0, p.z]}>
      {cloth ? (
        <mesh position={[0, p.y - 0.09, 0]} material={m} castShadow receiveShadow>
          <boxGeometry args={[w, 0.2, d]} />
        </mesh>
      ) : (
        <Box p={[0, p.y - 0.02, 0]} s={[w, 0.04, d]} c="#FFF6EC" r={0.01} />
      )}
      <Cyl p={[0, (p.y - 0.18) / 2, 0]} r={0.04} h={p.y - 0.18} c="#8C96A6" o={{ r: 0.3, m: 0.7 }} />
      <Cyl p={[0, 0.015, 0]} r={0.22} h={0.03} c="#8C96A6" o={{ r: 0.3, m: 0.7 }} />
    </group>
  );
};
const Umbrella: React.FC<{ p: [number, number, number] }> = ({ p }) => {
  const m = useMemo(() => {
    const t = awningTex().clone();
    t.wrapS = THREE.RepeatWrapping;
    t.repeat.set(1, 1);
    t.needsUpdate = true;
    return new THREE.MeshStandardMaterial({ map: t, roughness: 0.75, side: THREE.DoubleSide });
  }, []);
  return (
    <group position={p}>
      <Cyl p={[0, 1.1, 0]} r={0.022} h={2.2} c="#EDEFF3" o={{ r: 0.3, m: 0.5 }} />
      <mesh position={[0, 2.1, 0]} material={m} castShadow>
        <coneGeometry args={[1.25, 0.45, 16, 1, true]} />
      </mesh>
    </group>
  );
};
const Fries: React.FC<{ p: [number, number, number] }> = ({ p }) => (
  <group position={p} rotation={[0, -0.4, 0]}>
    <Box p={[0, 0.07, 0]} s={[0.12, 0.14, 0.08]} c="#E0263B" r={0.01} o={{ r: 0.5 }} />
    {Array.from({ length: 11 }, (_, i) => (
      <Box key={i} p={[-0.045 + (i % 4) * 0.03, 0.16 + (i % 3) * 0.012, -0.02 + (i % 3) * 0.02]} s={[0.014, 0.1, 0.014]} c="#F7C948" r={0.003} rot={[(i % 3) * 0.12 - 0.12, 0, (i % 4) * 0.1 - 0.15]} />
    ))}
  </group>
);
const Drink: React.FC<{ p: [number, number, number] }> = ({ p }) => (
  <group position={p}>
    <Cyl p={[0, 0.11, 0]} r={0.045} r2={0.06} h={0.22} c="#7254DC" o={{ r: 0.45 }} />
    <Cyl p={[0, 0.226, 0]} r={0.062} h={0.012} c="#FFFFFF" o={{ r: 0.4 }} />
    <Cyl p={[0.015, 0.3, 0]} r={0.007} h={0.16} c="#FF5A6E" rot={[0, 0, -0.2]} />
  </group>
);

// ---------------------------------------------------------------- the seafront behind the patio: a railing, the beach, the sea, the hills
const PROM_Z = -11;
const seaTex = () =>
  picture('wi-sea', 512, 512, (c, w, h, r) => {
    c.fillStyle = '#3E93C9';
    c.fillRect(0, 0, w, h);
    for (let i = 0; i < 900; i++) {
      const y = r() * h;
      const x = r() * w;
      const l = 10 + r() * 50;
      c.fillStyle = r() < 0.5 ? 'rgba(255,240,214,0.35)' : 'rgba(22,84,140,0.35)';
      c.fillRect(x, y, l, 1 + r() * 2);
    }
  });
const sandTex = () =>
  paint('wi-sand', 512, 512, 23, (k, w, h, r) => {
    k.c.fillStyle = '#EED3A4';
    k.c.fillRect(0, 0, w, h);
    for (let q = 0; q < 40; q++) blot(k.c, w, h, r() * w, r() * h, 20 + r() * 60, r() < 0.5 ? '214,182,132' : '252,232,196', 0.2);
    grain(k.c, w, h, r, 14);
    k.b.fillStyle = '#808080';
    k.b.fillRect(0, 0, w, h);
    grain(k.b, w, h, r, 40);
    k.g.fillStyle = '#E8E8E8';
    k.g.fillRect(0, 0, w, h);
  });
const Seafront: React.FC<{ f: number }> = ({ f }) => {
  const sea = useMemo(() => {
    const t = seaTex().clone();
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(10, 6);
    t.needsUpdate = true;
    return new THREE.MeshStandardMaterial({ map: t, roughness: 0.12, metalness: 0.25 });
  }, []);
  sea.map!.offset.set(f * 0.0006, f * 0.0012);
  const sand = surface('wi-sandMat', sandTex(), { bumpScale: 0.4 });
  const posts = Array.from({ length: 41 }, (_, i) => -20 + i);
  const SY = -0.9;
  return (
    <group>
      {/* the sea wall and the white balustrade along the edge of the patio */}
      <Box p={[0, -0.45, PROM_Z - 0.15]} s={[60, 0.9, 0.3]} c="#E6D6BC" r={0.02} o={{ r: 0.85 }} />
      <Box p={[0, 0.06, PROM_Z + 0.05]} s={[60, 0.12, 0.34]} c="#F4ECDE" r={0.03} o={{ r: 0.7 }} />
      <Box p={[0, 0.9, PROM_Z + 0.05]} s={[60, 0.08, 0.22]} c="#FFF8EC" r={0.03} o={{ r: 0.6 }} />
      {posts.map((x) => (
        <Cyl key={x} p={[x, 0.48, PROM_Z + 0.05]} r={0.05} r2={0.075} h={0.76} c="#FFF6E8" o={{ r: 0.65 }} n={10} />
      ))}
      {/* the beach, a few umbrellas on it, and the sea out to the horizon */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, SY, PROM_Z - 6]} receiveShadow material={sand}>
        <planeGeometry args={[80, 12]} />
      </mesh>
      {[[-7, -14, '#E05A47'], [-2.5, -15.5, '#3E8ED8'], [3.5, -14.5, '#FFC93C'], [9, -15.8, '#E05A47']].map(([x, z, c], i) => (
        <group key={i} position={[x as number, SY, z as number]} rotation={[0.08 * (i % 2 ? 1 : -1), 0, 0.06]}>
          <Cyl p={[0, 0.9, 0]} r={0.025} h={1.8} c="#F2F2F2" />
          <mesh position={[0, 1.8, 0]} material={mat(c as string, { r: 0.7, side: THREE.DoubleSide })} castShadow>
            <coneGeometry args={[1.0, 0.35, 12, 1, true]} />
          </mesh>
          <Box p={[0.9, 0.04, 0.4]} s={[0.7, 0.04, 1.5]} c={i % 2 ? '#FFFFFF' : '#7CF2B0'} r={0.01} />
        </group>
      ))}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, SY - 0.05, -48]} material={sea}>
        <planeGeometry args={[160, 52]} />
      </mesh>
      {/* the surf line */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, SY - 0.03, PROM_Z - 11.6]} material={glow('#FFFFFF', 0.25)}>
        <planeGeometry args={[80, 0.5]} />
      </mesh>
      {/* green hills on the far side of the bay, hazy with distance */}
      {[[-34, -62, 26, 9, '#7FA89A'], [-10, -66, 30, 6, '#8DB3AA'], [22, -63, 34, 11, '#789F93'], [46, -60, 22, 7, '#86AEA3']].map(([x, z, sx, sy, c], i) => (
        <mesh key={i} position={[x as number, SY - 1, z as number]} scale={[sx as number, sy as number, 6]} material={mat(c as string, { r: 0.95 })}>
          <sphereGeometry args={[1, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2]} />
        </mesh>
      ))}
      {/* a sailboat out in the bay */}
      <group position={[-9 + f * 0.01, SY, -38]}>
        <Box p={[0, 0.2, 0]} s={[2.2, 0.4, 0.7]} c="#FFFFFF" r={0.1} />
        <mesh position={[0.1, 1.9, 0]} material={mat('#FFFDF6', { r: 0.6, side: THREE.DoubleSide })}>
          <shapeGeometry args={[new THREE.Shape([new THREE.Vector2(0, 0), new THREE.Vector2(1.1, 0), new THREE.Vector2(0, 2.8)].map((p) => p.clone().sub(new THREE.Vector2(0, 1.4))))]} />
        </mesh>
      </group>
    </group>
  );
};

// ---------------------------------------------------------------- the set
const Set: React.FC<{ f: number }> = ({ f }) => {
  const tl = tiles();
  const patio = surface('wi-patio', tl, { bumpScale: 0.6 });
  const sky = once('wi-skyMat', () => new THREE.MeshBasicMaterial({ map: skyTex(), side: THREE.BackSide, fog: false, depthWrite: false }));
  const cloud = once('wi-cloudMat', () => new THREE.MeshBasicMaterial({ map: cloudTex(), transparent: true, depthWrite: false, fog: false }));
  const trail = once('wi-trailMat', () => new THREE.MeshBasicMaterial({ map: trailTex(), transparent: true, depthWrite: false, fog: false, side: THREE.DoubleSide, color: new THREE.Color(1.1, 1.1, 1.12) }));
  const pl = planeAt(f);
  const flying = f >= PLANE0 - 1 && f <= PLANE1 + 8;
  const trailLen = clamp(pl.x + 22 + 6, 0, 50);
  trail.opacity = 0.9 * (1 - seg(f, PLANE1, PLANE1 + 20));
  const target = useMemo(() => {
    const o = new THREE.Object3D();
    o.position.set(0, 0.6, -1);
    return o;
  }, []);
  return (
    <>
      <color attach="background" args={['#BFE0F7']} />
      <fog attach="fog" args={['#F3DCC0', 30, 170]} />
      <mesh material={sky} renderOrder={-10}>
        <sphereGeometry args={[68, 32, 24]} />
      </mesh>
      {/* clouds drifting */}
      {[
        [-12 - f * 0.02, 12, -58, 24],
        [16 + f * 0.015, 9, -62, 22],
        [2 - f * 0.012, 37, -60, 30],
      ].map(([x, y, z, s], i) => (
        <mesh key={i} position={[x, y, z]} scale={[s, s / 2, 1]} material={cloud} renderOrder={-9}>
          <planeGeometry />
        </mesh>
      ))}
      {/* the sun, low on the left */}
      <Halo p={[-40, 14, 28]} s={36} c="#FFD9A0" i={0.6} id="wi-sun" />
      {/* his flight, and its trail */}
      {flying && (
        <>
          <group position={pl} rotation={[0, 0, 0.06]} scale={0.5}>
            <Plane p={[0, 0, 0]} />
          </group>
          {trailLen > 0.5 &&
            [-1, 1].map((s) => (
              <mesh key={s} position={[pl.x - 5.6 - trailLen / 2, pl.y - 0.45, pl.z + s * 2.1]} rotation={[0, 0, Math.PI]} scale={[trailLen, 0.6, 1]} material={trail} renderOrder={-8}>
                <planeGeometry />
              </mesh>
            ))}
        </>
      )}
      {/* ---- light: a low golden sun from the front left, a warm rim behind, sky fill */}
      <primitive object={target} />
      <directionalLight position={[-6, 5.2, 7]} target={target} color="#FFC98A" intensity={3.1} castShadow shadow-mapSize={[4096, 4096]} shadow-bias={-0.0004} shadow-normalBias={0.03} shadow-radius={3}>
        <orthographicCamera attach="shadow-camera" args={[-8, 8, 8, -8, 1, 40]} />
      </directionalLight>
      <directionalLight position={[5, 4, -7]} color="#FFE2B0" intensity={1.4} />
      <hemisphereLight args={['#9CCBF5', '#C98F5E', 1.0]} />
      {/* ---- the patio, the stand, palms */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, PROM_Z / 2 + 7]} receiveShadow material={patio} geometry={useMemo(() => {
        const D = 14 - PROM_Z;
        const g = new THREE.PlaneGeometry(60, D);
        const uv = g.attributes.uv;
        for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 60 / 2.4, uv.getY(i) * D / 2.4);
        return g;
      }, [])} />
      <Seafront f={f} />
      <Stand />
      <PalmTree p={[-1.5, 0, -4.2]} h={5.6} lean={-0.35} seed={3} />
      <PalmTree p={[5.2, 0, -10]} h={6.2} lean={0.3} seed={7} />
      <PalmTree p={[-6, 0, -9]} h={6.8} lean={0.2} seed={9} />
      <Cyl p={[-1.5, 0.2, -4.2]} r={0.5} h={0.4} c="#D9B48A" o={{ r: 0.8 }} />
      {/* his table, chair and lunch */}
      <Chair p={[SEAT.x, 0, SEAT.z - 0.02]} />
      <Table p={TABLE} />
      <Fries p={[-0.3, TABLE.y + 0.01, 0.55]} />
      <Drink p={[0.32, TABLE.y + 0.01, 0.52]} />
      <Box p={[0.05, TABLE.y + 0.006, 0.62]} s={[0.22, 0.012, 0.16]} c="#FFFFFF" r={0.004} />
      {/* another table under an umbrella */}
      <Table p={v(1.7, 0.74, -2.8)} cloth={false} w={0.8} d={0.8} />
      <Chair p={[2.15, 0, -2.8]} yaw={-Math.PI / 2} />
      <Chair p={[1.25, 0, -2.8]} yaw={Math.PI / 2} />
      <Umbrella p={[1.7, 0, -2.8]} />
    </>
  );
};

// ---------------------------------------------------------------- props: the burger, the hearts, the crumbs
const heartGeo = () => {
  const s = new THREE.Shape();
  s.moveTo(0, -0.5);
  s.bezierCurveTo(-0.9, 0.1, -0.7, 0.9, 0, 0.45);
  s.bezierCurveTo(0.7, 0.9, 0.9, 0.1, 0, -0.5);
  return new THREE.ExtrudeGeometry(s, { depth: 0.2, bevelEnabled: true, bevelSize: 0.08, bevelThickness: 0.08, bevelSegments: 3, curveSegments: 16 });
};
const HEARTS: [number, number, number, number][] = [
  [6, -0.34, 1.42, 0.25],
  [13, -0.08, 1.78, 0.1],
  [20, -0.55, 1.7, 0.1],
];
type Props = { f: number };
const WorthProps: React.FC<{ shot: Shot; props: Props; rig?: RigView; cast?: CastView[] }> = ({ props: { f } }) => {
  const g = useMemo(heartGeo, []);
  const hm = useMemo(() => new THREE.MeshStandardMaterial({ color: '#EE5982', emissive: '#EE5982', emissiveIntensity: 0.35, roughness: 0.35 }), []);
  const crumbs = useMemo(() => {
    const r = rng(5);
    return Array.from({ length: 12 }, () => ({ vx: (r() - 0.5) * 0.05, vy: 0.03 + r() * 0.03, vz: 0.02 + r() * 0.03, spin: r() * 0.6, s: 0.014 + r() * 0.012, c: r() < 0.6 ? '#E7A24B' : '#5DBB4A' }));
  }, []);
  const b = burgerAt(f);
  return (
    <>
      <group position={b.p.clone().add(v(0, -0.08 * BS, 0))} rotation={[b.tilt, 0, 0]} scale={BS}>
        <BurgerModel bitten={f >= CHOMP} />
      </group>
      {HEARTS.map(([f0, x, y, z], i) => {
        const a = f - f0;
        if (a < 0 || a > 28) return null;
        const pop = a < 10 ? 0.3 + 0.7 * (1 + 3 * (a / 10 - 1) ** 3 + 2 * (a / 10 - 1) ** 2) : 1 - E.in(seg(a, 16, 28)) * 0.6;
        const rise = 0.06 * E.out(seg(a, 0, 10)) + 0.2 * E.in(seg(a, 16, 28));
        const sc = 0.13 * pop;
        return (
          <mesh key={i} geometry={g} material={hm} position={[x, y + rise, z]} rotation={[0, 0.15 * Math.sin(a * 0.3 + i), (i - 1) * 0.2]} scale={[sc, sc, sc]}>
          </mesh>
        );
      })}
      {f >= CHOMP &&
        f < CHOMP + 26 &&
        crumbs.map((c, i) => {
          const a = f - CHOMP - (i % 3);
          if (a < 0) return null;
          const p = B_BITE.clone().add(v(c.vx * a, c.vy * a - 0.0028 * a * a, 0.05 + c.vz * a));
          if (p.y < TABLE.y + 0.01) p.y = TABLE.y + 0.01;
          return <Box key={i} p={[p.x, p.y, p.z]} s={[c.s, c.s * 0.7, c.s]} c={c.c} r={0.003} rot={[a * c.spin, a * c.spin * 0.7, 0]} />;
        })}
    </>
  );
};

void signTex;
export const worthit: ClipDef<Props> = {
  id: 'joke-worthit-3d',
  set: 'custom',
  Set,
  envAt: [0, 1.2, 1.2],
  remap: makeRemap(),
  character: 'blender',
  cast: [],
  camera: camDef(
    {
      az: [[0, 7], [165, 3]],
      y: [[0, 1.15], [165, 1.15]],
      dist: [[0, 4.4], [165, 3.9]],
      ty: [[0, 1.7], [165, 1.62]],
      tx: [[0, 0.05], [165, 0.0]],
      tz: [[0, -0.6], [165, -0.4]],
      fov: [[0, 45], [165, 44]],
    },
    [[CHOMP, 0.55]],
  ),
  state: ({ t }: Shot) => ({ body: osimBody(t), props: { f: t } }),
  Props: WorthProps,
  words: [
    { f: MMM, text: 'MMM!', x: 770, y: 1200, size: 130, rot: 6, color: '#FFD064', dur: 28 },
    { f: CHOMP, text: 'CHOMP!', x: 760, y: 1240, size: 140, rot: -6, color: '#FFD064' },
  ],
  shorts: true,
  cardLift: 0.12,
  card: { kind: 'ribbon', title: '#WORTHIT', start: CARD, pts: '1', unit: 'BURGER', caption: 'MISSED THE FLIGHT. NO REGRETS.', color: '#E07B39', dark: '#9C4A1C', light: '#FFE2C2' },
  fx: fxHits([[CHOMP, 0.5]], { bloom: 0.5, exp: 0.95 }),
};
