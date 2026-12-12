import React from 'react';
import * as THREE from 'three';
import { RigView } from '../blender/rig';
import { E, Key, keys, noise1, rng, seg } from '../kit/math';
import { ArmPose, blendArm, v } from '../kit/moves';
import { BodySpec, faceTimeline, makeRemap } from '../kit/rig';
import { CastView, ClipDef, Shot } from '../kit/stage';
import { ARM, Box, Cyl, Sign, bodyOf, camDef, fxHits, reach, sitAt } from './kit';
import { FONTS, Halo, Puff, Puffs, geo, metric, neonTex, once, picture, plain, stucco, surface } from './look';

// joke-besties-3d · 3 AM Besties. A diner at night: the OPEN / 24/7 neon
// flickers on (4-13) and the clock ticks over to 3:00. Connor slides into the
// booth from the left (20), his friend from the right (22). A mountain of fries
// in a 24 bucket drops onto the table (THUD 46), they both hop. They munch,
// taking turns (54-80), pick up their sodas, lean in and clink (CLINK! 90), a
// heart pops up between them (102). Card at 120: FRIENDS SINCE 3:00 AM.

const NEON = [[4, 1], [6, 0], [8, 1], [11, 0], [13, 1]] as const;
const IN = { connor: 20, friend: 22 };
const DROP = 39;
const THUD = 46;
const GRABS = { connor: [54, 66], friend: [58, 70] };
const CUPS = 80;
const RAISE = 84;
const CLINK = 90;
const HEART = 102;
const CARD = 120;

const SEAT_Z = -0.5;
const TABLE_Z = 0.12;
const TOP = 0.76;
const SEAT_X = 0.44;
const BUCKET = v(0, TOP, TABLE_Z - 0.02);
const CLINK_AT = v(0, 1.3, 0.12);
const BLUE = '#2F66E6';

type Who = 'connor' | 'friend';
const SIDE: Record<Who, number> = { connor: -1, friend: 1 };
/** the hand on the inside of the booth (Connor's left, his friend's right) */
const INNER: Record<Who, 'L' | 'R'> = { connor: 'L', friend: 'R' };
const OUTER: Record<Who, 'L' | 'R'> = { connor: 'R', friend: 'L' };

// ---------------------------------------------------------------- the two of them
const eat: ArmPose = { at: [0.05, 0.6, 0.3], axis: [0, 1, 0], pole: [1, -0.6, -0.25], shape: 'grip', palm: [0, 0, 1] };
const faces: Record<Who, (t: number) => ReturnType<ReturnType<typeof faceTimeline>>> = {
  connor: faceTimeline([[0, 'smile'], [THUD - 1, 'wow'], [THUD + 4, 'happy'], [56, 'grin'], [64, 'happy'], [68, 'grin'], [76, 'happy'], [RAISE, 'grin'], [CLINK, 'happy'], [HEART, 'grin']], { blinks: [34, 50, 96, 112, 140] }),
  friend: faceTimeline([[0, 'smile'], [THUD - 1, 'wow'], [THUD + 4, 'grin'], [60, 'happy'], [66, 'grin'], [72, 'happy'], [RAISE, 'grin'], [CLINK, 'happy'], [HEART, 'grin']], { blinks: [38, 62, 100, 118, 146] }),
};

/** where each of them puts a cup down and picks it up */
const cupSpot = (who: Who) => v(SIDE[who] * 0.24, TOP + 0.085, TABLE_Z + 0.24);
/** the rest spot for a hand on the table */
const tableSpot = (who: Who, hand: 'inner' | 'outer') => v(SIDE[who] * SEAT_X + (hand === 'inner' ? -SIDE[who] : SIDE[who]) * 0.2, TOP + 0.03, TABLE_Z - 0.06);

/** 0 still sliding in, 1 seated in place */
const inK = (who: Who, t: number) => E.out(seg(t, IN[who], IN[who] + 12));
/** the inner hand: 0 resting, eating cycles, then the cup */
const eatK = (who: Who, t: number) => GRABS[who].reduce((a, g) => a + E.inOut(seg(t, g + 4, g + 8)) * (1 - E.inOut(seg(t, g + 11, g + 15))), 0);
const grabK = (who: Who, t: number) => GRABS[who].reduce((a, g) => a + (t < g + 8 ? E.inOut(seg(t, g, g + 4)) : 0), 0);
const cupK = (t: number) => E.inOut(seg(t, CUPS, CUPS + 3));
const raiseK = (t: number) => E.inOut(seg(t, RAISE, CLINK)) * (1 - 0.35 * E.inOut(seg(t, HEART + 6, HEART + 16)));

const diner = (who: Who, t: number): BodySpec => {
  const s = SIDE[who];
  const k = inK(who, t);
  const slide = s * 1.5 * (1 - k);
  const sit = sitAt(s * SEAT_X + slide, SEAT_Z, 0, 0.46, 0, 0.5, 0.13);
  const hop = 0.05 * Math.sin(Math.PI * seg(t, THUD + (who === 'friend' ? 1 : 0), THUD + 7)) + 0.025 * Math.sin(Math.PI * seg(t, IN[who] + 10, IN[who] + 14));
  const lean = E.inOut(seg(t, RAISE + 2, CLINK)) * (1 - E.inOut(seg(t, CLINK + 2, CLINK + 12)));
  const pelvis = sit.pelvis.clone().add(v(-s * 0.04 * lean, hop, 0));
  const fc = faces[who](t);
  const e = eatK(who, t);
  const toThem = t >= RAISE - 2 ? 1 : 0;
  const glance = Math.sin(Math.PI * seg(t, who === 'connor' ? 72 : 76, who === 'connor' ? 82 : 84));
  const atFries = E.inOut(seg(t, DROP, THUD)) * (1 - E.inOut(seg(t, THUD + 6, THUD + 12)));
  fc.gaze = toThem ? [-s * 0.5, 0.05] : atFries ? [0, -0.35] : [0, 0];
  const b = bodyOf({
    pelvis,
    torso: [0.08 + 0.06 * e + 0.1 * atFries - 0.04 * lean, -s * 0.12 * lean + noise1(t * 0.07, s + 3) * 0.03, -s * 0.12 * lean],
    armL: who === 'connor' ? blendArm(ARM.hang, eat, e) : ARM.hang,
    armR: who === 'friend' ? blendArm(ARM.hang, eat, e) : ARM.hang,
    feet: sit.feet,
    head: [0.2 * atFries - 0.08 * e, -s * (0.32 * Math.max(lean, 0.6 * raiseK(t)) + 0.25 * glance), -s * 0.08 * lean],
    face: fc,
    shrug: 0.12 + 0.12 * e,
  });
  // hands on the table once they're in; the inner hand goes for fries and then the cup
  const rest = E.inOut(seg(t, IN[who] + 8, IN[who] + 14));
  if (rest > 0) reach(b, OUTER[who], tableSpot(who, 'outer').add(v(slide, 0, 0)), rest, 'open');
  const inner = INNER[who];
  if (t < CUPS) {
    const g = grabK(who, t);
    const goal = tableSpot(who, 'inner').lerp(BUCKET.clone().add(v(s * 0.05, 0.26, 0.02)), g).add(v(slide, 0, 0));
    if (rest > 0) reach(b, inner, goal, rest * (1 - e), g > 0.3 ? 'grip' : 'open');
  } else {
    const c = cupK(t);
    const r = raiseK(t);
    const goal = tableSpot(who, 'inner').lerp(cupSpot(who), c).lerp(CLINK_AT.clone().add(v(s * 0.07, 0, 0)), r);
    reach(b, inner, goal, 1, c > 0.5 ? 'grip' : 'open');
  }
  return b;
};

// ---------------------------------------------------------------- the bucket, the fries, the cups
const stripes = (key: string, label: string | null) =>
  picture(key, 512, 256, (c, w, h) => {
    c.fillStyle = '#FFFFFF';
    c.fillRect(0, 0, w, h);
    c.fillStyle = '#E2384D';
    for (let x = 0; x < w; x += 64) c.fillRect(x, 0, 32, h);
    if (label) {
      for (const cx of [w * 0.25, w * 0.75]) {
        c.fillStyle = '#FFFFFF';
        c.beginPath();
        c.arc(cx, h * 0.52, 62, 0, Math.PI * 2);
        c.fill();
        c.strokeStyle = '#341720';
        c.lineWidth = 6;
        c.stroke();
        c.fillStyle = '#E2384D';
        c.font = `70px ${FONTS.title}`;
        c.textAlign = 'center';
        c.textBaseline = 'middle';
        c.fillText(label, cx, h * 0.56);
      }
    }
  });
const FRIES = (() => {
  const r = rng(240);
  return Array.from({ length: 46 }, () => {
    const a = r() * Math.PI * 2;
    const d = Math.sqrt(r()) * 0.13;
    return { x: Math.cos(a) * d, z: Math.sin(a) * d, h: 0.13 + r() * 0.12, rx: Math.sin(a) * d * 2.6 + (r() - 0.5) * 0.3, rz: -Math.cos(a) * d * 2.6 + (r() - 0.5) * 0.3, tone: r() };
  });
})();
const fryMat = (tone: number) => plain(tone < 0.5 ? '#F7C94B' : '#FFD964', { roughness: 0.55, emissive: '#5A3A08', emissiveIntensity: 0.25 });
const Bucket: React.FC<{ f: number; eaten: number }> = ({ f, eaten }) => {
  const box = once('bstBucket', () => new THREE.MeshStandardMaterial({ map: stripes('bst-bucket', '24'), roughness: 0.5 }));
  const y = keys([[0, 3.6], [DROP, 3.6], [THUD, 0, E.in]], f);
  const sq = f >= THUD ? 0.16 * Math.exp(-(f - THUD) / 3) * Math.cos((f - THUD) * 1.3) : 0;
  return (
    <group position={BUCKET.clone().add(v(0, y, 0))} scale={[1 + sq * 0.6, 1 - sq, 1 + sq * 0.6]}>
      <mesh position={[0, 0.13, 0]} material={box} castShadow receiveShadow geometry={geo('bstBucketGeo', () => new THREE.CylinderGeometry(0.18, 0.13, 0.26, 40, 1, true))} />
      <mesh position={[0, 0.005, 0]} material={plain('#E2384D', { roughness: 0.5 })} geometry={geo('bstBucketBase', () => new THREE.CylinderGeometry(0.13, 0.13, 0.01, 40))} />
      <mesh position={[0, 0.26, 0]} rotation={[Math.PI / 2, 0, 0]} material={plain('#FFFFFF', { roughness: 0.45 })} geometry={geo('bstBucketRim', () => new THREE.TorusGeometry(0.18, 0.008, 8, 48))} />
      {/* the mountain: a golden mound with fries sticking out every way */}
      <mesh position={[0, 0.24, 0]} scale={[1, 0.75, 1]} material={fryMat(0.7)} geometry={geo('bstMound', () => new THREE.SphereGeometry(0.175, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2))} />
      {FRIES.slice(eaten).map((p, i) => (
        <mesh key={i} position={[p.x, 0.26 + p.h / 2, p.z]} rotation={[p.rx, 0, p.rz]} material={fryMat(p.tone)} castShadow geometry={geo('bstFry', () => new THREE.BoxGeometry(0.018, 1, 0.018))} scale={[1, p.h, 1]} />
      ))}
    </group>
  );
};
const Cup: React.FC = () => {
  const wall = once('bstCup', () => new THREE.MeshStandardMaterial({ map: stripes('bst-cup', null), roughness: 0.45 }));
  return (
    <group>
      <mesh material={wall} castShadow geometry={geo('bstCupGeo', () => new THREE.CylinderGeometry(0.05, 0.038, 0.17, 28))} />
      <mesh position={[0, 0.09, 0]} material={plain('#F4F4F6', { roughness: 0.35 })} geometry={geo('bstLid', () => new THREE.CylinderGeometry(0.053, 0.053, 0.014, 28))} />
      <mesh position={[0.012, 0.16, 0]} rotation={[0, 0, -0.18]} material={plain('#E2384D', { roughness: 0.4 })} geometry={geo('bstStraw', () => new THREE.CylinderGeometry(0.006, 0.006, 0.16, 8))} />
    </group>
  );
};
const heartGeo = () =>
  geo('bstHeart', () => {
    const s = new THREE.Shape();
    s.moveTo(0, -0.7);
    s.bezierCurveTo(-0.9, -0.1, -0.85, 0.65, -0.32, 0.68);
    s.bezierCurveTo(-0.08, 0.7, 0, 0.45, 0, 0.36);
    s.bezierCurveTo(0, 0.45, 0.08, 0.7, 0.32, 0.68);
    s.bezierCurveTo(0.85, 0.65, 0.9, -0.1, 0, -0.7);
    return new THREE.ExtrudeGeometry(s, { depth: 0.25, bevelEnabled: true, bevelSize: 0.1, bevelThickness: 0.1, bevelSegments: 4 }).translate(0, 0, -0.125);
  });

type Props = { f: number };
const BestiesProps: React.FC<{ shot: Shot; props: Props; rig?: RigView; cast?: CastView[] }> = ({ props: { f }, rig, cast }) => {
  const rigs: Record<Who, RigView | undefined> = { connor: rig, friend: cast?.[0]?.rig };
  const eaten = Math.min(10, Math.floor(Math.max(0, f - 56) / 3.2));
  const puffs: Puff[] = [-1, 1].map((s) => ({ at: v(s * 0.2, TOP + 0.02, TABLE_Z), f0: THUD, dir: v(s * 0.9, 0.3, 0.4), life: 16, size: 0.08, grow: 2.4, alpha: 0.3, n: 4, rise: 0.2, seed: 61 + s }));
  const steam: Puff[] = [0, 1, 2, 3, 4].map((i) => ({ at: v(-0.06 + 0.06 * (i % 3), TOP + 0.5, TABLE_Z), f0: THUD + 4 + i * 6, dir: v(0, 0.35, 0), life: 22, size: 0.05, grow: 2.4, alpha: 0.28, n: 2, rise: 0.4, seed: 70 + i }));
  const heart = E.back(seg(f, HEART, HEART + 10));
  return (
    <>
      <Bucket f={f} eaten={eaten} />
      <Puffs f={f} puffs={[...puffs, ...steam]} tint={[1.1, 1.08, 1.05]} />
      {(['connor', 'friend'] as Who[]).map((who) => {
        const hand = rigs[who]?.sockets[INNER[who]];
        const held = f >= CUPS + 2 && hand;
        // a fry on its way to the mouth
        const fry = GRABS[who].some((g) => f >= g + 3 && f < g + 10) && hand;
        const chew = GRABS[who].reduce((a, g) => (f >= g + 3 && f < g + 10 ? 1 - seg(f, g + 7, g + 10) : a), 0);
        return (
          <React.Fragment key={who}>
            {held ? (
              <group position={hand.pos.clone().add(v(0, -0.02, 0.01))}>
                <Cup />
              </group>
            ) : (
              <group position={cupSpot(who)}>
                <Cup />
              </group>
            )}
            {fry && (
              <group position={hand.pos} quaternion={hand.q}>
                <mesh position={[0, 0.06 * chew, 0.02]} scale={[1, 0.15 * chew + 0.01, 1]} material={fryMat(0.2)} geometry={geo('bstFry', () => new THREE.BoxGeometry(0.018, 1, 0.018))} />
              </group>
            )}
          </React.Fragment>
        );
      })}
      {/* CLINK: a spark where the cups meet */}
      {f >= CLINK && f < CLINK + 9 && <Halo p={CLINK_AT.clone().add(v(0, 0.12, 0.05))} s={0.55 * (1 - seg(f, CLINK, CLINK + 9))} c="#FFF3B0" i={1.6} id="bstSpark" />}
      {heart > 0.01 && (
        <group position={[0, 1.78 + 0.03 * Math.sin((f - HEART) * 0.25), 0.1]} rotation={[0, 0.25 * Math.sin((f - HEART) * 0.12), 0]} scale={0.13 * heart}>
          <mesh material={plain('#FF5FA2', { roughness: 0.3, emissive: '#FF2F7A', emissiveIntensity: 0.45 })} castShadow geometry={heartGeo()} />
        </group>
      )}
      {/* Connor's name tag */}
      {rig?.head && f >= IN.connor + 8 && (
        <group position={[rig.head.pos.x, rig.head.pos.y + 0.42, rig.head.pos.z + 0.05]} scale={E.back(seg(f, IN.connor + 8, IN.connor + 14))}>
          <Sign w={0.5} h={0.17} text="CONNOR" bg={BLUE} fg="#FFFFFF" depth={0.03} glow={0.25} radius={40} />
        </group>
      )}
    </>
  );
};

// ---------------------------------------------------------------- the diner
const cityTex = () =>
  picture('bst-city', 1024, 640, (c, w, h, r) => {
    const g = c.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#080B22');
    g.addColorStop(1, '#22193E');
    c.fillStyle = g;
    c.fillRect(0, 0, w, h);
    for (let i = 0; i < 90; i++) {
      c.fillStyle = `rgba(255,255,255,${0.3 + r() * 0.6})`;
      c.fillRect(r() * w, r() * h * 0.45, 2, 2);
    }
    let x = 0;
    while (x < w) {
      const bw = 50 + r() * 90;
      const bh = 120 + r() * 250;
      c.fillStyle = `rgb(${16 + r() * 12},${18 + r() * 12},${38 + r() * 18})`;
      c.fillRect(x, h - bh, bw, bh);
      for (let yy = h - bh + 12; yy < h - 8; yy += 20)
        for (let xx = x + 8; xx < x + bw - 8; xx += 16)
          if (r() < 0.22) {
            c.fillStyle = r() < 0.7 ? '#FFD38A' : '#9CC8FF';
            c.fillRect(xx, yy, 7, 10);
          }
      x += bw + 6;
    }
  });
const floorTex = () =>
  picture('bst-floor', 512, 512, (c, w, h) => {
    const n = 8;
    for (let i = 0; i < n; i++)
      for (let j = 0; j < n; j++) {
        c.fillStyle = (i + j) % 2 ? '#1E1A24' : '#E8E2EA';
        c.fillRect((i * w) / n, (j * h) / n, w / n, h / n);
      }
  });
const neonOn = (f: number) => {
  let on = 0;
  for (const [k, o] of NEON) if (f >= k) on = o;
  return on;
};
const Clock: React.FC<{ f: number }> = ({ f }) => {
  const m = keys([[0, -30], [2, -30], [4, -24, E.back], [6, -24], [8, -18, E.back], [10, -18], [12, -12, E.back], [14, -12], [16, -6, E.back], [18, -6], [20, 0, E.back]] as Key[], f);
  const face = once('bstClockFace', () =>
    new THREE.MeshStandardMaterial({
      roughness: 0.6,
      map: picture('bst-clock', 256, 256, (c, w, h) => {
        c.fillStyle = '#FFFDF6';
        c.beginPath();
        c.arc(w / 2, h / 2, w / 2 - 2, 0, Math.PI * 2);
        c.fill();
        c.fillStyle = '#341720';
        for (let i = 0; i < 12; i++) {
          const a = (i / 12) * Math.PI * 2;
          c.fillRect(w / 2 + Math.sin(a) * 100 - 4, h / 2 - Math.cos(a) * 100 - 4, 8, 8);
        }
        c.font = `30px ${FONTS.title}`;
        c.textAlign = 'center';
        c.fillStyle = BLUE;
        c.fillText('AM', w / 2, h * 0.72);
      }),
    }),
  );
  return (
    <group>
      <mesh rotation={[Math.PI / 2, 0, 0]} material={plain('#2B2236', { roughness: 0.4, metalness: 0.4 })} geometry={geo('bstClockRim', () => new THREE.CylinderGeometry(0.24, 0.24, 0.05, 40))} />
      <mesh position={[0, 0, 0.027]} material={face} geometry={geo('bstClockGeo', () => new THREE.CircleGeometry(0.22, 40))} />
      <group position={[0, 0, 0.035]} rotation={[0, 0, -Math.PI / 2]}>
        <mesh position={[0, 0.055, 0]} material={plain('#341720')} geometry={geo('bstHourHand', () => new THREE.BoxGeometry(0.018, 0.11, 0.006))} />
      </group>
      <group position={[0, 0, 0.042]} rotation={[0, 0, (-m * Math.PI) / 180]}>
        <mesh position={[0, 0.08, 0]} material={plain('#341720')} geometry={geo('bstMinHand', () => new THREE.BoxGeometry(0.012, 0.16, 0.006))} />
      </group>
    </group>
  );
};
const Booth: React.FC = () => {
  const vinyl = plain('#C9242E', { roughness: 0.35, metalness: 0.05 });
  const vinylD = plain('#9E1B24', { roughness: 0.4 });
  return (
    <group position={[0, 0, SEAT_Z]}>
      <Box p={[0, 0.2, 0.02]} s={[2.4, 0.4, 0.56]} c="#3A2230" r={0.03} />
      <mesh position={[0, 0.43, 0.04]} material={vinyl} castShadow receiveShadow geometry={geo('bstSeat', () => new THREE.BoxGeometry(2.4, 0.1, 0.54))} />
      {[-0.9, -0.3, 0.3, 0.9].map((x) => (
        <mesh key={x} position={[x, 0.82, -0.25]} rotation={[-0.08, 0, 0]} material={vinyl} castShadow receiveShadow geometry={geo('bstBackPad', () => new THREE.BoxGeometry(0.58, 0.66, 0.14))} />
      ))}
      <mesh position={[0, 0.8, -0.34]} material={vinylD} geometry={geo('bstBackFrame', () => new THREE.BoxGeometry(2.44, 0.8, 0.08))} />
      <Box p={[0, 1.22, -0.3]} s={[2.46, 0.05, 0.2]} c="#C0C4CC" r={0.02} o={{ m: 0.9, r: 0.25 }} />
    </group>
  );
};
const Table: React.FC = () => (
  <group position={[0, 0, TABLE_Z]}>
    <Box p={[0, TOP - 0.02, 0]} s={[1.7, 0.04, 0.78]} c="#F2EEF4" r={0.015} o={{ r: 0.3 }} />
    <Box p={[0, TOP - 0.02, 0]} s={[1.72, 0.03, 0.8]} c="#BFC4CE" r={0.01} o={{ m: 0.9, r: 0.25 }} />
    <Cyl p={[0, (TOP - 0.04) / 2, 0]} r={0.05} h={TOP - 0.04} c="#BFC4CE" o={{ m: 0.9, r: 0.25 }} />
    <Cyl p={[0, 0.015, 0]} r={0.26} h={0.03} c="#9EA4AE" o={{ m: 0.9, r: 0.3 }} />
    {/* napkin box, salt and pepper, ketchup */}
    <Box p={[-0.68, TOP + 0.06, -0.24]} s={[0.12, 0.1, 0.08]} c="#C0C4CC" r={0.01} o={{ m: 0.85, r: 0.25 }} />
    <Box p={[-0.68, TOP + 0.12, -0.24]} s={[0.09, 0.03, 0.05]} c="#FFFFFF" r={0.005} />
    {[-0.5, -0.44].map((x, i) => (
      <Cyl key={x} p={[x, TOP + 0.05, -0.27]} r={0.02} h={0.09} c={i ? '#3A2A22' : '#FFFFFF'} o={{ r: 0.3 }} />
    ))}
    <Cyl p={[0.68, TOP + 0.09, -0.24]} r={0.032} h={0.17} c="#C9242E" o={{ r: 0.3 }} />
    <Cyl p={[0.68, TOP + 0.19, -0.24]} r={0.012} h={0.04} c="#FFFFFF" />
  </group>
);

const Set: React.FC<{ f: number }> = ({ f }) => {
  const wall = surface('bstWall', stucco('#4A2E52', 27), { bumpScale: 0.35, roughness: 0.92 });
  const tiles = once('bstFloor', () => {
    const t = floorTex();
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(4, 4);
    return new THREE.MeshStandardMaterial({ map: t, roughness: 0.35, envMapIntensity: 0.8 });
  });
  const on = neonOn(f);
  const pink = once('bstNeonOpen', () => new THREE.MeshBasicMaterial({ map: neonTex('OPEN', '#FF4FA8', { w: 1024, h: 300, font: 'title' }), color: new THREE.Color(2.6, 2.3, 2.4), transparent: true, depthWrite: false }));
  const cyan = once('bstNeon247', () => new THREE.MeshBasicMaterial({ map: neonTex('24/7', '#3FE0FF', { w: 1024, h: 300, font: 'title' }), color: new THREE.Color(2.2, 2.6, 2.7), transparent: true, depthWrite: false }));
  const city = once('bstCity', () => new THREE.MeshBasicMaterial({ map: cityTex() }));
  return (
    <>
      <color attach="background" args={['#120C1C']} />
      {/* light: warm pendants over the table, the neon's pink and cyan from the window behind them */}
      <hemisphereLight args={['#8A76B8', '#2A1A22', 0.9]} />
      <directionalLight position={[1.2, 3.2, 3.4]} color="#FFE6C8" intensity={1.3} castShadow shadow-mapSize={[2048, 2048]} shadow-bias={-0.0004} />
      {[-0.55, 0.55].map((x) => (
        <React.Fragment key={x}>
          <pointLight position={[x, 1.95, TABLE_Z]} color="#FFC98A" intensity={5.5} distance={0} decay={2} castShadow />
          <group position={[x, 2.05, TABLE_Z]}>
            <mesh material={plain('#2B2236', { roughness: 0.4, metalness: 0.6, side: THREE.DoubleSide })} geometry={geo('bstShade', () => new THREE.CylinderGeometry(0.06, 0.18, 0.16, 24, 1, true))} />
            <mesh position={[0, -0.05, 0]} material={plain('#FFF0D0', { emissive: '#FFD9A0', emissiveIntensity: 3 })} geometry={geo('bstBulb', () => new THREE.SphereGeometry(0.045, 12, 8))} />
            <Cyl p={[0, 0.5, 0]} r={0.006} h={0.9} c="#2B2236" />
          </group>
          <Halo p={[x, 1.98, TABLE_Z]} s={0.5} c="#FFC98A" i={0.5} id={`bstPend${x}`} />
        </React.Fragment>
      ))}
      <pointLight position={[-0.5, 1.9, -1.0]} color="#FF4FA8" intensity={on * 3.5} distance={0} decay={2} />
      <pointLight position={[0.5, 1.6, -1.0]} color="#3FE0FF" intensity={on * 3} distance={0} decay={2} />
      <pointLight position={[0, 1.6, 2.6]} color="#C8B8FF" intensity={3} distance={0} decay={2} />
      <mesh rotation={[-Math.PI / 2, 0, 0]} material={tiles} receiveShadow geometry={geo('bstFloorGeo', () => new THREE.PlaneGeometry(8, 8))} />
      {/* the back wall with the big window */}
      <group position={[0, 0, -1.22]}>
        <mesh position={[0, 0.5, 0]} material={wall} receiveShadow geometry={geo('bstWallLow', () => metric(new THREE.PlaneGeometry(8, 1), 1.6))} />
        <mesh position={[0, 2.95, 0]} material={wall} receiveShadow geometry={geo('bstWallHigh', () => metric(new THREE.PlaneGeometry(8, 0.9), 1.6))} />
        {[-1, 1].map((s) => (
          <mesh key={s} position={[s * 2.55, 1.75, 0]} material={wall} receiveShadow geometry={geo('bstWallSide', () => metric(new THREE.PlaneGeometry(2.9, 1.6), 1.6))} />
        ))}
        <mesh position={[0, 1.75, -0.4]} material={city} geometry={geo('bstView', () => new THREE.PlaneGeometry(3.2, 1.9))} />
        {/* window frame and mullions */}
        {[-1.1, 0, 1.1].map((x) => (
          <Box key={x} p={[x, 1.75, 0.02]} s={[0.06, 1.6, 0.06]} c="#2B2236" r={0.01} />
        ))}
        {[0.95, 2.55].map((y) => (
          <Box key={y} p={[0, y, 0.02]} s={[2.3, 0.06, 0.08]} c="#2B2236" r={0.01} />
        ))}
        {/* the neon */}
        <mesh position={[0, 2.12, 0.05]} material={pink} visible={on > 0}>
          <planeGeometry args={[0.95, 0.28]} />
        </mesh>
        <mesh position={[0, 1.78, 0.05]} material={cyan} visible={on > 0}>
          <planeGeometry args={[0.8, 0.24]} />
        </mesh>
        <mesh position={[0, 2.12, 0.04]} material={plain('#5A3A5A', { roughness: 0.6, transparent: true, opacity: 0.4 })} visible={on === 0}>
          <planeGeometry args={[0.85, 0.2]} />
        </mesh>
        {on > 0 && <Halo p={[0, 1.98, 0.1]} s={1.2} c="#FF6FC0" i={0.35} id="bstNeonGlow" />}
        <group position={[1.35, 2.7, 0.04]}>
          <Clock f={f} />
        </group>
      </group>
      <Booth />
      <Table />
      {/* a counter with stools off to the left, a jukebox to the right */}
      <group position={[-2.3, 0, 0.3]}>
        <Box p={[0, 0.5, 0]} s={[0.6, 1.0, 2.0]} c="#E8E2EA" r={0.03} />
        <Box p={[0, 1.02, 0]} s={[0.7, 0.05, 2.1]} c="#C9242E" r={0.02} o={{ r: 0.35 }} />
      </group>
      <group position={[2.15, 0, -0.75]}>
        <Box p={[0, 0.7, 0]} s={[0.7, 1.4, 0.45]} c="#7254DC" r={0.12} o={{ r: 0.4 }} />
        <mesh position={[0, 1.05, 0.23]} material={plain('#FFD064', { emissive: '#FFB040', emissiveIntensity: 1.2 })} geometry={geo('bstJuke', () => new THREE.CircleGeometry(0.22, 32, 0, Math.PI))} />
      </group>
    </>
  );
};

export const besties: ClipDef<Props> = {
  id: 'joke-besties-3d',
  set: 'custom',
  Set,
  envAt: [0, 1.2, 1.6],
  remap: makeRemap(),
  character: 'blender',
  cast: [({ t }) => diner('friend', t)],
  camera: camDef(
    {
      az: [[0, 0], [IN.friend + 12, 0], [THUD, 2], [64, -3], [CLINK, 0], [165, 2]],
      y: [[0, 1.75], [THUD, 1.6], [CLINK, 1.5], [CARD, 1.55], [165, 1.6]],
      dist: [[0, 5.2], [IN.friend + 12, 4.6], [THUD, 4.3], [64, 4.1], [CLINK, 3.8], [HEART + 4, 4.0], [CARD, 4.6], [165, 4.9]],
      ty: [[0, 1.55], [IN.friend + 12, 1.2], [THUD, 1.15], [CLINK, 1.3], [HEART + 4, 1.4], [165, 1.4]],
      tz: [[0, -0.2], [165, -0.2]],
      fov: [[0, 40], [165, 40]],
    },
    [[THUD, 0.8], [CLINK, 0.5]],
    [THUD, CLINK],
  ),
  state: ({ t, f }: Shot) => ({ body: diner('connor', t), props: { f } }),
  Props: BestiesProps,
  words: [
    { f: 14, text: '3:00 AM', x: 540, y: 560, size: 130, rot: -4, color: '#9CF6FF', dur: 20 },
    { f: THUD, text: 'THUD', x: 540, y: 1500, size: 140, rot: -8, color: '#FFD064', dur: 16 },
    { f: CLINK, text: 'CLINK!', x: 540, y: 980, size: 150, rot: -6, color: '#9CF6FF', dur: 22 },
  ],
  shorts: true,
  cardLift: 0.1,
  card: { kind: 'ribbon', title: '3 AM BESTIES', start: CARD, pts: '1', unit: 'FRIEND', caption: 'FRIENDS SINCE 3:00 AM', color: BLUE, dark: '#1C46A8', light: '#D6E2FF' },
  fx: fxHits([[THUD, 0.7], [CLINK, 0.6]], { bloom: 0.95 }),
};
