import * as THREE from 'three';
import type { Flexander } from '../blender/flexander';

/**
 * Cream shorts under the tunic. The Blender body is bare under the skirt, so a skirt that rides up
 * (sitting, lying, a fall) would show it. This is a shell of the body's own hips and upper thighs, a
 * hair outside the skin and skinned to the same bones, so it follows every pose and never needs
 * fitting. It is hidden under the skirt whenever the skirt hangs.
 */
export const addShorts = (flex: Flexander, color = '#EFE6CF') => {
  if (flex.root.getObjectByName('ShortsShell')) return;
  let body: THREE.SkinnedMesh | undefined;
  flex.root.traverse((o) => {
    if ((o as THREE.SkinnedMesh).isSkinnedMesh && o.name === 'FlexanderBody') body = o as THREE.SkinnedMesh;
  });
  if (!body) return;
  const g = body.geometry;
  const pos = g.getAttribute('position');
  const nor = g.getAttribute('normal');
  const ji = g.getAttribute('skinIndex');
  const jw = g.getAttribute('skinWeight');
  const index = g.getIndex();
  if (!index || !ji || !jw) return;
  const names = body.skeleton.bones.map((b) => b.name);
  // where the hip and the knee are at rest (mesh space)
  const rest = (n: string) => {
    const i = names.indexOf(n);
    return new THREE.Vector3().setFromMatrixPosition(body!.skeleton.boneInverses[i].clone().invert());
  };
  const hipY = rest('thigh_l').y;
  const kneeY = rest('calf_l').y;
  const hem = hipY - 0.5 * (hipY - kneeY); // mid thigh
  const top = hipY + 0.1; // under the belt
  const want = new Set(['pelvis', 'thigh_l', 'thigh_r']);
  const ok = new Map<number, boolean>();
  const test = (v: number) => {
    let r = ok.get(v);
    if (r === undefined) {
      let best = 0;
      let bw = -1;
      for (let k = 0; k < 4; k++) {
        const w = jw.getComponent(v, k);
        if (w > bw) {
          bw = w;
          best = ji.getComponent(v, k);
        }
      }
      const y = pos.getY(v);
      r = want.has(names[best]) && y >= hem && y <= top;
      ok.set(v, r);
    }
    return r;
  };
  const remap = new Map<number, number>();
  const P: number[] = [];
  const N: number[] = [];
  const SI: number[] = [];
  const SW: number[] = [];
  const IDX: number[] = [];
  const take = (v: number) => {
    let n = remap.get(v);
    if (n === undefined) {
      n = remap.size;
      remap.set(v, n);
      const o = 0.006; // a hair outside the skin
      P.push(pos.getX(v) + nor.getX(v) * o, pos.getY(v) + nor.getY(v) * o, pos.getZ(v) + nor.getZ(v) * o);
      N.push(nor.getX(v), nor.getY(v), nor.getZ(v));
      for (let k = 0; k < 4; k++) {
        SI.push(ji.getComponent(v, k));
        SW.push(jw.getComponent(v, k));
      }
    }
    return n;
  };
  for (let t = 0; t < index.count; t += 3) {
    const a = index.getX(t);
    const b = index.getX(t + 1);
    const c = index.getX(t + 2);
    if (test(a) && test(b) && test(c)) IDX.push(take(a), take(b), take(c));
  }
  if (!IDX.length) return;
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
  geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(SI, 4));
  geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(SW, 4));
  geo.setIndex(IDX);
  const shell = new THREE.SkinnedMesh(geo, new THREE.MeshStandardMaterial({ color, roughness: 0.85, metalness: 0 }));
  shell.name = 'ShortsShell';
  shell.position.copy(body.position);
  shell.quaternion.copy(body.quaternion);
  shell.scale.copy(body.scale);
  shell.bindMode = body.bindMode;
  shell.bind(body.skeleton, body.bindMatrix);
  shell.frustumCulled = false;
  shell.castShadow = false;
  shell.receiveShadow = true;
  (body.parent ?? flex.root).add(shell);
};

/** Tints his hands (and the fingers) a colour, fading in at the wrist: bare taped-up fists, say. */
export const paintHands = (flex: Flexander, color: string) => {
  let body: THREE.SkinnedMesh | undefined;
  flex.root.traverse((o) => {
    if ((o as THREE.SkinnedMesh).isSkinnedMesh && o.name === 'FlexanderBody') body = o as THREE.SkinnedMesh;
  });
  if (!body || body.userData.handsPainted) return;
  const g = body.geometry;
  const ji = g.getAttribute('skinIndex');
  const jw = g.getAttribute('skinWeight');
  if (!ji || !jw) return;
  const names = body.skeleton.bones.map((b) => b.name);
  const isHand = names.map((n) => /^(hand|thumb|index|middle|ring|pinky)_/.test(n));
  const tint = new THREE.Color(color);
  const n = ji.count;
  const old = g.getAttribute('color');
  const col = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    let w = 0;
    for (let k = 0; k < 4; k++) if (isHand[ji.getComponent(i, k)]) w += jw.getComponent(i, k);
    w = Math.min(1, w * 1.15);
    const base = old ? [old.getX(i), old.getY(i), old.getZ(i)] : [1, 1, 1];
    col[i * 3] = base[0] * (1 + (tint.r - 1) * w);
    col[i * 3 + 1] = base[1] * (1 + (tint.g - 1) * w);
    col[i * 3 + 2] = base[2] * (1 + (tint.b - 1) * w);
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const mats = Array.isArray(body.material) ? body.material : [body.material];
  const fresh = mats.map((m) => {
    const c = m.clone() as THREE.MeshStandardMaterial;
    c.vertexColors = true;
    c.needsUpdate = true;
    return c;
  });
  body.material = Array.isArray(body.material) ? fresh : fresh[0];
  body.userData.handsPainted = true;
};
