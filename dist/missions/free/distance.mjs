import { segmentDistance } from '../../shared/contact.mjs';
import { heightAt, landscape } from '../../shared/terrain.mjs';
import { freeGround } from './ground.mjs';

// The distance to one face of the terrain mesh, or Infinity if its nearest point is on an edge.
// `besideX` is in the same row as the corner, and `besideZ` is in the next row.
function faceDistance({ x, y, z }, corner, besideX, besideZ) {
  const across = besideX[0] - corner[0],
    along = besideZ[2] - corner[2],
    skew = besideZ[0] - corner[0],
    slopeX = (besideX[1] - corner[1]) / across,
    slopeZ = (besideZ[1] - corner[1] - slopeX * skew) / along,
    gap = y - corner[1] - slopeX * (x - corner[0]) - slopeZ * (z - corner[2]),
    steepness = 1 + slopeX * slopeX + slopeZ * slopeZ;
  const v = (z + (slopeZ * gap) / steepness - corner[2]) / along,
    u = (x + (slopeX * gap) / steepness - corner[0] - v * skew) / across;
  return u >= 0 && v >= 0 && u + v <= 1 ? Math.abs(gap) / Math.sqrt(steepness) : Infinity;
}
// The distance to one cell, or `nearest` if the cell is not nearer. `n` is its first point.
function cellDistance({ points, stride }, n, p, nearest) {
  const A = points[n],
    B = points[n + 1],
    C = points[n + stride],
    D = points[n + stride + 1];
  if (p.y - Math.max(A[1], B[1], C[1], D[1]) >= nearest) return nearest;
  // The next cells own the other two edges.
  return Math.min(
    nearest,
    faceDistance(p, A, B, C),
    faceDistance(p, D, C, B),
    segmentDistance(p, A, B),
    segmentDistance(p, A, C),
    segmentDistance(p, B, C),
  );
}
// The distance to the cells of one row. `first` is the first point of the row, and `west` and
// `east` are the limits of the search.
function rowDistance(land, first, p, { west, east, nearest }) {
  const { points, spacing, stride } = land,
    end = first + stride - 1,
    across = (stride - 1) / 2,
    column = Math.max(0, Math.min(stride - 1, Math.floor(west / spacing) + across));
  // The lines are not evenly spaced, so find the first one that is outside in both rows.
  let n = first + column;
  while (n > first && Math.max(points[n][0], points[n + stride][0]) > west) n--;
  for (; n < end && Math.min(points[n][0], points[n + stride][0]) <= east; n++)
    nearest = cellDistance(land, n, p, nearest);
  return nearest;
}
/**
 * The distance to the nearest ground in layout units, or `limit` if no ground is nearer.
 * The mesh has no ground below 0, so the height above the ground covers the flat areas.
 */
export function groundDistance(p, limit) {
  const { x, y, z } = p,
    land = landscape(freeGround),
    { points, spacing, extent, stride } = land,
    last = points.length / stride - 2;
  const search = { nearest: Math.min(limit, Math.max(0, y - heightAt(freeGround, x, z))) };
  search.west = x - search.nearest;
  search.east = x + search.nearest;
  const start = Math.max(0, Math.floor((z - search.nearest) / spacing) + extent),
    end = Math.min(last, Math.floor((z + search.nearest) / spacing) + extent);
  for (let j = start; j <= end; j++) search.nearest = rowDistance(land, j * stride, p, search);
  return search.nearest;
}
