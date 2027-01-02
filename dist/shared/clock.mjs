// The time that is left on a level with a time limit. `limits` has the limits of each level.
export function remaining(s, limits) {
  return Math.max(0, limits[s.level - 1].seconds - s.time);
}
export function clock(seconds) {
  const t = Math.ceil(seconds);
  return String(Math.floor(t / 60)).padStart(2, '0') + ':' + String(t % 60).padStart(2, '0');
}
