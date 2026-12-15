// Types for three's bundled copy of meshoptimizer's simplifier (only what blender/retro.ts uses).
declare module 'three/addons/libs/meshopt_simplifier.module.js' {
  export const MeshoptSimplifier: {
    ready: Promise<void>;
    supported: boolean;
    simplify(indices: Uint32Array, positions: Float32Array, stride: number, targetIndexCount: number, targetError: number, flags?: ('LockBorder' | 'Sparse' | 'ErrorAbsolute' | 'Prune')[]): [Uint32Array, number];
  };
}
