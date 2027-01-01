import { boxFace } from './contact.mjs';
import { hasLandmark, landmark, landmarkStrikes } from './landmarks.mjs';
import { layoutPoint, radius } from './scale.mjs';
export const inCity = (course) => course === 'city' || course === 'rescue';
// A block owns its west and south streets. Deterministic coordinates keep
// the same openings when the pilot doubles back after a long flight.
// Geometry is authored in the original city grid. The flight state stays
// in metres. Convert once at the drawing and collision boundaries so a
// 40.5 m block at 80 km/h passes in the same time as 72 m at 142 km/h.
export const blockSize = 72;
const size = blockSize,
  origin = -32,
  cache = new Map();
const mod = (n, k) => ((n % k) + k) % k;
const avenue = (i) => [17, 10, 12, 8, 11][mod(i, 5)];
const street = (j) => [10, 14, 9, 12][mod(j, 4)];
function seed(i, j) {
  let n = Math.imul(i, 374761393) + Math.imul(j, 668265263) + 77;
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  return (n ^ (n >>> 16)) >>> 0;
}
// Only City Free Flight has landmarks. Bring Them Home keeps the plain city.
function block(i, j, open) {
  const key = i + ',' + j + (open ? ',open' : '');
  if (cache.has(key)) return cache.get(key);
  const x = i * size,
    z = j * size + origin,
    solids = [];
  const left = x + avenue(i),
    right = x + size - avenue(i + 1);
  const front = z + street(j),
    back = z + size - street(j + 1);
  const mix = seed(i, j),
    mx = (left + right) / 2 + (mix % 7) - 3,
    mz = (front + back) / 2 + ((mix >>> 8) % 7) - 3;
  const gap = 3 + (mix % 4);
  const place =
    open &&
    hasLandmark(i, j) &&
    landmark(i, j, { x0: left, x1: right, z0: front, z1: back, id: mix });
  // A walkway needs a building at both ends.
  const walkFrom = (west, south) => !place && !(open && hasLandmark(i - west, j - south));
  function box(kind, x0, x1, z0, z1, base, height, id = mix) {
    solids.push({ kind, x0, x1, z0, z1, base, height, id });
  }
  // Mix large slab buildings with paired towers and narrow service alleys.
  const xs =
    mix % 7 === 0
      ? [[left, right]]
      : [
          [left, mx - gap],
          [mx + gap, right],
        ];
  const zs =
    mix % 5 === 0
      ? [[front, back]]
      : [
          [front, mz - gap],
          [mz + gap, back],
        ];
  for (const [a, b] of place ? [] : xs)
    for (const [c, d] of zs) {
      const id = seed(a * 2, c * 2);
      const height = 54 + (id % 89) + (id % 9 === 0 ? 42 : 0);
      box('tower', a, b, c, d, 0, height, id);
    }
  // Short glass walkways span the actual gap between neighboring facades.
  if ((mix % 3 === 0 || (i === 0 && j === 1)) && walkFrom(1, 0)) {
    const base = 31 + (mix % 15);
    box('walk', x - avenue(i), left, front + 4, front + 9, base, base + 4.5);
  }
  if ((mix >>> 8) % 3 === 1 && walkFrom(0, 1)) {
    const base = 22 + (mix % 7);
    box('walk', left + 4, left + 9, z - street(j), front, base, base + 4);
  }
  // Each run is broken at the intersections so spans can be depth sorted.
  // Piers sit off the crossing streets. The northbound rail is high enough
  // for the lower truss bridges to pass beneath it.
  if (mod(j, 4) === 1) {
    const base = 15 + mod((j - 1) / 4, 3) * 2;
    for (const a of [x, x + 36]) {
      box('bridge', a, a + 36, z - 4, z + 4, base, base + 4);
      box('pier', a + 16.5, a + 19.5, z - 3, z + 3, 0, base);
    }
  }
  if (mod(i, 5) === 2) {
    for (const a of [z, z + 36]) {
      box('rail', x - 3, x + 3, a, a + 36, 29, 32);
      box('pier', x - 2.4, x + 2.4, a + 16.5, a + 19.5, 0, 29);
    }
  }
  const result = {
    x,
    z,
    solids: place ? [...solids, ...place.solids] : solids,
    streets: solids,
    place,
  };
  if (cache.size >= 256) cache.delete(cache.keys().next().value);
  cache.set(key, result);
  return result;
}

// Both collision and drawing read these exact boxes, including the empty
// space below each span. No horizontal world boundary or teleporting.
export function nearbyBlocks(x, z, radius, visit, course) {
  const margin = radius + 18,
    open = course === 'city';
  const endX = Math.floor((x + margin) / size),
    endZ = Math.floor((z - origin + margin) / size);
  for (let i = Math.floor((x - margin) / size); i <= endX; i++)
    for (let j = Math.floor((z - origin - margin) / size); j <= endZ; j++) visit(block(i, j, open));
}
export function urbanObstacle(body, course) {
  const s = layoutPoint(body);
  let hit = null;
  const r = radius(body);
  const test = ({ solids }) => {
    for (const b of solids) {
      if (
        s.x + r < b.x0 ||
        s.x - r > b.x1 ||
        s.z + r < b.z0 ||
        s.z - r > b.z1 ||
        s.y + r < b.base ||
        s.y - r > b.height
      )
        continue;
      const reason =
        landmarkStrikes[b.kind] ??
        (b.kind === 'tower'
          ? 'Building strike'
          : b.kind === 'pier'
            ? 'Pillar strike'
            : 'Bridge strike');
      const face = boxFace(
        s,
        body.scale ?? 1,
        r,
        b.x0,
        b.x1,
        b.base || -Infinity,
        b.height,
        b.z0,
        b.z1,
      );
      if (!hit || face[3] < hit.face[3]) hit = { reason, face };
      return;
    }
  };
  nearbyBlocks(s.x, s.z, r, test, course);
  return hit;
}
export function urbanContact(body, course) {
  return urbanObstacle(body, course)?.reason ?? '';
}
