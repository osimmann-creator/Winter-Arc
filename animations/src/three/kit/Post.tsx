import { useFrame, useThree } from '@react-three/fiber';
import { BlendFunction, BloomEffect, BrightnessContrastEffect, Effect, ChromaticAberrationEffect, EffectComposer, EffectPass, HueSaturationEffect, KernelSize, RenderPass, ToneMappingEffect, ToneMappingMode, VignetteEffect } from 'postprocessing';
import { useLayoutEffect, useMemo } from 'react';
import * as THREE from 'three';

// Film finish: HDR bloom on the sun, chrome and gold; a touch of chromatic
// aberration on impacts; vignette; ACES tone mapping. The plaque has its own
// scene, drawn over the world before the effects so it blooms with it.

// The retro finish (look: 'retro'): drawn at a third of the resolution, it
// cuts colour depth with a 4x4 ordered dither (the grid shows as big blocks
// once the frame is blown up), warms and flattens the grade a little, and
// lifts the blacks the way old console output did.
const RETRO_FRAG = /* glsl */ `
uniform float levels;
void mainImage(const in vec4 inputColor, const in vec2 uv, out vec4 outputColor) {
  vec3 c = pow(max(inputColor.rgb, 0.0), vec3(1.0 / 2.2)); // grade in display space
  float l = dot(c, vec3(0.299, 0.587, 0.114));
  c = mix(vec3(l), c, 0.78);                              // earthy, not neon
  c *= vec3(1.05, 0.98, 0.82);                            // warm amber cast
  c = mix(c, c * vec3(0.9, 0.94, 0.8), (1.0 - l) * 0.5);   // olive-brown shadows
  c = (c - 0.42) * 1.18 + 0.42;                           // firmer contrast, deep warm blacks
  c = min(c, 0.78 + (c - 0.78) * 0.35);                   // highlights roll off instead of blowing out
  c = c * 0.95 + vec3(0.025, 0.018, 0.0);                 // blacks just off black, a touch warm
  c = floor(c * levels + 0.5) / levels;                   // a little colour banding
  outputColor = vec4(pow(clamp(c, 0.0, 1.0), vec3(2.2)), inputColor.a);
}`;
class RetroEffect extends Effect {
  constructor(levels: number) {
    super('RetroEffect', RETRO_FRAG, { blendFunction: BlendFunction.SET, uniforms: new Map([['levels', new THREE.Uniform(levels)]]) });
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
    composer.addPass(new EffectPass(camera, bloomFx, ca, vignette));
    composer.addPass(new EffectPass(camera, tone, grade, sat));
    if (retro) composer.addPass(new EffectPass(camera, new RetroEffect(retro.levels)));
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
