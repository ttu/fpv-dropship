import { boxFace, firstTouched, withFoundation } from './contact.mjs';
import { layoutPoint, radius } from './scale.mjs';
// A block owns its west and south streets. Deterministic coordinates keep
// the same openings when the pilot doubles back after a long flight.
// Geometry is authored in the original city grid. The flight state stays
// in metres. Convert once at the drawing and collision boundaries so a
// 40.5 m block at 80 km/h passes in the same time as 72 m at 142 km/h.
export const blockSize = 72;
// The lower city bridges leave little room for a climb or slow sink, so the start is trimmed for
// this speed in m/s.
export const streetSpeed = 13.66;
/** The city has no end, so only the height has a limit. */
export const openCity = () => ({ side: Infinity, back: -Infinity, front: Infinity });
const size = blockSize,
  origin = -32;
const mod = (n, k) => ((n % k) + k) % k;
const avenue = (i) => [17, 10, 12, 8, 11][mod(i, 5)];
const street = (j) => [10, 14, 9, 12][mod(j, 4)];
function seed(i, j) {
  let n = Math.imul(i, 374761393) + Math.imul(j, 668265263) + 77;
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  return (n ^ (n >>> 16)) >>> 0;
}
// The corner of a block, the free ground between its streets and its number.
function plot(i, j) {
  const x = i * size,
    z = j * size + origin;
  return {
    i,
    j,
    x,
    z,
    left: x + avenue(i),
    right: x + size - avenue(i + 1),
    front: z + street(j),
    back: z + size - street(j + 1),
    mix: seed(i, j),
  };
}
// Mix large slab buildings with paired towers and narrow service alleys.
function towers({ left, right, front, back, mix }, box) {
  const mx = (left + right) / 2 + (mix % 7) - 3,
    mz = (front + back) / 2 + ((mix >>> 8) % 7) - 3,
    gap = 3 + (mix % 4);
  const parts = (whole, from, to, middle) =>
    whole
      ? [[from, to]]
      : [
          [from, middle - gap],
          [middle + gap, to],
        ];
  for (const [a, b] of parts(mix % 7 === 0, left, right, mx))
    for (const [c, d] of parts(mix % 5 === 0, front, back, mz)) {
      const id = seed(a * 2, c * 2);
      const height = 54 + (id % 89) + (id % 9 === 0 ? 42 : 0);
      box('tower', [a, b, c, d], [0, height], id);
    }
}
// Short glass walkways span the actual gap between neighboring facades.
function walkways({ i, j, x, z, left, front, mix }, box, walkFrom) {
  if ((mix % 3 === 0 || (i === 0 && j === 1)) && walkFrom(1, 0)) {
    const base = 31 + (mix % 15);
    box('walk', [x - avenue(i), left, front + 4, front + 9], [base, base + 4.5]);
  }
  if ((mix >>> 8) % 3 === 1 && walkFrom(0, 1)) {
    const base = 22 + (mix % 7);
    box('walk', [left + 4, left + 9, z - street(j), front], [base, base + 4]);
  }
}
// Each run is broken at the intersections so spans can be depth sorted.
// Piers sit off the crossing streets. The northbound rail is high enough
// for the lower truss bridges to pass beneath it.
function crossings({ i, j, x, z }, box) {
  if (mod(j, 4) === 1) {
    const base = 15 + mod((j - 1) / 4, 3) * 2;
    for (const a of [x, x + 36]) {
      box('bridge', [a, a + 36, z - 4, z + 4], [base, base + 4]);
      box('pier', [a + 16.5, a + 19.5, z - 3, z + 3], [0, base]);
    }
  }
  if (mod(i, 5) === 2)
    for (const a of [z, z + 36]) {
      box('rail', [x - 3, x + 3, a, a + 36], [29, 32]);
      box('pier', [x - 2.4, x + 2.4, a + 16.5, a + 19.5], [0, 29]);
    }
}
function buildBlock(i, j, landmarks) {
  const ground = plot(i, j),
    { x, z, left, right, front, back, mix } = ground,
    solids = [];
  const box = (kind, [x0, x1, z0, z1], [base, height], id = mix) =>
    solids.push({ kind, x0, x1, z0, z1, base, height, id });
  const isLandmark = (i, j) => !!landmarks?.has(i, j),
    place =
      isLandmark(i, j) &&
      landmarks.build(i, j, { x0: left, x1: right, z0: front, z1: back, id: mix });
  if (!place) towers(ground, box);
  // A walkway needs a building at both ends.
  walkways(ground, box, (west, south) => !place && !isLandmark(i - west, j - south));
  crossings(ground, box);
  return { x, z, solids: place ? [...solids, ...place.solids] : solids, streets: solids, place };
}
const strikes = { tower: 'Building strike', pier: 'Pillar strike' };

/**
 * The endless city of a level. `landmarks` has the places that break the pattern:
 * `has(i, j)`, `build(i, j, ground)` and `strikes`, the reasons of a contact for each kind of solid.
 */
export function cityMap(landmarks) {
  const cache = new Map();
  function block(i, j) {
    const key = i + ',' + j;
    if (cache.has(key)) return cache.get(key);
    const result = buildBlock(i, j, landmarks);
    if (cache.size >= 256) cache.delete(cache.keys().next().value);
    cache.set(key, result);
    return result;
  }
  // Both collision and drawing read these exact boxes, including the empty
  // space below each span. No horizontal world boundary or teleporting.
  function nearbyBlocks(x, z, radius, visit) {
    const margin = radius + 18;
    const endX = Math.floor((x + margin) / size),
      endZ = Math.floor((z - origin + margin) / size);
    for (let i = Math.floor((x - margin) / size); i <= endX; i++)
      for (let j = Math.floor((z - origin - margin) / size); j <= endZ; j++) visit(block(i, j));
  }
  /** The reason and the contact face if the drone touches a solid, or null. */
  function obstacle(body) {
    const s = layoutPoint(body),
      r = radius(body);
    let hit = null;
    nearbyBlocks(s.x, s.z, r, ({ solids }) => {
      const solid = firstTouched(solids, s, r);
      if (!solid) return;
      const reason = landmarks?.strikes[solid.kind] ?? strikes[solid.kind] ?? 'Bridge strike',
        face = boxFace(s, body.scale ?? 1, r, withFoundation(solid));
      if (!hit || face[3] < hit.face[3]) hit = { reason, face };
    });
    return hit;
  }
  return { nearbyBlocks, obstacle };
}
