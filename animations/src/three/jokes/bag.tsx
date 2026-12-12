import React, { useMemo } from 'react';
import * as THREE from 'three';
import { E, noise1, rng, seg } from '../kit/math';
import { ArmPose, armTrack, v } from '../kit/moves';
import { BodySpec, faceTimeline, makeRemap } from '../kit/rig';
import { CastView, ClipDef, Shot } from '../kit/stage';
import { RigView } from '../blender/rig';
import { ARM, Sign, bodyOf, camDef, fxHits, pelvisY, reach, stance } from './kit';
import { Cone, FONTS, Halo, Puff, Puffs, geo, metric, once, picture, plain, slabs, surface } from './look';

// joke-bag-3d · The Bag. Dean, Connor and Dylan are tied on points, so they
// get tied up in The Bag. A bank vault after hours: a giant paper money bag
// drops into the spotlight (THUD 22, THE BAG 30) and bills rain down. Dean's
// head pops out (32), then Connor's (49), then Dylan's, late (75). A red
// ribbon wraps all three and a bow pops (TIED UP! 80). Card at 120.

const DROP = 22;
const POP = { dean: 32, connor: 49, dylan: 75 };
const TIE = 80;
const CARD = 120;

const KV = 1.527; // world metres per rig unit (as in the kit)
const BW = 1.85; // the bag: width, depth, height
const BD = 0.95;
const BH = 1.2;
const BAND_Y = 1.3; // the ribbon, round their chests
const KRAFT = '#D9A066';
const KRAFT_D = '#A8733F';
const RED = '#D7263D';

type Who = 'dean' | 'connor' | 'dylan';
const X: Record<Who, number> = { dean: -0.56, connor: 0, dylan: 0.56 };
const COLOR: Record<Who, string> = { dean: '#EE5982', connor: '#2F66E6', dylan: '#1FA3A0' };

// ---------------------------------------------------------------- the bag's fall
const FALL0 = DROP - 8;
const bagY = (f: number) => {
  if (f < FALL0) return 6.5;
  if (f < DROP) {
    const u = (f - FALL0) / (DROP - FALL0);
    return 6.5 * (1 - u * u);
  }
  return 0;
};
/** squash on landing: [y scale, xz scale] */
const squash = (f: number): [number, number] => {
  if (f < DROP) return [1.06, 0.97];
  const a = f - DROP;
  const s = 0.16 * Math.exp(-a / 3.5) * Math.cos(a * 0.75);
  return [1 - s, 1 + s * 0.5];
};
/** a squeeze when the ribbon pulls tight */
const tight = (f: number) => (f < TIE ? 0 : Math.exp(-(f - TIE) / 4) * Math.cos((f - TIE) * 0.9));

// ---------------------------------------------------------------- the three of them
const pinned: ArmPose = { at: [0.2, -0.32, 0.06], axis: [0, -1, 0], pole: [1, 0.3, -0.6], shape: 'fist', palm: [-1, 0, 0] };
const wave: ArmPose = { ...ARM.cheer, at: [0.34, 0.74, 0.22] };

/** where each man looks, by frame: +1 toward +x (his left), -1 toward -x */
const lookPlan: Record<Who, [number, number][]> = {
  dean: [[POP.dean, 0], [POP.dean + 4, -0.5], [POP.dean + 9, 0.4], [POP.dean + 13, 0], [POP.connor + 1, 0.75], [POP.connor + 14, 0], [POP.dylan + 1, 0.85], [TIE, 0]],
  connor: [[POP.connor, 0], [POP.connor + 3, -0.75], [POP.connor + 12, 0.1], [POP.dylan + 1, 0.75], [TIE, 0]],
  dylan: [[POP.dylan, -0.6], [TIE, 0]],
};
const lookAtT = (plan: [number, number][], t: number) => {
  let y = plan[0][1];
  for (let i = 1; i < plan.length; i++) {
    const [a, ya] = plan[i - 1];
    const [b, yb] = plan[i];
    if (t >= b) y = yb;
    else if (t > a) {
      y = ya + (yb - ya) * E.inOut(seg(t, a, Math.min(b, a + 4)));
      break;
    }
  }
  return y;
};

const faces: Record<Who, ReturnType<typeof faceTimeline>> = {
  dean: faceTimeline([[0, 'breath'], [POP.dean, 'wow'], [POP.dean + 10, 'focus'], [POP.connor + 2, 'wow'], [POP.connor + 10, 'grin'], [TIE, 'panic'], [TIE + 12, 'grit'], [TIE + 26, 'grin'], [CARD - 4, 'cocky']], { blinks: [44, 66, 112] }),
  connor: faceTimeline([[0, 'breath'], [POP.connor, 'wow'], [POP.connor + 8, 'cocky'], [POP.dylan + 2, 'wow'], [TIE, 'panic'], [TIE + 10, 'strain'], [TIE + 24, 'smile'], [CARD - 4, 'grin']], { blinks: [60, 104, 130] }),
  dylan: faceTimeline([[0, 'breath'], [POP.dylan, 'cocky'], [TIE, 'panic'], [TIE + 14, 'grit'], [TIE + 28, 'happy'], [CARD - 4, 'cocky']], { blinks: [96, 118, 140] }),
};

const person = (who: Who) => {
  const pop = POP[who];
  const s = who === 'dean' ? 1 : who === 'dylan' ? -1 : 0; // which way the middle is
  const arms = (side: 'L' | 'R') =>
    armTrack([[0, ARM.hang], [pop + 2, side === 'L' ? wave : ARM.hang, 3], [pop + 8, ARM.hang, 4], [TIE - 2, pinned, 3]]);
  const armL = arms('L');
  const armR = arms('R');
  return (f: number, t: number): BodySpec => {
    const up = E.back(seg(t, pop - 1, pop + 4));
    const hidden = -0.95 + bagY(f);
    const settle = -0.06;
    const tightK = tight(t);
    const wig = t > TIE + 6 && t < CARD - 6 ? Math.sin((t - TIE) * 0.85 + (s + 1) * 1.1) * seg(t, TIE + 6, TIE + 10) * (1 - seg(t, CARD - 14, CARD - 6)) : 0;
    const dy = THREE.MathUtils.lerp(hidden, settle, up) - 0.03 * tightK - 0.01 * Math.abs(wig);
    const squeeze = 0.05 * E.inOut(seg(t, TIE - 3, TIE + 1));
    const x = X[who] + s * squeeze;
    const pelvis = v(x, pelvisY(1.02 + dy) + Math.sin(t * 0.21 + s) * 0.003, 0);
    const feet = stance(x, 0, 0, 0.16);
    feet.L.at.y += dy / KV;
    feet.R.at.y += dy / KV;
    const yaw = lookAtT(lookPlan[who], t);
    const fc = faces[who](t);
    fc.gaze = [0.3 * yaw, 0.02];
    const b = bodyOf({
      pelvis,
      torso: [0.04, 0.2 * yaw + noise1(t * 0.05, s + 4) * 0.03, 0.09 * wig - s * 0.04 * E.inOut(seg(t, TIE - 3, TIE + 1))],
      armL: armL(t),
      armR: armR(t),
      feet,
      head: [-0.04, 0.55 * yaw, 0.1 * wig],
      face: fc,
      shrug: 0.08 + 0.4 * E.inOut(seg(t, TIE - 2, TIE + 2)) * (1 - 0.6 * seg(t, CARD - 10, CARD)),
    });
    // once he's out, his hands hold the front rim of the bag, like a peek over a wall
    const grip = E.inOut(seg(t, pop + 8, pop + 13)) * (1 - E.inOut(seg(t, TIE - 4, TIE - 1)));
    if (grip > 0) {
      reach(b, 'L', v(x + 0.2, BH + 0.02, BD / 2 - 0.03), grip, 'grip');
      reach(b, 'R', v(x - 0.2, BH + 0.02, BD / 2 - 0.03), grip, 'grip');
    }
    return b;
  };
};
const dean = person('dean');
const connor = person('connor');
const dylan = person('dylan');

// ---------------------------------------------------------------- the bag
// A soft paper sack, not a box: rounded corners, a belly, folds pressed in at
// the sides, crinkles all over and a rolled, wavy rim.
const SE = 3.2; // how square the cross-section is (2 = an ellipse)
const sePt = (a: number, b: number, th: number): [number, number] => {
  const c = Math.cos(th);
  const s = Math.sin(th);
  return [a * Math.sign(c) * Math.abs(c) ** (2 / SE), b * Math.sign(s) * Math.abs(s) ** (2 / SE)];
};
const belly = (y: number) => 1 + 0.07 * Math.sin(Math.PI * Math.min(1, Math.max(0, y / BH)) * 0.9);
const rimY = (th: number) => BH + 0.035 * Math.sin(th * 5 + 1) + 0.02 * Math.sin(th * 9 + 2.3);
/** inward folds at the two sides (the gussets) and a few softer dents */
const crinkle = (th: number, y: number) => {
  const yk = Math.min(1, y / 0.12) * Math.min(1, Math.max(0, (rimY(th) - y) / 0.1) + 0.3);
  const n = 0.5 * Math.sin(th * 7.3 + y * 4.1) + 0.3 * Math.sin(th * 15.7 - y * 9.3 + 1.7) + 0.2 * Math.sin(th * 29.1 + y * 17.9 + 0.4);
  let gus = 0;
  for (const c of [0, Math.PI, 2 * Math.PI]) gus += Math.exp(-(((th - c) / 0.16) ** 2));
  return yk * (0.016 * n - 0.05 * gus * Math.min(1, y / 0.4));
};
const bagWall = (inset: number) => {
  const N = 160;
  const NY = 36;
  const pos: number[] = [];
  const uv: number[] = [];
  const idx: number[] = [];
  for (let j = 0; j <= NY; j++) {
    const v0 = j / NY;
    for (let i = 0; i <= N; i++) {
      const th = (i / N) * Math.PI * 2;
      const y = v0 * rimY(th);
      const k = belly(y);
      const [x, z] = sePt((BW / 2) * k - inset, (BD / 2) * k - inset, th);
      const d = crinkle(th, y);
      const nx = Math.cos(th);
      const nz = Math.sin(th);
      pos.push(x + nx * d, y, z + nz * d);
      uv.push(1 - i / N, v0);
    }
  }
  for (let j = 0; j < NY; j++)
    for (let i = 0; i < N; i++) {
      const a = j * (N + 1) + i;
      const b = a + N + 1;
      idx.push(a, b, a + 1, a + 1, b, b + 1);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
};
/** the rolled rim: a tube round the top edge */
const bagRim = () => {
  const pts: THREE.Vector3[] = [];
  for (let i = 0; i < 120; i++) {
    const th = (i / 120) * Math.PI * 2;
    const y = rimY(th);
    const [x, z] = sePt((BW / 2) * belly(y) + 0.012, (BD / 2) * belly(y) + 0.012, th);
    const d = crinkle(th, y - 0.04);
    pts.push(new THREE.Vector3(x + Math.cos(th) * d, y - 0.02, z + Math.sin(th) * d));
  }
  return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, true), 240, 0.03, 8, true);
};
const bagFloor = () => {
  const sh = new THREE.Shape();
  for (let i = 0; i <= 64; i++) {
    const [x, z] = sePt(BW / 2 - 0.02, BD / 2 - 0.02, (i / 64) * Math.PI * 2);
    if (i === 0) sh.moveTo(x, -z);
    else sh.lineTo(x, -z);
  }
  return new THREE.ShapeGeometry(sh);
};
/** a band hugging the bag at height y */
export const bagBand = (y: number, h: number, out: number) => {
  const N = 96;
  const pos: number[] = [];
  const idx: number[] = [];
  for (let i = 0; i <= N; i++) {
    const th = (i / N) * Math.PI * 2;
    const k = belly(y);
    const [x, z] = sePt((BW / 2) * k + out, (BD / 2) * k + out, th);
    const d = Math.max(0, crinkle(th, y));
    pos.push(x + Math.cos(th) * d, -h / 2, z + Math.sin(th) * d, x + Math.cos(th) * d, h / 2, z + Math.sin(th) * d);
  }
  for (let i = 0; i < N; i++) idx.push(2 * i, 2 * i + 1, 2 * i + 2, 2 * i + 1, 2 * i + 3, 2 * i + 2);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
};

const kraftTex = () =>
  picture('bag-kraft-soft', 2560, 560, (c, w, h, r) => {
    c.fillStyle = KRAFT;
    c.fillRect(0, 0, w, h);
    // paper fibres and crumple
    for (let i = 0; i < 2600; i++) {
      c.strokeStyle = r() < 0.5 ? 'rgba(150,95,40,0.10)' : 'rgba(255,225,170,0.10)';
      c.lineWidth = 1 + r() * 2;
      const x = r() * w;
      const y = r() * h;
      c.beginPath();
      c.moveTo(x, y);
      c.lineTo(x + (r() - 0.5) * 60, y + (r() - 0.5) * 14);
      c.stroke();
    }
    for (let i = 0; i < 40; i++) {
      const x = r() * w;
      const g = c.createLinearGradient(x - 30, 0, x + 30, 0);
      g.addColorStop(0, 'rgba(120,70,25,0)');
      g.addColorStop(0.5, 'rgba(120,70,25,0.14)');
      g.addColorStop(1, 'rgba(255,230,180,0.08)');
      c.fillStyle = g;
      c.fillRect(x - 30, 0, 60, h);
    }
    // the $ mark, front (u 0.75) and back (u 0.25)
    for (const u of [0.25, 0.75]) {
      const cx = u * w;
      const cy = h * 0.5;
      c.fillStyle = KRAFT_D;
      c.beginPath();
      c.arc(cx, cy, 180, 0, Math.PI * 2);
      c.fill();
      c.strokeStyle = '#7A4F22';
      c.lineWidth = 14;
      c.stroke();
      c.font = `290px ${FONTS.title}`;
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.fillStyle = '#5E3A16';
      c.fillText('$', cx + 8, cy + 30);
      c.fillStyle = '#FFE2B8';
      c.fillText('$', cx, cy + 22);
    }
  });

const Bag: React.FC<{ f: number }> = ({ f }) => {
  const outer = once('bag-outer', () => new THREE.MeshStandardMaterial({ map: kraftTex(), roughness: 0.92, side: THREE.FrontSide }));
  const inside = plain('#7A522A', { roughness: 1, side: THREE.BackSide });
  const rim = plain('#E3AB72', { roughness: 0.9 });
  const [sy, sxz] = squash(f);
  const k = tight(f);
  const wall = geo('bagWallSoft', () => bagWall(0));
  return (
    <group position={[0, bagY(f), 0]} scale={[sxz * (1 - 0.03 * k), sy, sxz * (1 - 0.03 * k)]}>
      <mesh material={outer} castShadow receiveShadow geometry={wall} />
      <mesh material={inside} receiveShadow geometry={wall} />
      <mesh position={[0, 0.05, 0]} rotation={[-Math.PI / 2, 0, 0]} material={plain('#6A4522', { roughness: 1 })} geometry={geo('bagFloorSoft', bagFloor)} />
      <mesh material={rim} castShadow geometry={geo('bagRimSoft', bagRim)} />
      {/* twisted paper handles */}
      <mesh position={[0, BH - 0.01, -(BD / 2 - 0.02)]} castShadow material={plain('#C98E52', { roughness: 0.85 })} geometry={geo('bagHandle', () => new THREE.TorusGeometry(0.3, 0.028, 8, 30, Math.PI))} />
      {/* the front handle, flopped over the front */}
      <mesh position={[0, BH - 0.04, BD / 2 + 0.07]} rotation={[Math.PI * 0.92, 0, 0]} castShadow material={plain('#C98E52', { roughness: 0.85 })} geometry={geo('bagHandle', () => new THREE.TorusGeometry(0.3, 0.028, 8, 30, Math.PI))} />
    </group>
  );
};

// ---------------------------------------------------------------- the ribbon and bow
const satin = () => plain(RED, { roughness: 0.32, metalness: 0.1, side: THREE.DoubleSide, emissive: '#3A0008' });
const Ribbon: React.FC<{ f: number }> = ({ f }) => {
  const u = E.out(seg(f, TIE - 8, TIE));
  if (u <= 0) return null;
  const k = tight(f);
  const r = 1.0 + 0.6 * (1 - u) - 0.05 * k;
  const y = BAND_Y + 1.2 * (1 - u);
  const bow = E.back(seg(f, TIE, TIE + 6));
  return (
    <group>
      <mesh position={[0, y, 0.02]} scale={[0.98 * r, 1, 0.43 * r]} rotation={[0, (1 - u) * 2.5, 0]} castShadow material={satin()} geometry={geo('band', () => new THREE.CylinderGeometry(1, 1, 0.15, 72, 1, true))} />
      {/* the same ribbon round the bag, under the cuff */}
      <group position={[0, BH * 0.62 + 2 * (1 - u), 0]} scale={[r, 1, r]}>
        <mesh castShadow material={satin()} geometry={geo('bagBandSoft', () => bagBand(BH * 0.62, 0.13, 0.025))} />
      </group>
      {bow > 0.01 && (
        <group position={[0, BAND_Y - 0.02, 0.43 * r + 0.03]} scale={0.72 * bow}>
          {[-1, 1].map((s) => (
            <mesh key={s} position={[s * 0.19, 0.04, 0]} rotation={[0, 0, s * 0.35]} scale={[1, 0.62, 0.42]} castShadow material={satin()} geometry={geo('bowLoop', () => new THREE.TorusGeometry(0.17, 0.05, 12, 32))} />
          ))}
          {[-1, 1].map((s) => (
            <mesh key={`t${s}`} position={[s * 0.11, -0.17, 0.01]} rotation={[0, 0, s * 0.42]} castShadow material={satin()} geometry={geo('bowTail', () => new THREE.BoxGeometry(0.11, 0.3, 0.02))} />
          ))}
          <mesh scale={[1.1, 0.9, 0.7]} castShadow material={satin()} geometry={geo('bowKnot', () => new THREE.SphereGeometry(0.075, 16, 12))} />
        </group>
      )}
    </group>
  );
};

// ---------------------------------------------------------------- money in the air, coins on the floor
const billTex = () =>
  picture('bag-bill', 256, 112, (c, w, h) => {
    c.fillStyle = '#7FB77E';
    c.fillRect(0, 0, w, h);
    c.strokeStyle = '#3E6B45';
    c.lineWidth = 6;
    c.strokeRect(8, 8, w - 16, h - 16);
    c.fillStyle = '#CFE8C8';
    c.beginPath();
    c.ellipse(w / 2, h / 2, 30, 36, 0, 0, Math.PI * 2);
    c.fill();
    c.font = `64px ${FONTS.title}`;
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillStyle = '#2E5536';
    c.fillText('$', w / 2, h / 2 + 4);
    c.font = `30px ${FONTS.title}`;
    c.fillText('100', 40, 30);
    c.fillText('100', w - 40, h - 28);
  });
const BILLS = (() => {
  const r = rng(51);
  return Array.from({ length: 26 }, () => ({ x: (r() - 0.5) * 4.2, z: (r() - 0.5) * 2.4 + 0.4, y0: 3.2 + r() * 2.6, f0: DROP - 2 + r() * 30, sp: 0.55 + r() * 0.35, ph: r() * 9, spin: 0.08 + r() * 0.1, rest: r() * 6.28 }));
})();
const Bills: React.FC<{ f: number }> = ({ f }) => {
  const m = once('billMat', () => new THREE.MeshStandardMaterial({ map: billTex(), roughness: 0.8, side: THREE.DoubleSide }));
  return (
    <>
      {BILLS.map((b, i) => {
        const a = (f - b.f0) / 30;
        if (a < 0) return null;
        const y = b.y0 - b.sp * a;
        const insideBag = Math.abs(b.x) < BW / 2 + 0.05 && Math.abs(b.z) < BD / 2 + 0.05;
        const floor = insideBag ? BH - 0.2 : 0.006;
        const landed = y <= floor;
        const sway = Math.sin(a * 4 + b.ph);
        const p: [number, number, number] = landed ? [b.x + 0.18 * Math.sin(b.ph), floor, b.z] : [b.x + 0.18 * sway, y, b.z + 0.08 * Math.cos(a * 3 + b.ph)];
        if (landed && insideBag) return null;
        const rot: [number, number, number] = landed ? [-Math.PI / 2, 0, b.rest] : [0.9 * sway, a * b.spin * 30, 0.6 * Math.cos(a * 5 + b.ph)];
        return <mesh key={i} position={p} rotation={rot} material={m} castShadow geometry={geo('bill', () => new THREE.PlaneGeometry(0.2, 0.088))} />;
      })}
    </>
  );
};
const COINS = (() => {
  const r = rng(77);
  return Array.from({ length: 14 }, (_, i) => {
    const a = (i / 14) * Math.PI * 2 + r() * 0.3;
    const sp = 0.9 + r() * 1.2;
    return { a, sp, up: 1.4 + r() * 1.4, spin: 6 + r() * 10, at: v(Math.cos(a) * BW * 0.42, 0.06, Math.sin(a) * BD * 0.45) };
  });
})();
const Coins: React.FC<{ f: number }> = ({ f }) => {
  const m = plain('#E7B640', { metalness: 0.8, roughness: 0.3, emissive: '#3A2A06' });
  const a = (f - DROP) / 30;
  if (a < 0) return null;
  return (
    <>
      {COINS.map((c, i) => {
        const T = Math.min(a, 0.9);
        const drag = (1 - Math.exp(-T * 2.2)) / 2.2;
        const d = v(Math.cos(c.a), 0, Math.sin(c.a)).multiplyScalar(c.sp * drag);
        let y = c.at.y + c.up * a - 4.9 * a * a;
        const first = (2 * c.up) / 9.8;
        if (a > first) {
          const b = a - first;
          y = Math.max(0, 0.3 * c.up * b - 4.9 * b * b);
        }
        y = Math.max(0.006, y);
        const lie = a > first + 0.25;
        return (
          <mesh key={i} position={[c.at.x + d.x, y, c.at.z + d.z]} rotation={lie ? [Math.PI / 2, 0, c.a] : [a * c.spin, c.a, 0]} castShadow material={m} geometry={geo('bagCoin', () => new THREE.CylinderGeometry(0.035, 0.035, 0.008, 20))} />
        );
      })}
    </>
  );
};

// ---------------------------------------------------------------- name tags over their heads
const Tag: React.FC<{ f: number; who: Who; rig?: RigView; name: string }> = ({ f, who, rig, name }) => {
  const k = E.back(seg(f, POP[who] + 1, POP[who] + 6));
  const head = rig?.head?.pos;
  if (k <= 0.01 || !head) return null;
  return (
    <group position={[head.x, head.y + (who === 'connor' ? 0.46 : 0.32), head.z + 0.05]} scale={k}>
      <Sign w={0.5} h={0.17} text={name} bg={COLOR[who]} fg="#FFFFFF" depth={0.03} glow={0.25} radius={40} />
    </group>
  );
};

type Props = { f: number };
const BagProps: React.FC<{ shot: Shot; props: Props; rig?: RigView; cast?: CastView[] }> = ({ props: { f }, rig, cast }) => {
  const dust: Puff[] = useMemo(
    () =>
      [-1, 1].flatMap((s) => [
        { at: v((s * BW) / 2, 0.05, 0.3), f0: DROP, dir: v(s * 1.6, 0.25, 0.3), life: 26, size: 0.22, grow: 3.2, alpha: 0.35, n: 6, rise: 0.15, seed: 300 + s },
        { at: v((s * BW) / 3, 0.05, BD / 2), f0: DROP, dir: v(s * 0.5, 0.2, 1.4), life: 24, size: 0.2, grow: 3, alpha: 0.3, n: 5, rise: 0.15, seed: 310 + s },
      ]),
    [],
  );
  const popPuffs: Puff[] = useMemo(
    () => (['dean', 'connor', 'dylan'] as Who[]).map((w, i) => ({ at: v(X[w], BH + 0.1, 0.1), f0: POP[w], dir: v(0, 0.7, 0.2), life: 14, size: 0.12, grow: 2.2, alpha: 0.32, n: 5, rise: 0.4, seed: 330 + i })),
    [],
  );
  return (
    <>
      <Bag f={f} />
      <Ribbon f={f} />
      <Bills f={f} />
      <Coins f={f} />
      <Puffs f={f} puffs={[...dust, ...popPuffs]} tint={[1.05, 0.98, 0.9]} />
      <Tag f={f} who="connor" rig={rig} name="CONNOR" />
      <Tag f={f} who="dean" rig={cast?.[0]?.rig} name="DEAN" />
      <Tag f={f} who="dylan" rig={cast?.[1]?.rig} name="DYLAN" />
      {f >= TIE && f < TIE + 12 && <Halo p={[0, BAND_Y, 0.6]} s={0.7 * (1 - seg(f, TIE, TIE + 12))} c="#FFE0A0" i={1.4} id="bowFlash" />}
    </>
  );
};

// ---------------------------------------------------------------- the vault
const steelTex = () =>
  picture('vault-steel', 1024, 1024, (c, w, h, r) => {
    c.fillStyle = '#5A616C';
    c.fillRect(0, 0, w, h);
    for (let i = 0; i < 4000; i++) {
      c.fillStyle = r() < 0.5 ? 'rgba(255,255,255,0.03)' : 'rgba(0,0,0,0.05)';
      c.fillRect(r() * w, r() * h, 2 + r() * 30, 1);
    }
    for (let x = 0; x <= w; x += 256) for (let y = 0; y <= h; y += 256) {
      c.strokeStyle = 'rgba(20,22,28,0.8)';
      c.lineWidth = 6;
      c.strokeRect(x + 3, y + 3, 250, 250);
      c.strokeStyle = 'rgba(160,170,185,0.35)';
      c.lineWidth = 2;
      c.strokeRect(x + 9, y + 9, 238, 238);
      c.fillStyle = 'rgba(190,198,210,0.7)';
      for (const [a, b] of [[22, 22], [234, 22], [22, 234], [234, 234], [128, 22], [128, 234]]) {
        c.beginPath();
        c.arc(x + a, y + b, 6, 0, Math.PI * 2);
        c.fill();
      }
    }
  });

const VaultDoor: React.FC = () => {
  const steel = plain('#8A919C', { metalness: 0.75, roughness: 0.32, envMapIntensity: 1.2 });
  const dark = plain('#3A3F48', { metalness: 0.6, roughness: 0.45 });
  const brass = plain('#D9A63A', { metalness: 0.85, roughness: 0.3 });
  return (
    <group>
      {/* the round opening in the wall, the gold glow of the inner vault behind it */}
      <group position={[-1.9, 1.75, -4.42]}>
        <mesh material={steel} castShadow geometry={geo('vaultRing', () => new THREE.TorusGeometry(1.42, 0.16, 16, 64))} />
        <mesh position={[0, 0, -0.05]} material={plain('#2A1E0E', { roughness: 1 })} geometry={geo('vaultHole', () => new THREE.CircleGeometry(1.36, 48))} />
        <Halo p={[0, -0.2, 0.1]} s={2.2} c="#FFC870" i={0.55} id="vaultGlow" />
        {/* stacked gold inside */}
        {[-0.6, -0.2, 0.2, 0.6].map((x, i) => (
          <mesh key={x} position={[x, -0.95 + (i % 2) * 0.08, 0.05]} material={brass} geometry={geo('innerBar', () => new THREE.BoxGeometry(0.34, 0.12, 0.16))} />
        ))}
      </group>
      {/* the door itself, swung open toward the room */}
      <group position={[-3.4, 1.75, -4.3]} rotation={[0, -1.85, 0]}>
        <group position={[1.42, 0, 0.0]}>
          <mesh rotation={[Math.PI / 2, 0, 0]} material={steel} castShadow receiveShadow geometry={geo('vaultDoor', () => new THREE.CylinderGeometry(1.38, 1.38, 0.42, 64))} />
          <mesh position={[0, 0, 0.215]} material={dark} geometry={geo('vaultFace', () => new THREE.CircleGeometry(1.15, 48))} />
          {Array.from({ length: 14 }, (_, i) => {
            const a = (i / 14) * Math.PI * 2;
            return <mesh key={i} position={[Math.cos(a) * 1.26, Math.sin(a) * 1.26, 0.23]} rotation={[Math.PI / 2, 0, 0]} material={brass} geometry={geo('vaultBolt', () => new THREE.CylinderGeometry(0.05, 0.05, 0.06, 12))} />;
          })}
          {/* the wheel */}
          <group position={[0, 0, 0.32]}>
            <mesh material={brass} castShadow geometry={geo('vaultWheel', () => new THREE.TorusGeometry(0.42, 0.04, 10, 40))} />
            {[0, 1, 2].map((i) => (
              <mesh key={i} rotation={[0, 0, (i * Math.PI) / 3]} material={brass} geometry={geo('vaultSpoke', () => new THREE.CylinderGeometry(0.025, 0.025, 0.84, 8))} />
            ))}
            <mesh rotation={[Math.PI / 2, 0, 0]} material={brass} geometry={geo('vaultHub', () => new THREE.CylinderGeometry(0.09, 0.09, 0.08, 20))} />
          </group>
          <Sign p={[0, -0.72, 0.225]} w={0.9} h={0.22} text="WA BANK" bg="#D9A63A" fg="#3A2A06" depth={0} />
        </group>
      </group>
    </group>
  );
};

const Shelves: React.FC = () => {
  const shelf = plain('#3A3F48', { metalness: 0.6, roughness: 0.5 });
  const gold = plain('#E7B640', { metalness: 0.9, roughness: 0.25, envMapIntensity: 1.4, emissive: '#2A1C02' });
  const cash = plain('#6FA86E', { roughness: 0.8 });
  const band = plain('#F4EEDC', { roughness: 0.8 });
  return (
    <group position={[2.5, 0, -4.15]}>
      {[0.55, 1.25, 1.95].map((y) => (
        <mesh key={y} position={[0, y, 0]} material={shelf} castShadow receiveShadow geometry={geo('shelf', () => new THREE.BoxGeometry(2.6, 0.05, 0.6))} />
      ))}
      {[-1.28, 1.28].map((x) => (
        <mesh key={x} position={[x, 1.1, 0]} material={shelf} geometry={geo('shelfPost', () => new THREE.BoxGeometry(0.05, 2.2, 0.6))} />
      ))}
      {/* gold bars stacked on the lower two, cash bricks on the top */}
      {[0.55, 1.25].map((y, row) =>
        Array.from({ length: 3 }, (_, layer) =>
          Array.from({ length: 6 - layer }, (_, i) => (
            <mesh key={`${row}-${layer}-${i}`} position={[-1.0 + row * 0.2 + layer * 0.14 + i * 0.28, y + 0.06 + layer * 0.075, 0.05 - layer * 0.02]} material={gold} castShadow geometry={geo('goldBar', () => new THREE.BoxGeometry(0.25, 0.07, 0.12))} />
          )),
        ),
      )}
      {Array.from({ length: 8 }, (_, i) => (
        <group key={i} position={[-1.0 + i * 0.28, 2.03 + (i % 3 === 1 ? 0.06 : 0), 0.05]}>
          <mesh material={cash} castShadow geometry={geo('cashBrick', () => new THREE.BoxGeometry(0.22, 0.1, 0.12))} />
          <mesh material={band} geometry={geo('cashBand', () => new THREE.BoxGeometry(0.05, 0.104, 0.124))} />
        </group>
      ))}
    </group>
  );
};

const MoneySack: React.FC<{ p: [number, number, number]; s?: number }> = ({ p, s = 1 }) => (
  <group position={p} scale={s}>
    <mesh position={[0, 0.3, 0]} scale={[1, 0.85, 0.9]} castShadow receiveShadow material={plain('#C9A77A', { roughness: 0.95 })} geometry={geo('sack', () => new THREE.SphereGeometry(0.36, 24, 18))} />
    <mesh position={[0, 0.63, 0]} castShadow material={plain('#B8956A', { roughness: 0.95 })} geometry={geo('sackNeck', () => new THREE.CylinderGeometry(0.06, 0.14, 0.14, 14))} />
    <mesh position={[0, 0.6, 0]} rotation={[Math.PI / 2, 0, 0]} material={plain('#7A4F22')} geometry={geo('sackTie', () => new THREE.TorusGeometry(0.09, 0.018, 8, 20))} />
    <Sign p={[0, 0.3, 0.31]} w={0.26} h={0.26} text="$" bg="#C9A77A" fg="#5E3A16" depth={0} border={null} font="sfx" />
  </group>
);

const Set: React.FC<{ f: number }> = ({ f }) => {
  const floor = surface('vaultFloor', slabs({ base: '#6E6A66', seed: 23 }), { bumpScale: 0.4, roughness: 0.42, envMapIntensity: 1.2 });
  const wallMat = once('vaultWall', () => {
    const t = steelTex();
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(3, 1.4);
    return new THREE.MeshStandardMaterial({ map: t, metalness: 0.45, roughness: 0.5 });
  });
  const pulse = 1 + 0.3 * Math.exp(-Math.abs(f - DROP) / 4) + 0.25 * Math.exp(-Math.abs(f - TIE) / 5);
  return (
    <>
      <color attach="background" args={['#07080C']} />
      <fogExp2 attach="fog" args={['#0C0E14', 0.04]} />
      {/* light: a warm spot on the bag, warm cage lamps, a cool rim from the back, a soft front fill */}
      <spotLight position={[0.4, 6.2, 2.4]} target-position={[0, 0.6, 0]} angle={0.5} penumbra={0.6} color="#FFF0D8" intensity={140 * pulse} distance={0} decay={2} castShadow shadow-mapSize={[2048, 2048]} shadow-bias={-0.0004} shadow-radius={3} />
      <directionalLight position={[-3, 3.5, 5]} color="#FFD7A8" intensity={0.55} />
      <directionalLight position={[3, 4, -5]} color="#7C9CFF" intensity={1.0} />
      <hemisphereLight args={['#3A4060', '#1A120C', 0.3]} />
      <Cone from={[0.4, 6.2, 2.4]} to={[0, 0, 0]} r={1.9} r0={0.12} color="#FFE8C0" k={0.16} />
      {[-2.6, 0, 2.6].map((x) => (
        <group key={x}>
          <pointLight position={[x, 3.5, -2.2]} color="#FFC27A" intensity={4.5} distance={0} decay={2} />
          <Halo p={[x, 3.6, -2.2]} s={0.5} c="#FFD39A" i={0.9} />
          <mesh position={[x, 3.75, -2.2]} material={plain('#24272E', { metalness: 0.6, roughness: 0.4 })} geometry={geo('lampCage', () => new THREE.CylinderGeometry(0.16, 0.22, 0.22, 12, 1, true))} />
        </group>
      ))}
      {/* floor, walls */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, -1]} geometry={geo('vaultFloorGeo', () => metric(new THREE.PlaneGeometry(14, 12), 2))} material={floor} receiveShadow />
      <mesh position={[0, 2.5, -4.5]} material={wallMat} receiveShadow geometry={geo('vaultBack', () => new THREE.PlaneGeometry(14, 5))} />
      {[-1, 1].map((s) => (
        <mesh key={s} position={[s * 5.2, 2.5, -1.5]} rotation={[0, -s * Math.PI / 2, 0]} material={wallMat} receiveShadow geometry={geo('vaultSide', () => new THREE.PlaneGeometry(9, 5))} />
      ))}
      <mesh position={[0, 4.6, -1.5]} rotation={[Math.PI / 2, 0, 0]} material={plain('#1C1F26', { roughness: 0.9 })} geometry={geo('vaultCeil', () => new THREE.PlaneGeometry(14, 9))} />
      <VaultDoor />
      <Shelves />
      {/* a red laser grid across the shelves, for the heist look */}
      {Array.from({ length: 5 }, (_, i) => (
        <mesh key={i} position={[2.5, 1.2, -3.7 + 0.02 * i]} rotation={[0, 0, (i % 2 ? 1 : -1) * (0.35 + 0.1 * i)]} material={plain('#FF2A2A', { emissive: '#FF1A1A', emissiveIntensity: 2.5, transparent: true, opacity: 0.75 })} geometry={geo('laser', () => new THREE.CylinderGeometry(0.006, 0.006, 3.2, 6))} />
      ))}
      <MoneySack p={[-2.7, 0, -1.4]} />
      <MoneySack p={[-2.15, 0, -2.0]} s={0.8} />
      <MoneySack p={[3.0, 0, -1.2]} s={0.9} />
      {/* velvet rope stands */}
      {[-1.7, 1.7].map((x) => (
        <group key={x} position={[x, 0, -2.8]}>
          <mesh position={[0, 0.5, 0]} material={plain('#D9A63A', { metalness: 0.85, roughness: 0.3 })} castShadow geometry={geo('ropePost', () => new THREE.CylinderGeometry(0.03, 0.03, 1.0, 12))} />
          <mesh position={[0, 0.02, 0]} material={plain('#D9A63A', { metalness: 0.85, roughness: 0.3 })} geometry={geo('ropeBase', () => new THREE.CylinderGeometry(0.14, 0.16, 0.04, 20))} />
        </group>
      ))}
      <mesh material={plain('#8E1B2A', { roughness: 0.6 })} castShadow geometry={geo('rope', () => new THREE.TubeGeometry(new THREE.CatmullRomCurve3([v(-1.7, 0.95, -2.8), v(-0.85, 0.72, -2.8), v(0, 0.64, -2.8), v(0.85, 0.72, -2.8), v(1.7, 0.95, -2.8)]), 40, 0.025, 8, false))} />
    </>
  );
};

export const bag: ClipDef<Props> = {
  id: 'joke-bag-3d',
  set: 'custom',
  Set,
  envAt: [0, 1.4, 1.8],
  remap: makeRemap(),
  character: 'blender',
  cast: [({ f, t }) => dean(f, t), ({ f, t }) => dylan(f, t)],
  camera: camDef(
    {
      az: [[0, 0], [DROP, 0], [POP.dean, -6], [POP.connor, 2], [POP.dylan, 7], [TIE, 2], [165, -2]],
      y: [[0, 1.9], [DROP, 1.8], [POP.dean, 1.65], [TIE, 1.6], [CARD, 1.7], [165, 1.75]],
      dist: [[0, 8.2], [DROP, 8.0], [POP.dean + 2, 6.7], [POP.connor + 2, 6.4], [POP.dylan, 6.3], [TIE + 2, 5.9], [CARD - 6, 6.2], [165, 7.0]],
      ty: [[0, 1.6], [DROP, 1.2], [POP.dean, 1.35], [TIE, 1.4], [165, 1.35]],
      tx: [[0, 0], [POP.dean + 2, -0.12], [POP.connor + 2, 0], [POP.dylan + 2, 0.08], [TIE, 0], [165, 0]],
      tz: [[0, 0], [165, 0]],
      fov: [[0, 40], [165, 40]],
    },
    [[DROP, 0.9], [TIE, 0.45]],
    [DROP, TIE],
  ),
  state: ({ f, t }: Shot) => ({ body: connor(f, t), props: { f } }),
  Props: BagProps,
  words: [
    { f: 4, text: '3-WAY TIE.', x: 540, y: 560, size: 120, rot: -4, color: '#FFE2B8', dur: 16 },
    { f: DROP, text: 'THUD!', x: 540, y: 1560, size: 150, rot: 5, dur: 12 },
    { f: 30, text: 'THE BAG.', x: 540, y: 520, size: 150, rot: -5, color: '#FFD064', dur: 14 },
    { f: POP.dean + 1, text: 'POP!', x: 300, y: 820, size: 100, rot: -10, color: '#FFD3E2', dur: 10 },
    { f: POP.connor + 1, text: 'POP!', x: 560, y: 700, size: 100, rot: 6, color: '#CFE0FF', dur: 10 },
    { f: POP.dylan + 1, text: 'POP!', x: 800, y: 820, size: 100, rot: 10, color: '#BFF2EF', dur: 6 },
    { f: TIE + 1, text: 'TIED UP!', x: 540, y: 560, size: 160, rot: -5, color: '#FFD064', dur: 24 },
  ],
  shorts: true,
  cardLift: 0.2,
  card: { kind: 'ribbon', title: 'THE BAG', start: CARD, pts: '=', unit: 'TIED', caption: 'DEAN = CONNOR = DYLAN', color: KRAFT, dark: KRAFT_D, light: '#FFE2B8' },
  fx: fxHits([[DROP, 0.8], [TIE, 0.7]], { bloom: 0.9 }),
};
