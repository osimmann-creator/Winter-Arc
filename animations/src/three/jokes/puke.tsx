import React, { useMemo } from 'react';
import * as THREE from 'three';
import { RigView } from '../blender/rig';
import { E, rng, seg } from '../kit/math';
import { ArmPose, armTrack, v } from '../kit/moves';
import { BodySpec, FootSpec, faceTimeline, makeRemap } from '../kit/rig';
import { CastView, ClipDef, Shot } from '../kit/stage';
import { ARM, Box, Car, Sign, Sky, bodyOf, camDef, fxHits, pelvisY, reach, stance } from './kit';
import { FONTS, Halo, asphalt, brick, geo, metric, once, picture, plain, slabs, surface } from './look';

// joke-puke-3d · Puked On. Night, a city sidewalk. Amaan stands under an
// apartment balcony, checking the leaderboard: 9th, last. Up on the balcony
// a guy with a red cup is not feeling great (HURK 26). He leans over the rail
// (BLAAARGH! 40) and it comes down right on Amaan (SPLAT 46). Amaan stands
// there dripping, wipes his face, looks at us (...again. 98). The guy waves
// down (sorry bro 100). Card 120.

const HURK = 26;
const BLARG = 40;
const HIT = 46;
const WIPE = 66;
const AGAIN = 98;
const SORRY = 100;
const CARD = 120;

const KV = 1.527;
const DECK = 2.55; // the balcony floor
const RAIL_Z = -0.32;
const RAIL_Y = DECK + 1.0;
const A_X = 0.05; // Amaan
const A_Z = 0.55;
const B_X = -0.32; // the balcony guy
const B_Z = -0.72;
const GREEN = '#8BC34A';

const onTop = (st: { L: FootSpec; R: FootSpec }, h: number) => {
  st.L.at.y += h / KV;
  st.R.at.y += h / KV;
  return st;
};

// ---------------------------------------------------------------- Amaan
const phone: ArmPose = { ...ARM.phone, at: [0.1, 0.28, 0.36] };
const shield: ArmPose = { at: [0.2, 0.98, 0.32], axis: [0, 1, 0], pole: [1, -0.6, 0], shape: 'open', palm: [0, 1, 0.3] };
const drip: ArmPose = { at: [0.6, 0.12, 0.22], axis: [0, 0, 1], pole: [0.3, -1, -0.2], shape: 'open', palm: [0, -1, 0.2] };
const aArmR = armTrack([[0, phone], [BLARG + 2, shield, 3], [HIT + 1, drip, 4], [WIPE - 4, ARM.hang, 6], [AGAIN + 6, ARM.hang, 4]]);
const aArmL = armTrack([[0, ARM.hang], [BLARG + 2, shield, 3], [HIT + 1, drip, 4], [WIPE - 6, drip, 4], [AGAIN - 6, ARM.hang, 6]]);
const aFace = faceTimeline(
  [[0, 'breath'], [8, 'focus'], [HURK + 2, 'focus'], [BLARG, 'wow'], [BLARG + 4, 'panic'], [HIT + 1, 'wince'], [WIPE, 'wince'], [WIPE + 14, 'breath'], [CARD, 'breath']],
  { blinks: [14, 58, 82, 92, 132, 150] },
);
const amaan = (t: number): BodySpec => {
  const look = E.inOut(seg(t, HURK + 2, HURK + 8)); // eyes up at the noise
  const flinch = E.out(seg(t, HIT, HIT + 3)) * (1 - E.inOut(seg(t, HIT + 8, HIT + 20)));
  const atUs = E.inOut(seg(t, AGAIN - 8, AGAIN - 2)) * (1 - E.inOut(seg(t, SORRY + 2, SORRY + 8)));
  const upAgain = E.inOut(seg(t, SORRY + 2, SORRY + 8)) * (1 - E.inOut(seg(t, CARD - 8, CARD - 2)));
  const fc = aFace(t);
  fc.gaze = t < HURK + 2 ? [0, -0.34] : upAgain > 0.5 ? [-0.1, 0.36] : atUs > 0.5 ? [0, 0] : [-0.08, 0.3 * look * (1 - flinch)];
  const b = bodyOf({
    pelvis: v(A_X, pelvisY(1.02) - 0.07 * flinch + Math.sin(t * 0.2) * 0.003, A_Z),
    torso: [0.08 - 0.1 * look + 0.18 * flinch, 0.04 * atUs, 0],
    armL: aArmL(t),
    armR: aArmR(t),
    feet: stance(A_X, A_Z, 0, 0.17),
    head: [t < HURK + 2 ? 0.38 : -0.5 * look * (1 - flinch) * (1 - atUs) + 0.22 * flinch - 0.45 * upAgain, -0.25 * look * (1 - atUs) * (1 - flinch), 0],
    face: fc,
    shrug: 0.1 + 0.4 * flinch,
  });
  // wiping his face with the back of his hand
  const wipe = E.inOut(seg(t, WIPE, WIPE + 4)) * (1 - E.inOut(seg(t, WIPE + 14, WIPE + 18)));
  if (wipe > 0) reach(b, 'R', v(A_X - 0.04 + 0.12 * Math.sin((t - WIPE) * 0.5), 1.68, A_Z + 0.14), wipe, 'open');
  return b;
};

// ---------------------------------------------------------------- the balcony guy
const cup: ArmPose = { at: [0.22, 0.3, 0.32], axis: [0, 1, 0], pole: [1, -0.6, -0.2], shape: 'grip', palm: [-1, 0, 0] };
const wave: ArmPose = { at: [0.5, 1.1, 0.24], axis: [0, 1, 0], pole: [1, -0.4, -0.2], shape: 'open', palm: [0, 0, 1] };
const bFace = faceTimeline(
  [[0, 'happy'], [14, 'smile'], [HURK - 4, 'strain'], [HURK, 'pop'], [HURK + 6, 'wince'], [BLARG - 2, 'pop'], [BLARG, 'wow'], [HIT + 8, 'wince'], [SORRY - 4, 'smile'], [CARD, 'smile']],
  { blinks: [10, 70, 112, 146] },
);
const bArmL = armTrack([[0, cup], [HURK - 4, cup, 4]]);
const bArmR = armTrack([[0, ARM.hang], [SORRY - 3, wave, 3]]);
const balcony = (t: number): BodySpec => {
  const queasy = E.inOut(seg(t, HURK - 6, HURK)) * (1 - E.inOut(seg(t, SORRY - 8, SORRY - 2)));
  const over = E.inOut(seg(t, BLARG - 6, BLARG - 1)) * (1 - E.inOut(seg(t, HIT + 10, HIT + 22)));
  const hurk = Math.exp(-Math.abs(t - HURK) / 2.5);
  const heave = t >= BLARG && t < HIT + 6 ? 0.06 * Math.sin((t - BLARG) * 1.6) : 0;
  const sway = Math.sin(t * 0.16) * 0.04 * (1 - over);
  const fc = bFace(t);
  fc.gaze = over > 0.4 ? [0.1, -0.4] : t > SORRY - 4 ? [0.1, -0.3] : [0.15, -0.1];
  const b = bodyOf({
    pelvis: v(B_X + sway, pelvisY(1.02 + DECK) - 0.04 * over, B_Z + 0.08 * over),
    torso: [0.12 + 0.25 * queasy + 0.18 * hurk + 0.55 * over + heave, 0.25, sway * 0.6],
    armL: bArmL(t),
    armR: bArmR(t),
    feet: onTop(stance(B_X, B_Z, 0.25, 0.17), DECK),
    head: [0.15 * queasy + 0.35 * over + 0.12 * hurk, 0.05, 0.1 * Math.sin(t * 0.2) * (1 - over)],
    face: fc,
    shrug: 0.15 + 0.2 * hurk,
  });
  // hands on the rail while he leans over (the cup hand too)
  const hold = Math.max(over, 0.6 * queasy) * (1 - E.inOut(seg(t, SORRY - 4, SORRY - 1)));
  if (hold > 0) {
    reach(b, 'R', v(B_X - 0.22, RAIL_Y + 0.02, RAIL_Z - 0.02), hold, 'grip');
    reach(b, 'L', v(B_X + 0.3, RAIL_Y + 0.02, RAIL_Z - 0.02), hold * 0.9, 'grip');
  }
  if (t >= SORRY - 3) {
    const w = Math.sin((t - SORRY) * 0.7) * 0.08;
    b.torso[2] += w * 0.4;
  }
  return b;
};

// ---------------------------------------------------------------- the goo
const goo = () => plain(GREEN, { roughness: 0.18, metalness: 0.05, emissive: '#2E4A10', emissiveIntensity: 0.6 });
const STREAM = (() => {
  const r = rng(41);
  return Array.from({ length: 64 }, (_, i) => ({ t0: BLARG + 0.5 + i * 0.12, dx: (r() - 0.5) * 0.16, dz: (r() - 0.5) * 0.16, s: 0.024 + r() * 0.03, ph: r() * 9 }));
})();
const SPLASH = (() => {
  const r = rng(43);
  return Array.from({ length: 26 }, () => {
    const a = r() * Math.PI * 2;
    return { d: v(Math.cos(a) * (0.6 + r() * 1.2), 1.2 + r() * 1.6, Math.sin(a) * (0.5 + r() * 0.9)), s: 0.018 + r() * 0.022 };
  });
})();
const FLY = 5.5; // frames from his mouth to Amaan
const Goo: React.FC<{ f: number; mouth?: THREE.Vector3; head?: THREE.Vector3; headQ?: THREE.Quaternion }> = ({ f, mouth, head, headQ }) => {
  const m = goo();
  if (!mouth || !head) return null;
  const hit = head.clone().add(v(0, 0.12, 0));
  const ball = geo('gooBall', () => new THREE.SphereGeometry(1, 14, 10));
  return (
    <>
      {/* the stream */}
      {STREAM.map((b, i) => {
        const u = (f - b.t0) / FLY;
        if (u < 0 || u > 1) return null;
        const to = hit.clone().add(v(b.dx, 0, b.dz));
        const p = mouth.clone().lerp(to, u);
        p.y += 0.35 * Math.sin(Math.PI * u) * (1 - u * 0.5);
        const st = 1 + 0.6 * u;
        return <mesh key={i} position={p} scale={[b.s, b.s * st, b.s]} material={m} geometry={ball} />;
      })}
      {/* the splash off his head */}
      {f >= HIT &&
        SPLASH.map((d, i) => {
          const a = (f - HIT) / 30;
          const y = hit.y + d.d.y * a - 4.9 * a * a;
          if (y < 0.012) return <mesh key={i} position={[hit.x + d.d.x * a, 0.006, hit.z + d.d.z * a]} rotation={[-Math.PI / 2, 0, 0]} scale={[d.s * 2.4, d.s * 2.4, 1]} material={m} geometry={geo('gooDot', () => new THREE.CircleGeometry(1, 12))} />;
          return <mesh key={i} position={[hit.x + d.d.x * a, y, hit.z + d.d.z * a]} scale={d.s} material={m} geometry={ball} />;
        })}
      {/* on his head and shoulders, dripping */}
      {f >= HIT && headQ && (
        <group position={head} quaternion={headQ}>
          {[[0, 0.15, 0.0, 0.118, 0.045], [0.055, 0.135, 0.055, 0.038, 0.026], [-0.06, 0.135, 0.035, 0.038, 0.026], [0.01, 0.125, -0.07, 0.06, 0.035], [-0.09, 0.07, 0.05, 0.015, 0.04], [0.085, 0.06, 0.06, 0.014, 0.035]].map(([x, y, z, s, sy], i) => (
            <mesh key={i} position={[x, y, z]} scale={[s * E.out(seg(f, HIT, HIT + 2)), sy * E.out(seg(f, HIT, HIT + 3)), s]} material={m} geometry={ball} />
          ))}
        </group>
      )}
      {f >= HIT + 2 &&
        [0, 1, 2, 3, 4].map((i) => {
          const per = 11 + i * 3;
          const a = ((f - HIT - 2 + i * 5) % per) / per;
          const x = A_X + [-0.09, 0.08, -0.04, 0.05, 0.0][i];
          const y0 = [1.66, 1.66, 1.6, 1.6, 1.58][i];
          return <mesh key={i} position={[x, y0 - 1.6 * a * a, A_Z + 0.06]} scale={[0.012, 0.02, 0.012]} material={m} geometry={ball} />;
        })}
      {/* the puddle */}
      {f >= HIT && (
        <group position={[A_X, 0.008, A_Z + 0.05]} scale={E.out(seg(f, HIT, HIT + 16))}>
          {[[0, 0, 0.42], [0.3, 0.12, 0.22], [-0.28, -0.1, 0.25], [0.1, -0.3, 0.2], [-0.12, 0.3, 0.18]].map(([x, z, r], i) => (
            <mesh key={i} position={[x, i * 0.0005, z]} rotation={[-Math.PI / 2, 0, 0]} scale={r} material={m} receiveShadow geometry={geo('gooDot', () => new THREE.CircleGeometry(1, 24))} />
          ))}
        </group>
      )}
    </>
  );
};

/** the leaderboard on Amaan's phone */
const boardTex = () =>
  picture('puke-phone', 256, 512, (c, w, h) => {
    c.fillStyle = '#0E1018';
    c.fillRect(0, 0, w, h);
    c.font = `28px ${FONTS.title}`;
    c.textAlign = 'center';
    c.fillStyle = '#FFD064';
    c.fillText('LEADERBOARD', w / 2, 40);
    for (let i = 0; i < 9; i++) {
      const y = 62 + i * 48;
      const me = i === 8;
      c.fillStyle = me ? '#C9242E' : 'rgba(255,255,255,0.07)';
      c.fillRect(12, y, w - 24, 42);
      c.fillStyle = '#FFFFFF';
      c.textAlign = 'left';
      c.font = `24px ${FONTS.title}`;
      c.fillText(`${i + 1}`, 22, y + 30);
      c.fillText(me ? 'AMAAN' : ['DYLAN', 'CONNOR', 'DEAN', 'JAKE', 'SAM', 'LEO', 'MO', 'RAY'][i], 58, y + 30);
    }
  });

type Props = { f: number };
const PukeProps: React.FC<{ shot: Shot; props: Props; rig?: RigView; cast?: CastView[] }> = ({ props: { f }, rig, cast }) => {
  const bHead = cast?.[0]?.rig?.head;
  const bHand = cast?.[0]?.rig?.sockets.L;
  const hand = rig?.sockets.R;
  const mouth = bHead ? bHead.pos.clone().add(v(0, -0.06, 0.12).applyQuaternion(bHead.q)) : undefined;
  const screen = once('pukeScreen', () => new THREE.MeshStandardMaterial({ map: boardTex(), emissive: '#ffffff', emissiveMap: boardTex(), emissiveIntensity: 0.6, roughness: 0.3 }));
  const showPhone = f < BLARG + 2 || f >= WIPE + 18;
  return (
    <>
      <Goo f={f} mouth={mouth} head={rig?.head?.pos} headQ={rig?.head?.q} />
      {hand && showPhone && (
        <group position={hand.pos} quaternion={hand.q}>
          <Box s={[0.075, 0.15, 0.011]} c="#16181F" r={0.008} />
          <mesh position={[0, 0, 0.006]} material={screen} geometry={geo('pukePhoneScr', () => new THREE.PlaneGeometry(0.066, 0.135))} />
        </group>
      )}
      {/* he drops the phone when he shields his face: it lands face down in the puddle */}
      {!showPhone && (
        <group position={[A_X + 0.28, 0.012 + Math.max(0, 1.0 - 9.8 * ((f - BLARG - 2) / 30) ** 2 * 0.5) * (f < BLARG + 14 ? 1 : 0), A_Z + 0.2]} rotation={[-Math.PI / 2, 0, 0.5]}>
          <Box s={[0.075, 0.15, 0.011]} c="#16181F" r={0.008} />
        </group>
      )}
      {bHand && (
        <group position={bHand.pos} quaternion={bHand.q}>
          <mesh position={[0, 0.02, 0.02]} castShadow material={plain('#D62D2D', { roughness: 0.45 })} geometry={geo('soloCup', () => new THREE.CylinderGeometry(0.05, 0.036, 0.12, 18, 1, true))} />
        </group>
      )}
      {f >= BLARG - 1 && f < HIT + 2 && mouth && <pointLight position={mouth.clone().add(v(0, -0.4, 0.3))} color="#B8F070" intensity={0.25} distance={2} decay={2} />}
    </>
  );
};

// ---------------------------------------------------------------- the street
const winTex = () =>
  picture('puke-win', 256, 384, (c, w, h, r) => {
    const g = c.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#FFCF8A');
    g.addColorStop(1, '#E58A44');
    c.fillStyle = g;
    c.fillRect(0, 0, w, h);
    c.fillStyle = 'rgba(80,40,30,0.55)';
    c.fillRect(0, 0, w * 0.22, h);
    c.fillRect(w * 0.78, 0, w * 0.22, h);
    c.fillStyle = 'rgba(60,30,20,0.35)';
    for (let i = 0; i < 3; i++) c.fillRect(w * (0.3 + r() * 0.3), h * (0.55 + r() * 0.2), 30 + r() * 30, h);
  });
const Window: React.FC<{ p: [number, number, number]; w?: number; h?: number; lit?: boolean }> = ({ p, w = 0.9, h = 1.3, lit = true }) => {
  const glass = once(`pukeWin${lit}`, () => (lit ? new THREE.MeshBasicMaterial({ map: winTex(), toneMapped: true }) : new THREE.MeshStandardMaterial({ color: '#1A2134', roughness: 0.15, metalness: 0.5 })));
  return (
    <group position={p}>
      <Box p={[0, 0, -0.02]} s={[w + 0.14, h + 0.14, 0.06]} c="#D9CBB8" r={0.01} />
      <mesh position={[0, 0, 0.012]} material={glass} geometry={geo(`pwin${w}x${h}`, () => new THREE.PlaneGeometry(w, h))} />
      <Box p={[0, 0, 0.03]} s={[0.04, h, 0.03]} c="#3A3434" r={0.005} />
      <Box p={[0, -h / 2 - 0.06, 0.06]} s={[w + 0.24, 0.05, 0.14]} c="#C9BBA8" r={0.01} />
    </group>
  );
};
const Set: React.FC<{ f: number }> = ({ f }) => {
  const wall = surface('pukeBrick', brick({ h: 14, s: 38, l: 30, mortar: '#5A5450', seed: 22, soot: 0.2 }), { bumpScale: 1.4, roughness: 0.9 });
  const walk = surface('pukeWalk', slabs({ base: '#7E7A78', seed: 9 }), { roughness: 0.75, bumpScale: 0.5 });
  const road = surface('pukeRoad', asphalt({ seed: 5, puddles: 4, base: '#2C2C30' }), { roughness: 0.45, bumpScale: 0.6, envMapIntensity: 1.3 });
  const lights = useMemo(() => Array.from({ length: 9 }, (_, i) => ({ x: -1.15 + i * 0.29, sag: Math.sin((i / 8) * Math.PI) * 0.12, c: ['#FFD27A', '#FF8A5C', '#9DE0FF', '#FFE6A0'][i % 4] })), []);
  return (
    <>
      <Sky top="#0A1030" mid="#2A2A58" low="#3A2E50" stars={60} moon={[-12, 18, -30]} />
      <fog attach="fog" args={['#1E1E3A', 12, 34]} />
      {/* a cool moon from behind, a warm street lamp by Amaan, warm light out of the balcony door */}
      <hemisphereLight args={['#5A6AA8', '#2A2420', 0.9]} />
      <directionalLight position={[-5, 9, -6]} color="#AFC0FF" intensity={1.1} />
      <directionalLight position={[3, 5, 6]} color="#C8D4FF" intensity={0.9} castShadow shadow-mapSize={[2048, 2048]} shadow-camera-left={-4} shadow-camera-right={4} shadow-camera-top={6} shadow-camera-bottom={-2} shadow-bias={-0.0004} />
      <pointLight position={[1.55, 3.1, 1.5]} color="#FFC27A" intensity={14} distance={0} decay={2} castShadow />
      <pointLight position={[-0.3, DECK + 1.6, -1.0]} color="#FFB870" intensity={6} distance={0} decay={2} />
      <pointLight position={[0.6, 1.6, 3.2]} color="#9CB8FF" intensity={3} distance={0} decay={2} />
      {/* the building */}
      <mesh position={[0, 4, -1.2]} material={wall} receiveShadow geometry={geo('pukeFacade', () => metric(new THREE.PlaneGeometry(12, 8), 1.4))} />
      <Window p={[-1.9, 1.3, -1.18]} />
      <Window p={[1.7, 1.3, -1.18]} lit={false} />
      <Window p={[-2.2, DECK + 1.2, -1.18]} lit={false} />
      <Window p={[2.0, DECK + 1.2, -1.18]} />
      <Window p={[-1.9, DECK + 3.7, -1.18]} />
      <Window p={[1.4, DECK + 3.7, -1.18]} lit={false} />
      {/* the front door under the balcony */}
      <group position={[0.4, 0, -1.17]}>
        <Box p={[0, 1.1, 0]} s={[1.1, 2.3, 0.08]} c="#D9CBB8" r={0.01} />
        <Box p={[0, 1.05, 0.05]} s={[0.9, 2.1, 0.06]} c="#2E4A3A" r={0.01} o={{ r: 0.4 }} />
        <Box p={[0.32, 1.05, 0.1]} s={[0.04, 0.16, 0.04]} c="#D9A63A" r={0.01} o={{ m: 0.9, r: 0.2 }} />
        <Sign p={[0, 2.38, 0.08]} w={0.5} h={0.16} text="21B" bg="#1C1C24" fg="#FFD27A" depth={0.01} glow={0.4} />
      </group>
      {/* the balcony: slab, glass door with warm light, rail, string lights, a plant */}
      <group>
        <Box p={[-0.15, DECK - 0.08, -0.76]} s={[2.5, 0.16, 0.95]} c="#B8B2AC" r={0.02} />
        <mesh position={[-0.6, DECK + 1.05, -1.17]} material={once('pukeDoor', () => new THREE.MeshBasicMaterial({ map: winTex() }))} geometry={geo('pukeDoorGeo', () => new THREE.PlaneGeometry(1.0, 2.0))} />
        <Box p={[-0.15, RAIL_Y, RAIL_Z]} s={[2.5, 0.05, 0.06]} c="#2A2A30" r={0.02} o={{ m: 0.7, r: 0.35 }} />
        {Array.from({ length: 14 }, (_, i) => (
          <Box key={i} p={[-1.35 + i * 0.185, DECK + 0.5, RAIL_Z]} s={[0.02, 1.0, 0.02]} c="#2A2A30" r={0.005} o={{ m: 0.7, r: 0.35 }} />
        ))}
        {[-1.38, 1.08].map((x) => (
          <Box key={x} p={[x, DECK + 0.5, -0.76]} s={[0.04, 1.0, 0.9]} c="#2A2A30" r={0.01} o={{ m: 0.7, r: 0.35 }} />
        ))}
        {lights.map((l, i) => (
          <group key={i}>
            <mesh position={[l.x, DECK + 1.9 - l.sag, RAIL_Z + 0.02]} material={plain(l.c, { emissive: l.c, emissiveIntensity: 2.4 })} geometry={geo('bulbBall', () => new THREE.SphereGeometry(0.028, 10, 8))} />
            <Halo p={[l.x, DECK + 1.9 - l.sag, RAIL_Z + 0.04]} s={0.16} c={l.c} i={0.6} />
          </group>
        ))}
        <mesh position={[0.75, DECK + 0.2, -0.95]} castShadow material={plain('#B5523E', { roughness: 0.8 })} geometry={geo('pukePot', () => new THREE.CylinderGeometry(0.16, 0.12, 0.4, 16))} />
        <mesh position={[0.75, DECK + 0.6, -0.95]} castShadow material={plain('#3E7A46', { roughness: 0.85 })} geometry={geo('pukeFern', () => new THREE.IcosahedronGeometry(0.28, 1))} />
      </group>
      {/* the street: sidewalk, curb, road, a lamp, a parked car */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, 0.3]} material={walk} receiveShadow geometry={geo('pukeWalkGeo', () => metric(new THREE.PlaneGeometry(14, 3), 1.2))} />
      <Box p={[0, 0.06, 1.83]} s={[14, 0.14, 0.12]} c="#9A9692" r={0.01} />
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.02, 6]} material={road} receiveShadow geometry={geo('pukeRoadGeo', () => metric(new THREE.PlaneGeometry(30, 8.4), 3))} />
      <group position={[1.55, 0, 1.5]}>
        <Box p={[0, 1.6, 0]} s={[0.08, 3.2, 0.08]} c="#2A2E38" r={0.02} o={{ m: 0.7, r: 0.4 }} />
        <Box p={[0, 3.2, 0]} s={[0.3, 0.12, 0.2]} c="#2A2E38" r={0.03} o={{ m: 0.7, r: 0.4 }} />
        <mesh position={[0, 3.12, 0]} material={plain('#FFE6B0', { emissive: '#FFC27A', emissiveIntensity: 3 })} geometry={geo('lampGlass', () => new THREE.BoxGeometry(0.22, 0.04, 0.14))} />
        <Halo p={[0, 3.08, 0]} s={0.9} c="#FFC27A" i={0.8} />
      </group>
      <group position={[-2.6, 0, 2.7]}>
        <Car c="#3A6AD9" c2="#2B2A3A" />
      </group>
      <Box p={[-1.6, 0.45, 0.9]} s={[0.5, 0.9, 0.5]} c="#2F5E3A" r={0.04} />
      <Box p={[-1.6, 0.92, 0.9]} s={[0.54, 0.06, 0.54]} c="#244A2E" r={0.02} />
    </>
  );
};

export const puke: ClipDef<Props> = {
  id: 'joke-puke-3d',
  set: 'custom',
  Set,
  envAt: [0, 1.6, 1.6],
  remap: makeRemap(),
  character: 'blender',
  cast: [({ t }) => balcony(t)],
  camera: camDef(
    {
      az: [[0, 8], [HURK - 4, 4], [BLARG, 10], [HIT, 6], [AGAIN, 0], [SORRY + 4, 6], [165, 8]],
      y: [[0, 1.5], [HURK - 6, 1.6], [HURK, 2.6], [BLARG - 4, 2.4], [HIT, 1.7], [AGAIN, 1.6], [SORRY + 4, 1.8], [165, 1.8]],
      dist: [[0, 4.0], [HURK - 6, 3.8], [HURK, 3.4], [BLARG - 4, 5.6], [HIT, 5.0], [HIT + 6, 3.0], [AGAIN - 4, 2.6], [SORRY + 2, 5.6], [165, 6.4]],
      ty: [[0, 1.35], [HURK - 6, 1.5], [HURK, 3.3], [BLARG - 4, 2.7], [HIT, 2.3], [HIT + 6, 1.45], [AGAIN - 4, 1.5], [SORRY + 2, 2.4], [165, 2.2]],
      tx: [[0, 0.05], [HURK, -0.25], [BLARG, -0.1], [HIT + 6, 0.05], [165, -0.05]],
      tz: [[0, 0.4], [HURK, -0.4], [HIT + 6, 0.5], [SORRY + 2, 0.0], [165, 0.0]],
      fov: [[0, 40], [165, 40]],
    },
    [[HURK, 0.25], [BLARG, 0.35], [HIT, 0.9], [HIT + 3, 0.3]],
    [HURK, HIT],
  ),
  state: ({ t, f }: Shot) => ({ body: amaan(t), props: { f } }),
  Props: PukeProps,
  words: [
    { f: HURK + 1, text: 'HURK', x: 600, y: 700, size: 110, rot: -6, color: '#D4F29B', dur: 14 },
    { f: BLARG + 1, text: 'BLAAARGH!', x: 560, y: 480, size: 160, rot: -8, color: GREEN, dur: 22 },
    { f: HIT + 2, text: 'SPLAT', x: 740, y: 1180, size: 130, rot: 6, dur: 16 },
    { f: AGAIN, text: '...again.', x: 720, y: 760, size: 100, rot: -4, dur: 20 },
    { f: SORRY + 1, text: 'sorry bro', x: 340, y: 520, size: 90, rot: -6, color: '#DDF5B8', dur: 18 },
  ],
  shorts: true,
  cardLift: 0.12,
  card: { kind: 'ribbon', title: 'PUKED ON', start: CARD, pts: '9TH', unit: 'PLACE', caption: 'AMAAN IS IN LAST', color: '#6BA51E', dark: '#3F6A0E', light: '#DDF5B8' },
  fx: fxHits([[HIT, 0.6]], { bloom: 0.7 }),
};
