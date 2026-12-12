import React from 'react';
import * as THREE from 'three';
import { RigView } from '../blender/rig';
import { E, noise1, rng, seg } from '../kit/math';
import { ArmPose, armTrack, v } from '../kit/moves';
import { BodySpec, faceTimeline, makeRemap } from '../kit/rig';
import { CastView, ClipDef, Shot } from '../kit/stage';
import { ARM, Box, Cyl, Sign, Sky, bodyOf, camDef, fxHits, pelvisY, stance } from './kit';
import { FONTS, Halo, geo, metric, once, picture, plain, stucco, surface } from './look';

// joke-lockedout-3d · Locked Out. Night, a house on a quiet street, the
// upstairs window dark with someone snoring (Zzz). Connor stands on the lawn
// with his 24/7 fries bag, staring up at it. He tosses a pebble: PLINK (28).
// Again: PLINK (52). A big one: PLINK! (74). Nothing. All the while the phone
// tucked in his belt buzzes and glows (32, 58, 84): DOOR CODE 7391. He never
// once looks down. The last buzz stays lit, pulsing, right there (92). Card 120.

const THROWS: [number, number, number][] = [[12, 20, 28], [36, 44, 52], [58, 66, 74]]; // windup, release, hit
const BUZZ = [32, 58, 84];
const STARE = 92;
const CARD = 120;

const BLUE = '#2F66E6';
const HOUSE_Z = -1.5;
const WINDOW = v(0.55, 2.75, HOUSE_Z + 0.02);
const HITS = [v(0.42, 2.82, HOUSE_Z + 0.04), v(0.7, 2.9, HOUSE_Z + 0.04), v(0.56, 2.66, HOUSE_Z + 0.04)];
const STAND: [number, number] = [-0.6, 0.75];
const YAW = 2.25;
const FWD = v(Math.sin(YAW), 0, Math.cos(YAW));
const RIGHT = v(-Math.cos(YAW), 0, Math.sin(YAW));

// ---------------------------------------------------------------- Connor
const windup: ArmPose = { at: [0.34, 0.12, -0.32], axis: [0, -0.4, -1], pole: [1, -0.4, 0.2], shape: 'fist', palm: [0, 0, 1] };
const toss: ArmPose = { at: [0.14, 0.95, 0.42], axis: [0, 0.8, 0.6], pole: [1, -0.4, -0.4], shape: 'open', palm: [0, 0, 1] };
const big: ArmPose = { at: [0.1, 1.05, 0.38], axis: [0, 1, 0.3], pole: [1, -0.3, -0.4], shape: 'open', palm: [0, 0, 1] };
const bagHold: ArmPose = { at: [0.3, -0.18, 0.1], axis: [0, -1, 0], pole: [1, 0.2, -0.6], shape: 'grip', palm: [-1, 0, 0] };
const armR = armTrack([
  [0, ARM.hang],
  ...THROWS.flatMap(([w, r], i): [number, ArmPose, number?][] => [[w, ARM.hang], [w + 5, windup, 5], [r, i === 2 ? big : toss, 2], [r + 10, ARM.hang, 6]]),
]);
const face = faceTimeline(
  [[0, 'focus'], [12, 'grit'], [20, 'focus'], [28, 'wow'], [32, 'focus'], [36, 'grit'], [52, 'wow'], [56, 'focus'], [58, 'strain'], [66, 'grit'], [74, 'pop'], [78, 'wow'], [STARE, 'breath'], [STARE + 10, 'focus']],
  { blinks: [8, 40, 86, 104, 130] },
);
/** his body yaw: square to the house, a twist into each throw */
const connor = (t: number): BodySpec => {
  const fc = face(t);
  const twist = THROWS.reduce((a, [w, r]) => a + 0.28 * E.inOut(seg(t, w, w + 5)) * (1 - E.inOut(seg(t, r, r + 3))) - 0.15 * Math.sin(Math.PI * seg(t, r, r + 8)), 0);
  const lunge = THROWS.reduce((a, [, r], i) => a + (i === 2 ? 0.05 : 0.025) * Math.sin(Math.PI * seg(t, r - 1, r + 8)), 0);
  const deflate = t >= STARE ? 0.05 * E.inOut(seg(t, STARE, STARE + 8)) : 0;
  const pelvis = v(STAND[0], pelvisY(1.02) - lunge * 0.4 - deflate * 0.3, STAND[1]).add(FWD.clone().multiplyScalar(lunge));
  fc.gaze = [0, 0.35];
  return bodyOf({
    pelvis,
    torso: [-0.06 + 0.1 * lunge * 6 * 0.15 + 0.1 * deflate, YAW + twist + noise1(t * 0.05, 9) * 0.02, 0],
    armL: bagHold,
    armR: armR(t),
    feet: stance(STAND[0], STAND[1], YAW, 0.18),
    head: [-0.42 + 0.06 * deflate, -0.12 - 0.6 * twist * 0.3, 0],
    face: fc,
    shrug: 0.12 + 0.3 * deflate,
  });
};

// ---------------------------------------------------------------- props
const noteTex = () =>
  picture('lo-note', 640, 300, (c, w, h) => {
    c.clearRect(0, 0, w, h);
    const shape = (dx: number, dy: number, fill: string) => {
      c.fillStyle = fill;
      c.beginPath();
      c.roundRect(60 + dx, 10 + dy, w - 90, h - 90, 30);
      c.fill();
      c.beginPath();
      c.moveTo(110 + dx, h - 82 + dy);
      c.lineTo(20 + dx, h - 6 + dy);
      c.lineTo(170 + dx, h - 82 + dy);
      c.fill();
    };
    shape(8, 10, '#341720');
    shape(0, 0, '#FFFFFF');
    c.fillStyle = '#45B87A';
    c.beginPath();
    c.roundRect(90, 40, 80, 80, 16);
    c.fill();
    c.strokeStyle = '#FFFFFF';
    c.lineWidth = 12;
    c.lineCap = 'round';
    c.beginPath();
    c.moveTo(108, 80);
    c.lineTo(126, 98);
    c.lineTo(152, 60);
    c.stroke();
    c.fillStyle = '#341720';
    c.font = `64px ${FONTS.title}`;
    c.textBaseline = 'middle';
    c.fillText('DOOR CODE', 196, 84);
    c.fillStyle = BLUE;
    c.font = `76px ${FONTS.title}`;
    c.fillText('7 3 9 1', 196, 166);
  });
const bagTex = () =>
  picture('lo-bag', 256, 256, (c, w, h) => {
    c.fillStyle = '#D9B07A';
    c.fillRect(0, 0, w, h);
    c.fillStyle = '#E2384D';
    c.fillRect(0, h * 0.12, w, h * 0.12);
    c.fillStyle = '#FFFFFF';
    c.beginPath();
    c.arc(w / 2, h * 0.58, 64, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = '#E2384D';
    c.font = `62px ${FONTS.title}`;
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText('24/7', w / 2, h * 0.6);
  });
const lit = (f: number) => {
  for (const b of BUZZ) if (f >= b && f < b + 20) return 1;
  return f >= BUZZ[2] ? 1 : 0;
};
const noteK = (f: number) => {
  for (let i = 0; i < BUZZ.length; i++) {
    const b = BUZZ[i];
    const last = i === BUZZ.length - 1;
    if (f >= b + 2 && (last || f < b + 23)) return E.back(seg(f, b + 2, b + 10)) * (last ? 1 : 1 - E.in(seg(f, b + 18, b + 23)));
  }
  return 0;
};
const pebble = (f: number, i: number, hand?: THREE.Vector3) => {
  const [, r, h] = THROWS[i];
  if (!hand || f < r || f >= h) return null;
  const k = (f - r) / (h - r);
  const p = hand.clone().lerp(HITS[i], k);
  p.y += Math.sin(Math.PI * k) * 0.55;
  return p;
};
const ZS = [0, 10, 20];
type Props = { f: number };
const LockProps: React.FC<{ shot: Shot; props: Props; rig?: RigView }> = ({ props: { f }, rig }) => {
  const body = connor(f);
  const pel = body.pelvis as THREE.Vector3;
  const hip = pel.clone().add(RIGHT.clone().multiplyScalar(0.19)).add(FWD.clone().multiplyScalar(0.02)).add(v(0, 0.06, 0));
  const on = lit(f);
  const buzzing = BUZZ.some((b) => f >= b && f < b + 12);
  const shake = buzzing ? 0.006 * Math.sin(f * 4.7) : 0;
  const nk = noteK(f);
  const pulse = f >= STARE ? 0.85 + 0.15 * Math.sin((f - STARE) * 0.4) : 1;
  const noteMat = once('loNoteMat', () => new THREE.MeshBasicMaterial({ map: noteTex(), transparent: true, depthWrite: false, toneMapped: false }));
  const bagMat = once('loBagMat', () => new THREE.MeshStandardMaterial({ map: bagTex(), roughness: 0.85 }));
  const lHand = rig?.sockets.L?.pos;
  return (
    <>
      {/* the phone tucked in his belt */}
      <group position={hip.clone().add(v(shake, 0, 0))} rotation={[0.1, YAW - Math.PI / 2, 0.15 + (buzzing ? 0.08 * Math.sin(f * 3.9) : 0)]}>
        <Box p={[0, 0, 0]} s={[0.018, 0.15, 0.075]} c="#1E1A24" r={0.008} o={{ r: 0.3, m: 0.4 }} />
        <mesh position={[0.0095, 0, 0]} rotation={[0, Math.PI / 2, 0]} material={on ? plain('#7CF0A9', { emissive: '#7CF0A9', emissiveIntensity: 2 * pulse }) : plain('#1B1F33', { roughness: 0.15 })} geometry={geo('loScreen', () => new THREE.PlaneGeometry(0.065, 0.135))} />
      </group>
      {on > 0 && <Halo p={hip.clone().add(RIGHT.clone().multiplyScalar(0.05))} s={0.45 * pulse} c="#7CF0A9" i={0.7} id="loPhoneGlow" />}
      {on > 0 && <pointLight position={hip.clone().add(RIGHT.clone().multiplyScalar(0.15))} color="#7CF0A9" intensity={0.22 * pulse} distance={0} decay={2} />}
      {nk > 0.01 && (
        <mesh position={hip.clone().add(RIGHT.clone().multiplyScalar(0.45)).add(v(0, 0.3 + (f >= STARE ? 0.02 * Math.sin((f - STARE) * 0.3) : 0), 0.15))} rotation={[0, 0.5, 0]} scale={[0.62 * nk, 0.29 * nk, 1]} material={noteMat} renderOrder={6} geometry={geo('loNoteGeo', () => new THREE.PlaneGeometry(1, 1))} />
      )}
      {/* the fries bag in his other hand */}
      {lHand && (
        <group position={lHand.clone().add(v(0, -0.17, 0))} rotation={[0, YAW, 0.04 * Math.sin(f * 0.2)]}>
          <mesh material={bagMat} castShadow geometry={geo('loBagGeo', () => {
            const g = new THREE.BoxGeometry(0.2, 0.26, 0.12, 4, 4, 2);
            const p = g.attributes.position;
            for (let i = 0; i < p.count; i++) {
              const y = p.getY(i);
              p.setX(i, p.getX(i) * (1 + 0.06 * (0.13 - y)));
              p.setZ(i, p.getZ(i) * (1 - 0.2 * Math.max(0, y)));
            }
            g.computeVertexNormals();
            return g;
          })} />
          <mesh position={[0, 0.15, 0]} material={plain('#C99A62', { roughness: 0.9 })} geometry={geo('loBagTop', () => new THREE.BoxGeometry(0.2, 0.04, 0.05))} />
        </group>
      )}
      {/* pebbles and the PLINK flashes on the glass */}
      {THROWS.map((_, i) => {
        const p = pebble(f, i, rig?.samples.get(THROWS[i][1])?.R?.pos);
        return p ? <mesh key={i} position={p} material={plain('#9A948A', { roughness: 0.9 })} geometry={geo('loPebble', () => new THREE.DodecahedronGeometry(0.022))} /> : null;
      })}
      {THROWS.map(([, , h], i) => {
        if (f < h || f >= h + 9) return null;
        const k = seg(f, h, h + 9);
        return <Halo key={`h${i}`} p={HITS[i].clone().add(v(0, 0, 0.05))} s={(i === 2 ? 0.9 : 0.55) * (0.4 + k)} c="#FFFFFF" i={1.4 * (1 - k)} id={`loPlink${i}`} />;
      })}
      {/* Zzz drifting out of the window */}
      {ZS.flatMap((z0, i) =>
        [0, 30, 60, 90, 120, 150].map((t0) => {
          const k = seg(f, t0 + z0, t0 + z0 + 24);
          if (k <= 0 || k >= 1) return null;
          const s = Math.sin(Math.PI * k);
          return (
            <group key={`${i}-${t0}`} position={[WINDOW.x + 0.3 + 0.25 * k + 0.1 * i, WINDOW.y + 0.25 + 0.45 * k + 0.12 * i, WINDOW.z + 0.15]} rotation={[0, 0, 0.2 - 0.1 * i]} scale={s * (0.7 + 0.2 * i)}>
              <Sign w={0.16} h={0.16} text="Z" bg="#1C2A52" fg="#FFFFFF" depth={0.02} border={null} radius={50} glow={0.3} />
            </group>
          );
        }),
      )}
      {rig?.head && f >= 2 && (
        <group position={[rig.head.pos.x, rig.head.pos.y + 0.4, rig.head.pos.z + 0.05]} scale={E.back(seg(f, 2, 8))}>
          <Sign w={0.5} h={0.16} text="CONNOR" bg={BLUE} fg="#FFFFFF" depth={0.03} glow={0.25} radius={40} />
        </group>
      )}
    </>
  );
};

// ---------------------------------------------------------------- the house at night
const STARS = (() => {
  const r = rng(77);
  return Array.from({ length: 60 }, () => [(r() - 0.5) * 14, 4 + r() * 5, -6 - r() * 4, 0.02 + r() * 0.03] as [number, number, number, number]);
})();
const House: React.FC = () => {
  const wall = surface('loWall', stucco('#5B6E9A', 51), { bumpScale: 0.3, roughness: 0.9 });
  const trim = '#E8E6F0';
  return (
    <group position={[0, 0, HOUSE_Z]}>
      <mesh position={[0, 1.75, -0.6]} material={wall} castShadow receiveShadow geometry={geo('loHouse', () => metric(new THREE.BoxGeometry(4.2, 3.5, 1.2), 1.4))} />
      {/* the roof */}
      <mesh position={[0, 3.5, -0.6]} rotation={[0, Math.PI / 4, 0]} scale={[3.2, 1.2, 1.25]} material={plain('#2B2236', { roughness: 0.8 })} castShadow geometry={geo('loRoof', () => new THREE.ConeGeometry(1, 1, 4))} />
      {/* upstairs window: dark, curtains, a sill */}
      <group position={[WINDOW.x, WINDOW.y, 0.01]}>
        <Box p={[0, 0, 0]} s={[0.86, 0.96, 0.05]} c={trim} r={0.01} />
        <mesh position={[0, 0, 0.03]} material={plain('#0E1430', { roughness: 0.05, metalness: 0.6 })} geometry={geo('loGlass', () => new THREE.PlaneGeometry(0.74, 0.84))} />
        {[-1, 1].map((s) => (
          <mesh key={s} position={[s * 0.27, 0, 0.032]} material={plain('#3A2E5A', { roughness: 0.9 })} geometry={geo('loCurtain', () => new THREE.PlaneGeometry(0.18, 0.84))} />
        ))}
        <Box p={[0, 0, 0.05]} s={[0.03, 0.84, 0.02]} c={trim} r={0.004} />
        <Box p={[0, 0, 0.05]} s={[0.74, 0.03, 0.02]} c={trim} r={0.004} />
        <Box p={[0, -0.5, 0.06]} s={[0.94, 0.05, 0.12]} c={trim} r={0.01} />
      </group>
      {/* another upstairs window, also dark */}
      <group position={[-1.2, WINDOW.y, 0.01]}>
        <Box p={[0, 0, 0]} s={[0.7, 0.86, 0.05]} c={trim} r={0.01} />
        <mesh position={[0, 0, 0.03]} material={plain('#0E1430', { roughness: 0.05, metalness: 0.6 })} geometry={geo('loGlass2', () => new THREE.PlaneGeometry(0.6, 0.76))} />
      </group>
      {/* the front door, the keypad and the porch light */}
      <group position={[-0.95, 0, 0.01]}>
        <Box p={[0, 1.05, 0]} s={[0.92, 2.14, 0.05]} c={trim} r={0.01} />
        <Box p={[0, 1.02, 0.03]} s={[0.8, 2.04, 0.05]} c="#8A2E3A" r={0.01} o={{ r: 0.5 }} />
        <mesh position={[0.3, 1.0, 0.065]} material={plain('#D9B24A', { metalness: 0.9, roughness: 0.25 })} geometry={geo('loKnob', () => new THREE.SphereGeometry(0.03, 12, 8))} />
        <Box p={[0.6, 1.15, 0.04]} s={[0.12, 0.18, 0.03]} c="#1E1A24" r={0.01} />
        <mesh position={[0.6, 1.17, 0.058]} material={plain('#5C7CF0', { emissive: '#5C7CF0', emissiveIntensity: 1.5 })} geometry={geo('loKeypad', () => new THREE.PlaneGeometry(0.08, 0.1))} />
        <Box p={[0, 0.06, 0.28]} s={[1.3, 0.12, 0.6]} c="#9A94A6" r={0.01} />
        <group position={[0.62, 2.0, 0.08]}>
          <Box p={[0, 0, 0]} s={[0.1, 0.16, 0.1]} c="#1E1A24" r={0.01} />
          <mesh position={[0, -0.02, 0.04]} material={plain('#FFE0A0', { emissive: '#FFD27A', emissiveIntensity: 2.5 })} geometry={geo('loPorchBulb', () => new THREE.SphereGeometry(0.035, 12, 8))} />
        </group>
      </group>
      {/* downstairs window: a dim lamp left on */}
      <group position={[0.9, 1.25, 0.01]}>
        <Box p={[0, 0, 0]} s={[1.0, 0.86, 0.05]} c={trim} r={0.01} />
        <mesh position={[0, 0, 0.03]} material={plain('#2A2A48', { emissive: '#3A3466', emissiveIntensity: 0.6 })} geometry={geo('loGlass3', () => new THREE.PlaneGeometry(0.9, 0.76))} />
        <Box p={[0, 0, 0.05]} s={[0.03, 0.76, 0.02]} c={trim} r={0.004} />
      </group>
    </group>
  );
};
const Set: React.FC<{ f: number }> = () => {
  const lawn = once('loLawn', () => new THREE.MeshStandardMaterial({ color: '#2E5A3A', roughness: 0.95 }));
  return (
    <>
      <color attach="background" args={['#101A38']} />
      <fog attach="fog" args={['#1A2448', 8, 22]} />
      <Sky top="#0A1230" mid="#1C2A52" low="#2E4078" />
      {STARS.map(([x, y, z, s], i) => (
        <mesh key={i} position={[x, y, z]} material={plain('#FFFFFF', { emissive: '#FFFFFF', emissiveIntensity: 2 })} geometry={geo('loStar', () => new THREE.SphereGeometry(1, 6, 4))} scale={s} />
      ))}
      <mesh position={[-3.2, 6.2, -9]} material={plain('#F2F0E6', { emissive: '#F2F0E6', emissiveIntensity: 1.4 })} geometry={geo('loMoon', () => new THREE.SphereGeometry(0.55, 24, 16))} />
      <Halo p={[-3.2, 6.2, -8.8]} s={3} c="#BFD0FF" i={0.35} id="loMoonGlow" />
      {/* moonlight from behind-left, a warm porch light, a blue fill */}
      <directionalLight position={[-3, 5, 2]} color="#9FB4FF" intensity={1.3} castShadow shadow-mapSize={[2048, 2048]} shadow-bias={-0.0004} shadow-normalBias={0.03}>
        <orthographicCamera attach="shadow-camera" args={[-4, 4, 4, -4, 0.5, 16]} />
      </directionalLight>
      <hemisphereLight args={['#4A5C9A', '#1A2430', 0.9]} />
      <pointLight position={[-0.33, 1.95, HOUSE_Z + 0.3]} color="#FFD27A" intensity={3.5} distance={0} decay={2} castShadow />
      <Halo p={[-0.33, 1.98, HOUSE_Z + 0.15]} s={0.6} c="#FFD27A" i={0.6} id="loPorchGlow" />
      <directionalLight position={[2.5, 2, 4]} color="#7A8CD8" intensity={0.8} />
      <mesh rotation={[-Math.PI / 2, 0, 0]} material={lawn} receiveShadow geometry={geo('loLawnGeo', () => new THREE.PlaneGeometry(14, 10))} />
      {/* the path to the door */}
      {Array.from({ length: 5 }, (_, i) => (
        <mesh key={i} position={[-0.95 + 0.05 * Math.sin(i), 0.006, HOUSE_Z + 0.75 + i * 0.5]} rotation={[-Math.PI / 2, 0, i * 0.3]} material={plain('#8A8494', { roughness: 0.9 })} receiveShadow geometry={geo('loSlab', () => new THREE.CircleGeometry(0.2, 7))} />
      ))}
      <House />
      {/* bushes, a mailbox, a street lamp far off */}
      {[[1.6, HOUSE_Z + 0.4, 0.55], [2.3, HOUSE_Z + 0.5, 0.42], [-2.0, HOUSE_Z + 0.35, 0.5]].map(([x, z, s], i) => (
        <mesh key={i} position={[x, s * 0.6, z]} scale={[s, s * 0.75, s * 0.8]} material={plain('#24452F', { roughness: 0.9 })} castShadow receiveShadow geometry={geo('loBush', () => new THREE.IcosahedronGeometry(1, 1))} />
      ))}
      <group position={[1.7, 0, 1.1]}>
        <Cyl p={[0, 0.5, 0]} r={0.03} h={1.0} c="#3A3440" />
        <Box p={[0, 1.08, 0]} s={[0.18, 0.18, 0.36]} c="#2F66E6" r={0.04} />
      </group>
    </>
  );
};

export const lockedout: ClipDef<Props> = {
  id: 'joke-lockedout-3d',
  set: 'custom',
  Set,
  envAt: [0, 1.3, 1.6],
  remap: makeRemap(),
  character: 'blender',
  rigSamples: THROWS.map(([, r]) => r),
  camera: camDef(
    {
      az: [[0, -12], [30, -14], [60, -16], [74, -14], [STARE, 20], [165, 18]],
      y: [[0, 1.3], [STARE, 1.25], [165, 1.3]],
      dist: [[0, 5.3], [28, 5.1], [52, 5.1], [74, 4.8], [STARE, 3.2], [CARD, 3.8], [165, 4.0]],
      ty: [[0, 1.45], [28, 1.5], [74, 1.5], [STARE, 1.1], [CARD, 1.3], [165, 1.3]],
      tx: [[0, -0.2], [74, -0.2], [STARE, -0.4], [165, -0.3]],
      tz: [[0, -0.3], [74, -0.3], [STARE, 0.5], [165, 0.4]],
      fov: [[0, 42], [165, 42]],
    },
    [[28, 0.15], [52, 0.2], [74, 0.45]],
    [74],
  ),
  state: ({ t, f }: Shot) => ({ body: connor(t), props: { f } }),
  Props: LockProps as React.FC<{ shot: Shot; props: Props; rig?: RigView; cast?: CastView[] }>,
  words: [
    { f: 29, text: 'PLINK', x: 640, y: 620, size: 90, rot: -8, dur: 16 },
    { f: 33, text: 'BZZT', x: 300, y: 1500, size: 70, rot: -10, color: '#7CF0A9', dur: 14 },
    { f: 53, text: 'PLINK', x: 860, y: 560, size: 100, rot: 8, dur: 16 },
    { f: 59, text: 'BZZT', x: 300, y: 1500, size: 70, rot: 8, color: '#7CF0A9', dur: 14 },
    { f: 75, text: 'PLINK!', x: 700, y: 720, size: 150, rot: -6, color: '#FFD064', dur: 24 },
    { f: 85, text: 'BZZZT', x: 300, y: 1520, size: 80, rot: -8, color: '#7CF0A9', dur: 20 },
  ],
  shorts: true,
  cardLift: 0.1,
  card: { kind: 'ribbon', title: 'LOCKED OUT', start: CARD, pts: '1', unit: 'CODE', caption: 'IT WAS ON HIS PHONE', color: BLUE, dark: '#1C46A8', light: '#D6E2FF' },
  fx: fxHits([[74, 0.4]], { bloom: 0.9 }),
};
