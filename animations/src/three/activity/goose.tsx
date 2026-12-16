import React from 'react';
import * as THREE from 'three';
import { RigView } from '../blender/rig';
import { E, Key, clamp, keys, lerp, rng, seg } from '../kit/math';
import { ArmPose, blendArm, v } from '../kit/moves';
import { faceTimeline, makeRemap } from '../kit/rig';
import { CastView, ClipDef, Shot } from '../kit/stage';
import { Confetti, camDef, fxHits } from '../jokes/kit';
import { Puff, Puffs, geo, plain } from '../jokes/look';
import { OnHead } from '../jokes/wear';
import { Clouds, Hills, ParkTree, SunnyDay, clouds, grassMat } from './park';
import { makeRunner } from './runner';

// run-5-3d · Goose Chase. A sunny park path along a pond. He jogs along,
// whistling, and a goose waddles up behind him: HONK! (22). He glances back,
// then it charges, HONK HONK! (32) and he bolts, AAAAH!, arms flailing over his
// head, the goose flapping and honking at his heels (46, 58, 70). He skids to a
// stop (80), looks up as the goose hops (86) and lands on his head, PLOP. (95),
// squashing him. He shrugs and gives a thumbs-up with the goose sitting smug on
// top. Card 104. Same beats, words and footsteps as the cartoon run-5.

const HONK1 = 22;
const PANIC = 32;
const SKID = 80;
const HOP = 86;
const LAND = 95;
const CARD = 104;
const HONKS = [HONK1, PANIC, 46, 58, 70];

const BLUE = '#5C7CF0';
const BLUE_D = '#3550B8';

const FALLS = [8.5, 17.0, 25.5, 33.8, 37.4, 40.4, 43.4, 46.4, 49.4, 52.4, 55.4, 58.4, 61.4, 64.4, 67.4, 70.4, 73.4, 76.4, 82.0];
const SPEED: Key[] = [[0, 0.07], [30, 0.07], [35, 0.31, E.in], [76, 0.32], [84, 0.1, E.out], [94, 0, E.out]];
const GAP: Key[] = [[0, 9], [10, 7.5], [HONK1, 3.8], [PANIC, 2.3], [38, 2.05], [SKID, 1.9], [HOP, 1.85]];
const Z0 = -6.0;

const face = faceTimeline(
  [[0, 'kiss'], [HONK1 + 1, 'wow'], [PANIC - 1, 'panic'], [SKID - 1, 'wow'], [HOP + 1, 'wow'], [LAND - 1, 'wince'], [104, 'grin'], [118, 'cocky']],
  { blinks: [12, 64, 112, 126] },
);

/** palms up, a little "what can you do" */
const SHRUG: ArmPose = { at: [0.52, 0.22, 0.26], axis: [0.3, 0, 1], pole: [1, -0.6, -0.4], shape: 'open', palm: [0, 1, 0.2] };
/** fist out front, thumb up */
const THUMB: ArmPose = { at: [0.24, 0.48, 0.42], axis: [0, 1, 0], pole: [1, -0.6, 0], shape: 'fist' };
/** hands thrown up over his head, flapping */
const flail = (t: number, ph: number): ArmPose => ({
  at: [0.42 + 0.08 * Math.sin(t * 0.9 + ph), 1.0 + 0.12 * Math.sin(t * 1.25 + ph), 0.16],
  axis: [0, 1, 0.1],
  pole: [1, -0.2, -0.4],
  shape: 'open',
  palm: [0, 0.3, 1],
});

const runner = makeRunner({
  falls: FALLS,
  speed: SPEED,
  from: [0, Z0],
  skid: SKID,
  squash: LAND - 1,
  up: LAND + 3,
  end: { L: SHRUG, R: SHRUG },
  face,
  hook: (t, p) => {
    // a glance back over his right shoulder at the honk
    const back = E.inOut(seg(t, HONK1, HONK1 + 3)) * (1 - E.inOut(seg(t, PANIC - 2, PANIC + 1)));
    if (back > 0.001) {
      p.head = [lerp(p.head[0], 0.05, back), p.head[1] - 1.15 * back, p.head[2] - 0.08 * back];
      p.torso = [p.torso[0], p.torso[1] - 0.3 * back, p.torso[2]];
      p.face.gaze = [lerp(p.face.gaze[0], -0.5, back), p.face.gaze[1]];
    }
    // the panic sprint: arms flailing over his head
    const kp = E.out(seg(t, PANIC, PANIC + 3)) * (1 - E.inOut(seg(t, SKID - 3, SKID + 1)));
    if (kp > 0.001) {
      p.armL = blendArm(p.armL, flail(t, 0), kp);
      p.armR = blendArm(p.armR, flail(t, 2.4), kp);
      p.shrug = lerp(p.shrug, 0.4, kp);
      p.head = [p.head[0] - 0.08 * kp, p.head[1] + 0.12 * Math.sin(t * 0.7) * kp, p.head[2]];
    }
    // he looks up at the goose coming down on him
    const up = E.inOut(seg(t, HOP, HOP + 3)) * (1 - E.inOut(seg(t, LAND - 1, LAND + 2)));
    if (up > 0.001) {
      p.head = [lerp(p.head[0], -0.5, up), lerp(p.head[1], -0.15, up), p.head[2]];
      p.face.gaze = [lerp(p.face.gaze[0], -0.05, up), lerp(p.face.gaze[1], 0.45, up)];
    }
    // eyes rolled up at the goose on his head after the landing
    const top = seg(t, LAND, LAND + 2) * (1 - seg(t, 103, 106));
    if (top > 0.001) p.face.gaze = [p.face.gaze[0], lerp(p.face.gaze[1], 0.4, top)];
    // and a thumbs-up with his right hand
    const kt = clamp(E.back(seg(t, 106, 111)), 0, 1.08);
    if (kt > 0.001) p.armR = blendArm(p.armR, THUMB, kt);
    return p;
  },
});
const { zAt, run } = runner;
const STOP_Z = zAt(98);

// ---------------------------------------------------------------- the goose
const GX = 0.5;
const GS = 1.9;
const TOP_Y = 0.1;
const TOP_S = 1.05;
const honkAt = (f: number) => Math.max(0, ...HONKS.map((h) => Math.sin(Math.PI * seg(f, h - 1, h + 8))));
/** on the ground, behind him by the gap */
const gooseGround = (f: number) => v(GX, 0, zAt(Math.min(f, HOP)) - keys(GAP, Math.min(f, HOP)));
const footY = (f: number) => (f < PANIC - 2 ? 0.02 * Math.abs(Math.sin(f * 0.45)) : 0.05 * Math.abs(Math.sin(f * 0.62)));

const Goose: React.FC<{ f: number; sit?: boolean; flap: number; lunge: number }> = ({ f, sit = false, flap, lunge }) => {
  const white = plain('#FBFAF6', { roughness: 0.7 });
  const grey = plain('#E1DDD6', { roughness: 0.75 });
  const orange = plain('#F59A2C', { roughness: 0.45 });
  const ink = plain('#17151C', { roughness: 0.3 });
  const honk = honkAt(f);
  const run = !sit && f > PANIC - 2 && f < HOP;
  const stride = run ? Math.sin(f * 0.62) : f < PANIC ? 0.6 * Math.sin(f * 0.45) : 0;
  const neckBase = v(0, sit ? 0.2 : 0.3, 0.14);
  const head = v(0, (sit ? 0.42 : 0.56) - 0.08 * lunge, 0.2 + 0.14 * lunge);
  const mid = neckBase.clone().lerp(head, 0.5);
  const len = neckBase.distanceTo(head);
  const nq = new THREE.Quaternion().setFromUnitVectors(v(0, 1, 0), head.clone().sub(neckBase).normalize());
  const leg = (s: number) => {
    const sw = s * stride;
    return (
      <group key={s} position={[s * 0.06, 0.15, 0.0]} rotation={[0.55 * sw, 0, 0]}>
        <mesh position={[0, -0.07, 0]} material={orange} castShadow geometry={geo('gs-leg', () => new THREE.CylinderGeometry(0.014, 0.012, 0.15, 8))} />
        <mesh position={[0, -0.145, 0.04]} material={orange} castShadow geometry={geo('gs-foot', () => new THREE.ConeGeometry(0.06, 0.1, 3))} rotation={[Math.PI / 2, 0, 0]} scale={[1, 1, 0.18]} />
      </group>
    );
  };
  return (
    <group>
      {!sit && leg(-1)}
      {!sit && leg(1)}
      <group position={[0, sit ? 0.11 : 0.22, 0]} rotation={[run ? 0.18 : 0.05, 0, 0]}>
        <mesh material={white} castShadow geometry={geo('gs-body', () => new THREE.SphereGeometry(0.16, 28, 20))} scale={[0.85, 0.72, 1.25]} />
        <mesh position={[0, 0.05, -0.2]} rotation={[-2.0, 0, 0]} material={white} castShadow geometry={geo('gs-tail', () => new THREE.ConeGeometry(0.06, 0.14, 12))} />
        {/* wings: folded flat against its sides, swung up and out when it charges */}
        {[-1, 1].map((s) => (
          <group key={s} position={[s * 0.11, 0.05, 0.05]} rotation={[0, 0, s * 1.5 * flap * (0.65 + 0.35 * Math.sin(f * 1.4))]}>
            <mesh position={[s * 0.015, 0, -0.08]} rotation={[0.15, 0, 0]} material={grey} castShadow geometry={geo('gs-wing', () => new THREE.SphereGeometry(0.13, 18, 10))} scale={[0.2, 0.45, 1.6]} />
          </group>
        ))}
      </group>
      {/* the neck and the angry head */}
      <mesh position={mid} quaternion={nq} material={white} castShadow geometry={geo('gs-neck', () => new THREE.CapsuleGeometry(0.042, 1, 6, 14))} scale={[1, len, 1]} />
      <group position={head} rotation={[-0.15 + 0.3 * lunge, 0, 0]}>
        <mesh material={white} castShadow geometry={geo('gs-head', () => new THREE.SphereGeometry(0.068, 22, 16))} scale={[0.9, 0.95, 1.1]} />
        {[-1, 1].map((s) => (
          <group key={s} position={[s * 0.046, 0.022, 0.035]}>
            <mesh material={ink} geometry={geo('gs-eye', () => new THREE.SphereGeometry(0.014, 12, 10))} />
            <mesh position={[s * 0.004, 0.005, 0.011]} material={plain('#FFFFFF', { roughness: 0.2 })} geometry={geo('gs-glint', () => new THREE.SphereGeometry(0.004, 6, 5))} />
            {/* a cross brow */}
            <mesh position={[-s * 0.004, 0.022, 0.01]} rotation={[0, 0, s * 0.55]} material={ink} geometry={geo('gs-brow', () => new THREE.BoxGeometry(0.036, 0.008, 0.01))} />
          </group>
        ))}
        {/* the beak: upper and lower halves, the lower one drops on a honk */}
        <group position={[0, -0.008, 0.06]}>
          <mesh position={[0, 0.006, 0.04]} rotation={[Math.PI / 2 - 0.12, 0, 0]} material={orange} geometry={geo('gs-beakU', () => new THREE.ConeGeometry(0.03, 0.09, 12))} scale={[1, 1, 0.55]} />
          <group rotation={[0.55 * honk, 0, 0]}>
            <mesh position={[0, -0.008, 0.035]} rotation={[Math.PI / 2 + 0.1, 0, 0]} material={orange} geometry={geo('gs-beakL', () => new THREE.ConeGeometry(0.024, 0.075, 12))} scale={[1, 1, 0.45]} />
          </group>
          {honk > 0.15 && <mesh position={[0, -0.004, 0.01]} material={plain('#7A2340', { roughness: 0.6 })} geometry={geo('gs-mouth', () => new THREE.SphereGeometry(0.02, 10, 8))} scale={[1, 0.6, 1]} />}
        </group>
      </group>
    </group>
  );
};

/** where the goose is and how it's posed on every frame up to the landing */
const GooseRun: React.FC<{ f: number; head?: { pos: THREE.Vector3; q: THREE.Quaternion } }> = ({ f, head }) => {
  const flap = f < HONK1 ? 0 : f < PANIC ? 0.4 * seg(f, HONK1, PANIC) : f < HOP ? 0.75 + 0.25 * Math.sin(f * 0.5) : 1;
  const lunge = Math.max(honkAt(f), f > PANIC && f < SKID ? 0.4 : 0);
  if (f < HOP) {
    const p = gooseGround(f);
    return (
      <group position={[p.x, footY(f), p.z]} scale={GS}>
        <Goose f={f} flap={flap} lunge={lunge} />
      </group>
    );
  }
  // the hop: up off the path and down onto his head
  const a = gooseGround(HOP);
  const top = head ? head.pos.clone().add(v(0, TOP_Y, -0.01).applyQuaternion(head.q)) : v(0, 1.95, STOP_Z);
  const u = E.inOut(seg(f, HOP, LAND));
  const p = a.clone().lerp(top, u);
  p.y += 1.1 * Math.sin(Math.PI * u);
  return (
    <group position={p} rotation={[-0.4 * Math.sin(Math.PI * u), 0, 0]} scale={lerp(GS, TOP_S, u)}>
      <Goose f={f} flap={1} lunge={0} />
    </group>
  );
};

/** the goose sitting on his head, settling in, smug */
const GooseOnTop: React.FC<{ f: number }> = ({ f }) => {
  const land = seg(f, LAND, LAND + 6);
  const sq = 1 - 0.25 * Math.sin(Math.PI * land);
  const settle = seg(f, LAND + 2, LAND + 10);
  return (
    <group position={[0, TOP_Y, -0.01]} rotation={[0, 0.35 * E.inOut(seg(f, 108, 116)), 0]} scale={[TOP_S / sq, TOP_S * sq, TOP_S / sq]}>
      <Goose f={f + 200} sit flap={1 - settle} lunge={0} />
    </group>
  );
};

// ---------------------------------------------------------------- puffs
const DUST: Puff[] = (() => {
  const out: Puff[] = [];
  FALLS.forEach((f0, i) => {
    if (f0 < PANIC || f0 > SKID) return;
    const g = run(f0).ground;
    out.push({ at: v(g.x + (i % 2 ? -0.1 : 0.1), 0.04, g.z + 0.1), f0, dir: v(0, 0.3, -0.9), life: 20, size: 0.08, grow: 2.4, alpha: 0.4, n: 3, rise: 0.06, seed: 30 + i });
  });
  for (let f0 = SKID; f0 <= SKID + 10; f0 += 1.5) {
    const z = run(f0).ground.z;
    const fade = 1 - seg(f0, SKID + 2, SKID + 10);
    out.push({ at: v(0.16, 0.06, z + 0.4), f0, dir: v(0.5, 0.35, -0.9), life: 30, size: 0.22, grow: 2.2, alpha: 0.3 * fade + 0.05, n: 5, rise: 0.15, seed: Math.round(f0 * 3) });
    out.push({ at: v(-0.15, 0.06, z - 0.2), f0: f0 + 0.7, dir: v(-0.5, 0.3, -0.8), life: 26, size: 0.18, grow: 2.0, alpha: 0.25 * fade + 0.04, n: 4, rise: 0.12, seed: Math.round(f0 * 7) });
  }
  return out;
})();
/** feathers off the goose as it honks and flaps */
const FEATHERS: Puff[] = [46, 58, 70, HOP + 1].map((f0, i) => {
  const g = gooseGround(f0);
  return { at: v(g.x, 0.8, g.z), f0, dir: v(0.3, 0.6, -0.4), life: 34, size: 0.035, grow: 0.5, alpha: 0.95, n: 4, rise: -0.15, seed: 80 + i };
});

type Props = { f: number };
const GooseProps: React.FC<{ shot: Shot; props: Props; rig?: RigView; cast?: CastView[] }> = ({ props: { f }, rig }) => {
  const head = rig?.head;
  const landing: Puff[] = head
    ? [{ at: head.pos.clone().add(v(0, 0.25, 0)), f0: LAND, dir: v(0, 0.8, 0), life: 30, size: 0.04, grow: 0.5, alpha: 0.95, n: 10, rise: -0.2, seed: 91 }]
    : [];
  return (
    <>
      {f < LAND ? <GooseRun f={f} head={head} /> : (
        <OnHead head={head}>
          <GooseOnTop f={f} />
        </OnHead>
      )}
      <Puffs f={f} puffs={DUST} tint={[0.92, 0.84, 0.7]} />
      <Puffs f={f} puffs={FEATHERS} tint={[1, 1, 1]} />
      {f >= LAND && <Puffs f={f} puffs={landing} tint={[1, 1, 1]} />}
      {f >= CARD - 2 && <Confetti f={f} f0={CARD - 2} at={[0, 3.4, STOP_Z - 0.4]} n={80} spread={2.2} up={1.2} seed={7} />}
    </>
  );
};

// ---------------------------------------------------------------- the park and the pond
const POND = { x: -6.6, z: -5, rx: 3.6, rz: 9 };
const CLOUDS = clouds(21, 8, -40, 30);
const TREES = (() => {
  const r = rng(11);
  const out: { p: [number, number, number]; s: number; c: string; pine: boolean }[] = [];
  for (let z = -30; z < 16; z += 2.6 + r() * 2) {
    for (const side of [-1, 1]) {
      if (r() < 0.3) continue;
      const x = side < 0 ? -(11.5 + r() * 5) : 7 + r() * 5;
      out.push({ p: [x, 0, z + r()], s: 1.1 + r() * 0.8, c: ['#4A9A4E', '#3F8E45', '#57A452'][Math.floor(r() * 3)], pine: r() < 0.25 });
    }
  }
  return out;
})();
const PADS = (() => {
  const r = rng(3);
  return Array.from({ length: 16 }, () => {
    const a = r() * Math.PI * 2;
    const d = 0.35 + r() * 0.55;
    return { x: POND.x + Math.cos(a) * POND.rx * d, z: POND.z + Math.sin(a) * POND.rz * d, s: 0.25 + r() * 0.2, rot: r() * 6, flower: r() < 0.3 };
  });
})();
const REEDS = (() => {
  const r = rng(5);
  const out: { x: number; z: number; h: number }[] = [];
  for (let i = 0; i < 34; i++) {
    const a = r() * Math.PI * 2;
    out.push({ x: POND.x + Math.cos(a) * (POND.rx + 0.1 + r() * 0.3), z: POND.z + Math.sin(a) * (POND.rz + 0.1 + r() * 0.4), h: 0.5 + r() * 0.5 });
  }
  return out;
})();
const HILLS: [number, number, number, number, string][] = [[-18, -44, 16, 4, '#7DB868'], [6, -46, 18, 5, '#6FAE5E'], [26, -40, 13, 3.4, '#86BF6E']];

const Pond: React.FC<{ f: number }> = ({ f }) => (
  <group>
    <mesh rotation={[-Math.PI / 2, 0, 0]} position={[POND.x, 0.004, POND.z]} scale={[POND.rx + 0.45, POND.rz + 0.55, 1]} material={plain('#C9B48A', { roughness: 1 })} receiveShadow geometry={geo('gs-shore', () => new THREE.CircleGeometry(1, 64))} />
    <mesh rotation={[-Math.PI / 2, 0, 0]} position={[POND.x, 0.012, POND.z]} scale={[POND.rx, POND.rz, 1]} material={plain('#3E9AD2', { roughness: 0.08, metalness: 0.2 })} receiveShadow geometry={geo('gs-water', () => new THREE.CircleGeometry(1, 64))} />
    <mesh rotation={[-Math.PI / 2, 0, 0]} position={[POND.x - 0.4, 0.016, POND.z - 1]} scale={[POND.rx * 0.55, POND.rz * 0.5, 1]} material={plain('#7CC6F2', { roughness: 0.05, metalness: 0.1, transparent: true, opacity: 0.55 })} geometry={geo('gs-water', () => new THREE.CircleGeometry(1, 64))} />
    {PADS.map((p, i) => (
      <group key={i} position={[p.x, 0.022 + 0.004 * Math.sin(f * 0.1 + i), p.z]} rotation={[0, p.rot, 0]}>
        <mesh scale={[p.s, 1, p.s]} material={plain('#5DBF6E', { roughness: 0.6 })} geometry={geo('gs-pad', () => new THREE.CylinderGeometry(1, 1, 0.012, 24, 1, false, 0.3, Math.PI * 2 - 0.3))} />
        {p.flower && <mesh position={[0.05, 0.03, 0.02]} material={plain('#F7B6CF', { roughness: 0.5 })} geometry={geo('gs-lily', () => new THREE.SphereGeometry(0.06, 12, 8))} scale={[1, 0.6, 1]} />}
      </group>
    ))}
    {REEDS.map((r, i) => (
      <group key={i} position={[r.x, 0, r.z]} rotation={[0.08 * Math.sin(f * 0.05 + i), 0, 0.08 * Math.cos(f * 0.04 + i)]}>
        <mesh position={[0, r.h / 2, 0]} material={plain('#5E8F3E', { roughness: 0.8 })} geometry={geo('gs-reed', () => new THREE.CylinderGeometry(0.008, 0.012, 1, 5))} scale={[1, r.h, 1]} />
        {i % 3 === 0 && <mesh position={[0, r.h - 0.04, 0]} material={plain('#7A4E2C', { roughness: 0.9 })} geometry={geo('gs-cattail', () => new THREE.CapsuleGeometry(0.022, 0.1, 4, 8))} />}
      </group>
    ))}
  </group>
);

const Bench: React.FC<{ p: [number, number, number]; rot: number }> = ({ p, rot }) => {
  const wood = plain('#A8693C', { roughness: 0.8 });
  const iron = plain('#2C2C34', { roughness: 0.5, metalness: 0.5 });
  return (
    <group position={p} rotation={[0, rot, 0]}>
      {[0, 1, 2].map((i) => (
        <mesh key={i} position={[0, 0.45, -0.12 + i * 0.12]} material={wood} castShadow geometry={geo('gs-slat', () => new THREE.BoxGeometry(1.5, 0.04, 0.1))} />
      ))}
      {[0, 1].map((i) => (
        <mesh key={i} position={[0, 0.62 + i * 0.13, -0.22]} rotation={[-0.2, 0, 0]} material={wood} castShadow geometry={geo('gs-slat', () => new THREE.BoxGeometry(1.5, 0.04, 0.1))} />
      ))}
      {[-0.65, 0.65].map((x) => (
        <mesh key={x} position={[x, 0.3, 0]} material={iron} castShadow geometry={geo('gs-benchLeg', () => new THREE.BoxGeometry(0.06, 0.6, 0.5))} />
      ))}
    </group>
  );
};

const Set: React.FC<{ f: number }> = ({ f }) => (
  <>
    <SunnyDay span={15} sun={[6, 10, 6]} sunI={2.9} fog={['#CFE8F6', 24, 64]} />
    <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.01, -10]} material={grassMat(26, 'gs-grass', '#62AE55')} receiveShadow geometry={geo('gs-ground', () => new THREE.PlaneGeometry(90, 90))} />
    {/* the gravel path */}
    <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.0, -4]} material={plain('#D9C39B', { roughness: 0.95 })} receiveShadow geometry={geo('gs-path', () => new THREE.PlaneGeometry(2.4, 56))} />
    {[-1.25, 1.25].map((x) => (
      <mesh key={x} rotation={[-Math.PI / 2, 0, 0]} position={[x, 0.003, -4]} material={plain('#B9A27A', { roughness: 1 })} receiveShadow geometry={geo('gs-pathEdge', () => new THREE.PlaneGeometry(0.12, 56))} />
    ))}
    <Pond f={f} />
    <Bench p={[2.6, 0, -2]} rot={-Math.PI / 2} />
    <Bench p={[2.6, 0, 9]} rot={-Math.PI / 2} />
    <Hills hills={HILLS} />
    <Clouds f={f} list={CLOUDS} />
    {TREES.map((tr, i) => (
      <ParkTree key={i} p={tr.p} s={tr.s} c={tr.c} pine={tr.pine} />
    ))}
  </>
);

/** aim between him and the goose behind him, then at him once it's on his head */
const TZ: [number, number][] = [0, 10, 20, 26, 32, 40, 50, 60, 70, 80, 86, 92, 98, 135].map((f) => [f, zAt(f) - (f < HOP ? 0.95 : 0.95 * (1 - seg(f, HOP, LAND + 4)))]);

export const goose: ClipDef<Props> = {
  id: 'run-5-3d',
  set: 'custom',
  Set,
  envAt: [0, 1.4, 2],
  remap: makeRemap(),
  character: 'blender',
  camera: camDef(
    {
      az: [[0, 16], [HONK1, 12], [PANIC, 14], [56, 14], [SKID, 16], [LAND, 18], [135, 22]],
      y: [[0, 1.55], [PANIC, 1.6], [SKID, 1.55], [LAND, 1.7], [135, 1.8]],
      dist: [[0, 4.8], [HONK1, 5.0], [PANIC, 6.5], [70, 6.7], [SKID, 5.6], [HOP + 2, 5.2], [LAND + 6, 4.4], [135, 4.7]],
      ty: [[0, 1.0], [PANIC, 1.05], [SKID, 1.05], [HOP + 2, 1.35], [LAND + 4, 1.45], [135, 1.45]],
      tx: [[0, 0.1], [HONK1, 0.15], [PANIC, 0.25], [SKID, 0.25], [LAND, -0.05], [135, -0.05]],
      tz: TZ,
      fov: [[0, 38], [135, 38]],
    },
    [[PANIC, 0.3], [LAND, 0.35]],
    [PANIC, LAND],
  ),
  state: (shot: Shot) => ({ body: runner.body(shot), props: { f: shot.f } }),
  Props: GooseProps as React.FC<{ shot: Shot; props: Props; rig?: RigView; cast?: CastView[] }>,
  words: [
    { f: HONK1, text: 'HONK!', x: 780, y: 900, size: 150, rot: 8, dur: 14 },
    { f: PANIC, text: 'HONK HONK!', x: 800, y: 640, size: 124, rot: -8, dur: 22 },
    { f: PANIC + 2, text: 'AAAAH!', x: 290, y: 1050, size: 146, rot: -12, color: '#FFD064', dur: 28 },
    { f: 58, text: 'HONK!', x: 800, y: 1080, size: 110, rot: 10, dur: 12 },
    { f: LAND, text: 'PLOP.', x: 290, y: 760, size: 120, rot: -8, dur: 18 },
  ],
  shorts: true,
  cardLift: 0.12,
  card: { kind: 'ribbon', title: 'GOOSE CHASE', start: CARD, color: BLUE, dark: BLUE_D, pts: '+1.5' },
  fx: fxHits([[PANIC, 0.3], [LAND, 0.35]], { bloom: 0.6 }),
};
