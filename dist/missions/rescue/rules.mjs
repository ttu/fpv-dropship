import { resolveContact } from '../../shared/contact.mjs';
import { cityMap, openCity, streetSpeed } from '../../shared/city-blocks.mjs';
import { layoutPoint } from '../../shared/scale.mjs';
import { toTarget } from '../../shared/target.mjs';
import { launch, newRescue, recovery, rescueTarget, roofHeight, updateRescue } from './trip.mjs';

// This level keeps the plain city, without the landmarks of City Free Flight.
const streets = cityMap();
const target = (s) => rescueTarget(s.rescue, s.level);
const approach = (s) => ({ ...toTarget(s), ...recovery(s), ground: true });
const floor = (s) => roofHeight(s.level, layoutPoint(s)) * s.scale;
function check(s, from, dt) {
  // The roof of a patient is a surface to land on, not an obstacle.
  const hit = !floor(s) && streets.obstacle(s);
  if (hit) resolveContact(s, hit.reason, hit.face);
  if (!s.crash) updateRescue(s, dt);
}

export const rules = {
  target,
  start: () => ({ ...launch, cruise: streetSpeed }),
  state: (level) => ({ rescue: newRescue(level) }),
  streets,
  floor,
  approach,
  check,
  area: openCity,
};
