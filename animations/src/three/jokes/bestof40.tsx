import React from 'react';
import * as THREE from 'three';
import { RigView } from '../blender/rig';
import { E, noise1, rng, seg } from '../kit/math';
import { ArmPose, armTrack, blendArm, v } from '../kit/moves';
import { BodySpec, faceTimeline, makeRemap } from '../kit/rig';
import { CastView, ClipDef, Shot } from '../kit/stage';
import { ARM, Box, Cyl, INK, Sign, Sky, bodyOf, camDef, fxHits, pelvisY, stance, swingArms, walk } from './kit';
import { Halo, geo, metric, once, picture, planks, plain, surface } from './look';

// joke-bestof40-3d · Best of 40. A wooden stage on a sunny hill, a TIES board
// behind on two posts. The ref holds up a coin and tosses it (8), but Jake
// waves it off (NAH. 10): the ref shrugs and walks away. So it's rock paper
// scissors. Pump, pump, SHOOT: rock and rock (38), TIE. Paper and paper (54),
// TIE. Then 38 more rounds in a blur (58-96), the board spinning up to 40.
// Both stop, fists on hips, glaring (98), and a giant TIE stamps down. Card 120.

const TOSS = 8;
const NAH = 10;
const SHRUG = 14;
const OFF = 20;
const ROUNDS: [number, number, Sign3][] = [[26, 3, 'r'], [42, 3, 'p']];
const BLUR0 = 58;
const BLUR1 = 96;
const DONE = 98;
const CARD = 120;

type Sign3 = 'r' | 'p' | 's';
const DEAN_X = -0.55;
const JAKE_X = 0.55;
const YAW = 0.62;
const BOARD = v(0, 2.75, -1.7);
const PINK = '#EE5982';
const ORANGE = '#E39A2E';

// ---------------------------------------------------------------- the score
const shootAt = (r: [number, number, Sign3]) => r[0] + 4 * r[1];
/** how many ties are on the board at frame f */
const ties = (f: number) => {
  let n = 0;
  for (const r of ROUNDS) if (f >= shootAt(r) + 2) n++;
  if (f >= BLUR0) n += Math.min(38, Math.floor(f - BLUR0) + 1);
  return Math.min(40, n);
};
/** the sign they both throw at frame f (null: no sign showing) */
const signAt = (f: number): Sign3 | null => {
  for (const r of ROUNDS) if (f >= shootAt(r) && f < shootAt(r) + 12 && f < BLUR0) return r[2];
  if (f >= BLUR0 && f < DONE) return (['s', 'r', 'p'] as Sign3[])[Math.floor((f - BLUR0) / 2) % 3];
  return null;
};
/** 1 fist up, 0 fist down */
const pumpUp = (t: number) => {
  for (const r of ROUNDS) {
    const [t0, e] = r;
    if (t >= t0 - 3 && t < t0) return E.inOut(seg(t, t0 - 3, t0));
    // three pumps, then the fourth beat comes down into the throw
    if (t >= t0 && t < t0 + 3 * e) return 0.5 + 0.5 * Math.cos((Math.PI * 2 * (t - t0)) / e);
    if (t >= t0 + 3 * e && t < t0 + 4 * e) return 1 - E.in(seg(t, t0 + 3 * e, t0 + 4 * e));
    if (t >= t0 + 4 * e && t < t0 + 4 * e + 12) return 0;
  }
  if (t >= BLUR0 && t < BLUR0 + 38) return 0.5 + 0.5 * Math.cos(Math.PI * (t - BLUR0));
  return 0;
};
/** 0 not playing, 1 in the game (fist up in front of him) */
const inGame = (t: number) => E.inOut(seg(t, ROUNDS[0][0] - 6, ROUNDS[0][0] - 1)) * (1 - E.inOut(seg(t, DONE - 1, DONE + 4)));

// ---------------------------------------------------------------- Dean and Jake (left-arm space)
const down: ArmPose = { at: [0.12, 0.22, 0.42], axis: [1, 0, 0.2], pole: [1, -0.6, -0.2], shape: 'fist', palm: [0, 1, 0.3] };
const up: ArmPose = { at: [0.2, 0.6, 0.3], axis: [0.6, 0.6, 0.2], pole: [1, -0.6, -0.2], shape: 'fist', palm: [0, 1, 0.3] };
const throws: Record<Sign3, ArmPose> = {
  r: { at: [0.08, 0.26, 0.52], axis: [1, 0, 0.4], pole: [1, -0.6, -0.2], shape: 'fist', palm: [0, -1, 0] },
  p: { at: [0.08, 0.26, 0.52], axis: [0.4, 0, 1], pole: [1, -0.6, -0.2], shape: 'open', palm: [0, -1, 0] },
  s: { at: [0.08, 0.28, 0.52], axis: [0.4, 0, 1], pole: [1, -0.6, -0.2], shape: 'point', palm: [-1, 0, 0] },
};
const nope: ArmPose = { at: [0.2, 0.62, 0.44], axis: [0, 1, 0], pole: [1, -0.6, 0], shape: 'open', palm: [0, 0, 1] };

type Who = 'dean' | 'jake';
const player = (who: Who) => {
  const dean = who === 'dean';
  const s = dean ? 1 : -1; // toward the other man
  const x = dean ? DEAN_X : JAKE_X;
  const yaw = s * YAW;
  const face = dean
    ? faceTimeline([[0, 'cocky'], [TOSS + 2, 'focus'], [24, 'focus'], [36, 'grit'], [40, 'wow'], [44, 'grit'], [56, 'wow'], [BLUR0, 'strain'], [DONE, 'grit'], [DONE + 8, 'wince'], [DONE + 14, 'grit']], { blinks: [6, 22, 110, 140] })
    : faceTimeline([[0, 'focus'], [NAH, 'cocky'], [24, 'focus'], [36, 'grit'], [40, 'wow'], [44, 'grit'], [56, 'wow'], [BLUR0, 'strain'], [DONE, 'grit'], [DONE + 10, 'wince'], [DONE + 16, 'grit']], { blinks: [18, 30, 114, 146] });
  const outer = armTrack([[0, ARM.hang], [DONE, ARM.hips, 4]]);
  return (t: number): BodySpec => {
    const g = inGame(t);
    const u = pumpUp(t);
    const sign = signAt(t);
    const blur = t >= BLUR0 && t < DONE;
    // the playing hand: fist pumping, then the throw
    let play = blendArm(down, up, u);
    if (sign) {
      const r = ROUNDS.find((q) => t >= shootAt(q) && t < shootAt(q) + 12);
      const k = blur ? 0.55 + 0.45 * (1 - u) : r ? E.out(seg(t, shootAt(r) - 2, shootAt(r) + 1)) : 1;
      play = blendArm(play, throws[sign], k);
    }
    const waveNo = who === 'jake' ? E.inOut(seg(t, NAH - 2, NAH + 2)) * (1 - E.inOut(seg(t, NAH + 12, NAH + 16))) : 0;
    let inner = blendArm(ARM.hang, play, g);
    if (waveNo > 0) inner = blendArm(inner, { ...nope, at: [nope.at[0] + 0.06 * Math.sin((t - NAH) * 1.3), nope.at[1], nope.at[2]] }, waveNo);
    if (t >= DONE) inner = blendArm(inner, ARM.hips, E.inOut(seg(t, DONE, DONE + 4)));
    const dip = g * 0.025 * (1 - u) + (blur ? 0.012 * Math.sin(t * Math.PI) : 0);
    const huff = t >= DONE ? 0.02 * Math.exp(-(t - DONE) / 6) * Math.sin((t - DONE) * 1.1) : 0;
    const pelvis = v(x, pelvisY(1.02) - dip + huff + Math.sin(t * 0.2 + (dean ? 0 : 1.8)) * 0.004, 0);
    const fc = face(t);
    const lookCoin = E.out(seg(t, TOSS, TOSS + 4)) * (1 - E.inOut(seg(t, TOSS + 8, TOSS + 14)));
    fc.gaze = lookCoin > 0.2 ? [-s * 0.15, 0.4] : [s * 0.25, 0.02];
    const shake = t >= DONE + 6 && t < DONE + 22 ? 0.12 * Math.sin((t - DONE - 6) * 0.9) : 0;
    const b = bodyOf({
      pelvis,
      torso: [0.04 + 0.06 * g * (1 - u) - 0.06 * lookCoin, yaw + noise1(t * 0.05, dean ? 3 : 4) * 0.03 + (blur ? 0.02 * Math.sin(t * 1.7) : 0), (blur ? 0.02 * Math.sin(t * 2.3) : 0)],
      armL: dean ? inner : outer(t),
      armR: dean ? outer(t) : inner,
      feet: stance(x, 0, yaw, 0.18),
      head: [-0.4 * lookCoin + 0.05 * g, -s * 0.15 * lookCoin + shake, 0],
      face: fc,
      shrug: 0.1 + 0.15 * (t >= DONE ? 1 : 0),
    });
    return b;
  };
};
const dean = player('dean');
const jake = player('jake');

// ---------------------------------------------------------------- the ref: holds up the coin, tosses it, shrugs, leaves
const REF0: [number, number] = [0, -0.85];
const REF1: [number, number] = [2.9, -1.5];
const toss: ArmPose = { at: [0.16, 0.86, 0.32], axis: [0, 1, 0], pole: [1, -0.6, 0], shape: 'open', palm: [0, 1, 0] };
const holdUp: ArmPose = { at: [0.16, 0.56, 0.36], axis: [0, 1, 0], pole: [1, -0.6, -0.2], shape: 'grip', palm: [0, 0, 1] };
const palmsUp: ArmPose = { at: [0.42, 0.1, 0.32], axis: [1, 0, 0.3], pole: [0.6, -1, -0.2], shape: 'open', palm: [0, 1, 0] };
const refArmR = armTrack([[0, holdUp], [TOSS - 2, toss, 2], [TOSS + 4, ARM.hang, 5], [SHRUG, palmsUp, 3], [OFF, ARM.hang, 4]]);
const refArmL = armTrack([[0, ARM.hips], [SHRUG, palmsUp, 3], [OFF, ARM.hang, 4]]);
const refFace = faceTimeline([[0, 'cocky'], [TOSS, 'smile'], [NAH + 2, 'wow'], [SHRUG, 'smile'], [OFF + 4, 'breath']], { blinks: [4, 26, 40] });
const WALK = { t0: OFF + 2, t1: 52, from: REF0, to: REF1, step: 8 };
const ref = (t: number): BodySpec => {
  const fc = refFace(t);
  if (t < OFF + 2) {
    const sh = Math.sin(Math.PI * seg(t, SHRUG, OFF + 2));
    fc.gaze = t >= TOSS && t < NAH ? [0, 0.45] : t >= NAH ? [0.3, 0] : [0, 0];
    return bodyOf({ pelvis: v(REF0[0], pelvisY(1.02) + 0.02 * Math.exp(-Math.abs(t - TOSS) / 2), REF0[1]), torso: [0.02, 0.1 * (t >= NAH ? 1 : 0), 0], armL: refArmL(t), armR: refArmR(t), feet: stance(REF0[0], REF0[1], 0, 0.17), head: [t >= TOSS && t < NAH + 2 ? -0.4 : 0, t >= NAH ? 0.35 : 0, 0.12 * sh], face: fc, shrug: 0.1 + 0.4 * sh });
  }
  const w = walk(t, WALK);
  const sw = swingArms(w.phase, w.speed);
  return bodyOf({ pelvis: w.pelvis, torso: [0.04, w.yaw, 0], armL: sw.L, armR: sw.R, feet: w.feet, head: [0, -0.4 * (1 - seg(t, OFF + 2, OFF + 12)), 0], face: fc });
};

// ---------------------------------------------------------------- props
const icon = (key: Sign3) =>
  picture(`b40-${key}`, 256, 256, (c, w, h) => {
    c.clearRect(0, 0, w, h);
    c.fillStyle = INK;
    c.beginPath();
    c.arc(w / 2 + 5, h / 2 + 7, 116, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = '#FFFFFF';
    c.beginPath();
    c.arc(w / 2, h / 2, 116, 0, Math.PI * 2);
    c.fill();
    c.strokeStyle = INK;
    c.lineWidth = 10;
    c.stroke();
    c.translate(w / 2, h / 2 + 8);
    c.fillStyle = '#F2C6A0';
    c.strokeStyle = INK;
    c.lineWidth = 8;
    c.lineJoin = 'round';
    const rr = (x: number, y: number, ww: number, hh: number, r: number, rot = 0) => {
      c.save();
      c.rotate(rot);
      c.beginPath();
      c.roundRect(x, y, ww, hh, r);
      c.fill();
      c.stroke();
      c.restore();
    };
    if (key === 'r') {
      rr(-52, -44, 104, 92, 34);
      c.beginPath();
      for (const x of [-26, 0, 26]) {
        c.moveTo(x, -44);
        c.lineTo(x, -14);
      }
      c.stroke();
    } else if (key === 'p') {
      rr(-42, -78, 20, 80, 10);
      rr(-18, -88, 20, 90, 10);
      rr(6, -84, 20, 86, 10);
      rr(30, -68, 20, 70, 10);
      rr(-46, -14, 98, 70, 26);
    } else {
      rr(-36, -92, 22, 92, 11, -0.24);
      rr(4, -92, 22, 92, 11, 0.24);
      rr(-46, -10, 96, 70, 28);
    }
  });
const Bubble: React.FC<{ k: Sign3; p: THREE.Vector3; s: number; flip: boolean }> = ({ k, p, s, flip }) => {
  const m = once(`b40Bubble${k}`, () => new THREE.MeshBasicMaterial({ map: icon(k), transparent: true, depthWrite: false, toneMapped: false }));
  return (
    <mesh position={p} scale={[flip ? -s : s, s, s]} material={m} renderOrder={5} geometry={geo('b40BubbleGeo', () => new THREE.PlaneGeometry(0.42, 0.42))} />
  );
};
const coinAt = (f: number, hand?: THREE.Vector3) => {
  if (!hand) return null;
  if (f < TOSS) return hand.clone().add(v(0, 0.05, 0.02));
  const a = (f - TOSS) / 30;
  if (a > 1.2) return null;
  return hand.clone().add(v(0.5 * a, 0.05 + 5.2 * a - 4.9 * a * a, -0.6 * a));
};

type Props = { f: number };
const BestProps: React.FC<{ shot: Shot; props: Props; rig?: RigView; cast?: CastView[] }> = ({ props: { f }, rig, cast }) => {
  const refRig = cast?.[1]?.rig;
  const sample = refRig?.samples.get(TOSS)?.R?.pos ?? refRig?.sockets.R?.pos;
  const cp = coinAt(f, f < TOSS ? refRig?.sockets.R?.pos : sample);
  const sign = signAt(f);
  const heads: [RigView | undefined, number][] = [[rig, 1], [cast?.[0]?.rig, -1]];
  // the small TIE after each of the first two rounds, the big one at the end
  const small = ROUNDS.map((r) => shootAt(r) + 2).find((s0) => f >= s0 && f < s0 + 14);
  const sk = small !== undefined ? E.back(seg(f, small, small + 6)) * (1 - E.in(seg(f, small + 10, small + 14))) : 0;
  const big = E.back(seg(f, DONE, DONE + 8));
  const bigShake = f >= DONE + 8 && f < DONE + 18 ? 0.04 * Math.sin((f - DONE) * 2.2) * (1 - seg(f, DONE + 8, DONE + 18)) : 0;
  return (
    <>
      {cp && (
        <group position={cp} rotation={[f * 0.9, 0, 0]}>
          <mesh rotation={[Math.PI / 2, 0, 0]} material={plain('#F3C14E', { metalness: 0.85, roughness: 0.25 })} castShadow geometry={geo('b40Coin', () => new THREE.CylinderGeometry(0.035, 0.035, 0.007, 28))} />
        </group>
      )}
      {cp && f >= TOSS && <Halo p={cp} s={0.18} c="#FFE6A0" i={0.8} id="b40CoinGlint" />}
      {sign &&
        heads.map(([r, s], i) => {
          const h = r?.head?.pos;
          if (!h) return null;
          const k = f >= BLUR0 ? 1 : E.back(seg(f, ROUNDS.map(shootAt).filter((x) => x <= f).pop() ?? f, (ROUNDS.map(shootAt).filter((x) => x <= f).pop() ?? f) + 5));
          return <Bubble key={i} k={sign} p={h.clone().add(v(s * 0.2, 0.48, 0.1))} s={k} flip={s < 0} />;
        })}
      {sk > 0.01 && (
        <group position={[0, 2.12, 0.1]} rotation={[0, 0, -0.08]} scale={sk}>
          <Sign w={0.62} h={0.26} text="TIE" bg="#FFFFFF" fg="#D9242E" border="#D9242E" depth={0.03} radius={30} />
        </group>
      )}
      {big > 0.01 && (
        <group position={[bigShake, 1.12, 0.55]} rotation={[0, 0, -0.12 + bigShake]} scale={big * 1.5}>
          <Sign w={0.62} h={0.26} text="TIE" bg="#FFFFFF" fg="#D9242E" border="#D9242E" depth={0.03} radius={30} />
        </group>
      )}
      {/* name tags */}
      {heads.map(([r, s], i) =>
        r?.head && f >= 2 ? (
          <group key={`t${i}`} position={[r.head.pos.x - s * 0.02, r.head.pos.y + 0.36, r.head.pos.z + 0.05]} scale={E.back(seg(f, 2 + i * 2, 8 + i * 2)) * (sign ? 0.7 : 1)}>
            <Sign w={0.44} h={0.15} text={i === 0 ? 'DEAN' : 'JAKE'} bg={i === 0 ? PINK : ORANGE} fg="#FFFFFF" depth={0.03} glow={0.2} radius={40} />
          </group>
        ) : null,
      )}
    </>
  );
};

// ---------------------------------------------------------------- the stage on the hill
const grassTex = () =>
  picture('b40-grass', 512, 512, (c, w, h, r) => {
    c.fillStyle = '#5DAA52';
    c.fillRect(0, 0, w, h);
    for (let i = 0; i < 9000; i++) {
      c.fillStyle = r() < 0.5 ? 'rgba(40,110,40,0.35)' : 'rgba(170,220,120,0.3)';
      c.fillRect(r() * w, r() * h, 2, 4 + r() * 4);
    }
  }, 7);
const Board: React.FC<{ f: number }> = ({ f }) => {
  const n = ties(f);
  const tens = Math.floor(n / 10);
  const units = n % 10;
  const hits = [...ROUNDS.map((r) => shootAt(r) + 2), DONE - 1];
  const sq = hits.reduce((a, h) => a + (f >= h ? 0.08 * Math.exp(-(f - h) / 3) * Math.cos((f - h) * 1.4) : 0), 0) + (f >= BLUR0 && f < BLUR1 ? 0.01 * Math.sin(f * 2.7) : 0);
  const wood = surface('b40Post', planks({ hue: 26, light: 34, sat: 38, n: 2, seed: 9 }), { bumpScale: 0.5 });
  return (
    <group position={BOARD}>
      {[-0.95, 0.95].map((x) => (
        <mesh key={x} position={[x, -1.38, -0.08]} material={wood} castShadow geometry={geo('b40PostGeo', () => new THREE.BoxGeometry(0.12, 2.9, 0.12))} />
      ))}
      <group scale={[1 + sq, 1 - sq, 1]}>
        <Box p={[0, -0.1, -0.06]} s={[1.6, 1.1, 0.1]} c="#1E1A24" r={0.06} />
        <Sign p={[0, 0.34, 0.0]} w={1.5} h={0.24} text="TIES" bg="#D9442E" fg="#FFFFFF" depth={0.02} border={null} radius={20} />
        {[-0.34, 0.34].map((x, i) => (
          <Sign key={x} p={[x, -0.2, 0.0]} w={0.6} h={0.72} text={String(i === 0 ? tens : units)} bg="#2A2532" fg="#FFC94B" glow={0.6} depth={0.02} border={null} radius={18} font="title" />
        ))}
        <Box p={[0, -0.2, 0.012]} s={[1.32, 0.012, 0.01]} c="#100C14" shadow={false} />
      </group>
    </group>
  );
};
const HILLS: [number, number, number, number, string][] = [[-6, -14, 7, 2.2, '#6DBB5E'], [5, -16, 8, 2.6, '#62B055'], [0, -22, 12, 3.4, '#58A24E'], [-12, -20, 8, 3.0, '#5FA953'], [12, -21, 9, 2.8, '#66B358']];
const CLOUDS = (() => {
  const r = rng(12);
  return Array.from({ length: 7 }, () => ({ x: (r() - 0.5) * 22, y: 7 + r() * 4, z: -24 - r() * 8, s: 3 + r() * 3 }));
})();
const Set: React.FC<{ f: number }> = ({ f }) => {
  const deck = surface('b40Deck', planks({ hue: 30, light: 52, sat: 44, n: 8, seed: 41, weather: 0.3 }), { bumpScale: 0.5, roughness: 0.7 });
  const grass = once('b40GrassMat', () => {
    const t = grassTex();
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(14, 14);
    return new THREE.MeshStandardMaterial({ map: t, roughness: 0.95 });
  });
  return (
    <>
      <color attach="background" args={['#9FD3F5']} />
      <fog attach="fog" args={['#BFE3F5', 14, 40]} />
      <Sky top="#4E9DE6" mid="#A9D8F6" low="#DFF1FA" />
      <directionalLight position={[3, 6, 4]} color="#FFF1D8" intensity={2.6} castShadow shadow-mapSize={[2048, 2048]} shadow-bias={-0.0004} shadow-normalBias={0.03}>
        <orthographicCamera attach="shadow-camera" args={[-5, 5, 5, -5, 1, 20]} />
      </directionalLight>
      <hemisphereLight args={['#CFE8FF', '#5A7A3A', 1.2]} />
      <directionalLight position={[-3, 2.5, -4]} color="#FFE2B8" intensity={0.7} />
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.02, -8]} material={grass} receiveShadow geometry={geo('b40Ground', () => new THREE.PlaneGeometry(60, 40))} />
      {HILLS.map(([x, z, s, h, c], i) => (
        <mesh key={i} position={[x, -0.3, z]} scale={[s, h, s * 0.6]} material={plain(c, { roughness: 0.95 })} receiveShadow>
          <sphereGeometry args={[1, 32, 16, 0, Math.PI * 2, 0, Math.PI / 2]} />
        </mesh>
      ))}
      {CLOUDS.map((c, i) => (
        <Halo key={i} p={[c.x + 0.02 * f, c.y, c.z]} s={c.s} c="#FFFFFF" i={0.9} id={`b40Cloud${i % 3}`} />
      ))}
      {/* the deck: planks with a dark lip */}
      <mesh position={[0, -0.01, 0]} rotation={[-Math.PI / 2, 0, 0]} material={deck} receiveShadow geometry={geo('b40DeckGeo', () => metric(new THREE.PlaneGeometry(4.6, 3.4), 1.2))} />
      <Box p={[0, -0.09, 0]} s={[4.7, 0.16, 3.5]} c="#6B4A30" r={0.02} />
      {/* a few trees and bushes on the hill */}
      {[[-3.4, -3.6, 1.3], [3.6, -4.2, 1.5], [-5.2, -6, 1.8], [5.6, -7, 1.6]].map(([x, z, s], i) => (
        <group key={i} position={[x, 0, z]} scale={s}>
          <Cyl p={[0, 0.4, 0]} r={0.07} h={0.8} c="#6B4630" />
          <mesh position={[0, 1.05, 0]} castShadow material={plain(i % 2 ? '#3F8E45' : '#4A9A4E', { roughness: 0.9 })} geometry={geo('b40Crown', () => new THREE.IcosahedronGeometry(0.5, 1))} />
        </group>
      ))}
      {[[-2.6, -1.9], [2.7, -2.2], [-1.6, -2.6]].map(([x, z], i) => (
        <mesh key={i} position={[x, 0.12, z]} scale={[0.45, 0.3, 0.35]} castShadow material={plain('#4E9E4A', { roughness: 0.9 })} geometry={geo('b40Bush', () => new THREE.IcosahedronGeometry(1, 1))} />
      ))}
      <Board f={f} />
    </>
  );
};

export const bestof40: ClipDef<Props> = {
  id: 'joke-bestof40-3d',
  set: 'custom',
  Set,
  envAt: [0, 1.4, 1.8],
  remap: makeRemap(),
  character: 'blender',
  rigSamples: [TOSS],
  cast: [({ t }) => jake(t), ({ t }) => ref(t)],
  camera: camDef(
    {
      az: [[0, 0], [OFF, 2], [40, -3], [56, 3], [BLUR0, 0], [DONE, 0], [165, -2]],
      y: [[0, 1.7], [OFF, 1.65], [BLUR0, 1.6], [DONE, 1.5], [165, 1.55]],
      dist: [[0, 5.8], [OFF, 5.5], [36, 5.0], [BLUR0, 4.8], [BLUR1, 4.3], [DONE + 4, 4.6], [CARD, 5.2], [165, 5.5]],
      ty: [[0, 1.8], [OFF, 1.75], [BLUR0, 1.7], [DONE, 1.55], [165, 1.6]],
      tz: [[0, -0.3], [165, -0.3]],
      fov: [[0, 40], [165, 40]],
    },
    [[shootAt(ROUNDS[0]), 0.35], [shootAt(ROUNDS[1]), 0.35], [DONE, 0.8]],
    [DONE],
  ),
  state: ({ t, f }: Shot) => ({ body: dean(t), props: { f } }),
  Props: BestProps,
  words: [
    { f: NAH, text: 'NAH.', x: 800, y: 760, size: 120, rot: 8, color: '#FFE2B8', dur: 14 },
    { f: BLUR0 + 2, text: 'AGAIN!', x: 540, y: 1560, size: 110, rot: -6, dur: 12 },
    { f: 76, text: 'AGAIN!!', x: 540, y: 1560, size: 120, rot: 6, color: '#FFD064', dur: 12 },
  ],
  shorts: true,
  cardLift: 0.1,
  card: { kind: 'ribbon', title: 'BEST OF 40', start: CARD, pts: '40', unit: 'TIES', caption: 'STILL TIED', color: ORANGE, dark: '#A8661A', light: '#FFF0D2' },
  fx: fxHits([[shootAt(ROUNDS[0]), 0.35], [shootAt(ROUNDS[1]), 0.35], [DONE, 0.9]], { bloom: 0.9 }),
};
