import React, { useMemo } from 'react';
import * as THREE from 'three';
import { RigView } from '../blender/rig';
import { E, noise1, rng, seg } from '../kit/math';
import { ArmPose, armTrack, v } from '../kit/moves';
import { faceTimeline, makeRemap } from '../kit/rig';
import { CastView, ClipDef, Shot } from '../kit/stage';
import { ARM, Box, Confetti, Cyl, Sign, bodyOf, camDef, fxHits, pelvisY, stance } from './kit';
import { FONTS, Halo, geo, metric, once, picture, planks, plain, surface } from './look';

// joke-retire-3d · Retire the Number. A dark arena. The spotlights CLUNK on
// (6). Dylan stands at centre court and salutes (14) as his teal LA4 jersey,
// a big 4 on it, rises slowly to the rafters on its wires (18-74). It locks in
// beside the other banners (76): confetti, camera flashes, the crowd goes up,
// and Dylan throws both arms up (80) and hops (82). Card 120.

const LIGHTS = 6;
const SALUTE = 14;
const RISE0 = 16;
const RISE1 = 74;
const LOCK = 76;
const CHAMP = 80;
const HOP = 82;
const CARD = 120;

const TEAL = '#1FA3A0';
const STAND: [number, number] = [0, 0.35];
const J_X = 0;
const J_Z = -1.35;
const J_Y0 = 1.45;
const J_Y1 = 4.55;

// ---------------------------------------------------------------- Dylan
const salute: ArmPose = { at: [0.2, 0.98, 0.2], axis: [-0.8, 0.45, 0.2], pole: [1, -0.1, -0.2], shape: 'open', palm: [0, -0.4, 0.9] };
const armR = armTrack([[0, ARM.hang], [SALUTE, ARM.hang], [SALUTE + 6, salute, 6], [CHAMP - 3, salute], [CHAMP, ARM.up, 3], [HOP + 22, ARM.cheer, 6], [HOP + 34, ARM.up, 6]]);
const armL = armTrack([[0, ARM.hang], [CHAMP - 2, ARM.hang], [CHAMP + 1, ARM.up, 3], [HOP + 22, ARM.cheer, 6], [HOP + 34, ARM.up, 6]]);
const face = faceTimeline(
  [[0, 'breath'], [LIGHTS, 'wow'], [10, 'smile'], [SALUTE + 4, 'focus'], [50, 'smile'], [LOCK, 'wow'], [CHAMP, 'grin'], [HOP + 10, 'happy']],
  { blinks: [4, 30, 58, 96, 112] },
);
/** where the jersey is: a slow ease up its wires, a sway, a squash when it locks */
const jerseyY = (f: number) => J_Y0 + (J_Y1 - J_Y0) * E.inOut(seg(f, RISE0, RISE1));
const dylan = (t: number) => {
  const hop = t >= HOP && t < HOP + 10 ? 0.22 * Math.sin(Math.PI * seg(t, HOP, HOP + 10)) : 0;
  const crouch = t >= HOP - 3 && t < HOP ? 0.04 * Math.sin(Math.PI * seg(t, HOP - 3, HOP)) : 0;
  const pelvis = v(STAND[0], pelvisY(1.02) + hop - crouch + 0.004 * Math.sin(t * 0.3), STAND[1]);
  const st = stance(STAND[0], STAND[1], 0, 0.17);
  const lift = (ft: typeof st.L) => ({ ...ft, at: (ft.at as THREE.Vector3).clone().add(v(0, hop * 0.9, 0)), pitch: hop > 0.02 ? 0.35 : 0 });
  const fc = face(t);
  // he watches it go up: the head tips back to follow the jersey
  const look = t < RISE0 ? 0 : Math.min(1, (jerseyY(t) - 1.6) / 2.6);
  const back = t < CHAMP ? look : look * (1 - E.inOut(seg(t, CHAMP + 4, CHAMP + 16)));
  fc.gaze = [0, 0.25 * back];
  return bodyOf({
    pelvis,
    torso: [-0.03 - 0.06 * back, 0.02 * noise1(t * 0.05, 2), 0],
    armL: armL(t),
    armR: armR(t),
    feet: hop > 0 ? { L: lift(st.L), R: lift(st.R) } : st,
    head: [-0.5 * back, 0, 0],
    face: fc,
    shrug: 0.06,
  });
};

// ---------------------------------------------------------------- the jersey, the banners
const jerseyTex = () =>
  picture('rt-jersey', 512, 620, (c, w, h) => {
    c.clearRect(0, 0, w, h);
    const path = () => {
      c.beginPath();
      c.moveTo(150, 20);
      c.quadraticCurveTo(w / 2, 90, w - 150, 20);
      c.lineTo(w - 70, 30);
      c.quadraticCurveTo(w - 80, 150, w - 30, 210);
      c.lineTo(w - 40, h - 20);
      c.lineTo(40, h - 20);
      c.lineTo(30, 210);
      c.quadraticCurveTo(80, 150, 70, 30);
      c.closePath();
    };
    path();
    c.fillStyle = TEAL;
    c.fill();
    c.lineWidth = 16;
    c.strokeStyle = '#FFFFFF';
    c.stroke();
    c.lineWidth = 6;
    c.strokeStyle = '#136E6C';
    c.stroke();
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.font = `92px ${FONTS.title}`;
    c.lineJoin = 'round';
    c.lineWidth = 14;
    c.strokeStyle = '#136E6C';
    c.strokeText('LA4', w / 2, 175);
    c.fillStyle = '#FFFFFF';
    c.fillText('LA4', w / 2, 175);
    c.font = `330px ${FONTS.title}`;
    c.lineWidth = 22;
    c.strokeText('4', w / 2, 420);
    c.fillStyle = '#FFFFFF';
    c.fillText('4', w / 2, 420);
  });
const bannerTex = (key: string, top: string, big: string, color: string) =>
  picture(key, 256, 400, (c, w, h) => {
    c.fillStyle = color;
    c.beginPath();
    c.moveTo(0, 0);
    c.lineTo(w, 0);
    c.lineTo(w, h - 60);
    c.lineTo(w / 2, h);
    c.lineTo(0, h - 60);
    c.closePath();
    c.fill();
    c.strokeStyle = '#FFFFFF';
    c.lineWidth = 10;
    c.stroke();
    c.fillStyle = '#FFFFFF';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.font = `46px ${FONTS.title}`;
    c.fillText(top, w / 2, 70);
    c.font = `150px ${FONTS.title}`;
    c.fillText(big, w / 2, 210);
  });
const BANNERS: [number, string, string, string][] = [[-2.3, 'MVP', '11', '#7A2E3A'], [-1.25, 'CHAMPS', '23', '#2E3A7A'], [1.25, 'ALL-STAR', '8', '#5A3A7A'], [2.3, 'CHAMPS', '24', '#7A5A2E']];
const clothGeo = (key: string, w: number, h: number) =>
  geo(key, () => {
    const g = new THREE.PlaneGeometry(w, h, 10, 12);
    return g;
  });
const FLASH: [number, number, number][] = (() => {
  const r = rng(41);
  return [78, 84, 88, 93, 98, 104, 108, 112, 116, 124, 132].map((f) => [f, (r() - 0.5) * 5.4, 0] as [number, number, number]).map(([f, x], i) => [f, x, i % 3]);
})();
type Props = { f: number };
const RetireProps: React.FC<{ shot: Shot; props: Props; rig?: RigView }> = ({ props: { f }, rig }) => {
  const y = jerseyY(f);
  const sway = f >= RISE0 && f < LOCK ? 0.05 * Math.sin((f - RISE0) * 0.22) : 0;
  const squash = f >= LOCK ? 1 - 0.1 * Math.exp(-(f - LOCK) / 3) * Math.cos((f - LOCK) * 1.4) : 1;
  const jMat = once('rtJerseyMat', () => new THREE.MeshStandardMaterial({ map: jerseyTex(), transparent: true, alphaTest: 0.4, side: THREE.DoubleSide, roughness: 0.75 }));
  // the cloth ripples a little as it rises
  const jGeo = useMemo(() => new THREE.PlaneGeometry(1.0, 1.21, 12, 14), []);
  const pos = jGeo.attributes.position;
  const base = useMemo(() => Float32Array.from(pos.array as Float32Array), [pos]);
  const amp = f < LOCK ? 0.02 + 0.015 * Math.sin(f * 0.13) : 0.02 * Math.exp(-(f - LOCK) / 10);
  for (let i = 0; i < pos.count; i++) {
    const x = base[i * 3], yy = base[i * 3 + 1];
    pos.setZ(i, amp * Math.sin(x * 5 + f * 0.25) * (0.6 - yy * 0.4) + 0.03 * Math.cos(x * 3.1));
  }
  pos.needsUpdate = true;
  jGeo.computeVertexNormals();
  const lockK = f >= LOCK ? 1 - seg(f, LOCK, LOCK + 14) : 0;
  return (
    <>
      {/* the jersey on its hanger bar and wires */}
      <group position={[J_X, y, J_Z]} rotation={[0, 0, sway]}>
        <group scale={[1, squash, 1]} position={[0, -0.62 * (1 - squash), 0]}>
          <Cyl p={[0, 0.02, 0]} r={0.018} h={1.12} c="#D8D6E0" rot={[0, 0, Math.PI / 2]} o={{ m: 0.8, r: 0.3 }} />
          <mesh position={[0, -0.6, 0]} material={jMat} castShadow geometry={jGeo} />
        </group>
        {[-0.5, 0.5].map((x) => (
          <Cyl key={x} p={[x, 3.0, 0]} r={0.004} h={6} c="#B8B6C4" o={{ m: 0.9, r: 0.2 }} />
        ))}
      </group>
      <pointLight position={[J_X, y - 0.4, J_Z + 1.4]} color="#FFF4E0" intensity={f >= LIGHTS ? 4 : 0} distance={0} decay={2} />
      {lockK > 0 && <Halo p={[J_X, y - 0.6, J_Z + 0.2]} s={2.4 * (1.2 - lockK * 0.2)} c="#FFFFFF" i={0.9 * lockK} id="rtLockFlash" />}
      {f >= LOCK && <Confetti f={f} f0={LOCK} at={[J_X, J_Y1 - 0.4, J_Z + 0.4]} n={110} spread={1.6} up={2.2} seed={3} />}
      {f >= LOCK + 6 && <Confetti f={f} f0={LOCK + 6} at={[-1.6, 0.4, -0.6]} n={60} spread={0.7} up={4.2} seed={8} />}
      {f >= LOCK + 6 && <Confetti f={f} f0={LOCK + 6} at={[1.6, 0.4, -0.6]} n={60} spread={0.7} up={4.2} seed={9} />}
      {/* camera flashes in the crowd */}
      {FLASH.map(([f0, x, row], i) => (f >= f0 && f < f0 + 6 ? <Halo key={i} p={[x, 1.2 + row * 0.55, -3.0 - row * 0.6]} s={0.5 * (0.4 + seg(f, f0, f0 + 6))} c="#FFFFFF" i={1.6 * (1 - seg(f, f0, f0 + 6))} id={`rtFlash${i}`} /> : null))}
      {rig?.head && f >= 2 && (
        <group position={[rig.head.pos.x, rig.head.pos.y + 0.4, rig.head.pos.z + 0.05]} scale={E.back(seg(f, LIGHTS, LIGHTS + 6))}>
          <Sign w={0.48} h={0.16} text="DYLAN" bg={TEAL} fg="#FFFFFF" depth={0.03} glow={0.25} radius={40} />
        </group>
      )}
    </>
  );
};

// ---------------------------------------------------------------- the arena
const CROWD = (() => {
  const r = rng(4);
  const cols = ['#5A4E8A', '#8A4E5A', '#3E6E8A', '#6E8A4E', '#8A6E3E', '#4E8A7A', '#1FA3A0'];
  const skins = ['#F0B98F', '#C98B5E', '#8D5A3B', '#F2C6A0'];
  const out: { x: number; row: number; c: string; s: string; ph: number }[] = [];
  for (let row = 0; row < 5; row++) for (let i = 0; i < 16; i++) out.push({ x: -4 + i * 0.52 + (row % 2) * 0.26 + (r() - 0.5) * 0.12, row, c: cols[Math.floor(r() * cols.length)], s: skins[Math.floor(r() * skins.length)], ph: r() * 6 });
  return out;
})();
const Set: React.FC<{ f: number }> = ({ f }) => {
  const on = f >= LIGHTS ? 1 : 0;
  const court = surface('rtCourt', planks({ hue: 34, light: 60, sat: 46, n: 10, seed: 23, gloss: 0.6 }), { bumpScale: 0.2, roughness: 0.35 });
  const banners = useMemo(() => BANNERS.map(([, top, big, c], i) => new THREE.MeshStandardMaterial({ map: bannerTex(`rt-ban${i}`, top, big, c), roughness: 0.8, side: THREE.DoubleSide })), []);
  const cheer = f >= LOCK + 2 ? 1 : 0;
  return (
    <>
      <color attach="background" args={['#06070E']} />
      <fog attach="fog" args={['#06070E', 7, 16]} />
      <hemisphereLight args={['#2A3050', '#100C14', 0.25 + 0.35 * on]} />
      {/* the spots: two from high in front, crossing on centre court */}
      <directionalLight position={[-2.2, 6, 4]} color="#FFF2E0" intensity={on * 2.3} castShadow shadow-mapSize={[2048, 2048]} shadow-bias={-0.0004} shadow-normalBias={0.03}>
        <orthographicCamera attach="shadow-camera" args={[-4, 4, 6, -3, 0.5, 18]} />
      </directionalLight>
      <directionalLight position={[2.4, 6, 4]} color="#E0ECFF" intensity={on * 1.2} />
      <pointLight position={[0, 3, 1.5]} color="#FFFFFF" intensity={on * 3} distance={0} decay={2} />
      <directionalLight position={[0, 2, -4]} color="#4A7CFF" intensity={0.5 + 0.4 * on} />
      <mesh rotation={[-Math.PI / 2, 0, 0]} material={court} receiveShadow geometry={geo('rtCourtGeo', () => metric(new THREE.PlaneGeometry(10, 7), 1.0))} />
      {/* court lines and centre circle */}
      <mesh position={[0, 0.004, 0]} rotation={[-Math.PI / 2, 0, 0]} material={plain('#FFFFFF', { roughness: 0.4 })} geometry={geo('rtCircle', () => new THREE.RingGeometry(1.0, 1.05, 64))} />
      <mesh position={[0, 0.003, 0]} rotation={[-Math.PI / 2, 0, 0]} material={plain(TEAL, { roughness: 0.4 })} geometry={geo('rtCircleIn', () => new THREE.CircleGeometry(0.42, 48))} />
      <Box p={[0, 0.003, 0]} s={[0.05, 0.002, 7]} c="#FFFFFF" />
      {/* the pool of light he stands in, and the beams */}
      {on > 0 && <mesh position={[STAND[0], 0.006, STAND[1]]} rotation={[-Math.PI / 2, 0, 0]} material={once('rtPoolMat', () => new THREE.MeshBasicMaterial({ color: '#FFF4E0', transparent: true, opacity: 0.22, depthWrite: false, toneMapped: false }))} geometry={geo('rtPool', () => new THREE.CircleGeometry(0.9, 48))} />}
      {on > 0 && [-1, 1].map((s) => (
        <mesh key={s} position={[s * 1.6, 3.4, 2.1]} rotation={[0.55, 0, -s * 0.42]} material={once('rtBeamMat', () => new THREE.MeshBasicMaterial({ color: '#FFF4E0', transparent: true, opacity: 0.07, depthWrite: false, side: THREE.DoubleSide, toneMapped: false }))} geometry={geo('rtBeam', () => new THREE.ConeGeometry(0.9, 7, 32, 1, true))} />
      ))}
      {/* the stands: rows of seats rising behind, a crowd that jumps when it locks */}
      {[0, 1, 2, 3, 4].map((row) => (
        <Box key={row} p={[0, 0.25 + row * 0.55, -2.8 - row * 0.6]} s={[10, 0.5, 0.6]} c="#1A1C2A" r={0.02} o={{ r: 0.8 }} />
      ))}
      {CROWD.map((p, i) => {
        const jump = cheer ? Math.max(0, Math.sin((f - LOCK) * 0.45 + p.ph)) * 0.12 : 0.01 * Math.sin(f * 0.1 + p.ph);
        const yy = 0.5 + p.row * 0.55 + jump;
        const z = -2.8 - p.row * 0.6;
        const arms = cheer && Math.sin(p.ph * 3) > -0.3;
        return (
          <group key={i} position={[p.x, yy, z]}>
            <Box p={[0, 0.22, 0]} s={[0.32, 0.4, 0.22]} c={p.c} r={0.08} o={{ r: 0.9 }} />
            <mesh position={[0, 0.54, 0]} material={plain(p.s, { roughness: 0.8 })} geometry={geo('rtHead', () => new THREE.SphereGeometry(0.12, 14, 10))} />
            {arms && [-1, 1].map((s) => <Box key={s} p={[s * 0.17, 0.62, 0]} s={[0.07, 0.36, 0.07]} c={p.c} r={0.03} rot={[0, 0, -s * 0.25]} />)}
          </group>
        );
      })}
      {/* rafters, the other banners, a scoreboard */}
      <Box p={[0, 5.4, -1.4]} s={[10, 0.12, 0.12]} c="#2A2C3A" o={{ m: 0.6, r: 0.4 }} />
      {BANNERS.map(([x], i) => (
        <group key={i} position={[x, 4.55, -1.45]} rotation={[0, 0, 0.02 * Math.sin(f * 0.05 + i)]}>
          <Cyl p={[0, 0.42, 0]} r={0.015} h={0.84} c="#B8B6C4" />
          <mesh position={[0, -0.36, 0]} material={banners[i]} geometry={clothGeo('rtBanGeo', 0.62, 0.97)} />
        </group>
      ))}
      <group position={[0, 6.6, -2.4]}>
        <Box p={[0, 0, 0]} s={[2.0, 0.9, 0.9]} c="#14161F" r={0.05} />
        <mesh position={[0, 0, 0.46]} material={plain('#FF6A3A', { emissive: '#FF6A3A', emissiveIntensity: 0.4 + on })} geometry={geo('rtScore', () => new THREE.PlaneGeometry(1.6, 0.5))} />
      </group>
    </>
  );
};

export const retire: ClipDef<Props> = {
  id: 'joke-retire-3d',
  set: 'custom',
  Set,
  envAt: [0, 1.4, 1.4],
  remap: makeRemap(),
  character: 'blender',
  camera: camDef(
    {
      az: [[0, 12], [40, 8], [LOCK, 4], [CHAMP + 10, 10], [165, 14]],
      y: [[0, 1.1], [RISE1, 1.0], [CHAMP + 10, 1.25], [165, 1.3]],
      dist: [[0, 3.8], [SALUTE, 3.6], [50, 4.8], [LOCK, 5.6], [CHAMP + 8, 4.0], [CARD, 4.2], [165, 4.4]],
      ty: [[0, 1.3], [SALUTE, 1.4], [50, 2.4], [LOCK, 3.3], [CHAMP + 8, 1.5], [CARD, 1.45], [165, 1.45]],
      tx: [[0, 0], [165, 0]],
      tz: [[0, 0.1], [50, -0.5], [LOCK, -0.9], [CHAMP + 8, 0.1], [165, 0.1]],
      fov: [[0, 42], [LOCK, 46], [CHAMP + 8, 42], [165, 42]],
    },
    [[LIGHTS, 0.15], [LOCK, 0.35], [CHAMP, 0.15]],
    [LOCK],
  ),
  state: ({ t, f }: Shot) => ({ body: dylan(t), props: { f } }),
  Props: RetireProps as React.FC<{ shot: Shot; props: Props; rig?: RigView; cast?: CastView[] }>,
  words: [{ f: LIGHTS, text: 'CLUNK', x: 540, y: 520, size: 120, rot: -4, dur: 18 }],
  cardLift: 0.1,
  card: { kind: 'ribbon', title: 'RETIRE THE|NUMBER', start: CARD, pts: '4', unit: 'PTS', caption: 'LA4 FOREVER', color: TEAL, dark: '#136E6C', light: '#C9F2F0' },
  fx: fxHits([[LOCK, 0.35]], { bloom: 1.0 }),
};
