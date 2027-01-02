// Draws the hills of a level, and rocks with the same kind of faces.
import { clamp } from '../numbers.mjs';
import { landscape } from '../terrain.mjs';
import { near } from './view.mjs';

/** The point between v and u at the part `t` of the way. */
export const blend = (v, u, t) => [
  v[0] + (u[0] - v[0]) * t,
  v[1] + (u[1] - v[1]) * t,
  v[2] + (u[2] - v[2]) * t,
];
// The low and the high edge of each layer in the rock.
const strata = [
    [4, 5.6],
    [10, 10.6],
    [17, 20.5],
    [24, 25.3],
    [32, 37],
  ],
  layers = new WeakMap();
// The part of a face between two heights. `levels` has the height of each corner.
function layerPart(vertices, levels, [low, high]) {
  const part = [];
  for (let j = 0; j < 3; j++) {
    const k = (j + 1) % 3,
      a = levels[j],
      b = levels[k];
    if (a >= low && a <= high) part.push(vertices[j]);
    for (const h of b > a ? [low, high] : [high, low]) {
      if ((a - h) * (b - h) >= 0) continue;
      const t = (h - a) / (b - a);
      part.push(vertices[j].map((v, n) => v + (vertices[k][n] - v) * t));
    }
  }
  return part;
}
function layersOf(vertices) {
  if (layers.has(vertices)) return layers.get(vertices);
  // The layers lean and change along the canyon, so that the pilot sees different places in a turn.
  const levels = vertices.map(
    ([x, y, z]) => y + 2.6 * Math.sin(z * 0.105 + x * 0.08) + 0.9 * Math.cos(x * 0.29 - z * 0.31),
  );
  const parts = strata
    .filter(([low, high]) => !levels.every((h) => h < low) && !levels.every((h) => h > high))
    .map((edges) => layerPart(vertices, levels, edges))
    .filter((part) => part.length > 2);
  layers.set(vertices, parts);
  return parts;
}
/** Draws the layers of the rock on a steep face. */
export function cliffLayers({ face, cam }, vertices) {
  for (const part of layersOf(vertices))
    face(
      part.map((p) => cam(...p)),
      '#00112350',
      '#acd9d945',
      0.9,
    );
}

/** False if the screen shows no part of the ball around a tile. `x` and `z` are from the camera. */
function onScreen({ eye, R, U, F, f, mid, cy, h }, tile, x, z) {
  const y = tile.centerY - eye.y,
    r = tile.radius,
    depth = x * F[0] + y * F[1] + z * F[2] + r;
  if (depth < near) return false;
  const lateral = Math.abs(x * R[0] + y * R[1] + z * R[2]) - r;
  if (lateral * f > mid * depth) return false;
  const up = x * U[0] + y * U[1] + z * U[2];
  return (up - r) * f <= cy * depth && (-up - r) * f <= (h - cy) * depth;
}
// The tiles on the screen, from far to near.
function tilesInView(view, { far, lowest, rocks }) {
  const { eye } = view,
    queue = [],
    { tiles, rows, spacing, extent } = landscape(eye.mission.ground, eye.level);
  const add = (tile) => {
    const x = tile.x - eye.x,
      z = tile.z - eye.z,
      dist2 = x * x + z * z;
    if (dist2 > far * far || lowest > tile.peak || !onScreen(view, tile, x, z)) return;
    queue.push({ tile, dist2 });
  };
  const from = rows[Math.max(0, Math.floor((eye.z - far) / spacing) + extent)],
    to = rows[Math.min(rows.length - 1, Math.ceil((eye.z + far) / spacing) + extent)];
  for (let index = from; index < to; index++) add(tiles[index]);
  rocks.forEach(add);
  return queue.sort((a, b) => b.dist2 - a.dist2);
}
// A lit face has the color of the sky. The shadows are blue and grey everywhere.
function rockColor(shade, haze, tint) {
  const r = Math.floor(7 + shade * tint[0] + haze * 22),
    g = Math.floor(17 + shade * tint[1] + haze * 34),
    b = Math.floor(29 + shade * tint[2] + haze * 44);
  return 'rgb(' + r + ',' + g + ',' + b + ')';
}
// The cracks lie in the face, so they move with it. `corner` has the corner in the level.
function cracks({ face, line }, [a, b, q], corner, { d, gleam }) {
  const t = 0.32 + (Math.abs(corner[0] * 73 + corner[2] * 97) % 77) / 230,
    split = blend(b, q, t);
  face([a, split, blend(q, b, 0.16)], '#00091842');
  face([blend(a, b, 0.12), blend(a, b, 0.23), blend(split, q, 0.58)], gleam);
  if (d >= 80) return;
  face([blend(a, q, 0.38), blend(a, q, 0.65), blend(a, b, t)], '#02091944');
  line(blend(a, b, t), blend(a, q, 0.66), '#accbd658', 0.75);
}
const detailOf = { eco: 0.4, balanced: 0.86, full: 1 };
// The color of a face. Its alpha is set on the canvas.
function paintSide({ c }, side, land, { d, strength, tint }) {
  const shade = side.light * (0.48 + strength * 0.52);
  c.globalAlpha = land.alpha * clamp((land.far - d) / 46) * (land.fade ? land.fade(side.alt) : 1);
  return land.color ? land.color(shade, side) : rockColor(shade, 1 - strength, tint);
}
function drawSide(view, side, land, look) {
  const { vertices, nx, nz } = side,
    { d, strength } = look,
    visible = land.cut ? land.cut(vertices) : vertices;
  if (!visible) return;
  const { face, cam } = view,
    color = paintSide(view, side, land, look);
  const projected = visible.map((v) => cam(v[0], v[1], v[2]));
  if (!face(projected, color, land.edge, 0.43 + strength * 0.47)) return;
  if (land.layered && d < 63 && nx * nx + nz * nz > 1.3) cliffLayers(view, vertices);
  if (visible === vertices && d < land.detail * detailOf[view.quality])
    cracks(view, projected, vertices[0], { d, gleam: land.gleam });
}
function drawTile(view, { tile, dist2 }, land) {
  const { eye } = view,
    { faces } = tile,
    d = Math.sqrt(dist2),
    look = {
      d,
      strength: clamp(1.13 - d / land.far, 0.15, 1),
      tint: tile.tint ?? land.tint,
    },
    back = eye.x - tile.x + (eye.z - tile.z) < 0;
  for (let j = 0; j < faces.length; j++) {
    const side = faces[back ? faces.length - 1 - j : j],
      p = side.vertices[0];
    if (side.ny * (eye.y - p[1]) + side.nx * (eye.x - p[0]) + side.nz * (eye.z - p[2]) > 0)
      drawSide(view, side, land, look);
  }
}
const usual = {
  far: 254,
  tint: [63, 115, 119],
  edge: '#81bed379',
  gleam: '#b7def323',
  detail: 148,
  lowest: -Infinity,
  rocks: [],
  layered: false,
};
/**
 * Finds the hills on the screen and returns a function that draws them from far to near. It stops
 * at the given distance. The next call continues from there, so a level can draw an object
 * between two hills. `look` replaces values of `usual`:
 * - `far` is the distance where the hills end, and `detail` the one where the cracks start.
 * - `tint`, `edge` and `gleam` are the colors of the faces, their edges and the light on them.
 * - `rocks` has other tiles to draw, and `layered` shows layers on steep faces.
 * - `lowest` leaves out tiles below this height. `cut(vertices)` returns the visible part of a
 *   face or null. `color(shade, side)` and `fade(height)` replace the color and make it weaker.
 */
export function relief(view, look) {
  const land = { ...usual, ...look },
    queue = tilesInView(view, land);
  let i = 0;
  return (stop = 0) => {
    const { c } = view;
    land.alpha = c.globalAlpha;
    while (i < queue.length && queue[i].dist2 >= stop * stop) drawTile(view, queue[i++], land);
    c.globalAlpha = land.alpha;
  };
}
/** Draws the hills behind an object first, then the object and then the hills in front of it. */
export function between(hills, distance, object) {
  hills(Math.max(0, distance));
  object();
  hills();
}
