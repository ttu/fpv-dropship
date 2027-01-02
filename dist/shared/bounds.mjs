const warningSeconds = 3;

/**
 * The limits of the flight in metres. `area` of a level gives the limits in layout units that are
 * different from the defaults. The default top is 350 m at both course scales.
 */
export function flightArea(mission, level, k) {
  const {
    side = 550,
    bottom = -Infinity,
    top = 350 / k,
    back = -550,
    front = 550,
  } = mission.area?.(level) ?? {};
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
