// Draws the city of several levels: its towers, its bridges and the lines on its streets.
import { blockSize } from '../city-blocks.mjs';
import { clamp } from '../numbers.mjs';
import { amber, mint, red } from './paint.mjs';
import { near } from './view.mjs';

// The colors of a tower by its distance: the edges, the side walls and the front walls.
const towerShades = {
  near: { edge: '#619ba6', side: '#0c1e30', front: '#102b3c', lit: ['#558fa3', '#69bbbe'] },
  middle: { edge: '#406b85', side: '#122c40', front: '#17364b', lit: ['#488392', '#488392'] },
  far: { edge: '#4b7f91', side: '#1e404e', front: '#1e404e' },
};
const streetColors = ['#89ebca', '#78c4e6', '#83d5d9', '#6cafef'];
function rangeOf(d, quality) {
  if (d < 83) return 'near';
  return d > (quality === 'eco' ? 100 : 145) ? 'far' : 'middle';
}
function towerLight(id, urban) {
  if (urban) return streetColors[id % 4];
  return id % 3 === 0 ? '#84efd1' : '#71cadc';
}
// Upright lines make a change between the horizontal rows of windows.
function finWall({ c, segment, stroke, line }, at, { H, light }) {
  c.beginPath();
  for (let i = 1; i < 8; i++) segment(at(i / 8, 2), at(i / 8, H));
  stroke('#396374', 1);
  for (let y = 4; y < H; y += 14) line(at(0.02, y), at(0.98, y), light, 1.4);
  line(at(0.875, 5), at(0.875, H - 2), light, 2.1);
}
function litWindows({ segment }, at, { H, id }) {
  const start = id % 2 ? 0.28 : 0.08;
  for (let j = 0; j * 3.4 + 5 < H; j++) {
    if ((j + id) % 7 === 2) continue;
    for (let k = 0; k < 4; k++) {
      if ((j * 7 + id * 13 + k * 3) % 11 < 4) continue;
      const t = start + k * 0.16;
      segment(at(t, j * 3.4 + 5), at(t + 0.112, j * 3.4 + 5));
    }
  }
}
function windowWall(view, at, look, lit) {
  const { c, f, face, stroke, line } = view,
    { H, id, d, light, range } = look,
    shaft = id % 2 ? 0.13 : 0.8;
  face(
    [at(shaft, 0), at(shaft + 0.07, 0), at(shaft + 0.07, H), at(shaft, H)],
    '#081625',
    '#31526b',
    0.85,
  );
  c.beginPath();
  litWindows(view, at, look);
  stroke(lit, clamp((f * 0.16) / (d + 1), 0.85, 3));
  line(at(0, H - 1.6), at(1, H - 1.6), light, 1.35);
  if (range !== 'near') return;
  line(at(0, 2.4), at(1, 2.4), '#39617c', 1);
  line(at(shaft, 4), at(shaft, Math.min(H - 3, 17 + (id % 12))), light, 2);
  for (const u of [0.04, 0.87]) line(at(u, 1.1), at(u + 0.09, 1.1), light, 2.3);
}
function towerWall(view, [ax, az, bx, bz], look, isSide) {
  const { cam, face } = view,
    { H, id, urban, range } = look,
    shade = towerShades[range],
    at = (u, y) => cam(ax + (bx - ax) * u, y, az + (bz - az) * u);
  const quad = [at(0, 0), at(1, 0), at(1, H), at(0, H)];
  if (!face(quad, isSide ? shade.side : shade.front, shade.edge, 1) || range === 'far') return;
  if (urban && id % 4 === 0) finWall(view, at, look);
  else windowWall(view, at, look, shade.lit[isSide ? 0 : 1]);
}
function towerWalls(view, { x0, x1, z0, z1 }, look) {
  const { eye } = view;
  if (eye.x < x0) towerWall(view, [x0, z1, x0, z0], look, true);
  if (eye.x > x1) towerWall(view, [x1, z0, x1, z1], look, true);
  if (eye.z < z0) towerWall(view, [x0, z0, x1, z0], look, false);
  if (eye.z > z1) towerWall(view, [x1, z1, x0, z1], look, false);
}
function roofMarks({ cam, face, line }, { x0, x1, z0, z1, height: H }, light) {
  const a = x0 + 1.5,
    b = x1 - 1.5,
    g = z0 + 1.5,
    k = z1 - 1.5;
  face([cam(a, H, g), cam(b, H, g), cam(b, H, k), cam(a, H, k)], null, light, 1.25);
  line(cam(a, H, g), cam(b, H, k), '#48677a', 1);
  line(cam(a, H, k), cam(b, H, g), '#48677a', 1);
}
/** A tower at the distance `d`. An `urban` one has more colors and marks on its roof. */
export function tower(view, b, d, urban) {
  const { eye, cam, face, glow, disk, scale } = view,
    { x0, x1, z0, z1, height: H, id } = b,
    range = rangeOf(d, view.quality),
    light = towerLight(id, urban);
  towerWalls(view, b, { H, id, d, urban, light, range });
  const above = eye.y > H;
  if (above)
    face(
      [cam(x0, H, z0), cam(x1, H, z0), cam(x1, H, z1), cam(x0, H, z1)],
      '#163147',
      towerShades[range].edge,
      1,
    );
  if (range === 'far') return;
  if ((urban || b.kind === 'roof') && above && d < 105) roofMarks(view, b, light);
  const p = cam(x0, H, z0);
  if (p[2] <= 0.1) return;
  glow(p, 8, red);
  disk(...scale(p), 1.25, '#ff8366');
}

// The colors of the bridges: the edges, the pattern on the side and the lamps.
const truss = { rim: '#98d4dc', pattern: '#75acbf', width: 1.55, lamp: amber },
  spans = {
    walk: { rim: '#89eed9', pattern: '#75f6cb', width: 3, lamp: mint },
    rail: { rim: '#89caff', pattern: '#69bfff', width: 1.55, lamp: amber },
  };
function pierWall({ face, line }, at, H) {
  line(at(0.22, 0.2), at(0.22, H - 0.3), '#66a7be', 1.3);
  for (const y of [1.4, H - 4.8])
    for (let j = 0; j < 3; j++) {
      const h = y + j * 0.84;
      face([at(0, h), at(1, h + 0.7), at(1, h + 1.1), at(0, h + 0.4)], '#ffb85b');
    }
}
// The number of parts of the pattern. A glass walkway has one for each two units of its length.
function patternCount(kind, length) {
  if (kind === 'walk') return Math.ceil(length / 2);
  return kind === 'rail' ? 12 : 8;
}
function spanWall(view, at, { kind, base: L, height: H }, length) {
  const { c, f, segment, stroke, line, glow } = view,
    { rim, pattern, width, lamp } = spans[kind] ?? truss,
    count = patternCount(kind, length),
    lo = L + 0.55,
    hi = H - 0.55;
  line(at(0, lo), at(1, lo), rim, 1.3);
  line(at(0, hi), at(1, hi), rim, 1.3);
  c.beginPath();
  for (let i = 0; i < count; i++) {
    const u = i / count,
      v = (i + 1) / count;
    if (spans[kind]) segment(at(u + 0.01, lo + 0.4), at(v - 0.01, lo + 0.4));
    else segment(at(u, i % 2 ? hi : lo), at(v, i % 2 ? lo : hi));
  }
  stroke(pattern, width);
  for (const u of [0.04, 0.48, 0.92]) {
    const light = at(u + 0.02, L + 0.18);
    glow(light, clamp((f * 0.86) / Math.max(1, light[2]), 4, 22), lamp);
    line(at(u, L + 0.18), at(u + 0.04, L + 0.18), lamp, 2.7);
  }
}
function crossingWall(view, b, [ax, az, bx, bz], { far, longX, rim }) {
  const { cam, face } = view,
    { base: L, height: H } = b,
    pier = b.kind === 'pier',
    at = (u, h) => cam(ax + (bx - ax) * u, h, az + (bz - az) * u);
  const fill = pier ? '#122638' : '#0a1a2c',
    quad = [at(0, L), at(1, L), at(1, H), at(0, H)];
  if (!face(quad, far ? '#1e404e' : fill, far ? '#416d81' : rim, 1.2) || far) return;
  if (pier) pierWall(view, at, H);
  else if ((ax !== bx) === longX) spanWall(view, at, b, Math.abs(bx - ax + bz - az));
}
// The upper side of a bridge, or the lower side for a pilot below it.
function crossingTop({ eye, cam, face, line }, b, { far, longX, rim }) {
  const { x0, x1, z0, z1, base, height, kind } = b;
  if (eye.y >= base && eye.y <= height) return;
  const y = eye.y < base ? base : height;
  face([cam(x0, y, z0), cam(x1, y, z0), cam(x1, y, z1), cam(x0, y, z1)], '#0b2132', rim, 1.15);
  if (kind === 'pier' || far) return;
  for (const t of [0.18, 0.82]) {
    const x = x0 + t * (x1 - x0),
      z = z0 + t * (z1 - z0);
    if (longX) line(cam(x0, y, z), cam(x1, y, z), '#4d899e', 1.7);
    else line(cam(x, y, z0), cam(x, y, z1), '#4d899e', 1.7);
  }
}
/** A road or rail bridge, a walkway or a pier. Only the sides that face the pilot are drawn. */
export function crossing(view, b, d) {
  const { eye } = view,
    { x0, x1, z0, z1, kind } = b,
    look = { far: d > 135, longX: x1 - x0 > z1 - z0, rim: (spans[kind] ?? truss).rim };
  if (eye.x < x0) crossingWall(view, b, [x0, z1, x0, z0], look);
  if (eye.x > x1) crossingWall(view, b, [x1, z0, x1, z1], look);
  if (eye.z < z0) crossingWall(view, b, [x0, z0, x1, z0], look);
  if (eye.z > z1) crossingWall(view, b, [x1, z1, x0, z1], look);
  crossingTop(view, b, look);
}

function streetLines({ c, cam, segment, stroke }, x, z) {
  c.beginPath();
  for (const side of [-1, 1]) {
    const k = side * 6.4;
    segment(cam(x + k, 0.02, z + 7), cam(x + k, 0.02, z + blockSize - 7));
    segment(cam(x + 7, 0.02, z + k), cam(x + blockSize - 7, 0.02, z + k));
  }
  stroke('#54929f', 1.15);
  c.beginPath();
  for (let i = 10; i < blockSize - 7; i += 6) {
    segment(cam(x, 0.03, z + i), cam(x, 0.03, z + i + 2.6));
    segment(cam(x + i, 0.03, z), cam(x + i + 2.6, 0.03, z));
  }
  stroke('#87d2c8', 1.7);
}
// False if the screen shows no part of the box. It tests the corner that is deepest in the picture.
function onScreen({ cam, R, U, F, f, mid, cy, h }, b) {
  const depth = cam(
    F[0] > 0 ? b.x1 : b.x0,
    F[1] > 0 ? b.height : b.base,
    F[2] > 0 ? b.z1 : b.z0,
  )[2];
  if (depth <= near) return false;
  const center = cam((b.x0 + b.x1) * 0.5, (b.base + b.height) * 0.5, (b.z0 + b.z1) * 0.5);
  const extent = (axis) =>
    (Math.abs(axis[0]) * (b.x1 - b.x0) +
      Math.abs(axis[1]) * (b.height - b.base) +
      Math.abs(axis[2]) * (b.z1 - b.z0)) *
    0.5;
  return (
    Math.abs(center[0]) - extent(R) <= (mid * depth) / f &&
    center[1] - extent(U) <= (cy * depth) / f &&
    -center[1] - extent(U) <= ((h - cy) * depth) / f
  );
}
/**
 * Draws the lines on the streets near the pilot. Returns the objects to draw after them: `items`
 * has each box `b` on the screen with the square of its distance `d`, and `places` has the
 * landmarks of the level.
 */
export function nearStreets(view) {
  const { eye } = view,
    range = eye.y > 110 ? 335 : 242,
    items = [],
    places = [];
  const add = (b) => {
    const dx = Math.max(b.x0 - eye.x, eye.x - b.x1, 0),
      dz = Math.max(b.z0 - eye.z, eye.z - b.z1, 0),
      d = dx * dx + dz * dz;
    if (d > range * range || !onScreen(view, b)) return;
    const dy = Math.max(b.base - eye.y, eye.y - b.height, 0);
    items.push({ b, d: d + dy * dy });
  };
  eye.mission.streets.nearbyBlocks(eye.x, eye.z, range, ({ x, z, streets, place }) => {
    if (Math.abs(x + 36 - eye.x) < 146 && Math.abs(z + 36 - eye.z) < 146) streetLines(view, x, z);
    streets.forEach(add);
    if (!place) return;
    places.push(place);
    add(place);
  });
  return { items, places };
}
/**
 * Draws the items from far to near. An item of the level has `draw()` in place of a box. `signs`
 * are functions that draw a light. They run again at the end, so that a weak copy of each light
 * shows through the buildings.
 */
export function drawStreets(view, items, signs = []) {
  const { c } = view;
  for (const { b, d, draw } of items.sort((a, b) => b.d - a.d)) {
    if (draw) draw();
    else if (b.kind === 'tower') tower(view, b, Math.sqrt(d), true);
    else crossing(view, b, Math.sqrt(d));
  }
  c.save();
  c.globalAlpha = 0.3;
  for (const sign of signs) sign();
  c.restore();
}
