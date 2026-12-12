import React, { useMemo } from 'react';
import * as THREE from 'three';
import { RigView } from '../blender/rig';
import { E, noise1, rng, seg } from '../kit/math';
import { ArmPose, armTrack, v } from '../kit/moves';
import { faceTimeline, makeRemap } from '../kit/rig';
import { CastView, ClipDef, Shot } from '../kit/stage';
import { ARM, Box, Cyl, Sign, bodyOf, camDef, fxHits, placer, reach, sitAt } from './kit';
import { FONTS, Halo, geo, metric, once, picture, plain, surface, planks } from './look';
import { OnHead } from './wear';

// joke-signal-3d · Signal Lost. Mission control, lights down. The big screen
// tracks Connor's Satellite House on its orbit while LAST CONTACT ticks DAY 1,
// 2, 3 (0/22/44) and the signal bars drop one by one (16/30/44/58). The blip
// flickers out: static, KSSHHH, a red SIGNAL LOST (62). The operator spins
// round in his chair in a panic (64), then leans on his headset mic: CONNOR,
// COME IN! (84, bubble 88). No answer. Card 120.

const DAYS = [0, 22, 44];
const BARS = [16, 30, 44, 58];
const LOST = 62;
const SPIN0 = 63;
const SPIN1 = 71;
const CALL = 84;
const BUBBLE = 88;
const CARD = 120;

const BLUE = '#2F66E6';
const SCREEN_Z = -1.72;
const SCREEN_Y = 2.05;
const SW = 3.2;
const SH = 1.8;
const DESK_Z = -0.32;
const TOP = 0.76;
const SEAT: [number, number] = [0.3, 0.32];
const YAW0 = Math.PI; // facing the screen
const YAW1 = 0.55; // spun round toward us

// ---------------------------------------------------------------- the operator
const mic: ArmPose = { at: [0.1, 0.66, 0.2], axis: [-0.6, 0.6, 0.4], pole: [1, -0.5, -0.3], shape: 'grip', palm: [-1, 0, 0] };
const face = faceTimeline(
  [[0, 'focus'], [BARS[1], 'focus'], [BARS[2], 'wow'], [52, 'strain'], [LOST, 'pop'], [SPIN1, 'panic'], [CALL, 'strain'], [BUBBLE, 'wow'], [104, 'panic']],
  { blinks: [10, 34, 76, 100, 116] },
);
const armR = armTrack([[0, ARM.hang], [LOST, ARM.hang], [SPIN1 - 2, ARM.panic, 4], [CALL - 2, ARM.panic], [CALL + 2, mic, 4]]);
const armL = armTrack([[0, ARM.hang], [LOST, ARM.hang], [SPIN1 - 1, ARM.panic, 4], [CALL, ARM.panic], [CALL + 4, ARM.hips, 5]]);
const yawAt = (t: number) => YAW0 + (YAW1 - YAW0) * E.inOut(seg(t, SPIN0, SPIN1));
/** the keyboard, in front of him while he faces the screen */
const KEYS = placer(SEAT[0], SEAT[1], YAW0)(0, TOP + 0.03, 0.46);
const operator = (t: number) => {
  const yaw = yawAt(t);
  const s = sitAt(SEAT[0], SEAT[1], yaw, 0.5, 0, 0.46, 0.15);
  const lean = 0.12 + 0.1 * seg(t, BARS[2], LOST) - 0.12 * seg(t, SPIN0, SPIN1) + 0.16 * E.inOut(seg(t, CALL - 2, CALL + 4));
  const fc = face(t);
  fc.gaze = t < LOST ? [0, 0.18] : t < CALL ? [0.3 * Math.sin(t * 0.4), 0.1] : [0, 0.05];
  const b = bodyOf({
    pelvis: s.pelvis,
    torso: [lean, yaw + noise1(t * 0.05, 4) * 0.02, t >= SPIN1 && t < CALL ? 0.06 * Math.sin(t * 0.7) : 0],
    armL: armL(t),
    armR: armR(t),
    feet: s.feet,
    head: [t < LOST ? -0.12 : t < CALL ? -0.05 : -0.08, t >= SPIN1 && t < CALL ? 0.35 * Math.sin(t * 0.33) : 0, 0],
    face: fc,
    shrug: t >= SPIN1 && t < CALL ? 0.35 : 0.08,
  });
  // typing: both hands on the keyboard, fingers tapping, until it all goes wrong
  const typing = 1 - seg(t, LOST - 1, SPIN0 + 2);
  if (typing > 0) {
    const tap = (side: number) => KEYS.clone().add(v(side * 0.12 + 0.012 * Math.sin(t * 1.9 + side), 0.008 * Math.abs(Math.sin(t * 2.3 + side * 1.7)), 0.01 * Math.sin(t * 0.7 + side)));
    reach(b, 'L', tap(-1), typing, 'open');
    reach(b, 'R', tap(1), typing, 'open');
  }
  return b;
};

// ---------------------------------------------------------------- the screen
const C_W = 1024;
const C_H = 576;
const orbit = (a: number) => {
  const tt = a * Math.PI * 2;
  const x = 340 * Math.cos(tt), y = 130 * Math.sin(tt);
  const cr = Math.cos(-0.21), sr = Math.sin(-0.21);
  return [512 + x * cr - y * sr, 300 + x * sr + y * cr];
};
/** canvas px on the screen to a point in the world, just in front of the glass */
const onScreen = (px: number, py: number, dz = 0.02) => v(((px - C_W / 2) / C_W) * SW, SCREEN_Y - ((py - C_H / 2) / C_H) * SH, SCREEN_Z + 0.06 + dz);
const A0 = 0.6;
const A1 = 1.18;
const blipAt = (f: number) => orbit(A0 + (A1 - A0) * Math.min(1, Math.floor(f / 2) * 2 / 62));
const mapTex = () =>
  picture('sl-map', C_W, C_H, (c, w, h) => {
    c.fillStyle = '#0A1A3A';
    c.fillRect(0, 0, w, h);
    c.strokeStyle = 'rgba(80,140,255,0.18)';
    c.lineWidth = 2;
    for (let x = 0; x < w; x += 48) {
      c.beginPath();
      c.moveTo(x, 0);
      c.lineTo(x, h);
      c.stroke();
    }
    for (let y = 0; y < h; y += 48) {
      c.beginPath();
      c.moveTo(0, y);
      c.lineTo(w, y);
      c.stroke();
    }
    // the earth
    const g = c.createRadialGradient(492, 280, 10, 512, 300, 90);
    g.addColorStop(0, '#5FC3FF');
    g.addColorStop(1, '#1E5FB8');
    c.fillStyle = g;
    c.beginPath();
    c.arc(512, 300, 84, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = '#4FBF7A';
    c.beginPath();
    c.ellipse(480, 280, 34, 22, 0.4, 0, Math.PI * 2);
    c.ellipse(548, 330, 24, 16, -0.3, 0, Math.PI * 2);
    c.fill();
    // the orbit, dashed
    c.setLineDash([14, 10]);
    c.strokeStyle = 'rgba(160,210,255,0.8)';
    c.lineWidth = 4;
    c.beginPath();
    for (let i = 0; i <= 120; i++) {
      const [x, y] = orbit(i / 120);
      if (i === 0) c.moveTo(x, y);
      else c.lineTo(x, y);
    }
    c.stroke();
    c.setLineDash([]);
    c.fillStyle = 'rgba(160,210,255,0.9)';
    c.font = `30px ${FONTS.title}`;
    c.fillText('TRACKING: SATELLITE HOUSE', 32, h - 30);
  });
const houseTex = () =>
  picture('sl-house', 128, 128, (c, w, h) => {
    c.clearRect(0, 0, w, h);
    c.fillStyle = '#FFD064';
    c.beginPath();
    c.moveTo(w / 2, 14);
    c.lineTo(w - 14, 60);
    c.lineTo(14, 60);
    c.closePath();
    c.fill();
    c.fillRect(28, 58, w - 56, 52);
    c.fillStyle = '#0A1A3A';
    c.fillRect(54, 78, 20, 32);
    c.strokeStyle = '#FFFFFF';
    c.lineWidth = 5;
    c.beginPath();
    c.moveTo(w - 30, 46);
    c.lineTo(w - 12, 20);
    c.stroke();
  });
const staticTex = () =>
  picture('sl-static', 256, 256, (c, w, h) => {
    const r = rng(11);
    const img = c.createImageData(w, h);
    for (let i = 0; i < w * h; i++) {
      const g = 60 + r() * 195;
      img.data[i * 4] = g;
      img.data[i * 4 + 1] = g;
      img.data[i * 4 + 2] = g;
      img.data[i * 4 + 3] = 255;
    }
    c.putImageData(img, 0, 0);
  });
const bubbleTex = () =>
  picture('sl-bubble', 600, 360, (c, w, h) => {
    c.clearRect(0, 0, w, h);
    const shape = (dx: number, dy: number, fill: string) => {
      c.fillStyle = fill;
      c.beginPath();
      c.roundRect(20 + dx, 10 + dy, w - 50, h - 100, 50);
      c.fill();
      c.beginPath();
      c.moveTo(120 + dx, h - 92 + dy);
      c.lineTo(70 + dx, h - 10 + dy);
      c.lineTo(200 + dx, h - 92 + dy);
      c.fill();
    };
    shape(8, 10, '#341720');
    shape(0, 0, '#FFFFFF');
    c.fillStyle = '#341720';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.font = `72px ${FONTS.title}`;
    c.fillText('CONNOR,', w / 2 - 10, 92);
    c.fillStyle = '#E2384D';
    c.font = `86px ${FONTS.title}`;
    c.fillText('COME IN!', w / 2 - 10, 186);
  });
const Screen: React.FC<{ f: number }> = ({ f }) => {
  const map = once('slMapMat', () => new THREE.MeshBasicMaterial({ map: mapTex(), toneMapped: false }));
  const house = once('slHouseMat', () => new THREE.MeshBasicMaterial({ map: houseTex(), transparent: true, toneMapped: false, depthWrite: false }));
  const stat = useMemo(() => {
    const t = staticTex().clone();
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(3, 2);
    t.needsUpdate = true;
    return new THREE.MeshBasicMaterial({ map: t, transparent: true, toneMapped: false, depthWrite: false });
  }, []);
  const flick = f >= 56 && f < LOST ? (Math.floor(f / 2) % 2 ? 0.35 : 0) : f >= LOST ? 0.55 + 0.15 * Math.sin(f * 1.7) : 0;
  const r = rng(Math.floor(f));
  (stat.map as THREE.Texture).offset.set(r(), r());
  stat.opacity = flick;
  const [bx, by] = blipAt(f);
  const blipOn = f < 56 || (f < LOST && Math.floor(f / 2) % 2 === 1);
  const day = DAYS.reduce((a, d, i) => (f >= d ? i + 1 : a), 1);
  const dayPop = DAYS.slice(1).reduce((a, d) => (f >= d && f < d + 6 ? 1.35 - 0.35 * E.out(seg(f, d, d + 6)) : a), 1);
  const lost = f >= LOST;
  const blink = lost ? (Math.floor((f - LOST) / 6) % 2 === 0 ? 1 : 0.65) : 0;
  const [qx, qy] = orbit(A1);
  const qk = f >= 66 ? E.back(seg(f, 66, 75)) : 0;
  return (
    <group>
      {/* bezel, glass, the map */}
      <Box p={[0, SCREEN_Y, SCREEN_Z]} s={[SW + 0.16, SH + 0.16, 0.08]} c="#14161F" r={0.03} o={{ r: 0.4, m: 0.3 }} />
      <mesh position={[0, SCREEN_Y, SCREEN_Z + 0.045]} material={map} geometry={geo('slMapGeo', () => new THREE.PlaneGeometry(SW, SH))} />
      {flick > 0 && <mesh position={[0, SCREEN_Y, SCREEN_Z + 0.07]} material={stat} renderOrder={4} geometry={geo('slStaticGeo', () => new THREE.PlaneGeometry(SW, SH))} />}
      {blipOn && (
        <>
          <mesh position={onScreen(bx, by)} material={house} renderOrder={5} geometry={geo('slBlip', () => new THREE.PlaneGeometry(0.24, 0.24))} />
          <Halo p={onScreen(bx, by, 0.03)} s={0.45} c="#FFD064" i={0.6} id="slBlipGlow" />
        </>
      )}
      {qk > 0 && (
        <group position={onScreen(qx, qy, 0.05)} scale={qk} rotation={[0, 0, 0.14 * Math.sin(f * 0.25)]}>
          <Sign w={0.24} h={0.3} text="?" bg="#FFD064" fg="#341720" depth={0.02} radius={30} glow={0.4} />
        </group>
      )}
      {/* LAST CONTACT: DAY n */}
      <group position={onScreen(150, 70, 0.04)}>
        <Sign w={0.78} h={0.15} text="LAST CONTACT" bg="#0A1A3A" fg="#9FD0FF" depth={0.01} border={null} glow={0.2} />
        <group position={[0, -0.2, 0]} scale={dayPop}>
          <Sign w={0.62} h={0.22} text={`DAY ${day}`} bg={day === 3 ? '#E2384D' : '#FFD064'} fg="#341720" depth={0.02} radius={20} glow={0.4} />
        </group>
      </group>
      {/* the signal bars */}
      {[0, 1, 2, 3].map((i) => {
        const out = f >= BARS[3 - i];
        const k = out ? 1 - 0.85 * seg(f, BARS[3 - i], BARS[3 - i] + 3) : 1;
        const p = onScreen(860 + i * 34, 130 - i * 16, 0.02);
        return (
          <mesh key={i} position={[p.x, p.y - 0.12 + (0.06 + i * 0.05) / 2, p.z]} material={plain('#6CF0A0', { emissive: '#6CF0A0', emissiveIntensity: 1.6 * k, transparent: true, opacity: 0.15 + 0.85 * k })} geometry={geo(`slBar${i}`, () => new THREE.BoxGeometry(0.07, 0.06 + i * 0.05, 0.01))} />
        );
      })}
      {lost && (
        <group position={[0, SCREEN_Y - 0.05, SCREEN_Z + 0.16]} scale={E.back(seg(f, LOST, LOST + 6)) * blink}>
          <Sign w={1.9} h={0.42} text="SIGNAL LOST" bg="#E2384D" fg="#FFFFFF" depth={0.04} radius={30} glow={0.8} />
        </group>
      )}
    </group>
  );
};

// ---------------------------------------------------------------- props on him
type Props = { f: number };
const SignalProps: React.FC<{ shot: Shot; props: Props; rig?: RigView }> = ({ props: { f }, rig }) => {
  const yaw = yawAt(f);
  const bk = f >= BUBBLE ? E.back(seg(f, BUBBLE, BUBBLE + 7)) : 0;
  const bubble = once('slBubbleMat', () => new THREE.MeshBasicMaterial({ map: bubbleTex(), transparent: true, depthWrite: false, toneMapped: false }));
  return (
    <>
      <Screen f={f} />
      {/* his office chair swivels with him */}
      <group position={[SEAT[0], 0, SEAT[1]]} rotation={[0, yaw, 0]}>
        <Box p={[0, 0.46, -0.02]} s={[0.5, 0.08, 0.48]} c="#2A2C3A" r={0.04} o={{ r: 0.7 }} />
        <Box p={[0, 0.82, -0.27]} s={[0.46, 0.62, 0.07]} c="#2A2C3A" r={0.05} o={{ r: 0.7 }} />
        <Cyl p={[0, 0.25, 0]} r={0.03} h={0.38} c="#8A8696" o={{ m: 0.8, r: 0.3 }} />
        {[0, 1, 2, 3, 4].map((i) => {
          const a = (i / 5) * Math.PI * 2;
          return <Box key={i} p={[Math.sin(a) * 0.17, 0.05, Math.cos(a) * 0.17]} s={[0.05, 0.03, 0.34]} c="#1E1A24" rot={[0, a, 0]} />;
        })}
      </group>
      {/* the headset */}
      <OnHead head={rig?.head} at={[0, 0.02, -0.005]} rot={[-0.1, 0, 0]}>
        <mesh position={[0, 0.03, 0]} material={plain('#2A2C3A', { roughness: 0.5 })} geometry={geo('slBand', () => new THREE.TorusGeometry(0.128, 0.011, 8, 24, Math.PI))} />
        {[-1, 1].map((s) => (
          <mesh key={s} position={[s * 0.128, 0.0, 0]} rotation={[0, 0, Math.PI / 2]} material={plain('#1E1A24', { roughness: 0.6 })} geometry={geo('slCup', () => new THREE.CylinderGeometry(0.045, 0.045, 0.03, 18))} />
        ))}
        <mesh position={[0.11, -0.05, 0.075]} rotation={[0.25, -0.75, 0.35]} material={plain('#2A2C3A')} geometry={geo('slBoom', () => new THREE.CylinderGeometry(0.005, 0.005, 0.16, 8))} />
        <mesh position={[0.055, -0.085, 0.13]} material={plain('#1E1A24')} geometry={geo('slMic', () => new THREE.SphereGeometry(0.014, 10, 8))} />
      </OnHead>
      {bk > 0.01 && rig?.head && (
        <mesh position={[rig.head.pos.x + 0.22, rig.head.pos.y + 0.48, rig.head.pos.z + 0.25]} rotation={[0, 0.15, 0.02 * Math.sin(f * 0.3)]} scale={[0.7 * bk, 0.42 * bk, 1]} material={bubble} renderOrder={6} geometry={geo('slBubbleGeo', () => new THREE.PlaneGeometry(1, 1))} />
      )}
    </>
  );
};

// ---------------------------------------------------------------- mission control
const Set: React.FC<{ f: number }> = ({ f }) => {
  const floor = surface('slFloor', planks({ hue: 222, light: 22, sat: 18, n: 6, seed: 9, gloss: 0.4 }), { bumpScale: 0.2, roughness: 0.5 });
  const wall = once('slWallMat', () => new THREE.MeshStandardMaterial({ color: '#141A2E', roughness: 0.9 }));
  const lost = f >= LOST;
  const alarm = lost ? 0.5 + 0.5 * Math.sin((f - LOST) * 0.5) : 0;
  const glow = lost ? '#FF5A5A' : '#5FA8FF';
  const screens = useMemo(() => {
    const r = rng(23);
    return Array.from({ length: 10 }, (_, i) => ({ x: -2.6 + (i % 5) * 1.3 + (r() - 0.5) * 0.1, z: i < 5 ? DESK_Z : 1.6, c: ['#3FE0A0', '#5FA8FF', '#FFD064', '#5FA8FF'][Math.floor(r() * 4)] }));
  }, []);
  return (
    <>
      <color attach="background" args={['#070A16']} />
      <fog attach="fog" args={['#070A16', 6, 14]} />
      <hemisphereLight args={['#3A4A7A', '#0A0C14', 0.55]} />
      {/* light off the big screen, blue then red */}
      <pointLight position={[0, 2.0, -0.9]} color={glow} intensity={lost ? 4 : 5} distance={0} decay={2} />
      <directionalLight position={[0.5, 3, -2]} color={glow} intensity={0.9} castShadow shadow-mapSize={[2048, 2048]} shadow-bias={-0.0004} shadow-normalBias={0.03}>
        <orthographicCamera attach="shadow-camera" args={[-3, 3, 3, -3, 0.5, 12]} />
      </directionalLight>
      <directionalLight position={[2.5, 2.4, 4]} color="#9AA8E0" intensity={0.7} />
      {/* alarm lights in the ceiling */}
      {lost && [-1.8, 1.8].map((x) => (
        <group key={x}>
          <pointLight position={[x, 2.9, 0]} color="#FF3A3A" intensity={3 * alarm} distance={0} decay={2} />
          <Halo p={[x, 2.95, 0]} s={0.5} c="#FF3A3A" i={0.9 * alarm} id={`slAlarm${x}`} />
        </group>
      ))}
      {[-1.8, 1.8].map((x) => <mesh key={x} position={[x, 3.0, 0]} material={plain('#FF3A3A', { emissive: '#FF3A3A', emissiveIntensity: 0.4 + 2 * alarm })} geometry={geo('slAlarmGeo', () => new THREE.SphereGeometry(0.08, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2))} rotation={[Math.PI, 0, 0]} />)}
      <mesh rotation={[-Math.PI / 2, 0, 0]} material={floor} receiveShadow geometry={geo('slFloorGeo', () => metric(new THREE.PlaneGeometry(9, 7), 1.0))} />
      <mesh position={[0, 1.8, SCREEN_Z - 0.06]} material={wall} receiveShadow geometry={geo('slWallGeo', () => new THREE.PlaneGeometry(9, 3.8))} />
      <mesh position={[0, 3.25, 0]} rotation={[Math.PI / 2, 0, 0]} material={wall} geometry={geo('slCeil', () => new THREE.PlaneGeometry(9, 7))} />
      {/* the console desk in front of the screen, little monitors, the keyboard */}
      <Box p={[0, TOP - 0.03, DESK_Z]} s={[6, 0.06, 0.62]} c="#2A3048" r={0.02} o={{ r: 0.5, m: 0.2 }} />
      <Box p={[0, (TOP - 0.06) / 2, DESK_Z - 0.2]} s={[6, TOP - 0.06, 0.12]} c="#1E2236" r={0.02} />
      <Box p={[KEYS.x, TOP + 0.012, KEYS.z]} s={[0.42, 0.024, 0.15]} c="#1E1A24" r={0.008} />
      {screens.map((s, i) => (
        <group key={i} position={[s.x, s.z === DESK_Z ? TOP : 0.95, s.z === DESK_Z ? DESK_Z - 0.12 : s.z]} rotation={[0, s.z === DESK_Z ? 0 : Math.PI, 0]}>
          {s.z !== DESK_Z && <Box p={[0, -0.12, 0.2]} s={[1.2, 0.06, 0.6]} c="#2A3048" r={0.02} />}
          <Box p={[0, 0.2, 0]} s={[0.5, 0.32, 0.04]} c="#14161F" r={0.01} />
          <mesh position={[0, 0.2, 0.022]} material={plain(lost && i % 2 ? '#FF5A5A' : s.c, { emissive: lost && i % 2 ? '#FF5A5A' : s.c, emissiveIntensity: 0.9 })} geometry={geo('slMini', () => new THREE.PlaneGeometry(0.44, 0.26))} />
        </group>
      ))}
    </>
  );
};

export const signal: ClipDef<Props> = {
  id: 'joke-signal-3d',
  set: 'custom',
  Set,
  envAt: [0, 1.4, 1.2],
  remap: makeRemap(),
  character: 'blender',
  skirtStiff: 0.9,
  camera: camDef(
    {
      az: [[0, 22], [40, 18], [LOST, 10], [SPIN1, 20], [CALL, 24], [165, 22]],
      y: [[0, 1.5], [LOST, 1.6], [SPIN1, 1.35], [165, 1.35]],
      dist: [[0, 4.4], [44, 4.0], [LOST, 3.6], [SPIN1, 3.2], [CALL, 2.9], [CARD, 3.6], [165, 3.8]],
      ty: [[0, 1.55], [44, 1.7], [LOST, 1.8], [SPIN1, 1.3], [CALL, 1.35], [CARD, 1.4], [165, 1.4]],
      tx: [[0, 0.1], [LOST, 0.0], [SPIN1, 0.35], [165, 0.35]],
      tz: [[0, -0.6], [LOST, -0.9], [SPIN1, 0.2], [165, 0.2]],
      fov: [[0, 44], [165, 44]],
    },
    [[LOST, 0.3], [CALL, 0.12]],
    [LOST],
  ),
  state: ({ t, f }: Shot) => ({ body: operator(t), props: { f } }),
  Props: SignalProps as React.FC<{ shot: Shot; props: Props; rig?: RigView; cast?: CastView[] }>,
  words: [{ f: LOST + 1, text: 'KSSHHH', x: 540, y: 640, size: 130, rot: -6, color: '#C7E7FB', dur: 22 }],
  cardLift: 0.1,
  card: { kind: 'ribbon', title: 'SIGNAL LOST', start: CARD, pts: '3', unit: 'DAYS', caption: 'CONNOR, COME IN', color: BLUE, dark: '#1C46A8', light: '#D6E2FF' },
  fx: fxHits([[LOST, 0.3]], { bloom: 0.9 }),
};
