import React from 'react';
import * as THREE from 'three';
import { E, clamp, keys, seg } from '../kit/math';
import { ARMS, ArmPose, armTrack, v } from '../kit/moves';
import { BodySpec, faceTimeline, lookAt, makeRemap } from '../kit/rig';
import { CastView, ClipDef, Shot } from '../kit/stage';
import { Box, Confetti, Sign, bodyOf, camDef, fxHits, pelvisY, reach, stance } from '../jokes/kit';
import { FONTS, Halo, geo, picture, plain } from '../jokes/look';
import { ORANGE, Octagon, Pyro, RED, RED_D } from './octagon';

// mma-4-3d · The Champ (Amaan). After the fight he throws one fist up,
// WINNER! (12). The title belt comes spinning in from above
// (24) and snaps round his waist, SNAP! (38). He looks down at it, can't
// believe it (44), then both fists up, CHAMPION! (62), pyro, NEW CHAMP on
// the big screen. A double biceps (78), a wink (90). Card 100. Same beats as
// the cartoon mma-4.

const LIFT = 12;
const BELT0 = 24;
const LET_GO = 30;
const SNAP = 38;
const LOOK = 44;
const VICTORY = 62;
const FLEX = 78;
const WINK = 90;
const CARD = 100;

const GOLD = '#E8B84A';
const PY = pelvisY(1.0) - 0.04;
/** a pelvis height (rig units) as a real height */
const real = (y: number) => 1.023 + (y - pelvisY(1.023)) * 1.527;

// ---------------------------------------------------------------- him
const REST: ArmPose = { ...ARMS.hang, at: [0.36, -0.22, 0.1] };
const HOIST: ArmPose = { at: [0.34, 1.16, 0.06], axis: [0, 0, 1], pole: [1, 0, -0.2], shape: 'fist' };
const armL = armTrack([[0, REST], [LIFT - 4, HOIST, 6], [LET_GO + 2, HOIST], [LOOK - 4, REST, 5], [VICTORY - 4, ARMS.up, 4], [FLEX - 3, ARMS.flexBig, 5]]);
const armR = armTrack([[0, REST], [LIFT, { ...REST, at: [0.4, -0.2, 0.12] }, 6], [LOOK - 4, REST, 5], [VICTORY - 4, ARMS.up, 4], [FLEX - 3, ARMS.flexBig, 5]]);
const face = faceTimeline(
  [[0, 'breath'], [LIFT - 2, 'happy'], [LIFT + 4, 'grin'], [BELT0, 'wow'], [SNAP, 'pop'], [LOOK, 'wow'], [VICTORY - 4, 'grin'], [VICTORY + 4, 'happy'], [FLEX, 'cocky'], [CARD + 6, 'grin']],
  { blinks: [6, 34, 70, 112, 128], wink: { t: WINK + 2, side: 'L' } },
);

const pelvisAt = (t: number) => {
  const snap = Math.exp(-Math.max(0, t - SNAP) / 3) * (t >= SNAP ? 1 : 0);
  const vic = E.back(seg(t, VICTORY - 4, VICTORY + 2));
  const breath = 0.012 * Math.sin(t * 0.25) * (1 - seg(t, LIFT, LIFT + 4));
  return v(0, PY - 0.03 * snap + 0.03 * vic + breath - 0.02 * (t < LIFT ? 1 : 0), 0);
};
/** the belt's real height on him, and where its plate sits */
const waist = (t: number) => {
  const p = pelvisAt(t);
  return v(p.x, real(p.y) + 0.1, p.z + 0.17);
};
const lookDownK = (t: number) => E.inOut(seg(t, LOOK - 3, LOOK + 3)) * (1 - E.inOut(seg(t, VICTORY - 8, VICTORY - 3)));

const amaan = (t: number, camAz: number): BodySpec => {
  const st = stance(0, 0, 0, 0.19);
  const la = lookAt(camAz, 1 - lookDownK(t));
  const fc = face(t);
  fc.gaze = t > BELT0 - 2 && t < SNAP ? [0.3, 0.35] : lookDownK(t) > 0.5 ? [0, -0.5] : la.gaze;
  const watch = E.inOut(seg(t, BELT0 - 2, BELT0 + 3)) * (1 - E.inOut(seg(t, SNAP - 3, SNAP)));
  const vic = E.back(seg(t, VICTORY - 4, VICTORY + 2));
  const b = bodyOf({
    pelvis: pelvisAt(t),
    torso: [0.05 + 0.18 * lookDownK(t) - 0.06 * vic - 0.04 * watch, la.yaw * 0.2 + 0.15 * watch, -0.03 * (t > LIFT && t < LET_GO ? 1 : 0)],
    armL: armL(t),
    armR: armR(t),
    feet: { L: st.L, R: st.R },
    head: [0.06 + 0.5 * lookDownK(t) - 0.25 * watch - 0.06 * vic, la.yaw + 0.35 * watch, 0],
    face: fc,
    shrug: 0.25 - 0.1 * vic + 0.1 * lookDownK(t),
  });
  // can't believe it: both hands on the plate
  const hold = lookDownK(t);
  if (hold > 0.001) {
    const w = waist(t);
    reach(b, 'L', w.clone().add(v(0.13, 0.0, 0.02)), hold, 'open');
    reach(b, 'R', w.clone().add(v(-0.13, 0.0, 0.02)), hold, 'open');
  }
  return b;
};

// ---------------------------------------------------------------- the belt
const plateTex = () =>
  picture('champ-plate', 512, 320, (c, w, h) => {
    const g = c.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#FFE69A');
    g.addColorStop(0.5, '#E8B84A');
    g.addColorStop(1, '#A87420');
    c.fillStyle = g;
    c.beginPath();
    c.ellipse(w / 2, h / 2, w / 2 - 6, h / 2 - 6, 0, 0, Math.PI * 2);
    c.fill();
    c.lineWidth = 10;
    c.strokeStyle = '#7A5010';
    c.stroke();
    c.fillStyle = RED;
    c.beginPath();
    c.ellipse(w / 2, h / 2, w * 0.36, h * 0.3, 0, 0, Math.PI * 2);
    c.fill();
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillStyle = '#FFFFFF';
    c.font = `64px ${FONTS.title}`;
    c.fillText('CHAMP', w / 2, h / 2 - 22);
    c.font = `40px ${FONTS.title}`;
    c.fillStyle = '#FFE69A';
    c.fillText('WINTER ARC', w / 2, h / 2 + 34);
  });
const Plate: React.FC = () => {
  const mat = React.useMemo(() => new THREE.MeshStandardMaterial({ map: plateTex(), metalness: 0.75, roughness: 0.3, transparent: true, alphaTest: 0.5 }), []);
  return (
    <>
      <mesh material={mat} castShadow>
        <planeGeometry args={[0.3, 0.19]} />
      </mesh>
      <mesh position={[0, 0, -0.008]} scale={[0.155, 0.098, 0.01]} material={plain('#8A6018', { roughness: 0.4, metalness: 0.7 })} geometry={geo('champ-back', () => new THREE.CylinderGeometry(1, 1, 1, 40).rotateX(Math.PI / 2))} />
      {[-1, 1].map((s) => (
        <mesh key={s} position={[s * 0.19, 0, -0.004]} material={plain(GOLD, { roughness: 0.3, metalness: 0.8 })} geometry={geo('champ-side', () => new THREE.CylinderGeometry(0.045, 0.045, 0.012, 24).rotateX(Math.PI / 2))} />
      ))}
    </>
  );
};
const strap = () => plain('#1C1C22', { roughness: 0.55 });
/** flying in: a straight belt spinning down from above, toward his waist */
const BeltFlying: React.FC<{ t: number }> = ({ t }) => {
  const u = seg(t, BELT0, SNAP);
  const w = waist(t);
  const from = v(1.6, 3.2, 0.9);
  const p = from.clone().lerp(w.clone().add(v(0, 0, 0.05)), E.inOut(u));
  p.y += 0.35 * Math.sin(Math.PI * u);
  const spin = (1 - E.out(u)) * 9;
  return (
    <group position={p} rotation={[0.3 * (1 - u), spin, 0.4 * (1 - u)]}>
      <Plate />
      {[-1, 1].map((s) => (
        <mesh key={s} position={[s * 0.42, 0, -0.01]} material={strap()} castShadow>
          <boxGeometry args={[0.5, 0.11, 0.012]} />
        </mesh>
      ))}
    </group>
  );
};
/** worn: the strap round his waist and the plate on the front */
const BeltOn: React.FC<{ t: number }> = ({ t }) => {
  const w = waist(t);
  const pop = 1 + 0.12 * Math.exp(-Math.max(0, t - SNAP) / 2.5);
  return (
    <group position={[w.x, w.y, w.z - 0.17]}>
      <mesh scale={[0.205 * pop, 1, 0.175 * pop]} material={strap()} geometry={geo('champ-ring', () => new THREE.CylinderGeometry(1, 1, 0.1, 40, 1, true))} />
      <group position={[0, 0.0, 0.176 * pop + 0.012]} rotation={[0.08, 0, 0]} scale={pop}>
        <Plate />
      </group>
    </group>
  );
};

// ---------------------------------------------------------------- props
type Props = { f: number; t: number };
const ChampProps: React.FC<{ shot: Shot; props: Props; cast?: CastView[] }> = ({ props: { f, t } }) => {
  const w = waist(t);
  const fl = f >= SNAP && f < SNAP + 7 ? 1 - (f - SNAP) / 7 : 0;
  const shine = 0.5 + 0.5 * Math.sin(f * 0.3);
  return (
    <>
      {t >= BELT0 && t < SNAP && <BeltFlying t={t} />}
      {t >= SNAP && <BeltOn t={t} />}
      {fl > 0 && <Halo p={w.clone().add(v(0, 0, 0.05))} s={0.32 * fl} c="#FFE9A0" i={1.6} id="champ-snap" />}
      {t >= SNAP + 6 && <Halo p={w.clone().add(v(0.07, 0.04, 0.03))} s={0.06 + 0.05 * shine} c="#FFFFFF" i={1.4} id="champ-glint" />}
      {[-1, 1].map((s) => (
        <React.Fragment key={s}>
          <Pyro f={f} f0={VICTORY} at={[s * 1.25, 0, -2.7]} />
          <Pyro f={f} f0={VICTORY + 3} at={[s * 2.1, 0, -2.2]} c="#FF8A3A" />
        </React.Fragment>
      ))}
      {f >= VICTORY && <Confetti f={f} f0={VICTORY} at={[0, 4.4, 0.2]} n={130} spread={2.6} up={1.0} seed={111} />}
      {f >= CARD - 2 && <Confetti f={f} f0={CARD - 2} at={[0, 3.6, 0.8]} n={60} spread={2.0} up={1.2} seed={113} />}
    </>
  );
};

const ChampSet: React.FC<{ f: number }> = ({ f }) => {
  const fl = (f0: number) => (f >= f0 && f < f0 + 8 ? 1 - (f - f0) / 8 : 0);
  const jumbo =
    f < LIFT
      ? { text: 'AND NEWWW', sub: 'WINTER ARC MMA', color: '#FFFFFF' }
      : f < VICTORY
        ? { text: 'AMAAN', sub: 'WINNER BY K.O.', color: ORANGE, flash: fl(LIFT) }
        : { text: 'NEW CHAMP', sub: 'AMAAN', color: '#FFD064', flash: fl(VICTORY) };
  return (
    <Octagon
      f={f}
      flash={0.4 * fl(LIFT) + 0.3 * fl(SNAP) + 0.6 * fl(VICTORY) + (f > VICTORY ? 0.12 * Math.max(0, Math.sin(f * 0.6)) : 0)}
      jumbo={jumbo}
      jumboAt={[0, 3.2, -3.3]}
      jumboS={0.85}
    />
  );
};

export const champ: ClipDef<Props> = {
  id: 'mma-4-3d',
  set: 'custom',
  Set: ChampSet,
  envAt: [-0.8, 2.2, 1.2],
  remap: makeRemap(),
  character: 'blender',
  camera: camDef(
    {
      az: [[0, -12], [LIFT, -8], [BELT0, -4], [SNAP, 0], [LOOK, 2], [VICTORY, 0], [FLEX, -4], [135, -8]],
      y: [[0, 1.4], [LIFT, 1.5], [BELT0, 1.5], [SNAP, 1.2], [LOOK, 1.15], [VICTORY - 4, 1.3], [VICTORY + 4, 1.2], [FLEX, 1.4], [135, 1.45]],
      dist: [[0, 3.8], [LIFT, 4.0], [BELT0, 4.1], [SNAP - 2, 3.3], [LOOK + 4, 2.9], [VICTORY - 4, 3.3], [VICTORY + 6, 4.1], [FLEX, 3.5], [135, 3.7]],
      ty: [[0, 1.3], [LIFT, 1.45], [BELT0, 1.6], [SNAP - 2, 1.2], [LOOK + 4, 1.2], [VICTORY - 4, 1.4], [VICTORY + 6, 1.45], [FLEX, 1.35], [135, 1.3]],
      tx: [[0, 0.15], [LIFT, 0.2], [BELT0, 0.25], [SNAP, 0], [135, 0]],
      tz: [[0, 0], [135, 0]],
      fov: [[0, 40], [135, 40]],
    },
    [[LIFT, 0.3], [SNAP, 0.6], [VICTORY, 0.5]],
    [LIFT, SNAP, VICTORY],
  ),
  state: (shot: Shot) => ({ body: amaan(shot.t, shot.cam.az), props: { f: shot.f, t: shot.t } }),
  Props: ChampProps,
  words: [
    { f: LIFT + 4, text: 'WINNER!', x: 290, y: 790, size: 150, rot: -6, color: '#FFFFFF', dur: 20 },
    { f: SNAP, text: 'SNAP!', x: 210, y: 1120, size: 120, rot: -10, color: '#FFD064', dur: 16 },
    { f: VICTORY, text: 'CHAMPION!', x: 540, y: 1760, size: 150, rot: -5, color: '#FFD064', dur: 22 },
  ],
  shorts: true,
  skirtStiff: 0.92,
  hands: '#FF5A52',
  cardLift: 0.12,
  card: { kind: 'ribbon', title: 'THE CHAMP', start: CARD, color: RED, dark: RED_D, pts: '+1.5' },
  fx: fxHits([[LIFT, 0.2], [SNAP, 0.5], [VICTORY, 0.4]], { bloom: 0.8 }),
};

export const _unused = { Box, Sign, keys, clamp };
