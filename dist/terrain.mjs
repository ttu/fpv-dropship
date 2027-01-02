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
// Free flight ends 254 units before the edge of its mesh, so the edge is never in view.
const freeRadius = 1360;
// Free flight has the same hills as its first version up to this distance from the start.
const startHills = 300;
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
// The ground is level inside an open area and rises beside it. `margin` is the distance from the area.
function openGround(value, margin) {
  const height = value * ease(clamp(margin / 28));
  return height < 0.18 ? 0 : height;
}
// Far from the start, Free flight also has a rock arch, a mountain with a flat top and a canyon.
// The foot is half the width of the canyon floor. The south end is wide and the north end is narrow.
export const arch = { x: -480, z: -336 };
export const flatTop = { x: 624, z: -384, height: 46 };
export const freeCanyon = {
  x: 320,
  z0: 512,
  z1: 736,
  center: (z) => 320 + 30 * Math.sin((z - 512) / 38),
  foot: (z) => 28 - (z - 512) / 11.2,
  wallRun: 5,
};
// The mountains of Free flight outside the hills around the start. Each shape is a list of summits:
// east and north of its middle, height and radius. A round summit has a 1 at the end.
const mountainShapes = [
  // a sharp peak with a shoulder
  [
    [0, 0, 158, 72],
    [46, 22, 84, 50],
  ],
  // twin summits with a saddle between them
  [
    [-40, -8, 122, 62],
    [40, 8, 106, 58],
  ],
  // a ridge with several tops
  [
    [-88, 6, 62, 46],
    [-36, -6, 98, 52],
    [20, 8, 80, 48],
    [74, -4, 112, 56],
  ],
  // a broad dome
  [[0, 0, 62, 98, 1]],
  // small foothills
  [
    [-52, -34, 24, 38],
    [6, -48, 34, 42],
    [50, 4, 22, 36],
    [-14, 26, 40, 44],
    [34, 58, 28, 38],
  ],
  // a massif with a main summit and lower ones around it
  [
    [0, 0, 134, 92],
    [-58, 30, 92, 54],
    [34, -56, 76, 52],
    [48, 46, 64, 48],
  ],
  // a horseshoe of summits around a bowl that is open on one side
  [
    [-66, -44, 70, 46],
    [-72, 14, 104, 50],
    [-26, 62, 126, 54],
    [36, 58, 88, 48],
    [74, 8, 58, 44],
  ],
];
const shapeDistance = 130;
// Winding valleys cut through the mountains in both directions.
// A pilot can fly around each group of mountains. The result is the part of the height to remove.
function valleyDepth(x, z) {
  const across = Math.abs(Math.sin(x / 118 + 0.9 * Math.sin(z / 130))),
    along = Math.abs(Math.sin(z / 126 + 0.9 * Math.sin(x / 150) + 1)),
    cut = 1 - ease(clamp(2.8 * Math.min(across, along) - 0.25));
  return 0.92 * cut * clamp((Math.hypot(x, z) - startHills) / 60);
}
function freeMountains() {
  const summits = [],
    count = Math.ceil(freeRadius / shapeDistance);
  for (let i = -count; i <= count; i++)
    for (let j = -count; j <= count; j++) {
      const x = (i + 0.5 * (random(i, j, 56) - 0.5)) * shapeDistance,
        z = (j + 0.5 * (random(i, j, 122) - 0.5)) * shapeDistance;
      if (Math.hypot(x, z) < startHills) continue;
      const shape = mountainShapes[Math.floor(random(i, j, 4) * mountainShapes.length)],
        turn = 2 * Math.PI * random(i, j, 91),
        size = 0.75 + 0.5 * random(i, j, 83);
      for (const [east, north, height, radius, round] of shape)
        summits.push([
          x + east * Math.cos(turn) - north * Math.sin(turn),
          z + east * Math.sin(turn) + north * Math.cos(turn),
          height * size,
          radius,
          radius,
          round,
        ]);
    }
  return summits;
}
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
const alongCanyon = ({ z0, z1 }, z) => z >= z0 && z <= z1;
// A pass or a canyon is narrower than its cells. Move the grid lines beside its center
// onto the walls, so that the mesh needs no more cells. `side` counts the lines from the center.
const wallLine = (side, center, foot, run) =>
  center + Math.sign(side) * [0, foot, foot + run][Math.abs(side)];
// Outside the rims, the rock slopes down to the mountains.
const wallHeight = (outside, run, rim, outer) =>
  outside < 0.01 ? 0 : Math.max(outer, rim * clamp(1 - (outside - run) / 96));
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
function canyonLine(i, z, spacing, level) {
  return alongCanyon(canyon, z) && Math.abs(i) <= 2
    ? wallLine(i, gatePath(z, level).x, canyon.feet[level - 1], canyon.wallRun)
    : i * spacing;
}
function canyonHeight(x, z, outer, level) {
  const path = gatePath(z, level),
    outside = Math.abs(x - path.x) - canyon.feet[level - 1];
  // The rims are above the gates.
  return wallHeight(outside, canyon.wallRun, path.y + 18 + 10 * random(x, z, 311), outer);
}
// This canyon bends more, so the lines farther out move with it, less and less.
function freeLine(i, z, spacing) {
  const { x, center, foot, wallRun } = freeCanyon,
    side = i - x / spacing;
  if (!alongCanyon(freeCanyon, z) || Math.abs(side) >= 12) return i * spacing;
  return Math.abs(side) > 2
    ? i * spacing + ((center(z) - x) * (12 - Math.abs(side))) / 10
    : wallLine(side, center(z), foot(z), wallRun);
}
// The height at a corner of the mesh in Free flight.
function freeHeight(x, z, value) {
  const dx = Math.abs(x - flatTop.x) / 16,
    dz = Math.abs(z - flatTop.z) / 16,
    // The corners of the flat top are cut off.
    ring = Math.max(dx, dz, 0.7 * (dx + dz));
  if (ring <= 2.1) return flatTop.height;
  if (ring < 4) return flatTop.height * (0.2 + 0.2 * random(x, z, 311)) * clamp(4 - ring);
  const { z0, z1, center, foot, wallRun } = freeCanyon;
  // Keep the start, the arch and both ends of the canyon open.
  const margin = Math.min(
    Math.max(Math.abs(x) - 8, Math.abs(z - 18) - 19),
    Math.max(Math.abs(x - arch.x) - 48, Math.abs(z - arch.z) - 44),
    Math.max(Math.abs(x - center(z0)) - 44, Math.abs(z - z0 + 24) - 24),
    Math.max(Math.abs(x - center(z1)) - 34, Math.abs(z - z1 - 24) - 24),
  );
  const height = openGround(value * (1 - valleyDepth(x, z)), margin);
  if (!alongCanyon(freeCanyon, z)) return height;
  const outside = Math.abs(x - center(z)) - foot(z);
  return wallHeight(outside, wallRun, 46 + 10 * random(x, z, 311), height);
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
  (kind === 'port' ? [shortcut] : narrows).find((pass) => alongCanyon(pass, z));
function gridLine(i, z, spacing, level, kind) {
  const pass = passAt(z, kind),
    side = pass ? i - pass.x / spacing : Infinity;
  return Math.abs(side) <= 2 ? wallLine(side, pass.x, cliffFoot(level), cliffRun) : i * spacing;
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
  if (kind === 'free') return freeHeight(x, z, value);
  // Keep the settlement foundations and the existing courses clear.
  let margin;
  if (kind === 'descent') {
    if (alongCanyon(canyon, z)) return canyonHeight(x, z, value, level);
    const lane = z <= 132 ? Math.abs(x) - 10 : Math.abs(x - 10) - 15;
    const runway = Math.max(Math.abs(x - 27) - 63, Math.abs(z - 218) - 58);
    const base = Math.max(Math.abs(x - 27) - 103, Math.abs(z - 266) - 74);
    margin = Math.min(Math.max(lane, z - 183, -100 - z), runway, base);
  } else if (kind === 'longcircuit') {
    margin = Math.max(Math.abs(x - 64) - 100, Math.abs(z - 45) - 145);
  } else {
    margin = Math.min(
      Math.max(Math.abs(x - 37) - 53, Math.abs(z - 24) - 72),
      Math.max(Math.abs(x) - 76, Math.abs(z - 96) - 9),
      Math.max(Math.abs(x - 4) - 28, Math.abs(z - 319) - 245),
    );
  }
  return openGround(value, margin);
}
export const daylight = (nx, ny, nz) =>
  clamp(0.24 + (-0.74 * nx + 0.39 * ny + 0.19 * nz) / Math.hypot(nx, ny, nz));
function build(kind, level) {
  // The canyon needs fine samples at the cliff feet, only along its narrow strip.
  const spacing = kind === 'pass' ? 4 : 16,
    extent = ({ descent: 832, free: freeRadius }[kind] ?? mapRadius) / spacing;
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
            : Math.hypot(x - 25, z - 24) < 168 ||
              (kind === 'free' && Math.hypot(x, z) >= startHills)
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
  if (kind === 'free') peaks.push(...freeMountains());
  // Rasterize each peak only over the samples it can reach.
  const heights = new Float64Array(stride * rowCount);
  for (const [px, pz, h, rx, rz, round] of peaks) {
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
        const r = round ? Math.hypot(dx, dz) : 0.54 * Math.max(dx, dz) + 0.46 * Math.hypot(dx, dz);
        if (r >= 1) continue;
        const k = (j + extent) * stride + i + across;
        const profile =
          (round ? 1 - r * r : 1 - r) * (1 + (random(x, z, 18) - 0.5) * Math.min(0.6, r * 1.52));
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
              : kind === 'free'
                ? freeLine(i, z, spacing)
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
  if (['valley', 'port', 'narrows', 'descent', 'free'].includes(course)) {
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
// `besideX` is in the same row as the corner, and `besideZ` is in the next row.
function faceDistance(x, y, z, corner, besideX, besideZ) {
  const across = besideX[0] - corner[0],
    along = besideZ[2] - corner[2],
    skew = besideZ[0] - corner[0],
    slopeX = (besideX[1] - corner[1]) / across,
    slopeZ = (besideZ[1] - corner[1] - slopeX * skew) / along,
    gap = y - corner[1] - slopeX * (x - corner[0]) - slopeZ * (z - corner[2]),
    steepness = 1 + slopeX * slopeX + slopeZ * slopeZ;
  const v = (z + (slopeZ * gap) / steepness - corner[2]) / along,
    u = (x + (slopeX * gap) / steepness - corner[0] - v * skew) / across;
  return u >= 0 && v >= 0 && u + v <= 1 ? Math.abs(gap) / Math.sqrt(steepness) : Infinity;
}
// The distance to the nearest ground in layout units, or `limit` if no ground is nearer.
// Use it only for Free flight. Its mesh has no ground below 0,
// so the height above the ground covers the flat areas.
export function groundDistance(course, x, y, z, limit) {
  let nearest = Math.min(limit, Math.max(0, y - heightAt(course, x, z)));
  const { points, spacing, extent, stride } = landscape(course),
    across = (stride - 1) / 2,
    last = points.length / stride - 2;
  const from = x - nearest,
    to = x + nearest,
    column = Math.max(0, Math.min(stride - 1, Math.floor(from / spacing) + across)),
    startJ = Math.max(0, Math.floor((z - nearest) / spacing) + extent),
    endJ = Math.min(last, Math.floor((z + nearest) / spacing) + extent);
  for (let j = startJ; j <= endJ; j++) {
    const row = j * stride,
      next = row + stride;
    // The lines are not evenly spaced, so find the first one that is outside in both rows.
    let i = column;
    while (i > 0 && Math.max(points[row + i][0], points[next + i][0]) > from) i--;
    for (; i < stride - 1 && Math.min(points[row + i][0], points[next + i][0]) <= to; i++) {
      const A = points[row + i],
        B = points[row + i + 1],
        C = points[next + i],
        D = points[next + i + 1];
      if (y - Math.max(A[1], B[1], C[1], D[1]) >= nearest) continue;
      // The next cells own the other two edges.
      nearest = Math.min(
        nearest,
        faceDistance(x, y, z, A, B, C),
        faceDistance(x, y, z, D, C, B),
        segmentDistance(x, y, z, A, B),
        segmentDistance(x, y, z, A, C),
        segmentDistance(x, y, z, B, C),
      );
    }
  }
  return nearest;
}
// The ground is level only where the three corners of a face belong to the flat top.
export const onFlatTop = (x, z) =>
  Math.abs(x - flatTop.x) <= 32 &&
  Math.abs(z - flatTop.z) <= 32 &&
  heightAt('free', x, z) > flatTop.height - 1e-6;
const besideFlatTop = (x, z) => Math.max(Math.abs(x - flatTop.x), Math.abs(z - flatTop.z)) < 48;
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
  const k = s.scale ?? 1,
    x = s.x + t * s.vx,
    z = s.z + t * s.vz,
    h = groundHeight(s, course, x, z),
    top = k * flatTop.height;
  // From above, the flat top is a place to land, like the level ground. Its cliffs fall away
  // from the rim, so they are no danger to a ship that stays above the top. A higher mountain
  // beside the top is a danger.
  if (course === 'free') {
    if (s.y >= h && onFlatTop(x / k, z / k)) return false;
    if (h <= top && s.y + s.vy * t >= top && besideFlatTop(x / k, z / k)) return false;
  }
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
