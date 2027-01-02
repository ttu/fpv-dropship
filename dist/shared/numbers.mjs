export const clamp = (n, min = 0, max = 1) => Math.max(min, Math.min(max, n));
// A smooth step from 0 to 1.
export const ease = (t) => t * t * (3 - 2 * t);
// The same number between 0 and 1 for the same two places and seed, on each computer.
export function random(i, j, seed) {
  let v = Math.imul(i, 374761393) + Math.imul(j, 668265263) + seed;
  v = Math.imul(v ^ (v >>> 13), 1274126177);
  return ((v ^ (v >>> 16)) >>> 0) / 4294967296;
}
