import { clamp, ease, random } from './numbers.mjs';

const nearStart = (x, z) => Math.hypot(x - 25, z - 24) < 168;
/**
 * Mountains and knife-edge ridges beyond the course. `keepOut` keeps a place free, `north` is the
 * end of the ground and `rise` makes the mountains higher.
 */
export function scatteredPeaks({ north = 624, spacing = 16, keepOut = nearStart, rise = 1 } = {}) {
  const peaks = [];
  for (let i = -6; i <= 6; i++)
    for (let j = -6; j <= Math.max(6, Math.ceil(north / 112)); j++) {
      const x = i * 112 + (Math.round(random(i, j, 56) * 4) - 2) * spacing,
        z = j * 112 + (Math.round(random(i, j, 122) * 4) - 2) * spacing;
      if (keepOut(x, z)) continue;
      peaks.push([
        x,
        z,
        (33 + random(i, j, 4) * 92) * rise,
        86 + random(i, j, 91) * 50,
        82 + random(i, j, 83) * 64,
      ]);
    }
  return peaks;
}
// The mountains beside the courses near the start.
// x, z, elevation, east-west and north-south radii
export const lowPeaks = [
  [-64, 64, 43, 57, 73],
  [112, 64, 55, 59, 68],
  [-112, -48, 74, 95, 85],
  [128, -64, 51, 100, 82],
  [16, 176, 49, 102, 70],
  [-80, 160, 76, 108, 74],
  [224, 176, 99, 124, 145],
  [32, -128, 58, 98, 69],
];

// The ground is level inside an open area and rises beside it. `margin` is the distance from the area.
export function openGround(value, margin) {
  const height = value * ease(clamp(margin / 28));
  return height < 0.18 ? 0 : height;
}
