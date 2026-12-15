import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { MeshoptSimplifier } from 'three/addons/libs/meshopt_simplifier.module.js';
import { Flexander } from './flexander.js';
import { BlenderRig } from './rig';

// Retro Flexander: the Blender Flexander rebuilt with the rough look of an
// early-2000s console game. Same skeleton, face morphs, sockets and skirt
// cloth as the original, so any clip written for character: 'blender' works
// with character: 'retro' unchanged. What changes:
//   - every mesh is cut to a few thousand triangles (only the triangle list is
//     rebuilt; the vertices stay, so skinning, morphs and the skirt cloth still line up)
//   - textures shrink to 32-128 px, lose colour depth and are drawn with hard
//     nearest-pixel edges, no mipmaps
//   - every cut mesh but the skirt gets one flat normal per triangle (faceted),
//   - materials become simple Phong with a hard, cheap-looking highlight; no
//     normal maps, no glass, no sheen
// It is built at load time from public/flexander/flexander.min.glb, so the
// original model file is untouched. retroLook() gives a whole scene (sets,
// props) the same treatment, and RETRO holds the screen settings the stage uses.

/** Screen settings for the retro look (see kit/stage.tsx). */
export const RETRO = {
  /** fraction of the output resolution the 3D is drawn at, then blown up a little soft, like old video */
  dpr: 1 / 2,
  /** shadow map size: small, so shadow edges come out stair-stepped */
  shadowMap: 512,
  /** colour levels per channel (old consoles had 5-6 bits) */
  levels: 48,
};

/** fraction of each mesh's triangles kept (by mesh name); the hair cards and eyes keep theirs */
const KEEP: [RegExp, number][] = [
  [/HairCards|Eye|Lashes|Tongue|Bolt/, 1],
  [/Body/, 0.14],
  [/Skirt/, 0.06],
  [/Sash/, 0.08],
  [/Cuff/, 0.05],
  [/Belt/, 0.06],
  [/Laurel/, 0.18],
  [/Teeth/, 0.2],
  [/Strap|Sole|Buckle|Brooch/, 0.3],
];

/** biggest side, in pixels, each texture is cut down to (by image name) */
const TEX_PX: [RegExp, number][] = [
  [/skin_basecolor/, 128],
  [/hair/, 64],
  [/eye/, 32],
  [/lashes/, 32],
  [/sash|skirt/, 64],
  [/teeth|tongue/, 32],
];

/** textures whose empty (black) gutters are filled with the colour next to them first, so the shrunk texture has no dark lines along its seams */
const PAD = /skin_basecolor/;

/** cut meshes that get one flat normal per triangle (faceted); the skirt's normals come from its cloth */
const FACETED = /Body|Sash|Belt|Cuff|Laurel|Strap|Sole|Buckle|Brooch|Teeth/;

const keepOf = (name: string) => KEEP.find(([re]) => re.test(name))?.[1] ?? 0.25;
const pxOf = (name: string) => TEX_PX.find(([re]) => re.test(name))?.[1] ?? 64;

/** Cut a mesh's triangle list down to `keep` of it. Vertices are left alone. */
function lowPoly(mesh: THREE.Mesh, keep: number) {
  const g = mesh.geometry;
  if (keep >= 1 || !g.index) return;
  const pos = g.attributes.position;
  if (!pos || (pos as THREE.InterleavedBufferAttribute).isInterleavedBufferAttribute || pos.itemSize !== 3) return;
  const positions = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    positions[i * 3] = pos.getX(i);
    positions[i * 3 + 1] = pos.getY(i);
    positions[i * 3 + 2] = pos.getZ(i);
  }
  const src = new Uint32Array(g.index.array);
  const target = Math.max(3, Math.floor((src.length / 3) * keep) * 3);
  // seams (UV and material borders) are held in place so no cracks open up
  const [out] = MeshoptSimplifier.simplify(src, positions, 3, target, 0.05, ['LockBorder']);
  g.setIndex(new THREE.BufferAttribute(out, 1));
  g.userData.retroTris = [src.length / 3, out.length / 3];
  // faceted: every triangle gets its own flat normal. (flatShading in the
  // material works from screen-space derivatives, which break down into dark
  // streaks once triangles are smaller than the low-resolution pixels)
  if (FACETED.test(mesh.name)) {
    const flat = g.toNonIndexed();
    const smooth = flat.attributes.normal.clone();
    flat.deleteAttribute('normal');
    flat.computeVertexNormals();
    // the body's head and neck keep their smooth normals: faceted cheeks and
    // smile lines go dark in streaks as the face moves
    const sk = mesh as THREE.SkinnedMesh;
    if (sk.isSkinnedMesh && /Body/.test(mesh.name)) {
      const soft = new Set(sk.skeleton.bones.map((b, i) => (/head|neck|jaw|eye|tongue|teeth/i.test(b.name) ? i : -1)).filter((i) => i >= 0));
      const si = flat.attributes.skinIndex, sw = flat.attributes.skinWeight, n = flat.attributes.normal;
      for (let t = 0; t < n.count; t += 3) {
        let w = 0;
        for (let k = t; k < t + 3; k++) for (let c = 0; c < 4; c++) if (soft.has(si.getComponent(k, c))) w += sw.getComponent(k, c);
        if (w / 3 > 0.35) for (let k = t; k < t + 3; k++) n.setXYZ(k, smooth.getX(k), smooth.getY(k), smooth.getZ(k));
      }
    }
    flat.userData = g.userData;
    mesh.geometry = flat;
    g.dispose();
  }
}

/** A texture shrunk to `px`, its colours cut to a few levels, drawn with hard pixels. */
const crunched = new WeakMap<THREE.Texture, THREE.Texture>();
export function crunchTexture(tex: THREE.Texture, px: number, bake?: THREE.Texture | null): THREE.Texture {
  const had = crunched.get(tex);
  if (had) return had;
  const img = tex.image as (CanvasImageSource & { width: number; height: number }) | undefined;
  if (!img || !img.width) return tex;
  const s = Math.min(1, px / Math.max(img.width, img.height));
  const w = Math.max(4, Math.round(img.width * s));
  const h = Math.max(4, Math.round(img.height * s));
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d', { willReadFrequently: true })!;
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'medium';
  if (PAD.test(tex.name) || bake) {
    const big = PAD.test(tex.name) ? padded(img, w * 4, h * 4) : scaled(img, w * 4, h * 4);
    if (bake?.image) shadeInto(big, bake.image as CanvasImageSource);
    ctx.drawImage(big, 0, 0, w, h);
  } else ctx.drawImage(img, 0, 0, w, h);
  // 5 bits per channel, like a 16-bit texture of the time
  const data = ctx.getImageData(0, 0, w, h);
  const d = data.data;
  for (let i = 0; i < d.length; i += 4) {
    d[i] = Math.round(d[i] / 8.226) * 8.226;
    d[i + 1] = Math.round(d[i + 1] / 8.226) * 8.226;
    d[i + 2] = Math.round(d[i + 2] / 8.226) * 8.226;
  }
  ctx.putImageData(data, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.name = tex.name;
  t.colorSpace = tex.colorSpace;
  t.flipY = tex.flipY;
  t.wrapS = tex.wrapS;
  t.wrapT = tex.wrapT;
  t.repeat.copy(tex.repeat);
  t.offset.copy(tex.offset);
  t.channel = tex.channel;
  t.magFilter = THREE.NearestFilter;
  t.minFilter = THREE.NearestFilter;
  t.generateMipmaps = false;
  t.anisotropy = 1;
  crunched.set(tex, t);
  return t;
}

const scaled = (img: CanvasImageSource, w: number, h: number) => {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  c.getContext('2d')!.drawImage(img, 0, 0, w, h);
  return c;
};

/**
 * Paint the normal map's relief into the colour, the way textures of the time
 * had their shading painted in: creases and the edges of muscles go darker,
 * flat areas stay as they are.
 */
function shadeInto(c: HTMLCanvasElement, normal: CanvasImageSource) {
  const w = c.width, h = c.height;
  const ctx = c.getContext('2d', { willReadFrequently: true })!;
  const nd = scaled(normal, w, h).getContext('2d', { willReadFrequently: true })!.getImageData(0, 0, w, h).data;
  const data = ctx.getImageData(0, 0, w, h);
  const d = data.data;
  for (let i = 0; i < d.length; i += 4) {
    const nx = nd[i] / 127.5 - 1, ny = nd[i + 1] / 127.5 - 1, nz = nd[i + 2] / 127.5 - 1;
    const flat = Math.max(0, nz) / Math.max(1e-3, Math.hypot(nx, ny, nz));
    // a fixed light from above-left in the texture's own space adds painted highlights
    const k = Math.min(1.15, 0.42 + 0.58 * Math.pow(flat, 2.2) + 0.12 * (ny - nx * 0.5));
    d[i] *= k;
    d[i + 1] *= k;
    d[i + 2] *= k;
  }
  ctx.putImageData(data, 0, 0);
}

/** The image at w x h with its black gutters filled outward from the islands' edges. */
function padded(img: CanvasImageSource, w: number, h: number): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d', { willReadFrequently: true })!;
  ctx.drawImage(img, 0, 0, w, h);
  const data = ctx.getImageData(0, 0, w, h);
  const d = data.data;
  let filled = new Uint8Array(w * h);
  for (let i = 0; i < w * h; i++) filled[i] = d[i * 4] + d[i * 4 + 1] + d[i * 4 + 2] > 12 ? 1 : 0;
  for (let pass = 0; pass < 12; pass++) {
    const next = filled.slice();
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        const i = y * w + x;
        if (filled[i]) continue;
        let r = 0, g = 0, b = 0, n = 0;
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const xx = x + dx, yy = y + dy;
          if (xx < 0 || yy < 0 || xx >= w || yy >= h) continue;
          const j = yy * w + xx;
          if (!filled[j]) continue;
          r += d[j * 4]; g += d[j * 4 + 1]; b += d[j * 4 + 2]; n++;
        }
        if (n) {
          d[i * 4] = r / n; d[i * 4 + 1] = g / n; d[i * 4 + 2] = b / n;
          next[i] = 1;
        }
      }
    filled = next;
  }
  ctx.putImageData(data, 0, 0);
  return c;
}

type Std = THREE.MeshStandardMaterial & Partial<THREE.MeshPhysicalMaterial>;

/** Flexander's materials as cheap faceted Phong. */
function retroMaterial(m: Std): THREE.Material {
  // the skin's normal map is painted into its colour, then dropped
  const map = m.map ? crunchTexture(m.map, pxOf(m.map.name || m.name), m.name === 'Flexander_Skin' ? m.normalMap : null) : null;
  const base = {
    name: m.name,
    color: m.color.clone(),
    map,
    flatShading: false,
    side: m.side,
    alphaTest: m.alphaTest,
    transparent: false,
    depthWrite: true,
    shininess: 6,
    specular: new THREE.Color(0x1a1a1a),
  };
  switch (m.name) {
    case 'Flexander_Cornea':
      return new THREE.MeshBasicMaterial({ name: m.name, visible: false });
    case 'Flexander_Gold':
      return new THREE.MeshPhongMaterial({ ...base, color: new THREE.Color(0xc9952e), specular: new THREE.Color(0xfff0b0), shininess: 70 });
    case 'Flexander_Skin':
      // a touch of tan, like the sun-baked skin of old-console characters
      return new THREE.MeshPhongMaterial({ ...base, color: new THREE.Color(0.95, 0.83, 0.72), specular: new THREE.Color(0x2a221c), shininess: 14 });
    case 'Flexander_Hair':
      return new THREE.MeshPhongMaterial({ ...base, alphaTest: 0.5, side: THREE.DoubleSide, specular: new THREE.Color(0x111111) });
    case 'Flexander_Lashes':
      return new THREE.MeshPhongMaterial({ ...base, alphaTest: 0.4, side: THREE.DoubleSide });
    case 'Flexander_Eye':
      return new THREE.MeshPhongMaterial({ ...base, specular: new THREE.Color(0x555555), shininess: 40 });
    case 'Flexander_Leather':
      return new THREE.MeshPhongMaterial({ ...base, shininess: 12, specular: new THREE.Color(0x222222) });
    default:
      return new THREE.MeshPhongMaterial(base);
  }
}

const swapped = new WeakMap<THREE.Material, THREE.Material>();
function retroMaterials(root: THREE.Object3D) {
  root.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh) return;
    const one = (m: THREE.Material) => {
      let r = swapped.get(m);
      if (!r) {
        r = (m as Std).isMeshStandardMaterial ? retroMaterial(m as Std) : m;
        swapped.set(m, r);
      }
      return r;
    };
    mesh.material = Array.isArray(mesh.material) ? mesh.material.map(one) : one(mesh.material);
  });
}

/** Load Flexander and rebuild him in the retro style. */
export async function loadRetroFlexander(url: string): Promise<Flexander> {
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  const [gltf] = await Promise.all([loader.loadAsync(url), MeshoptSimplifier.ready]);
  // cut the meshes before Flexander is built, so his skirt cloth picks up the low-poly skirt
  gltf.scene.traverse((o: THREE.Object3D) => {
    const mesh = o as THREE.Mesh;
    if (mesh.isMesh) lowPoly(mesh, keepOf(mesh.name));
  });
  const flex = new Flexander(gltf);
  retroMaterials(flex.root);
  flex.root.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (mesh.isMesh) mesh.receiveShadow = false; // no self-shadowing on the body, just a cast shadow on the floor
  });
  return flex;
}

let loading: Promise<BlenderRig> | null = null;
/** The retro Flexander as a BlenderRig (the same interface the clips pose). */
export const loadRetroRig = (url: string) => (loading ??= loadRetroFlexander(url).then((f) => new BlenderRig(f)));

/**
 * Give everything else in a scene the same treatment: textures shrunk and
 * hard-edged, standard materials faceted, lights with small blocky shadow
 * maps. Safe to call every frame (each material and light is done once).
 */
const looked = new WeakSet<object>();
export function retroLook(scene: THREE.Object3D) {
  scene.traverse((o) => {
    const light = o as THREE.DirectionalLight;
    if (light.isLight && light.shadow && !looked.has(light)) {
      looked.add(light);
      light.shadow.mapSize.set(RETRO.shadowMap, RETRO.shadowMap);
      light.shadow.radius = 0;
      light.shadow.map?.dispose();
      light.shadow.map = null as unknown as THREE.WebGLRenderTarget;
    }
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh) return;
    const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    for (const m of mats as Std[]) {
      if (!m || looked.has(m)) continue;
      looked.add(m);
      let changed = false;
      for (const key of ['map', 'emissiveMap', 'roughnessMap', 'metalnessMap', 'aoMap', 'alphaMap'] as const) {
        const t = m[key] as THREE.Texture | null | undefined;
        if (t && t.image && !(t as THREE.VideoTexture).isVideoTexture && !(t as THREE.DataTexture).isDataTexture) {
          (m as unknown as Record<string, THREE.Texture>)[key] = crunchTexture(t, key === 'map' ? 64 : 32);
          changed = true;
        }
      }
      if (m.normalMap) {
        m.normalMap = null;
        changed = true;
      }
      if (m.isMeshStandardMaterial && !m.flatShading) {
        m.flatShading = true;
        changed = true;
      }
      if (changed) m.needsUpdate = true;
    }
  });
}
