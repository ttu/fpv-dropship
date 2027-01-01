import { cityAt } from './courier.mjs';
import { entry } from './descent.mjs';
import { station } from './meridian.mjs';
const openCity = () => ({ side: Infinity, back: -Infinity, front: Infinity });
// Limits in layout units, where they differ from the defaults in flightArea().
// The exit gate and the Wayfarer end their flights first, so they need no front limit.
const limits = {
  free: () => ({ side: 1100, back: -1100, front: 1100 }),
  port: () => ({ front: station.z + 128 }),
  narrows: () => ({ front: station.z + 128 }),
  valley: () => ({ front: Infinity }),
  descent: () => ({ top: 420, back: entry.z - 90 }),
  carrier: () => ({ side: 125, bottom: -85, top: 85, back: -90, front: Infinity }),
  courier: (level) => ({ front: cityAt(level).finish + 80 }),
  city: openCity,
  rescue: openCity,
};
const warningSeconds = 3;

// Limits in metres. The default top is 350 m at both course scales.
export function flightArea(course, level, k) {
  const {
    side = 550,
    bottom = -Infinity,
    top = 350 / k,
    back = -550,
    front = 550,
  } = limits[course]?.(level) ?? {};
  return { side: side * k, bottom: bottom * k, top: top * k, back: back * k, front: front * k };
}
const beyondSides = (area, x, z) => Math.abs(x) > area.side || z < area.back || z > area.front;
export function outsideArea({ area, x, y, z }) {
  return y > area.top || y < area.bottom || beyondSides(area, x, z);
}
// Project the current velocity, so the warning stops when the pilot turns back.
export function areaWarning({ area, x, y, z, vx, vy, vz }) {
  const height = y + vy * warningSeconds;
  const cues = [];
  if (height > area.top) cues.push('Descend');
  else if (height < area.bottom) cues.push('Climb');
  if (beyondSides(area, x + vx * warningSeconds, z + vz * warningSeconds)) cues.push('Turn back');
  return cues.length ? 'Flight area ends · ' + cues.join(' · ') : '';
}
