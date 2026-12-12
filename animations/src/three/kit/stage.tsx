import { useThree } from '@react-three/fiber';
import { ThreeCanvas } from '@remotion/three';
import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { AbsoluteFill, cancelRender, continueRender, delayRender, staticFile, useCurrentFrame, useVideoConfig } from 'remotion';
import * as THREE from 'three';
import { SFX_FONT, TITLE_FONT } from '../../fonts';
import { BlenderRig, RigView, faceMorphs, loadBlenderRig, loadExtraRig } from '../blender/rig';
import { HallLights, TempleHall, templeBeams, templeMotes } from '../sets/TempleHall';
import { WinterGym, WinterLights, winterAir } from '../sets/WinterGym';
import { AirDef, Atmosphere, Burst, Glint } from './Atmosphere';
import { Cam, CamDef, CameraRig, cameraAt } from './camera';
import { Flexander } from './Flexander';
import { PlaqueOverlay, PlaqueTheme, makeOverlayCamera } from './Plaque';
import { Post } from './Post';
import { RibbonCardOverlay } from './RibbonCard';
import { addShorts, paintHands } from './shorts';
import { BodySpec, Pose, frameOf, solve } from './rig';
import { WordDef, WordsOverlay } from './Words';

// Every 3D gym clip is a ClipDef rendered by this shell: the set and its
// lights, an environment map of the empty set, Flexander, the clip's props,
// light shafts and chalk, the end card, and the film finish.

export type SetName = 'temple' | 'templeNight' | 'winter' | 'custom';
export type CardDef =
  | { kind: 'plaque'; theme: PlaqueTheme; title: string; start: number }
  | { kind: 'ribbon'; title: string; start: number; color: string; dark: string; pts: string; unit?: string; light?: string; caption?: string };
export type Shot = { f: number; t: number; cam: Cam };
export type ClipState<P> = { body: BodySpec; props: P };
export type FX = { bloom: number; aberration: number; exposure: number; sun: number; gray?: number };
/** another Flexander in the clip: his pose (real joints) and hand and head sockets */
export type CastView = { pose: Pose; rig?: RigView };
export type ClipDef<P> = {
  id: string;
  set: SetName;
  /** output frame -> action time (slow motion, freezes) */
  remap: (f: number) => number;
  camera: CamDef;
  state: (shot: Shot) => ClipState<P>;
  Props?: React.FC<{ shot: Shot; pose: Pose; props: P; rig?: RigView; cast?: CastView[] }>;
  /** set 'custom': the clip brings its own set and lights, light-shaft air and where the reflections are captured from */
  Set?: React.FC<{ f: number; t: number; debug: string }>;
  air?: () => AirDef;
  envAt?: [number, number, number];
  /** more Blender Flexanders: each one's body for a shot (the main one is `state`) */
  cast?: ((shot: Shot) => BodySpec)[];
  /** comic sound words, at the cartoon clip's frames */
  words?: WordDef[];
  /** 'blender': the Blender Flexander (public/flexander) instead of the kit's cartoon one */
  character?: 'kit' | 'blender';
  /** action times whose hand sockets the props need (e.g. where a toss starts), Blender Flexander only */
  rigSamples?: number[];
  /** extra things drawn over the world before the effects (e.g. a polaroid) */
  Overlay?: React.FC<{ shot: Shot; scene: THREE.Scene; world: { scene: THREE.Scene; gl: THREE.WebGLRenderer } }>;
  bursts?: { burst: Burst; at: (pose: Pose, props: P) => THREE.Vector3[] }[];
  glints?: (shot: Shot, pose: Pose, props: P) => Glint[];
  card: CardDef;
  /** drops the subject down the frame by this fraction of its height as the end card comes in (the card never sits on a face) */
  cardLift?: number;
  /** cream shorts under the tunic, for poses where the skirt rides up (sitting, lying) */
  shorts?: boolean;
  /** his hands tinted this colour (bare red fists, say) */
  hands?: string;
  /** a stiffer skirt (0..1, the least pull back to the skinned pose for every row): for sitting and rocking poses, where loose cloth flickers between frames */
  skirtStiff?: number;
  /** hard cuts where a body jumps to a new place: the skirt starts fresh at each, so it doesn't stretch back to the old spot */
  cuts?: number[];
  /** the height the skirt's hem can't swing below, by frame (default: the ground at 0) */
  skirtFloor?: (f: number) => number;
  fx: (f: number) => FX;
};
/** the clip's camera, with its card lift */
const camOf = <P,>(def: ClipDef<P>): CamDef => (def.cardLift ? { ...def.camera, lift: [def.card.start - 10, def.card.start + 8, def.cardLift] } : def.camera);

export const hit = (f: number, at: number, decay: number) => (f >= at ? Math.exp(-(f - at) / decay) : 0);

const AIR: Record<SetName, () => AirDef> = {
  temple: () => ({ beams: templeBeams(), beamColor: '#FFB878', motes: templeMotes(), moteTint: [1.9, 1.45, 1.0] }),
  templeNight: () => ({ beams: templeBeams(), beamColor: '#8FA8FF', motes: templeMotes(), moteTint: [1.0, 1.2, 1.7] }),
  winter: winterAir,
  custom: () => ({ beams: [], beamColor: '#FFFFFF', motes: [], moteTint: [1, 1, 1] }),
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

/** Raise every row of the skirt cloth to at least k of a full pull back to its skinned pose. */
const stiff0 = new WeakMap<object, number[]>();
// every skirt is held this close to its skinned pose at least, and loses most of its swing each step,
// so it moves with him and never wobbles on its own
const SKIRT_MIN = 0.55;
const SKIRT_DAMP = 0.86;
const stiffen = (flex: { skirt: { ok: boolean; stiff: number[]; damp?: number } }, k0?: number) => {
  if (!flex.skirt.ok) return;
  const k = Math.max(k0 ?? 0, SKIRT_MIN);
  flex.skirt.damp = SKIRT_DAMP;
  // the main rig is shared between clips: always start from the model's own values
  const base = stiff0.get(flex.skirt) ?? flex.skirt.stiff.slice();
  stiff0.set(flex.skirt, base);
  flex.skirt.stiff = base.map((s, j) => (j === 0 || !k ? s : Math.max(s, k)));
};

/** Pose the Blender Flexander for output frame f, running his skirt over the second before it so every frame comes out the same. */
function poseBlender<P>(rig: BlenderRig, def: ClipDef<P>, f: number, st: ClipState<P>, pose: Pose, bodyOf?: (shot: Shot) => BodySpec) {
  const at = (ff: number) => {
    const tt = def.remap(Math.max(0, ff));
    const sh = { f: ff, t: tt, cam: cameraAt(camOf(def), Math.max(0, ff)) };
    const body = bodyOf ? bodyOf(sh) : def.state(sh).body;
    return { body, pose: solve(body) };
  };
  const cut = Math.max(0, ...(def.cuts ?? []).filter((c) => c <= f));
  const f0 = Math.max(0, f - 30, cut);
  const first = at(f0);
  const floorAt = (ff: number) => { rig.flex.skirt.floor = def.skirtFloor ? def.skirtFloor(ff) : 0; };
  floorAt(f0);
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
    floorAt(f0 + k / 2);
    rig.flex.skirt.step(1 / 60);
  }
  recent.push(faceMorphs(st.body.face));
  const morphs: Record<string, number> = {};
  for (const m of recent) for (const [n, w] of Object.entries(m)) morphs[n] = (morphs[n] ?? 0) + w / recent.length;
  rig.pose(st.body, pose, morphs);
  floorAt(f);
  rig.flex.skirt.step(steps > 0 ? 1 / 60 : 0);
  return rig.read(pose);
}

function World<P>({ def, f, debug, rig, crew }: { def: ClipDef<P>; f: number; debug: string; rig: BlenderRig | null; crew: BlenderRig[] }) {
  const size = useThree((s) => s.size);
  const gl = useThree((s) => s.gl);
  const worldScene = useThree((s) => s.scene);
  const overlay = useMemo(() => ({ scene: new THREE.Scene(), camera: makeOverlayCamera(size.width / size.height) }), [size.width, size.height]);
  const character = useRef<THREE.Group>(null);
  const air = useRef<THREE.Group>(null);
  const things = useRef<THREE.Group>(null);
  const hide = useMemo(() => [character, air, things], []);
  const airDef = useMemo(() => (def.air ?? AIR[def.set])(), [def]);
  const envAt = useMemo(() => (def.envAt ? new THREE.Vector3(...def.envAt) : def.set === 'winter' ? new THREE.Vector3(0, 1.6, 1.4) : new THREE.Vector3(0, 1.6, 1.2)), [def]);
  // where each burst starts: the pose at the burst's own moment
  const origins = useMemo(
    () =>
      (def.bursts ?? []).map((b) => {
        const f0 = frameOf(def.remap, b.burst.t0);
        const shot = { f: f0, t: b.burst.t0, cam: cameraAt(camOf(def), f0) };
        const s0 = def.state(shot);
        const p0 = solve(s0.body);
        if (!rig) return b.at(p0, s0.props);
        rig.pose(s0.body, p0);
        return b.at(rig.read(p0), s0.props);
      }),
    [def, rig],
  );
  // hand sockets at fixed moments (e.g. where a toss starts)
  const samples = useMemo(() => {
    const m = new Map<number, { L: { pos: THREE.Vector3; q: THREE.Quaternion }; R: { pos: THREE.Vector3; q: THREE.Quaternion } }>();
    if (!rig) return m;
    for (const t0 of def.rigSamples ?? []) {
      const f0 = frameOf(def.remap, t0);
      const s0 = def.state({ f: f0, t: t0, cam: cameraAt(camOf(def), f0) });
      rig.pose(s0.body, solve(s0.body));
      m.set(t0, rig.sockets());
    }
    return m;
  }, [def, rig]);
  const t = def.remap(f);
  const cam = cameraAt(camOf(def), f);
  const shot: Shot = { f, t, cam };
  const st = def.state(shot);
  const kitPose = solve(st.body);
  const pose = rig ? poseBlender(rig, def, f, st, kitPose) : kitPose;
  const rigView: RigView | undefined = rig ? { sockets: rig.sockets(), samples, head: rig.headSocket() } : undefined;
  const cast: CastView[] = (def.cast ?? []).map((bodyOf, i) => {
    const b = bodyOf(shot);
    const kp = solve(b);
    const r = crew[i];
    if (!r) return { pose: kp };
    const p = poseBlender(r, def, f, { body: b, props: st.props }, kp, bodyOf);
    return { pose: p, rig: { sockets: r.sockets(), samples: new Map(), head: r.headSocket() } };
  });
  const fx = def.fx(f);
  const night = def.set === 'templeNight';
  const Props = def.Props;
  const Overlay = def.Overlay;
  return (
    <>
      <CameraRig cam={cam} />
      {def.set === 'custom' && def.Set ? (
        <def.Set f={f} t={t} debug={debug} />
      ) : def.set === 'winter' ? (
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
      <group ref={character}>
        {rig ? <primitive object={rig.root} /> : <Flexander pose={pose} />}
        {crew.map((r, i) => (
          <primitive key={i} object={r.root} />
        ))}
      </group>
      <group ref={things}>{Props && <Props shot={shot} pose={pose} props={st.props} rig={rigView} cast={cast} />}</group>
      <group ref={air} visible={!debug.includes('noair')}>
        <Atmosphere f={f} t={t} height={size.height} sunBoost={fx.sun} camPos={cam.pos} air={airDef} bursts={(def.bursts ?? []).map((b) => b.burst)} origins={origins} glints={def.glints?.(shot, pose, st.props) ?? []} />
      </group>
      {Overlay && <Overlay shot={shot} scene={overlay.scene} world={{ scene: worldScene, gl }} />}
      {def.words && <WordsOverlay f={f} words={def.words} scene={overlay.scene} />}
      {def.card.kind === 'plaque' ? (
        <PlaqueOverlay f={f} start={def.card.start} title={def.card.title} theme={def.card.theme} scene={overlay.scene} />
      ) : (
        <RibbonCardOverlay f={f} start={def.card.start} title={def.card.title} pts={def.card.pts} color={def.card.color} dark={def.card.dark} light={def.card.light} unit={def.card.unit} caption={def.card.caption} scene={overlay.scene} />
      )}
      <Post overlay={overlay} bloom={fx.bloom} aberration={fx.aberration} exposure={fx.exposure} gray={fx.gray} />
    </>
  );
}

/** A Remotion component for a clip. */
export function makeClip<P>(def: ClipDef<P>): React.FC<{ debug?: string }> {
  const Clip: React.FC<{ debug?: string }> = ({ debug = '' }) => {
    const frame = useCurrentFrame();
    const { width, height } = useVideoConfig();
    // the cards paint their type onto canvases: wait for the fonts first
    const [handle] = useState(() => delayRender('3D clip: fonts and model'));
    const [ready, setReady] = useState(false);
    const [rig, setRig] = useState<BlenderRig | null>(null);
    const [crew, setCrew] = useState<BlenderRig[]>([]);
    useEffect(() => {
      const url = staticFile('flexander/flexander.min.glb');
      const model = def.character === 'blender' ? loadBlenderRig(url).then((r) => { if (def.shorts) addShorts(r.flex); if (def.hands) paintHands(r.flex, def.hands); stiffen(r.flex, def.skirtStiff); setRig(r); }, cancelRender) : Promise.resolve();
      const extra = Promise.all((def.cast ?? []).map(() => loadExtraRig(url))).then((rs) => { if (def.shorts) rs.forEach((r) => addShorts(r.flex)); rs.forEach((r) => stiffen(r.flex, def.skirtStiff)); setCrew(rs); }, cancelRender);
      const fonts = Promise.all([document.fonts.load(`98px ${SFX_FONT}`), document.fonts.load(`98px "${TITLE_FONT}"`)]).catch(() => undefined);
      Promise.all([model, extra, fonts]).then(() => setReady(true));
    }, []);
    useEffect(() => {
      if (ready) continueRender(handle);
    }, [ready, handle]);
    return (
      <AbsoluteFill style={{ background: '#1A0F12' }}>
        {ready && (
          <ThreeCanvas width={width} height={height} flat shadows="percentage" dpr={1} gl={{ antialias: false, stencil: false, powerPreference: 'high-performance' }} camera={{ fov: 36, near: 0.05, far: 80, position: [0, 1, 4] }}>
            <World def={def} f={frame} debug={debug} rig={rig} crew={crew} />
          </ThreeCanvas>
        )}
      </AbsoluteFill>
    );
  };
  Clip.displayName = def.id;
  return Clip;
}
