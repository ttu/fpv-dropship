import { impactSeverity, resolveContact } from '../../shared/contact.mjs';
import { newDefence } from '../../shared/defence.mjs';
import { blockFace, landingApproach, setDown, touchDown } from '../../shared/landing.mjs';
import { layoutState, radius } from '../../shared/scale.mjs';
import { colony, colonyObstacle } from './colony.mjs';
import { descentGround } from './ground.mjs';
import { descentCeiling } from './limits.mjs';
import { gateRoutes } from './route.mjs';
import { entry } from './sky.mjs';

const target = () => colony;
// The drop starts with a dive at the same thrust, also if the pilot changed the throttle curve.
const drop = { z: entry.z, vy: -4.5, vz: 10, pitch: 20, throttle: 0.303 };
const start = () => drop;
// Allow a pilot on Easy to recover at the next window after one hit.
const intervals = [3.25, 1.8, 1];
const state = (level) => ({
  defence: newDefence({
    gates: gateRoutes[level - 1],
    ceiling: descentCeiling,
    intervalScale: intervals[level - 1],
  }),
});
// The limits define a clean touchdown. Here they only affect
// the damage estimate, never mission eligibility.
function approach(s) {
  const a = landingApproach(s),
    clean = !a.fast && !a.tilted,
    loss = clean ? 0 : Math.max(0, impactSeverity(a.speed * 3.6) - (s.bump?.peak ?? 0));
  a.ready = a.overPad && s.defence.hull > loss;
  return a;
}
function check(body) {
  const s = layoutState(body),
    a = approach(s),
    block = colonyObstacle(a, s.y, radius(body)),
    face = block && blockFace(s, a.p, block);
  if (face) {
    resolveContact(body, 'Colony collision', face);
    return;
  }
  if (body.y > 0.14) return;
  if (a.overPad) setDown(body, a);
  else touchDown(body, a, 0, 'Outside Pad 07');
}

export const rules = {
  target,
  starts: ['cruise'],
  start,
  state,
  ground: descentGround,
  approach,
  check,
  altitude: (s) => s.y,
  area: () => ({ top: 420, back: entry.z - 90 }),
};
