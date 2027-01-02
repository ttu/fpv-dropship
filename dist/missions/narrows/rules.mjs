import { outpostRules, reachOutpost } from '../../shared/outpost-rules.mjs';
import { layoutPoint } from '../../shared/scale.mjs';
import { narrowsGround } from './ground.mjs';
import { hitLandmarks } from './landmarks.mjs';
import { waypoint } from './route.mjs';

export const rules = {
  ...outpostRules,
  ground: narrowsGround,
  check(s) {
    const p = layoutPoint(s);
    hitLandmarks(s, p);
    reachOutpost(s, p);
  },
  waypoint,
};
