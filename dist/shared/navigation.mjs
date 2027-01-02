import { landingFloor } from './landing.mjs';
import { speedScale } from './scale.mjs';
import { clearance } from './terrain.mjs';

const levelRange = (dx, dy, dz) => Math.hypot(dx, dz);
const heightAboveSurface = (s) => Math.min(clearance(s), s.y - landingFloor(s));
// Course targets are authored in layout units. Convert them to metres
// before measuring range, even during the orbital and boarding sequences.
export function navigation(s) {
  const { target, range: rangeOf = levelRange, altitude = heightAboveSurface } = s.mission,
    p = target?.(s),
    k = s.scale ?? 1;
  const kmh = Math.hypot(s.vx, s.vy, s.vz) * speedScale,
    range = p ? rangeOf(p.x * k - s.x, p.y * k - s.y, p.z * k - s.z) : 0;
  return { height: altitude(s, range), range, kmh };
}
export function distance(metres) {
  return metres >= 1000 ? (metres / 1000).toFixed(1) + ' km' : Math.ceil(metres) + ' m';
}
