import React, { useLayoutEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { RigView } from '../blender/rig';
import { E, rng, seg } from '../kit/math';
import { ArmPose, armTrack, v } from '../kit/moves';
import { BodySpec, Pose, faceTimeline, makeRemap } from '../kit/rig';
import { CastView, ClipDef, Shot } from '../kit/stage';
import { ARM, Box, Confetti, Cyl, Sign, bodyOf, camDef, fxHits, pelvisY, placer, reach, stance } from './kit';
import { Cone, FONTS, Halo, geo, once, picture, plain } from './look';
import { Beanie, Cap, OnHead } from './wear';

// joke-timesheet-3d · The Time Sheet. A club at last call: LED floor, lasers,
// a disco ball, a neon clock over the DJ reading 11:57. Jake's dancing by a
// high-top (UNTZ UNTZ). His phone buzzes (16): TIME SHEET DUE 11:59. !!!
// (24-31). He slams a laptop down on the table (SLAM! 36) and types like mad
// (42-90) while the boys yell at him (JAKE COME DANCE, is that a LAPTOP, bro
// it's 11:59). CLICK! (92): SUBMITTED. MADE IT! (102), confetti, back to
// dancing. Card 122.

const BUZZ = 16;
const READ = 24;
const POP = 31;
const SLAM = 36;
const TYPE = 42;
const PRESS = 92;
const VICTORY = 102;
const CARD = 122;

const ORANGE = '#E39A2E';
const NEON = ['#FF4FA3', '#3DE0FF', '#FFE15C', '#8C6CFF'];
const JAKE: [number, number] = [0, 0];
const TABLE = v(0.46, 0, 0.02);
const TOP = 1.04; // table top height
const LAPTOP = v(0.44, TOP + 0.012, 0.02);
const KEYS = v(0.36, TOP + 0.03, 0.02);

const beat = (t: number) => Math.abs(Math.sin((Math.PI * t) / 15));

// ---------------------------------------------------------------- Jake
const pump: ArmPose = { at: [0.28, 1.1, 0.18], axis: [0, 1, 0], pole: [1, -0.3, -0.3], shape: 'fist' };
const pumpLow: ArmPose = { at: [0.3, 0.7, 0.3], axis: [0, 1, 0], pole: [1, -0.5, -0.3], shape: 'fist' };
const phone: ArmPose = { at: [0.08, 0.42, 0.34], axis: [1, 0, 0.3], pole: [1, -0.6, -0.2], shape: 'grip', palm: [0, 1, 0.3] };
const armR = armTrack([[0, pumpLow], [BUZZ, pumpLow, 1], [BUZZ + 4, phone, 4], [SLAM - 3, phone, 1], [SLAM, ARM.hang, 2], [VICTORY - 1, ARM.hang, 1], [VICTORY + 1, ARM.cheer, 4], [VICTORY + 16, pump, 6]]);
const armL = armTrack([[0, ARM.hips], [BUZZ, ARM.hips, 1], [BUZZ + 4, ARM.hang, 4], [SLAM, ARM.hang, 2], [VICTORY - 1, ARM.hang, 1], [VICTORY + 1, ARM.cheer, 4], [VICTORY + 16, ARM.hips, 6]]);
const jFace = faceTimeline(
  [[0, 'happy'], [BUZZ, 'smile'], [READ - 2, 'focus'], [READ, 'pop'], [POP, 'panic'], [SLAM, 'grit'], [60, 'strain'], [75, 'grit'], [PRESS, 'focus'], [PRESS + 2, 'wow'], [VICTORY, 'happy'], [CARD, 'grin']],
  { blinks: [10, 46, 70, 84, 112] },
);
const dancePel = (x: number, z: number, t: number, k = 1) => v(x + 0.02 * Math.sin((Math.PI * t) / 15) * k, pelvisY(1.0) - 0.045 * beat(t) * k, z);

const jake = (t: number): BodySpec => {
  const fc = jFace(t);
  const dancing = t < BUZZ + 2 ? 1 : t >= VICTORY + 8 ? 1 : 0;
  const toTable = E.inOut(seg(t, SLAM - 4, SLAM)) * (1 - E.inOut(seg(t, VICTORY + 2, VICTORY + 10)));
  const yaw = 0.45 + (Math.PI / 2 - 0.45) * toTable;
  const typing = t >= TYPE - 4 && t < PRESS + 3 ? 1 : 0;
  const hop = t >= VICTORY && t < VICTORY + 7 ? 0.12 * Math.sin(Math.PI * seg(t, VICTORY, VICTORY + 7)) : 0;
  const pel = dancePel(JAKE[0], JAKE[1], t, dancing).add(v(0, hop - 0.05 * toTable, 0));
  const reading = t >= READ - 4 && t < SLAM - 2 ? 1 : 0;
  fc.gaze = reading || typing ? [0, -0.45] : [0.1, 0];
  const b = bodyOf({
    pelvis: pel,
    torso: [0.04 + 0.26 * typing + 0.1 * reading, yaw, 0.08 * Math.sin((Math.PI * t) / 30) * dancing],
    armL: armL(t),
    armR: armR(t),
    feet: stance(JAKE[0], JAKE[1], yaw, 0.18),
    head: [0.42 * reading + 0.32 * typing + (t >= POP && t < SLAM - 2 ? -0.1 : 0), 0, 0.12 * Math.sin((Math.PI * t) / 15) * dancing],
    face: fc,
    shrug: t >= POP && t < SLAM ? 0.5 : 0.14,
  });
  // the slam: both palms on the table
  const slam = t < SLAM ? E.in(seg(t, SLAM - 3, SLAM)) : 1 - E.inOut(seg(t, SLAM + 2, TYPE - 2));
  const P = placer(JAKE[0], JAKE[1], yaw);
  void P;
  if (slam > 0.001) {
    reach(b, 'L', v(TABLE.x - 0.12, TOP + 0.02, TABLE.z - 0.22), slam, 'open');
    reach(b, 'R', v(TABLE.x - 0.12, TOP + 0.02, TABLE.z + 0.22), slam, 'open');
  }
  // typing: fingers on the keys, hopping fast; the big CLICK with the right
  const tk = t < TYPE ? E.inOut(seg(t, TYPE - 4, TYPE)) : 1 - E.inOut(seg(t, PRESS + 2, PRESS + 6));
  if (tk > 0.001) {
    const h = (s: number) => 0.025 * Math.max(0, Math.sin(t * 2.3 + s));
    const press = t >= PRESS - 6 && t < PRESS ? 0.16 * Math.sin(Math.PI * seg(t, PRESS - 6, PRESS)) : 0;
    reach(b, 'L', v(KEYS.x, KEYS.y + h(0), KEYS.z - 0.09), tk, 'open');
    reach(b, 'R', v(KEYS.x + 0.02, KEYS.y + h(1.7) + press, KEYS.z + 0.09), tk, t >= PRESS - 6 && t < PRESS + 4 ? 'point' : 'open');
  }
  return b;
};

// ---------------------------------------------------------------- the boys
type Bro = { x: number; z: number; yaw: number; seed: number; shout: number; at: ArmPose };
const yell: ArmPose = { at: [0.12, 0.66, 0.26], axis: [0, 1, 0], pole: [1, -0.6, -0.2], shape: 'open', palm: [-1, 0, 0.3] };
const BRO1: Bro = { x: -0.95, z: -1.0, yaw: 0.9, seed: 1, shout: 50, at: yell };
const BRO2: Bro = { x: -0.15, z: -1.55, yaw: 0.55, seed: 2, shout: 64, at: ARM.point };
const broFace = faceTimeline([[0, 'happy'], [48, 'grin'], [62, 'wow'], [76, 'panic'], [VICTORY, 'happy']], { blinks: [20, 55, 90, 130] });
const bro = (t: number, B: Bro): BodySpec => {
  const tt = t + B.seed * 4;
  const shouting = (t >= B.shout - 2 && t < B.shout + 10) || (B.seed === 1 && t >= 76 && t < 88) ? 1 : 0;
  const fc = broFace(t + B.seed);
  fc.gaze = [0.3, 0];
  const up = (s: number): ArmPose => ({ at: [0.32 + 0.06 * s, 1.0 + 0.12 * Math.sin((Math.PI * tt) / 15 + s), 0.2], axis: [0, 1, 0], pole: [1, -0.3, -0.3], shape: s > 0 ? 'fist' : 'open', palm: [0, 0, 1] });
  const yawTo = B.yaw + 0.5 * shouting;
  return bodyOf({
    pelvis: dancePel(B.x, B.z, tt),
    torso: [0.05 + 0.15 * shouting, yawTo, 0.1 * Math.sin((Math.PI * tt) / 30)],
    armL: shouting ? B.at : up(1),
    armR: shouting && B.seed === 1 ? yell : up(-1),
    feet: stance(B.x, B.z, B.yaw, 0.2),
    head: [-0.1 * beat(tt), 0.2 * shouting, 0.12 * Math.sin((Math.PI * tt) / 15)],
    face: shouting ? { ...fc, ...broFace(62) } : fc,
    shrug: 0.18,
  });
};

// ---------------------------------------------------------------- props
const sheetTex = () =>
  picture('ts-sheet', 512, 320, (c, w, h) => {
    c.fillStyle = '#F4F6FA';
    c.fillRect(0, 0, w, h);
    c.fillStyle = '#2F66E6';
    c.fillRect(0, 0, w, 44);
    c.fillStyle = '#FFFFFF';
    c.font = `30px ${FONTS.title}`;
    c.textBaseline = 'middle';
    c.fillText('TIME SHEET  ·  WEEK 49', 16, 23);
    c.strokeStyle = '#C8CEDA';
    c.lineWidth = 2;
    for (let i = 0; i <= 8; i++) {
      const y = 60 + i * 30;
      c.beginPath();
      c.moveTo(12, y);
      c.lineTo(w - 12, y);
      c.stroke();
    }
    for (const x of [12, 150, 260, 370, w - 12]) {
      c.beginPath();
      c.moveTo(x, 60);
      c.lineTo(x, 300);
      c.stroke();
    }
    c.fillStyle = '#5A6478';
    c.font = `20px ${FONTS.title}`;
    ['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT', 'SUN', 'TOTAL'].forEach((d, i) => c.fillText(d, 22, 76 + i * 30));
  });
const Laptop: React.FC<{ f: number }> = ({ f }) => {
  const drop = E.in(seg(f, SLAM - 4, SLAM));
  const open = E.back(seg(f, SLAM + 1, SLAM + 6));
  const y = f < SLAM ? LAPTOP.y + 1.0 * (1 - drop) : LAPTOP.y;
  const rows = Math.floor(8 * seg(f, TYPE + 2, PRESS - 4));
  const done = f >= PRESS;
  const sheet = once('tsSheet', () => new THREE.MeshBasicMaterial({ map: sheetTex(), toneMapped: false }));
  if (f < SLAM - 4) return null;
  // the laptop faces -x (toward Jake); the hinge is on its +x edge
  return (
    <group position={[LAPTOP.x, y, LAPTOP.z]} rotation={[0, -Math.PI / 2, 0]}>
      <Box p={[0, 0, 0]} s={[0.34, 0.018, 0.24]} c="#B8BEC8" r={0.006} o={{ m: 0.85, r: 0.3 }} />
      <Box p={[0, 0.0095, 0.02]} s={[0.3, 0.002, 0.12]} c="#2A2D34" r={0.002} shadow={false} />
      <group position={[0, 0.009, -0.12]} rotation={[-(Math.PI / 2) * 1.12 * open + (Math.PI / 2) * 0 + Math.PI / 2 - Math.PI / 2, 0, 0]}>
        <group rotation={[Math.PI / 2 - 1.85 * open + (1 - open) * 0, 0, 0]}>
          <Box p={[0, 0, 0.115]} s={[0.34, 0.012, 0.23]} c="#B8BEC8" r={0.006} o={{ m: 0.85, r: 0.3 }} />
          <group position={[0, -0.0065, 0.115]} rotation={[Math.PI / 2, 0, 0]}>
            <mesh rotation={[0, 0, Math.PI]} material={done ? plain('#2FD27A', { emissive: '#2FD27A', emissiveIntensity: 1.4 }) : sheet} geometry={geo('tsScreen', () => new THREE.PlaneGeometry(0.31, 0.2))} />
            {!done &&
              Array.from({ length: rows }, (_, i) => (
                <mesh key={i} position={[0.02, 0.055 - i * 0.0185, -0.001]} rotation={[0, Math.PI, 0]} material={plain('#2F66E6', { emissive: '#7CA8FF', emissiveIntensity: 0.6 })} geometry={geo('tsRow', () => new THREE.PlaneGeometry(0.2, 0.008))} />
              ))}
            {done && <Sign p={[0, 0, -0.003]} rot={[0, Math.PI, 0]} w={0.26} h={0.07} text="SUBMITTED" bg="#2FD27A" fg="#FFFFFF" depth={0.001} border={null} />}
          </group>
        </group>
      </group>
      {f >= SLAM && <pointLight position={[0, 0.25, 0.25]} color={done ? '#6FFFB0' : '#BFD4FF'} intensity={0.5 * open} distance={1.0} decay={2} />}
    </group>
  );
};

const Phone: React.FC<{ s?: { pos: THREE.Vector3; q: THREE.Quaternion }; f: number }> = ({ s, f }) => {
  if (!s || f < BUZZ + 1 || f >= SLAM - 2) return null;
  const lit = f >= BUZZ + 1;
  return (
    <group position={s.pos} quaternion={s.q}>
      <group position={[0.02, -0.02, 0.02]} rotation={[0, 0, Math.PI / 2]}>
        <Box s={[0.075, 0.15, 0.01]} c="#15151A" r={0.008} />
        <mesh position={[0, 0, 0.0055]} material={plain('#BFD4FF', { emissive: '#9FC0FF', emissiveIntensity: lit ? 1.4 : 0 })} geometry={geo('tsPhoneScreen', () => new THREE.PlaneGeometry(0.065, 0.135))} />
      </group>
    </group>
  );
};

const TsProps: React.FC<{ shot: Shot; pose: Pose; props: { f: number }; rig?: RigView; cast?: CastView[] }> = ({ props: { f }, rig, cast }) => {
  const head = rig?.head;
  const hr = rig?.sockets.R;
  const out = 1 - seg(f, CARD - 6, CARD);
  const note = f >= READ - 2 && f < SLAM ? E.back(seg(f, READ - 2, READ + 3)) * (1 - seg(f, SLAM - 3, SLAM)) : 0;
  const ok = f >= PRESS ? E.back(seg(f, PRESS, PRESS + 6)) * (1 - seg(f, CARD - 6, CARD)) : 0;
  return (
    <>
      <Laptop f={f} />
      <Phone s={hr} f={f} />
      {/* the notification over his phone */}
      {note > 0 && head && (
        <group position={head.pos.clone().add(v(0.06, 0.36, 0.08))} rotation={[0, 0.7, 0]} scale={note * 0.8}>
          <Sign w={0.62} h={0.24} text="TIME SHEET|DUE 11:59" bg="#FFFFFF" fg="#1A1A22" depth={0.02} glow={0.15} radius={30} />
          <Sign p={[-0.24, 0.1, 0.012]} w={0.12} h={0.05} text="WORK" bg="#2F66E6" fg="#FFFFFF" depth={0.004} border={null} radius={20} />
        </group>
      )}
      {ok > 0 && (
        <group position={[LAPTOP.x + 0.05, LAPTOP.y + 0.95, LAPTOP.z + 0.45]} rotation={[0, 0.9, 0]} scale={ok * 0.85}>
          <Sign w={0.56} h={0.2} text="SUBMITTED 11:59" bg="#2FD27A" fg="#FFFFFF" depth={0.03} glow={0.5} radius={30} />
        </group>
      )}
      <Halo p={LAPTOP.clone().add(v(0.06, 0.16, 0))} s={0.5} c={f >= PRESS ? '#6FFFB0' : '#9FC0FF'} i={f >= SLAM + 2 ? 0.18 : 0} id="tsScreenGlow" />
      {f >= VICTORY && <Confetti f={f} f0={VICTORY + 1} at={[JAKE[0], 2.4, JAKE[1]]} n={90} spread={1.2} up={2.4} seed={21} />}
      <OnHead head={cast?.[0]?.rig?.head} at={[0, 0.07, -0.01]} rot={[-0.12, 0, 0]}>
        <Cap c="#1FA3A0" dark="#FFFFFF" />
      </OnHead>
      <OnHead head={cast?.[1]?.rig?.head} at={[0, 0.05, -0.02]} rot={[-0.1, 0, 0]}>
        <Beanie c="#B45AC8" dark="#7A3B9E" />
      </OnHead>
      {head && (
        <group position={[head.pos.x, head.pos.y + 0.44, head.pos.z]} scale={E.back(seg(f, 3, 8)) * out * (1 - note)}>
          <Sign w={0.46} h={0.15} text="JAKE" bg={ORANGE} fg="#FFFFFF" depth={0.03} glow={0.2} radius={40} />
        </group>
      )}
    </>
  );
};

// ---------------------------------------------------------------- the club
const FLOOR_N = [10, 8];
const LedFloor: React.FC<{ f: number }> = ({ f }) => {
  const ref = useRef<THREE.InstancedMesh>(null);
  const n = FLOOR_N[0] * FLOOR_N[1];
  const mats = useMemo(() => {
    const out: THREE.Matrix4[] = [];
    for (let i = 0; i < FLOOR_N[0]; i++)
      for (let j = 0; j < FLOOR_N[1]; j++) out.push(new THREE.Matrix4().makeTranslation(-3.2 + i * 0.5, 0.004, -3.6 + j * 0.5));
    return out;
  }, []);
  const b = Math.floor(f / 15);
  useLayoutEffect(() => {
    const m = ref.current;
    if (!m) return;
    const c = new THREE.Color();
    mats.forEach((mt, k) => {
      const i = Math.floor(k / FLOOR_N[1]);
      const j = k % FLOOR_N[1];
      m.setMatrixAt(k, mt);
      const pick = (i + j * 2 + b) % 5;
      c.set(pick < 4 ? NEON[pick] : '#101018').multiplyScalar(pick < 4 ? 1.4 - 0.7 * ((f % 15) / 15) : 1);
      m.setColorAt(k, c);
    });
    m.instanceMatrix.needsUpdate = true;
    if (m.instanceColor) m.instanceColor.needsUpdate = true;
  }, [b, f, mats]);
  const mat = once('tsLed', () => new THREE.MeshStandardMaterial({ color: '#ffffff', emissive: '#ffffff', emissiveIntensity: 0.0, roughness: 0.2, metalness: 0.1 }));
  const glow = once('tsLedGlow', () => new THREE.MeshBasicMaterial({ color: '#ffffff', toneMapped: true }));
  void mat;
  return <instancedMesh ref={ref} args={[geo('tsTile', () => new THREE.BoxGeometry(0.47, 0.008, 0.47)), glow, n]} frustumCulled={false} />;
};

const Crowd: React.FC<{ f: number }> = ({ f }) => {
  const people = useMemo(() => {
    const r = rng(33);
    return Array.from({ length: 16 }, () => ({ x: -3.4 + r() * 4.2, z: -2.6 - r() * 2.2, h: 1.6 + r() * 0.25, ph: r() * 15, c: NEON[Math.floor(r() * 4)] }));
  }, []);
  return (
    <>
      {people.map((p, i) => {
        const bob = 0.05 * Math.abs(Math.sin((Math.PI * (f + p.ph)) / 15));
        const arms = (Math.floor((f + p.ph) / 15) + i) % 3 === 0;
        return (
          <group key={i} position={[p.x, -bob, p.z]}>
            <mesh position={[0, p.h * 0.5, 0]} material={plain('#14121C', { roughness: 0.7, emissive: p.c, emissiveIntensity: 0.06 })} geometry={geo('tsBody', () => new THREE.CapsuleGeometry(0.19, 0.9, 6, 12))} scale={[1, p.h / 1.7, 0.8]} />
            <mesh position={[0, p.h + 0.05, 0]} material={plain('#14121C', { roughness: 0.7 })} geometry={geo('tsHead', () => new THREE.SphereGeometry(0.12, 12, 10))} />
            {arms && (
              <>
                <mesh position={[0.18, p.h + 0.15, 0]} rotation={[0, 0, -0.3]} material={plain('#14121C')} geometry={geo('tsArm', () => new THREE.CapsuleGeometry(0.045, 0.5, 4, 8))} />
                <mesh position={[-0.18, p.h + 0.15, 0]} rotation={[0, 0, 0.3]} material={plain('#14121C')} geometry={geo('tsArm', () => new THREE.CapsuleGeometry(0.045, 0.5, 4, 8))} />
              </>
            )}
          </group>
        );
      })}
    </>
  );
};

const clockTex = (txt: string) =>
  picture(`ts-clock-${txt}`, 512, 192, (c, w, h) => {
    c.fillStyle = '#000000';
    c.fillRect(0, 0, w, h);
    c.font = `150px ${FONTS.title}`;
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.shadowColor = '#FF3B3B';
    c.shadowBlur = 30;
    c.fillStyle = '#FFB0A0';
    c.fillText(txt, w / 2, h / 2 + 6);
  });
const Set: React.FC<{ f: number }> = ({ f }) => {
  const b = (f % 15) / 15;
  const kick = 1 - b;
  const time = f < 40 ? '11:57' : f < 80 ? '11:58' : '11:59';
  const clock = once(`tsClock${time}`, () => new THREE.MeshBasicMaterial({ map: clockTex(time), blending: THREE.AdditiveBlending, transparent: true, depthWrite: false }));
  const sweep = (k: number) => Math.sin(f * 0.07 + k * 2.1);
  return (
    <>
      <color attach="background" args={['#06040C']} />
      <fog attach="fog" args={['#120A22', 5, 14]} />
      <hemisphereLight args={['#5A3A9A', '#100818', 0.35]} />
      {/* key light on Jake, a warm bar light, colored club lights moving with the beat */}
      <spotLight position={[2.2, 3.4, 2.6]} angle={0.5} penumbra={0.7} color="#FFE6D0" intensity={22} distance={0} decay={2} castShadow shadow-mapSize={[2048, 2048]} shadow-bias={-0.0006} shadow-normalBias={0.05} target-position={[0, 1, 0]} />
      {[0, 1, 2].map((k) => (
        <pointLight key={k} position={[-1.5 + 2 * Math.sin(f * 0.05 + k * 2), 2.6, -2 + Math.cos(f * 0.05 + k * 2)]} color={NEON[k]} intensity={8 + 5 * kick} distance={7} decay={2} />
      ))}
      <pointLight position={[0.2, 0.4, -1.8]} color={NEON[Math.floor(f / 15) % 4]} intensity={4 * kick} distance={4} decay={2} />
      {/* floor, walls, ceiling */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, 0]} material={plain('#0E0C14', { roughness: 0.25, metalness: 0.3 })} receiveShadow geometry={geo('tsFloor', () => new THREE.PlaneGeometry(14, 12))} />
      <LedFloor f={f} />
      <mesh position={[0, 2, -5.4]} material={plain('#16101E', { roughness: 0.9 })} geometry={geo('tsBack', () => new THREE.PlaneGeometry(14, 4))} />
      <mesh position={[-4.4, 2, 0]} rotation={[0, Math.PI / 2, 0]} material={plain('#1A1224', { roughness: 0.9 })} geometry={geo('tsSide', () => new THREE.PlaneGeometry(12, 4))} />
      <mesh position={[0, 3.6, 0]} rotation={[Math.PI / 2, 0, 0]} material={plain('#08060E', { roughness: 1 })} geometry={geo('tsCeil', () => new THREE.PlaneGeometry(14, 12))} />
      {/* the DJ booth with speaker stacks and the neon clock */}
      <group position={[-1.2, 0, -4.6]}>
        <Box p={[0, 0.55, 0]} s={[2.2, 1.1, 0.7]} c="#1A1A22" r={0.04} o={{ m: 0.5, r: 0.3 }} />
        <mesh position={[0, 0.55, 0.36]} material={plain('#FF4FA3', { emissive: '#FF4FA3', emissiveIntensity: 0.8 + 0.8 * kick })} geometry={geo('tsBoothStrip', () => new THREE.PlaneGeometry(2.1, 0.06))} />
        {[-1.6, 1.6].map((x) => (
          <group key={x} position={[x, 0, 0]}>
            <Box p={[0, 0.9, 0]} s={[0.8, 1.8, 0.6]} c="#121218" r={0.03} />
            {[0.5, 1.3].map((y) => (
              <mesh key={y} position={[0, y, 0.31]} scale={1 + 0.04 * kick} material={plain('#2A2A32', { metalness: 0.6, roughness: 0.4 })} geometry={geo('tsCone', () => new THREE.CircleGeometry(0.26, 24))} />
            ))}
          </group>
        ))}
        <group position={[0, 2.5, 0.1]}>
          <Box s={[1.7, 0.62, 0.06]} c="#0A0A10" r={0.02} />
          <mesh position={[0, 0, 0.04]} material={clock} geometry={geo('tsClockGeo', () => new THREE.PlaneGeometry(1.6, 0.6))} />
          <Halo p={[0, 0, 0.2]} s={2.2} c="#FF3B3B" i={0.35} id="tsClockHalo" />
        </group>
      </group>
      {/* lasers from the booth and a disco ball */}
      {[0, 1, 2, 3].map((k) => (
        <Cone key={k} from={[-1.2, 2.0, -4.3]} to={[-1.2 + 4 * sweep(k), 2.6 + 0.8 * Math.cos(f * 0.05 + k), 0.5]} r={0.04} r0={0.008} color={NEON[k]} k={1.2} />
      ))}
      <group position={[-0.6, 3.1, -1.6]} rotation={[0, f * 0.04, 0]}>
        <mesh material={plain('#DDE2EE', { metalness: 1, roughness: 0.15, flatShading: true })} geometry={geo('tsBall', () => new THREE.IcosahedronGeometry(0.24, 2))} />
        <Cyl p={[0, 0.3, 0]} r={0.008} h={0.4} c="#888" />
      </group>
      <Halo p={[-0.6, 3.1, -1.6]} s={0.9} c="#FFFFFF" i={0.3 + 0.2 * kick} id="tsBallHalo" />
      <Crowd f={f} />
      {/* the high-top table with a drink on it */}
      <group position={[TABLE.x, 0, TABLE.z]}>
        <Cyl p={[0, TOP - 0.02, 0]} r={0.36} h={0.04} c="#2A2A32" o={{ m: 0.6, r: 0.25 }} n={36} />
        <Cyl p={[0, TOP / 2, 0]} r={0.035} h={TOP} c="#8A8F99" o={{ m: 0.9, r: 0.2 }} />
        <Cyl p={[0, 0.02, 0]} r={0.24} h={0.04} c="#2A2A32" o={{ m: 0.6, r: 0.3 }} />
        <group position={[0.12, TOP, -0.2]}>
          <Cyl p={[0, 0.07, 0]} r={0.035} r2={0.03} h={0.14} c="#FFB347" o={{ r: 0.1, m: 0.1 }} />
          <Cyl p={[0.01, 0.16, 0]} r={0.004} h={0.12} c="#FF4FA3" />
        </group>
      </group>
      {/* a neon sign on the side wall */}
      <Sign p={[-4.38, 2.2, -1.2]} rot={[0, Math.PI / 2, 0]} w={1.8} h={0.5} text="LAST CALL" bg="#0A0A10" fg="#3DE0FF" depth={0.02} glow={1.2} border={null} />
    </>
  );
};

export const timesheet: ClipDef<{ f: number }> = {
  id: 'joke-timesheet-3d',
  set: 'custom',
  Set,
  envAt: [0, 1.4, 1.0],
  remap: makeRemap(),
  character: 'blender',
  cast: [({ t }) => bro(t, BRO1), ({ t }) => bro(t, BRO2)],
  camera: camDef(
    {
      az: [[0, 30], [BUZZ, 34], [READ, 40], [POP, 44], [SLAM, 52], [TYPE, 58], [60, 54], [75, 62], [PRESS - 4, 64], [PRESS + 6, 62], [VICTORY - 1, 60], [VICTORY, 36], [CARD, 30], [165, 32]],
      y: [[0, 1.5], [READ, 1.6], [SLAM, 1.6], [TYPE, 1.55], [PRESS - 4, 1.5], [VICTORY - 1, 1.55], [VICTORY, 1.5], [165, 1.5]],
      dist: [[0, 3.6], [BUZZ, 3.0], [READ, 2.2], [POP, 2.0], [SLAM, 2.8], [TYPE, 2.4], [75, 2.2], [PRESS - 4, 2.1], [PRESS + 6, 2.3], [VICTORY - 1, 2.35], [VICTORY, 3.4], [CARD, 3.6], [165, 3.8]],
      ty: [[0, 1.2], [BUZZ, 1.3], [READ, 1.45], [POP, 1.5], [SLAM, 1.25], [TYPE, 1.3], [PRESS - 4, 1.3], [PRESS + 6, 1.28], [VICTORY - 1, 1.28], [VICTORY, 1.35], [165, 1.3]],
      tx: [[0, -0.1], [READ, 0.0], [SLAM, 0.15], [TYPE, 0.2], [PRESS - 4, 0.2], [PRESS + 6, 0.26], [VICTORY - 1, 0.26], [VICTORY, 0.0], [165, -0.1]],
      tz: [[0, -0.2], [READ, 0], [SLAM, 0], [VICTORY, -0.1], [165, -0.2]],
      fov: [[0, 40], [165, 40]],
    },
    [[SLAM, 0.6], [PRESS, 0.35], [VICTORY, 0.3]],
    [SLAM, PRESS],
  ),
  state: ({ t, f }: Shot) => ({ body: jake(t), props: { f } }),
  Props: TsProps,
  words: [
    { f: 2, text: 'UNTZ UNTZ', x: 760, y: 520, size: 110, rot: 8, color: '#3DE0FF', dur: 13 },
    { f: BUZZ, text: 'BZZT', x: 840, y: 1220, size: 100, rot: 8, color: '#FFE7C2', dur: 10 },
    { f: READ, text: '!!!', x: 220, y: 980, size: 170, rot: -8, dur: 9 },
    { f: SLAM, text: 'SLAM!', x: 280, y: 1330, size: 140, rot: -8, color: ORANGE, dur: 14 },
    { f: 47, text: 'tap tap tap', x: 250, y: 1380, size: 74, rot: -6, dur: 14 },
    { f: 50, text: 'JAKE COME DANCE', x: 360, y: 520, size: 70, rot: -4, color: '#3DE0FF', dur: 13 },
    { f: 61, text: 'tap tap tap', x: 820, y: 1400, size: 74, rot: 6, dur: 14 },
    { f: 64, text: 'is that a LAPTOP', x: 700, y: 600, size: 70, rot: 4, color: '#FF4FA3', dur: 13 },
    { f: 75, text: 'TAP TAP TAP', x: 280, y: 1340, size: 86, rot: -4, color: '#FFE15C', dur: 14 },
    { f: 78, text: "bro it's 11:59", x: 380, y: 520, size: 74, rot: -4, color: '#3DE0FF', dur: 13 },
    { f: PRESS + 1, text: 'CLICK!', x: 800, y: 1200, size: 120, rot: 8, color: '#7BE3A0', dur: 12 },
    { f: VICTORY + 1, text: 'MADE IT!', x: 540, y: 470, size: 170, rot: -5, color: '#FFD064', dur: 18 },
    { f: VICTORY + 10, text: 'UNTZ UNTZ', x: 780, y: 1000, size: 100, rot: 8, color: '#FF4FA3', dur: 12 },
  ],
  shorts: true,
  cardLift: 0.12,
  card: { kind: 'ribbon', title: 'THE TIME SHEET', start: CARD, pts: 'DUE', unit: '11:59', caption: 'SUBMITTED FROM THE CLUB', color: ORANGE, dark: '#A8661A', light: '#FFE7C2' },
  fx: fxHits([[SLAM, 0.5], [PRESS, 0.3], [VICTORY, 0.3]], { bloom: 0.85 }),
};
