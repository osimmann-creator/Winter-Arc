import React from 'react';
import { busted } from './jokes/busted';
import { crossing } from './jokes/crossing';
import { finalcall } from './jokes/finalcall';
import { worthit } from './jokes/worthit';
import { mycar } from './jokes/mycar';
import { NOMAP_FRAMES, nomap } from './jokes/nomap';
import { basement } from './jokes/basement';
import { coin } from './jokes/coin';
import { bluehair } from './jokes/bluehair';
import { iron } from './jokes/iron';
import { bag } from './jokes/bag';
import { crash } from './jokes/crashout';
import { fight } from './jokes/fight';
import { puke } from './jokes/puke';
import { mma } from './jokes/mma';
import { radiator } from './jokes/radiator';
import { momClip } from './jokes/mom';
import { nets } from './jokes/nets';
import { liquor } from './jokes/liquor';
import { satellite } from './jokes/satellite';
import { philClip } from './jokes/phil';
import { timesheet } from './jokes/timesheet';
import { valentine } from './jokes/valentine';
import { grandTheft } from './jokes/grandtheft';
import { groundhog } from './jokes/groundhog';
import { nye } from './jokes/nye';
import { parole } from './jokes/parole';
import { partners } from './jokes/partners';
import { scared } from './jokes/scared';
import { mayo } from './jokes/mayo';
import { kickedout, kickedout2 } from './jokes/kickedout';
import { thanksgiving } from './jokes/thanksgiving';
import { wanted } from './jokes/wanted';
import { warHero } from './jokes/warhero';
import { wasted } from './jokes/wasted';
import { xmas } from './jokes/xmas';
import { besties } from './jokes/besties';
import { bestof40 } from './jokes/bestof40';
import { cleared } from './jokes/cleared';
import { diet } from './jokes/diet';
import { fridge } from './jokes/fridge';
import { jailbreak } from './jokes/jailbreak';
import { lockedout } from './jokes/lockedout';
import { pullout } from './jokes/pullout';
import { retire } from './jokes/retire';
import { signal } from './jokes/signal';
import { spring } from './jokes/spring';
import { volcano } from './jokes/volcano';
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
  'joke-mycar-3d': makeClip(mycar),
  'joke-nomap-3d': makeClip(nomap),
  'joke-basement-3d': makeClip(basement),
  'joke-coin-3d': makeClip(coin),
  'joke-bluehair-3d': makeClip(bluehair),
  'joke-iron-3d': makeClip(iron),
  'joke-bag-3d': makeClip(bag),
  'joke-crashout-3d': makeClip(crash),
  'joke-fight-3d': makeClip(fight),
  'joke-puke-3d': makeClip(puke),
  'joke-mma-3d': makeClip(mma),
  'joke-radiator-3d': makeClip(radiator),
  'joke-mom-3d': makeClip(momClip),
  'joke-nets-3d': makeClip(nets),
  'joke-liquor-3d': makeClip(liquor),
  'joke-satellite-3d': makeClip(satellite),
  'joke-phil-3d': makeClip(philClip),
  'joke-timesheet-3d': makeClip(timesheet),
  'joke-valentine-3d': makeClip(valentine),
  'joke-besties-3d': makeClip(besties),
  'joke-bestof40-3d': makeClip(bestof40),
  'joke-cleared-3d': makeClip(cleared),
  'joke-diet-3d': makeClip(diet),
  'joke-fridge-3d': makeClip(fridge),
  'joke-jailbreak-3d': makeClip(jailbreak),
  'joke-lockedout-3d': makeClip(lockedout),
  'joke-pullout-3d': makeClip(pullout),
  'joke-retire-3d': makeClip(retire),
  'joke-signal-3d': makeClip(signal),
  'joke-spring-3d': makeClip(spring),
  'joke-volcano-3d': makeClip(volcano),
  'joke-mayo-3d': makeClip(mayo),
  'joke-kickedout-3d': makeClip(kickedout),
  'joke-kickedout2-3d': makeClip(kickedout2),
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
  ['MyCar3D', 'joke-mycar-3d'],
  ['NoMap3D', 'joke-nomap-3d'],
  ['Basement3D', 'joke-basement-3d'],
  ['Coin3D', 'joke-coin-3d'],
  ['BlueHair3D', 'joke-bluehair-3d'],
  ['Iron3D', 'joke-iron-3d'],
  ['Bag3D', 'joke-bag-3d'],
  ['CrashOut3D', 'joke-crashout-3d'],
  ['Fight3D', 'joke-fight-3d'],
  ['Puke3D', 'joke-puke-3d'],
  ['MMA3D', 'joke-mma-3d'],
  ['Radiator3D', 'joke-radiator-3d'],
  ['Mom3D', 'joke-mom-3d'],
  ['Nets3D', 'joke-nets-3d'],
  ['Liquor3D', 'joke-liquor-3d'],
  ['Satellite3D', 'joke-satellite-3d'],
  ['Phil3D', 'joke-phil-3d'],
  ['Timesheet3D', 'joke-timesheet-3d'],
  ['Valentine3D', 'joke-valentine-3d'],
  ['Besties3D', 'joke-besties-3d'],
  ['BestOf403D', 'joke-bestof40-3d'],
  ['Cleared3D', 'joke-cleared-3d'],
  ['Diet3D', 'joke-diet-3d'],
  ['Fridge3D', 'joke-fridge-3d'],
  ['Jailbreak3D', 'joke-jailbreak-3d'],
  ['LockedOut3D', 'joke-lockedout-3d'],
  ['PullOut3D', 'joke-pullout-3d'],
  ['Retire3D', 'joke-retire-3d'],
  ['Signal3D', 'joke-signal-3d'],
  ['Spring3D', 'joke-spring-3d'],
  ['Volcano3D', 'joke-volcano-3d'],
  ['Mayo3D', 'joke-mayo-3d'],
  ['KickedOut3D', 'joke-kickedout-3d'],
  ['KickedOut23D', 'joke-kickedout2-3d'],
];

/** clips that run longer than the usual 165 frames */
export const JOKE_FRAMES: Record<string, number> = { 'joke-nomap-3d': NOMAP_FRAMES };

/** Half-size preview of any joke: --props='{"clip":"joke-wanted-3d"}'. */
export const JokePreview3D: React.FC<{ clip?: string; debug?: string }> = ({ clip = 'joke-wanted-3d', debug }) => {
  const C = JOKES_3D[clip];
  return <C debug={debug} />;
};
