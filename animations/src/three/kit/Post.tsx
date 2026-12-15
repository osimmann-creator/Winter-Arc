import { useFrame, useThree } from '@react-three/fiber';
import { BlendFunction, BloomEffect, BrightnessContrastEffect, Effect, ChromaticAberrationEffect, EffectComposer, EffectPass, HueSaturationEffect, KernelSize, RenderPass, ToneMappingEffect, ToneMappingMode, VignetteEffect } from 'postprocessing';
import { useLayoutEffect, useMemo } from 'react';
import * as THREE from 'three';
import { REEL_LUT } from './reelLut';

// Film finish: HDR bloom on the sun, chrome and gold; a touch of chromatic
// aberration on impacts; vignette; ACES tone mapping. The plaque has its own
// scene, drawn over the world before the effects so it blooms with it.

// The retro finish (look: 'retro'): drawn at a third of the resolution, it
// cuts colour depth with a 4x4 ordered dither (the grid shows as big blocks
// once the frame is blown up), warms and flattens the grade a little, and
// lifts the blacks the way old console output did.
// The retro look's colour: a 3D lookup table measured from the reference reel
// (see scripts/fit_reel_grade.py), applied in display space, then a little banding.
const RETRO_FRAG = /* glsl */ `
precision highp sampler3D;
uniform sampler3D lut;
uniform float lutSize;
uniform float levels;
void mainImage(const in vec4 inputColor, const in vec2 uv, out vec4 outputColor) {
  vec3 c = clamp(pow(max(inputColor.rgb, 0.0), vec3(1.0 / 2.2)), 0.0, 1.0);
  c = texture(lut, c * ((lutSize - 1.0) / lutSize) + 0.5 / lutSize).rgb;
  c = floor(c * levels + 0.5) / levels;
  outputColor = vec4(pow(clamp(c, 0.0, 1.0), vec3(2.2)), inputColor.a);
}`;
function lutTexture(lut: { size: number; data: string }) {
  const raw = Uint8Array.from(atob(lut.data), (ch) => ch.charCodeAt(0));
  const n = lut.size;
  const rgba = new Uint8Array(n * n * n * 4);
  for (let i = 0; i < n * n * n; i++) {
    rgba[i * 4] = raw[i * 3];
    rgba[i * 4 + 1] = raw[i * 3 + 1];
    rgba[i * 4 + 2] = raw[i * 3 + 2];
    rgba[i * 4 + 3] = 255;
  }
  const t = new THREE.Data3DTexture(rgba, n, n, n);
  t.format = THREE.RGBAFormat;
  t.type = THREE.UnsignedByteType;
  t.minFilter = t.magFilter = THREE.LinearFilter;
  t.wrapS = t.wrapT = t.wrapR = THREE.ClampToEdgeWrapping;
  t.unpackAlignment = 1;
  t.needsUpdate = true;
  return t;
}
class RetroEffect extends Effect {
  constructor(levels: number) {
    super('RetroEffect', RETRO_FRAG, {
      blendFunction: BlendFunction.SET,
      uniforms: new Map<string, THREE.Uniform>([
        ['levels', new THREE.Uniform(levels)],
        ['lut', new THREE.Uniform(lutTexture(REEL_LUT))],
        ['lutSize', new THREE.Uniform(REEL_LUT.size)],
      ]),
    });
  }
}

export const Post: React.FC<{ overlay: { scene: THREE.Scene; camera: THREE.Camera }; bloom: number; aberration: number; exposure: number; retro?: { levels: number } }> = ({ overlay, bloom, aberration, exposure, retro }) => {
  const { gl, scene, camera, size } = useThree();
  const fx = useMemo(() => {
    const composer = new EffectComposer(gl, { frameBufferType: THREE.HalfFloatType, multisampling: retro ? 0 : 4 });
    composer.addPass(new RenderPass(scene, camera));
    const over = new RenderPass(overlay.scene, overlay.camera);
    over.clearPass.setClearFlags(false, true, false);
    composer.addPass(over);
    const bloomFx = new BloomEffect({ mipmapBlur: true, luminanceThreshold: 0.82, luminanceSmoothing: 0.25, intensity: 1.0, radius: 0.72, kernelSize: KernelSize.LARGE });
    const ca = new ChromaticAberrationEffect({ offset: new THREE.Vector2(0, 0), radialModulation: true, modulationOffset: 0.25 });
    const vignette = new VignetteEffect({ offset: 0.3, darkness: 0.52 });
    const grade = new BrightnessContrastEffect({ brightness: 0, contrast: 0.06 });
    const sat = new HueSaturationEffect({ saturation: 0.1 });
    const tone = new ToneMappingEffect({ mode: ToneMappingMode.ACES_FILMIC });
    if (retro) {
      // the retro look is unlit and flat: no glow, no darkened corners, just the measured colour table
      composer.addPass(new EffectPass(camera, tone));
      composer.addPass(new EffectPass(camera, new RetroEffect(retro.levels)));
    } else {
      composer.addPass(new EffectPass(camera, bloomFx, ca, vignette));
      composer.addPass(new EffectPass(camera, tone, grade, sat));
    }
    return { composer, bloomFx, ca, tone };
  }, [gl, scene, camera, overlay, retro]);
  useLayoutEffect(() => {
    fx.composer.setSize(size.width, size.height);
  }, [fx, size.width, size.height]);
  useLayoutEffect(() => {
    fx.bloomFx.intensity = bloom;
    fx.ca.offset.set(aberration * 0.0035, aberration * 0.0018);
    gl.toneMappingExposure = exposure;
  }, [fx, bloom, aberration, exposure, gl]);
  // Remotion drives R3F with advance(); a priority-1 callback takes over the render.
  useFrame(() => {
    fx.composer.render(1 / 30);
  }, 1);
  return null;
};
