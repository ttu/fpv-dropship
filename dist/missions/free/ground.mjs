import { alongCanyon, wallHeight, wallLine } from '../../shared/canyon-walls.mjs';
import { openGround, scatteredPeaks } from '../../shared/mountains.mjs';
import { clamp, random } from '../../shared/numbers.mjs';
import { heightAt } from '../../shared/terrain.mjs';
import { freeMountains, freeRadius, startHills, valleyDepth } from './mountains.mjs';
import { arch, flatTop, freeCanyon } from './places.mjs';

const spacing = 16;
const freePeaks = [
  [-48, 64, 34, 52, 54],
  [64, 96, 46, 74, 65],
  [0, 160, 18, 55, 44],
  [-112, -16, 48, 85, 90],
  [80, -32, 41, 71, 82],
  [0, -112, 64, 82, 72],
];
// This canyon bends more, so the lines farther out move with it, less and less.
function freeLine(i, z) {
  const { x, center, foot, wallRun } = freeCanyon,
    side = i - x / spacing;
  if (!alongCanyon(freeCanyon, z) || Math.abs(side) >= 12) return i * spacing;
  return Math.abs(side) > 2
    ? i * spacing + ((center(z) - x) * (12 - Math.abs(side))) / 10
    : wallLine(side, center(z), foot(z), wallRun);
}
// The height at a corner of the mesh in Free flight.
function freeHeight(x, z, value) {
  const dx = Math.abs(x - flatTop.x) / 16,
    dz = Math.abs(z - flatTop.z) / 16,
    // The corners of the flat top are cut off.
    ring = Math.max(dx, dz, 0.7 * (dx + dz));
  if (ring <= 2.1) return flatTop.height;
  if (ring < 4) return flatTop.height * (0.2 + 0.2 * random(x, z, 311)) * clamp(4 - ring);
  const { z0, z1, center, foot, wallRun } = freeCanyon;
  // Keep the start, the arch and both ends of the canyon open.
  const margin = Math.min(
    Math.max(Math.abs(x) - 8, Math.abs(z - 18) - 19),
    Math.max(Math.abs(x - arch.x) - 48, Math.abs(z - arch.z) - 44),
    Math.max(Math.abs(x - center(z0)) - 44, Math.abs(z - z0 + 24) - 24),
    Math.max(Math.abs(x - center(z1)) - 34, Math.abs(z - z1 - 24) - 24),
  );
  const height = openGround(value * (1 - valleyDepth(x, z)), margin);
  if (!alongCanyon(freeCanyon, z)) return height;
  const outside = Math.abs(x - center(z)) - foot(z);
  return wallHeight(outside, wallRun, 46 + 10 * random(x, z, 311), height);
}
const nearStart = (x, z) => Math.hypot(x - 25, z - 24) < 168 || Math.hypot(x, z) >= startHills;
export const freeGround = () => ({
  south: freeRadius,
  peaks: [
    ...freePeaks,
    ...scatteredPeaks({ north: freeRadius, keepOut: nearStart }),
    ...freeMountains(),
  ],
  line: freeLine,
  height: freeHeight,
});

// The ground is level only where the three corners of a face belong to the flat top.
export const onFlatTop = (x, z) =>
  Math.abs(x - flatTop.x) <= 32 &&
  Math.abs(z - flatTop.z) <= 32 &&
  heightAt(freeGround, x, z) > flatTop.height - 1e-6;
const besideFlatTop = (x, z) => Math.max(Math.abs(x - flatTop.x), Math.abs(z - flatTop.z)) < 48;
// From above, the flat top is a place to land, like the level ground. Its cliffs fall away
// from the rim, so they are no danger to a ship that stays above the top. A higher mountain
// beside the top is a danger. `ahead` is a place on the way with the ground height h, in metres.
export function aboveFlatTop(s, { x, y, z, h }) {
  const k = s.scale ?? 1,
    top = k * flatTop.height;
  if (s.y >= h && onFlatTop(x / k, z / k)) return true;
  return h <= top && y >= top && besideFlatTop(x / k, z / k);
}
