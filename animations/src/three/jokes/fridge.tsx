import React from 'react';
import * as THREE from 'three';
import { RigView } from '../blender/rig';
import { E, noise1, seg } from '../kit/math';
import { armTrack, v } from '../kit/moves';
import { BodySpec, faceTimeline, makeRemap } from '../kit/rig';
import { CastView, ClipDef, Shot } from '../kit/stage';
import { ARM, Box, Cyl, Sign, bodyOf, camDef, fxHits, pelvisY, stance } from './kit';
import { FONTS, Halo, geo, metric, once, picture, planks, plain, surface } from './look';

// joke-fridge-3d · Mom's Fridge. Mom's kitchen, the big fridge covered in
// magnets, Jake's crayon drawing of himself lifting held up by a heart magnet.
// Jake stands beside it, hands on hips. On the THIS WEEK calendar the days tick
// off: M T W T F (8-28), a nod for each. A gold star swoops in and SLAPS onto
// his drawing (44), sparkles. Mom, off screen: SO PROUD OF YOU! (66). He goes
// pink, hearts float up (84), and he throws both fists up (96). Card 120.

const TICKS = [8, 13, 18, 23, 28];
const SWOOP = 36;
const SLAP = 44;
const MOM = 66;
const HEARTS = 84;
const CHEER = 96;
const CARD = 120;
const SPARKS = [52, 57, 62, 80, 86, 92];

const ORANGE = '#E39A2E';
const FRIDGE_X = 0.38;
const FRONT = 0.36; // the door's front face (z)
const DRAWING = v(FRIDGE_X - 0.02, 1.16, FRONT + 0.012);
const STAR_AT = DRAWING.clone().add(v(0.2, -0.1, 0.03));
const JAKE: [number, number] = [-0.3, 0.62];
const YAW = 0.42;

// ---------------------------------------------------------------- Jake
const armL = armTrack([[0, ARM.hips], [SWOOP + 6, ARM.hips], [SLAP + 3, ARM.point, 3], [SLAP + 18, ARM.hips, 5], [HEARTS - 4, ARM.hips], [CHEER - 2, ARM.cheer, 3], [CHEER + 16, ARM.wide, 5]]);
const armR = armTrack([[0, ARM.hips], [SLAP, ARM.surrender, 2], [SLAP + 6, ARM.hips, 5], [MOM + 4, { at: [0.08, 0.78, 0.26], axis: [0, 1, 0.2], pole: [1, -0.6, -0.2], shape: 'open', palm: [-1, 0, 0.3] }, 4], [HEARTS, ARM.hips, 5], [CHEER - 2, ARM.cheer, 3], [CHEER + 16, ARM.wide, 5]]);
const face = faceTimeline(
  [[0, 'cocky'], [TICKS[0], 'smile'], [TICKS[4] + 3, 'cocky'], [SWOOP + 2, 'wow'], [SLAP, 'pop'], [SLAP + 3, 'grin'], [MOM - 2, 'wow'], [MOM + 4, 'smile'], [HEARTS, 'happy'], [CHEER, 'grin']],
  { blinks: [20, 34, 74, 110, 140] },
);
const jake = (t: number): BodySpec => {
  const fc = face(t);
  const nod = TICKS.reduce((a, k) => a + 0.12 * Math.sin(Math.PI * seg(t, k, k + 4)), 0);
  const hop = 0.06 * Math.sin(Math.PI * seg(t, SLAP + 1, SLAP + 7)) + 0.1 * Math.sin(Math.PI * seg(t, CHEER, CHEER + 9)) + 0.04 * Math.sin(Math.PI * seg(t, CHEER + 10, CHEER + 16));
  const crouch = 0.04 * Math.sin(Math.PI * seg(t, CHEER - 3, CHEER));
  const proud = t < SWOOP ? 0.015 : 0;
  const pelvis = v(JAKE[0], pelvisY(1.02) + hop - crouch + proud + Math.sin(t * 0.18) * 0.004, JAKE[1]);
  const lookStar = t >= SWOOP && t < SLAP + 14 ? 1 : 0;
  const lookMom = t >= MOM && t < HEARTS + 6 ? E.inOut(seg(t, MOM - 2, MOM + 3)) : 0;
  const shy = t >= MOM + 4 && t < HEARTS + 4 ? 1 : 0;
  fc.gaze = lookStar ? [0.45, t < SLAP ? 0.45 : 0.05] : lookMom ? [0.6, 0.15] : t < SWOOP ? [0.35, 0.3] : [0, 0];
  if (shy) fc.blush = 1;
  return bodyOf({
    pelvis,
    torso: [-0.04 * (t < SWOOP ? 1 : 0) + 0.06 * shy, YAW + noise1(t * 0.05, 7) * 0.03 + 0.15 * lookMom, 0],
    armL: armL(t),
    armR: armR(t),
    feet: stance(JAKE[0], JAKE[1], YAW, 0.17),
    head: [nod - 0.2 * (t >= SWOOP && t < SLAP ? 1 : 0) + 0.12 * shy - (t < TICKS[0] ? 0.1 : 0), 0.2 * lookStar + 0.45 * lookMom, 0.08 * shy],
    face: fc,
    shrug: 0.1 + 0.2 * shy,
  });
};

// ---------------------------------------------------------------- the fridge and its magnets
const calTex = () =>
  picture('mf-cal', 512, 300, (c, w, h) => {
    c.fillStyle = '#FFFFFF';
    c.beginPath();
    c.roundRect(4, 4, w - 8, h - 8, 26);
    c.fill();
    c.fillStyle = '#E05A47';
    c.beginPath();
    c.roundRect(4, 4, w - 8, 80, [26, 26, 0, 0]);
    c.fill();
    c.strokeStyle = '#341720';
    c.lineWidth = 8;
    c.beginPath();
    c.roundRect(4, 4, w - 8, h - 8, 26);
    c.stroke();
    c.fillStyle = '#FFFFFF';
    c.font = `52px ${FONTS.title}`;
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText('THIS WEEK', w / 2, 48);
    c.fillStyle = '#341720';
    c.font = `60px ${FONTS.title}`;
    'MTWTF'.split('').forEach((d, i) => c.fillText(d, 60 + i * 98, 140));
  });
const tickTex = () =>
  picture('mf-tick', 128, 128, (c, w, h) => {
    c.clearRect(0, 0, w, h);
    c.strokeStyle = '#45B87A';
    c.lineWidth = 20;
    c.lineCap = 'round';
    c.lineJoin = 'round';
    c.beginPath();
    c.moveTo(w * 0.18, h * 0.55);
    c.lineTo(w * 0.42, h * 0.8);
    c.lineTo(w * 0.84, h * 0.22);
    c.stroke();
  });
const drawTex = () =>
  picture('mf-drawing', 512, 600, (c, w, h) => {
    c.fillStyle = '#FFFFFF';
    c.fillRect(0, 0, w, h);
    c.lineCap = 'round';
    c.lineJoin = 'round';
    const line = (col: string, lw: number, pts: number[][]) => {
      c.strokeStyle = col;
      c.lineWidth = lw;
      c.beginPath();
      pts.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
      c.stroke();
    };
    // the sun
    c.strokeStyle = '#FFC53D';
    c.lineWidth = 12;
    c.beginPath();
    c.arc(410, 90, 44, 0, Math.PI * 2);
    c.stroke();
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      line('#FFC53D', 9, [[410 + Math.cos(a) * 60, 90 + Math.sin(a) * 60], [410 + Math.cos(a) * 82, 90 + Math.sin(a) * 82]]);
    }
    // Jake: head, hair, smile, a body, legs and both arms up holding a barbell
    c.strokeStyle = '#F2A97A';
    c.lineWidth = 12;
    c.beginPath();
    c.arc(220, 210, 56, 0, Math.PI * 2);
    c.stroke();
    line('#E36A2E', 22, [[172, 186], [190, 146], [226, 150], [262, 144], [272, 190]]);
    line('#341720', 10, [[200, 204], [202, 212]]);
    line('#341720', 10, [[240, 204], [242, 212]]);
    line('#E2384D', 8, [[196, 236], [220, 256], [246, 236]]);
    line('#3E6EDC', 12, [[220, 266], [220, 420]]);
    line('#3E6EDC', 12, [[220, 420], [164, 530]]);
    line('#3E6EDC', 12, [[220, 420], [276, 530]]);
    line('#F2A97A', 14, [[220, 300], [126, 246], [116, 160]]);
    line('#F2A97A', 14, [[220, 300], [314, 246], [324, 160]]);
    line('#7A6A8A', 14, [[80, 160], [360, 160]]);
    line('#7A6A8A', 26, [[72, 128], [72, 192]]);
    line('#7A6A8A', 26, [[368, 128], [368, 192]]);
    line('#45B87A', 12, [[20, 568], [140, 550], [260, 570], [380, 552], [492, 566]]);
    c.save();
    c.translate(390, 380);
    c.rotate(0.1);
    c.fillStyle = ORANGE;
    c.font = `80px ${FONTS.title}`;
    c.textAlign = 'center';
    c.fillText('JAKE', 0, 0);
    c.restore();
    line(ORANGE, 8, [[320, 404], [390, 420], [460, 400]]);
  });
const noteTex = () =>
  picture('mf-todo', 256, 280, (c, w, h) => {
    c.fillStyle = '#FFF6B0';
    c.fillRect(0, 0, w, h);
    c.fillStyle = '#341720';
    c.font = `44px ${FONTS.title}`;
    c.fillText('TO DO:', 22, 70);
    c.font = `38px ${FONTS.title}`;
    c.fillText('- MILK', 22, 140);
    c.fillText('- EGGS', 22, 200);
  });
const heartShape = () => {
  const s = new THREE.Shape();
  s.moveTo(0, -0.38);
  s.bezierCurveTo(-0.5, -0.06, -0.46, 0.38, -0.2, 0.4);
  s.bezierCurveTo(-0.06, 0.41, 0, 0.3, 0, 0.22);
  s.bezierCurveTo(0, 0.3, 0.06, 0.41, 0.2, 0.4);
  s.bezierCurveTo(0.46, 0.38, 0.5, -0.06, 0, -0.38);
  return s;
};
const heartGeo = () => geo('mfHeart', () => new THREE.ExtrudeGeometry(heartShape(), { depth: 0.18, bevelEnabled: true, bevelSize: 0.05, bevelThickness: 0.05, bevelSegments: 3 }).center());
const starGeo = () =>
  geo('mfStar', () => {
    const s = new THREE.Shape();
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2 + Math.PI / 2;
      const r = i % 2 ? 0.42 : 1;
      if (i === 0) s.moveTo(Math.cos(a) * r, Math.sin(a) * r);
      else s.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    return new THREE.ExtrudeGeometry(s, { depth: 0.16, bevelEnabled: true, bevelSize: 0.06, bevelThickness: 0.06, bevelSegments: 3 }).center();
  });
const sparkGeo = () =>
  geo('mfSpark', () => {
    const s = new THREE.Shape();
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const r = i % 2 ? 0.25 : 1;
      if (i === 0) s.moveTo(Math.cos(a) * r, Math.sin(a) * r);
      else s.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    return new THREE.ShapeGeometry(s);
  });
const Fridge: React.FC<{ f: number }> = ({ f }) => {
  const body = plain('#F7F4EC', { roughness: 0.25, metalness: 0.05 });
  const chrome = plain('#C9CED8', { roughness: 0.2, metalness: 0.9 });
  const cal = once('mfCalMat', () => new THREE.MeshStandardMaterial({ map: calTex(), roughness: 0.6, transparent: true }));
  const tick = once('mfTickMat', () => new THREE.MeshBasicMaterial({ map: tickTex(), transparent: true, depthWrite: false }));
  const draw = once('mfDrawMat', () => new THREE.MeshStandardMaterial({ map: drawTex(), roughness: 0.85 }));
  const todo = once('mfTodoMat', () => new THREE.MeshStandardMaterial({ map: noteTex(), roughness: 0.85 }));
  return (
    <group>
      <group position={[FRIDGE_X, 0, 0]}>
        <mesh position={[0, 0.98, 0]} material={body} castShadow receiveShadow geometry={geo('mfBody', () => new THREE.BoxGeometry(0.92, 1.96, 0.7, 4, 8, 4))} />
        <Box p={[0, 0.98, FRONT - 0.01]} s={[0.9, 1.94, 0.04]} c="#F7F4EC" r={0.03} o={{ r: 0.25 }} />
        <Box p={[0, 1.46, FRONT + 0.012]} s={[0.9, 0.012, 0.01]} c="#BFB8A8" r={0.002} />
        <Box p={[0, 0.04, FRONT - 0.02]} s={[0.86, 0.08, 0.02]} c="#4A4250" r={0.005} />
        {/* handles */}
        <mesh position={[0.36, 1.72, FRONT + 0.05]} material={chrome} castShadow geometry={geo('mfHandleT', () => new THREE.CapsuleGeometry(0.018, 0.3, 4, 10))} />
        <mesh position={[0.36, 1.1, FRONT + 0.05]} material={chrome} castShadow geometry={geo('mfHandleB', () => new THREE.CapsuleGeometry(0.018, 0.5, 4, 10))} />
      </group>
      {/* THIS WEEK, with the days ticking off */}
      <group position={[FRIDGE_X - 0.14, 1.68, FRONT + 0.015]} rotation={[0, 0, 0.03]}>
        <mesh material={cal} geometry={geo('mfCalGeo', () => new THREE.PlaneGeometry(0.46, 0.27))} />
        {TICKS.map((k, i) => {
          const s = E.back(seg(f, k, k + 4));
          if (s <= 0.01) return null;
          return <mesh key={i} position={[-0.176 + i * 0.088, -0.085, 0.004]} scale={(1.6 - 0.6 * s) * s} material={tick} geometry={geo('mfTickGeo', () => new THREE.PlaneGeometry(0.08, 0.08))} />;
        })}
      </group>
      {/* the drawing, a heart magnet holding it up */}
      <group position={DRAWING} rotation={[0, 0, -0.05]}>
        <mesh material={draw} castShadow geometry={geo('mfDrawGeo', () => new THREE.PlaneGeometry(0.5, 0.58))} />
        <mesh position={[0, 0.28, 0.02]} scale={0.07} material={plain('#FF5FA2', { roughness: 0.4 })} castShadow geometry={heartGeo()} />
      </group>
      {/* fruit magnets, a to-do note and A B C */}
      <mesh position={[FRIDGE_X + 0.24, 1.78, FRONT + 0.03]} scale={[1, 1.05, 0.5]} material={plain('#E2384D', { roughness: 0.35 })} castShadow geometry={geo('mfApple', () => new THREE.SphereGeometry(0.045, 18, 12))} />
      <mesh position={[FRIDGE_X + 0.24, 1.84, FRONT + 0.035]} rotation={[0, 0, 0.5]} scale={[1, 0.5, 0.4]} material={plain('#45B87A', { roughness: 0.5 })} geometry={geo('mfLeaf', () => new THREE.SphereGeometry(0.02, 10, 6))} />
      <mesh position={[FRIDGE_X + 0.25, 1.6, FRONT + 0.025]} rotation={[0, 0, 0.6]} scale={[1, 0.38, 0.4]} material={plain('#FFD064', { roughness: 0.45 })} castShadow geometry={geo('mfBanana', () => new THREE.TorusGeometry(0.06, 0.03, 10, 20, 2.2))} />
      <group position={[FRIDGE_X + 0.24, 0.66, FRONT + 0.012]} rotation={[0, 0, 0.08]}>
        <mesh material={todo} geometry={geo('mfTodoGeo', () => new THREE.PlaneGeometry(0.22, 0.24))} />
        <mesh position={[0, 0.11, 0.012]} rotation={[Math.PI / 2, 0, 0]} material={plain('#5C7CF0', { roughness: 0.4 })} geometry={geo('mfPin', () => new THREE.CylinderGeometry(0.018, 0.018, 0.02, 16))} />
      </group>
      {[['A', '#5C7CF0', -0.18, -0.15], ['B', '#45B87A', -0.08, 0.12], ['C', '#F2853A', 0.02, -0.08]].map(([l, c, x, r]) => (
        <group key={l as string} position={[FRIDGE_X + (x as number), 0.5, FRONT + 0.02]} rotation={[0, 0, r as number]}>
          <Sign w={0.09} h={0.09} text={l as string} bg={c as string} fg="#FFFFFF" depth={0.02} radius={20} border={null} />
        </group>
      ))}
    </group>
  );
};

/** the gold star: swoops in from up and to the right, slaps onto the drawing, wobbles */
const starPos = (f: number) => {
  if (f < SWOOP) return null;
  const k = E.in(seg(f, SWOOP, SLAP));
  const from = v(2.2, 2.9, 1.6);
  const ctrl = v(1.6, 1.0, 1.4);
  const p = from.clone().multiplyScalar((1 - k) * (1 - k)).add(ctrl.clone().multiplyScalar(2 * k * (1 - k))).add(STAR_AT.clone().multiplyScalar(k * k));
  return p;
};
type Props = { f: number };
const FridgeProps: React.FC<{ shot: Shot; props: Props; rig?: RigView; cast?: CastView[] }> = ({ props: { f }, rig }) => {
  const sp = starPos(f);
  const stuck = f >= SLAP;
  const sq = stuck ? 0.3 * Math.exp(-(f - SLAP) / 3) * Math.cos((f - SLAP) * 1.3) : 0;
  const bubble = E.back(seg(f, MOM, MOM + 9));
  const bob = f >= MOM + 12 ? 0.02 * Math.sin((f - MOM) * 0.35) : 0;
  const bubbleMat = once('mfBubbleMat', () =>
    new THREE.MeshBasicMaterial({
      transparent: true,
      depthWrite: false,
      toneMapped: false,
      map: picture('mf-bubble', 760, 330, (c, w, h) => {
        c.clearRect(0, 0, w, h);
        const shape = (dx: number, dy: number, fill: string) => {
          c.fillStyle = fill;
          c.beginPath();
          c.roundRect(10 + dx, 10 + dy, w - 110, h - 40, 40);
          c.fill();
          c.beginPath();
          c.moveTo(w - 110 + dx, h * 0.35 + dy);
          c.lineTo(w - 14 + dx, h * 0.5 + dy);
          c.lineTo(w - 110 + dx, h * 0.62 + dy);
          c.fill();
        };
        shape(8, 12, '#341720');
        shape(0, 0, '#FFFFFF');
        c.fillStyle = '#FF5FA2';
        c.font = `104px ${FONTS.title}`;
        c.textAlign = 'center';
        c.textBaseline = 'middle';
        c.fillText('SO PROUD', (w - 100) / 2, h * 0.32);
        c.fillText('OF YOU!', (w - 100) / 2, h * 0.68);
      }),
    }),
  );
  return (
    <>
      <Fridge f={f} />
      {sp && (
        <group position={sp} rotation={[0, stuck ? 0 : (1 - seg(f, SWOOP, SLAP)) * 3, stuck ? -0.17 : -0.17 + (1 - seg(f, SWOOP, SLAP)) * 3.5]} scale={[0.1 * (1 + sq), 0.1 * (1 - sq), 0.1]}>
          <mesh material={plain('#FFC93C', { metalness: 0.75, roughness: 0.22, emissive: '#7A5A08', emissiveIntensity: 0.35 })} castShadow geometry={starGeo()} />
        </group>
      )}
      {sp && !stuck && <Halo p={sp} s={0.35} c="#FFE27A" i={0.7} id="mfStarTrail" />}
      {stuck && f < SLAP + 10 && <Halo p={STAR_AT.clone().add(v(0, 0, 0.05))} s={0.9 * (1 - seg(f, SLAP, SLAP + 10))} c="#FFF3B0" i={1.4} id="mfSlapFlash" />}
      {SPARKS.map((k, i) => {
        const s = E.back(seg(f, k, k + 5)) * (1 - E.in(seg(f, k + 8, k + 14)));
        if (s <= 0.01) return null;
        const at = STAR_AT.clone().add(v([0.16, -0.12, 0.1][i % 3], [0.12, -0.08, -0.16][i % 3], 0.06));
        return (
          <group key={i} position={at} rotation={[0, 0, (f - k) * 0.1]} scale={0.05 * s}>
            <mesh material={plain('#FFF3B0', { emissive: '#FFE27A', emissiveIntensity: 1.4, side: THREE.DoubleSide })} geometry={sparkGeo()} />
          </group>
        );
      })}
      {bubble > 0.01 && (
        <mesh position={[1.12, 2.08 + bob, 0.7]} rotation={[0, -0.2, 0.03]} scale={[0.9 * bubble, 0.39 * bubble, 1]} material={bubbleMat} renderOrder={6} geometry={geo('mfBubbleGeo', () => new THREE.PlaneGeometry(1, 1))} />
      )}
      {[0, 1, 2].map((i) => {
        const t0 = HEARTS + i * 5;
        const k = seg(f, t0, t0 + 28);
        if (k <= 0 || k >= 1) return null;
        const a = E.out(seg(f, t0, t0 + 6)) * (1 - E.in(seg(f, t0 + 20, t0 + 28)));
        return (
          <group key={i} position={[JAKE[0] + 0.3 + [-0.15, 0.12, 0.0][i] + 0.04 * Math.sin((f - t0) * 0.3 + i), 1.55 + 0.75 * E.out(k), JAKE[1] + 0.1]} rotation={[0, 0.3 * Math.sin((f - t0) * 0.15), 0.15 * Math.sin((f - t0) * 0.2 + i)]} scale={0.09 * a}>
            <mesh material={plain('#FF5FA2', { roughness: 0.3, emissive: '#FF2F7A', emissiveIntensity: 0.4 })} castShadow geometry={heartGeo()} />
          </group>
        );
      })}
      {rig?.head && f >= 2 && (
        <group position={[rig.head.pos.x, rig.head.pos.y + 0.4, rig.head.pos.z + 0.05]} scale={E.back(seg(f, 2, 8))}>
          <Sign w={0.44} h={0.15} text="JAKE" bg={ORANGE} fg="#FFFFFF" depth={0.03} glow={0.2} radius={40} />
        </group>
      )}
    </>
  );
};

// ---------------------------------------------------------------- Mom's kitchen
const tileTex = () =>
  picture('mf-tile', 512, 512, (c, w, h) => {
    c.fillStyle = '#FFE7B0';
    c.fillRect(0, 0, w, h);
    c.strokeStyle = '#F2CF86';
    c.lineWidth = 8;
    for (let i = 0; i <= 4; i++) {
      c.beginPath();
      c.moveTo((i * w) / 4, 0);
      c.lineTo((i * w) / 4, h);
      c.moveTo(0, (i * h) / 4);
      c.lineTo(w, (i * h) / 4);
      c.stroke();
    }
  });
const Set: React.FC<{ f: number }> = () => {
  const tiles = once('mfTiles', () => {
    const t = tileTex();
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(5, 3);
    return new THREE.MeshStandardMaterial({ map: t, roughness: 0.5 });
  });
  const floor = surface('mfFloor', planks({ hue: 32, light: 58, sat: 40, n: 8, seed: 18, gloss: 0.3 }), { bumpScale: 0.4, roughness: 0.6 });
  const cab = plain('#7FB7A4', { roughness: 0.55 });
  return (
    <>
      <color attach="background" args={['#FFE7B0']} />
      <hemisphereLight args={['#FFF4E0', '#B88A5A', 0.75]} />
      <directionalLight position={[-1.8, 3.6, 3.0]} color="#FFF0D8" intensity={2.2} castShadow shadow-mapSize={[2048, 2048]} shadow-bias={-0.0004} shadow-normalBias={0.03}>
        <orthographicCamera attach="shadow-camera" args={[-3, 3, 3, -3, 0.5, 12]} />
      </directionalLight>
      <directionalLight position={[2.5, 1.8, 3.5]} color="#FFE2C8" intensity={0.8} />
      <pointLight position={[0, 2.5, 1.2]} color="#FFE6C0" intensity={1.4} distance={0} decay={2} />
      <mesh rotation={[-Math.PI / 2, 0, 0]} material={floor} receiveShadow geometry={geo('mfFloorGeo', () => metric(new THREE.PlaneGeometry(8, 6), 1.2))} />
      <mesh position={[0, 1.8, 0]} material={tiles} receiveShadow geometry={geo('mfWall', () => new THREE.PlaneGeometry(8, 3.6))} />
      {/* counter and cabinets to the left of the fridge */}
      <group position={[-1.25, 0, 0.3]}>
        <mesh position={[0, 0.44, 0]} material={cab} castShadow receiveShadow geometry={geo('mfCab', () => new THREE.BoxGeometry(1.5, 0.88, 0.6))} />
        <Box p={[0, 0.9, 0.02]} s={[1.56, 0.05, 0.66]} c="#F2EEF4" r={0.01} o={{ r: 0.3 }} />
        {[-0.38, 0.38].map((x) => (
          <Box key={x} p={[x, 0.62, 0.305]} s={[0.12, 0.02, 0.02]} c="#C9CED8" r={0.005} o={{ m: 0.8, r: 0.3 }} />
        ))}
        <mesh position={[0, 2.05, -0.12]} material={cab} castShadow geometry={geo('mfCabHi', () => new THREE.BoxGeometry(1.5, 0.7, 0.35))} />
        {/* a fruit bowl and a kettle */}
        <mesh position={[-0.35, 0.98, 0.02]} material={plain('#FFFFFF', { roughness: 0.3 })} geometry={geo('mfBowl', () => new THREE.SphereGeometry(0.13, 24, 10, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2).rotateX(Math.PI))} />
        {[['#E2384D', -0.4, 0.03], ['#F2853A', -0.3, -0.02], ['#8FC85A', -0.36, -0.06]].map(([c, x, z], i) => (
          <mesh key={i} position={[x as number, 1.0 + 0.02 * i, z as number]} material={plain(c as string, { roughness: 0.4 })} geometry={geo('mfFruit', () => new THREE.SphereGeometry(0.045, 14, 10))} />
        ))}
        <Cyl p={[0.35, 1.0, 0.02]} r={0.08} h={0.18} c="#E05A47" o={{ r: 0.3 }} />
      </group>
      {/* a little window high on the right, daylight */}
      <group position={[1.55, 1.9, 0.02]}>
        <Box p={[0, 0, 0]} s={[0.8, 0.9, 0.04]} c="#FFFFFF" r={0.02} />
        <mesh position={[0, 0, 0.025]} material={plain('#BFE3FF', { emissive: '#BFE3FF', emissiveIntensity: 0.8 })} geometry={geo('mfWin', () => new THREE.PlaneGeometry(0.7, 0.8))} />
        <Box p={[0, 0, 0.04]} s={[0.03, 0.8, 0.02]} c="#FFFFFF" r={0.005} />
        <Box p={[0, 0, 0.04]} s={[0.7, 0.03, 0.02]} c="#FFFFFF" r={0.005} />
      </group>
    </>
  );
};

export const fridge: ClipDef<Props> = {
  id: 'joke-fridge-3d',
  set: 'custom',
  Set,
  envAt: [0, 1.3, 1.6],
  remap: makeRemap(),
  character: 'blender',
  camera: camDef(
    {
      az: [[0, -4], [SWOOP, 2], [SLAP, 6], [MOM, 2], [CHEER, -2], [165, -5]],
      y: [[0, 1.5], [SLAP, 1.45], [CHEER, 1.5], [165, 1.55]],
      dist: [[0, 4.4], [TICKS[2], 4.0], [SWOOP, 4.2], [SLAP, 3.9], [MOM, 4.2], [HEARTS, 4.1], [CHEER, 4.4], [CARD, 4.7], [165, 4.9]],
      ty: [[0, 1.45], [TICKS[2], 1.5], [SWOOP, 1.35], [SLAP, 1.25], [MOM, 1.4], [CHEER, 1.4], [165, 1.4]],
      tx: [[0, 0.08], [TICKS[2], 0.1], [SLAP, 0.14], [MOM, 0.1], [CHEER, 0.06], [165, 0.08]],
      tz: [[0, 0.4], [165, 0.4]],
      fov: [[0, 40], [165, 40]],
    },
    [[SLAP, 0.5], [CHEER, 0.2]],
    [SLAP],
  ),
  state: ({ t, f }: Shot) => ({ body: jake(t), props: { f } }),
  Props: FridgeProps,
  words: [{ f: SLAP, text: 'SLAP!', x: 620, y: 1660, size: 150, rot: -8, color: '#FFD064', dur: 24 }],
  shorts: true,
  cardLift: 0.1,
  card: { kind: 'ribbon', title: "MOM'S FRIDGE", start: CARD, pts: '1', unit: 'GOLD STAR', caption: 'SAFE BY FRIDAY', color: ORANGE, dark: '#A8661A', light: '#FFF0D2' },
  fx: fxHits([[SLAP, 0.5]], { bloom: 0.8 }),
};
