import { segmentDistance } from './contact.mjs';
import { layoutPoint, radius } from './scale.mjs';
import { daylight } from './terrain.mjs';
// The rock arch of Free flight. The ground has one height for each place, so the arch is a closed
// mesh of its own. Drawing, collision and points use the same faces, in layout units.
export const arch = { x: -8, z: 144 };
const span = 32, // from the middle to the center of a foot
  rise = 38,
  buried = 1,
  parts = 9,
  sides = 6;
// A ring of corners around the rock, at one place along the curve. The feet are thicker.
function ring(part) {
  const t = (Math.PI * part) / parts,
    foot = Math.abs(Math.cos(t)) ** 3,
    [outX, outY] = [rise * Math.cos(t), span * Math.sin(t)],
    out = Math.hypot(outX, outY);
  return Array.from({ length: sides }, (_, side) => {
    const around = (2 * Math.PI * (side + 0.5)) / sides,
      rough = 1 + 0.16 * Math.sin(part * 5.3 + side * 2.9),
      across = Math.cos(around) * (7.5 + 3.5 * foot) * rough,
      deep = Math.sin(around) * (8 + 4 * foot) * rough;
    return [
      arch.x + span * Math.cos(t) + (across * outX) / out,
      rise * Math.sin(t) + (across * outY) / out - buried,
      arch.z + deep + 3 * Math.sin(part * 1.1),
    ];
  });
}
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
// Each part has the same form as a tile of the terrain, so the same code draws it.
export const archTiles = Array.from({ length: parts }, (_, part) => {
  const from = ring(part),
    to = ring(part + 1),
    corners = [...from, ...to],
    middle = (axis) => corners.reduce((sum, v) => sum + v[axis], 0) / corners.length,
    [x, centerY, z] = [0, 1, 2].map(middle);
  return {
    x,
    z,
    centerY,
    radius: Math.max(...corners.map((v) => Math.hypot(v[0] - x, v[1] - centerY, v[2] - z))),
    peak: Math.max(...corners.map((v) => v[1])),
    faces: from.flatMap((a, side) => {
      const next = (side + 1) % sides;
      return [face(a, to[side], from[next]), face(to[next], from[next], to[side])];
    }),
  };
});
// True if the straight line from the point to its nearest place on the plane ends in the face.
function facing(x, y, z, { vertices, nx, ny, nz }) {
  for (let i = 0; i < 3; i++) {
    const a = vertices[i],
      b = vertices[(i + 1) % 3],
      [ux, uy, uz] = [b[0] - a[0], b[1] - a[1], b[2] - a[2]],
      [px, py, pz] = [x - a[0], y - a[1], z - a[2]];
    if (nx * (uy * pz - uz * py) + ny * (uz * px - ux * pz) + nz * (ux * py - uy * px) < 0)
      return false;
  }
  return true;
}
// The distance to the surface of the arch, or `limit` if the arch is not nearer.
export function archDistance(x, y, z, limit) {
  let nearest = limit;
  for (const tile of archTiles) {
    if (Math.hypot(x - tile.x, y - tile.centerY, z - tile.z) - tile.radius >= nearest) continue;
    for (const face of tile.faces) {
      const [a, b, c] = face.vertices;
      nearest = Math.min(
        nearest,
        facing(x, y, z, face)
          ? Math.abs(face.nx * (x - a[0]) + face.ny * (y - a[1]) + face.nz * (z - a[2]))
          : Infinity,
        segmentDistance(x, y, z, a, b),
        segmentDistance(x, y, z, b, c),
        segmentDistance(x, y, z, c, a),
      );
    }
  }
  return nearest;
}
// A point is in the rock if a line straight up from it goes through an odd number of faces.
function inRock(x, y, z) {
  let inside = false;
  for (const { faces } of archTiles)
    for (const { vertices, nx, ny, nz } of faces) {
      let above = false;
      for (let i = 0; i < 3; i++) {
        const [ax, , az] = vertices[i],
          [bx, , bz] = vertices[(i + 1) % 3];
        if (az > z !== bz > z && x < ax + ((bx - ax) * (z - az)) / (bz - az)) above = !above;
      }
      const [ax, ay, az] = vertices[0];
      if (above && ay - (nx * (x - ax) + nz * (z - az)) / ny > y) inside = !inside;
    }
  return inside;
}
// The contact face if the drone touches the arch.
export function archContact(body) {
  const { x, y, z } = layoutPoint(body),
    r = radius(body),
    reach = 2; // the deepest place that one step can reach, with room to spare
  if (archDistance(x, y, z, reach) >= reach) return null;
  const outside = (dx, dy, dz) =>
    archDistance(x + dx, y + dy, z + dz, reach) * (inRock(x + dx, y + dy, z + dz) ? -1 : 1);
  const distance = outside(0, 0, 0);
  if (distance >= r) return null;
  const h = 0.001,
    nx = outside(h, 0, 0) - outside(-h, 0, 0),
    ny = outside(0, h, 0) - outside(0, -h, 0),
    nz = outside(0, 0, h) - outside(0, 0, -h),
    size = Math.hypot(nx, ny, nz);
  return [nx / size, ny / size, nz / size, (r - distance) * (body.scale ?? 1)];
}
