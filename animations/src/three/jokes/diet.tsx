import React from 'react';
import * as THREE from 'three';
import { RigView } from '../blender/rig';
import { E, noise1, seg } from '../kit/math';
import { v } from '../kit/moves';
import { BodySpec, faceTimeline, makeRemap } from '../kit/rig';
import { CastView, ClipDef, Shot } from '../kit/stage';
import { ARM, Box, Cyl, Sign, bodyOf, camDef, fxHits, reach, sitAt } from './kit';
import { FONTS, Halo, geo, metric, once, picture, planks, plain, stucco, surface } from './look';

// joke-diet-3d · Balanced Diet. A bright kitchen, EAT CLEAN framed on the wall.
// Jake sits at the table with a plate of broccoli and forks it in: chew, chew,
// chew, chew (6-30), bored stiff. His phone buzzes on the table (BZZT 40): THE
// FELLAS, BEERS? He perks right up (45), drops the fork and flings the plate
// (YEET! 57): it sails off left with the florets and clatters on the floor. A
// cold one slides all the way across the table into his hand (66-78). He takes
// a long pull, AHHH (86), and toasts us. Card 120.

const BITES = [6, 14, 22, 30];
const BUZZ = 40;
const NOTE = 42;
const PERK = 45;
const DROP = 52;
const FLING = 57;
const SLIDE = 66;
const CATCH = 78;
const SIP = 82;
const AHH = 86;
const CARD = 120;

const SEAT_Z = -0.42;
const TABLE_Z = 0.14;
const TOP = 0.76;
const PLATE = v(0.02, TOP + 0.012, -0.02);
const PHONE = v(0.46, TOP + 0.008, 0.02);
const ORANGE = '#E39A2E';
const GREEN = '#45B87A';

// ---------------------------------------------------------------- the fork and the mug (world space)
const MOUTH = v(-0.02, 1.2, SEAT_Z + 0.2);
const onPlate = v(-0.14, TOP + 0.05, -0.04);
/** where the fork's tip is: dipping into the plate and up to his mouth, four times */
const forkAt = (t: number) => {
  if (t < 2 || t >= 34) return onPlate.clone();
  const p = (t - 2) / 8;
  const k = 0.5 - 0.5 * Math.cos(p * Math.PI * 2);
  return onPlate.clone().lerp(MOUTH, k);
};
const MUG0 = v(1.15, TOP + 0.002, -0.08);
const MUG1 = v(-0.3, TOP + 0.002, -0.08);
const mugAt = (t: number) => {
  if (t < CATCH) {
    const k = E.out(seg(t, SLIDE, CATCH));
    return MUG0.clone().lerp(MUG1, 1 - Math.pow(1 - k, 2));
  }
  // in his hand: up to his mouth for the sip, then held up in a toast
  const lift = E.inOut(seg(t, CATCH, SIP));
  const toast = E.inOut(seg(t, AHH + 2, AHH + 8));
  const sipAt = MOUTH.clone().add(v(-0.06, -0.08, 0.1));
  const toastAt = v(-0.42, 1.36, SEAT_Z + 0.32);
  return MUG1.clone().lerp(sipAt, lift).lerp(toastAt, toast);
};
const mugTilt = (t: number) => E.inOut(seg(t, SIP, SIP + 3)) * (1 - E.inOut(seg(t, AHH, AHH + 4))) * 0.9;

// ---------------------------------------------------------------- Jake
const faceKeys: [number, string][] = [[0, 'breath']];
for (const b of BITES) faceKeys.push([b - 1, 'kiss'], [b + 1, 'grit'], [b + 3, 'focus'], [b + 5, 'grit'], [b + 7, 'breath']);
faceKeys.push([BUZZ, 'breath'], [BUZZ + 2, 'wow'], [PERK, 'grin'], [FLING - 2, 'cocky'], [FLING, 'grin'], [SLIDE, 'wow'], [CATCH, 'grin'], [SIP, 'kiss'], [AHH, 'happy'], [AHH + 10, 'grin']);
const face = faceTimeline(faceKeys as never, { blinks: [12, 26, 64, 104, 140] });

const jake = (t: number): BodySpec => {
  const sit = sitAt(0, SEAT_Z, 0, 0.46, 0, 0.5, 0.13);
  const perk = E.back(seg(t, PERK, PERK + 4));
  const hop = 0.05 * Math.sin(Math.PI * seg(t, PERK + 1, PERK + 7)) + 0.03 * Math.sin(Math.PI * seg(t, AHH + 6, AHH + 14));
  const slump = 1 - E.inOut(seg(t, BUZZ, PERK));
  const fling = E.out(seg(t, FLING - 1, FLING + 2)) * (1 - E.inOut(seg(t, FLING + 4, FLING + 10)));
  const pelvis = sit.pelvis.clone().add(v(0, hop, 0));
  const fc = face(t);
  const atPhone = t >= BUZZ && t < PERK + 8 ? 1 : 0;
  const atMug = t >= SLIDE && t < CATCH ? 1 : 0;
  const atPlate = t >= FLING && t < FLING + 18 ? 1 : 0;
  fc.gaze = atPhone ? [-0.45, -0.4] : atMug ? [-0.3 + 0.6 * (1 - seg(t, SLIDE, CATCH)), -0.25] : atPlate ? [0.5, 0.1] : t < BUZZ ? [0, -0.35] : [0, 0];
  const b = bodyOf({
    pelvis,
    torso: [0.14 * slump + 0.06 - 0.06 * perk + 0.08 * fling, -0.3 * fling + 0.12 * atPhone * (1 - perk) + noise1(t * 0.06, 5) * 0.03, 0.1 * fling],
    armL: ARM.hang,
    armR: ARM.hang,
    feet: sit.feet,
    head: [0.3 * slump * (t < BUZZ ? 1 : 0.5) - 0.05 * perk + (t >= SIP && t < AHH ? -0.3 : 0), atPhone ? 0.35 * (1 - E.inOut(seg(t, PERK + 2, PERK + 8))) : atPlate ? -0.35 : 0, 0],
    face: fc,
    shrug: 0.18 * slump + 0.1,
  });
  // left hand: flat on the table, then up to grab the phone's corner when it buzzes, then back
  const leftRest = v(0.32, TOP + 0.03, -0.12);
  const peek = E.inOut(seg(t, BUZZ + 3, BUZZ + 7)) * (1 - E.inOut(seg(t, PERK + 4, PERK + 9)));
  reach(b, 'L', leftRest.clone().lerp(PHONE.clone().add(v(-0.04, 0.03, -0.06)), peek), 1, 'open');
  // right hand: the fork, then under the plate's rim, the flick, then waiting for the mug and holding it
  if (t < DROP) {
    const tip = forkAt(t);
    reach(b, 'R', tip.clone().add(v(-0.08, -0.02, -0.08)), 1, 'grip');
  } else if (t < FLING + 6) {
    const under = PLATE.clone().add(v(-0.17, 0.0, -0.02));
    const flick = v(-0.62, 1.18, 0.04);
    const g = E.inOut(seg(t, DROP, DROP + 4));
    const k = E.out(seg(t, FLING - 1, FLING + 2));
    reach(b, 'R', forkAt(t).add(v(-0.08, -0.02, -0.08)).lerp(under, g).lerp(flick, k), 1, k > 0.1 ? 'open' : 'grip');
  } else {
    const wait = MUG1.clone().add(v(-0.03, 0.08, -0.03));
    const back = E.inOut(seg(t, FLING + 6, FLING + 14));
    const flick = v(-0.62, 1.18, 0.04);
    const hold = mugAt(t).add(v(-0.07, 0.07, -0.02));
    const g = t >= CATCH ? 1 : 0;
    reach(b, 'R', g ? hold : flick.lerp(wait, back), 1, t >= CATCH - 2 ? 'grip' : 'open');
  }
  return b;
};

// ---------------------------------------------------------------- props
const G = 9.8;
const flight = (f: number, f0: number, from: THREE.Vector3, vel: [number, number, number], floor = 0.02) => {
  const a = Math.max(0, (f - f0) / 30);
  const yRaw = from.y + vel[1] * a - 0.5 * G * a * a;
  const tLand = (vel[1] + Math.sqrt(vel[1] * vel[1] + 2 * G * (from.y - floor))) / G;
  const landed = a >= tLand;
  const ta = landed ? tLand : a;
  // after landing: a small bounce and a slide to rest
  const after = landed ? a - tLand : 0;
  const bounce = landed ? Math.max(0, 0.6 * vel[1] * 0.12 * after - 0.5 * G * after * after) : 0;
  const slide = landed ? 0.25 * (1 - Math.exp(-after * 4)) : 0;
  const pos = v(from.x + vel[0] * ta + Math.sign(vel[0]) * slide, landed ? floor + bounce : yRaw, from.z + vel[2] * ta);
  return { pos, landed, a };
};
const Floret: React.FC = () => (
  <group>
    <Cyl p={[0, 0.02, 0]} r={0.013} h={0.05} c="#8FC85A" />
    {[[-0.02, 0.055, 0], [0.02, 0.055, 0.004], [0, 0.07, -0.01], [0, 0.06, 0.018]].map((p, i) => (
      <mesh key={i} position={p as [number, number, number]} material={plain('#3F8E36', { roughness: 0.9 })} castShadow geometry={geo('dtFloret', () => new THREE.IcosahedronGeometry(0.024, 1))} />
    ))}
  </group>
);
const FLORETS: { at: [number, number, number]; vel: [number, number, number]; spin: number; f0: number }[] = [
  { at: [-0.06, 0, -0.03], vel: [-2.1, 2.6, 0.5], spin: -0.5, f0: FLING },
  { at: [0.03, 0, 0.02], vel: [-1.0, 3.3, 0.7], spin: 0.4, f0: FLING + 1 },
  { at: [0.1, 0, -0.04], vel: [-0.4, 3.0, 0.9], spin: 0.6, f0: FLING },
];
const Plate: React.FC = () => (
  <group>
    <mesh material={plain('#FFFFFF', { roughness: 0.25 })} castShadow receiveShadow geometry={geo('dtPlate', () => new THREE.CylinderGeometry(0.17, 0.12, 0.022, 40))} />
    <mesh position={[0, 0.0115, 0]} rotation={[-Math.PI / 2, 0, 0]} material={plain('#EEF2F6', { roughness: 0.3 })} geometry={geo('dtPlateIn', () => new THREE.CircleGeometry(0.115, 40))} />
  </group>
);
const Fork: React.FC = () => (
  <group>
    <mesh position={[0, -0.08, 0]} material={plain('#C9CED6', { metalness: 0.9, roughness: 0.25 })} geometry={geo('dtForkHandle', () => new THREE.BoxGeometry(0.012, 0.15, 0.004))} />
    {[-0.0065, -0.002, 0.002, 0.0065].map((x) => (
      <mesh key={x} position={[x, 0.025, 0]} material={plain('#C9CED6', { metalness: 0.9, roughness: 0.25 })} geometry={geo('dtTine', () => new THREE.BoxGeometry(0.0025, 0.04, 0.003))} />
    ))}
  </group>
);
const Mug: React.FC<{ foam: number }> = ({ foam }) => (
  <group>
    <mesh position={[0, 0.08, 0]} material={plain('#F2B544', { roughness: 0.15, transparent: true, opacity: 0.88, emissive: '#7A4A08', emissiveIntensity: 0.3 })} castShadow geometry={geo('dtMug', () => new THREE.CylinderGeometry(0.052, 0.048, 0.16, 28))} />
    <mesh position={[0, 0.08, 0]} material={plain('#FFFFFF', { roughness: 0.05, transparent: true, opacity: 0.25 })} geometry={geo('dtMugGlass', () => new THREE.CylinderGeometry(0.058, 0.054, 0.165, 28, 1, true))} />
    <mesh position={[0, 0.162, 0]} scale={[1, 0.5 + 0.5 * foam, 1]} material={plain('#FFFDF4', { roughness: 0.9 })} geometry={geo('dtFoam', () => new THREE.SphereGeometry(0.058, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2))} />
    <mesh position={[0.068, 0.08, 0]} material={plain('#FFFFFF', { roughness: 0.05, transparent: true, opacity: 0.5 })} geometry={geo('dtHandle', () => new THREE.TorusGeometry(0.035, 0.01, 8, 20, Math.PI).rotateZ(-Math.PI / 2))} />
  </group>
);
const noteTex = () =>
  picture('dt-note', 640, 360, (c, w, h) => {
    c.clearRect(0, 0, w, h);
    const bubble = (dx: number, dy: number, fill: string) => {
      c.fillStyle = fill;
      c.beginPath();
      c.roundRect(10 + dx, 10 + dy, w - 40, h - 110, 36);
      c.fill();
      c.beginPath();
      c.moveTo(w * 0.62 + dx, h - 102 + dy);
      c.lineTo(w * 0.72 + dx, h - 20 + dy);
      c.lineTo(w * 0.48 + dx, h - 102 + dy);
      c.fill();
    };
    bubble(10, 12, '#341720');
    bubble(0, 0, '#FFFFFF');
    c.fillStyle = '#7A6A8A';
    c.font = `52px ${FONTS.title}`;
    c.textBaseline = 'middle';
    c.fillText('THE FELLAS', 54, 72);
    c.fillStyle = ORANGE;
    c.font = `120px ${FONTS.title}`;
    c.fillText('BEERS?', 50, 182);
  });
const Phone: React.FC<{ f: number }> = ({ f }) => {
  const lit = f >= BUZZ && f < FLING + 7 ? 1 : 0;
  const buzz = f >= BUZZ && f < BUZZ + 14 ? 1 : 0;
  return (
    <group position={[PHONE.x + buzz * 0.006 * Math.sin(f * 5.1), PHONE.y, PHONE.z]} rotation={[0, -0.35 + buzz * 0.08 * Math.sin(f * 4.3), 0]}>
      <Box p={[0, 0.006, 0]} s={[0.08, 0.012, 0.16]} c="#2B2236" r={0.01} o={{ r: 0.3, m: 0.4 }} />
      <mesh position={[0, 0.0125, 0]} rotation={[-Math.PI / 2, 0, 0]} material={lit ? plain('#7CF0A9', { emissive: '#7CF0A9', emissiveIntensity: 1.8 }) : plain('#1B1F33', { roughness: 0.15, metalness: 0.3 })} geometry={geo('dtScreen', () => new THREE.PlaneGeometry(0.07, 0.145))} />
      {lit > 0 && <Halo p={[0, 0.04, 0]} s={0.35} c="#7CF0A9" i={0.5} id="dtGlow" />}
    </group>
  );
};

type Props = { f: number };
const DietProps: React.FC<{ shot: Shot; props: Props; rig?: RigView; cast?: CastView[] }> = ({ props: { f }, rig }) => {
  const note = E.back(seg(f, NOTE, NOTE + 8)) * (1 - E.in(seg(f, FLING + 4, FLING + 9)));
  const noteMat = once('dtNoteMat', () => new THREE.MeshBasicMaterial({ map: noteTex(), transparent: true, depthWrite: false, toneMapped: false }));
  // the fork: in his hand, then dropped by the plate
  const tip = forkAt(Math.min(f, DROP - 1));
  const dropped = f >= DROP;
  const forkPos = dropped ? v(0.2, TOP + 0.004, 0.1) : tip;
  const toMouth = dropped ? 0 : tip.y > TOP + 0.15 ? 1 : 0;
  // the plate: on the table, then the flight
  const pl = f >= FLING ? flight(f, FLING, PLATE, [-1.55, 2.9, 0.45]) : { pos: PLATE, landed: false, a: 0 };
  const plRot: [number, number, number] = f >= FLING ? (pl.landed ? [0, 0.6, 0] : [-1.3 * pl.a * 6, 0.6, 2.4 * pl.a * 6]) : [0, 0, 0];
  const mug = mugAt(f);
  const shine = E.back(seg(f, SIP, SIP + 6)) * (1 - E.in(seg(f, AHH + 4, AHH + 12)));
  return (
    <>
      <group position={pl.pos} rotation={plRot}>
        <Plate />
      </group>
      {FLORETS.map((fl, i) => {
        const from = PLATE.clone().add(v(...fl.at)).add(v(0, 0.012, 0));
        const s = f >= fl.f0 ? flight(f, fl.f0, from, fl.vel, 0.0) : { pos: from, landed: false, a: 0 };
        // the middle one bounces once more when it lands
        return (
          <group key={i} position={s.pos} rotation={[s.landed ? 1.4 : fl.spin * s.a * 30, i, s.landed ? 0.3 * i : fl.spin * s.a * 20]}>
            <Floret />
          </group>
        );
      })}
      <group position={forkPos} rotation={dropped ? [-Math.PI / 2, 0, 1.2] : [toMouth ? 0.9 : 1.35, 0, 0.35]}>
        <Fork />
      </group>
      <Phone f={f} />
      {note > 0.01 && (
        <mesh position={[PHONE.x + 0.02, TOP + 0.48, PHONE.z + 0.15]} scale={[note * 0.62, note * 0.35, 1]} material={noteMat} renderOrder={6} geometry={geo('dtNoteGeo', () => new THREE.PlaneGeometry(1, 1))} />
      )}
      <group position={mug} rotation={[mugTilt(f), 0, f >= CATCH ? -0.1 : 0.05 * (1 - seg(f, SLIDE, CATCH))]}>
        <Mug foam={1 - 0.4 * seg(f, SIP, AHH)} />
      </group>
      {f >= SLIDE && f < CATCH && <Halo p={mug.clone().add(v(0.12, 0.04, 0))} s={0.25} c="#FFFFFF" i={0.25 * (1 - seg(f, SLIDE, CATCH))} id="dtSlide" />}
      {shine > 0.01 && (
        <group position={mug.clone().add(v(-0.1, 0.24, 0.05))} rotation={[0, 0, (f - SIP) * 0.08]} scale={shine * 0.09}>
          <mesh material={plain('#FFF3B0', { emissive: '#FFE27A', emissiveIntensity: 1.2 })} geometry={geo('dtStar', () => {
            const s = new THREE.Shape();
            for (let i = 0; i < 8; i++) {
              const a = (i / 8) * Math.PI * 2 - Math.PI / 2;
              const r = i % 2 ? 0.25 : 1;
              if (i === 0) s.moveTo(Math.cos(a) * r, Math.sin(a) * r);
              else s.lineTo(Math.cos(a) * r, Math.sin(a) * r);
            }
            return new THREE.ExtrudeGeometry(s, { depth: 0.12, bevelEnabled: false });
          })} />
        </group>
      )}
      {shine > 0.01 && <Halo p={mug.clone().add(v(-0.1, 0.24, 0.05))} s={0.4 * shine} c="#FFE9A0" i={0.8} id="dtShineGlow" />}
      {rig?.head && f >= 2 && (
        <group position={[rig.head.pos.x, rig.head.pos.y + 0.4, rig.head.pos.z + 0.05]} scale={E.back(seg(f, 2, 8))}>
          <Sign w={0.44} h={0.15} text="JAKE" bg={ORANGE} fg="#FFFFFF" depth={0.03} glow={0.2} radius={40} />
        </group>
      )}
    </>
  );
};

// ---------------------------------------------------------------- the kitchen
const viewTex = () =>
  picture('dt-view', 512, 512, (c, w, h) => {
    const g = c.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#6DB7F2');
    g.addColorStop(1, '#CDEBFF');
    c.fillStyle = g;
    c.fillRect(0, 0, w, h);
    c.fillStyle = '#FFFFFF';
    for (const [x, y, s] of [[120, 120, 50], [380, 90, 40], [300, 180, 30]]) {
      c.beginPath();
      c.ellipse(x, y, s * 1.8, s * 0.7, 0, 0, Math.PI * 2);
      c.fill();
    }
    c.fillStyle = '#8FCB7C';
    c.beginPath();
    c.moveTo(0, h * 0.72);
    c.quadraticCurveTo(w * 0.3, h * 0.6, w * 0.55, h * 0.7);
    c.quadraticCurveTo(w * 0.8, h * 0.62, w, h * 0.7);
    c.lineTo(w, h);
    c.lineTo(0, h);
    c.fill();
    c.fillStyle = '#6FB363';
    c.fillRect(0, h * 0.85, w, h * 0.15);
  });
const signTex = () =>
  picture('dt-eatclean', 512, 320, (c, w, h) => {
    c.fillStyle = '#FFFFFF';
    c.fillRect(0, 0, w, h);
    c.fillStyle = GREEN;
    c.font = `112px ${FONTS.title}`;
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText('EAT', w / 2, h * 0.32);
    c.fillText('CLEAN', w / 2, h * 0.72);
  });
const Chair: React.FC = () => {
  const wood = surface('dtChair', planks({ hue: 28, light: 40, sat: 40, n: 2, seed: 15 }), { bumpScale: 0.4 });
  return (
    <group position={[0, 0, SEAT_Z - 0.02]}>
      <mesh position={[0, 0.44, 0]} material={wood} castShadow receiveShadow geometry={geo('dtSeat', () => new THREE.BoxGeometry(0.46, 0.04, 0.42))} />
      {[[-0.2, -0.18], [0.2, -0.18], [-0.2, 0.18], [0.2, 0.18]].map(([x, z]) => (
        <mesh key={`${x}${z}`} position={[x, 0.21, z]} material={wood} castShadow geometry={geo('dtLeg', () => new THREE.BoxGeometry(0.035, 0.42, 0.035))} />
      ))}
      {[-0.2, 0.2].map((x) => (
        <mesh key={x} position={[x, 0.72, -0.2]} material={wood} castShadow geometry={geo('dtBackPost', () => new THREE.BoxGeometry(0.035, 0.56, 0.035))} />
      ))}
      <mesh position={[0, 0.9, -0.2]} material={wood} castShadow geometry={geo('dtBackRail', () => new THREE.BoxGeometry(0.44, 0.12, 0.03))} />
    </group>
  );
};
const Table: React.FC = () => {
  const wood = surface('dtTable', planks({ hue: 26, light: 50, sat: 46, n: 5, seed: 33, gloss: 0.4 }), { bumpScale: 0.4, roughness: 0.55 });
  return (
    <group position={[0, 0, TABLE_Z]}>
      <mesh position={[0, TOP - 0.02, 0]} material={wood} castShadow receiveShadow geometry={geo('dtTop', () => metric(new THREE.BoxGeometry(2.0, 0.04, 0.8), 1))} />
      {[[-0.9, -0.33], [0.9, -0.33], [-0.9, 0.33], [0.9, 0.33]].map(([x, z]) => (
        <mesh key={`${x}${z}`} position={[x, (TOP - 0.04) / 2, z]} material={wood} castShadow geometry={geo('dtTLeg', () => new THREE.BoxGeometry(0.06, TOP - 0.04, 0.06))} />
      ))}
      <Box p={[0, TOP - 0.07, 0]} s={[1.86, 0.06, 0.7]} c="#9C6438" r={0.01} />
      {/* a salt shaker and a little plant */}
      <Cyl p={[-0.62, TOP + 0.04, -0.24]} r={0.02} h={0.08} c="#FFFFFF" o={{ r: 0.3 }} />
      <Cyl p={[-0.8, TOP + 0.05, -0.2]} r={0.05} h={0.1} c="#D9644F" o={{ r: 0.6 }} />
      <mesh position={[-0.8, TOP + 0.16, -0.2]} scale={[1, 0.8, 1]} material={plain('#4E9E4A', { roughness: 0.85 })} castShadow geometry={geo('dtPlant', () => new THREE.IcosahedronGeometry(0.08, 1))} />
    </group>
  );
};
const Set: React.FC<{ f: number }> = () => {
  const wall = surface('dtWall', stucco('#F4E3C3', 33), { bumpScale: 0.25, roughness: 0.9 });
  const floor = surface('dtFloor', planks({ hue: 30, light: 56, sat: 38, n: 8, seed: 71, gloss: 0.3 }), { bumpScale: 0.4, roughness: 0.6 });
  const view = once('dtViewMat', () => new THREE.MeshBasicMaterial({ map: viewTex() }));
  const frame = once('dtSignMat', () => new THREE.MeshStandardMaterial({ map: signTex(), roughness: 0.6 }));
  return (
    <>
      <color attach="background" args={['#F4E3C3']} />
      <hemisphereLight args={['#FFF4E0', '#B88A5A', 1.15]} />
      <directionalLight position={[2.4, 3.6, 2.6]} color="#FFF0D8" intensity={2.2} castShadow shadow-mapSize={[2048, 2048]} shadow-bias={-0.0004} shadow-normalBias={0.03}>
        <orthographicCamera attach="shadow-camera" args={[-3, 3, 3, -3, 0.5, 12]} />
      </directionalLight>
      {/* daylight from the window behind, a soft fill from the front */}
      <pointLight position={[0.9, 1.8, -1.0]} color="#DDEEFF" intensity={3} distance={0} decay={2} />
      <directionalLight position={[-1, 1.6, 4]} color="#FFE8D0" intensity={0.7} />
      <mesh rotation={[-Math.PI / 2, 0, 0]} material={floor} receiveShadow geometry={geo('dtFloorGeo', () => metric(new THREE.PlaneGeometry(8, 6), 1.2))} />
      <group position={[0, 0, -1.3]}>
        <mesh position={[0, 1.8, 0]} material={wall} receiveShadow geometry={geo('dtWallGeo', () => metric(new THREE.PlaneGeometry(8, 3.6), 1.6))} />
        <Box p={[0, 0.06, 0.01]} s={[8, 0.12, 0.03]} c="#D9C29A" r={0.005} />
        <Box p={[0, 1.02, 0.015]} s={[8, 0.04, 0.03]} c="#E6CFA6" r={0.005} />
        {/* the window */}
        <group position={[0.95, 1.85, 0.02]}>
          <Box p={[0, 0, 0]} s={[1.06, 1.22, 0.05]} c="#FFFFFF" r={0.02} />
          <mesh position={[0, 0, 0.03]} material={view} geometry={geo('dtViewGeo', () => new THREE.PlaneGeometry(0.94, 1.1))} />
          <Box p={[0, 0, 0.05]} s={[0.04, 1.1, 0.03]} c="#FFFFFF" r={0.005} />
          <Box p={[0, 0, 0.05]} s={[0.94, 0.04, 0.03]} c="#FFFFFF" r={0.005} />
          <Box p={[0, -0.64, 0.06]} s={[1.14, 0.05, 0.12]} c="#FFFFFF" r={0.01} />
        </group>
        <Halo p={[0.95, 1.85, 0.3]} s={1.6} c="#E8F4FF" i={0.25} id="dtWindowGlow" />
        {/* EAT CLEAN, framed */}
        <group position={[-0.9, 1.75, 0.03]} rotation={[0, 0, 0.05]}>
          <Box p={[0, 0, 0]} s={[0.84, 0.56, 0.04]} c="#341720" r={0.01} />
          <mesh position={[0, 0, 0.022]} material={frame} geometry={geo('dtSignGeo', () => new THREE.PlaneGeometry(0.76, 0.48))} />
        </group>
        {/* a shelf with jars */}
        <Box p={[-0.9, 2.42, 0.1]} s={[0.9, 0.04, 0.2]} c="#B97A4A" r={0.01} />
        {[-1.2, -1.0, -0.78, -0.6].map((x, i) => (
          <Cyl key={x} p={[x, 2.52, 0.1]} r={0.05} h={0.16 + 0.03 * (i % 2)} c={['#F2B544', '#D9644F', '#8FC85A', '#FFFFFF'][i]} o={{ r: 0.3 }} />
        ))}
      </group>
      {/* a pendant lamp over the table */}
      <group position={[0, 2.3, TABLE_Z]}>
        <Cyl p={[0, 0.5, 0]} r={0.006} h={1} c="#341720" />
        <mesh material={plain('#E39A2E', { roughness: 0.4, side: THREE.DoubleSide })} geometry={geo('dtShade', () => new THREE.ConeGeometry(0.22, 0.18, 28, 1, true))} />
        <mesh position={[0, -0.06, 0]} material={plain('#FFF0D0', { emissive: '#FFD9A0', emissiveIntensity: 2.5 })} geometry={geo('dtBulb', () => new THREE.SphereGeometry(0.05, 12, 8))} />
      </group>
      <pointLight position={[0, 2.15, TABLE_Z]} color="#FFD9A0" intensity={3} distance={0} decay={2} />
      <Chair />
      <Table />
    </>
  );
};

export const diet: ClipDef<Props> = {
  id: 'joke-diet-3d',
  set: 'custom',
  Set,
  envAt: [0, 1.3, 1.6],
  remap: makeRemap(),
  character: 'blender',
  camera: camDef(
    {
      az: [[0, 6], [BUZZ, 3], [FLING, -6], [SLIDE, 4], [AHH, 0], [165, -3]],
      y: [[0, 1.45], [BUZZ, 1.4], [FLING, 1.4], [AHH, 1.35], [165, 1.4]],
      dist: [[0, 3.3], [30, 2.8], [BUZZ, 2.7], [PERK + 4, 3.0], [FLING, 3.5], [SLIDE, 3.4], [CATCH, 3.0], [AHH, 2.7], [CARD, 3.6], [165, 3.9]],
      ty: [[0, 1.0], [BUZZ, 0.98], [FLING, 0.95], [SLIDE, 0.95], [AHH, 1.1], [CARD, 1.1], [165, 1.15]],
      tz: [[0, -0.1], [165, -0.1]],
      tx: [[0, 0], [BUZZ, 0.12], [FLING, -0.3], [SLIDE, 0.15], [CATCH, -0.1], [AHH, -0.1], [165, 0]],
      fov: [[0, 40], [165, 40]],
    },
    [[BUZZ, 0.2], [FLING, 0.45], [AHH, 0.3]],
    [FLING],
  ),
  state: ({ t, f }: Shot) => ({ body: jake(t), props: { f } }),
  Props: DietProps,
  words: [
    { f: BUZZ, text: 'BZZT', x: 860, y: 1500, size: 96, rot: 8, color: '#7CF0A9', dur: 16 },
    { f: FLING + 1, text: 'YEET!', x: 300, y: 1000, size: 140, rot: -10, color: GREEN, dur: 18 },
    { f: AHH, text: 'AHHH', x: 780, y: 1150, size: 140, rot: -6, color: '#F2B544', dur: 24 },
  ],
  shorts: true,
  cardLift: 0.1,
  card: { kind: 'ribbon', title: 'BALANCED DIET', start: CARD, pts: '1', unit: 'BEER', caption: 'THE FELLAS CALLED', color: ORANGE, dark: '#A8661A', light: '#FFF0D2' },
  fx: fxHits([[FLING, 0.4], [AHH, 0.3]], { bloom: 0.8 }),
};

