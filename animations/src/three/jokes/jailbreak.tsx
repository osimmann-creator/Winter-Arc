import React from 'react';
import * as THREE from 'three';
import { RigView } from '../blender/rig';
import { Barbell } from '../kit/Barbell';
import { E, rng, seg } from '../kit/math';
import { ArmPose, armTrack, blendArm, v } from '../kit/moves';
import { BodySpec, faceTimeline, makeRemap } from '../kit/rig';
import { CastView, ClipDef, Shot } from '../kit/stage';
import { ARM, Box, Cyl, Sign, bodyOf, camDef, fxHits, reach, stance, swingArms, walk } from './kit';
import { FONTS, Halo, geo, metric, neonTex, once, picture, plain, stucco, surface } from './look';

// joke-jailbreak-3d · Jailbreak. The gym: NO DAYS OFF on a banner, GYM in big
// letters on the wall, the rack loaded. WHAM (9): the back door bangs open on
// a slab of daylight. In comes Jake, hunched and hauling, his wrist cuffed to a
// chain, the chain to a whole cast-iron radiator that scrapes along the rubber
// floor behind him throwing sparks (SCRRRAPE, 12-86). He makes it to the rack,
// turns round, flexes (92), the radiator still on his wrist. Card 120.

const WHAM = 9;
const T0 = 12;
const T1 = 86;
const TURN = 88;
const FLEX = 92;
const HOP = 106;
const CARD = 120;

const ORANGE = '#E39A2E';
const WALL_Z = -1.1;
const DOOR_X = -1.3;
const FROM: [number, number] = [-1.42, -1.75];
const TO: [number, number] = [0.32, 0.42];
const CHAIN = 0.95;
const WALK = { t0: T0, t1: T1, from: FROM, to: TO, step: 10, width: 0.14 };
const PATH = (() => {
  const dx = TO[0] - FROM[0];
  const dz = TO[1] - FROM[1];
  const len = Math.hypot(dx, dz);
  return { len, dir: { x: dx / len, z: dz / len }, yaw: Math.atan2(dx, dz) };
})();

// ---------------------------------------------------------------- Jake and the radiator
/** how far along the path his pelvis is (m) */
const along = (t: number) => {
  const w = walk(t, WALK);
  return Math.hypot(w.pelvis.x - FROM[0], w.pelvis.z - FROM[1]);
};
/** the radiator's centre on the floor and its yaw: dragged along the path a chain's length behind him */
const radiatorAt = (t: number) => {
  const d = Math.max(0, along(Math.min(t, T1)) - CHAIN);
  const r = rng(Math.floor(t / 3) + 7);
  const jud = t >= T0 && t < T1 ? 1 : 0;
  return {
    pos: v(FROM[0] + PATH.dir.x * d + jud * (r() - 0.5) * 0.02, 0, FROM[1] + PATH.dir.z * d),
    yaw: PATH.yaw + Math.PI / 2 + jud * (r() - 0.5) * 0.1 + (t >= T1 ? 0.04 * Math.exp(-(t - T1) / 4) * Math.sin((t - T1) * 1.5) : 0),
    tilt: jud * (0.12 + (r() - 0.5) * 0.06),
  };
};
const flex: ArmPose = ARM.flex;
const armR = armTrack([[0, ARM.hang], [TURN, ARM.hang], [FLEX, flex, 3], [HOP + 14, ARM.cheer, 4]]);
const face = faceTimeline(
  [[0, 'strain'], [WHAM + 3, 'grit'], [30, 'strain'], [44, 'grit'], [60, 'strain'], [76, 'grit'], [T1, 'breath'], [TURN + 2, 'cocky'], [FLEX, 'grin'], [HOP, 'happy']],
  { blinks: [24, 52, 70, 100, 140] },
);
const jake = (t: number): BodySpec => {
  const fc = face(t);
  const w = walk(t, WALK);
  const sw = swingArms(w.phase, w.speed);
  const haul = t < T1 ? 1 : 1 - E.inOut(seg(t, T1, TURN + 2));
  const turn = E.inOut(seg(t, T1 + 1, TURN + 3));
  const yaw = PATH.yaw * (1 - turn) + 0.15 * turn;
  const hop = 0.1 * Math.sin(Math.PI * seg(t, HOP, HOP + 9));
  const tug = t >= T0 && t < T1 ? 0.012 * Math.sin(Math.PI * 2 * w.phase) : 0;
  const pelvis = w.pelvis.clone().add(v(0, hop - 0.03 * haul + tug, 0));
  fc.gaze = t >= TURN ? [0, 0] : [0, -0.1];
  const feet = t >= T1 ? stance(TO[0], TO[1], yaw, 0.17) : w.feet;
  const b = bodyOf({
    pelvis,
    torso: [0.2 * haul + 0.02 * Math.sin(Math.PI * 2 * w.phase) * haul, yaw - 0.15 * haul, 0.06 * haul],
    armL: blendArm(sw.L, ARM.hang, 1 - w.speed * 0.3),
    armR: t >= TURN ? armR(t) : blendArm(ARM.hang, sw.R, Math.min(1, w.speed * 1.5)),
    feet,
    head: [-0.15 * haul, 0.25 * haul, 0],
    face: fc,
    shrug: 0.12 + 0.1 * haul,
  });
  // his left hand: pulled back and down by the chain
  const rad = radiatorAt(t);
  const pull = rad.pos.clone().add(v(0, 0.45, 0)).sub(pelvis).setY(0).normalize();
  // kept out at his left side (never tucked behind his back, where the arm would vanish from view)
  const side = v(Math.cos(yaw), 0, -Math.sin(yaw));
  const back = pull.clone().sub(side.clone().multiplyScalar(pull.dot(side))); // only the part of the pull that isn't across his body
  const hand = pelvis.clone().add(side.multiplyScalar(0.3)).add(back.multiplyScalar(t >= TURN ? 0.04 : 0.12)).add(v(0, -0.16, 0));
  const k = t < T0 ? 1 : t >= TURN ? 0.85 : 1;
  reach(b, 'L', hand, k, 'fist');
  return b;
};

// ---------------------------------------------------------------- the radiator, chain, sparks
const Radiator: React.FC = () => {
  const iron = plain('#B8BCC6', { roughness: 0.45, metalness: 0.75 });
  return (
    <group>
      {Array.from({ length: 9 }, (_, i) => (
        <mesh key={i} position={[-0.32 + i * 0.08, 0.34, 0]} material={iron} castShadow receiveShadow geometry={geo('jbFin', () => new THREE.CapsuleGeometry(0.03, 0.46, 4, 12))} />
      ))}
      <mesh position={[0, 0.08, 0]} rotation={[0, 0, Math.PI / 2]} material={iron} castShadow geometry={geo('jbPipeLo', () => new THREE.CylinderGeometry(0.025, 0.025, 0.74, 14))} />
      <mesh position={[0, 0.6, 0]} rotation={[0, 0, Math.PI / 2]} material={iron} castShadow geometry={geo('jbPipeHi', () => new THREE.CylinderGeometry(0.025, 0.025, 0.74, 14))} />
      {[-0.34, 0.34].map((x) => (
        <mesh key={x} position={[x, 0.02, 0]} material={plain('#7A7E88', { metalness: 0.7, roughness: 0.4 })} geometry={geo('jbFoot', () => new THREE.BoxGeometry(0.06, 0.04, 0.12))} />
      ))}
      {/* the torn-off pipe stub and its valve */}
      <mesh position={[0.4, 0.6, 0]} rotation={[0, 0, Math.PI / 2]} material={plain('#A06A3A', { metalness: 0.8, roughness: 0.35 })} geometry={geo('jbStub', () => new THREE.CylinderGeometry(0.02, 0.02, 0.1, 12))} />
      <Cyl p={[0.44, 0.65, 0]} r={0.03} h={0.02} c="#D9442E" o={{ r: 0.4 }} />
    </group>
  );
};
const linkGeo = () => geo('jbLink', () => new THREE.TorusGeometry(0.03, 0.009, 8, 16).scale(1.4, 1, 1));
/** links from the cuff to the radiator's pipe, sagging between */
const Chain: React.FC<{ a: THREE.Vector3; b: THREE.Vector3 }> = ({ a, b }) => {
  const steel = plain('#C9CED8', { metalness: 0.9, roughness: 0.25 });
  const n = 18;
  const pts = Array.from({ length: n + 1 }, (_, i) => {
    const k = i / n;
    const p = a.clone().lerp(b, k);
    p.y -= Math.sin(Math.PI * k) * 0.12;
    p.y = Math.max(p.y, 0.012);
    return p;
  });
  return (
    <>
      {pts.slice(0, -1).map((p, i) => {
        const q = pts[i + 1];
        const d = q.clone().sub(p).normalize();
        const m = new THREE.Matrix4().lookAt(new THREE.Vector3(), d, new THREE.Vector3(0, 1, 0));
        const quat = new THREE.Quaternion().setFromRotationMatrix(m).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI / 2));
        if (i % 2) quat.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), Math.PI / 2));
        return <mesh key={i} position={p.clone().lerp(q, 0.5)} quaternion={quat} material={steel} castShadow geometry={linkGeo()} />;
      })}
    </>
  );
};
const SPARKS = (() => {
  const r = rng(91);
  return Array.from({ length: 70 }, (_, i) => ({ t0: T0 + 2 + i * 1.02, side: i % 2 ? 1 : -1, vx: (r() - 0.5) * 1.4, vy: 0.8 + r() * 1.3, vz: (r() - 0.5) * 1.4, c: ['#FFD064', '#FFF3B0', '#F2853A'][i % 3] }));
})();

type Props = { f: number };
const JailProps: React.FC<{ shot: Shot; props: Props; rig?: RigView; cast?: CastView[] }> = ({ props: { f }, rig }) => {
  const rad = radiatorAt(f);
  const cuff = rig?.sockets.L?.pos;
  const pipe = rad.pos.clone().add(new THREE.Vector3(0.38, 0.6, 0).applyAxisAngle(new THREE.Vector3(0, 1, 0), rad.yaw));
  return (
    <>
      <group position={rad.pos} rotation={[0, rad.yaw, 0]}>
        <group rotation={[0, 0, rad.tilt]} position={[-0.36, 0, 0]}>
          <group position={[0.36, 0, 0]}>
            <Radiator />
          </group>
        </group>
      </group>
      {cuff && (
        <>
          <mesh position={cuff.clone().add(v(0, 0.06, 0))} rotation={[Math.PI / 2, 0, 0]} material={plain('#C9CED8', { metalness: 0.9, roughness: 0.25 })} castShadow geometry={geo('jbCuff', () => new THREE.TorusGeometry(0.045, 0.012, 8, 20))} />
          <Chain a={cuff.clone().add(v(0, 0.04, 0))} b={pipe} />
        </>
      )}
      {/* sparks off the scraping feet */}
      {SPARKS.map((s, i) => {
        const a = (f - s.t0) / 30;
        if (a < 0 || a > 0.5) return null;
        const at = radiatorAt(s.t0);
        const base = at.pos.clone().add(new THREE.Vector3(s.side * 0.34 - 0.1, 0.02, 0).applyAxisAngle(new THREE.Vector3(0, 1, 0), at.yaw));
        const p = base.add(v(s.vx * a, s.vy * a - 4.9 * a * a, s.vz * a));
        if (p.y < 0) return null;
        return (
          <mesh key={i} position={p} scale={0.012 * (1 - a * 1.6)} material={plain(s.c, { emissive: s.c, emissiveIntensity: 3 })} geometry={geo('jbSpark', () => new THREE.SphereGeometry(1, 6, 4))} />
        );
      })}
      {f >= T0 && f < T1 && <Halo p={radiatorAt(f).pos.clone().add(v(0, 0.05, 0))} s={0.45 + 0.15 * Math.sin(f * 2.3)} c="#FFB04A" i={0.6} id="jbScrape" />}
      {/* the shine on the flex */}
      {f >= FLEX + 4 && f < FLEX + 16 && rig?.sockets.R && (
        <Halo p={rig.sockets.R.pos.clone().add(v(0, 0.05, 0.05))} s={0.5 * E.back(seg(f, FLEX + 4, FLEX + 8)) * (1 - seg(f, FLEX + 10, FLEX + 16))} c="#FFF3B0" i={1.4} id="jbShine" />
      )}
      {rig?.head && f >= T0 + 6 && (
        <group position={[rig.head.pos.x, rig.head.pos.y + 0.42, rig.head.pos.z + 0.05]} scale={E.back(seg(f, T0 + 6, T0 + 12))}>
          <Sign w={0.44} h={0.15} text="JAKE" bg={ORANGE} fg="#FFFFFF" depth={0.03} glow={0.2} radius={40} />
        </group>
      )}
    </>
  );
};

// ---------------------------------------------------------------- the gym
const rubberTex = () =>
  picture('jb-rubber', 512, 512, (c, w, h, r) => {
    c.fillStyle = '#26232C';
    c.fillRect(0, 0, w, h);
    for (let i = 0; i < 6000; i++) {
      c.fillStyle = r() < 0.5 ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.2)';
      c.fillRect(r() * w, r() * h, 2, 2);
    }
    c.strokeStyle = 'rgba(0,0,0,0.5)';
    c.lineWidth = 4;
    c.strokeRect(0, 0, w, h);
  }, 4);
const gymTex = () =>
  picture('jb-gym', 1024, 400, (c, w, h) => {
    c.clearRect(0, 0, w, h);
    c.font = `330px ${FONTS.title}`;
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.lineWidth = 22;
    c.strokeStyle = '#341720';
    c.strokeText('GYM', w / 2, h * 0.56);
    c.fillStyle = '#FFFFFF';
    c.fillText('GYM', w / 2, h * 0.56);
  });
const DOOR_W = 0.9;
const Door: React.FC<{ f: number }> = ({ f }) => {
  const open = E.out(seg(f, WHAM - 1, WHAM + 5));
  const bang = f >= WHAM + 5 ? 0.12 * Math.exp(-(f - WHAM - 5) / 4) * Math.sin((f - WHAM - 5) * 1.6) : 0;
  const a = -(1.75 * open) + bang;
  return (
    <group position={[DOOR_X - DOOR_W / 2, 0, WALL_Z]}>
      <group rotation={[0, a, 0]}>
        <Box p={[DOOR_W / 2, 1.05, 0.02]} s={[DOOR_W - 0.02, 2.08, 0.05]} c="#5C6A7A" r={0.01} o={{ r: 0.4, m: 0.5 }} />
        <Box p={[DOOR_W - 0.12, 1.0, 0.06]} s={[0.05, 0.22, 0.04]} c="#C9CED8" r={0.01} o={{ m: 0.9, r: 0.25 }} />
        <Box p={[DOOR_W / 2, 1.05, 0.047]} s={[DOOR_W - 0.08, 0.04, 0.01]} c="#4A5666" r={0.005} />
      </group>
    </group>
  );
};
const Set: React.FC<{ f: number }> = ({ f }) => {
  const wall = surface('jbWall', stucco('#3A3F4E', 61), { bumpScale: 0.35, roughness: 0.9 });
  const rubber = once('jbRubber', () => {
    const t = rubberTex();
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(8, 6);
    return new THREE.MeshStandardMaterial({ map: t, roughness: 0.92 });
  });
  const gym = once('jbGymMat', () => new THREE.MeshStandardMaterial({ map: gymTex(), transparent: true, roughness: 0.6 }));
  const banner = once('jbBanner', () => new THREE.MeshBasicMaterial({ map: neonTex('NO DAYS OFF', '#FFD064', { w: 1024, h: 220, font: 'title' }), color: new THREE.Color(2.2, 2.0, 1.6), transparent: true, depthWrite: false }));
  const day = E.out(seg(f, WHAM - 1, WHAM + 6));
  return (
    <>
      <color attach="background" args={['#1A1820']} />
      <hemisphereLight args={['#B8C4E0', '#2A2430', 1.0]} />
      <directionalLight position={[1.5, 3.4, 3.2]} color="#FFF0DC" intensity={1.8} castShadow shadow-mapSize={[2048, 2048]} shadow-bias={-0.0004} shadow-normalBias={0.03}>
        <orthographicCamera attach="shadow-camera" args={[-4, 4, 4, -4, 0.5, 14]} />
      </directionalLight>
      {[-1.2, 0.8].map((x) => (
        <pointLight key={x} position={[x, 2.8, 0]} color="#FFFFFF" intensity={4} distance={0} decay={2} />
      ))}
      {/* the daylight through the open door: a warm slab across the floor */}
      <directionalLight position={[DOOR_X - 1.2, 2.4, WALL_Z - 3.2]} color="#FFE6B0" intensity={1.6 * day} />
      <pointLight position={[DOOR_X, 1.4, WALL_Z + 0.3]} color="#FFE6B0" intensity={3 * day} distance={0} decay={2} />
      <mesh rotation={[-Math.PI / 2, 0, 0]} material={rubber} receiveShadow geometry={geo('jbFloor', () => new THREE.PlaneGeometry(10, 8))} />
      {/* back wall with the doorway cut out */}
      <group position={[0, 0, WALL_Z]}>
        <mesh position={[(DOOR_X - DOOR_W / 2 - 4) / 2, 1.75, 0]} material={wall} receiveShadow geometry={geo('jbWallL', () => metric(new THREE.PlaneGeometry(4 + DOOR_X - DOOR_W / 2, 3.5), 1.6))} />
        <mesh position={[(DOOR_X + DOOR_W / 2 + 4) / 2, 1.75, 0]} material={wall} receiveShadow geometry={geo('jbWallR', () => metric(new THREE.PlaneGeometry(4 - DOOR_X - DOOR_W / 2, 3.5), 1.6))} />
        <mesh position={[DOOR_X, 2.8, 0]} material={wall} receiveShadow geometry={geo('jbWallTop', () => metric(new THREE.PlaneGeometry(DOOR_W, 1.4), 1.6))} />
        <Box p={[DOOR_X, 2.11, 0.03]} s={[DOOR_W + 0.1, 0.06, 0.08]} c="#2A2E38" r={0.01} />
        {[-1, 1].map((s) => (
          <Box key={s} p={[DOOR_X + s * (DOOR_W / 2 + 0.03), 1.05, 0.03]} s={[0.06, 2.1, 0.08]} c="#2A2E38" r={0.01} />
        ))}
        {/* outside: daylight */}
        <mesh position={[DOOR_X, 1.2, -1.2]} material={plain('#FFF1D0', { emissive: '#FFE6B0', emissiveIntensity: 1.6 })} geometry={geo('jbDay', () => new THREE.PlaneGeometry(3, 3))} />
        <mesh position={[DOOR_X, 0.001, -0.6]} rotation={[-Math.PI / 2, 0, 0]} material={plain('#C9C3B4', { roughness: 0.9 })} geometry={geo('jbStep', () => new THREE.PlaneGeometry(1.4, 1.2))} />
        {/* GYM on the wall, NO DAYS OFF above the rack */}
        <mesh position={[1.3, 2.35, 0.02]} rotation={[0, 0, -0.06]} material={gym} geometry={geo('jbGymGeo', () => new THREE.PlaneGeometry(2.0, 0.78))} />
        <group position={[0.9, 1.6, 0.03]}>
          <Box p={[0, 0, 0]} s={[1.8, 0.32, 0.02]} c="#2B2236" r={0.02} />
          <mesh position={[0, 0, 0.02]} material={banner} geometry={geo('jbBannerGeo', () => new THREE.PlaneGeometry(1.7, 0.3))} />
        </group>
        <Halo p={[0.9, 1.6, 0.2]} s={1.4} c="#FFD064" i={0.18} id="jbBannerGlow" />
      </group>
      <Door f={f} />
      {/* the squat rack with a loaded bar, a dumbbell row */}
      <group position={[1.15, 0, -0.65]}>
        {[-0.6, 0.6].map((x) => (
          <React.Fragment key={x}>
            <Box p={[x, 1.1, 0]} s={[0.07, 2.2, 0.07]} c="#1E1A24" r={0.01} />
            <Box p={[x, 1.1, -0.5]} s={[0.07, 2.2, 0.07]} c="#1E1A24" r={0.01} />
            <Box p={[x, 0.03, -0.25]} s={[0.08, 0.06, 0.6]} c="#1E1A24" r={0.01} />
            <Box p={[x, 1.32, 0.05]} s={[0.05, 0.05, 0.1]} c="#D9442E" r={0.01} />
          </React.Fragment>
        ))}
        <Box p={[0, 2.18, -0.25]} s={[1.27, 0.07, 0.07]} c="#1E1A24" r={0.01} />
        <Barbell pos={new THREE.Vector3(0, 1.38, 0.05)} whip={0} />
      </group>
      <group position={[-2.45, 0, -0.85]}>
        <Box p={[0, 0.3, 0]} s={[1.1, 0.06, 0.3]} c="#1E1A24" r={0.01} />
        {[0, 1, 2, 3, 4].map((i) => (
          <group key={i} position={[-0.42 + i * 0.21, 0.4, 0]}>
            <Cyl p={[0, 0, 0]} r={0.012} h={0.18} c="#C9CED8" o={{ m: 0.9, r: 0.25 }} rot={[0, 0, Math.PI / 2]} />
            {[-1, 1].map((s) => (
              <Cyl key={s} p={[s * 0.08, 0, 0]} r={0.05 + 0.005 * i} h={0.05} c="#2B2236" o={{ r: 0.5 }} rot={[0, 0, Math.PI / 2]} />
            ))}
          </group>
        ))}
        {[-0.45, 0.45].map((x) => (
          <Box key={x} p={[x, 0.15, 0]} s={[0.05, 0.3, 0.3]} c="#1E1A24" r={0.01} />
        ))}
      </group>
    </>
  );
};

export const jailbreak: ClipDef<Props> = {
  id: 'joke-jailbreak-3d',
  set: 'custom',
  Set,
  envAt: [0, 1.3, 1.6],
  remap: makeRemap(),
  character: 'blender',
  camera: camDef(
    {
      az: [[0, 14], [T0, 14], [T1, 6], [FLEX, 2], [165, -2]],
      y: [[0, 1.5], [T0, 1.4], [T1, 1.35], [FLEX, 1.4], [165, 1.45]],
      dist: [[0, 4.8], [WHAM, 4.4], [30, 4.6], [T1, 4.2], [FLEX, 3.6], [CARD, 4.4], [165, 4.6]],
      ty: [[0, 1.2], [T0, 1.05], [T1, 1.0], [FLEX, 1.15], [165, 1.2]],
      tx: [[0, -1.0], [T0, -1.1], [50, -0.45], [T1, 0.0], [FLEX, 0.2], [165, 0.2]],
      tz: [[0, -0.6], [T0, -0.6], [T1, 0.1], [FLEX, 0.25], [165, 0.25]],
      fov: [[0, 40], [165, 40]],
    },
    [[WHAM, 0.5], [FLEX, 0.2]],
    [WHAM],
  ),
  state: ({ t, f }: Shot) => ({ body: jake(t), props: { f } }),
  Props: JailProps,
  words: [
    { f: WHAM, text: 'WHAM!', x: 300, y: 700, size: 150, rot: -8, color: '#FFD064', dur: 22 },
    { f: 48, text: 'SCRRRAPE', x: 540, y: 1700, size: 120, rot: -6, color: '#FFD064', dur: 32 },
  ],
  shorts: true,
  cardLift: 0.1,
  card: { kind: 'ribbon', title: 'JAILBREAK', start: CARD, pts: '1', unit: 'RADIATOR', caption: 'IT CAME WITH HIM', color: ORANGE, dark: '#A8661A', light: '#FFF0D2' },
  fx: fxHits([[WHAM, 0.5], [FLEX, 0.25]], { bloom: 0.8 }),
};
