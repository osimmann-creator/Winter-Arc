import React from 'react';
import * as THREE from 'three';
import { RigView } from '../blender/rig';
import { E, clamp, rng, seg } from '../kit/math';
import { ARMS, ArmPose, armTrack, v } from '../kit/moves';
import { BodySpec, Pose, faceTimeline, lookAt, makeRemap } from '../kit/rig';
import { CastView, ClipDef, Shot } from '../kit/stage';
import { Box, Confetti, Cyl, bodyOf, camDef, fxHits, pelvisY, stance } from '../jokes/kit';
import { Cone, Halo, Puff, Puffs, Slab, geo, glow, once, picture, planks, plain, stucco, surface } from '../jokes/look';
import { OnHead } from '../jokes/wear';

// reading-1-3d · Big Brain. A sunny old library: an arched window behind him,
// a beam of light full of dust, shelves of books up to the ceiling. He's
// reading with little gold glasses on, speed-flipping pages, FWIP FWIP FWIP
// (12-36), then it clicks: a light bulb pops on over his head, DING! (45).
// He claps the book shut, THUD, dust everywhere (61), and curls it like a
// dumbbell (70-91), +100 IQ (78). Card 92, a wink (104). Same beats as the
// cartoon reading-1.

const FLIP0 = 10;
const FLIP1 = 38;
const DING = 45;
const SHUT = 61;
const CURL0 = 70;
const IQ = 78;
const CARD = 92;
const WINK = 104;

const PURPLE = '#7254DC';
const PURPLE_D = '#4F35B0';
const Z = -0.1;

// ---------------------------------------------------------------- him
// both hands on the outside edges of the open book, in front of his chest
const READ: ArmPose = { at: [0.19, 0.36, 0.4], axis: [0, 1, 0.2], pole: [1, -0.7, 0], shape: 'grip', palm: [-1, 0.2, 0] };
const SNAP: ArmPose = { at: [0.05, 0.42, 0.46], axis: [0, 1, 0], pole: [1, -0.6, 0], shape: 'grip', palm: [-1, 0, 0] };
// the curl: elbow pinned at his side, fist down by the hip, then up by the shoulder
const CURL_DOWN: ArmPose = { at: [0.3, 0.02, 0.26], axis: [0, 0, 1], pole: [0.4, -0.2, -1], shape: 'fist' };
const CURL_UP: ArmPose = { at: [0.3, 0.56, 0.2], axis: [0, 1, 0], pole: [0.4, -0.6, -1], shape: 'fist' };
// the book held up high and out to the side for the card, clear of his face
const SHOW: ArmPose = { at: [0.66, 0.84, 0.14], axis: [0, 0, -1], pole: [1, -0.35, -0.2], shape: 'fist' };
const armR = armTrack([
  [0, READ], [SHUT - 4, READ, 1], [SHUT - 1, SNAP, 3], [SHUT + 3, SNAP, 1],
  [CURL0, CURL_DOWN, 7], [CURL0 + 7, CURL_UP, 6], [CURL0 + 14, CURL_DOWN, 6], [CARD - 2, SHOW, 7], [135, SHOW, 1],
]);
const armL = armTrack([
  [0, READ], [SHUT - 4, READ, 1], [SHUT - 1, SNAP, 3], [SHUT + 3, SNAP, 1], [SHUT + 9, ARMS.hips, 6], [CARD + 10, ARMS.hips, 1], [CARD + 18, ARMS.flexBig, 8], [135, ARMS.flex, 14],
]);
const face = faceTimeline(
  [[0, 'focus'], [FLIP0 + 4, 'focus'], [28, 'wow'], [DING - 3, 'pop'], [DING + 3, 'grin'], [SHUT - 3, 'grit'], [SHUT + 4, 'cocky'], [CURL0 + 5, 'strain'], [CURL0 + 9, 'smile'], [CURL0 + 19, 'strain'], [CARD - 2, 'grin'], [CARD + 16, 'cocky']],
  { blinks: [6, 54, 120], wink: { t: WINK, side: 'R' } },
);

const him = (t: number, camAz: number): BodySpec => {
  const look = lookAt(camAz, 1);
  const fc = face(t);
  const reading = 1 - E.inOut(seg(t, DING - 6, DING));
  const ding = E.back(seg(t, DING - 2, DING + 4)) * (1 - E.inOut(seg(t, DING + 10, SHUT - 4)));
  const snap = t >= SHUT - 1 ? Math.exp(-(t - SHUT + 1) / 3) : 0;
  const curlUp = (k: number) => E.inOut(seg(t, k, k + 6)) * (1 - E.inOut(seg(t, k + 7, k + 13)));
  const curl = curlUp(CURL0 + 1) + curlUp(CURL0 + 15);
  const scan = t > FLIP0 && t < FLIP1 ? Math.sin(t / 2.2) * 0.35 : 0;
  fc.gaze = [reading > 0.5 ? scan : clamp(-look.yaw * 0.4, -0.4, 0.4), -0.45 * reading + 0.3 * ding];
  return bodyOf({
    pelvis: v(0, pelvisY(0.99) - 0.02 * snap, Z),
    torso: [0.08 * reading - 0.06 * ding + 0.05 * snap - 0.03 * curl, 0.03 * Math.sin(t / 16) + 0.06 * curl * (t > CURL0 ? 1 : 0), 0.03 * curl],
    armL: armL(t),
    armR: armR(t),
    feet: stance(0, Z, 0, 0.21),
    head: [0.28 * reading - 0.16 * ding + 0.06 * snap + 0.02 * Math.sin(t / 3) * (t > FLIP0 && t < FLIP1 ? 1 : 0), look.yaw * (1 - reading) + 0.06 * scan * reading, 0.05 * curl],
    face: fc,
    shrug: 0.1 + 0.15 * ding + 0.1 * curl,
  });
};

// ---------------------------------------------------------------- the book
const BW = 0.19; // one page wide
const BH = 0.27; // tall
const BT = 0.05; // closed, thick
const coverTex = () =>
  picture('rdCover', 512, 720, (c, w, h, r) => {
    const g = c.createLinearGradient(0, 0, w, h);
    g.addColorStop(0, '#5A3DC8');
    g.addColorStop(1, '#3A2390');
    c.fillStyle = g;
    c.fillRect(0, 0, w, h);
    for (let i = 0; i < 3000; i++) {
      c.fillStyle = `rgba(${r() < 0.5 ? '255,255,255' : '0,0,0'},${0.03 + r() * 0.05})`;
      c.fillRect(r() * w, r() * h, 2, 2);
    }
    c.strokeStyle = '#E9C25A';
    c.lineWidth = 10;
    c.strokeRect(30, 30, w - 60, h - 60);
    c.lineWidth = 4;
    c.strokeRect(48, 48, w - 96, h - 96);
    c.fillStyle = '#F5D777';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.font = 'bold 150px Georgia, serif';
    c.fillText('E=mc²', w / 2, h * 0.42);
    c.font = 'bold 54px Georgia, serif';
    c.fillText('VOLUME XII', w / 2, h * 0.66);
    c.beginPath();
    c.arc(w / 2, h * 0.2, 34, 0, Math.PI * 2);
    c.lineWidth = 6;
    c.stroke();
  });
const pageTex = () =>
  picture('rdPage', 256, 360, (c, w, h, r) => {
    c.fillStyle = '#FBF4E2';
    c.fillRect(0, 0, w, h);
    c.fillStyle = 'rgba(60,40,30,0.55)';
    for (let y = 30; y < h - 30; y += 14) {
      const end = w - 24 - (r() < 0.15 ? 60 + r() * 80 : r() * 14);
      c.fillRect(22, y, end - 22, 4);
    }
    const g = c.createLinearGradient(0, 0, w, 0);
    g.addColorStop(0, 'rgba(120,90,60,0.25)');
    g.addColorStop(0.12, 'rgba(120,90,60,0)');
    c.fillStyle = g;
    c.fillRect(0, 0, w, h);
  });
const coverM = () => once('rdCoverM', () => new THREE.MeshStandardMaterial({ map: coverTex(), roughness: 0.55 }));
const purpleM = () => plain('#4A2FA8', { roughness: 0.55 });
const pageM = () => once('rdPageM', () => new THREE.MeshStandardMaterial({ map: pageTex(), roughness: 0.85, side: THREE.DoubleSide, emissive: '#3A3020', emissiveIntensity: 0.25 }));
const edgeM = () => plain('#F3E9D0', { roughness: 0.9 });

/**
 * One half of the open book, hinged at the spine (the origin), lying along +x
 * (the page faces +z, toward him; the cover is on -z).
 */
const Half: React.FC<{ side: 1 | -1 }> = ({ side }) => (
  <group scale={[side, 1, 1]}>
    <mesh position={[BW / 2, 0, -0.012]} material={purpleM()} castShadow>
      <boxGeometry args={[BW + 0.012, BH + 0.014, 0.006]} />
    </mesh>
    <mesh position={[BW / 2, 0, -0.004]} material={edgeM()}>
      <boxGeometry args={[BW - 0.004, BH - 0.006, 0.012]} />
    </mesh>
    <mesh position={[BW / 2, 0, 0.0025]} material={pageM()}>
      <planeGeometry args={[BW - 0.004, BH - 0.006]} />
    </mesh>
  </group>
);

/** the open book: two halves in a shallow V, and the pages flying over */
const OpenBook: React.FC<{ f: number; shut: number }> = ({ f, shut }) => {
  const open = 0.16 + (Math.PI / 2 - 0.16) * shut;
  const flips = [];
  for (let i = 0; i < 9; i++) {
    const t0 = FLIP0 + 1 + i * 3.1;
    const k = seg(f, t0, t0 + 4.5);
    if (k <= 0 || k >= 1) continue;
    // from his right half (+x) over to the left (-x), arcing toward him
    const a = open + E.inOut(k) * (Math.PI - 2 * open);
    const bend = Math.sin(Math.PI * k) * 0.35;
    flips.push(
      <group key={i} rotation={[0, -(a), 0]}>
        <mesh position={[BW / 2, 0.004 * i, 0.004]} rotation={[0, 0, 0]} scale={[1 - 0.1 * bend, 1, 1]} material={pageM()}>
          <planeGeometry args={[BW - 0.006, BH - 0.01]} />
        </mesh>
      </group>,
    );
  }
  return (
    <group>
      <group rotation={[0, -open, 0]}>
        <Half side={1} />
      </group>
      <group rotation={[0, open, 0]}>
        <Half side={-1} />
      </group>
      {/* the spine */}
      <mesh position={[0, 0, -0.016]} material={purpleM()}>
        <boxGeometry args={[0.03, BH + 0.014, 0.01]} />
      </mesh>
      {shut < 0.5 && flips}
    </group>
  );
};

/** the closed book: cover facing +z, spine on -x */
const ClosedBook: React.FC = () => (
  <group>
    <mesh position={[0, 0, BT / 2 - 0.003]} material={coverM()} castShadow>
      <boxGeometry args={[BW + 0.012, BH + 0.014, 0.006]} />
    </mesh>
    <mesh position={[0, 0, -BT / 2 + 0.003]} material={purpleM()} castShadow>
      <boxGeometry args={[BW + 0.012, BH + 0.014, 0.006]} />
    </mesh>
    <mesh position={[0.004, 0, 0]} material={edgeM()}>
      <boxGeometry args={[BW - 0.004, BH - 0.006, BT - 0.008]} />
    </mesh>
    <mesh position={[-BW / 2 - 0.004, 0, 0]} material={purpleM()}>
      <boxGeometry args={[0.012, BH + 0.014, BT]} />
    </mesh>
    {[-0.08, 0.08].map((y) => (
      <mesh key={y} position={[-BW / 2 - 0.011, y, 0]} material={plain('#E9C25A', { metalness: 0.7, roughness: 0.3 })}>
        <boxGeometry args={[0.004, 0.012, BT * 0.9]} />
      </mesh>
    ))}
  </group>
);

const basis = (x: THREE.Vector3, z: THREE.Vector3) => {
  const xx = x.clone().normalize();
  const zz = z.clone().sub(xx.clone().multiplyScalar(z.dot(xx))).normalize();
  const yy = zz.clone().cross(xx).normalize();
  return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(xx, yy, zz));
};

// ---------------------------------------------------------------- the light bulb
const bulbGlass = () => once('rdBulbGlass', () => new THREE.MeshPhysicalMaterial({ color: '#FFF6D8', roughness: 0.05, transmission: 0.6, thickness: 0.02, transparent: true, opacity: 0.55, emissive: '#FFD064', emissiveIntensity: 0, clearcoat: 1 }));
const Bulb: React.FC<{ on: number; f: number }> = ({ on, f }) => {
  const g = bulbGlass();
  g.emissiveIntensity = 2.4 * on;
  g.opacity = 0.55 + 0.4 * on;
  return (
    <group>
      {/* rays */}
      {on > 0.01 &&
        Array.from({ length: 12 }).map((_, i) => {
          const a = (i / 12) * Math.PI * 2 + f * 0.02;
          const L = 0.07 + 0.05 * on + 0.02 * Math.sin(f / 2 + i);
          const r0 = 0.13;
          return (
            <mesh key={i} position={[Math.cos(a) * (r0 + L / 2), 0.03 + Math.sin(a) * (r0 + L / 2), 0]} rotation={[0, 0, a]} scale={[L, 0.012 * on, 0.004]} material={glow('#FFD064', 3)} geometry={geo('rdRay', () => new THREE.BoxGeometry(1, 1, 1))} />
          );
        })}
      <mesh position={[0, 0.03, 0]} material={g}>
        <sphereGeometry args={[0.085, 32, 24]} />
      </mesh>
      <mesh position={[0, -0.05, 0]} material={g}>
        <cylinderGeometry args={[0.04, 0.055, 0.06, 24]} />
      </mesh>
      {/* the filament */}
      <mesh position={[0, 0.03, 0]} rotation={[Math.PI / 2, 0, 0]} material={on > 0.2 ? glow('#FFE7A0', 5) : plain('#6A5A40')}>
        <torusGeometry args={[0.022, 0.003, 6, 20, Math.PI]} />
      </mesh>
      {/* the screw base */}
      {[0, 1, 2].map((i) => (
        <mesh key={i} position={[0, -0.09 - i * 0.017, 0]} material={plain('#B8BCC6', { metalness: 0.9, roughness: 0.28 })}>
          <cylinderGeometry args={[0.04 - i * 0.002, 0.04 - i * 0.002, 0.014, 20]} />
        </mesh>
      ))}
      <mesh position={[0, -0.145, 0]} material={plain('#2A2A30', { roughness: 0.5 })}>
        <cylinderGeometry args={[0.02, 0.03, 0.02, 16]} />
      </mesh>
    </group>
  );
};

// ---------------------------------------------------------------- the glasses
const Glasses: React.FC<{ glint: number }> = ({ glint }) => {
  const gold = plain('#E2B24A', { metalness: 0.95, roughness: 0.22 });
  const lens = once('rdLens', () => new THREE.MeshPhysicalMaterial({ color: '#DCEEFF', roughness: 0.02, transparent: true, opacity: 0.16, clearcoat: 1, depthWrite: false }));
  return (
    <group>
      {[-1, 1].map((s) => (
        <group key={s} position={[s * 0.035, 0, 0.006]}>
          <mesh material={gold}>
            <torusGeometry args={[0.025, 0.0028, 8, 32]} />
          </mesh>
          <mesh material={lens}>
            <circleGeometry args={[0.025, 32]} />
          </mesh>
          {/* the arm back to the ear */}
          <mesh position={[s * 0.034, 0.004, -0.045]} rotation={[0, s * 0.35, 0]} material={gold}>
            <boxGeometry args={[0.003, 0.003, 0.095]} />
          </mesh>
        </group>
      ))}
      <mesh position={[0, 0.006, 0.008]} rotation={[0, 0, Math.PI]} material={gold}>
        <torusGeometry args={[0.009, 0.0024, 6, 12, Math.PI]} />
      </mesh>
      {glint > 0 && glint < 1 && (
        <group position={[-0.035 - 0.008, 0.008, 0.012]} scale={Math.sin(Math.PI * glint)}>
          <mesh rotation={[0, 0, Math.PI / 4]} material={glow('#FFFFFF', 4)}>
            <boxGeometry args={[0.06, 0.004, 0.001]} />
          </mesh>
          <mesh rotation={[0, 0, -Math.PI / 4]} material={glow('#FFFFFF', 4)}>
            <boxGeometry args={[0.06, 0.004, 0.001]} />
          </mesh>
        </group>
      )}
    </group>
  );
};

// ---------------------------------------------------------------- puffs
const DUST: Puff[] = Array.from({ length: 12 }).map((_, i) => {
  const a = (i / 12) * Math.PI * 2;
  return { at: v(0, 0, 0), f0: SHUT, dir: v(Math.cos(a) * 1.3, 0.5 + 0.6 * Math.abs(Math.sin(a)), Math.sin(a) * 0.9 + 0.3), life: 26 + (i % 4) * 5, size: 0.1, grow: 1.6, alpha: 0.45, n: 4, rise: 0.12, seed: 300 + i };
});
const SPARKS: Puff[] = Array.from({ length: 14 }).map((_, i) => {
  const a = (i / 14) * Math.PI * 2;
  return { at: v(0, 0, 0), f0: DING, dir: v(Math.cos(a) * 1.8, Math.sin(a) * 1.8 + 0.4, 0.4), life: 16 + (i % 3) * 4, size: 0.04, grow: 0.1, alpha: 1, n: 3, rise: -0.5, seed: 400 + i };
});
const shift = (ps: Puff[], at: THREE.Vector3) => ps.map((p) => ({ ...p, at: at.clone() }));

type Props = { f: number };
const ReadingProps: React.FC<{ shot: Shot; pose: Pose; props: Props; rig?: RigView; cast?: CastView[] }> = ({ props: { f }, rig }) => {
  const R = rig?.sockets.R;
  const L = rig?.sockets.L;
  const head = rig?.head;
  const shut = E.in(seg(f, SHUT - 3, SHUT));
  const holding = f < SHUT;
  // the open book sits between his hands, its pages turned up toward his face
  let open: { p: THREE.Vector3; q: THREE.Quaternion } | null = null;
  if (R && L && head) {
    const mid = R.pos.clone().add(L.pos).multiplyScalar(0.5).add(v(0, 0.02, 0.02));
    const toFace = head.pos.clone().sub(mid).add(v(0, 0.1, 0));
    open = { p: mid, q: basis(R.pos.clone().sub(L.pos), toFace) };
  }
  // the closed book: from where it shut to upright in his right fist (cover to the camera)
  let closed: { p: THREE.Vector3; q: THREE.Quaternion } | null = null;
  if (!holding && R && open) {
    const k = E.inOut(seg(f, SHUT + 2, SHUT + 10));
    const ox = v(1, 0, 0).applyQuaternion(open.q);
    const oz = v(0, 0, 1).applyQuaternion(open.q);
    // shut: pages together, the book sticking out toward him from the spine; cover facing his right
    const qShut = basis(oz, ox.clone().negate());
    const pShut = open.p.clone().add(oz.clone().multiplyScalar(0.02)).add(v(0, -0.11, 0));
    const qHand = new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.1, -0.15, -0.08));
    const pHand = R.pos.clone().add(v(-0.02, 0.13, 0.04));
    closed = { p: pShut.lerp(pHand, k), q: qShut.slerp(qHand, k) };
  }
  const bulbIn = E.back(seg(f, DING - 6, DING + 2)) * (1 - E.in(seg(f, CARD - 6, CARD)));
  const bulbOn = seg(f, DING - 1, DING + 1) * (1 - seg(f, CARD - 8, CARD - 2));
  const bulbAt = head ? head.pos.clone().add(v(0, 0.46 + 0.015 * Math.sin(f / 5), 0.02)) : v(0, 2.3, Z);
  const shutAt = closed ? closed.p.clone() : v(0, 1.4, 0.3);
  const brain = seg(f, DING, DING + 4) * (1 - seg(f, DING + 14, SHUT));
  return (
    <>
      {holding && open && (
        <group position={open.p} quaternion={open.q}>
          <OpenBook f={f} shut={shut} />
        </group>
      )}
      {closed && (
        <group position={closed.p} quaternion={closed.q}>
          <ClosedBook />
        </group>
      )}
      <OnHead head={head} at={[0, 0.043, 0.112]} rot={[0.05, 0, 0]}>
        <Glasses glint={seg(f, SHUT + 4, SHUT + 12)} />
      </OnHead>
      {bulbIn > 0.01 && (
        <group position={bulbAt} scale={bulbIn} rotation={[0, 0, 0.12 * Math.sin(f / 7)]}>
          <Bulb on={bulbOn} f={f} />
          <Halo p={[0, 0.03, 0]} s={0.6 * bulbOn} c="#FFC850" i={0.8} id="rd-bulb" />
          <pointLight position={[0, 0.03, 0.1]} color="#FFD27A" intensity={2.5 * bulbOn} distance={2.0} decay={2} />
        </group>
      )}
      {head && brain > 0.01 && <Halo p={head.pos.clone().add(v(0, 0.1, -0.05))} s={0.8 + 0.2 * Math.sin(f / 2)} c="#A98BFF" i={0.55 * brain} id="rd-brain" />}
      {f >= DING && <Puffs f={f} puffs={shift(SPARKS, bulbAt)} tint={[1.6, 1.25, 0.5]} additive />}
      {f >= SHUT && <Puffs f={f} puffs={shift(DUST, shutAt)} tint={[0.88, 0.8, 0.68]} />}
      {f >= CARD + 2 && <Confetti f={f} f0={CARD + 2} at={[0, 3.5, Z + 0.5]} n={100} spread={2.2} up={0.9} seed={52} />}
    </>
  );
};

// ---------------------------------------------------------------- the set: an old library
const BOOK_C = ['#B8303E', '#3C4FA8', '#E0A93A', '#3E8A5A', '#6A44B8', '#D66A34', '#2F6E68', '#8E2A3A', '#5C5870', '#C8B58A', '#1F3A5E'];
type Bk = { x: number; w: number; h: number; d: number; c: string; lean: number };
const SHELF_YS = [0.12, 0.66, 1.2, 1.74, 2.28, 2.82];
const shelfBooks = (x0: number, x1: number, seed: number) => {
  const r = rng(seed);
  const rows: Bk[][] = [];
  SHELF_YS.forEach(() => {
    const row: Bk[] = [];
    let x = x0 + 0.02;
    while (x < x1 - 0.06) {
      const w = 0.035 + r() * 0.035;
      const gap = r() < 0.06 ? 0.08 : 0.004;
      const lean = r() < 0.05 ? 0.25 : 0;
      row.push({ x: x + w / 2, w, h: 0.28 + r() * 0.16, d: 0.2 + r() * 0.06, c: BOOK_C[Math.floor(r() * BOOK_C.length)], lean });
      x += w + gap;
    }
    rows.push(row);
  });
  return rows;
};
const CASES = [
  { x0: -3.2, x1: -1.05, rows: shelfBooks(-3.2, -1.05, 11) },
  { x0: 1.05, x1: 3.2, rows: shelfBooks(1.05, 3.2, 12) },
];
const bookMat = (c: string) => once(`rdBk|${c}`, () => new THREE.MeshStandardMaterial({ color: c, roughness: 0.6 }));
const bandMat = () => plain('#E9C25A', { metalness: 0.6, roughness: 0.4 });

const Bookcase: React.FC<{ x0: number; x1: number; rows: Bk[][]; wood: THREE.Material }> = ({ x0, x1, rows, wood }) => {
  const w = x1 - x0;
  const cx = (x0 + x1) / 2;
  const box = geo('rdBox', () => new THREE.BoxGeometry(1, 1, 1));
  return (
    <group position={[0, 0, -2.2]}>
      <Slab p={[cx, 1.7, -0.18]} s={[w, 3.4, 0.04]} m={wood} tile={1.2} />
      <Slab p={[x0 - 0.04, 1.7, 0]} s={[0.08, 3.4, 0.4]} m={wood} tile={1.2} />
      <Slab p={[x1 + 0.04, 1.7, 0]} s={[0.08, 3.4, 0.4]} m={wood} tile={1.2} />
      <Slab p={[cx, 3.42, 0.02]} s={[w + 0.2, 0.12, 0.46]} m={wood} tile={1.2} />
      {SHELF_YS.map((y, i) => (
        <group key={y}>
          <Slab p={[cx, y - 0.02, 0]} s={[w, 0.04, 0.38]} m={wood} tile={1.2} />
          {rows[i].map((b, j) => (
            <group key={j} position={[b.x, y + b.h / 2, 0.17 - b.d / 2]} rotation={[0, 0, b.lean]}>
              <mesh scale={[b.w, b.h, b.d]} geometry={box} material={bookMat(b.c)} castShadow receiveShadow />
              {j % 3 === 0 && <mesh position={[0, b.h * 0.3, b.d / 2 + 0.001]} scale={[b.w * 0.9, 0.012, 0.002]} geometry={box} material={bandMat()} />}
              {j % 3 === 0 && <mesh position={[0, -b.h * 0.3, b.d / 2 + 0.001]} scale={[b.w * 0.9, 0.012, 0.002]} geometry={box} material={bandMat()} />}
            </group>
          ))}
        </group>
      ))}
    </group>
  );
};

const archShape = (w: number, h: number) => {
  // a window w wide: straight sides up to h - w/2, then a half circle
  const s = new THREE.Shape();
  s.moveTo(-w / 2, 0);
  s.lineTo(w / 2, 0);
  s.lineTo(w / 2, h - w / 2);
  s.absarc(0, h - w / 2, w / 2, 0, Math.PI, false);
  s.lineTo(-w / 2, 0);
  return s;
};
const WIN_W = 1.5;
const WIN_H = 2.9;
const WIN_Y = 0.75;
const skyTex = () =>
  picture('rdSky', 512, 1024, (c, w, h, r) => {
    const g = c.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#5D9CF0');
    g.addColorStop(0.6, '#A9D4FA');
    g.addColorStop(1, '#F4F0D8');
    c.fillStyle = g;
    c.fillRect(0, 0, w, h);
    // soft clouds
    for (let k = 0; k < 5; k++) {
      const cx = r() * w;
      const cy = 150 + r() * 600;
      for (let i = 0; i < 9; i++) {
        const rr = 40 + r() * 60;
        const gg = c.createRadialGradient(cx + (r() - 0.5) * 160, cy + (r() - 0.5) * 50, 0, cx, cy, rr * 1.8);
        gg.addColorStop(0, 'rgba(255,255,255,0.6)');
        gg.addColorStop(1, 'rgba(255,255,255,0)');
        c.fillStyle = gg;
        c.fillRect(0, 0, w, h);
      }
    }
    // treetops at the bottom
    c.fillStyle = '#5E9A5A';
    for (let i = 0; i < 26; i++) {
      c.beginPath();
      c.arc(r() * w, h - 40 + r() * 40, 40 + r() * 50, 0, Math.PI * 2);
      c.fill();
    }
  });

const Window: React.FC<{ wood: THREE.Material }> = ({ wood }) => {
  const sky = once('rdSkyM', () => new THREE.MeshBasicMaterial({ map: skyTex(), color: new THREE.Color(1.25, 1.22, 1.15), fog: false }));
  const frame = geo('rdFrame', () => {
    const o = archShape(WIN_W + 0.24, WIN_H + 0.12);
    const hole = archShape(WIN_W, WIN_H);
    o.holes.push(hole as unknown as THREE.Path);
    return new THREE.ExtrudeGeometry(o, { depth: 0.16, bevelEnabled: true, bevelSize: 0.015, bevelThickness: 0.015, bevelSegments: 2, curveSegments: 40 });
  });
  const glass = geo('rdGlass', () => new THREE.ShapeGeometry(archShape(WIN_W, WIN_H), 40));
  return (
    <group position={[0, WIN_Y, -2.48]}>
      <mesh position={[0, 0, -0.3]} scale={[1.9, 1.2, 1]} material={sky}>
        <planeGeometry args={[WIN_W, WIN_H + 0.2]} />
      </mesh>
      <mesh position={[0, WIN_H / 2 - 0.05, -0.31]} scale={[1.35, 1.1, 1]} material={sky}>
        <planeGeometry args={[WIN_W, WIN_H]} />
      </mesh>
      <mesh geometry={glass} position={[0, 0, 0.06]} material={once('rdPane', () => new THREE.MeshPhysicalMaterial({ color: '#FFFFFF', transparent: true, opacity: 0.08, roughness: 0.02, clearcoat: 1, depthWrite: false }))} />
      <mesh geometry={frame} position={[0, -0.06, 0]} material={wood} castShadow receiveShadow />
      {/* mullions: one up the middle, two across */}
      <Slab p={[0, (WIN_H - WIN_W / 2) / 2 + WIN_W / 4, 0.08]} s={[0.05, WIN_H - 0.02, 0.06]} m={wood} />
      {[0.95, 1.85].map((y) => (
        <Slab key={y} p={[0, y, 0.08]} s={[WIN_W, 0.05, 0.06]} m={wood} />
      ))}
      {/* the sill */}
      <Slab p={[0, -0.08, 0.14]} s={[WIN_W + 0.4, 0.06, 0.34]} m={wood} />
    </group>
  );
};

const Motes: React.FC<{ f: number }> = ({ f }) => {
  const r = rng(77);
  const m = glow('#FFE9B8', 1.6);
  const g = geo('rdMote', () => new THREE.SphereGeometry(1, 6, 4));
  return (
    <>
      {Array.from({ length: 40 }).map((_, i) => {
        const x0 = (r() - 0.5) * 1.6;
        const y0 = 0.4 + r() * 2.8;
        const z0 = -2.2 + r() * 2.8;
        const s = 0.004 + r() * 0.006;
        const ph = r() * 9;
        const y = 0.4 + ((y0 - 0.4 + f * 0.003 + Math.sin(f / 30 + ph) * 0.05) % 2.8);
        return <mesh key={i} position={[x0 + Math.sin(f / 40 + ph) * 0.1, y, z0]} scale={s} material={m} geometry={g} />;
      })}
    </>
  );
};

const Set: React.FC<{ f: number }> = ({ f }) => {
  const wall = surface('rdWall', stucco('#E6D2AE', 31), { bumpScale: 0.6, roughness: 0.9 });
  const wood = surface('rdWood', planks({ hue: 24, sat: 46, light: 26, n: 5, seed: 13, gloss: 0.5 }), { bumpScale: 0.4, roughness: 0.5 });
  const floor = surface('rdFloor', planks({ hue: 26, sat: 42, light: 30, n: 8, seed: 5, gloss: 0.7 }), { bumpScale: 0.4, roughness: 0.4 });
  const rugTex = () =>
    picture('rdRug', 512, 512, (c, w, h) => {
      c.fillStyle = '#8E2436';
      c.fillRect(0, 0, w, h);
      c.strokeStyle = '#E9C25A';
      c.lineWidth = 14;
      c.beginPath();
      c.ellipse(w / 2, h / 2, w * 0.42, h * 0.42, 0, 0, Math.PI * 2);
      c.stroke();
      c.lineWidth = 5;
      c.setLineDash([22, 14]);
      c.beginPath();
      c.ellipse(w / 2, h / 2, w * 0.36, h * 0.36, 0, 0, Math.PI * 2);
      c.stroke();
      c.setLineDash([]);
      c.fillStyle = '#6A1828';
      c.beginPath();
      c.ellipse(w / 2, h / 2, w * 0.2, h * 0.2, 0, 0, Math.PI * 2);
      c.fill();
    });
  const rug = once('rdRugM', () => new THREE.MeshStandardMaterial({ map: rugTex(), roughness: 0.95 }));
  return (
    <>
      <color attach="background" args={['#2A1C14']} />
      <fogExp2 attach="fog" args={['#C8A882', 0.035]} />
      {/* light: the sun through the window behind him, a warm key from the front, a green banker's lamp */}
      <directionalLight position={[0.8, 4.5, -5]} color="#FFE2A8" intensity={2.6} castShadow shadow-mapSize={[2048, 2048]} shadow-bias={-0.0006} shadow-camera-left={-3} shadow-camera-right={3} shadow-camera-top={4} shadow-camera-bottom={-1} />
      <spotLight position={[-2.2, 3.3, 3.4]} target-position={[0, 1.4, Z]} angle={0.45} penumbra={0.8} color="#FFDDB8" intensity={55} distance={0} decay={2} castShadow shadow-mapSize={[2048, 2048]} shadow-bias={-0.0006} />
      <pointLight position={[2.2, 1.8, 2.2]} color="#B9A8FF" intensity={7} distance={7} decay={2} />
      <hemisphereLight args={['#FFF0D8', '#6A4830', 0.65]} />
      {/* floor, back wall either side of the window, ceiling */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow material={floor}>
        <planeGeometry args={[12, 9]} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.006, Z + 0.1]} scale={[1.9, 1.3, 1]} receiveShadow material={rug}>
        <circleGeometry args={[1, 48]} />
      </mesh>
      <Slab p={[-2.0, 2.2, -2.5]} s={[2.5, 4.4, 0.12]} m={wall} tile={1.4} />
      <Slab p={[2.0, 2.2, -2.5]} s={[2.5, 4.4, 0.12]} m={wall} tile={1.4} />
      <Slab p={[0, 4.05, -2.5]} s={[1.6, 0.7, 0.12]} m={wall} tile={1.4} />
      <Slab p={[0, 0.37, -2.5]} s={[1.6, 0.74, 0.12]} m={wall} tile={1.4} />
      <Window wood={wood} />
      <Cone from={[0.35, WIN_Y + 2.4, -2.5]} to={[-0.05, 0.1, 0.4]} r={1.0} r0={0.55} color="#FFE6B0" k={0.32} />
      <Motes f={f} />
      {CASES.map((c, i) => (
        <Bookcase key={i} x0={c.x0} x1={c.x1} rows={c.rows} wood={wood} />
      ))}
      {/* a reading table on his left: a stack of books, a globe, a banker's lamp */}
      <group position={[1.05, 0, 0.15]}>
        <Slab p={[0, 0.76, 0]} s={[0.7, 0.05, 0.5]} m={wood} tile={1} />
        {[[-0.31, -0.21], [0.31, -0.21], [-0.31, 0.21], [0.31, 0.21]].map(([x, z], i) => (
          <Box key={i} p={[x, 0.37, z]} s={[0.04, 0.74, 0.04]} c="#5A3420" r={0.008} o={{ r: 0.5 }} />
        ))}
        {[['#B8303E', 0.06, 0.32], ['#3C4FA8', 0.05, 0.3], ['#E0A93A', 0.07, 0.34], ['#3E8A5A', 0.05, 0.28]].map(([c, h, w], i) => (
          <Box key={i} p={[-0.14, 0.785 + 0.03 + i * 0.062, 0.05]} s={[w as number, (h as number) - 0.004, 0.22]} c={c as string} r={0.006} rot={[0, 0.25 * Math.sin(i * 2.1), 0]} o={{ r: 0.6 }} />
        ))}
        <group position={[0.18, 0.785, -0.05]}>
          <Cyl p={[0, 0.02, 0]} r={0.06} h={0.04} c="#6A4428" n={20} o={{ r: 0.4 }} />
          <Cyl p={[0, 0.1, 0]} r={0.008} h={0.14} c="#C89A48" n={8} o={{ m: 0.9, r: 0.3 }} />
          <mesh position={[0, 0.26, 0]} rotation={[0.4, f * 0.01, 0.41]} material={once('rdGlobe', () => new THREE.MeshStandardMaterial({ map: picture('rdGlobeT', 256, 128, (c, w, h, r) => { c.fillStyle = '#3E7FC0'; c.fillRect(0, 0, w, h); c.fillStyle = '#7FB36A'; for (let i = 0; i < 14; i++) { c.beginPath(); c.ellipse(r() * w, 20 + r() * (h - 40), 10 + r() * 30, 6 + r() * 20, r(), 0, Math.PI * 2); c.fill(); } }), roughness: 0.4 }))}>
            <sphereGeometry args={[0.11, 32, 20]} />
          </mesh>
          <mesh position={[0, 0.26, 0]} rotation={[0, 0, 0.41]} material={plain('#C89A48', { metalness: 0.9, roughness: 0.3 })}>
            <torusGeometry args={[0.125, 0.006, 6, 40, Math.PI * 1.3]} />
          </mesh>
        </group>
      </group>
      {/* the banker's lamp, back on the left by the shelves */}
      <group position={[-1.15, 0, -0.6]}>
        <Slab p={[0, 0.72, 0]} s={[0.6, 0.05, 0.42]} m={wood} tile={1} />
        {[[-0.26, -0.17], [0.26, -0.17], [-0.26, 0.17], [0.26, 0.17]].map(([x, z], i) => (
          <Box key={i} p={[x, 0.35, z]} s={[0.04, 0.7, 0.04]} c="#5A3420" r={0.008} o={{ r: 0.5 }} />
        ))}
        <Cyl p={[0, 0.76, 0]} r={0.07} h={0.03} c="#C89A48" n={20} o={{ m: 0.9, r: 0.3 }} />
        <Cyl p={[0, 0.88, 0]} r={0.01} h={0.22} c="#C89A48" n={8} o={{ m: 0.9, r: 0.3 }} />
        <mesh position={[0, 1.0, 0.02]} rotation={[0, 0, Math.PI / 2]} material={plain('#1F6A4A', { roughness: 0.2, metalness: 0.2, side: THREE.DoubleSide })}>
          <cylinderGeometry args={[0.07, 0.07, 0.3, 24, 1, true, 0, Math.PI]} />
        </mesh>
        <mesh position={[0, 0.985, 0.02]} rotation={[0, 0, Math.PI / 2]} scale={[0.025, 0.12, 0.025]} material={glow('#FFE3A0', 3)} geometry={geo('rdTube', () => new THREE.CylinderGeometry(1, 1, 1, 10))} />
        <Halo p={[0, 0.96, 0.06]} s={0.5} c="#FFD48A" i={0.6} id="rd-lamp" />
        <pointLight position={[0, 0.9, 0.1]} color="#FFD08A" intensity={3} distance={2.4} decay={2} />
      </group>
    </>
  );
};

export const bigBrain: ClipDef<Props> = {
  id: 'reading-1-3d',
  set: 'custom',
  Set,
  envAt: [0, 1.5, 1.2],
  remap: makeRemap(),
  character: 'blender',
  camera: camDef(
    {
      az: [[0, -10], [FLIP0, -6], [FLIP1, 4], [DING, 0], [SHUT, -4], [CURL0, 8], [CARD, 0], [135, -4]],
      y: [[0, 1.7], [FLIP1, 1.78], [DING, 1.9], [SHUT, 1.7], [CURL0, 1.6], [CARD, 1.6], [135, 1.6]],
      dist: [[0, 3.1], [FLIP0, 2.9], [FLIP1 - 2, 2.2], [DING, 3.3], [SHUT - 4, 2.9], [SHUT, 2.6], [CURL0, 3.0], [IQ, 2.8], [CARD, 3.5], [135, 3.7]],
      ty: [[0, 1.55], [FLIP1 - 2, 1.6], [DING, 1.98], [SHUT - 4, 1.8], [SHUT, 1.55], [CURL0, 1.55], [CARD, 1.8], [135, 1.85]],
      tx: [[0, 0], [135, 0]],
      tz: [[0, Z], [135, Z]],
      fov: [[0, 40], [135, 40]],
    },
    [[DING, 0.8], [SHUT, 1.0]],
    [SHUT],
  ),
  state: (shot: Shot) => ({ body: him(shot.t, shot.cam.az), props: { f: shot.f } }),
  Props: ReadingProps,
  words: [
    { f: 12, text: 'FWIP!', x: 240, y: 1180, size: 100, rot: -12, color: '#FFFFFF', dur: 10 },
    { f: 20, text: 'FWIP!', x: 840, y: 1100, size: 100, rot: 10, color: '#FFFFFF', dur: 10 },
    { f: 28, text: 'FWIP!', x: 270, y: 1000, size: 112, rot: -8, color: '#FFFFFF', dur: 12 },
    { f: DING, text: 'DING!', x: 800, y: 420, size: 150, rot: 10, color: '#FFD064', dur: 24 },
    { f: SHUT, text: 'THUD!', x: 270, y: 1300, size: 130, rot: -10, color: '#FFFFFF', dur: 18 },
    { f: IQ, text: '+100 IQ', x: 760, y: 820, size: 110, rot: 8, color: '#A98BFF', dur: 22 },
  ],
  shorts: true,
  skirtStiff: 0.9,
  cardLift: 0.12,
  card: { kind: 'ribbon', title: 'BIG BRAIN', start: CARD, color: PURPLE, dark: PURPLE_D, light: '#E6DCFD', pts: '+1' },
  fx: fxHits([[DING, 0.35], [SHUT, 0.4]], { bloom: 0.7 }),
};
