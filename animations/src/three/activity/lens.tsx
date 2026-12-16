import React, { useMemo } from 'react';
import { createPortal } from '@react-three/fiber';
import * as THREE from 'three';
import { clamp, seg } from '../kit/math';
import { Cam } from '../kit/camera';
import { picture } from '../jokes/look';

// Shared bits for "it hits the lens" moments: a cracked-glass picture centred
// on any point of the frame, and where a world point lands in the frame.

/** world units per output pixel in the overlay scene (fov 20 at z 10, 2348 px tall) */
export const K = 3.5265 / 2348;

/** a crack picture twice the frame's size, its centre at the picture's centre */
const crackTex = (seed: number) =>
  picture(
    `lens-crack-${seed}`,
    1080,
    2348,
    (c, w, h, r) => {
      c.clearRect(0, 0, w, h);
      const cx = w / 2;
      const cy = h / 2;
      const line = (pts: [number, number][], lw: number) => {
        c.beginPath();
        pts.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
        c.strokeStyle = 'rgba(20,20,30,0.55)';
        c.lineWidth = lw + 2.5;
        c.stroke();
        c.strokeStyle = 'rgba(255,255,255,0.95)';
        c.lineWidth = lw;
        c.stroke();
      };
      for (let i = 0; i < 15; i++) {
        const a = (i / 15) * Math.PI * 2 + (r() - 0.5) * 0.3;
        const pts: [number, number][] = [[cx, cy]];
        let x = cx;
        let y = cy;
        let aa = a;
        for (let s = 0; s < 20; s++) {
          aa += (r() - 0.5) * 0.35;
          const len = 25 + r() * 55;
          x += Math.cos(aa) * len;
          y += Math.sin(aa) * len;
          pts.push([x, y]);
          if (r() < 0.22) {
            const b = aa + (r() < 0.5 ? 0.7 : -0.7);
            line([[x, y], [x + Math.cos(b) * (30 + r() * 50), y + Math.sin(b) * (30 + r() * 50)]], 1.2);
          }
        }
        line(pts, 2.2 - i * 0.05);
      }
      for (let ring = 0; ring < 3; ring++) {
        const R = 26 + ring * 36 + r() * 10;
        const pts: [number, number][] = [];
        for (let i = 0; i <= 22; i++) {
          const a = (i / 22) * Math.PI * 2;
          const rr = R * (0.85 + r() * 0.3);
          pts.push([cx + Math.cos(a) * rr, cy + Math.sin(a) * rr]);
        }
        line(pts, 1.4);
      }
      const g = c.createRadialGradient(cx, cy, 0, cx, cy, 40);
      g.addColorStop(0, 'rgba(255,255,255,0.95)');
      g.addColorStop(1, 'rgba(255,255,255,0)');
      c.fillStyle = g;
      c.beginPath();
      c.arc(cx, cy, 40, 0, Math.PI * 2);
      c.fill();
    },
    seed,
  );

/** where a world point lands in the 1080x2348 frame, for a shot's camera */
export const toFrame = (cam: Cam, p: THREE.Vector3): [number, number] => {
  const c = new THREE.PerspectiveCamera(cam.fov, 1080 / 2348, 0.05, 200);
  c.position.copy(cam.pos);
  c.lookAt(cam.target);
  c.updateMatrixWorld();
  const n = p.clone().project(c);
  return [(n.x * 0.5 + 0.5) * 1080, (1 - (n.y * 0.5 + 0.5)) * 2348];
};

/** the glass cracks at `at` (frame pixels) on f0, with a white flash, and fades by f1 */
export const LensCrack: React.FC<{ f: number; scene: THREE.Scene; at: [number, number]; f0: number; f1: number; flash?: number; seed?: number }> = ({ f, scene, at, f0, f1, flash = 0.35, seed = 7 }) => {
  const mats = useMemo(
    () => ({
      crack: new THREE.MeshBasicMaterial({ map: crackTex(seed), transparent: true, depthTest: false, depthWrite: false, toneMapped: false }),
      white: new THREE.MeshBasicMaterial({ color: new THREE.Color(2.2, 2.2, 2.4), transparent: true, depthTest: false, depthWrite: false, toneMapped: false }),
    }),
    [seed],
  );
  const on = f >= f0 && f < f1;
  mats.crack.opacity = on ? clamp(1 - seg(f, f1 - 6, f1)) : 0;
  mats.white.opacity = f === f0 ? flash : f === f0 + 1 ? flash * 0.4 : 0;
  const sh = on ? Math.exp(-(f - f0) / 4) * 0.02 : 0;
  const x = (at[0] - 540) * K + sh * Math.sin(f * 3);
  const y = -(at[1] - 1174) * K + sh * Math.cos(f * 2.3);
  return createPortal(
    <>
      {mats.white.opacity > 0.001 && (
        <mesh material={mats.white} renderOrder={-30} position={[0, 0, -1]} scale={[8, 8, 1]}>
          <planeGeometry />
        </mesh>
      )}
      {mats.crack.opacity > 0.001 && (
        <mesh material={mats.crack} renderOrder={-31} position={[x, y, 0]} scale={[2160 * K, 4696 * K, 1]}>
          <planeGeometry />
        </mesh>
      )}
    </>,
    scene,
  );
};
