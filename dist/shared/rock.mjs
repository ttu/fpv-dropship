// A rock that the ground cannot show, because the ground has one height for each place. It is a
// closed mesh of rings. Drawing, collision and warnings use the same faces, in layout units.
import { segmentDistance } from './contact.mjs';
import { daylight } from './ground-mesh.mjs';

const sum = (corners, axis) => corners.reduce((total, v) => total + v[axis], 0);
function face(a, b, c) {
  const [ux, uy, uz] = [b[0] - a[0], b[1] - a[1], b[2] - a[2]],
    [vx, vy, vz] = [c[0] - a[0], c[1] - a[1], c[2] - a[2]],
    [nx, ny, nz] = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx],
    size = Math.hypot(nx, ny, nz);
  return {
    vertices: [a, b, c],
    nx: nx / size,
    ny: ny / size,
    nz: nz / size,
    light: daylight(nx, ny, nz),
    alt: (a[1] + b[1] + c[1]) / 3,
  };
}
/** The smallest sphere around the middle of the corners that contains them all. */
export function sphere(corners) {
  const [x, centerY, z] = [0, 1, 2].map((axis) => sum(corners, axis) / corners.length);
  return {
    x,
    centerY,
    z,
    radius: Math.max(...corners.map((v) => Math.hypot(v[0] - x, v[1] - centerY, v[2] - z))),
  };
}
/**
 * The parts between the rings. Each ring is a list of corners around the rock. A part has the same
 * form as a tile of the terrain, so the same code draws it.
 */
export const ringTiles = (rings) =>
  rings.slice(1).map((to, n) => {
    const from = rings[n],
      corners = [...from, ...to];
    return {
      ...sphere(corners),
      peak: Math.max(...corners.map((v) => v[1])),
      faces: from.flatMap((a, side) => {
        const next = (side + 1) % from.length;
        return [face(a, to[side], from[next]), face(to[next], from[next], to[side])];
      }),
    };
  });
/** True if the straight line from the point to its nearest place on the plane ends in the face. */
export function facing({ x, y, z }, { vertices, nx, ny, nz }) {
  for (let i = 0; i < 3; i++) {
    const a = vertices[i],
      b = vertices[(i + 1) % 3],
      ux = b[0] - a[0],
      uy = b[1] - a[1],
      uz = b[2] - a[2],
      px = x - a[0],
      py = y - a[1],
      pz = z - a[2];
    if (nx * (uy * pz - uz * py) + ny * (uz * px - ux * pz) + nz * (ux * py - uy * px) < 0)
      return false;
  }
  return true;
}
function faceDistance(p, face) {
  const [a, b, c] = face.vertices,
    { nx, ny, nz } = face;
  return Math.min(
    facing(p, face)
      ? Math.abs(nx * (p.x - a[0]) + ny * (p.y - a[1]) + nz * (p.z - a[2]))
      : Infinity,
    segmentDistance(p, a, b),
    segmentDistance(p, b, c),
    segmentDistance(p, c, a),
  );
}
/** The distance from a point to the surface of the rock, or `limit` if it is not nearer. */
export function surfaceDistance(tiles, p, limit) {
  let nearest = limit;
  for (const tile of tiles) {
    if (Math.hypot(p.x - tile.x, p.y - tile.centerY, p.z - tile.z) - tile.radius >= nearest)
      continue;
    for (const face of tile.faces) nearest = Math.min(nearest, faceDistance(p, face));
  }
  return nearest;
}
// True if a line straight up from the point goes through the face.
function isBelow({ x, y, z }, { vertices, nx, ny, nz }) {
  let above = false;
  for (let i = 0; i < 3; i++) {
    const a = vertices[i],
      b = vertices[(i + 1) % 3],
      // Both faces beside an edge must get the same result, so its direction is fixed.
      [[ax, , az], [bx, , bz]] = a[2] < b[2] ? [a, b] : [b, a];
    if (az > z !== bz > z && x < ax + ((bx - ax) * (z - az)) / (bz - az)) above = !above;
  }
  const [ax, ay, az] = vertices[0];
  return above && ay - (nx * (x - ax) + nz * (z - az)) / ny > y;
}
// A point is in the rock if a line straight up from it goes through an odd number of faces.
function inRock(tiles, p) {
  let inside = false;
  for (const { faces } of tiles) for (const face of faces) if (isBelow(p, face)) inside = !inside;
  return inside;
}
// The deepest place in a rock that one step can reach, in layout units, with room to spare.
export const contactReach = 2;
/** The contact face if a drone with the radius r at the point p touches the rock, or null. */
export function rockFace(tiles, p, r, scale) {
  if (surfaceDistance(tiles, p, contactReach) >= contactReach) return null;
  const outside = (dx, dy, dz) => {
    const q = { x: p.x + dx, y: p.y + dy, z: p.z + dz };
    return surfaceDistance(tiles, q, contactReach) * (inRock(tiles, q) ? -1 : 1);
  };
  const distance = outside(0, 0, 0);
  if (distance >= r) return null;
  const h = 0.001,
    nx = outside(h, 0, 0) - outside(-h, 0, 0),
    ny = outside(0, h, 0) - outside(0, -h, 0),
    nz = outside(0, 0, h) - outside(0, 0, -h),
    size = Math.hypot(nx, ny, nz);
  return [nx / size, ny / size, nz / size, (r - distance) * scale];
}
