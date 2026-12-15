import { useFrame, useThree } from '@react-three/fiber';
import { ThreeCanvas } from '@remotion/three';
import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { AbsoluteFill, cancelRender, continueRender, delayRender, staticFile, useCurrentFrame, useVideoConfig } from 'remotion';
import * as THREE from 'three';
import { SFX_FONT, SIGN_FONT, TITLE_FONT } from '../../fonts';
import { BlenderRig, RigView, faceMorphs, loadBlenderRig } from '../blender/rig';
import { RETRO, loadRetroRig, retroLook } from '../blender/retro';
import { HallLights, SUN_DIR, TempleHall, templeBeams, templeMotes } from '../sets/TempleHall';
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
// a light haze far off only: the reference look is clear and warm, not foggy
const FOG: Record<SetName, [string, number, number]> = { temple: ['#5A3E28', 7, 30], templeNight: ['#1C2038', 6, 26], winter: ['#8E98A2', 7, 30] };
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

/**
 * The retro look's lighting: dim and soft. A low warm key from the sun's side
 * gives the body and set their shape and a faint stepped shadow, a soft sky and
 * floor fill and an even base keep the dark side from going black. Nothing here
 * glows or brightens the frame; the colour table sets how bright it ends up.
 */
const RetroLights: React.FC = () => {
  const scene = useThree((s) => s.scene);
  const key = useMemo(() => {
    const l = new THREE.DirectionalLight('#FFD3A6', RETRO.light.key);
    l.position.copy(SUN_DIR.clone().multiplyScalar(-22));
    l.castShadow = true;
    const c = l.shadow.camera as THREE.OrthographicCamera;
    c.left = -11;
    c.right = 11;
    c.top = 11;
    c.bottom = -11;
    c.near = 4;
    c.far = 48;
    l.shadow.bias = -0.0005;
    l.shadow.normalBias = 0.07;
    return l;
  }, []);
  useLayoutEffect(() => {
    scene.add(key.target);
    return () => {
      scene.remove(key.target);
    };
  }, [scene, key]);
  return (
    <>
      <primitive object={key} />
      <hemisphereLight args={['#F2CDB8', '#8A5A44', RETRO.light.fill]} />
      <ambientLight intensity={RETRO.light.base} color="#FFFFFF" />
    </>
  );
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
  // the retro look is unlit: no light shafts and no floating dust
  const airDef = useMemo(() => {
    const a = AIR[def.set]();
    return def.look === 'retro' ? { ...a, motes: [], beams: [] } : a;
  }, [def.set, def.look]);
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
      {retro && <RetroLights />}
      {def.set === 'winter' ? (
        <>
          {!retro && <WinterLights boost={fx.sun} f={f} />}
          <WinterGym debug={debug} f={f} />
        </>
      ) : (
        <>
          {!retro && <HallLights boost={fx.sun} night={night} f={f} />}
          <TempleHall debug={debug} night={night} f={f} />
        </>
      )}
      {!retro && <EnvCapture hide={hide} overlay={overlay.scene} at={envAt} />}
      <group ref={character}>{rig ? <primitive object={rig.root} /> : <Flexander pose={pose} />}</group>
      <group ref={things}>{Props && <Props shot={shot} pose={pose} props={st.props} rig={rigView} />}</group>
      <group ref={air} visible={!debug.includes('noair')}>
        <Atmosphere f={f} t={t} height={size.height} sunBoost={fx.sun} camPos={cam.pos} air={airDef} bursts={bursts.map((b) => b.burst)} origins={origins} glints={retro ? [] : (def.glints?.(shot, pose, st.props) ?? [])} />
      </group>
      {Overlay && <Overlay shot={shot} scene={overlay.scene} world={{ scene: worldScene, gl }} />}
      {retro ? null : def.card.kind === 'plaque' ? (
        <PlaqueOverlay f={f} start={def.card.start} title={def.card.title} theme={def.card.theme} scene={overlay.scene} />
      ) : (
        <RibbonCardOverlay f={f} start={def.card.start} title={def.card.title} pts={def.card.pts} color={def.card.color} dark={def.card.dark} scene={overlay.scene} />
      )}
      <Post overlay={overlay} bloom={retro ? 0 : fx.bloom} aberration={retro ? 0 : fx.aberration} exposure={fx.exposure} retro={retro ? RETRO : undefined} />
    </>
  );
}

/**
 * The retro look's end card, made like the hand-made signs on a grocery
 * counter: a warm off-white paper card with the title in heavy black capitals,
 * hung slightly crooked, and a yellow price tag slapped on its corner with the
 * points in black. It is drawn at a third of the output size and blown up with
 * hard pixels, so it reads like a low-res texture in an old game.
 */
const RetroCard: React.FC<{ f: number; start: number; title: string; pts?: string }> = ({ f, start, title, pts }) => {
  const ref = useRef<HTMLCanvasElement>(null);
  const W = 360;
  const H = 783;
  useLayoutEffect(() => {
    const c = ref.current;
    if (!c) return;
    const ctx = c.getContext('2d')!;
    ctx.clearRect(0, 0, W, H);
    const t = f - start;
    if (t < 0) return;
    const r = (n: number) => {
      const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
      return x - Math.floor(x);
    };
    // the card drops in from above, overshoots and swings to rest a little crooked
    const drop = Math.min(1, t / 6);
    const ease = 1 - Math.pow(1 - drop, 3);
    const swing = t < 6 ? 0 : Math.exp(-(t - 6) / 5) * Math.sin((t - 6) * 0.9) * 0.06;
    const cx = W / 2;
    const cy = -120 + (150 + 120) * ease + (t >= 6 && t < 9 ? 4 - (t - 6) * 1.3 : 0);
    const ang = -0.045 + swing;
    const cw = 290;
    const ch = 104;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(ang);
    // shadow on the wall behind it
    ctx.fillStyle = 'rgba(30,14,4,0.45)';
    ctx.fillRect(-cw / 2 + 6, -ch / 2 + 8, cw, ch);
    // paper, a bit grubby: a warm fill, darker toward the edges, specks
    ctx.fillStyle = '#E6DCC4';
    ctx.fillRect(-cw / 2, -ch / 2, cw, ch);
    const edge = ctx.createRadialGradient(0, 0, ch * 0.3, 0, 0, cw * 0.62);
    edge.addColorStop(0, 'rgba(120,90,50,0)');
    edge.addColorStop(1, 'rgba(120,90,50,0.28)');
    ctx.fillStyle = edge;
    ctx.fillRect(-cw / 2, -ch / 2, cw, ch);
    for (let i = 0; i < 90; i++) {
      ctx.fillStyle = `rgba(90,70,40,${0.05 + r(i) * 0.1})`;
      ctx.fillRect(-cw / 2 + r(i + 1) * cw, -ch / 2 + r(i + 2) * ch, 1 + r(i + 3) * 2, 1);
    }
    // strips of tape at the top corners
    ctx.fillStyle = 'rgba(232,226,200,0.7)';
    for (const sx of [-1, 1]) {
      ctx.save();
      ctx.translate(sx * (cw / 2 - 22), -ch / 2);
      ctx.rotate(sx * 0.5);
      ctx.fillRect(-16, -6, 32, 12);
      ctx.restore();
    }
    // the title: heavy black capitals, squeezed to fit like marker-planned lettering
    ctx.fillStyle = '#17120D';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    let px = 66;
    ctx.font = `800 ${px}px "${SIGN_FONT}"`;
    const wantW = cw - 34;
    const tw = ctx.measureText(title).width;
    ctx.save();
    ctx.scale(Math.min(1, wantW / tw), 1);
    ctx.fillText(title, 0, 4);
    ctx.restore();
    ctx.restore();
    // the yellow price tag slaps onto the lower right corner a few frames later
    if (pts && t >= 8) {
      const k = t - 8;
      const pop = k < 2 ? 1.35 - k * 0.15 : 1;
      ctx.save();
      ctx.translate(cx + 92, cy + 62);
      ctx.rotate(0.07 + swing * 0.5);
      ctx.scale(pop, pop);
      const tw2 = 150;
      const th2 = 62;
      ctx.fillStyle = 'rgba(30,14,4,0.45)';
      ctx.fillRect(-tw2 / 2 + 4, -th2 / 2 + 5, tw2, th2);
      ctx.fillStyle = '#F0C419';
      ctx.fillRect(-tw2 / 2, -th2 / 2, tw2, th2);
      ctx.fillStyle = 'rgba(160,100,0,0.25)';
      ctx.fillRect(-tw2 / 2, th2 / 2 - 6, tw2, 6);
      ctx.fillStyle = '#17120D';
      px = 46;
      ctx.font = `800 ${px}px "${SIGN_FONT}"`;
      ctx.textAlign = 'right';
      ctx.textBaseline = 'alphabetic';
      ctx.fillText(pts, 22, 19);
      ctx.font = `800 20px "${SIGN_FONT}"`;
      ctx.textAlign = 'left';
      ctx.fillText('PTS', 28, 19);
      ctx.restore();
    }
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
      const fonts = Promise.all([document.fonts.load(`98px ${SFX_FONT}`), document.fonts.load(`98px "${TITLE_FONT}"`), document.fonts.load(`800 98px "${SIGN_FONT}"`)]).catch(() => undefined);
      Promise.all([model, fonts]).then(() => setReady(true));
    }, []);
    useEffect(() => {
      if (ready) continueRender(handle);
    }, [ready, handle]);
    return (
      <AbsoluteFill style={{ background: '#1A0F12' }}>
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
