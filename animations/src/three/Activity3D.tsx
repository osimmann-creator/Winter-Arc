import React from 'react';
import { run1 } from './activity/run1';
import { frost } from './activity/frost';
import { torch } from './activity/torch';
import { owl } from './activity/owl';
import { goose } from './activity/goose';
import { rush } from './activity/rush';
import { green } from './activity/green';
import { pigeon } from './activity/pigeon';
import { bridge } from './activity/bridge';
import { coffee } from './activity/coffee';
import { kom } from './activity/kom';
import { sendit } from './activity/sendit';
import { sprint } from './activity/sprint';
import { knockout } from './activity/knockout';
import { mainEvent } from './activity/mainevent';
import { flyingKnee } from './activity/flyingknee';
import { champ } from './activity/champ';
import { jickleKing } from './activity/king';
import { chefsKiss } from './activity/chef';
import { jickleErne } from './activity/erne';
import { jickleJickled } from './activity/jickled';
import { jickleQuick } from './activity/quick';
import { voloSkySpike } from './activity/volo';
import { soccerGolazo } from './activity/soccer';
import { dateNight } from './activity/date';
import { cheersFellas } from './activity/beers';
import { bigBrain } from './activity/reading';
import { makeClip } from './kit/stage';

// The activity celebrations in 3D with the Blender Flexander (run-1-3d and
// on), one Remotion component per clip, made from the cartoon clips' beats,
// words and footsteps.
export const ACTIVITY_3D: Record<string, React.FC<{ debug?: string }>> = {
  'run-1-3d': makeClip(run1),
  'run-2-3d': makeClip(frost),
  'run-3-3d': makeClip(torch),
  'run-4-3d': makeClip(owl),
  'run-5-3d': makeClip(goose),
  'run-6-3d': makeClip(rush),
  'run-7-3d': makeClip(green),
  'run-8-3d': makeClip(pigeon),
  'run-9-3d': makeClip(bridge),
  'run-10-3d': makeClip(coffee),
  'bike-1-3d': makeClip(kom),
  'bike-2-3d': makeClip(sendit),
  'bike-3-3d': makeClip(sprint),
  'mma-1-3d': makeClip(knockout),
  'mma-2-3d': makeClip(mainEvent),
  'mma-3-3d': makeClip(flyingKnee),
  'mma-4-3d': makeClip(champ),
  'jickle-1-3d': makeClip(jickleKing),
  'jickle-2-3d': makeClip(chefsKiss),
  'jickle-3-3d': makeClip(jickleErne),
  'jickle-4-3d': makeClip(jickleJickled),
  'jickle-5-3d': makeClip(jickleQuick),
  'volo-1-3d': makeClip(voloSkySpike),
  'soccer-1-3d': makeClip(soccerGolazo),
  'date-1-3d': makeClip(dateNight),
  'beers-1-3d': makeClip(cheersFellas),
  'reading-1-3d': makeClip(bigBrain),
};

/** composition id → clip id (the build script's MAP rows use these names) */
export const ACTIVITY_COMPS: [string, string][] = [
  ['SpeedDemon3D', 'run-1-3d'],
  ['FrostMiles3D', 'run-2-3d'],
  ['Torch3D', 'run-3-3d'],
  ['NightOwl3D', 'run-4-3d'],
  ['GooseChase3D', 'run-5-3d'],
  ['RushHour3D', 'run-6-3d'],
  ['GreenLight3D', 'run-7-3d'],
  ['PigeonPanic3D', 'run-8-3d'],
  ['BridgeRun3D', 'run-9-3d'],
  ['CoffeeRun3D', 'run-10-3d'],
  ['BikeKOM3D', 'bike-1-3d'],
  ['BikeSendIt3D', 'bike-2-3d'],
  ['BikeSprint3D', 'bike-3-3d'],
  ['MMAKnockout3D', 'mma-1-3d'],
  ['MMAMainEvent3D', 'mma-2-3d'],
  ['MMAFlyingKnee3D', 'mma-3-3d'],
  ['MMAChamp3D', 'mma-4-3d'],
  ['JickleKing3D', 'jickle-1-3d'],
  ['JickleChef3D', 'jickle-2-3d'],
  ['JickleErne3D', 'jickle-3-3d'],
  ['JickleJickled3D', 'jickle-4-3d'],
  ['JickleQuick3D', 'jickle-5-3d'],
  ['VoloSkySpike3D', 'volo-1-3d'],
  ['SoccerGolazo3D', 'soccer-1-3d'],
  ['DateNight3D', 'date-1-3d'],
  ['CheersFellas3D', 'beers-1-3d'],
  ['BigBrain3D', 'reading-1-3d'],
];

/** clips that don't run the usual 135 frames */
export const ACTIVITY_FRAMES: Record<string, number> = {};

/** Half-size preview: --props='{"clip":"run-1-3d"}'. */
export const ActivityPreview3D: React.FC<{ clip?: string; debug?: string }> = ({ clip = 'run-1-3d', debug }) => {
  const C = ACTIVITY_3D[clip];
  return <C debug={debug} />;
};
