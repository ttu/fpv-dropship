import { ease } from './numbers.mjs';

// The strength of the gusts for each level.
const gusts = [1, 1.35, 1.7];
export const jetBase = 80;
const jetTop = 128;
const smooth = (t) => {
  if (t <= 0) return 0;
  return t >= 1 ? 1 : ease(t);
};
/** The wind at a place in layout units. `peaks` has the summits of the ground. */
export function mountainWind(s, peaks) {
  const { x, y, z, time, level } = s;
  let exposure = 0,
    crest = 0;
  for (const [px, pz, h, rx, rz] of peaks) {
    const u = (x - px) / rx,
      v = (z - pz) / rz;
    if (Math.abs(u) > 1.65 || Math.abs(v) > 1.65) continue;
    const d = Math.hypot(u, v);
    exposure = Math.max(exposure, smooth(1 - d / 1.65));
    crest = Math.max(crest, smooth((0.85 - d) / 0.6) * smooth((y / h - 0.55) / 0.35));
  }
  // The jet stream extends across the valleys above the ridgelines.
  const shear = Math.max(crest, smooth((y - jetBase) / (jetTop - jetBase)));
  // The valleys shelter the pilot. Keep a little turbulence along the
  // lower slopes, with progressively stronger gusts as the drone climbs.
  exposure *= 0.32 + 0.68 * smooth((y - 28) / (jetBase - 28));
  const gust = gusts[level - 1] * exposure;
  const speed = 1 + gust * 13 + shear * 39;
  const phase = time * 1.7 + z * 0.035 + x * 0.019;
  const angle = 0.8 * Math.sin(phase) + 0.35 * Math.cos(time * 0.83);
  const power = gust * gust * 0.34 + shear * 3.7;
  return {
    speed,
    shear,
    exposure,
    vx: speed * Math.cos(angle),
    vz: speed * Math.sin(angle),
    vy: (gust * 3 + shear * 12) * Math.sin(phase * 1.4),
    roll: power * (0.8 + Math.sin(phase * 2.7)),
    pitch: power * 0.53 * Math.cos(phase * 1.7),
  };
}
