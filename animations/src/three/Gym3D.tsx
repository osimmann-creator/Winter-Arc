import React from 'react';
import { atlasMode, atlasModeBlender } from './clips/atlasMode';
import { beastMode, beastModeBlender } from './clips/beastMode';
import { boxJump, boxJumpBlender } from './clips/boxJump';
import { gainsShake, gainsShakeBlender } from './clips/gainsShake';
import { hammerTime, hammerTimeBlender } from './clips/hammerTime';
import { gunShow, gunShowBlender, gunShowRetro } from './clips/gunShow';
import { legDay, legDayBlender } from './clips/legDay';
import { mirrorCheck, mirrorCheckBlender } from './clips/mirrorCheck';
import { raiseTheBar, raiseTheBarBlender } from './clips/raiseTheBar';
import { ropeStorm, ropeStormBlender } from './clips/ropeStorm';
import { zeusMode } from './clips/zeusMode';
import { makeClip } from './kit/stage';

// The 3D gym celebrations (gym-N-3d), one Remotion component per clip.
export const BeastMode3D = makeClip(beastMode);
export const BeastModeBlender3D = makeClip(beastModeBlender);
export const GunShow3D = makeClip(gunShow);
/** Gun Show with the Blender Flexander */
export const GunShowBlender3D = makeClip(gunShowBlender);
/** Gun Show with the retro Flexander in the early-2000s console look */
export const GunShowRetro3D = makeClip(gunShowRetro);
export const LegDay3D = makeClip(legDay);
export const LegDayBlender3D = makeClip(legDayBlender);
export const MirrorCheck3D = makeClip(mirrorCheck);
export const MirrorCheckBlender3D = makeClip(mirrorCheckBlender);
export const AtlasMode3D = makeClip(atlasMode);
export const AtlasModeBlender3D = makeClip(atlasModeBlender);
export const RaiseTheBar3D = makeClip(raiseTheBar);
export const RaiseTheBarBlender3D = makeClip(raiseTheBarBlender);
export const BoxJump3D = makeClip(boxJump);
export const BoxJumpBlender3D = makeClip(boxJumpBlender);
export const RopeStorm3D = makeClip(ropeStorm);
export const RopeStormBlender3D = makeClip(ropeStormBlender);
export const GainsShake3D = makeClip(gainsShake);
export const GainsShakeBlender3D = makeClip(gainsShakeBlender);
export const HammerTime3D = makeClip(hammerTime);
export const HammerTimeBlender3D = makeClip(hammerTimeBlender);
/** Zeus Mode, made for the Blender Flexander */
export const ZeusMode3D = makeClip(zeusMode);

export const CLIPS_3D: Record<string, React.FC<{ debug?: string }>> = {
  'gym-1-3d': BeastMode3D,
  'gym-1-3d-blender': BeastModeBlender3D,
  'gym-2-3d': GunShow3D,
  'gym-2-3d-blender': GunShowBlender3D,
  'gym-2-3d-retro': GunShowRetro3D,
  'gym-3-3d': LegDay3D,
  'gym-3-3d-blender': LegDayBlender3D,
  'gym-4-3d': AtlasMode3D,
  'gym-4-3d-blender': AtlasModeBlender3D,
  'gym-5-3d': MirrorCheck3D,
  'gym-5-3d-blender': MirrorCheckBlender3D,
  'gym-6-3d': RaiseTheBar3D,
  'gym-6-3d-blender': RaiseTheBarBlender3D,
  'gym-7-3d': BoxJump3D,
  'gym-7-3d-blender': BoxJumpBlender3D,
  'gym-8-3d': RopeStorm3D,
  'gym-8-3d-blender': RopeStormBlender3D,
  'gym-9-3d': GainsShake3D,
  'gym-9-3d-blender': GainsShakeBlender3D,
  'gym-10-3d': HammerTime3D,
  'gym-10-3d-blender': HammerTimeBlender3D,
  'gym-11-3d': ZeusMode3D,
};

/** Half-size preview of any clip: --props='{"clip":"gym-3-3d"}'. */
export const Preview3D: React.FC<{ clip?: string; debug?: string }> = ({ clip = 'gym-1-3d', debug }) => {
  const C = CLIPS_3D[clip];
  return <C debug={debug} />;
};
