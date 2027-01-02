import { speedScale } from './boarding.mjs';
import { destination, landingFloor } from './missions.mjs';
import { clearance } from './terrain.mjs';

// Course targets are authored in layout units. Convert them to metres
// before measuring range, even during the orbital and boarding sequences.
export function navigation(s, course) {
  const p = destination(course, s.time, s.level, s.rescue),
    k = s.scale ?? 1;
  const kmh = Math.hypot(s.vx, s.vy, s.vz) * speedScale;
  let range = 0;
  if (p) {
    const dx = p.x * k - s.x,
      dy = p.y * k - s.y,
      dz = p.z * k - s.z;
    if (course === 'valley') range = Math.max(0, dz);
    else if (course === 'carrier' || course === 'courier') range = Math.hypot(dx, dy, dz);
    else range = Math.hypot(dx, dz);
  }
  const height =
    course === 'carrier'
      ? range
      : course === 'descent' || course === 'valley'
        ? s.y
        : Math.min(clearance(s, course), s.y - landingFloor(s, course));
  return { height, range, kmh };
}
export function distance(metres) {
  return metres >= 1000 ? (metres / 1000).toFixed(1) + ' km' : Math.ceil(metres) + ' m';
}
