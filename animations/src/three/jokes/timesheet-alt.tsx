import React from 'react';
import * as THREE from 'three';
import { RigView } from '../blender/rig';
import { E, rng, seg } from '../kit/math';
import { ArmPose, armTrack, v } from '../kit/moves';
import { BodySpec, faceTimeline, makeRemap } from '../kit/rig';
import { CastView, ClipDef, Shot } from '../kit/stage';
import { local, stepFoot } from './altkit';
import { ARM, Box, Cyl, Sign, bodyOf, camDef, fxHits, pelvisY, reach } from './kit';
import { Cone, FONTS, Halo, geo, metric, neonTex, once, picture, planks, plain, surface } from './look';

// joke-timesheet-alt-3d · The Time Sheet, take two. Same night, same deadline,
// new room: karaoke. Jake's on the little stage in a spotlight, mic in hand,
// belting it out (LA LA LAAA). His pocket buzzes (14): TIME SHEET DUE 11:59.
// !!! He doesn't stop singing. Mic at his mouth in one hand, he thumbs the
// whole time sheet in on his phone with the other (32-88) while the crowd
// yells at him and the neon clock over the stage clicks to 11:59. SEND (90):
// SUBMITTED. He drops the mic (98, THUD) and throws both arms up: MADE IT!
// (102). Card 122, the same card as the first take.

const BUZZ = 14;
const PULL = 18;
const READ = 24;
const TYPE = 32;
const SEND = 90;
const DROP = 97;
const VICTORY = 102;
const CARD = 122;

const ORANGE = '#E39A2E';
const H = 0.26; // the stage's height
const ME = { x: 0, z: 0 };
const MOUTH = 1.8; // real mouth height standing on the floor

const beat = (t: number) => Math.sin((Math.PI * 2 * t) / 15);
const typing = (t: number) => t >= TYPE && t < SEND + 2;

// ---------------------------------------------------------------- where he is, and where the mic and phone are
const frameAt = (t: number) => {
  const sway = t < VICTORY ? 0.035 * beat(t) : 0;
  const yaw = 0.05 * Math.sin(t * 0.07) + (t >= DROP ? -0.1 * E.inOut(seg(t, DROP, DROP + 6)) : 0);
  const hop = t >= VICTORY ? 0.06 * Math.max(0, Math.sin((Math.PI * (t - VICTORY)) / 7)) * (t < VICTORY + 14 ? 1 : 0) : 0;
  const bounce = t < VICTORY ? 0.012 * Math.abs(beat(t * 0.5)) : 0;
  const pel = v(ME.x + sway, pelvisY(1.02 + H) - 0.02 * (typing(t) ? 1 : 0) + bounce + hop, ME.z);
  return { pel, yaw, P: local(pel.x, pel.z, yaw) };
};
/** the mic: grille at his mouth, handle angled down and forward */
const micPose = (t: number) => {
  const { P } = frameAt(t);
  const look = typing(t) ? 0.06 : 0;
  const grille = P(0.03, MOUTH + H - 0.07 - look, 0.2 - look * 0.3);
  const end = P(0.1, MOUTH + H - 0.27 - look, 0.27);
  const held = { grille, end };
  if (t < DROP) return held;
  // dropped: it falls from his hand to the stage and bounces once
  const u = (t - DROP) / 30;
  const fallY = Math.max(H + 0.04, grille.y - 9.8 * u * u * 0.5);
  const landT = Math.sqrt((2 * (grille.y - H - 0.04)) / 9.8);
  const after = Math.max(0, u - landT);
  const bounceY = after > 0 ? 0.08 * Math.max(0, Math.sin(Math.PI * Math.min(1, after / 0.22))) : 0;
  const drift = v(0.15, 0, 0.18).multiplyScalar(Math.min(u, landT + 0.3));
  const g = v(grille.x, fallY + bounceY, grille.z).add(drift);
  const tip = Math.min(1, u / (landT || 1));
  const dir = end.clone().sub(grille).normalize().lerp(v(0.8, 0, 0.6).normalize(), tip);
  return { grille: g, end: g.clone().add(dir.multiplyScalar(0.2)) };
};
/** the phone: in his pocket, then up in front of his chest, screen to his face; then held high */
const phonePose = (t: number): { p: THREE.Vector3; q: THREE.Quaternion } => {
  const { P, yaw } = frameAt(t);
  const dir = (x: number, y: number, z: number) => local(0, 0, yaw)(x, y, z).normalize();
  const basis = (len: THREE.Vector3, n: THREE.Vector3) => {
    const x = len.clone().cross(n).normalize();
    const z = x.clone().cross(len).normalize();
    return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, len, z));
  };
  const pocket = { p: P(-0.21, 0.98 + H, 0.04), q: basis(dir(0, -1, 0), dir(-1, 0, 0)) };
  const jit = typing(t) ? 0.004 * Math.sin(t * 2.7) : 0;
  const view = { p: P(-0.1, 1.27 + H + jit, 0.33), q: basis(dir(0, 0.55, 1), dir(0, 0.85, -0.5)) };
  const high = { p: P(-0.36, 2.05 + H, 0.2), q: basis(dir(0, 1, 0.15), dir(0, -0.15, 1)) };
  const buzz = t >= BUZZ && t < PULL + 2 ? v(0.004 * Math.sin(t * 9), 0, 0) : v(0, 0, 0);
  const k = E.inOut(seg(t, PULL, READ - 2));
  const k2 = E.inOut(seg(t, VICTORY - 3, VICTORY + 3));
  const p = pocket.p.clone().lerp(view.p, k).lerp(high.p, k2).add(buzz);
  const q = pocket.q.clone().slerp(view.q, k).slerp(high.q, k2);
  return { p, q };
};

// ---------------------------------------------------------------- Jake
const sing: ArmPose = { at: [0.55, 0.32, 0.45], axis: [0.3, 0.3, 1], pole: [0.6, -1, -0.2], shape: 'open', palm: [0, 0.4, 1] };
const armR = armTrack([[0, sing], [10, ARM.hang, 5], [VICTORY - 2, ARM.up, 4]]);
const micArm: ArmPose = { at: [0.2, 0.75, 0.35], axis: [0, 1, 0], pole: [0.55, -1, 0.05], shape: 'grip' };
const armL = armTrack([[0, micArm], [DROP + 1, ARM.up, 4]]);
const face = faceTimeline(
  [[0, 'kiss'], [5, 'happy'], [10, 'kiss'], [BUZZ, 'focus'], [READ, 'panic'], [READ + 6, 'grit'], [TYPE + 10, 'strain'], [56, 'grit'], [70, 'strain'], [SEND, 'pop'], [DROP, 'cocky'], [VICTORY, 'grin']],
  { blinks: [8, 40, 62, 84] },
);
const body = (t: number): BodySpec => {
  const { pel, yaw, P } = frameAt(t);
  const fc = face(t);
  const reading = t >= READ - 4 && t < SEND + 4;
  fc.gaze = reading ? [-0.06, -0.45] : t >= VICTORY ? [0, 0.25] : [0, 0.05];
  const tap = t < VICTORY ? Math.max(0, beat(t)) : 0;
  const feet = {
    L: stepFoot(t, { x: ME.x + 0.18, z: ME.z + 0.02, yaw: 0.2, y: H }, []),
    R: stepFoot(t, { x: ME.x - 0.17, z: ME.z - 0.02, yaw: -0.18, y: H }, []),
  };
  feet.R.pitch = -0.25 * tap; // toes tap the beat
  const b = bodyOf({
    pelvis: pel,
    torso: [reading ? 0.12 : t >= VICTORY ? -0.12 : -0.05, yaw + (reading ? 0.08 : 0), 0.05 * beat(t) * (t < VICTORY ? 1 : 0)],
    armL: armL(t),
    armR: armR(t),
    feet,
    head: [reading ? 0.32 : t >= VICTORY ? -0.25 : -0.12 + 0.05 * beat(t * 0.5), 0.12 * Math.sin(t * 0.21) * (reading ? 0.2 : 1), 0.06 * beat(t)],
    face: fc,
    shrug: t >= SEND - 2 && t < DROP ? 0.4 : 0.15,
  });
  // the mic in his left hand at his mouth until he drops it
  const mic = micPose(t);
  if (t < DROP + 1) reach(b, 'L', mic.end.clone().lerp(mic.grille, 0.35), 1, 'grip');
  // the phone: his right hand goes to his pocket, then holds it up to read and thumb in
  const ph = phonePose(t);
  const wPhone = t < PULL - 3 ? 0 : E.inOut(seg(t, PULL - 3, PULL));
  if (t < VICTORY + 6) reach(b, 'R', ph.p.clone().add(v(0, -0.04, 0).applyQuaternion(ph.q)), t >= VICTORY - 3 ? 1 : wPhone, 'grip');
  else reach(b, 'R', ph.p.clone().add(v(0, -0.04, 0).applyQuaternion(ph.q)), 1, 'grip');
  void P;
  return b;
};

// ---------------------------------------------------------------- the mic, the phone
const screenTex = (key: string, draw: (c: CanvasRenderingContext2D, w: number, h: number) => void) =>
  picture(`tsalt-${key}`, 256, 512, (c, w, h) => {
    c.fillStyle = '#0E1020';
    c.fillRect(0, 0, w, h);
    draw(c, w, h);
  });
const center = (c: CanvasRenderingContext2D, text: string, y: number, size: number, color: string) => {
  c.font = `${size}px ${FONTS.title}`;
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.fillStyle = color;
  c.fillText(text, 128, y);
};
const SCREENS = {
  dark: () => screenTex('dark', () => {}),
  alert: () =>
    screenTex('alert', (c, w) => {
      c.fillStyle = ORANGE;
      c.fillRect(14, 150, w - 28, 210);
      center(c, 'TIME SHEET', 205, 40, '#FFFFFF');
      center(c, 'DUE', 255, 36, '#FFFFFF');
      center(c, '11:59', 310, 58, '#2A1608');
    }),
  form: () =>
    screenTex('form', (c, w) => {
      center(c, 'TIME SHEET', 50, 34, ORANGE);
      for (let i = 0; i < 7; i++) {
        c.fillStyle = '#2A2E48';
        c.fillRect(20, 90 + i * 38, w - 40, 28);
        c.fillStyle = '#7BE3A0';
        c.fillRect(24, 94 + i * 38, (w - 60) * (0.4 + ((i * 37) % 50) / 100), 20);
      }
      c.fillStyle = '#4A8BFF';
      c.fillRect(40, 380, w - 80, 70);
      center(c, 'SEND', 416, 44, '#FFFFFF');
    }),
  sent: () =>
    screenTex('sent', (c, w) => {
      c.fillStyle = '#2FB86A';
      c.beginPath();
      c.arc(w / 2, 200, 80, 0, Math.PI * 2);
      c.fill();
      c.strokeStyle = '#FFFFFF';
      c.lineWidth = 18;
      c.beginPath();
      c.moveTo(w / 2 - 40, 200);
      c.lineTo(w / 2 - 10, 232);
      c.lineTo(w / 2 + 44, 168);
      c.stroke();
      center(c, 'SUBMITTED', 330, 38, '#7BE3A0');
      center(c, '11:59 PM', 380, 30, '#FFFFFF');
    }),
};
const screenMat = (k: keyof typeof SCREENS) => once(`tsalt-screen-${k}`, () => new THREE.MeshBasicMaterial({ map: SCREENS[k](), toneMapped: false }));
const Phone: React.FC<{ f: number }> = ({ f }) => {
  const k: keyof typeof SCREENS = f < BUZZ ? 'dark' : f < TYPE ? 'alert' : f < SEND + 1 ? 'form' : 'sent';
  const glow = f >= BUZZ ? 1 : 0;
  return (
    <group>
      <Box s={[0.078, 0.158, 0.009]} c="#1A1A22" r={0.008} o={{ r: 0.3, m: 0.4 }} />
      <mesh position={[0, 0, 0.0052]} material={screenMat(k)} geometry={geo('tsalt-screenG', () => new THREE.PlaneGeometry(0.07, 0.148))} />
      {glow > 0 && <Halo p={[0, 0, 0.04]} s={0.22} c={k === 'sent' ? '#7BE3A0' : '#9FB8FF'} i={0.35} id={`tsaltPhone${k}`} />}
      {f >= SEND && f < SEND + 6 && <Halo p={[0, -0.04, 0.03]} s={0.3 * (1 - (f - SEND) / 6)} c="#FFFFFF" i={1.2} id="tsaltPress" />}
    </group>
  );
};
const Mic: React.FC = () => (
  <group>
    <mesh position={[0, -0.095, 0]} material={plain('#16161C', { roughness: 0.35 })} castShadow geometry={geo('tsalt-micH', () => new THREE.CylinderGeometry(0.02, 0.014, 0.17, 16))} />
    <mesh position={[0, -0.005, 0]} material={plain('#2A2A32', { roughness: 0.3, metalness: 0.6 })} geometry={geo('tsalt-micR', () => new THREE.CylinderGeometry(0.026, 0.022, 0.025, 16))} />
    <mesh position={[0, 0.025, 0]} material={plain('#C8CCD6', { roughness: 0.35, metalness: 0.9 })} castShadow geometry={geo('tsalt-micG', () => new THREE.SphereGeometry(0.036, 18, 14))} />
  </group>
);
const UPV = new THREE.Vector3(0, 1, 0);

type Props = { f: number };
const TsProps: React.FC<{ shot: Shot; props: Props; rig?: RigView; cast?: CastView[] }> = ({ props: { f } }) => {
  const mic = micPose(f);
  const micQ = new THREE.Quaternion().setFromUnitVectors(UPV, mic.grille.clone().sub(mic.end).normalize());
  const ph = phonePose(f);
  const sent = f >= SEND + 2 && f < CARD;
  return (
    <>
      <group position={mic.grille.clone().add(mic.end).multiplyScalar(0.5).add(mic.grille.clone().sub(mic.end).multiplyScalar(0.25))} quaternion={micQ}>
        <Mic />
      </group>
      <group position={ph.p} quaternion={ph.q}>
        <Phone f={f} />
      </group>
      {f >= READ - 1 && f < TYPE + 8 && (
        <group position={ph.p.clone().add(v(0, -0.15, 0.06))} scale={E.back(seg(f, READ - 1, READ + 4)) * (1 - seg(f, TYPE + 4, TYPE + 8))}>
          <Sign w={0.44} h={0.2} text="TIME SHEET|DUE 11:59" bg={ORANGE} fg="#FFFFFF" depth={0.03} glow={0.3} radius={40} />
        </group>
      )}
      {sent && (
        <group position={ph.p.clone().add(v(0, 0.24, 0))} scale={E.back(seg(f, SEND + 2, SEND + 7)) * (1 - seg(f, VICTORY - 2, VICTORY + 2))}>
          <Sign w={0.62} h={0.17} text="SUBMITTED" bg="#2FB86A" fg="#FFFFFF" depth={0.03} glow={0.3} radius={40} />
        </group>
      )}
    </>
  );
};

// ---------------------------------------------------------------- the karaoke bar
const clockTex = (text: string) => neonTex(text, '#FF4FA3', { w: 512, h: 192, size: 120 });
const lyricsTex = () =>
  picture('tsalt-lyrics', 512, 288, (c, w, h) => {
    const g = c.createLinearGradient(0, 0, w, h);
    g.addColorStop(0, '#2B1B6E');
    g.addColorStop(1, '#0B3B6A');
    c.fillStyle = g;
    c.fillRect(0, 0, w, h);
    c.font = `54px ${FONTS.title}`;
    c.textAlign = 'center';
    c.fillStyle = '#FFE15C';
    c.fillText('LA LA LA LAAA', w / 2, h * 0.45);
    c.fillStyle = '#FFFFFF';
    c.font = `40px ${FONTS.title}`;
    c.fillText('ONE MORE TIME', w / 2, h * 0.72);
    c.fillStyle = '#FF4FA3';
    c.fillRect(40, h - 30, w * 0.55, 10);
  });
const Set: React.FC<{ f: number }> = ({ f }) => {
  const floor = surface('tsalt-floor', planks({ hue: 20, light: 18, sat: 30, n: 8, seed: 61, gloss: 1 }), { bumpScale: 0.4, roughness: 0.45 });
  const r = rng(5);
  const folds = Array.from({ length: 26 }, (_, i) => ({ x: -3.2 + i * 0.25 + r() * 0.04, r: 0.13 + r() * 0.03 }));
  const minute = f < 40 ? '11:57' : f < 70 ? '11:58' : '11:59';
  const neonClock = once(`tsalt-clock-${minute}`, () => new THREE.MeshBasicMaterial({ map: clockTex(minute), transparent: true, toneMapped: false, depthWrite: false }));
  const sign = once('tsalt-sign', () => new THREE.MeshBasicMaterial({ map: neonTex('KARAOKE', '#3DE0FF', { w: 1024, h: 256, size: 170 }), transparent: true, toneMapped: false, depthWrite: false }));
  const lyrics = once('tsalt-lyricsMat', () => new THREE.MeshBasicMaterial({ map: lyricsTex(), toneMapped: false }));
  const late = minute === '11:59' ? 0.7 + 0.3 * Math.sin(f * 0.8) : 1;
  const strip = new THREE.Color().setHSL((f * 0.006) % 1, 0.9, 0.55);
  const crowd = Array.from({ length: 7 }, (_, i) => ({ x: -1.5 + i * 0.5 + (r() - 0.5) * 0.2, z: 1.7 + r() * 0.5, s: 0.9 + r() * 0.2, bob: r() * 6 }));
  return (
    <>
      <color attach="background" args={['#07050C']} />
      {/* light: a warm follow spot from the front, magenta and cyan from behind, a dim room */}
      <hemisphereLight args={['#4A3A6A', '#1A1018', 0.55]} />
      <spotLight position={[0.4, 4.2, 3.2]} target-position={[0, 1.2, 0]} angle={0.32} penumbra={0.55} color="#FFE2BA" intensity={140} distance={0} decay={2} castShadow shadow-mapSize={[2048, 2048]} shadow-bias={-0.0003} />
      <pointLight position={[-1.6, 2.4, -0.9]} color="#FF4FA3" intensity={9} distance={0} decay={2} />
      <pointLight position={[1.6, 2.4, -0.9]} color="#3DE0FF" intensity={9} distance={0} decay={2} />
      <directionalLight position={[-2, 2.5, 5]} color="#B8C6FF" intensity={0.45} />
      <Cone from={[0.4, 4.2, 3.2]} to={[0, 0.3, 0]} r={1.2} r0={0.12} color="#FFE6C2" k={0.16} />
      {/* floor, stage, curtain */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} material={floor} receiveShadow geometry={geo('tsalt-floor', () => metric(new THREE.PlaneGeometry(12, 10), 1.6))} />
      <Box p={[0, H / 2, -0.35]} s={[3.6, H, 2.2]} c="#22191E" r={0.02} o={{ r: 0.5 }} />
      <mesh position={[0, H + 0.001, -0.35]} rotation={[-Math.PI / 2, 0, 0]} material={floor} receiveShadow geometry={geo('tsalt-stageTop', () => metric(new THREE.PlaneGeometry(3.6, 2.2), 1.6))} />
      <mesh position={[0, H - 0.04, 0.76]} material={plain('#000000', { emissive: strip, emissiveIntensity: 2.5 })} geometry={geo('tsalt-strip', () => new THREE.BoxGeometry(3.6, 0.03, 0.02))} />
      {folds.map((fo, i) => (
        <mesh key={i} position={[fo.x, 1.8, -1.42 + (i % 2) * 0.05]} material={plain('#8E1424', { roughness: 0.85 })} receiveShadow castShadow geometry={geo(`tsalt-fold${i % 3}`, () => new THREE.CylinderGeometry(fo.r, fo.r, 3.6, 12))} />
      ))}
      <Box p={[0, 3.45, -1.3]} s={[7, 0.5, 0.3]} c="#5A0C16" r={0.03} />
      <mesh position={[0, 3.0, -1.2]} material={sign} geometry={geo('tsalt-signG', () => new THREE.PlaneGeometry(1.7, 0.42))} />
      <Halo p={[0, 3.0, -1.0]} s={1.6} c="#3DE0FF" i={0.25} id="tsaltSignGlow" />
      {/* the neon clock and the lyrics screen over the stage */}
      <group position={[1.05, 2.45, -1.15]}>
        <Box s={[0.95, 0.38, 0.06]} c="#120A14" r={0.03} />
        <mesh position={[0, 0, 0.035]} material={neonClock} geometry={geo('tsalt-clockG', () => new THREE.PlaneGeometry(0.9, 0.34))} />
        <Halo p={[0, 0, 0.2]} s={0.9} c="#FF4FA3" i={0.3 * late} id="tsaltClockGlow" />
      </group>
      <group position={[-1.05, 2.4, -1.15]} rotation={[0, 0.15, 0]}>
        <Box s={[1.1, 0.66, 0.06]} c="#0A0A10" r={0.02} />
        <mesh position={[0, 0, 0.035]} material={lyrics} geometry={geo('tsalt-lyricsG', () => new THREE.PlaneGeometry(1.04, 0.6))} />
      </group>
      {/* a stool with his drink, a speaker */}
      <group position={[0.95, H, -0.4]}>
        <Cyl p={[0, 0.36, 0]} r={0.02} h={0.72} c="#B0B4C0" o={{ m: 0.8, r: 0.3 }} />
        <Cyl p={[0, 0.74, 0]} r={0.18} h={0.06} c="#2A2230" />
        <Cyl p={[0, 0.02, 0]} r={0.16} h={0.03} c="#B0B4C0" o={{ m: 0.8, r: 0.3 }} />
        <Cyl p={[0.05, 0.84, 0]} r={0.035} r2={0.045} h={0.14} c="#FFB347" o={{ r: 0.1, e: '#FF9A2E', ei: 0.4 }} />
      </group>
      <Box p={[-1.45, H + 0.35, -0.3]} s={[0.45, 0.7, 0.4]} c="#16141A" r={0.03} rot={[0, 0.4, 0]} />
      <Cyl p={[-1.38, H + 0.42, -0.1]} rot={[Math.PI / 2, 0, 0.4]} r={0.13} h={0.02} c="#3A3640" />
      {/* the crowd in silhouette, a couple of phones up */}
      {crowd.map((c, i) => {
        const bob = 0.03 * Math.max(0, Math.sin(f * 0.42 + c.bob));
        return (
          <group key={i} position={[c.x, bob, c.z]} scale={c.s}>
            <mesh position={[0, 0.7, 0]} material={plain('#0B0910', { roughness: 0.9 })} geometry={geo('tsalt-crowdB', () => new THREE.CapsuleGeometry(0.2, 0.9, 6, 12))} />
            <mesh position={[0, 1.45, 0]} material={plain('#0B0910', { roughness: 0.9 })} geometry={geo('tsalt-crowdH', () => new THREE.SphereGeometry(0.13, 16, 12))} />
            {i % 3 === 1 && <Halo p={[0.18, 1.75, 0]} s={0.12} c="#FFFFFF" i={0.8} id="tsaltCrowdPhone" />}
          </group>
        );
      })}
    </>
  );
};
export const timesheetAlt: ClipDef<Props> = {
  id: 'joke-timesheet-alt-3d',
  set: 'custom',
  Set,
  envAt: [0, 1.5, 1.2],
  remap: makeRemap(),
  character: 'blender',
  camera: camDef(
    {
      az: [[0, 4], [BUZZ, 10], [READ - 2, 12], [READ + 2, 6], [TYPE + 2, 2], [60, -22], [70, -10], [SEND - 4, 8], [SEND + 4, 8], [SEND + 8, 4], [165, 2]],
      y: [[0, 1.35], [BUZZ, 1.6], [READ - 2, 1.75], [READ + 2, 1.85], [TYPE + 2, 1.8], [60, 1.75], [70, 1.9], [SEND - 4, 1.85], [SEND + 4, 1.85], [SEND + 8, 1.5], [165, 1.45]],
      dist: [[0, 4.4], [BUZZ, 3.1], [READ - 2, 2.2], [READ + 2, 1.7], [TYPE + 2, 1.9], [60, 2.3], [70, 3.4], [SEND - 4, 1.7], [SEND + 4, 1.6], [SEND + 8, 3.6], [165, 4.2]],
      ty: [[0, 1.6], [BUZZ, 1.55], [READ - 2, 1.75], [READ + 2, 1.85], [TYPE + 2, 1.8], [60, 1.75], [70, 1.95], [SEND - 4, 1.8], [SEND + 4, 1.8], [SEND + 8, 1.7], [165, 1.65]],
      tx: [[0, 0], [READ - 2, -0.05], [READ + 2, -0.08], [TYPE + 2, -0.05], [60, 0.0], [70, 0.35], [SEND - 4, -0.05], [SEND + 4, -0.05], [SEND + 8, 0.0], [165, 0]],
      tz: [[0, -0.2], [READ - 2, 0.1], [READ + 2, 0.2], [TYPE + 2, 0.15], [60, 0.0], [70, -0.3], [SEND - 4, 0.15], [SEND + 4, 0.15], [SEND + 8, -0.1], [165, -0.2]],
      fov: [[0, 40], [165, 40]],
    },
    [[BUZZ, 0.15], [READ, 0.3], [SEND, 0.3], [DROP + 6, 0.5], [VICTORY, 0.3]],
    [SEND],
  ),
  state: ({ t, f }: Shot) => ({ body: body(t), props: { f } }),
  Props: TsProps,
  words: [
    { f: 2, text: 'LA LA LAAA', x: 760, y: 560, size: 110, rot: 8, color: '#3DE0FF', dur: 12 },
    { f: BUZZ, text: 'BZZT', x: 300, y: 1360, size: 100, rot: -8, color: '#FFE7C2', dur: 9 },
    { f: READ + 1, text: '!!!', x: 860, y: 700, size: 170, rot: 8, dur: 8 },
    { f: TYPE + 3, text: 'tap tap tap', x: 300, y: 1420, size: 74, rot: -6, dur: 12 },
    { f: 44, text: "JAKE IT'S YOUR VERSE", x: 540, y: 520, size: 66, rot: -4, color: '#3DE0FF', dur: 12 },
    { f: 56, text: 'TAP TAP TAP', x: 780, y: 1400, size: 86, rot: 6, color: '#FFE15C', dur: 12 },
    { f: 60, text: '(still singing)', x: 330, y: 760, size: 70, rot: -6, color: '#FFD3E2', dur: 12 },
    { f: 72, text: "it's 11:59!!", x: 420, y: 560, size: 84, rot: -4, color: '#FF4FA3', dur: 13 },
    { f: SEND, text: 'SEND.', x: 760, y: 1200, size: 120, rot: 8, color: '#7BE3A0', dur: 7 },
    { f: DROP + 6, text: 'THUD', x: 760, y: 1700, size: 100, rot: -8, dur: 9 },
    { f: VICTORY + 1, text: 'MADE IT!', x: 540, y: 470, size: 170, rot: -5, color: '#FFD064', dur: 18 },
  ],
  shorts: true,
  cardLift: 0.12,
  card: { kind: 'ribbon', title: 'THE TIME SHEET', start: CARD, pts: 'DUE', unit: '11:59', caption: 'SUBMITTED FROM THE CLUB', color: ORANGE, dark: '#A8661A', light: '#FFE7C2' },
  fx: fxHits([[READ, 0.3], [SEND, 0.45], [VICTORY, 0.35]], { bloom: 0.9 }),
};
