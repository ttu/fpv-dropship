// The ground of a level: its mesh, the height at a place and the warnings. `ground` is the
// function of the level that returns the plan of its mesh. A level without it has height 0.
import { buildGround } from './ground-mesh.mjs';

const lands = new Map();
/** The mesh of a ground. It builds the mesh the first time, and again when the level changes it. */
export function landscape(ground, level = 1) {
  let land = lands.get(ground);
  if (!land || (land.level && land.level !== level)) {
    land = buildGround(ground(level));
    lands.set(ground, land);
  }
  return land;
}
// The height where the grid lines are evenly spaced. `gx` and `gz` count the cells.
function evenHeight({ points, stride }, gx, gz) {
  const i = Math.floor(gx),
    j = Math.floor(gz);
  if (i < 0 || i >= stride - 1) return 0;
  const u = gx - i,
    v = gz - j,
    n = j * stride + i;
  const A = points[n][1],
    B = points[n + 1][1],
    C = points[n + stride][1],
    D = points[n + stride + 1][1];
  return u + v <= 1 ? A * (1 - u - v) + B * u + C * v : D * (u + v - 1) + C * (1 - u) + B * (1 - v);
}
// The place of a grid line between two rows. `v` is the part of the way to the next row.
const lineX = (points, stride, n, v) => (1 - v) * points[n][0] + v * points[n + stride][0];
// The height where the grid lines are not evenly spaced. `gx` gives the line to start from.
// The height outside the mesh is 0.
function unevenHeight({ points, stride }, x, gx, gz) {
  const j = Math.floor(gz),
    v = gz - j,
    first = j * stride,
    last = first + stride - 2;
  let n = first + Math.max(0, Math.min(stride - 2, Math.floor(gx)));
  while (n > first && x < lineX(points, stride, n, v)) n--;
  while (n < last && x >= lineX(points, stride, n + 1, v)) n++;
  const west = lineX(points, stride, n, v),
    east = lineX(points, stride, n + 1, v);
  if (x < west || x >= east) return 0;
  const A = points[n],
    B = points[n + 1],
    C = points[n + stride],
    D = points[n + stride + 1];
  const u = (x - west) / (B[0] - A[0]);
  if (u + v <= 1) return A[1] * (1 - u - v) + B[1] * u + C[1] * v;
  const w = (east - x) / (D[0] - C[0]);
  return D[1] * (v - w) + C[1] * w + B[1] * (1 - v);
}
/** The height of the ground. All values are in layout units. */
export function heightAt(ground, x, z, level = 1) {
  if (!ground) return 0;
  const land = landscape(ground, level),
    { spacing, extent, stride, centers } = land;
  const gz = z / spacing + extent,
    j = Math.floor(gz);
  if (j < 0 || j >= centers.length - 1) return 0;
  const center = centers[j] + (gz - j) * (centers[j + 1] - centers[j]);
  const gx = (x - center) / spacing + (stride - 1) / 2;
  return land.evenLines ? evenHeight(land, gx, gz) : unevenHeight(land, x, gx, gz);
}
/** The height of the ground below a place, in metres. */
export function groundHeight(s, x, z) {
  const k = s.scale ?? 1;
  return k * heightAt(s.mission.ground, x / k, z / k, s.level);
}
export function clearance(s) {
  return Math.max(0, s.y - groundHeight(s, s.x, s.z));
}
// Six steps along the current velocity vector cover the next 2.28 seconds.
export const warningStep = 0.38,
  warningSteps = 6;
/** True if the drone is less than `margin` metres above the ground in `t` seconds. */
export function lowAfter(s, margin, t) {
  const { ground, isSafe } = s.mission,
    x = s.x + t * s.vx,
    y = s.y + s.vy * t,
    z = s.z + t * s.vz,
    h = groundHeight(s, x, z);
  if (isSafe?.(s, { x, y, z, h })) return false;
  return (h > 0.2 || landscape(ground, s.level).belowZero) && y - h < margin;
}
export function terrainWarning(s, margin = 6) {
  if (!s.mission.ground) return false;
  // Display a warning for rising ground along the current velocity vector.
  for (let i = 0; i <= warningSteps; i++) if (lowAfter(s, margin, i * warningStep)) return true;
  return false;
}
