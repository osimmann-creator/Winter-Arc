import React from 'react';
import { bagAlt } from './jokes/bag-alt';
import { crossingAlt } from './jokes/crossing-alt';
import { fightAlt } from './jokes/fight-alt';
import { ironAlt } from './jokes/iron-alt';
import { momAlt } from './jokes/mom-alt';
import { satelliteAlt } from './jokes/satellite-alt';
import { timesheetAlt } from './jokes/timesheet-alt';
import { makeClip } from './kit/stage';

// Alternate takes of the inside jokes (joke-<id>-alt-3d): the same story and
// the same end card as the first 3D clip, in a new setting with new moves, so
// a joke that played recently looks fresh the next time it comes up.

export const JOKES_ALT_3D: Record<string, React.FC<{ debug?: string }>> = {
  'joke-iron-alt-3d': makeClip(ironAlt),
  'joke-timesheet-alt-3d': makeClip(timesheetAlt),
  'joke-crossing-alt-3d': makeClip(crossingAlt),
  'joke-bag-alt-3d': makeClip(bagAlt),
  'joke-satellite-alt-3d': makeClip(satelliteAlt),
  'joke-mom-alt-3d': makeClip(momAlt),
  'joke-fight-alt-3d': makeClip(fightAlt),
};
export const JOKE_ALT_COMPS: [string, string][] = [
  ['IronAlt3D', 'joke-iron-alt-3d'],
  ['TimesheetAlt3D', 'joke-timesheet-alt-3d'],
  ['CrossingAlt3D', 'joke-crossing-alt-3d'],
  ['BagAlt3D', 'joke-bag-alt-3d'],
  ['SatelliteAlt3D', 'joke-satellite-alt-3d'],
  ['MomAlt3D', 'joke-mom-alt-3d'],
  ['FightAlt3D', 'joke-fight-alt-3d'],
];
