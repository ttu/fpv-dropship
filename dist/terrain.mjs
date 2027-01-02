import { summits, shortcut, station, peakScale } from './meridian.mjs';
import {
  narrowSummits,
  narrows,
  ridges,
  outsideValleys,
  cliffRun,
  cliffFoot,
  toOutpost,
} from './narrows.mjs';
import { nearShortcut, passes, passShape, wayCenter, canyon, gatePath } from './defence.mjs';
import { hillHeight } from './harbor.mjs';
import { segmentDistance } from './contact.mjs';
import { inCity } from './urban.mjs';
// Fixed world coordinates shared by drawing, ground clearance and collision tests.
// Each cell is split along the line from its southeast to northwest corner.
const mapRadius = 624;
const clamp = (t) => Math.max(0, Math.min(1, t));
const ease = (t) => t * t * (3 - 2 * t);
const profiles = new Map();
const spurs = [
  [-96, 128, 171, 83, 114],
  [128, 160, 184, 96, 109],
  [-160, 80, 129, 117, 72],
  [192, 80, 123, 128, 88],
  [-48, 160, 60, 54, 55],
  [80, 160, 69, 61, 57],
  [-112, 256, 132, 91, 132],
  [160, 256, 145, 98, 133],
  [0, 384, 100, 146, 69],
  [-48, 48, 68, 61, 73],
  [64, 32, 57, 79, 80],
];
const valley = [
  [-64, 64, 43, 57, 73],
  [112, 64, 55, 59, 68],
  [-112, -48, 74, 95, 85],
  [128, -64, 51, 100, 82],
  [16, 176, 49, 102, 70],
  [-80, 160, 76, 108, 74],
  [224, 176, 99, 124, 145],
  [32, -128, 58, 98, 69],
];
const freePeaks = [
  [-48, 64, 34, 52, 54],
  [64, 96, 46, 74, 65],
  [0, 160, 18, 55, 44],
  [-112, -16, 48, 85, 90],
  [80, -32, 41, 71, 82],
  [0, -112, 64, 82, 72],
];
function profile(course) {
  return toOutpost(course)
    ? course
    : course === 'valley'
      ? 'pass'
      : course === 'descent'
        ? 'descent'
        : course === 'free' || course === 'harbor' || course === 'longcircuit'
          ? course
          : 'valley';
}
function random(i, j, seed) {
  let v = Math.imul(i, 374761393) + Math.imul(j, 668265263) + seed;
  v = Math.imul(v ^ (v >>> 13), 1274126177);
  return ((v ^ (v >>> 16)) >>> 0) / 4294967296;
}
// A succession of offset spurs crosses the route. Each one has its own
// crest position, height, run and skew across the floor of the pass.
const spursInPass = [
  [34, 7.3, 25, 0.45],
  [63, -4.8, 20, -0.35],
  [83, 2.4, 16, -0.45],
  [111, 8.1, 26, -0.53],
  [142, -6.2, 22, 0.55],
  [168, 6.6, 22, 0.38],
  [190, -4.5, 17, -0.35],
  [213, 7.5, 24, -0.46],
  [240, -5.7, 21, 0.36],
  [263, 4.8, 18, 0.5],
  [285, -4.8, 19, -0.45],
  [307, 7.3, 21, 0.35],
  [331, -5.7, 20, 0.38],
  [354, 5.5, 20, -0.44],
  [376, -3.6, 17, 0.4],
  [398, 7.7, 23, -0.33],
  [424, -5.4, 22, 0.45],
  [449, 6.8, 19, -0.43],
  [470, -6.1, 18, 0.3],
  [491, 7.6, 21, 0.38],
  [514, -3.3, 15, -0.4],
];
// Vary the distance, skew and height of each rise in the extended pass.
// Index nearby crests by row so a sample only has to check a few slopes.
const slopes = new Map();
for (let z = 538, i = 0; z < passes.at(-1).exit.z + 30; i++) {
  const h = i % 2 ? -3.8 - random(i, 1, 65) * 2.5 : 5 + random(i, 2, 85) * 3;
  spursInPass.push([z, h, 16 + random(i, 3, 33) * 7, (random(i, 4, 91) - 0.5) * 1.1]);
  z += 20 + Math.round(random(i, 5, 74) * 10);
}
for (const spur of spursInPass) {
  const [crest, , span, skew] = spur,
    reach = span + Math.abs(skew) * 27;
  for (let z = 4 * Math.ceil((crest - reach) / 4); z <= crest + reach; z += 4) {
    if (!slopes.has(z)) slopes.set(z, []);
    slopes.get(z).push(spur);
  }
}
// In the fork, the ground is the lower one of the shortcut and the long way.
function passHeight(x, z, outer, level) {
  const shape = passShape(z, level),
    { x: short, z0, z1, width } = passes[level - 1].shortcut,
    height = wayHeight(x, z, outer, level, shape);
  return z <= z0 || z >= z1
    ? height
    : Math.min(height, wayHeight(x, z, outer, level, { ...shape, x: short, width }));
}
function wayHeight(x, z, outer, level, { x: center, width, floor }) {
  const offset = x - center,
    d = Math.abs(offset),
    tier = level - 1;
  const { wall, exit, width: narrowest } = passes[tier];
  // Alternating buttresses interrupt the cliff faces. Keep the centre clear
  // when the floor climbs toward the radar ceiling.
  const side = Math.sign(offset),
    wave = Math.sin(0.087 * z + side * 1.6);
  const foot = width + 1.15 * wave + 0.65 * Math.cos(z * 0.16 + side);
  // The cliffs are steep beside a narrow floor and less steep around an open area.
  const shoulder = ease(clamp((d - foot) / (wall + 0.35 * (width - narrowest))));
  const ridge = 1 - ease(clamp((d - width - 42) / 57));
  const summit = (41 + tier * 6 + wave * 8) * (0.78 + 0.46 * random(x, z, 173));
  const bank = ease(clamp((d - width * 0.53) / (width * 0.65))) * (1 + random(x, z, 249) * 2.1);
  // The launch patch and exit are level. The intervening gullies drop below
  // the launch datum. The collision mesh includes both positive and negative Y.
  const run = ease(clamp(z / 12)) * ease(clamp((exit.z - 4 - z) / 22));
  let rises = 0;
  for (const [crest, h, span, skew] of slopes.get(z) ?? []) {
    const t = Math.abs(z - crest + offset * skew) / span;
    if (t < 1) rises += h * ease(1 - t) * (1 + tier * 0.17);
  }
  const bed = 0.1 + random(x, z, 57) * 0.9 + floor + rises * clamp(1 - Math.abs(floor) / 4);
  return (1 - shoulder) * (bed * run + bank) + shoulder * Math.max(outer, summit * ridge);
}
// The grid lines follow the shortcut. In the fork, `forkLines` steps to the right of it, the lines
// follow the long way. The lines between them move together where the two ways meet.
const forkLines = 12,
  blend = 40;
const passLineCenter = (z, level) => wayCenter(z, level, true);
function passLine(i, z, spacing, level) {
  const { z0, z1 } = passes[level - 1].shortcut,
    center = passLineCenter(z, level),
    outside = clamp(Math.max(z0 - z, z - z1) / blend),
    even = forkLines * spacing,
    closest = even / 3,
    gap = Math.max(wayCenter(z, level, false) - center, closest + (even - closest) * outside);
  if (i <= 0) return center + i * spacing;
  return center + (i < forkLines ? (gap * i) / forkLines : gap + (i - forkLines) * spacing);
}
const inCanyon = (z) => z >= canyon.z0 && z <= canyon.z1;
// The canyon is narrower than its cells. Move the grid lines beside its center
// onto the walls, so that the mesh needs no more cells.
function canyonLine(i, z, spacing, level) {
  if (!inCanyon(z) || Math.abs(i) > 2) return i * spacing;
  const foot = canyon.feet[level - 1];
  return gatePath(z, level).x + Math.sign(i) * [0, foot, foot + canyon.wallRun][Math.abs(i)];
}
// The rims are above the gates. Outside them, the rock slopes down to the mountains.
function canyonHeight(x, z, outer, level) {
  const path = gatePath(z, level),
    outside = Math.abs(x - path.x) - canyon.feet[level - 1];
  if (outside < 0.01) return 0;
  const rim = path.y + 18 + 10 * random(x, z, 311);
  return Math.max(outer, rim * clamp(1 - (outside - canyon.wallRun) / 96));
}
function mountainFloor(x, z) {
  // Fold the valley floor in several directions beneath the steeper peaks.
  // Taper to a low basin under the ring and a single launch vertex at zero.
  const folds =
    10 +
    3.6 * Math.sin(0.046 * z + 0.032 * x) +
    2.4 * Math.cos(0.073 * x - 0.025 * z) +
    1.8 * Math.sin(0.11 * z - 0.055 * x) +
    4 * (random(x, z, 413) - 0.5);
  const basin = ease(clamp((Math.hypot(x - station.x, z - station.z) - 20) / 72));
  return Math.max(0.6, folds) * (0.19 + 0.81 * basin) * clamp(Math.hypot(x, z) / 32);
}
const passAt = (z, kind) =>
  (kind === 'port' ? [shortcut] : narrows).find(({ z0, z1 }) => z >= z0 && z <= z1);
// A pass is narrower than a cell. Move the grid lines beside its center
// onto the cliffs, so that the mesh needs no more cells.
function gridLine(i, z, spacing, level, kind) {
  const pass = passAt(z, kind),
    side = pass ? i - pass.x / spacing : 0,
    foot = cliffFoot(level),
    offset = [0, foot, foot + cliffRun][Math.abs(side)];
  return pass && offset !== undefined ? pass.x + Math.sign(side) * offset : i * spacing;
}
function mountainHeight(x, z, peak, level) {
  let floor = mountainFloor(x, z);
  for (const ridge of ridges) {
    const near = clamp(1 - Math.abs(z - ridge.z) / 44);
    floor = Math.max(floor, (ridge.height + 9 * random(x, z, 77)) * ease(near));
  }
  const mountain = Math.max(peak, 104 + 30 * random(x, z, 311)),
    pass = passAt(z, 'narrows'),
    offset = pass ? Math.abs(x - pass.x) : Infinity;
  if (offset < 56) return offset <= cliffFoot(level) + 0.01 ? floor : mountain;
  const slope = clamp(outsideValleys(x, z) / 44);
  return slope === 1 ? mountain : floor + (mountain - floor) * ease(slope);
}
// Cuts the shortcut through its mountain. The crest moves onto the top of both cliffs,
// so that the two halves keep the height of the mountain.
function cutShortcut(heights, { spacing, extent, across, stride }) {
  const { x, z0, z1 } = shortcut;
  for (let z = z0; z <= z1; z += spacing) {
    const middle = (z / spacing + extent) * stride + across + x / spacing,
      crest = heights[middle];
    heights.fill(0, middle - 1, middle + 2);
    for (const top of [middle - 2, middle + 2]) heights[top] = Math.max(heights[top], crest);
  }
}
function shapeValley(x, z, kind, value, level) {
  if (kind === 'harbor') return hillHeight(x, z);
  if (kind === 'port') {
    return Math.max(value, mountainFloor(x, z));
  }
  if (kind === 'narrows') return mountainHeight(x, z, value, level);
  if (kind === 'pass') return passHeight(x, z, value, level);
  // Keep the settlement foundations and the existing courses clear.
  let margin;
  if (kind === 'descent') {
    if (inCanyon(z)) return canyonHeight(x, z, value, level);
    const lane = z <= 132 ? Math.abs(x) - 10 : Math.abs(x - 10) - 15;
    const runway = Math.max(Math.abs(x - 27) - 63, Math.abs(z - 218) - 58);
    const base = Math.max(Math.abs(x - 27) - 103, Math.abs(z - 266) - 74);
    margin = Math.min(Math.max(lane, z - 183, -100 - z), runway, base);
  } else if (kind === 'free') {
    margin = Math.max(Math.abs(x) - 8, Math.abs(z - 18) - 19);
  } else if (kind === 'longcircuit') {
    margin = Math.max(Math.abs(x - 64) - 100, Math.abs(z - 45) - 145);
  } else {
    margin = Math.min(
      Math.max(Math.abs(x - 37) - 53, Math.abs(z - 24) - 72),
      Math.max(Math.abs(x) - 76, Math.abs(z - 96) - 9),
      Math.max(Math.abs(x - 4) - 28, Math.abs(z - 319) - 245),
    );
  }
  value *= ease(clamp(margin / 28));
  return value < 0.18 ? 0 : value;
}
export const daylight = (nx, ny, nz) =>
  clamp(0.24 + (-0.74 * nx + 0.39 * ny + 0.19 * nz) / Math.hypot(nx, ny, nz));
function build(kind, level) {
  // The canyon needs fine samples at the cliff feet, only along its narrow strip.
  const spacing = kind === 'pass' ? 4 : 16,
    extent = (kind === 'descent' ? 832 : mapRadius) / spacing;
  const last =
    kind === 'pass'
      ? Math.ceil((passes[level - 1].exit.z + 160) / spacing)
      : toOutpost(kind)
        ? Math.ceil((station.z + 400) / spacing)
        : extent;
  const rowCount = extent + last + 1;
  const across = kind === 'pass' ? 144 / spacing : extent,
    stride = across * 2 + 1;
  const peaks = [
    ...(kind === 'port'
      ? summits
      : kind === 'narrows'
        ? narrowSummits
        : kind === 'descent'
          ? spurs
          : kind === 'free'
            ? freePeaks
            : kind === 'harbor'
              ? []
              : valley),
  ];
  // Add passes and knife-edge ridges beyond the named approach.
  // The harbor has only its own hills.
  for (let i = kind === 'harbor' ? 7 : -6; i <= 6; i++)
    for (let j = -6; j <= Math.max(6, Math.ceil((last * spacing) / 112)); j++) {
      let x = i * 112 + (Math.round(random(i, j, 56) * 4) - 2) * spacing,
        z = j * 112 + (Math.round(random(i, j, 122) * 4) - 2) * spacing;
      if (
        toOutpost(kind)
          ? Math.abs(x) < 288 && z > -256
          : kind === 'descent'
            ? Math.abs(x) < 209 && z > -125 && z < 416
            : Math.hypot(x - 25, z - 24) < 168
      )
        continue;
      peaks.push([
        x,
        z,
        (33 + random(i, j, 4) * 92) * (toOutpost(kind) ? peakScale : 1),
        86 + random(i, j, 91) * 50,
        82 + random(i, j, 83) * 64,
      ]);
    }
  // Rasterize each peak only over the samples it can reach.
  const heights = new Float64Array(stride * rowCount);
  for (const [px, pz, h, rx, rz] of peaks) {
    const i0 = Math.max(-across, Math.ceil((px - rx) / spacing));
    const i1 = Math.min(across, Math.floor((px + rx) / spacing));
    const j0 = Math.max(-extent, Math.ceil((pz - rz) / spacing));
    const j1 = Math.min(last, Math.floor((pz + rz) / spacing));
    for (let j = j0; j <= j1; j++)
      for (let i = i0; i <= i1; i++) {
        const x = i * spacing,
          z = j * spacing;
        const dx = Math.abs((x - px) / rx),
          dz = Math.abs((z - pz) / rz);
        const r = 0.54 * Math.max(dx, dz) + 0.46 * Math.hypot(dx, dz);
        if (r >= 1) continue;
        const k = (j + extent) * stride + i + across;
        const profile = (1 - r) * (1 + (random(x, z, 18) - 0.5) * Math.min(0.6, r * 1.52));
        // Leave the flight corridors at the foot of the mountain intact.
        // Blend the extra relief into the upper two thirds of each peak.
        const relief = toOutpost(kind)
          ? (1 + (peakScale - 1) * ease(clamp((profile - 0.33) / 0.67))) / peakScale
          : 1;
        heights[k] = Math.max(heights[k], h * profile * relief);
      }
  }
  if (kind === 'port') cutShortcut(heights, { spacing, extent, across, stride });
  // Shear the pass mesh along its course. Every strip has a centre vertex
  // and a continuous bed even when the heading changes by almost 90 degrees.
  const centers = Array.from({ length: rowCount }, (_, j) =>
    kind === 'pass' ? passLineCenter((j - extent) * spacing, level) : 0,
  );
  const points = [],
    tiles = [],
    rows = [];
  function triangle(a, b, c) {
    const nx = (b[1] - a[1]) * (c[2] - a[2]) - (b[2] - a[2]) * (c[1] - a[1]);
    const nz = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
    // a and c are in the same row.
    const ny = spacing * Math.abs(c[0] - a[0]);
    return {
      vertices: [a, b, c],
      nx: nx / ny,
      ny: 1,
      nz: nz / ny,
      light: daylight(nx, ny, nz),
      alt: (a[1] + b[1] + c[1]) / 3,
    };
  }
  for (let j = -extent; j <= last; j++)
    for (let i = -across; i <= across; i++) {
      const z = j * spacing,
        x =
          kind === 'narrows' || kind === 'port'
            ? gridLine(i, z, spacing, level, kind)
            : kind === 'descent'
              ? canyonLine(i, z, spacing, level)
              : kind === 'pass'
                ? passLine(i, z, spacing, level)
                : i * spacing;
      points.push([x, shapeValley(x, z, kind, heights[points.length], level), z]);
    }
  for (let j = 0; j < rowCount - 1; j++)
    for (let i = 0; i < stride - 1; i++) {
      if (i === 0) rows.push(tiles.length);
      const n = j * stride + i,
        A = points[n],
        B = points[n + 1],
        C = points[n + stride],
        D = points[n + stride + 1];
      const peak = Math.max(A[1], B[1], C[1], D[1]);
      if (!peak && kind !== 'pass') continue;
      const faces = [];
      if (kind === 'pass' || A[1] + B[1] + C[1]) faces.push(triangle(A, C, B));
      if (kind === 'pass' || B[1] + C[1] + D[1]) faces.push(triangle(D, B, C));
      const centerY = (peak + Math.min(A[1], B[1], C[1], D[1])) / 2;
      const centerX = (A[0] + D[0]) / 2,
        halfX = Math.max(D[0] - centerX, Math.abs(B[0] - centerX), Math.abs(C[0] - centerX));
      const radius = Math.sqrt(halfX * halfX + (spacing * spacing) / 4 + (peak - centerY) ** 2);
      tiles.push({ x: centerX, z: A[2] + spacing / 2, centerY, radius, peak, faces });
    }
  rows.push(tiles.length);
  return { points, tiles, rows, centers, spacing, extent, stride, level, peaks };
}
export function landscape(course, level = 1) {
  const key = profile(course);
  const perLevel = ['pass', 'port', 'narrows', 'descent'].includes(key);
  if (!profiles.has(key) || (perLevel && profiles.get(key).level !== level))
    profiles.set(key, build(key, level));
  return profiles.get(key);
}
// The height where the grid lines are not evenly spaced. `row` is the first point of the row
// before z, `v` is the part of the way to the next row and `i` is the line to start from.
// The height outside the mesh is 0.
function unevenHeight(points, stride, row, i, v, x) {
  const lineX = (n) => (1 - v) * points[row + n][0] + v * points[row + stride + n][0];
  while (i > 0 && x < lineX(i)) i--;
  while (i < stride - 2 && x >= lineX(i + 1)) i++;
  if (x < lineX(i) || x >= lineX(i + 1)) return 0;
  const A = points[row + i],
    B = points[row + i + 1],
    C = points[row + stride + i],
    D = points[row + stride + i + 1];
  const u = (x - lineX(i)) / (B[0] - A[0]);
  if (u + v <= 1) return A[1] * (1 - u - v) + B[1] * u + C[1] * v;
  const w = (lineX(i + 1) - x) / (D[0] - C[0]);
  return D[1] * (v - w) + C[1] * w + B[1] * (1 - v);
}
export function heightAt(course, x, z, level = 1) {
  if (course === 'courier' || inCity(course)) return 0;
  const { points, spacing, extent, stride, centers } = landscape(course, level);
  const gz = z / spacing + extent,
    j = Math.floor(gz);
  if (j < 0 || j >= centers.length - 1) return 0;
  const v = gz - j,
    center = centers[j] + v * (centers[j + 1] - centers[j]);
  const gx = (x - center) / spacing + (stride - 1) / 2,
    i = Math.floor(gx);
  if (['valley', 'port', 'narrows', 'descent'].includes(course)) {
    const start = Math.max(0, Math.min(stride - 2, i));
    return unevenHeight(points, stride, j * stride, start, v, x);
  }
  if (i < 0 || i >= stride - 1) return 0;
  const u = gx - i,
    n = j * stride + i;
  const A = points[n][1],
    B = points[n + 1][1],
    C = points[n + stride][1],
    D = points[n + stride + 1][1];
  return u + v <= 1 ? A * (1 - u - v) + B * u + C * v : D * (u + v - 1) + C * (1 - u) + B * (1 - v);
}
// The distance to one face of the terrain mesh, or Infinity if its nearest point is on an edge.
// The corner has the right angle. `way` is 1 if the other corners are at larger x and z, or -1.
function faceDistance(x, y, z, corner, besideX, besideZ, way, spacing) {
  const slopeX = (way * (besideX[1] - corner[1])) / spacing,
    slopeZ = (way * (besideZ[1] - corner[1])) / spacing,
    gap = y - corner[1] - slopeX * (x - corner[0]) - slopeZ * (z - corner[2]),
    steepness = 1 + slopeX * slopeX + slopeZ * slopeZ;
  const u = (way * (x + (slopeX * gap) / steepness - corner[0])) / spacing,
    v = (way * (z + (slopeZ * gap) / steepness - corner[2])) / spacing;
  return u >= 0 && v >= 0 && u + v <= 1 ? Math.abs(gap) / Math.sqrt(steepness) : Infinity;
}
// The distance to the nearest ground in layout units, or `limit` if no ground is nearer.
// Use it only for Free flight. Its mesh has square cells
// and no ground below 0, so the height above the ground covers the flat areas.
export function groundDistance(course, x, y, z, limit) {
  let nearest = Math.min(limit, Math.max(0, y - heightAt(course, x, z)));
  const { points, spacing, extent, stride } = landscape(course),
    across = (stride - 1) / 2,
    last = points.length / stride - 2;
  const startI = Math.max(0, Math.floor((x - nearest) / spacing) + across),
    endI = Math.min(stride - 2, Math.floor((x + nearest) / spacing) + across),
    startJ = Math.max(0, Math.floor((z - nearest) / spacing) + extent),
    endJ = Math.min(last, Math.floor((z + nearest) / spacing) + extent);
  for (let j = startJ; j <= endJ; j++)
    for (let i = startI; i <= endI; i++) {
      const n = j * stride + i,
        A = points[n],
        B = points[n + 1],
        C = points[n + stride],
        D = points[n + stride + 1];
      if (y - Math.max(A[1], B[1], C[1], D[1]) >= nearest) continue;
      // The next cells own the other two edges.
      nearest = Math.min(
        nearest,
        faceDistance(x, y, z, A, B, C, 1, spacing),
        faceDistance(x, y, z, D, C, B, -1, spacing),
        segmentDistance(x, y, z, A, B),
        segmentDistance(x, y, z, A, C),
        segmentDistance(x, y, z, B, C),
      );
    }
  return nearest;
}
export function clearance(s, course) {
  return Math.max(0, s.y - groundHeight(s, course, s.x, s.z));
}
export function groundHeight(s, course, x, z) {
  const k = s.scale ?? 1;
  return k * heightAt(course, x / k, z / k, s.level);
}
// Six steps along the current velocity vector cover the next 2.28 seconds.
const warningStep = 0.38,
  warningSteps = 6;
function lowAfter(s, course, margin, t) {
  const h = groundHeight(s, course, s.x + t * s.vx, s.z + t * s.vz);
  return (h > 0.2 || course === 'valley') && s.y + s.vy * t - h < margin;
}
export function terrainWarning(s, course, margin = 6) {
  // Display a warning for rising ground along the current velocity vector.
  for (let i = 0; i <= warningSteps; i++)
    if (lowAfter(s, course, margin, i * warningStep)) return true;
  return false;
}
// Names the side of the cliff in the pass as the pilot sees it.
// The ground between the green lights is the floor, not a cliff.
export function cliffWarning(s, margin) {
  let short = false;
  for (let i = 0; i <= warningSteps; i++) {
    const t = i * warningStep,
      x = (s.x + t * s.vx) / s.scale,
      z = (s.z + t * s.vz) / s.scale;
    if (i === 0) short = nearShortcut(x, z, s.level);
    const offset = x - wayCenter(z, s.level, short);
    if (lowAfter(s, 'valley', margin, t) && Math.abs(offset) > passes[s.level - 1].rail)
      return offset * s.right[0] < 0 ? 'Cliff left!' : 'Cliff right!';
    // A rock step stops the drone before it gets to the cliff.
    if (lowAfter(s, 'valley', 0, t)) return '';
    // The rock between the two ways is beside the way that the drone is in before it.
    short = nearShortcut(x, z, s.level);
  }
  return '';
}
