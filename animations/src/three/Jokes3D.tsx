import React from 'react';
import { busted } from './jokes/busted';
import { crossing } from './jokes/crossing';
import { finalcall } from './jokes/finalcall';
import { worthit } from './jokes/worthit';
import { grandTheft } from './jokes/grandtheft';
import { groundhog } from './jokes/groundhog';
import { nye } from './jokes/nye';
import { parole } from './jokes/parole';
import { partners } from './jokes/partners';
import { scared } from './jokes/scared';
import { thanksgiving } from './jokes/thanksgiving';
import { wanted } from './jokes/wanted';
import { warHero } from './jokes/warhero';
import { wasted } from './jokes/wasted';
import { xmas } from './jokes/xmas';
import { makeClip } from './kit/stage';

// The inside jokes in 3D with the Blender Flexander (joke-<id>-3d), one
// Remotion component per clip. Each keeps its cartoon clip's beats, words and
// end card, so its sound is the cartoon clip's own (sound/cues.py).

export const JOKES_3D: Record<string, React.FC<{ debug?: string }>> = {
  'joke-scared-3d': makeClip(scared),
  'joke-grandtheft-3d': makeClip(grandTheft),
  'joke-wanted-3d': makeClip(wanted),
  'joke-busted-3d': makeClip(busted),
  'joke-wasted-3d': makeClip(wasted),
  'joke-parole-3d': makeClip(parole),
  'joke-partners-3d': makeClip(partners),
  'joke-warhero-3d': makeClip(warHero),
  'joke-thanksgiving-3d': makeClip(thanksgiving),
  'joke-xmas-3d': makeClip(xmas),
  'joke-nye-3d': makeClip(nye),
  'joke-groundhog-3d': makeClip(groundhog),
  'joke-crossing-3d': makeClip(crossing),
  'joke-finalcall-3d': makeClip(finalcall),
  'joke-worthit-3d': makeClip(worthit),
};
/** the composition id for each clip, e.g. Wanted3D */
export const JOKE_COMPS: [string, string][] = [
  ['Scared3D', 'joke-scared-3d'],
  ['GrandTheft3D', 'joke-grandtheft-3d'],
  ['Wanted3D', 'joke-wanted-3d'],
  ['Busted3D', 'joke-busted-3d'],
  ['Wasted3D', 'joke-wasted-3d'],
  ['Parole3D', 'joke-parole-3d'],
  ['Partners3D', 'joke-partners-3d'],
  ['WarHero3D', 'joke-warhero-3d'],
  ['Thanksgiving3D', 'joke-thanksgiving-3d'],
  ['Xmas3D', 'joke-xmas-3d'],
  ['Nye3D', 'joke-nye-3d'],
  ['Groundhog3D', 'joke-groundhog-3d'],
  ['Crossing3D', 'joke-crossing-3d'],
  ['FinalCall3D', 'joke-finalcall-3d'],
  ['Worthit3D', 'joke-worthit-3d'],
];

/** Half-size preview of any joke: --props='{"clip":"joke-wanted-3d"}'. */
export const JokePreview3D: React.FC<{ clip?: string; debug?: string }> = ({ clip = 'joke-wanted-3d', debug }) => {
  const C = JOKES_3D[clip];
  return <C debug={debug} />;
};
