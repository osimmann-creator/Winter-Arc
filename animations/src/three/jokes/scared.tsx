import React, { useMemo } from 'react';
import * as THREE from 'three';
import { RigView } from '../blender/rig';
import { E, Key, keys, noise1, seg } from '../kit/math';
import { V3, armTrack, v } from '../kit/moves';
import { faceTimeline, lookAt, makeRemap } from '../kit/rig';
import { ClipDef, Shot } from '../kit/stage';
import { ARM, Box, Sign, bodyOf, camDef, fxHits, mat, pelvisY, reach, stance } from './kit';
import { FONTS, Halo, Slab, damask, geo, glow, linen, mbox, metric, once, panelling, picture, plain, planks, surface } from './look';

// joke-scared-3d · Scared of Girls. Date night for one: he is idly on his
// phone at a candlelit table when it buzzes (18): "hey :)". He freezes (26),
// screams (32, AAAAH!) and dives behind the tablecloth (46), where only his
// eyes peek over the edge, trembling (SHOOK at 82). Card at 122.

const BUZZ = 18;
const FREEZE = 26;
const SCREAM = 32;
const HIDE = 46;
const CARD = 122;
const TABLE_Z = 0.62;
const TOP = 0.76;

const armR = armTrack([[0, ARM.phone], [SCREAM - 2, ARM.panic, 3]]);
const armL = armTrack([[0, ARM.hang], [SCREAM - 1, ARM.panic, 3]]);
const face = faceTimeline([[0, 'breath'], [BUZZ, 'wow'], [FREEZE, 'pop'], [SCREAM - 1, 'pop'], [SCREAM, 'panic'], [HIDE, 'panic'], [60, 'wince'], [70, 'panic'], [96, 'wince'], [108, 'panic']], { blinks: [10, 64, 88] });
const crouch: Key[] = [[0, 1.02], [HIDE - 1, 1.02], [HIDE + 5, 0.3, E.in], [HIDE + 8, 0.35], [HIDE + 11, 0.32]];
const tremble = (t: number) => (t > HIDE + 8 ? noise1(t * 2.2, 7) * 0.012 : 0);

const body = (t: number, camAz: number) => {
  const down = seg(t, HIDE, HIDE + 6);
  const jump = Math.sin(Math.PI * seg(t, SCREAM - 1, SCREAM + 7)) * 0.05;
  const frozen = t >= FREEZE && t < SCREAM ? FREEZE : t;
  const pelvis = v(tremble(t), pelvisY(keys(crouch, t) + jump), -0.05 - 0.12 * seg(t, SCREAM, SCREAM + 6) * (1 - down) - 0.2 * down);
  const la = lookAt(camAz, 1);
  const fc = face(t);
  fc.gaze = t < SCREAM ? [0, -0.35] : la.gaze;
  const b = bodyOf({
    pelvis,
    torso: [0.08 + 0.72 * down - 0.12 * seg(t, SCREAM, SCREAM + 4) * (1 - down), 0.02 * Math.sin(frozen * 0.2), 0],
    armL: armL(t),
    armR: armR(t),
    feet: stance(0, -0.05, 0, 0.2),
    head: [(t < SCREAM ? 0.42 : -0.08) - 0.78 * down + tremble(t) * 4, tremble(t) * 6, 0],
    face: fc,
    shrug: 0.1 + 0.5 * seg(t, SCREAM - 1, SCREAM + 2),
  });
  // behind the table, fingers on its edge
  if (down > 0) {
    reach(b, 'L', v(0.24, TOP + 0.03, TABLE_Z - 0.4), down, 'open');
    reach(b, 'R', v(-0.24, TOP + 0.03, TABLE_Z - 0.4), down, 'open');
  }
  return b;
};

type Props = { f: number };
const ScaredProps: React.FC<{ shot: Shot; props: Props; rig?: RigView }> = ({ shot, props: { f }, rig }) => {
  const hand = rig?.sockets.R;
  const buzz = f >= BUZZ && f < FREEZE;
  const shake = buzz ? Math.sin(f * 3.1) * 0.006 : 0;
  // the phone flies out of his hand when he screams and lands on the table
  const start = rig?.samples.get(SCREAM)?.R ?? hand;
  const fly = seg(f, SCREAM, SCREAM + 12);
  const phonePos = f < SCREAM ? hand?.pos.clone().add(v(shake, 0, 0)) : start ? mixArc(start.pos, v(0.2, TOP + 0.01, TABLE_Z - 0.1), fly, 0.5) : null;
  const pop = f >= BUZZ ? Math.min(1.12, 1 - Math.exp(-(f - BUZZ) / 2.5) * Math.cos((f - BUZZ) * 0.9)) : 0;
  const toCam = Math.atan2(shot.cam.pos.x, shot.cam.pos.z);
  const bubbleAt = (rig?.head?.pos ?? hand?.pos.clone().add(v(0, 0.5, 0)) ?? v(0, 1.7, 0)).clone().add(v(0.02, 0.5, 0.08));
  return (
    <>
      {/* the screen lights his face pink while it buzzes */}
      <pointLight position={phonePos ? phonePos.clone().add(v(0, 0.08, 0.12)) : [0, -5, 0]} color="#FF6FB4" intensity={phonePos ? (buzz ? 1.4 + 0.5 * Math.sin(f * 1.7) : f < SCREAM ? 0.3 : 0.12) : 0} distance={1.6} decay={2} />
      {phonePos && (
        <group position={phonePos} quaternion={f < SCREAM && hand ? hand.q : undefined} rotation={f >= SCREAM ? [fly < 1 ? fly * 9 : -Math.PI / 2, 0.5, 0] : undefined}>
          <Box s={[0.075, 0.15, 0.014]} c="#1E1C24" r={0.008} />
          <mesh position={[0, 0, 0.0075]} material={mat('#FFB8D8', { e: '#FF8AC0', ei: buzz ? 2.4 : 0.8 })}>
            <planeGeometry args={[0.064, 0.13]} />
          </mesh>
        </group>
      )}
      {pop > 0 && f < SCREAM + 3 && (
        <group position={bubbleAt} rotation={[0, toCam, 0]} scale={Math.max(0.0001, pop * (1 - seg(f, SCREAM, SCREAM + 3)))}>
          <Sign w={0.46} h={0.22} text="hey :)" bg="#FFFFFF" fg="#EE5982" glow={0.5} radius={60} depth={0.02} />
          <Sign p={[0, 0.16, 0.01]} w={0.38} h={0.07} text="NEW MESSAGE" bg="#EE5982" fg="#FFFFFF" radius={30} depth={0} />
        </group>
      )}
    </>
  );
};
/** a lob from a to b (k 0-1) with an arc of height h */
const mixArc = (a: THREE.Vector3, b: THREE.Vector3, k: number, h: number) => a.clone().lerp(b, E.sine(k)).add(v(0, Math.sin(Math.PI * k) * h, 0));

// ---------------------------------------------------------------- the set: a candlelit table for two, one chair empty
const WALL_Z = -1.5;
const WIN = { x0: -1.0, x1: 0.08, y0: 1.08, y1: 2.62 };
const CANDLES = [-0.42, 0.42];
const CANDLE_Z = TABLE_Z - 0.14;
const FLAME_Y = TOP + 0.43;

const lathe = (key: string, pts: [number, number][], n = 32) => geo(`lathe|${key}`, () => new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), n));
/** A tablecloth over a w x d top at height `top`: the top, and a skirt that falls to the floor in soft folds. */
const clothGeo = (w: number, d: number, top: number, tile: number) =>
  geo(`cloth|${w}|${d}|${top}`, () => {
    const rc = 0.05;
    const hw = w / 2;
    const hd = d / 2;
    const ex = w - 2 * rc;
    const ez = d - 2 * rc;
    const arc = (Math.PI * rc) / 2;
    const L = 2 * ex + 2 * ez + 4 * arc;
    const at = (s: number) => {
      // front edge first (towards +z, the camera), then round anticlockwise seen from above
      let u = ((s % L) + L) % L;
      const corner = (cx: number, cz: number, a0: number) => (k: number) => {
        const a = a0 - (k / arc) * (Math.PI / 2);
        return { x: cx + Math.cos(a) * rc, z: cz + Math.sin(a) * rc, nx: Math.cos(a), nz: Math.sin(a) };
      };
      const parts: [number, (k: number) => { x: number; z: number; nx: number; nz: number }][] = [
        [ex, (k) => ({ x: -hw + rc + k, z: hd, nx: 0, nz: 1 })],
        [arc, corner(hw - rc, hd - rc, Math.PI / 2)],
        [ez, (k) => ({ x: hw, z: hd - rc - k, nx: 1, nz: 0 })],
        [arc, corner(hw - rc, -hd + rc, 0)],
        [ex, (k) => ({ x: hw - rc - k, z: -hd, nx: 0, nz: -1 })],
        [arc, corner(-hw + rc, -hd + rc, -Math.PI / 2)],
        [ez, (k) => ({ x: -hw, z: -hd + rc + k, nx: -1, nz: 0 })],
        [arc, corner(-hw + rc, hd - rc, -Math.PI)],
      ];
      for (const [len, fn] of parts) {
        if (u <= len) return fn(u);
        u -= len;
      }
      return parts[0][1](0);
    };
    const N = 260;
    const rows = 16;
    const pos: number[] = [];
    const uv: number[] = [];
    const idx: number[] = [];
    for (let j = 0; j <= rows; j++) {
      const hang = j / rows;
      const y = top - (top - 0.02) * hang;
      for (let i = 0; i <= N; i++) {
        const s = (i / N) * L;
        const p = at(s);
        const fold = (0.036 * Math.sin((s * 2 * Math.PI) / 0.21) + 0.012 * Math.sin((s * 2 * Math.PI) / 0.083 + 1.3)) * Math.pow(hang, 0.9);
        const out = 0.004 + fold + 0.035 * hang * hang + 0.008 * Math.sin(hang * Math.PI);
        pos.push(p.x + p.nx * out, y, p.z + p.nz * out);
        uv.push(s / tile, y / tile);
      }
    }
    for (let j = 0; j < rows; j++)
      for (let i = 0; i < N; i++) {
        const a = j * (N + 1) + i;
        const b = a + N + 1;
        idx.push(a, b, a + 1, b, b + 1, a + 1);
      }
    const skirt = new THREE.BufferGeometry();
    skirt.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    skirt.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    skirt.setIndex(idx);
    skirt.computeVertexNormals();
    return skirt;
  });
/** Curtains: a panel of velvet in deep vertical folds. */
const drapeGeo = (w: number, h: number) =>
  geo(`drape|${w}|${h}`, () => {
    const g = new THREE.PlaneGeometry(w, h, 64, 4);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i);
      const yy = (p.getY(i) + h / 2) / h;
      p.setZ(i, 0.035 * Math.sin((x * 2 * Math.PI) / 0.13) * (0.7 + 0.3 * (1 - yy)) + 0.012 * Math.sin((x * 2 * Math.PI) / 0.05));
    }
    g.computeVertexNormals();
    return g;
  });

const cityView = () =>
  picture('cityNight', 512, 768, (c, w, h, r) => {
    const sky = c.createLinearGradient(0, 0, 0, h);
    sky.addColorStop(0, '#070A22');
    sky.addColorStop(0.55, '#16204E');
    sky.addColorStop(0.8, '#2A2E66');
    sky.addColorStop(1, '#3B3466');
    c.fillStyle = sky;
    c.fillRect(0, 0, w, h);
    for (let i = 0; i < 160; i++) {
      c.fillStyle = `rgba(255,255,255,${0.3 + r() * 0.6})`;
      c.fillRect(r() * w, r() * h * 0.5, 1.5, 1.5);
    }
    const moon = c.createRadialGradient(w * 0.72, h * 0.18, 4, w * 0.72, h * 0.18, 90);
    moon.addColorStop(0, 'rgba(255,248,230,1)');
    moon.addColorStop(0.25, 'rgba(255,240,210,0.9)');
    moon.addColorStop(0.3, 'rgba(200,210,255,0.25)');
    moon.addColorStop(1, 'rgba(120,140,255,0)');
    c.fillStyle = moon;
    c.fillRect(0, 0, w, h);
    // three layers of towers, nearer ones darker and bigger
    for (const [base, top, dark, lit] of [[0.62, 0.38, '#1B1E44', 0.25], [0.72, 0.46, '#11132E', 0.35], [0.86, 0.56, '#0A0B1C', 0.5]] as [number, number, string, number][]) {
      let x = -20;
      while (x < w) {
        const bw = 40 + r() * 70;
        const bt = h * (top + r() * (base - top));
        c.fillStyle = dark;
        c.fillRect(x, bt, bw, h - bt);
        for (let wy = bt + 8; wy < h - 6; wy += 11)
          for (let wx = x + 5; wx < x + bw - 6; wx += 9)
            if (r() < lit * 0.5) {
              c.fillStyle = r() < 0.8 ? `rgba(255,${190 + r() * 50},${110 + r() * 60},${0.6 + r() * 0.4})` : 'rgba(170,210,255,0.8)';
              c.fillRect(wx, wy, 4, 5);
            }
        x += bw + 2;
      }
    }
    // out-of-focus lights below
    for (let i = 0; i < 40; i++) {
      const x = r() * w;
      const y = h * (0.82 + r() * 0.18);
      const rad = 6 + r() * 16;
      const g = c.createRadialGradient(x, y, 0, x, y, rad);
      const col = r() < 0.7 ? '255,190,110' : '255,120,150';
      g.addColorStop(0, `rgba(${col},0.7)`);
      g.addColorStop(0.7, `rgba(${col},0.35)`);
      g.addColorStop(1, `rgba(${col},0)`);
      c.fillStyle = g;
      c.fillRect(x - rad, y - rad, rad * 2, rad * 2);
    }
  });
const calendar = () =>
  picture('calendar0', 512, 704, (c, w, h) => {
    c.fillStyle = '#FBF6EC';
    c.fillRect(0, 0, w, h);
    c.fillStyle = '#B8233A';
    c.fillRect(0, 0, w, 150);
    c.font = `96px ${FONTS.title}`;
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillStyle = '#FFF4E8';
    c.fillText('30 DAYS', w / 2, 82);
    const gx = 40;
    const gy = 180;
    const cw = (w - 80) / 6;
    const ch = 62;
    c.font = `28px ${FONTS.title}`;
    for (let d = 0; d < 30; d++) {
      const x = gx + (d % 6) * cw;
      const y = gy + Math.floor(d / 6) * ch;
      c.strokeStyle = '#C9BCA8';
      c.lineWidth = 2;
      c.strokeRect(x, y, cw, ch);
      c.fillStyle = '#6A5A4A';
      c.textAlign = 'left';
      c.fillText(String(d + 1), x + 6, y + 18);
      c.strokeStyle = '#D9283A';
      c.lineWidth = 6;
      c.lineCap = 'round';
      c.beginPath();
      c.moveTo(x + 18, y + 16);
      c.lineTo(x + cw - 14, y + ch - 10);
      c.moveTo(x + cw - 14, y + 16);
      c.lineTo(x + 18, y + ch - 10);
      c.stroke();
    }
    c.textAlign = 'center';
    c.font = `104px ${FONTS.title}`;
    c.fillStyle = '#D9283A';
    c.fillText('0 DATES', w / 2, h - 78);
  });

/** A taper candle in a brass stick; the flame flickers and, at the scream, bows away and gutters. */
const Candle: React.FC<{ x: number; f: number; k: number }> = ({ x, f, k }) => {
  const brass = plain('#C9A04A', { metalness: 1, roughness: 0.28 });
  const wax = plain('#F4ECDC', { roughness: 0.55, emissive: '#FFB070', emissiveIntensity: 0.12 });
  const blow = E.out(seg(f, SCREAM, SCREAM + 3)) * (1 - seg(f, SCREAM + 3, SCREAM + 22));
  const flick = 1 + 0.08 * noise1(f * 0.8 + k * 9, 3) + 0.05 * noise1(f * 2.1 + k * 4, 4);
  const s = flick * (1 - 0.45 * blow);
  return (
    <group position={[x, TOP, CANDLE_Z]}>
      <mesh geometry={lathe('stick', [[0, 0], [0.048, 0], [0.05, 0.008], [0.032, 0.022], [0.013, 0.034], [0.011, 0.1], [0.021, 0.11], [0.011, 0.12], [0.01, 0.18], [0.024, 0.19], [0.027, 0.205], [0.015, 0.21], [0, 0.21]])} material={brass} castShadow receiveShadow />
      <mesh position={[0, 0.31, 0]} geometry={geo('taper', () => new THREE.CylinderGeometry(0.0105, 0.0125, 0.2, 18))} material={wax} castShadow />
      <mesh position={[0, 0.413, 0]} geometry={geo('wick', () => new THREE.CylinderGeometry(0.0012, 0.0012, 0.012, 6))} material={plain('#1A1410')} />
      <group position={[0, 0.418, 0]} rotation={[blow * 1.1 + 0.05 * noise1(f * 1.3 + k, 5), 0, 0.06 * noise1(f * 1.1 + k * 3, 6)]} scale={[s, s * (1 + 0.15 * noise1(f * 1.7 + k, 7)), s]}>
        <mesh geometry={lathe('flame', [[0, 0], [0.006, 0.004], [0.0095, 0.013], [0.0085, 0.026], [0.005, 0.038], [0, 0.05]], 16)} material={glow('#FFB45A', 3.2)} />
        <mesh position={[0, 0.006, 0]} scale={[0.55, 0.55, 0.55]} geometry={lathe('flame', [[0, 0], [0.006, 0.004], [0.0095, 0.013], [0.0085, 0.026], [0.005, 0.038], [0, 0.05]], 16)} material={glow('#FFF0D0', 5)} />
      </group>
      <Halo p={[0, 0.44, 0]} s={0.16 * s} c="#FFB060" i={1.4} id={`candle${k}a`} />
      <Halo p={[0, 0.44, 0]} s={0.75 * s} c="#FF9040" i={0.22} id={`candle${k}b`} />
    </group>
  );
};
/** A rose: a bud of curled petals on a stem with two leaves. */
const Rose: React.FC<{ p: V3 }> = ({ p }) => {
  const petal = plain('#9E1028', { roughness: 0.55 });
  const leaf = plain('#2E5A2E', { roughness: 0.6 });
  const petals = useMemo(() => {
    const out: { r: [number, number, number]; s: number }[] = [];
    let a = 0;
    for (let i = 0; i < 13; i++) {
      a += 2.4;
      const ring = i / 13;
      out.push({ r: [0.25 + ring * 0.75, a, 0], s: 0.6 + ring * 0.55 });
    }
    return out;
  }, []);
  const pg = geo('petal', () => new THREE.SphereGeometry(0.03, 12, 8, 0, 1.6, 0.15, 1.5));
  return (
    <group position={p}>
      <mesh position={[0, -0.14, 0]} geometry={geo('stem', () => new THREE.CylinderGeometry(0.0035, 0.0045, 0.28, 8))} material={leaf} />
      {[[-1, -0.12], [1, -0.18]].map(([sd, y], i) => (
        <mesh key={i} position={[sd * 0.025, y, 0]} rotation={[0, 0, sd * -0.9]} scale={[1.4, 0.35, 0.8]} geometry={geo('leaf', () => new THREE.SphereGeometry(0.02, 10, 6))} material={leaf} castShadow />
      ))}
      <mesh scale={[0.9, 1.1, 0.9]} geometry={geo('bud', () => new THREE.SphereGeometry(0.018, 14, 10))} material={petal} castShadow />
      {petals.map((q, i) => (
        <group key={i} rotation={[0, q.r[1], 0]}>
          <mesh rotation={[q.r[0], 0, 0]} scale={q.s} geometry={pg} material={petal} castShadow />
        </group>
      ))}
    </group>
  );
};

const Set: React.FC<{ f: number }> = ({ f }) => {
  const paper = surface('damask', damask('#55294A', '#77406A'), { bumpScale: 0.6, color: '#FFFFFF' });
  const wood = surface('panelDark', panelling(18, 17), { bumpScale: 1.2 });
  const trim = surface('trimDark', planks({ hue: 18, light: 15, sat: 40, n: 8, seed: 44 }), { bumpScale: 0.4 });
  const floor = surface('floorWalnut', planks({ hue: 22, light: 21, sat: 42, n: 7, seed: 45, gloss: 1 }), { bumpScale: 0.8, roughness: 0.7, envMapIntensity: 1.2 });
  const cloth = surface('linen', linen(), { bumpScale: 0.35, side: THREE.DoubleSide, roughness: 0.95 });
  const velvet = once('velvet', () => new THREE.MeshPhysicalMaterial({ color: '#5C0F24', roughness: 0.82, sheen: 1, sheenColor: new THREE.Color('#FF7A96'), sheenRoughness: 0.45 }));
  const brass = plain('#C9A04A', { metalness: 1, roughness: 0.3 });
  const white = plain('#F6F2EA', { roughness: 0.5 });
  const porcelain = plain('#FAF7F2', { roughness: 0.18, envMapIntensity: 1.4 });
  const silver = plain('#D8DAE0', { metalness: 1, roughness: 0.18 });
  const glass = once('glass', () => new THREE.MeshStandardMaterial({ color: '#FFFFFF', transparent: true, opacity: 0.2, roughness: 0.04, metalness: 0, envMapIntensity: 3, depthWrite: false }));
  const chairWood = surface('chairWood', planks({ hue: 20, light: 22, sat: 45, n: 3, seed: 47 }), { bumpScale: 0.3 });
  const view = once('cityView', () => new THREE.MeshBasicMaterial({ map: cityView(), color: new THREE.Color(1.25, 1.25, 1.3), toneMapped: true }));
  const cal = once('calendar', () => new THREE.MeshStandardMaterial({ map: calendar(), roughness: 0.75 }));
  const flick = (k: number) => 1 + 0.1 * noise1(f * 0.8 + k * 9, 3) + 0.06 * noise1(f * 2.1 + k * 4, 4);
  const blow = E.out(seg(f, SCREAM, SCREAM + 3)) * (1 - seg(f, SCREAM + 3, SCREAM + 22));
  const sway = (i: number) => 2.62 - 0.2 * Math.sin((Math.PI * ((i % 8) + 0.5)) / 8);
  return (
    <>
      <color attach="background" args={['#0E0810']} />
      {/* ---- light: the candles are the key; moonlight through the window rims him; sconces and fairy lights warm the wall */}
      <pointLight position={[0.05, 1.34, TABLE_Z + 0.22]} color="#FFA85C" intensity={1.25 * flick(1) * (1 - 0.3 * blow)} distance={0} decay={1.4} castShadow shadow-mapSize={[1024, 1024]} shadow-bias={-0.004} shadow-radius={5} shadow-camera-near={0.05} shadow-camera-far={9} />
      {CANDLES.map((x, i) => (
        <pointLight key={x} position={[x, FLAME_Y + 0.02, CANDLE_Z]} color="#FF9C48" intensity={0.22 * flick(i * 3 + 2) * (1 - 0.4 * blow)} distance={1.1} decay={2} />
      ))}
      {/* candlelight bouncing off the cloth and floor, from the front and a little right, so the folds read */}
      <pointLight position={[1.8, 0.3, 1.5]} color="#FFB98A" intensity={1.5} distance={3.8} decay={1.6} />
      <pointLight position={[-1.3, 0.55, 1.9]} color="#FF9A70" intensity={0.35} distance={3.5} decay={1.6} />
      <directionalLight position={[-1.6, 3.4, -5]} color="#8494FF" intensity={2.3} />
      <directionalLight position={[1.2, 1.4, 5]} color="#FFD2B4" intensity={0.3} />
      <hemisphereLight args={['#3A3A6A', '#1A0C10', 0.34]} />
      <pointLight position={[1.42, 1.98, WALL_Z + 0.22]} color="#FFB878" intensity={1.3} distance={3.2} decay={2} />
      <pointLight position={[-1.62, 1.98, WALL_Z + 0.22]} color="#FFB878" intensity={1.3} distance={3.2} decay={2} />
      <pointLight position={[-0.5, 2.62, WALL_Z + 0.35]} color="#FFC890" intensity={0.8} distance={2.8} decay={2} />
      {/* ---- the room */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} geometry={geo('scaredFloor', () => metric(new THREE.PlaneGeometry(10, 8), 1.3))} position={[0, 0, 1.5]} material={floor} receiveShadow />
      {/* wallpaper round the window opening */}
      {([[-4, WIN.x0, 0.96, 3.75], [WIN.x1, 4, 0.96, 3.75], [WIN.x0, WIN.x1, WIN.y1, 3.75], [WIN.x0, WIN.x1, 0.96, WIN.y0]] as [number, number, number, number][]).map(([x0, x1, y0, y1], i) => (
        <mesh key={i} position={[(x0 + x1) / 2, (y0 + y1) / 2, WALL_Z - 0.01]} geometry={mbox([x1 - x0, y1 - y0, 0.02], 0.9, [(x0 + x1) / 2, (y0 + y1) / 2, WALL_Z])} material={paper} receiveShadow />
      ))}
      <Slab p={[(WIN.x0 + WIN.x1) / 2, (WIN.y0 + WIN.y1) / 2, WALL_Z - 0.09]} s={[WIN.x1 - WIN.x0 + 0.1, WIN.y1 - WIN.y0 + 0.1, 0.02]} m={plain('#0A0A14')} shadow={false} />
      <Slab p={[0, 0.48, WALL_Z + 0.02]} s={[8, 0.96, 0.04]} m={wood} tile={0.6} />
      <Slab p={[0, 0.98, WALL_Z + 0.05]} s={[8, 0.06, 0.06]} m={trim} tile={1} />
      <Slab p={[0, 0.06, WALL_Z + 0.06]} s={[8, 0.12, 0.04]} m={trim} tile={1} />
      <Slab p={[0, 3.3, WALL_Z + 0.06]} s={[8, 0.14, 0.1]} m={trim} tile={1} />
      {/* the window: a night city, white-painted frame, sill, velvet curtains */}
      <mesh position={[(WIN.x0 + WIN.x1) / 2, (WIN.y0 + WIN.y1) / 2, WALL_Z - 0.06]} material={view}>
        <planeGeometry args={[WIN.x1 - WIN.x0, WIN.y1 - WIN.y0]} />
      </mesh>
      {[[WIN.x0, 0], [WIN.x1, 0], [(WIN.x0 + WIN.x1) / 2, 0]].map(([x], i) => (
        <Slab key={`v${i}`} p={[x, (WIN.y0 + WIN.y1) / 2, WALL_Z + 0.01]} s={[i === 2 ? 0.04 : 0.07, WIN.y1 - WIN.y0 + 0.07, 0.06]} m={white} />
      ))}
      {[WIN.y0, WIN.y1, (WIN.y0 + WIN.y1) / 2 + 0.25].map((y, i) => (
        <Slab key={`h${i}`} p={[(WIN.x0 + WIN.x1) / 2, y, WALL_Z + 0.01]} s={[WIN.x1 - WIN.x0 + 0.07, i === 2 ? 0.04 : 0.07, 0.06]} m={white} />
      ))}
      <Slab p={[(WIN.x0 + WIN.x1) / 2, WIN.y0 - 0.05, WALL_Z + 0.08]} s={[WIN.x1 - WIN.x0 + 0.24, 0.05, 0.16]} m={white} />
      {[WIN.x0 - 0.2, WIN.x1 + 0.2].map((x, i) => (
        <mesh key={i} position={[x, 1.72, WALL_Z + 0.12]} geometry={drapeGeo(0.42, 3.0)} material={velvet} castShadow receiveShadow />
      ))}
      <Slab p={[(WIN.x0 + WIN.x1) / 2, 3.12, WALL_Z + 0.16]} s={[1.9, 0.03, 0.03]} m={brass} />
      {/* the calendar: thirty days, every one crossed out */}
      <group position={[0.92, 1.74, WALL_Z + 0.03]} rotation={[0, 0, -0.03]}>
        <mesh material={cal} receiveShadow castShadow>
          <boxGeometry args={[0.4, 0.55, 0.006]} />
        </mesh>
        <mesh position={[0, 0.3, 0.004]} material={brass}>
          <cylinderGeometry args={[0.006, 0.006, 0.02, 8]} />
        </mesh>
      </group>
      {/* sconces */}
      {[1.42, -1.62].map((x, i) => (
        <group key={x} position={[x, 1.86, WALL_Z + 0.03]}>
          <Slab p={[0, 0, 0.01]} s={[0.09, 0.16, 0.02]} m={brass} />
          <mesh position={[0, 0.05, 0.08]} rotation={[0.25, 0, 0]} material={brass}>
            <cylinderGeometry args={[0.008, 0.008, 0.16, 8]} />
          </mesh>
          <mesh position={[0, 0.16, 0.14]} material={once('shade', () => new THREE.MeshStandardMaterial({ color: '#F6D7B0', emissive: '#FFB870', emissiveIntensity: 1.6, roughness: 0.8, side: THREE.DoubleSide }))}>
            <cylinderGeometry args={[0.05, 0.075, 0.1, 24, 1, true]} />
          </mesh>
          <Halo p={[0, 0.17, 0.16]} s={0.55} c="#FFB070" i={0.4} id={`sconce${i}`} />
        </group>
      ))}
      {/* fairy lights in three swags along the top of the wall */}
      {Array.from({ length: 25 }, (_, i) => {
        const x = -2.2 + i * 0.19;
        const y = sway(i);
        const col = ['#FFE2A8', '#FFC48A', '#FFE9C4'][i % 3];
        return (
          <group key={i}>
            <mesh position={[x, y, WALL_Z + 0.08]} material={glow(col, 3.2)}>
              <sphereGeometry args={[0.016, 10, 8]} />
            </mesh>
            <Halo p={[x, y, WALL_Z + 0.1]} s={0.16} c={col} i={0.55} id={`fairy${i % 3}`} />
          </group>
        );
      })}
      <mesh geometry={geo('fairyWire', () => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(Array.from({ length: 25 }, (_, i) => new THREE.Vector3(-2.2 + i * 0.19, sway(i) + 0.012, WALL_Z + 0.08))), 120, 0.003, 4))} material={plain('#2A2018')} />
      {/* ---- the table */}
      <group position={[0, 0, TABLE_Z]}>
        <mesh geometry={clothGeo(1.36, 0.86, TOP, 0.28)} material={cloth} castShadow receiveShadow />
        <mesh position={[0, TOP + 0.001, 0]} rotation={[-Math.PI / 2, 0, 0]} geometry={geo('clothTop', () => metric(new THREE.PlaneGeometry(1.36, 0.86), 0.28))} material={cloth} receiveShadow />
        <Slab p={[0, TOP + 0.004, 0]} s={[1.38, 0.006, 0.3]} m={velvet} />
        {/* his plate, and hers (still waiting) */}
        {[[-0.16, -0.2], [0.44, 0.02]].map(([x, z], i) => (
          <group key={i} position={[x, TOP + 0.006, z]}>
            <mesh geometry={lathe('plate', [[0, 0], [0.1, 0], [0.105, 0.004], [0.13, 0.012], [0.135, 0.016], [0.12, 0.014], [0.1, 0.006], [0, 0.006]], 40)} material={porcelain} castShadow receiveShadow />
            <Slab p={[-0.17, 0.002, 0]} s={[0.018, 0.004, 0.19]} m={silver} shadow={false} />
            <Slab p={[0.17, 0.002, 0]} s={[0.018, 0.004, 0.2]} m={silver} shadow={false} />
          </group>
        ))}
        {[[-0.4, -0.24], [0.34, -0.12]].map(([x, z], i) => (
          <mesh key={i} position={[x, TOP + 0.006, z]} geometry={lathe('wineglass', [[0, 0], [0.034, 0], [0.034, 0.003], [0.004, 0.006], [0.0035, 0.1], [0.012, 0.106], [0.036, 0.13], [0.041, 0.17], [0.037, 0.205], [0.035, 0.205], [0.039, 0.17], [0.034, 0.132], [0.01, 0.11], [0, 0.11]], 32)} material={glass} renderOrder={4} />
        ))}
        {/* the rose in a bud vase */}
        <mesh position={[0.24, TOP + 0.006, -0.06]} geometry={lathe('budvase', [[0, 0], [0.03, 0], [0.034, 0.02], [0.028, 0.08], [0.012, 0.15], [0.011, 0.18], [0.015, 0.19], [0.012, 0.19], [0.009, 0.16], [0.022, 0.08], [0, 0.07]], 28)} material={glass} renderOrder={4} />
        <Rose p={[0.24, TOP + 0.36, -0.06]} />
        <Candle x={CANDLES[0]} f={f} k={0} />
        <Candle x={CANDLES[1]} f={f} k={1} />
      </group>
      {/* her chair, empty */}
      <group position={[1.18, 0, TABLE_Z + 0.06]} rotation={[0, -1.35, 0]}>
        {[[-0.2, -0.2], [0.2, -0.2], [-0.2, 0.2], [0.2, 0.2]].map(([x, z], i) => (
          <Slab key={i} p={[x, 0.22, z]} s={[0.04, 0.44, 0.04]} m={chairWood} tile={0.6} rot={[0, 0, 0]} />
        ))}
        <Slab p={[0, 0.47, 0]} s={[0.48, 0.06, 0.46]} m={velvet} round={0.02} rot={[0, 0, 0]} />
        {[-0.2, 0.2].map((x) => (
          <Slab key={x} p={[x, 0.78, -0.21]} s={[0.04, 0.62, 0.04]} m={chairWood} tile={0.6} rot={[0, 0, 0]} />
        ))}
        <Slab p={[0, 1.07, -0.21]} s={[0.46, 0.07, 0.04]} m={chairWood} tile={0.6} rot={[0, 0, 0]} />
        {[-0.1, 0, 0.1].map((x) => (
          <Slab key={x} p={[x, 0.78, -0.21]} s={[0.03, 0.52, 0.02]} m={chairWood} tile={0.6} rot={[0, 0, 0]} />
        ))}
      </group>
    </>
  );
};

export const scared: ClipDef<Props> = {
  id: 'joke-scared-3d',
  set: 'custom',
  Set,
  envAt: [0, 1.3, 1.6],
  remap: makeRemap(),
  character: 'blender',
  rigSamples: [SCREAM],
  camera: camDef(
    {
      az: [[0, 14], [BUZZ, 8], [FREEZE, 2], [SCREAM, 0], [HIDE, -4], [165, -8]],
      y: [[0, 1.45], [FREEZE, 1.6], [SCREAM, 1.55], [HIDE + 6, 1.05], [165, 1.0]],
      dist: [[0, 3.9], [BUZZ, 3.6], [FREEZE, 2.6], [SCREAM, 3.0], [HIDE + 6, 3.0], [82, 2.6], [165, 2.8]],
      ty: [[0, 1.2], [FREEZE, 1.6], [SCREAM, 1.5], [HIDE + 6, 0.88], [165, 0.9]],
      tz: [[0, 0.1], [165, 0.2]],
      fov: [[0, 36], [165, 36]],
    },
    [[FREEZE, 0.5], [SCREAM, 1.0], [HIDE + 5, 0.4], [60, 0.2], [66, 0.2]],
    [FREEZE],
  ),
  state: ({ t, f, cam }: Shot) => ({ body: body(t, cam.az), props: { f } }),
  Props: ScaredProps,
  words: [
    { f: 20, text: 'BZZ BZZ', x: 760, y: 1250, size: 110, rot: 8 },
    { f: 33, text: 'AAAAH!', x: 540, y: 960, size: 220, rot: -6, color: '#FF9AC8', dur: 18 },
    { f: 82, text: 'SHOOK', x: 760, y: 1500, size: 130, rot: 10, dur: 30 },
  ],
  shorts: true,
  cardLift: 0.12,
  card: { kind: 'ribbon', title: 'SCARED OF GIRLS', start: CARD, pts: '0', unit: 'DATES', caption: '30 DAYS. ZERO DATES.', color: '#EE5982', dark: '#A83560', light: '#FFD0E2' },
  fx: fxHits([[SCREAM, 0.8], [FREEZE, 0.3]], { bloom: 0.8, exp: 0.98, gray: (f) => (f >= FREEZE && f < SCREAM ? 0.45 : 0) }),
};
