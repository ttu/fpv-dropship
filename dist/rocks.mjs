import { segmentDistance } from './contact.mjs';
import { passes } from './defence.mjs';
import { layoutPoint, radius } from './scale.mjs';
import { daylight } from './terrain.mjs';
// The obstacles of mission 2: rock pillars, split rocks, a rock roof, bridges and pipes.
// The ground has one height for each place, so each obstacle is a mesh of its own.
// Drawing, collision and warnings use the same faces, in layout units.
const rock = [176, 132, 92],
  steel = [136, 146, 172],
  rust = [204, 112, 64];
// A ring of corners around a path that lies in a plane from west to east.
// `across` and `deep` are half the thickness in this plane and along z.
function ring(path, n, z, sides, rough) {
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
// The smallest sphere around the middle of the corners that contains them all.
function sphere(corners) {
  const [x, centerY, z] = [0, 1, 2].map(
    (axis) => corners.reduce((sum, v) => sum + v[axis], 0) / corners.length,
  );
  return {
    x,
    centerY,
    z,
    radius: Math.max(...corners.map((v) => Math.hypot(v[0] - x, v[1] - centerY, v[2] - z))),
  };
}
// Each part between two rings has the same form as a tile of the terrain, so the same code draws it.
function mesh(path, z, { sides, rough = 0, tint }) {
  const rings = path.map((_, n) => ring(path, n, z, sides, rough));
  const tiles = rings.slice(1).map((to, n) => {
    const from = rings[n],
      corners = [...from, ...to];
    return {
      ...sphere(corners),
      peak: Math.max(...corners.map((v) => v[1])),
      tint,
      faces: from.flatMap((a, side) => {
        const next = (side + 1) % sides;
        return [face(a, to[side], from[next]), face(to[next], from[next], to[side])];
      }),
    };
  });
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
  pipe: ({ x }, { ceiling }, reach) => pipe(x, ceiling - 4, reach, 'Fly lower', 'inside'),
  lowPipe: ({ x, floor }, _, reach) => pipe(x, floor + 5, reach, 'Climb', 'outside'),
};
function pipe(x, y, reach, advice, lit) {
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
// True if the straight line from the point to its nearest place on the plane ends in the face.
function facing(x, y, z, { vertices, nx, ny, nz }) {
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
// The distance to the surface of one rock, or `limit` if it is not nearer.
function surfaceDistance(rock, x, y, z, limit) {
  let nearest = limit;
  for (const tile of rock.tiles) {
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
const near = (rock, x, y, z, limit) =>
  Math.abs(z - rock.z) < rock.radius + limit &&
  Math.hypot(x - rock.x, y - rock.centerY, z - rock.z) < rock.radius + limit;
// The distance to the nearest rock of the level, or `limit` if no rock is nearer.
export function rockDistance(level, x, y, z, limit) {
  let nearest = limit;
  for (const rock of obstacles[level - 1])
    if (near(rock, x, y, z, nearest)) nearest = surfaceDistance(rock, x, y, z, nearest);
  return nearest;
}
// A point is in the rock if a line straight up from it goes through an odd number of faces.
function inRock({ tiles }, x, y, z) {
  let inside = false;
  for (const { faces } of tiles)
    for (const { vertices, nx, ny, nz } of faces) {
      let above = false;
      for (let i = 0; i < 3; i++) {
        const a = vertices[i],
          b = vertices[(i + 1) % 3],
          // Both faces beside an edge must get the same result, so its direction is fixed.
          [[ax, , az], [bx, , bz]] = a[2] < b[2] ? [a, b] : [b, a];
        if (az > z !== bz > z && x < ax + ((bx - ax) * (z - az)) / (bz - az)) above = !above;
      }
      const [ax, ay, az] = vertices[0];
      if (above && ay - (nx * (x - ax) + nz * (z - az)) / ny > y) inside = !inside;
    }
  return inside;
}
// The reason and the contact face if the drone touches a rock.
export function rockContact(body) {
  const { x, y, z } = layoutPoint(body),
    r = radius(body),
    reach = 2; // the deepest place that one step can reach, with room to spare
  for (const rock of obstacles[body.level - 1]) {
    if (!near(rock, x, y, z, reach) || surfaceDistance(rock, x, y, z, reach) >= reach) continue;
    const outside = (dx, dy, dz) =>
      surfaceDistance(rock, x + dx, y + dy, z + dz, reach) *
      (inRock(rock, x + dx, y + dy, z + dz) ? -1 : 1);
    const distance = outside(0, 0, 0);
    if (distance >= r) continue;
    const h = 0.001,
      nx = outside(h, 0, 0) - outside(-h, 0, 0),
      ny = outside(0, h, 0) - outside(0, -h, 0),
      nz = outside(0, 0, h) - outside(0, 0, -h),
      size = Math.hypot(nx, ny, nz);
    return {
      reason: rock.reason,
      face: [nx / size, ny / size, nz / size, (r - distance) * (body.scale ?? 1)],
    };
  }
  return null;
}
// True if a rock hides the point b from the point a.
export function rockBetween(level, a, b) {
  const d = b.map((v, i) => v - a[i]);
  for (const rock of obstacles[level - 1]) {
    if (segmentDistance(rock.x, rock.centerY, rock.z, a, b) > rock.radius) continue;
    for (const { faces } of rock.tiles)
      for (const face of faces) {
        const { nx, ny, nz, vertices } = face,
          [px, py, pz] = vertices[0],
          toward = nx * d[0] + ny * d[1] + nz * d[2],
          t = (nx * (px - a[0]) + ny * (py - a[1]) + nz * (pz - a[2])) / toward;
        if (t > 0 && t < 1 && facing(a[0] + t * d[0], a[1] + t * d[1], a[2] + t * d[2], face))
          return true;
      }
  }
  return false;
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
      at = [x + t * dx, y + t * dy, z + t * dz];
    for (const rock of obstacles[s.level - 1])
      if (near(rock, ...at, reach) && surfaceDistance(rock, ...at, reach) < reach)
        return rock.cue(Math.sign(s.right[0]), at[0] - rock.x);
  }
  return '';
}
