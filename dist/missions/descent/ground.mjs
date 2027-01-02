import { alongCanyon, wallHeight, wallLine } from '../../shared/canyon-walls.mjs';
import { openGround, scatteredPeaks } from '../../shared/mountains.mjs';
import { random } from '../../shared/numbers.mjs';
import { canyon, gatePath } from './route.mjs';

const south = 832,
  spacing = 16;
const spurs = [
  [-96, 128, 171, 83, 114],
  [128, 160, 184, 96, 109],
  [-160, 80, 129, 117, 72],
  [192, 80, 123, 128, 88],
  [-48, 160, 60, 54, 55],
  [80, 160, 69, 61, 57],
  [-112, 256, 132, 91, 132],
  [160, 256, 145, 98, 133],
  [0, 384, 100, 146, 69],
  [-48, 48, 68, 61, 73],
  [64, 32, 57, 79, 80],
];
function canyonHeight(x, z, outer, level) {
  const path = gatePath(z, level),
    outside = Math.abs(x - path.x) - canyon.feet[level - 1];
  // The rims are above the gates.
  return wallHeight(outside, canyon.wallRun, path.y + 18 + 10 * random(x, z, 311), outer);
}
// Keep the way down and the settlement foundations clear.
function openHeight(x, z, peak) {
  const lane = z <= 132 ? Math.abs(x) - 10 : Math.abs(x - 10) - 15;
  const runway = Math.max(Math.abs(x - 27) - 63, Math.abs(z - 218) - 58);
  const base = Math.max(Math.abs(x - 27) - 103, Math.abs(z - 266) - 74);
  return openGround(peak, Math.min(Math.max(lane, z - 183, -100 - z), runway, base));
}
const nearCourse = (x, z) => Math.abs(x) < 209 && z > -125 && z < 416;
export const descentGround = (level) => ({
  level,
  south,
  peaks: [...spurs, ...scatteredPeaks({ north: south, keepOut: nearCourse })],
  line: (i, z) =>
    alongCanyon(canyon, z) && Math.abs(i) <= 2
      ? wallLine(i, gatePath(z, level).x, canyon.feet[level - 1], canyon.wallRun)
      : i * spacing,
  height: (x, z, peak) =>
    alongCanyon(canyon, z) ? canyonHeight(x, z, peak, level) : openHeight(x, z, peak),
});
