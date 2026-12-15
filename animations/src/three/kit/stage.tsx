import { useFrame, useThree } from '@react-three/fiber';
import { ThreeCanvas } from '@remotion/three';
import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { AbsoluteFill, cancelRender, continueRender, delayRender, staticFile, useCurrentFrame, useVideoConfig } from 'remotion';
import * as THREE from 'three';
import { SFX_FONT, TITLE_FONT } from '../../fonts';
import { BlenderRig, RigView, faceMorphs, loadBlenderRig } from '../blender/rig';
import { RETRO, loadRetroRig, retroLook } from '../blender/retro';
import { HallLights, TempleHall, templeBeams, templeMotes } from '../sets/TempleHall';
import { WinterGym, WinterLights, winterAir } from '../sets/WinterGym';
import { AirDef, Atmosphere, Burst, Glint } from './Atmosphere';
import { Cam, CamDef, CameraRig, cameraAt } from './camera';
import { Flexander } from './Flexander';
import { PlaqueOverlay, PlaqueTheme, makeOverlayCamera } from './Plaque';
import { Post } from './Post';
import { RibbonCardOverlay } from './RibbonCard';
import { BodySpec, Pose, frameOf, solve } from './rig';

// Every 3D gym clip is a ClipDef rendered by this shell: the set and its
// lights, an environment map of the empty set, Flexander, the clip's props,
// light shafts and chalk, the end card, and the film finish.

export type SetName = 'temple' | 'templeNight' | 'winter';
export type CardDef =
  | { kind: 'plaque'; theme: PlaqueTheme; title: string; start: number }
  | { kind: 'ribbon'; title: string; start: number; color: string; dark: string; pts: string };
export type Shot = { f: number; t: number; cam: Cam };
export type ClipState<P> = { body: BodySpec; props: P };
export type FX = { bloom: number; aberration: number; exposure: number; sun: number };
export type ClipDef<P> = {
  id: string;
  set: SetName;
  /** output frame -> action time (slow motion, freezes) */
  remap: (f: number) => number;
  camera: CamDef;
  state: (shot: Shot) => ClipState<P>;
  Props?: React.FC<{ shot: Shot; pose: Pose; props: P; rig?: RigView }>;
  /** 'blender': the Blender Flexander (public/flexander) instead of the kit's cartoon one; 'retro': the same rig rebuilt in the old-console style (blender/retro.ts) */
  character?: 'kit' | 'blender' | 'retro';
  /** 'retro': the whole frame in the early-2000s console look (low resolution, hard pixels, faceted shading, fog, dithered colour) */
  look?: 'retro';
  /** action times whose hand sockets the props need (e.g. where a toss starts), Blender Flexander only */
  rigSamples?: number[];
  /** extra things drawn over the world before the effects (e.g. a polaroid) */
  Overlay?: React.FC<{ shot: Shot; scene: THREE.Scene; world: { scene: THREE.Scene; gl: THREE.WebGLRenderer } }>;
  bursts?: { burst: Burst; at: (pose: Pose, props: P) => THREE.Vector3[] }[];
  glints?: (shot: Shot, pose: Pose, props: P) => Glint[];
  card: CardDef;
  fx: (f: number) => FX;
};

export const hit = (f: number, at: number, decay: number) => (f >= at ? Math.exp(-(f - at) / decay) : 0);

const AIR: Record<SetName, () => AirDef> = {
  temple: () => ({ beams: templeBeams(), beamColor: '#FFB878', motes: templeMotes(), moteTint: [1.9, 1.45, 1.0] }),
  templeNight: () => ({ beams: templeBeams(), beamColor: '#8FA8FF', motes: templeMotes(), moteTint: [1.0, 1.2, 1.7] }),
  winter: winterAir,
};

/** Capture the empty set into an environment map so chrome and gold reflect it. */
const EnvCapture: React.FC<{ hide: React.RefObject<THREE.Object3D | null>[]; overlay: THREE.Scene; at: THREE.Vector3 }> = ({ hide, overlay, at }) => {
  const { gl, scene } = useThree();
  useLayoutEffect(() => {
    const rt = new THREE.WebGLCubeRenderTarget(256, { type: THREE.HalfFloatType });
    const cam = new THREE.CubeCamera(0.1, 60, rt);
    cam.position.copy(at);
    const objs = hide.map((r) => r.current).filter((o): o is THREE.Object3D => !!o);
    const vis = objs.map((o) => o.visible);
    objs.forEach((o) => (o.visible = false));
    // skies are HDR-bright on screen; in reflections they would blow out
    // every polished surface, so they are captured at a fraction of that
    const dimmed: [THREE.MeshBasicMaterial, THREE.Color][] = [];
    scene.traverse((o) => {
      const m = (o as THREE.Mesh).material as THREE.MeshBasicMaterial | undefined;
      if (m && (m as THREE.Material).type === 'MeshBasicMaterial' && m.color && Math.max(m.color.r, m.color.g, m.color.b) > 1 && !dimmed.some(([d]) => d === m)) {
        dimmed.push([m, m.color.clone()]);
        m.color.multiplyScalar(0.38);
      }
    });
    cam.update(gl, scene);
    dimmed.forEach(([m, c]) => m.color.copy(c));
    objs.forEach((o, i) => (o.visible = vis[i]));
    const pmrem = new THREE.PMREMGenerator(gl);
    const env = pmrem.fromCubemap(rt.texture).texture;
    scene.environment = env;
    scene.environmentIntensity = 0.85;
    overlay.environment = env;
    overlay.environmentIntensity = 1.1;
    pmrem.dispose();
    rt.dispose();
    return () => {
      scene.environment = null;
      overlay.environment = null;
      env.dispose();
    };
  }, [gl, scene, hide, overlay, at]);
  return null;
};

/** The retro look on the world: distance fog in the set's haze colour, and every set texture, material and shadow made cheap (see blender/retro.ts). */
const FOG: Record<SetName, [string, number, number]> = { temple: ['#6E5240', 3.5, 15], templeNight: ['#1C2038', 3.5, 14], winter: ['#9AA6B4', 4, 16] };
const RetroWorld: React.FC<{ set: SetName }> = ({ set }) => {
  const scene = useThree((s) => s.scene);
  useLayoutEffect(() => {
    const [c, near, far] = FOG[set];
    scene.fog = new THREE.Fog(c, near, far);
    return () => {
      scene.fog = null;
    };
  }, [scene, set]);
  useFrame(() => retroLook(scene), -1);
  return null;
};

/** Pose the Blender Flexander for output frame f, running his skirt over the second before it so every frame comes out the same. */
function poseBlender<P>(rig: BlenderRig, def: ClipDef<P>, f: number, st: ClipState<P>, pose: Pose) {
  const at = (ff: number) => {
    const tt = def.remap(Math.max(0, ff));
    const s = def.state({ f: ff, t: tt, cam: cameraAt(def.camera, Math.max(0, ff)) });
    return { body: s.body, pose: solve(s.body) };
  };
  const f0 = Math.max(0, f - 30);
  const first = at(f0);
  rig.pose(first.body, first.pose);
  rig.flex.skirt.reset();
  // the face eases between expressions: average the last three frames' morphs
  const recent: Record<string, number>[] = [];
  const steps = Math.round((f - f0) * 2);
  for (let k = 1; k < steps; k++) {
    const s = at(f0 + k / 2);
    const m = faceMorphs(s.body.face);
    if (k >= steps - 6) recent.push(m);
    rig.pose(s.body, s.pose, m);
    rig.flex.skirt.step(1 / 60);
  }
  recent.push(faceMorphs(st.body.face));
  const morphs: Record<string, number> = {};
  for (const m of recent) for (const [n, w] of Object.entries(m)) morphs[n] = (morphs[n] ?? 0) + w / recent.length;
  rig.pose(st.body, pose, morphs);
  rig.flex.skirt.step(steps > 0 ? 1 / 60 : 0);
  return rig.read(pose);
}

function World<P>({ def, f, debug, rig }: { def: ClipDef<P>; f: number; debug: string; rig: BlenderRig | null }) {
  const size = useThree((s) => s.size);
  const gl = useThree((s) => s.gl);
  const worldScene = useThree((s) => s.scene);
  const overlay = useMemo(() => ({ scene: new THREE.Scene(), camera: makeOverlayCamera(size.width / size.height) }), [size.width, size.height]);
  const character = useRef<THREE.Group>(null);
  const air = useRef<THREE.Group>(null);
  const things = useRef<THREE.Group>(null);
  const hide = useMemo(() => [character, air, things], []);
  // the retro look keeps the light shafts but drops the soft floating dust (too clean for it)
  const airDef = useMemo(() => (def.look === 'retro' ? { ...AIR[def.set](), motes: [] } : AIR[def.set]()), [def.set, def.look]);
  const envAt = useMemo(() => (def.set === 'winter' ? new THREE.Vector3(0, 1.6, 1.4) : new THREE.Vector3(0, 1.6, 1.2)), [def.set]);
  // the retro look drops the chalk and dust puffs: soft glowing clouds read as too modern for it
  const bursts = useMemo(() => (def.look === 'retro' ? [] : (def.bursts ?? [])), [def]);
  // where each burst starts: the pose at the burst's own moment
  const origins = useMemo(
    () =>
      bursts.map((b) => {
        const f0 = frameOf(def.remap, b.burst.t0);
        const shot = { f: f0, t: b.burst.t0, cam: cameraAt(def.camera, f0) };
        const s0 = def.state(shot);
        const p0 = solve(s0.body);
        if (!rig) return b.at(p0, s0.props);
        rig.pose(s0.body, p0);
        return b.at(rig.read(p0), s0.props);
      }),
    [def, rig, bursts],
  );
  // hand sockets at fixed moments (e.g. where a toss starts)
  const samples = useMemo(() => {
    const m = new Map<number, { L: { pos: THREE.Vector3; q: THREE.Quaternion }; R: { pos: THREE.Vector3; q: THREE.Quaternion } }>();
    if (!rig) return m;
    for (const t0 of def.rigSamples ?? []) {
      const f0 = frameOf(def.remap, t0);
      const s0 = def.state({ f: f0, t: t0, cam: cameraAt(def.camera, f0) });
      rig.pose(s0.body, solve(s0.body));
      m.set(t0, rig.sockets());
    }
    return m;
  }, [def, rig]);
  const t = def.remap(f);
  const cam = cameraAt(def.camera, f);
  const shot: Shot = { f, t, cam };
  const st = def.state(shot);
  const kitPose = solve(st.body);
  const pose = rig ? poseBlender(rig, def, f, st, kitPose) : kitPose;
  const rigView: RigView | undefined = rig ? { sockets: rig.sockets(), samples } : undefined;
  const fx = def.fx(f);
  const night = def.set === 'templeNight';
  const Props = def.Props;
  const Overlay = def.Overlay;
  const retro = def.look === 'retro';
  return (
    <>
      {retro && <RetroWorld set={def.set} />}
      <CameraRig cam={cam} />
      {def.set === 'winter' ? (
        <>
          <WinterLights boost={fx.sun} f={f} />
          <WinterGym debug={debug} f={f} />
        </>
      ) : (
        <>
          <HallLights boost={fx.sun} night={night} f={f} />
          <TempleHall debug={debug} night={night} f={f} />
        </>
      )}
      <EnvCapture hide={hide} overlay={overlay.scene} at={envAt} />
      <group ref={character}>{rig ? <primitive object={rig.root} /> : <Flexander pose={pose} />}</group>
      <group ref={things}>{Props && <Props shot={shot} pose={pose} props={st.props} rig={rigView} />}</group>
      <group ref={air} visible={!debug.includes('noair')}>
        <Atmosphere f={f} t={t} height={size.height} sunBoost={fx.sun} camPos={cam.pos} air={airDef} bursts={bursts.map((b) => b.burst)} origins={origins} glints={def.glints?.(shot, pose, st.props) ?? []} />
      </group>
      {Overlay && <Overlay shot={shot} scene={overlay.scene} world={{ scene: worldScene, gl }} />}
      {retro ? null : def.card.kind === 'plaque' ? (
        <PlaqueOverlay f={f} start={def.card.start} title={def.card.title} theme={def.card.theme} scene={overlay.scene} />
      ) : (
        <RibbonCardOverlay f={f} start={def.card.start} title={def.card.title} pts={def.card.pts} color={def.card.color} dark={def.card.dark} scene={overlay.scene} />
      )}
      <Post overlay={overlay} bloom={retro ? fx.bloom * 0.45 : fx.bloom} aberration={retro ? 0 : fx.aberration} exposure={fx.exposure} retro={retro ? RETRO : undefined} />
    </>
  );
}

/**
 * The retro look's end card: the title in chunky yellow pixel letters with a
 * hard black outline, the points under it in white. The letters are drawn
 * tiny with no smoothing and blown up with hard pixels, so they come out
 * blocky like old on-screen text.
 */
const RetroCard: React.FC<{ f: number; start: number; title: string; pts?: string }> = ({ f, start, title, pts }) => {
  const ref = useRef<HTMLCanvasElement>(null);
  const W = 120;
  const H = 261;
  useLayoutEffect(() => {
    const c = ref.current;
    if (!c) return;
    const ctx = c.getContext('2d')!;
    ctx.clearRect(0, 0, W, H);
    const t = f - start;
    if (t < 0) return;
    // pops in a size too big, then settles (whole pixel sizes, so it steps)
    const size = t < 2 ? 21 : t < 4 ? 19 : 17;
    const line = (text: string, px: number, y: number, fill: string) => {
      ctx.font = `${px}px "${TITLE_FONT}"`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#000';
      for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1], [-1, -1], [1, -1], [-1, 1], [1, 1], [0, 2], [1, 2], [-1, 2]]) ctx.fillText(text, W / 2 + dx, y + dy);
      ctx.fillStyle = fill;
      ctx.fillText(text, W / 2, y);
    };
    line(title, size, 46, '#FFD93A');
    if (pts && t >= 5) line(`${pts} PTS`, 11, 64, '#F4F1E6');
    // thresholded alpha: no soft edges anywhere
    const img = ctx.getImageData(0, 0, W, H);
    for (let i = 3; i < img.data.length; i += 4) img.data[i] = img.data[i] > 110 ? 255 : 0;
    ctx.putImageData(img, 0, 0);
  }, [f, start, title, pts]);
  return <canvas ref={ref} width={W} height={H} style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', imageRendering: 'pixelated' }} />;
};

/** A Remotion component for a clip. */
export function makeClip<P>(def: ClipDef<P>): React.FC<{ debug?: string }> {
  const Clip: React.FC<{ debug?: string }> = ({ debug = '' }) => {
    const frame = useCurrentFrame();
    const { width, height } = useVideoConfig();
    const retro = def.look === 'retro';
    // the cards paint their type onto canvases: wait for the fonts first
    const [handle] = useState(() => delayRender('3D clip: fonts and model'));
    const [ready, setReady] = useState(false);
    const [rig, setRig] = useState<BlenderRig | null>(null);
    useEffect(() => {
      const url = staticFile('flexander/flexander.min.glb');
      const model =
        def.character === 'blender' ? loadBlenderRig(url).then(setRig, cancelRender) : def.character === 'retro' ? loadRetroRig(url).then(setRig, cancelRender) : Promise.resolve();
      const fonts = Promise.all([document.fonts.load(`98px ${SFX_FONT}`), document.fonts.load(`98px "${TITLE_FONT}"`)]).catch(() => undefined);
      Promise.all([model, fonts]).then(() => setReady(true));
    }, []);
    useEffect(() => {
      if (ready) continueRender(handle);
    }, [ready, handle]);
    return (
      <AbsoluteFill style={{ background: '#1A0F12', imageRendering: retro ? 'pixelated' : undefined }}>
        {ready && (
          <ThreeCanvas width={width} height={height} flat shadows={retro ? 'basic' : 'percentage'} dpr={retro ? RETRO.dpr : 1} gl={{ antialias: false, stencil: false, powerPreference: 'high-performance' }} camera={{ fov: 36, near: 0.05, far: 80, position: [0, 1, 4] }}>
            <World def={def} f={frame} debug={debug} rig={rig} />
          </ThreeCanvas>
        )}
        {ready && retro && <RetroCard f={frame} start={def.card.start} title={def.card.title} pts={def.card.kind === 'ribbon' ? def.card.pts : undefined} />}
      </AbsoluteFill>
    );
  };
  Clip.displayName = def.id;
  return Clip;
}
