// flexander.js: load Flexander (flexander.min.glb or flexander.glb) into any three.js scene and animate him.
//
//   import { loadFlexander } from './flexander.js';
//   const flex = await loadFlexander('flexander.min.glb'); // or new Flexander(gltf) if you load it yourself
//   scene.add(flex.root);
//   flex.play('Run');                 // Idle, Walk, Run (loops), Flex (plays once)
//   flex.face('Smile');               // Smile, Neutral, Grin, or { Smile: 0.5, BrowsUp: 1 }
//   flex.lookAt(camera.position);     // head + eyes follow a point; null to look ahead
//   // every frame, real time:
//   flex.update(delta);
//   // or frame-exact (Remotion, video export): same frame -> same pose and same skirt
//   flex.setTime(frame / fps);
//
// Body: 53 joints (flex.bones.thigh_l ...). Face morphs: Smile, Grin, BlinkL, BlinkR, JawOpen, BrowsUp.
// Props: flex.attach(dumbbell, 'handR') parents an object to the right palm socket (handle along the
// socket's local X axis, centred on it); flex.grip.r = 1 closes that hand around it.
// Sandal straps are skinned to the skin under them, so they stay put on the shin and ankle in any pose.
// The skirt is simulated as cloth: a cage of particles pinned at the waist, kept in its pleated shape,
// and pushed out by spheres fitted to each thigh, so the legs move it instead of poking through.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';

export const WALK_SPEED = 1.282;   // m/s the ground should move under the in-place Walk clip
export const RUN_SPEED = 3.833;    // same for Run
export const LOOPS = ['Idle', 'Walk', 'Run'];
const CURL = [['01', 70], ['02', 92], ['03', 60]], THUMB = [['01', 18], ['02', 28], ['03', 22]];
const _X = new THREE.Vector3(1, 0, 0);

// Thigh cross-sections measured from Flexander's mesh at rest (three.js world coords x, y, z, radius).
const THIGH = {
  l: [[0.1119, 0.8993, 0.0392, 0.1034], [0.1155, 0.8636, 0.0429, 0.1088], [0.1178, 0.8275, 0.0432, 0.1121],
      [0.1193, 0.7913, 0.0435, 0.1131], [0.1211, 0.7551, 0.0428, 0.1109], [0.1206, 0.7189, 0.0443, 0.1072],
      [0.1244, 0.6828, 0.0436, 0.0979], [0.1285, 0.6466, 0.0411, 0.0811], [0.1334, 0.6105, 0.0386, 0.0718],
      [0.1404, 0.5740, 0.0288, 0.0780], [0.1544, 0.5377, 0.0157, 0.0768]],
};
THIGH.r = THIGH.l.map(([x, y, z, r]) => [-x, y, z, r]);

export async function loadFlexander(url, { onProgress } = {}) {
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  const gltf = await loader.loadAsync(url, onProgress);
  return new Flexander(gltf);
}

export class Flexander {
  constructor(gltf) {
    this.root = gltf.scene;
    this.clips = gltf.animations;
    this.morphMeshes = [];
    this.bones = {};
    this.root.traverse(o => {
      if (o.isBone) this.bones[o.name] = o;
      if (!o.isMesh) return;
      o.castShadow = o.receiveShadow = true;
      o.frustumCulled = false;
      const m = o.material;
      if (m.name === 'Flexander_Hair') Object.assign(m, { transparent: false, depthWrite: true, alphaTest: 0.42, alphaToCoverage: true, side: THREE.DoubleSide });
      if (m.name === 'Flexander_Lashes') { Object.assign(m, { transparent: false, depthWrite: true, alphaTest: 0.25, alphaToCoverage: true, side: THREE.DoubleSide }); o.castShadow = false; }
      if (m.name === 'Flexander_Cornea') { Object.assign(m, { transmission: 1, roughness: 0.03, thickness: 0, ior: 1.376 }); o.castShadow = false; }
      if (m.name === 'Flexander_Skin' && 'sheen' in m) { m.sheen = 0.3; m.sheenRoughness = 0.6; m.sheenColor = new THREE.Color(0xffc2a6); }
      m.needsUpdate = true;
      if (o.morphTargetDictionary) { o.morphTargetInfluences.fill(0); this.morphMeshes.push(o); }
    });
    this.head = this.bones.head;
    this.sockets = { handL: this.root.getObjectByName('FlexanderHandSocket_L'), handR: this.root.getObjectByName('FlexanderHandSocket_R') };
    this.grip = { l: 0, r: 0 };
    // grip = an absolute curled pose per finger joint (bind pose + curl), blended in by grip weight
    this._gripBones = { l: [], r: [] };
    const curled = (b, deg) => [b, b.quaternion.clone().multiply(new THREE.Quaternion().setFromAxisAngle(_X, deg * Math.PI / 180))];
    for (const side of ['l', 'r']) {
      for (const f of ['index', 'middle', 'ring', 'pinky']) for (const [j, a] of CURL) { const b = this.bones[`${f}_${j}_${side}`]; if (b) this._gripBones[side].push(curled(b, a)); }
      for (const [j, a] of THUMB) { const b = this.bones[`thumb_${j}_${side}`]; if (b) this._gripBones[side].push(curled(b, a)); }
    }
    // bones changed after the mixer (head look, grip) are put back before the next mixer step:
    // the mixer only rewrites a bone when its clip value changes, so changes would otherwise pile up
    this._held = [];
    this.eyes = ['FlexanderEyeL', 'FlexanderEyeR'].map(n => this.root.getObjectByName(n));
    this.root.updateMatrixWorld(true);
    const fwdOf = obj => new THREE.Vector3(0, 0, 1).applyQuaternion(obj.getWorldQuaternion(new THREE.Quaternion()).invert());
    this.headFwd = fwdOf(this.head);
    this.eyeFwd = this.eyes.map(fwdOf);
    this.eyeRest = this.eyes.map(e => e.quaternion.clone());
    this.skirt = new SkirtCloth(this.root);

    this.mixer = new THREE.AnimationMixer(this.root);
    this.actions = {};
    for (const c of this.clips) {
      const a = this.mixer.clipAction(c);
      if (!LOOPS.includes(c.name)) { a.setLoop(THREE.LoopOnce, 1); a.clampWhenFinished = true; }
      this.actions[c.name] = a;
    }
    this.loop = 'Idle';
    this.current = this.actions.Idle;
    this.current.play();
    this.mixer.addEventListener('finished', e => { if (e.action === this.current && !LOOPS.includes(e.action.getClip().name)) this.play(this.loop); });

    this.faceTarget = { Smile: 1 };
    this.faceNow = { Smile: 1, Grin: 0, JawOpen: 0, BrowsUp: 0 };
    this.autoBlink = true;
    this.target = null;
    this.headOff = new THREE.Quaternion();
    this.eyeOff = this.eyes.map(() => new THREE.Quaternion());
    this.saccade = new THREE.Vector3();
    this._nextSaccade = 0.8; this._nextBlink = 1.4; this._blinkT = -1; this._time = 0;
    this._face(0, false, 0);
  }

  /** Cross-fade to a clip. Clips that are not loops play once, then he returns to the last loop. */
  play(name, fade = 0.35) {
    const next = this.actions[name];
    if (!next) return;
    if (next === this.current) { if (!LOOPS.includes(name)) next.reset().play(); return; }
    next.reset().setEffectiveWeight(1).play();
    this.current.crossFadeTo(next, fade, false);
    this.current = next;
    if (LOOPS.includes(name)) this.loop = name;
  }

  /** 'Smile' | 'Neutral' | 'Grin', or weights such as { Smile: 0.6, BrowsUp: 0.4 }. */
  face(f) {
    this.faceTarget = typeof f === 'string' ? ({ Smile: { Smile: 1 }, Grin: { Grin: 1 }, Neutral: {} })[f] || {} : f;
  }

  /** A Vector3 to look at (kept by reference, so a camera position follows the camera), or null. */
  lookAt(v) { this.target = v; }

  setMorph(name, v) {
    for (const m of this.morphMeshes) { const i = m.morphTargetDictionary[name]; if (i !== undefined) m.morphTargetInfluences[i] = v; }
  }

  get walkWeight() { const w = this.actions.Walk; return w && w.isRunning() ? w.getEffectiveWeight() : 0; }
  get runWeight() { const w = this.actions.Run; return w && w.isRunning() ? w.getEffectiveWeight() : 0; }
  /** m/s to move the world (or him) so the in-place Walk/Run clips do not slide. */
  get groundSpeed() { return WALK_SPEED * this.walkWeight + RUN_SPEED * this.runWeight; }

  /** Parent a prop to a palm socket ('handL' or 'handR'). */
  attach(obj, where = 'handR') { const s = this.sockets[where]; if (s) s.add(obj); return obj; }

  _hold(b) { this._held.push([b, b.quaternion.clone()]); }
  _release() {
    for (let i = this._held.length - 1; i >= 0; i--) this._held[i][0].quaternion.copy(this._held[i][1]);
    this._held.length = 0;
  }

  _applyGrip() {
    for (const side of ['l', 'r']) {
      const g = Math.min(1, Math.max(0, this.grip[side] || 0));
      if (!g) continue;
      for (const [b, target] of this._gripBones[side]) { this._hold(b); b.quaternion.slerp(target, g); }
    }
  }

  /** Real-time step. */
  update(dt) {
    dt = Math.min(dt, 0.05);
    this._time += dt;
    this._release();
    this.mixer.update(dt);
    this._applyGrip();
    this._face(dt, true);
    this._look(dt);
    this.skirt.step(dt);
  }

  /** Frame-exact pose at time t (seconds) of the current clip, e.g. flex.setTime(frame / fps).
   *  The skirt is re-simulated over the second before t, so any frame can be rendered on its own. */
  setTime(t, warmup = 1.0) {
    const dtFix = 1 / 60;
    const t0 = Math.max(0, t - warmup);
    this._release();
    this.mixer.setTime(t0);
    this.root.updateMatrixWorld(true);
    this.skirt.reset();
    for (let tt = t0 + dtFix; tt <= t + 1e-6; tt += dtFix) {
      this._release();
      this.mixer.setTime(tt);
      this._applyGrip();
      this.root.updateMatrixWorld(true);
      this.skirt.step(dtFix);
    }
    this._release();
    this.mixer.setTime(t);
    this._applyGrip();
    this._time = t;
    this._face(0, false, t);
    this._look(1);
    this.skirt.step(0);
  }

  _face(dt, live, t = this._time) {
    const k = live ? 1 - Math.exp(-dt * 7) : 1;
    for (const n of ['Smile', 'Grin', 'JawOpen', 'BrowsUp']) {
      this.faceNow[n] += ((this.faceTarget[n] || 0) - this.faceNow[n]) * k;
      this.setMorph(n, this.faceNow[n]);
    }
    let b = 0;
    if (this.autoBlink) {
      if (live) {
        this._nextBlink -= dt;
        if (this._nextBlink <= 0) { this._blinkT = 0; this._nextBlink = 1.8 + Math.random() * 4.2; }
        if (this._blinkT >= 0) { this._blinkT += dt; if (this._blinkT > 0.2) this._blinkT = -1; }
      } else {
        const p = (t % 3.7) - 3.5;                   // deterministic: one blink every 3.7 s
        this._blinkT = p >= 0 ? p : -1;
      }
      const bt = this._blinkT;
      if (bt >= 0) b = bt < 0.07 ? bt / 0.07 : Math.max(0, 1 - (bt - 0.07) / 0.12);
    }
    this.setMorph('BlinkL', b);
    this.setMorph('BlinkR', b);
  }

  _look(dt) {
    this.root.updateMatrixWorld(true);
    const head = this.head;
    const ahead = head.getWorldPosition(new THREE.Vector3())
      .add(this.headFwd.clone().applyQuaternion(head.getWorldQuaternion(new THREE.Quaternion())).multiplyScalar(2.5));
    const tgt = this.target || ahead;
    const want = this.target ? aimOffset(head, this.headFwd, tgt, 0.4, 0.6) : new THREE.Quaternion();
    this.headOff.slerp(want, 1 - Math.exp(-dt * 3));
    this._hold(head);
    applyWorld(head, this.headOff);
    this._nextSaccade -= dt;
    if (this._nextSaccade <= 0) {
      this.saccade.set((Math.random() - 0.5) * 0.12, (Math.random() - 0.5) * 0.06, 0);
      this._nextSaccade = 0.5 + Math.random() * 1.8;
    }
    const eyeTarget = tgt.clone().add(this.saccade);
    this.eyes.forEach((e, i) => {
      e.quaternion.copy(this.eyeRest[i]);
      e.updateMatrixWorld(true);
      this.eyeOff[i].slerp(aimOffset(e, this.eyeFwd[i], eyeTarget, 0.42, 1), 1 - Math.exp(-dt * 22));
      applyWorld(e, this.eyeOff[i]);
    });
  }
}

const _qa = new THREE.Quaternion(), _qb = new THREE.Quaternion();
const _va = new THREE.Vector3(), _vb = new THREE.Vector3(), _vc = new THREE.Vector3();
function aimOffset(obj, fwdLocal, target, maxAng, weight) {
  const fwd = _va.copy(fwdLocal).applyQuaternion(obj.getWorldQuaternion(_qa)).normalize();
  const dir = _vb.copy(target).sub(obj.getWorldPosition(_vc)).normalize();
  if (fwd.dot(dir) < -0.1) return new THREE.Quaternion();
  const q = new THREE.Quaternion().setFromUnitVectors(fwd, dir);
  const ang = 2 * Math.acos(Math.min(1, Math.abs(q.w)));
  return ang < 1e-5 ? new THREE.Quaternion() : new THREE.Quaternion().slerp(q, Math.min(1, maxAng / ang) * weight);
}
function applyWorld(obj, off) {
  const pw = obj.parent.getWorldQuaternion(_qa).invert();
  obj.quaternion.copy(pw.multiply(off.clone().multiply(obj.getWorldQuaternion(_qb))));
  obj.updateMatrixWorld(true);
}

// ---------------------------------------------------------------- skirt cloth
export class SkirtCloth {
  constructor(root, { K = 56, J = 12, margin = 0.03, floor = 0 } = {}) {
    let src = null;
    root.traverse(o => { if (o.isSkinnedMesh && o.material && o.material.name === 'Flexander_Skirt') src = o; });
    this.pelvis = root.getObjectByName('pelvis');
    this.ok = !!(src && this.pelvis);
    if (!this.ok) return;
    root.updateMatrixWorld(true);
    const g = src.geometry, pa = g.attributes.position, na = g.attributes.normal, n = pa.count;
    const W0 = src.matrixWorld, P0i = this.pelvis.matrixWorld.clone().invert();
    const loc = new Float32Array(n * 3), nloc = new Float32Array(n * 3), wp = new Float32Array(n * 3);
    const v = new THREE.Vector3();
    const nW = new THREE.Matrix3().getNormalMatrix(W0), nP = new THREE.Matrix3().getNormalMatrix(P0i);
    let yTop = -1e9, yHem = 1e9;
    for (let i = 0; i < n; i++) {
      v.fromBufferAttribute(pa, i).applyMatrix4(W0); v.toArray(wp, i * 3);
      yTop = Math.max(yTop, v.y); yHem = Math.min(yHem, v.y);
      v.applyMatrix4(P0i).toArray(loc, i * 3);
      v.fromBufferAttribute(na, i).applyMatrix3(nW).applyMatrix3(nP).normalize().toArray(nloc, i * 3);
    }
    let cx = 0, cz = 0, cnt = 0;
    for (let i = 0; i < n; i++) if (wp[i * 3 + 1] > yTop - 0.012) { cx += wp[i * 3]; cz += wp[i * 3 + 2]; cnt++; }
    cx /= cnt; cz /= cnt;
    const H = yTop - yHem, N = K * J;
    const k0 = new Uint16Array(n), j0 = new Uint8Array(n), fk = new Float32Array(n), fj = new Float32Array(n);
    const rad = new Float32Array(N);
    for (let i = 0; i < n; i++) {
      const x = wp[i * 3] - cx, y = wp[i * 3 + 1], z = wp[i * 3 + 2] - cz;
      const ph = ((Math.atan2(x, z) / (2 * Math.PI)) + 1) % 1 * K;
      const t = Math.min(1, Math.max(0, (yTop - y) / H)) * (J - 1);
      const jj = Math.min(J - 2, Math.floor(t));
      k0[i] = Math.floor(ph) % K; fk[i] = ph - Math.floor(ph); j0[i] = jj; fj[i] = t - jj;
      const b = (Math.round(ph) % K) * J + Math.round(t);
      rad[b] = Math.max(rad[b], Math.hypot(x, z));
    }
    const nodeLoc = new Float32Array(N * 3);
    for (let k = 0; k < K; k++) for (let j = 0; j < J; j++) {
      let r = rad[k * J + j];
      for (let d = 1; !r && d < J; d++) r = rad[k * J + Math.max(0, j - d)];
      const ph = 2 * Math.PI * k / K;
      v.set(cx + r * Math.sin(ph), yTop - H * j / (J - 1), cz + r * Math.cos(ph)).applyMatrix4(P0i).toArray(nodeLoc, (k * J + j) * 3);
    }
    const dist = (a, b) => Math.hypot(nodeLoc[a * 3] - nodeLoc[b * 3], nodeLoc[a * 3 + 1] - nodeLoc[b * 3 + 1], nodeLoc[a * 3 + 2] - nodeLoc[b * 3 + 2]);
    this.Lv = new Float32Array(N); this.Lh = new Float32Array(N);
    for (let k = 0; k < K; k++) for (let j = 0; j < J; j++) {
      if (j < J - 1) this.Lv[k * J + j] = dist(k * J + j, k * J + j + 1);
      this.Lh[k * J + j] = dist(k * J + j, ((k + 1) % K) * J + j);
    }
    Object.assign(this, { K, J, N, n, margin, floor, loc, nloc, k0, j0, fk, fj, nodeLoc });
    this.damp = 0.94;
    this.stiff = Array.from({ length: J }, (_, j) => (j === 0 ? 1 : 0.36 - 0.29 * (j - 1) / (J - 2)));
    this.pos = new Float32Array(N * 3); this.prev = new Float32Array(N * 3); this.tgt = new Float32Array(N * 3);
    this.F = new THREE.Matrix4(); this.FN = new THREE.Matrix3();
    this._targets();
    this.pos.set(this.tgt); this.prev.set(this.tgt);

    // spheres fitted to each thigh, carried by the thigh bones
    this.spheres = [];
    for (const side of ['l', 'r']) {
      const bone = root.getObjectByName('thigh_' + side);
      const inv = bone.matrixWorld.clone().invert();
      for (const [x, y, z, r] of THIGH[side]) this.spheres.push({ bone, local: new THREE.Vector3(x, y, z).applyMatrix4(inv), r, c: new THREE.Vector3() });
    }
    // the cloth never has to sit further from a sphere than it does at rest (no bulge at rest)
    const S = this.spheres.length;
    this.rest0 = new Float32Array(N * S);
    this._spheres();
    for (let i = 0; i < N; i++) for (let s = 0; s < S; s++) {
      const c = this.spheres[s].c;
      this.rest0[i * S + s] = Math.hypot(this.pos[i * 3] - c.x, this.pos[i * 3 + 1] - c.y, this.pos[i * 3 + 2] - c.z);
    }
    // which side of each sphere every node sits on at rest, in the thigh bone's own frame: a leg swung hard through the cloth must not leave it behind the leg
    this.restDir = new Float32Array(N * S * 3);
    const rd = new THREE.Vector3(), qi = new THREE.Quaternion();
    for (let s = 0; s < S; s++) {
      qi.copy(this.spheres[s].q).invert();
      for (let i = 0; i < N; i++) {
        rd.set(this.pos[i * 3] - this.spheres[s].c.x, this.pos[i * 3 + 1] - this.spheres[s].c.y, this.pos[i * 3 + 2] - this.spheres[s].c.z);
        if (rd.lengthSq() < 1e-10) rd.set(0, 0, 1);
        rd.normalize().applyQuaternion(qi).toArray(this.restDir, (i * S + s) * 3);
      }
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(n * 3), 3).setUsage(THREE.DynamicDrawUsage));
    if (g.attributes.uv) geo.setAttribute('uv', g.attributes.uv);
    geo.setIndex(g.index);
    this.mesh = new THREE.Mesh(geo, src.material);
    this.mesh.name = 'FlexanderSkirtCloth';
    this.mesh.castShadow = this.mesh.receiveShadow = true;
    this.mesh.frustumCulled = false;
    this.mesh.matrixAutoUpdate = false;
    // the cloth mesh is written in world space: keep it at the root's parent level
    src.visible = false;
    src.parent.add(this.mesh);
    this.parentInv = new THREE.Matrix4();
    this.step(0);
  }

  _targets() {
    this.F.copy(this.pelvis.matrixWorld);
    const v = new THREE.Vector3();
    for (let i = 0; i < this.N; i++) v.fromArray(this.nodeLoc, i * 3).applyMatrix4(this.F).toArray(this.tgt, i * 3);
  }
  _spheres() { for (const s of this.spheres) { s.c.copy(s.local).applyMatrix4(s.bone.matrixWorld); s.q = s.q || new THREE.Quaternion(); s.bone.getWorldQuaternion(s.q); } }

  reset() {
    if (!this.ok) return;
    this._targets();
    this.pos.set(this.tgt); this.prev.set(this.tgt);
  }

  _link(i1, i2, L, pin, lo, hi) {
    const p = this.pos, a = i1 * 3, b = i2 * 3;
    const dx = p[b] - p[a], dy = p[b + 1] - p[a + 1], dz = p[b + 2] - p[a + 2];
    const d = Math.hypot(dx, dy, dz) || 1e-9;
    let goal = L;
    if (lo) { if (d < L * lo) goal = L * lo; else if (d > L * hi) goal = L * hi; else return; }
    const f = (d - goal) / d;
    if (pin) { p[b] -= dx * f; p[b + 1] -= dy * f; p[b + 2] -= dz * f; return; }
    p[a] += dx * f * 0.5; p[a + 1] += dy * f * 0.5; p[a + 2] += dz * f * 0.5;
    p[b] -= dx * f * 0.5; p[b + 1] -= dy * f * 0.5; p[b + 2] -= dz * f * 0.5;
  }

  _collide() {
    const { K, J, pos, spheres, rest0, restDir, margin } = this, S = spheres.length;
    const rd = this._rd || (this._rd = new THREE.Vector3());
    for (let s = 0; s < S; s++) {
      const { c, r, q } = spheres[s];
      for (let k = 0; k < K; k++) for (let j = 1; j < J; j++) {
        const node = k * J + j, i = node * 3;
        const dx = pos[i] - c.x, dy = pos[i + 1] - c.y, dz = pos[i + 2] - c.z;
        const d = Math.hypot(dx, dy, dz);
        const allow = Math.min(r + margin, rest0[node * S + s] - 0.002);
        if (d < allow) {
          let ux = d > 1e-6 ? dx / d : 0, uy = d > 1e-6 ? dy / d : 0, uz = d > 1e-6 ? dz / d : 1;
          // carried through the sphere to its far side (a fast leg): put it back on the side it sits on at rest
          const b = (node * S + s) * 3;
          rd.set(restDir[b], restDir[b + 1], restDir[b + 2]).applyQuaternion(q);
          if (ux * rd.x + uy * rd.y + uz * rd.z < 0.2) { ux = rd.x; uy = rd.y; uz = rd.z; }
          pos[i] = c.x + ux * allow; pos[i + 1] = c.y + uy * allow; pos[i + 2] = c.z + uz * allow;
        }
      }
    }
    // the floor: a hem swung down past it (splits, a hard landing) lies on it and keeps no speed into it
    const fy = this.floor + 0.012, prev = this.prev;
    for (let k = 0; k < K; k++) for (let j = 1; j < J; j++) {
      const i = (k * J + j) * 3;
      if (pos[i + 1] < fy) { pos[i + 1] = fy; prev[i + 1] = fy; prev[i] += (pos[i] - prev[i]) * 0.4; prev[i + 2] += (pos[i + 2] - prev[i + 2]) * 0.4; }
    }
  }

  step(dt) {
    if (!this.ok) return;
    const { K, J, pos, prev, tgt, stiff } = this;
    this._targets();
    this._spheres();
    if (dt > 0) {
      const steps = 2, h = Math.min(dt, 1 / 30) / steps, g2 = -9.8 * h * h;
      for (let s = 0; s < steps; s++) {
        for (let k = 0; k < K; k++) for (let j = 0; j < J; j++) {
          const i = (k * J + j) * 3;
          for (let c = 0; c < 3; c++) {
            if (j === 0) { pos[i + c] = prev[i + c] = tgt[i + c]; continue; }
            const x = pos[i + c];
            const nx = x + (x - prev[i + c]) * this.damp + (c === 1 ? g2 : 0);
            prev[i + c] = x;
            pos[i + c] = nx + (tgt[i + c] - nx) * stiff[j];
          }
        }
        for (let it = 0; it < 4; it++) {
          for (let k = 0; k < K; k++) for (let j = 0; j < J - 1; j++) this._link(k * J + j, k * J + j + 1, this.Lv[k * J + j], j === 0, 0, 0);
          for (let j = 1; j < J; j++) for (let k = 0; k < K; k++) this._link(k * J + j, ((k + 1) % K) * J + j, this.Lh[k * J + j], false, 0.85, 1.15);
          this._collide();
        }
      }
    } else {
      this._collide();
    }
    // drive the full-detail skirt from the cage
    const { n, loc, nloc, k0, j0, fk, fj, mesh } = this;
    this.parentInv.copy(mesh.parent.matrixWorld).invert();
    const M = new THREE.Matrix4().multiplyMatrices(this.parentInv, this.F), e = M.elements;
    const ne = this.FN.getNormalMatrix(M).elements;
    const D = new Float32Array(3);
    const pinv = this.parentInv.elements;
    const P = mesh.geometry.attributes.position.array, NR = mesh.geometry.attributes.normal.array;
    for (let i = 0; i < n; i++) {
      const i3 = i * 3, lx = loc[i3], ly = loc[i3 + 1], lz = loc[i3 + 2];
      const ka = k0[i], kb = (ka + 1) % K, ja = j0[i], jb = ja + 1, u = fk[i], w = fj[i];
      const q00 = (ka * J + ja) * 3, q10 = (kb * J + ja) * 3, q01 = (ka * J + jb) * 3, q11 = (kb * J + jb) * 3;
      const w00 = (1 - u) * (1 - w), w10 = u * (1 - w), w01 = (1 - u) * w, w11 = u * w;
      for (let c = 0; c < 3; c++) {
        D[c] = w00 * (pos[q00 + c] - tgt[q00 + c]) + w10 * (pos[q10 + c] - tgt[q10 + c])
          + w01 * (pos[q01 + c] - tgt[q01 + c]) + w11 * (pos[q11 + c] - tgt[q11 + c]);
      }
      for (let c = 0; c < 3; c++) {
        P[i3 + c] = e[c] * lx + e[4 + c] * ly + e[8 + c] * lz + e[12 + c]
          + pinv[c] * D[0] + pinv[4 + c] * D[1] + pinv[8 + c] * D[2];
        NR[i3 + c] = ne[c] * nloc[i3] + ne[3 + c] * nloc[i3 + 1] + ne[6 + c] * nloc[i3 + 2];
      }
    }
    mesh.geometry.attributes.position.needsUpdate = true;
    mesh.geometry.attributes.normal.needsUpdate = true;
  }
}
