// Builds the triangle mesh of the ground of a level. Each cell is split along the line
// from its southeast to its northwest corner. "The ground" in AGENTS.md describes a plan.
import { clamp, random } from './numbers.mjs';

export const daylight = (nx, ny, nz) =>
  clamp(0.24 + (-0.74 * nx + 0.39 * ny + 0.19 * nz) / Math.hypot(nx, ny, nz));

// The number of cells on each side of the start, and the number of points in a row.
function gridOf({ spacing = 16, south = 624, north = south, side = south }) {
  const extent = south / spacing,
    last = north / spacing,
    across = side / spacing;
  return { spacing, extent, last, across, stride: across * 2 + 1, rowCount: extent + last + 1 };
}
// The height of a peak at a place, or 0 outside it. `round` makes a dome.
function heightOfPeak([px, pz, h, rx, rz, round], x, z, relief) {
  const dx = Math.abs((x - px) / rx),
    dz = Math.abs((z - pz) / rz);
  const r = round ? Math.hypot(dx, dz) : 0.54 * Math.max(dx, dz) + 0.46 * Math.hypot(dx, dz);
  if (r >= 1) return 0;
  const profile =
    (round ? 1 - r * r : 1 - r) * (1 + (random(x, z, 18) - 0.5) * Math.min(0.6, r * 1.52));
  return h * profile * (relief ? relief(profile) : 1);
}
// Rasterize each peak only over the samples it can reach.
function addPeak(heights, grid, peak, relief) {
  const { spacing, extent, across, last, stride } = grid,
    [px, pz, , rx, rz] = peak;
  const i0 = Math.max(-across, Math.ceil((px - rx) / spacing));
  const i1 = Math.min(across, Math.floor((px + rx) / spacing));
  const j0 = Math.max(-extent, Math.ceil((pz - rz) / spacing));
  const j1 = Math.min(last, Math.floor((pz + rz) / spacing));
  for (let j = j0; j <= j1; j++)
    for (let i = i0; i <= i1; i++) {
      const k = (j + extent) * stride + i + across;
      heights[k] = Math.max(heights[k], heightOfPeak(peak, i * spacing, j * spacing, relief));
    }
}
function peakHeights(grid, { peaks, relief, adjust }) {
  const heights = new Float64Array(grid.stride * grid.rowCount);
  for (const peak of peaks) addPeak(heights, grid, peak, relief);
  adjust?.(heights, grid);
  return heights;
}
function meshPoints(grid, { line, height }, heights) {
  const { spacing, extent, across, last } = grid,
    points = [];
  for (let j = -extent; j <= last; j++)
    for (let i = -across; i <= across; i++) {
      const z = j * spacing,
        x = line ? line(i, z) : i * spacing;
      points.push([x, height(x, z, heights[points.length]), z]);
    }
  return points;
}
function triangle(a, b, c, spacing) {
  const nx = (b[1] - a[1]) * (c[2] - a[2]) - (b[2] - a[2]) * (c[1] - a[1]);
  const nz = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
  // a and c are in the same row.
  const ny = spacing * Math.abs(c[0] - a[0]);
  return {
    vertices: [a, b, c],
    nx: nx / ny,
    ny: 1,
    nz: nz / ny,
    light: daylight(nx, ny, nz),
    alt: (a[1] + b[1] + c[1]) / 3,
  };
}
// The two triangles of a cell, or null if the cell is level ground at height 0.
// Ground that also goes below 0 keeps its level cells.
function tileOf([A, B, C, D], spacing, belowZero) {
  const peak = Math.max(A[1], B[1], C[1], D[1]);
  if (!peak && !belowZero) return null;
  const faces = [];
  if (belowZero || A[1] + B[1] + C[1]) faces.push(triangle(A, C, B, spacing));
  if (belowZero || B[1] + C[1] + D[1]) faces.push(triangle(D, B, C, spacing));
  const centerY = (peak + Math.min(A[1], B[1], C[1], D[1])) / 2;
  const centerX = (A[0] + D[0]) / 2,
    halfX = Math.max(D[0] - centerX, Math.abs(B[0] - centerX), Math.abs(C[0] - centerX));
  const radius = Math.sqrt(halfX * halfX + (spacing * spacing) / 4 + (peak - centerY) ** 2);
  return { x: centerX, z: A[2] + spacing / 2, centerY, radius, peak, faces };
}
// `rows` has the index of the first tile of each row.
function meshTiles({ stride, rowCount, spacing }, points, belowZero) {
  const tiles = [],
    rows = [];
  for (let j = 0; j < rowCount - 1; j++) {
    rows.push(tiles.length);
    for (let n = j * stride; n < (j + 1) * stride - 1; n++) {
      const corners = [points[n], points[n + 1], points[n + stride], points[n + stride + 1]],
        tile = tileOf(corners, spacing, belowZero);
      if (tile) tiles.push(tile);
    }
  }
  rows.push(tiles.length);
  return { tiles, rows };
}
export function buildGround(plan) {
  const grid = gridOf(plan),
    { spacing, extent, stride, rowCount } = grid,
    { center, line, level, belowZero = false, peaks } = plan,
    points = meshPoints(grid, plan, peakHeights(grid, plan)),
    centers = Array.from({ length: rowCount }, (_, j) => center?.((j - extent) * spacing) ?? 0);
  return {
    points,
    ...meshTiles(grid, points, belowZero),
    centers,
    spacing,
    extent,
    stride,
    level,
    peaks,
    belowZero,
    evenLines: !line,
  };
}
