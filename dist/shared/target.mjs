/** The target of the level and the way to it, in layout units. */
export function toTarget(s) {
  const p = s.mission.target(s),
    dx = p.x - s.x,
    dy = p.y - s.y,
    dz = p.z - s.z;
  return { p, dx, dy, dz, dist: Math.hypot(dx, dy, dz) };
}
/** The way to the target, with the numbers that only this level has. `s` is in layout units. */
export const approach = (s) => (s.mission.approach ?? toTarget)(s);
