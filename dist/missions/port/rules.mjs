import { outpostRules, reachOutpost } from '../../shared/outpost-rules.mjs';
import { station } from '../../shared/outpost.mjs';
import { layoutPoint } from '../../shared/scale.mjs';
import { portGround } from './ground.mjs';

export const rules = {
  ...outpostRules,
  ground: portGround,
  check: (s) => reachOutpost(s, layoutPoint(s)),
  waypoint: () => station,
};
