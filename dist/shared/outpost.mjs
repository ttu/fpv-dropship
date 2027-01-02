// The mountains and the outpost of the flights that end there. North is +Z. The terrain mesh and
// the wind share the summits of a level. Positions and radii are in layout units.
import { alongCanyon, wallLine } from './canyon-walls.mjs';
import { scatteredPeaks } from './mountains.mjs';
import { clamp, ease, random } from './numbers.mjs';

export const station = { x: 32, y: 26, z: 1792, vx: 0, vy: 0, vz: 0 };
// Raise the relief without moving the peaks or changing their footprints.
const peakScale = 1.5;
export const raised = (summits) =>
  summits.map(([x, z, h, rx, rz]) => [x, z, h * peakScale, rx, rz]);
// The width of each narrow pass at flying height, for each level.
const passWidths = [26.7, 19.6, 14.2];
// The cliffs beside a narrow pass. Each one leans out from its foot,
// so that the pass has its nominal width at flying height.
export const cliffRun = 4,
  cliffFoot = (level) => passWidths[level - 1] / 2 - 1;
export function mountainFloor(x, z) {
  // Fold the valley floor in several directions beneath the steeper peaks.
  // Taper to a low basin under the ring and a single launch vertex at zero.
  const folds =
    10 +
    3.6 * Math.sin(0.046 * z + 0.032 * x) +
    2.4 * Math.cos(0.073 * x - 0.025 * z) +
    1.8 * Math.sin(0.11 * z - 0.055 * x) +
    4 * (random(x, z, 413) - 0.5);
  const basin = ease(clamp((Math.hypot(x - station.x, z - station.z) - 20) / 72));
  return Math.max(0.6, folds) * (0.19 + 0.81 * basin) * clamp(Math.hypot(x, z) / 32);
}
// Leave the flight corridors at the foot of the mountain intact.
// Blend the extra relief into the upper two thirds of each peak.
const relief = (profile) =>
  (1 + (peakScale - 1) * ease(clamp((profile - 0.33) / 0.67))) / peakScale;
const spacing = 16,
  north = spacing * Math.ceil((station.z + 400) / spacing);
export const passAt = (passes, z) => passes.find((pass) => alongCanyon(pass, z));
function passLine(passes, i, z, level) {
  const pass = passAt(passes, z),
    side = pass ? i - pass.x / spacing : Infinity;
  return Math.abs(side) <= 2 ? wallLine(side, pass.x, cliffFoot(level), cliffRun) : i * spacing;
}
const nearRoute = (x, z) => Math.abs(x) < 288 && z > -256;
/** The plan of the ground between the start and the outpost, without its height. */
export const outpostPlan = (level, summits, passes) => ({
  level,
  north,
  peaks: [...summits, ...scatteredPeaks({ north, keepOut: nearRoute, rise: peakScale })],
  relief,
  line: (i, z) => passLine(passes, i, z, level),
});
