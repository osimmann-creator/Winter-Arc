import React from 'react';
import { run1 } from './activity/run1';
import { frost } from './activity/frost';
import { makeClip } from './kit/stage';

// The activity celebrations in 3D with the Blender Flexander (run-1-3d and
// on), one Remotion component per clip, made from the cartoon clips' beats,
// words and footsteps.
export const ACTIVITY_3D: Record<string, React.FC<{ debug?: string }>> = {
  'run-1-3d': makeClip(run1),
  'run-2-3d': makeClip(frost),
};

/** composition id → clip id (the build script's MAP rows use these names) */
export const ACTIVITY_COMPS: [string, string][] = [
  ['SpeedDemon3D', 'run-1-3d'],
  ['FrostMiles3D', 'run-2-3d'],
];

/** clips that don't run the usual 135 frames */
export const ACTIVITY_FRAMES: Record<string, number> = {};

/** Half-size preview: --props='{"clip":"run-1-3d"}'. */
export const ActivityPreview3D: React.FC<{ clip?: string; debug?: string }> = ({ clip = 'run-1-3d', debug }) => {
  const C = ACTIVITY_3D[clip];
  return <C debug={debug} />;
};
