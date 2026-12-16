import React from 'react';
import * as THREE from 'three';
import { RigView } from '../blender/rig';
import { E, clamp, keys, seg } from '../kit/math';
import { ARMS, ArmPose, armTrack, v } from '../kit/moves';
import { BodySpec, FootSpec, faceTimeline, lookAt, makeRemap } from '../kit/rig';
import { CastView, ClipDef, Shot } from '../kit/stage';
import { Confetti, bodyOf, camDef, fxHits, reach, stance, walk } from '../jokes/kit';
import { Cone, Halo } from '../jokes/look';
import { FloorSmoke, GUARD, GUARD_LOW, ORANGE, Octagon, Pyro, RED, RED_D, mixFoot } from './octagon';

// mma-2-3d · Main Event (Amaan). The arena goes dark, the jumbotron reads
// MAIN EVENT, then AMAAN, AND NOWWW... (14). He walks out through the smoke
// under a follow spot, squares up in the middle of the cage and bumps his
// gloves together, BOOM! (50): pyro both sides and the lights come up. He
// points right at you, YOU. (62), then both fists up, LET'S GOOO! (76), more
// pyro, a wink (90). Card 94. Same beats as the cartoon mma-2.

const WALK0 = 10;
const ARRIVE = 44;
const TAP = 50;
const POINT = 62;
const RAISE = 76;
const WINK = 90;
const CARD = 94;

const FROM: [number, number] = [0, -2.5];
const TO: [number, number] = [0, 0.25];
const WALK = { t0: WALK0, t1: ARRIVE, from: FROM, to: TO, step: 8.5, width: 0.12 };

const lightsUp = (t: number) => 0.22 + 0.78 * E.inOut(seg(t, TAP - 1, TAP + 5));
const hype = (t: number) => keys([[0, 0.2], [WALK0, 0.5], [TAP, 1], [140, 1]], t);

// ---------------------------------------------------------------- him
/** pointing straight down the lens */
const POINT_AT: ArmPose = { at: [0.2, 0.56, 0.62], axis: [0, 0.1, 1], pole: [1, -0.6, 0], shape: 'point', palm: [-1, 0, 0] };
const armL = armTrack([[0, GUARD_LOW], [ARRIVE - 4, GUARD, 5], [POINT - 4, GUARD, 3], [POINT - 2, ARMS.hips, 5], [RAISE - 3, ARMS.up, 4], [WINK - 2, ARMS.up, 3], [WINK + 2, ARMS.flex, 6]]);
const armR = armTrack([[0, GUARD_LOW], [ARRIVE - 4, GUARD, 5], [POINT - 4, GUARD, 3], [POINT - 2, POINT_AT, 4], [RAISE - 3, ARMS.up, 4], [WINK - 2, ARMS.up, 3], [WINK + 2, ARMS.flex, 6]]);
const face = faceTimeline(
  [[0, 'focus'], [WALK0, 'cocky'], [ARRIVE, 'focus'], [TAP - 3, 'grit'], [TAP, 'wow'], [TAP + 6, 'grin'], [POINT - 3, 'cocky'], [RAISE - 2, 'wow'], [RAISE + 4, 'happy'], [WINK - 2, 'cocky'], [CARD + 8, 'grin']],
  { blinks: [6, 30, 70, 112, 128], wink: { t: WINK + 2, side: 'L' } },
);
// gloves meet in front of his chest: in, a bump, a little bounce off
const bumpK = (t: number) => keys([[TAP - 6, 0], [TAP - 1, 1, E.in], [TAP + 3, 0.7, E.out], [POINT - 5, 0, E.inOut]], t);

const amaan = (t: number, camAz: number): BodySpec => {
  const w = walk(t, WALK);
  const arrive = E.inOut(seg(t, ARRIVE - 1, ARRIVE + 5));
  const settled = stance(TO[0], TO[1], 0, 0.19);
  let L: FootSpec = mixFoot(w.feet.L, settled.L, arrive);
  let R: FootSpec = mixFoot(w.feet.R, settled.R, arrive, -1);
  const tapDip = Math.exp(-Math.abs(t - TAP) / 2.5);
  const raise = E.back(seg(t, RAISE - 3, RAISE + 3));
  const bounce = t > ARRIVE + 4 && t < TAP - 6 ? Math.abs(Math.sin((t - ARRIVE) * 0.45)) * 0.03 : 0;
  const pelvis = w.pelvis.clone().add(v(0, bounce - 0.05 * tapDip + 0.035 * raise, 0));
  // a swagger on the walk: shoulders roll with the stride
  const sway = Math.sin(Math.PI * w.phase) * w.speed * (1 - arrive);
  const la = lookAt(camAz, E.inOut(seg(t, POINT - 6, POINT)) * 0.6 + 0.4);
  const fc = face(t);
  fc.gaze = la.gaze;
  const b = bodyOf({
    pelvis,
    torso: [0.06 + 0.1 * tapDip - 0.05 * raise, 0.14 * sway + 0.12 * E.inOut(seg(t, POINT - 4, POINT)) * (1 - E.inOut(seg(t, RAISE - 4, RAISE))), -0.06 * sway],
    armL: armL(t),
    armR: armR(t),
    feet: { L, R },
    head: [0.1 * (1 - arrive) - 0.06 * raise + 0.08 * tapDip, la.yaw - 0.1 * sway, 0.04 * sway],
    face: fc,
    shrug: 0.3 - 0.12 * raise,
  });
  const bump = bumpK(t);
  if (bump > 0.001) {
    const c = v(TO[0], 1.28, TO[1] + 0.36);
    reach(b, 'L', c.clone().add(v(0.045, 0, 0)), bump, 'fist');
    reach(b, 'R', c.clone().add(v(-0.045, 0, 0)), bump, 'fist');
  }
  return b;
};

// ---------------------------------------------------------------- props
type Props = { f: number; t: number };
const where = (t: number) => walk(t, WALK).pelvis;
const EventProps: React.FC<{ shot: Shot; props: Props; rig?: RigView; cast?: CastView[] }> = ({ props: { f, t }, rig }) => {
  const tap = v(TO[0], 1.28, TO[1] + 0.4);
  const fl = (f0: number, n: number) => {
    const u = (f - f0) / n;
    return u >= 0 && u < 1 ? 1 - u : 0;
  };
  return (
    <>
      <FloorSmoke f={f} o={0.95 * (1 - seg(f, TAP + 8, TAP + 30))} />
      {fl(TAP, 7) > 0 && <Halo p={tap} s={0.55 * fl(TAP, 7)} c="#FFF0C8" i={1.6} id="me-tap" />}
      {[-1, 1].map((s) => (
        <React.Fragment key={s}>
          <Pyro f={f} f0={TAP} at={[s * 1.25, 0, -2.7]} />
          <Pyro f={f} f0={RAISE} at={[s * 1.25, 0, -2.7]} c="#FF8A3A" />
          <Pyro f={f} f0={RAISE + 2} at={[s * 2.1, 0, -2.2]} />
        </React.Fragment>
      ))}
      {f >= RAISE && <Confetti f={f} f0={RAISE} at={[0, 4.4, 0.2]} n={120} spread={2.6} up={1.0} seed={95} />}
      {f >= CARD - 2 && <Confetti f={f} f0={CARD - 2} at={[0, 3.6, 0.8]} n={60} spread={2.0} up={1.2} seed={97} />}
    </>
  );
};

const EventSet: React.FC<{ f: number }> = ({ f }) => {
  const t = f;
  const up = lightsUp(t);
  const flash = (f0: number) => (f >= f0 && f < f0 + 8 ? 1 - (f - f0) / 8 : 0);
  const jumbo =
    f < 16
      ? { text: 'MAIN EVENT', sub: 'TONIGHT', color: '#FFFFFF' }
      : f < TAP
        ? { text: 'AMAAN', sub: 'AND NOWWW...', color: ORANGE, flash: clamp(1 - (f - 16) / 6, 0, 1) }
        : { text: 'AMAAN', sub: 'WINTER ARC MMA', color: '#FFD064', flash: clamp(1 - (f - TAP) / 6, 0, 1) };
  const p = where(t);
  // the follow spot: on him from his walk-out to the glove bump, then the house lights take over
  const spot = 1 - 0.6 * E.inOut(seg(t, TAP, TAP + 8));
  return (
    <>
      <Octagon f={f} dim={up} flash={0.6 * flash(TAP) + 0.5 * flash(RAISE) + 0.15 * hype(t) * Math.max(0, Math.sin(f * 0.6)) * (f > TAP ? 1 : 0)} jumbo={jumbo} jumboAt={[0, 3.2, -3.3]} jumboS={0.85} />
      <pointLight position={[p.x, 2.8, p.z + 1.0]} color="#FFF0DC" intensity={22 * spot} distance={6} decay={2} />
      <Cone from={[p.x * 0.5, 6.4, p.z + 0.6]} to={[p.x, 0, p.z]} r={0.75} color="#FFF0DA" k={0.2 * spot} />
      <mesh position={[p.x, 0.012, p.z]} rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[0.85, 40]} />
        <meshBasicMaterial color="#FFF2DC" transparent opacity={0.16 * spot} depthWrite={false} blending={THREE.AdditiveBlending} />
      </mesh>
    </>
  );
};

export const mainEvent: ClipDef<Props> = {
  id: 'mma-2-3d',
  set: 'custom',
  Set: EventSet,
  envAt: [0, 1.4, 1.8],
  remap: makeRemap(),
  character: 'blender',
  camera: camDef(
    {
      az: [[0, -8], [WALK0, -6], [ARRIVE, 4], [TAP, 0], [POINT, -4], [RAISE, 2], [135, 6]],
      y: [[0, 1.2], [ARRIVE, 1.1], [TAP, 1.25], [POINT, 1.35], [RAISE, 1.1], [CARD, 1.3], [135, 1.35]],
      dist: [[0, 5.2], [WALK0, 5.4], [ARRIVE - 4, 4.1], [TAP - 2, 3.7], [TAP + 4, 4.0], [POINT - 2, 3.4], [POINT + 6, 3.2], [RAISE - 2, 3.9], [RAISE + 8, 4.3], [CARD, 3.9], [135, 4.0]],
      ty: [[0, 1.3], [ARRIVE, 1.2], [TAP, 1.25], [POINT, 1.3], [RAISE, 1.3], [135, 1.25]],
      tx: [[0, 0], [135, 0]],
      tz: [[0, FROM[1] + 0.2], [WALK0, FROM[1] + 0.2], [ARRIVE, TO[1]], [135, TO[1]]],
      fov: [[0, 40], [135, 40]],
    },
    [[TAP, 1.0], [RAISE, 0.5]],
    [TAP, POINT, RAISE],
  ),
  state: (shot: Shot) => ({ body: amaan(shot.t, shot.cam.az), props: { f: shot.f, t: shot.t } }),
  Props: EventProps,
  words: [
    { f: TAP, text: 'BOOM!', x: 790, y: 860, size: 190, rot: 8, color: '#FFD064', dur: 11 },
    { f: POINT, text: 'YOU.', x: 260, y: 740, size: 150, rot: -8, color: '#FFFFFF', dur: 14 },
    { f: RAISE, text: "LET'S GOOO!", x: 540, y: 1420, size: 150, rot: -5, color: '#FFD064', dur: 20 },
  ],
  shorts: true,
  skirtStiff: 0.92,
  hands: '#FF5A52',
  cardLift: 0.12,
  card: { kind: 'ribbon', title: 'MAIN EVENT', start: CARD, color: RED, dark: RED_D, pts: '+1.5' },
  fx: fxHits([[TAP, 0.6], [RAISE, 0.4]], { bloom: 0.8 }),
};

