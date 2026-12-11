// Types for flexander.js, the module exported from Blender with the model (see claude/FLEXANDER-3D.md).
import * as THREE from 'three';

export declare class SkirtCloth {
  ok: boolean;
  mesh: THREE.Mesh;
  /** per row, top (0) to hem: how hard each row is pulled back to the skinned pose every step */
  stiff: number[];
  /** the height the hem lies on instead of swinging below it */
  floor: number;
  reset(): void;
  step(dt: number): void;
}

export declare class Flexander {
  constructor(gltf: { scene: THREE.Group; animations: THREE.AnimationClip[] });
  root: THREE.Group;
  bones: Record<string, THREE.Bone>;
  head: THREE.Bone;
  sockets: { handL: THREE.Object3D; handR: THREE.Object3D };
  eyes: THREE.Object3D[];
  skirt: SkirtCloth;
  grip: { l: number; r: number };
  _gripBones: { l: [THREE.Bone, THREE.Quaternion][]; r: [THREE.Bone, THREE.Quaternion][] };
  setMorph(name: string, v: number): void;
}

export declare function loadFlexander(url: string): Promise<Flexander>;
