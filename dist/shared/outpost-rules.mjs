// The rules of the flights that end at the outpost: the time limit, the wind and the radio handoff.
import { boxFace, resolveContact } from './contact.mjs';
import { remaining } from './clock.mjs';
import { station } from './outpost.mjs';
import { layoutPoint } from './scale.mjs';
import { landscape } from './terrain.mjs';
import { mountainWind } from './wind.mjs';

const target = () => station;
function beforeStep(s) {
  const { limits } = s.mission;
  if (remaining(s, limits) >= 1e-8) return;
  s.time = limits[s.level - 1].seconds;
  s.crash = 'Time expired';
}
/** The wind at the drone. The peaks of the ground make the gusts. */
const windAt = (s) =>
  mountainWind(
    { ...layoutPoint(s), time: s.time, level: s.level },
    landscape(s.mission.ground, s.level).peaks,
  );
const hull = {
  x0: station.x - 65,
  x1: station.x + 65,
  base: station.y - 8,
  height: station.y + 8,
  z0: station.z,
  z1: station.z + 10,
};
/** `p` is the position of the drone in layout units. */
export function reachOutpost(body, p) {
  const { radius } = body.mission.limits[body.level - 1],
    dx = station.x - p.x,
    dy = station.y - p.y,
    dz = station.z - p.z;
  // Radio handoff works from any direction. A wide miss lets the pilot turn back.
  if (Math.hypot(dx, dy, dz) <= radius) body.complete = true;
  else if (Math.abs(dx) < 65 && Math.abs(dy) < 8 && -10 < dz && dz < 0)
    resolveContact(body, 'Hull strike', boxFace(p, body.scale, 0, hull));
}
/** The rules that the levels share, in the form that "A level" in AGENTS.md describes. */
export const outpostRules = {
  target,
  beforeStep,
  wind: windAt,
  area: () => ({ front: station.z + 128 }),
};
