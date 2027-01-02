// The parts of a sky: the light at the horizon, the stars and the mountains far away. The
// renderer keeps the picture of the sky until the camera turns.
import { clamp } from '../numbers.mjs';
import { gradient, sequence, tau } from './paint.mjs';

const layerCount = 3,
  rowPoints = [0, 1, 2, 3, 4];
function ridgeHeight(a, layer, rand) {
  const amp = 0.035 + 0.155 * clamp((Math.abs(a) - 0.12) / 0.74),
    height =
      amp *
      (0.82 +
        0.19 * Math.sin(10 * a + layer * 2) +
        0.18 * Math.cos(21 * a - layer) +
        0.4 * rand()) *
      (1.15 - 0.27 * layer);
  if (layer !== 1) return height;
  return (
    height +
    (0.12 * Math.exp(-((a + 0.69) ** 2) / 0.018) + 0.09 * Math.exp(-((a - 0.83) ** 2) / 0.004))
  );
}
// One ring of mountains around the pilot, as strips of triangles.
function ridge(layer, rand) {
  const count = [154, 138, 122][layer];
  return Array.from({ length: count }, (_, i) => {
    let a = (tau * i) / count;
    if (a > Math.PI) a -= tau;
    const height = ridgeHeight(a, layer, rand);
    return rowPoints.map((j) => {
      const t = j / 4,
        b = a + (0.9 - rand() * 1.8) * 0.026 * (j === 0 ? 0.34 : 1),
        radius = 1 - j * 0.064;
      return [
        Math.sin(b) * radius,
        height * (1 - t) ** 1.43 -
          (0.003 + 0.011 * layer) * t +
          rand() * 0.022 * Math.sin(t * Math.PI),
        Math.cos(b) * radius,
      ];
    });
  });
}
function allRidges() {
  const rand = sequence(235);
  return Array.from({ length: layerCount }, (_, layer) => ridge(layer, rand));
}
const mountains = allRidges();

function starColor(tint) {
  if (tint > 0.65) return '#effbff';
  return tint > 0.28 ? '#b8d2ea' : '#88c9ec';
}
// The stars with the same color and brightness share one path.
function starGroups() {
  const groups = new Map(),
    rand = sequence(17);
  for (let i = 0; i < 3750; i++) {
    const a = tau * rand(),
      b = rand(),
      r = Math.sqrt(1 - b * b),
      power = rand() ** 7,
      tint = rand(),
      alpha = Math.round((0.24 + tint * 0.53 + power * 0.21) * 32) / 32,
      color = starColor(tint),
      key = color + alpha;
    if (!groups.has(key)) groups.set(key, { alpha, color, stars: [] });
    groups.get(key).stars.push([Math.sin(a) * r, b, Math.cos(a) * r, power, tint]);
  }
  return [...groups.values()];
}
const starBatches = starGroups();

/** Fills the picture with the colors from the top to the ground. `stops` is for `gradient`. */
export function horizonLight({ c, w, h, mid, cy, f, R, U, F }, stops) {
  const nx = -R[1],
    ny = U[1],
    dr = Math.hypot(nx, ny);
  if (dr < 0.001) c.fillStyle = F[1] > 0 ? '#040c1b' : '#071326';
  else {
    const x = nx / dr,
      y = ny / dr,
      l = (F[1] * f) / dr,
      horizonX = mid + l * x,
      horizonY = cy + l * y,
      span = f / dr;
    c.fillStyle = gradient(
      c.createLinearGradient(
        horizonX - x * span,
        horizonY - y * span,
        horizonX + x * span,
        horizonY + y * span,
      ),
      stops,
    );
  }
  c.fillRect(-1, -1, w + 2, h + 2);
}
// Adds the stars of one group to the path, and returns false if there are none on the screen.
// `mirrored` is the part of the stars that are below the pilot.
function addStars({ c, w, h, mid, cy, f, R, U, F }, stars, mirrored) {
  const radius = clamp(h / 740, 0.7, 1.4);
  let count = 0;
  for (const star of stars) {
    const x = star[0],
      y = star[4] < mirrored ? -star[1] : star[1],
      z = star[2],
      d = x * F[0] + y * F[1] + z * F[2];
    if (d < 0.15) continue;
    const px = mid + (f * (x * R[0] + y * R[1] + z * R[2])) / d,
      py = cy - (f * (x * U[0] + y * U[1] + z * U[2])) / d;
    if (px < 0 || py < 0 || px > w || py > h) continue;
    if (!count++) c.beginPath();
    const a = star[3],
      r = (0.55 + a * 1.38) * radius;
    c.rect(px, py, r, r);
    // Only the brightest stars have a cross.
    if (a > 0.9) {
      c.rect(px - 2 * r, py + r * 0.25, 5 * r, r * 0.5);
      c.rect(px + r * 0.27, py - 2 * r, r * 0.45, 5 * r);
    }
  }
  return count > 0;
}
/** In space, `allAround` also puts stars below the pilot. */
export function starField(view, allAround = false) {
  const { c, quality } = view,
    mirrored = allAround ? 0.49 : 0;
  for (const { stars, alpha, color } of starBatches) {
    if (quality === 'eco' && alpha < 0.5) continue;
    if (!addStars(view, stars, mirrored)) continue;
    c.globalAlpha = alpha;
    c.fillStyle = color;
    c.fill();
  }
  c.globalAlpha = 1;
}

const coldRidges = ['#9ce8e7', '#6cb8d8', '#6491af'],
  ridgeFill = ['#2a4e65', '#18344a', '#0b1c2f'],
  ridgeAlpha = ['5b', '91', '94'],
  crests = ['#a6e0e2', '#80bece', '#6cacc2'];
// Draws one piece of the mountains between two rows of points.
function ridgePiece({ c, face, playing }, [a, b], i, layer) {
  const fill = ridgeFill[layer.index];
  face([a[0], a[1], a[2], a[3], a[4], b[4], b[3], b[2], b[1], b[0]], fill, fill, 1);
  // These faces are weak. A flight leaves them out to save time.
  if (playing) return;
  for (let j = 0; j < 4; j++) {
    c.globalAlpha = 0.025 + ((13 * i + 17 * j) % 9) * 0.011;
    face([a[j], a[j + 1], b[j]], layer.edge);
    c.globalAlpha = 1;
  }
}
function ridgeLines({ c, segment, stroke }, pieces, { index, edge }) {
  c.beginPath();
  for (const [a, b] of pieces)
    for (let j = 0; j < 4; j++) {
      segment(a[j], a[j + 1]);
      segment(a[j + 1], b[j]);
      segment(a[j + 1], b[j + 1]);
    }
  stroke(edge + ridgeAlpha[index], 0.72);
  c.beginPath();
  for (const [a, b] of pieces) segment(a[0], b[0]);
  stroke(crests[index], 1.08);
}
/** The mountains at the horizon. They turn with the camera. `edges` has a color for each ring. */
export function farMountains(view, edges = coldRidges) {
  const { eye, R, U, rot, f, mid, quality } = view;
  if (Math.hypot(-R[1], U[1]) < 0.4) return;
  const project = (row) => row.map((v) => rot(v[0], v[1] - Math.min(0.1, eye.y / 6500), v[2]));
  for (let index = quality === 'eco' ? 1 : 0; index < layerCount; index++) {
    const rows = mountains[index],
      layer = { index, edge: edges[index] },
      pieces = [];
    let a = project(rows[rows.length - 1]);
    for (let i = 0; i < rows.length; i++) {
      const b = project(rows[i]),
        depth = Math.max(a[0][2], b[0][2]);
      if (
        depth > 0.14 &&
        Math.min(Math.abs(a[0][0]), Math.abs(b[0][0])) * f < mid * depth + f * 0.55
      ) {
        ridgePiece(view, [a, b], i, layer);
        pieces.push([a, b]);
      }
      a = b;
    }
    ridgeLines(view, pieces, layer);
  }
}
const cold = { light: ['#184569', '#266784', '#52a4af', '#a7e8df'], ridges: coldRidges };
/** The sky of most levels. `light` has the colors above the horizon, from high to low. */
export function nightSky(view, { light, ridges } = cold) {
  const above = [0, '#020712', 0.23, '#061326', 0.34, '#102844'],
    low = [0.4, light[0], 0.447, light[1], 0.478, light[2], 0.5, light[3]],
    below = [0.501, '#263e53', 0.535, '#142739', 0.66, '#091628', 0.87, '#040c1b', 1, '#040b14'];
  horizonLight(view, [...above, ...low, ...below]);
  starField(view);
  farMountains(view, ridges);
}
