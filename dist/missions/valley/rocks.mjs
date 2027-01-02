import { segmentDistance } from '../../shared/contact.mjs';
import {
  contactReach,
  facing,
  ringTiles,
  rockFace,
  sphere,
  surfaceDistance,
} from '../../shared/rock.mjs';
import { layoutPoint, radius } from '../../shared/scale.mjs';
import { passes } from './route.mjs';
// The obstacles of mission 2: rock pillars, split rocks, a rock roof, bridges and pipes.
const rock = [176, 132, 92],
  steel = [136, 146, 172],
  rust = [204, 112, 64];
// A ring of corners around a path that lies in a plane from west to east.
// `across` and `deep` are half the thickness in this plane and along z.
function ring(path, n, z, { sides, rough = 0 }) {
  const from = path[Math.max(0, n - 1)],
    to = path[Math.min(path.length - 1, n + 1)],
    length = Math.hypot(to[0] - from[0], to[1] - from[1]),
    outX = (to[1] - from[1]) / length,
    outY = (from[0] - to[0]) / length,
    [x, y, across, deep] = path[n];
  return Array.from({ length: sides }, (_, side) => {
    const around = (2 * Math.PI * (side + 0.5)) / sides,
      size = 1 + rough * Math.sin(n * 5.3 + side * 2.9 + z),
      out = Math.cos(around) * across * size;
    return [x + out * outX, y + out * outY, z + Math.sin(around) * deep * size];
  });
}
function mesh(path, z, look) {
  const rings = path.map((_, n) => ring(path, n, z, look)),
    tiles = ringTiles(rings).map((tile) => ({ ...tile, tint: look.tint }));
  return { ...sphere(rings.flat()), tiles, rings };
}
// The points at even steps from a to b.
const steps = (a, b, count) =>
  Array.from({ length: count + 1 }, (_, n) => a.map((v, i) => v + ((b[i] - v) * n) / count));
// Each path goes from east to west, or up, so that the faces point out.
// `row` is a row of the route. `reach` is where a path ends, inside the cliffs.
const kinds = {
  pillar({ x, floor }, { ceiling, rail }) {
    // It stands inside the bend, beside the green lights.
    const side = -Math.sign(x),
      size = 0.3 * rail + 2,
      foot = x + side * (rail + size + 1.5),
      path = steps([foot, floor - 8], [foot + side * 1.5, ceiling + 8], 6),
      girth = [1.25, 1.25, 1.1, 0.95, 0.9, 1.05, 0.05];
    return {
      reason: 'Pillar strike',
      // The lights are on the other side, but a pilot beside the cliff must not turn into the pillar.
      cue: (right, offset) => {
        const way = side * offset > size ? side : -side;
        return 'Pillar ahead · Bank ' + (way * right > 0 ? 'right' : 'left');
      },
      path: path.map(([px, py], n) => [px, py, size * girth[n], size * girth[n]]),
      look: { sides: 7, rough: 0.12, tint: rock },
    };
  },
  // A rock wall with a crack from the floor to the sky. Ledges break the sides of the crack.
  split({ x, floor }, { ceiling, width }, reach) {
    const half = (reach - width) / 2 + 1;
    return [-1, 1].map((side) => {
      const foot = x + side * (width - 0.5 + half),
        top = ceiling + (side > 0 ? 12 : 7),
        girth =
          side > 0 ? [1, 1, 0.84, 0.92, 0.72, 0.78, 0.5] : [1, 0.9, 0.97, 0.78, 0.86, 0.66, 0.6];
      return {
        reason: 'Split rock strike',
        cue: (right) => 'Split rock · Keep ' + (side * right > 0 ? 'left' : 'right'),
        path: steps([foot, floor - 8], [foot + side * 2, top], 6).map(([px, py], n) => [
          px,
          py,
          half * girth[n],
          7 * girth[n],
        ]),
        look: { sides: 7, rough: 0.12, tint: rock },
      };
    });
  },
  roof({ x }, { ceiling }, reach) {
    const low = -2,
      half = (ceiling + 2 - low) / 2;
    return {
      reason: 'Roof strike',
      cue: () => 'Rock roof · Dive under it',
      path: steps([x + reach, low + half, half, 8], [x - reach, low + half, half, 8], 6),
      look: { sides: 8, rough: 0.07, tint: rock },
      lit: 'inside',
    };
  },
  // One end leans on the cliff, the other end is in the floor.
  fallen({ x, width, floor }, { ceiling }) {
    const side = Math.sign(x),
      high = [x + side * (width + 11), ceiling + 9, 2.5, 2.5],
      low = [x - side * width * 0.8, floor - 2, 2.5, 2.5];
    return {
      reason: 'Fallen pillar strike',
      cue: (right) => 'Fallen pillar · Keep ' + (side * right > 0 ? 'left' : 'right'),
      path: steps(...(side > 0 ? [high, low] : [low, high]), 6),
      look: { sides: 7, rough: 0.12, tint: rock },
      lit: 'outside',
    };
  },
  bridge: ({ x }, { ceiling }, reach) => ({
    reason: 'Bridge strike',
    cue: () => 'Bridge ahead · Fly lower',
    path: steps([x + reach, ceiling - 4, 1.8, 5], [x - reach, ceiling - 4, 1.8, 5], 6),
    look: { sides: 4, tint: steel },
    lit: 'inside',
  }),
  pipe: ({ x }, { ceiling }, reach) => pipe([x, ceiling - 4], reach, 'Fly lower', 'inside'),
  lowPipe: ({ x, floor }, _, reach) => pipe([x, floor + 5], reach, 'Climb', 'outside'),
};
function pipe([x, y], reach, advice, lit) {
  return {
    reason: 'Pipe strike',
    cue: () => 'Pipe ahead · ' + advice,
    path: steps([x + reach, y], [x - reach, y], 12).map((point, n) => {
      const size = n % 3 === 0 ? 1.6 : 1.2;
      return [...point, size, size];
    }),
    look: { sides: 8, tint: rust },
    lit,
  };
}
// The line of corners on the south side that borders the opening.
function edge({ rings }, { lit, look: { sides } }) {
  if (!lit) return [];
  const way = lit === 'inside' ? -1 : 1,
    score = (side) => {
      const around = (2 * Math.PI * (side + 0.5)) / sides;
      return 2 * way * Math.cos(around) - Math.sin(around);
    },
    best = Array.from({ length: sides }, (_, side) => side).sort((a, b) => score(b) - score(a))[0];
  return rings.map((corners) => corners[best]);
}
export const obstacles = passes.map((pass) =>
  pass.points
    .filter(({ obstacle }) => kinds[obstacle])
    .flatMap((row) => {
      const reach = row.width + pass.wall * 0.8;
      return [kinds[row.obstacle](row, pass, reach)].flat().map((spec) => {
        const { tiles, rings, ...bounds } = mesh(spec.path, row.z, spec.look);
        return {
          ...bounds,
          kind: row.obstacle,
          row: row.z,
          tiles,
          reason: spec.reason,
          cue: spec.cue,
          edge: edge({ rings }, spec),
        };
      });
    }),
);
const near = (rock, { x, y, z }, limit) =>
  Math.abs(z - rock.z) < rock.radius + limit &&
  Math.hypot(x - rock.x, y - rock.centerY, z - rock.z) < rock.radius + limit;
// The distance to the nearest rock of the level, or `limit` if no rock is nearer.
export function rockDistance(level, p, limit) {
  let nearest = limit;
  for (const rock of obstacles[level - 1])
    if (near(rock, p, nearest)) nearest = surfaceDistance(rock.tiles, p, nearest);
  return nearest;
}
// The reason and the contact face if the drone touches a rock.
export function rockContact(body) {
  const p = layoutPoint(body);
  for (const rock of obstacles[body.level - 1]) {
    const face =
      near(rock, p, contactReach) && rockFace(rock.tiles, p, radius(body), body.scale ?? 1);
    if (face) return { reason: rock.reason, face };
  }
  return null;
}
// True if the line from a along d, with the length of d, goes through the face.
function crosses(face, a, d) {
  const { nx, ny, nz, vertices } = face,
    [px, py, pz] = vertices[0],
    toward = nx * d[0] + ny * d[1] + nz * d[2],
    t = (nx * (px - a[0]) + ny * (py - a[1]) + nz * (pz - a[2])) / toward;
  return (
    t > 0 && t < 1 && facing({ x: a[0] + t * d[0], y: a[1] + t * d[1], z: a[2] + t * d[2] }, face)
  );
}
// True if a rock hides the point b from the point a.
export function rockBetween(level, a, b) {
  const d = b.map((v, i) => v - a[i]);
  return obstacles[level - 1].some(
    ({ x, centerY, z, radius, tiles }) =>
      segmentDistance({ x, y: centerY, z }, a, b) <= radius &&
      tiles.some(({ faces }) => faces.some((face) => crosses(face, a, d))),
  );
}
// Names the rock on the current path of the drone in the next 2.28 seconds, and the way past it.
const warningTime = 2.28;
export function rockWarning(s, margin) {
  const { x, y, z } = layoutPoint(s),
    [dx, dy, dz] = [s.vx, s.vy, s.vz].map((v) => (v * warningTime) / s.scale),
    reach = margin / s.scale,
    count = Math.ceil(Math.hypot(dx, dy, dz) / reach);
  for (let i = 0; i <= count; i++) {
    const t = count && i / count,
      at = { x: x + t * dx, y: y + t * dy, z: z + t * dz },
      rock = obstacles[s.level - 1].find(
        (rock) => near(rock, at, reach) && surfaceDistance(rock.tiles, at, reach) < reach,
      );
    if (rock) return rock.cue(Math.sign(s.right[0]), at.x - rock.x);
  }
  return '';
}
