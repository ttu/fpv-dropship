import { clamp } from '../../shared/numbers.mjs';
import { landscape } from '../../shared/terrain.mjs';
import { solidBox } from '../../shared/drawing/boxes.mjs';
import { floor } from '../../shared/drawing/ground.mjs';
import { farToNear, hides, orderTree } from '../../shared/drawing/order.mjs';
import { amber, hazed, hazeStep, hazeSteps, ice } from '../../shared/drawing/paint.mjs';
import { blend, cliffLayers } from '../../shared/drawing/relief.mjs';
import { canyonCenter, harborGround } from './ground.mjs';
import { island, railX, roads, waters } from './place.mjs';
import { harborSolids } from './solids.mjs';
import { drawCables, itemLights, lookOf } from './structures-view.mjs';

// Each square of the hills is one item. It starts a little below its lowest corner, so that a
// level square also has a height.
function hillItems() {
  const { tiles, spacing } = landscape(harborGround);
  return tiles.map((tile) => {
    const heights = tile.faces.flatMap(({ vertices }) => vertices.map((v) => v[1]));
    return {
      kind: 'rock',
      tile,
      x0: tile.x - spacing / 2,
      x1: tile.x + spacing / 2,
      z0: tile.z - spacing / 2,
      z1: tile.z + spacing / 2,
      base: Math.min(...heights) - 1,
      height: tile.peak,
    };
  });
}
let order = null;
/** The drawing order of all solids and hills. The first call makes it. */
export function harborScene() {
  order ??= orderTree([...harborSolids, ...hillItems()]);
  return order;
}
// Near towers hide much of the harbor from a pilot in a street.
const towers = harborSolids.filter((b) => b.kind === 'tower'),
  screenReach = 140;

// The river shows the way through the canyon.
const riverHalf = 9,
  river = Array.from({ length: 41 }, (_, i) => {
    const z = -600 + i * 30;
    return [canyonCenter(z), z];
  });
function quayLights(polygon) {
  return polygon.flatMap(([ax, az], i) => {
    const [bx, bz] = polygon[(i + 1) % polygon.length],
      count = Math.max(1, Math.round(Math.hypot(bx - ax, bz - az) / 30));
    return Array.from({ length: count }, (_, j) => [
      ax + ((bx - ax) * j) / count,
      0.4,
      az + ((bz - az) * j) / count,
      ice,
    ]);
  });
}
// The lights of a road are on the side of the water.
const roadLights = ([x0, x1, z0, z1]) =>
  Array.from({ length: 15 }, (_, i) => {
    const t = i / 14;
    return x1 - x0 > z1 - z0
      ? [x0 + t * (x1 - x0), 0.4, z0 < 0 ? z0 : z1, amber]
      : [x0 < 0 ? x0 : x1, 0.4, z0 + t * (z1 - z0), amber];
  });
// Each light is x, y, z and the color.
const lights = [
  ...[...waters, island].flatMap(quayLights),
  ...roads.flatMap(roadLights),
  ...river.flatMap(([x, z]) => [
    [x - riverHalf, 0.4, z, ice],
    [x + riverHalf, 0.4, z, ice],
  ]),
];
// The lights of the bridges that the water shows.
const mirrored = [];
for (let x = -170; x < 300; x += 24)
  mirrored.push([x, 41, -110, amber], [x, 34, 170, ice], [x, 56, 170, ice]);
for (let z = -280; z < 300; z += 24) mirrored.push([railX, 18.5, z, ice]);

function inside(polygon, x, z) {
  let previous = polygon[polygon.length - 1];
  for (const point of polygon) {
    const cross =
      (point[0] - previous[0]) * (z - previous[1]) - (point[1] - previous[1]) * (x - previous[0]);
    if (cross < 0) return false;
    previous = point;
  }
  return true;
}
const onWater = (x, z) => waters.some((polygon) => inside(polygon, x, z)) && !inside(island, x, z);
const waveSize = (height) => {
  if (height > 90) return 24;
  return height > 30 ? 12 : 6;
};
function water({ c, eye, F, quality, cam, flat, segment, stroke }) {
  for (const polygon of waters) flat(polygon, '#071c30', '#74d8d2', 1.6);
  // Short waves show the speed and the height above the open water.
  const { sin } = Math,
    s = waveSize(eye.y),
    n = quality === 'eco' ? 9 : 13,
    ox = Math.round(eye.x / s + (n - 3) * F[0]),
    oz = Math.round(eye.z / s + (n - 3) * F[2]);
  c.beginPath();
  for (let i = ox - n; i <= ox + n; i++)
    for (let j = oz - n; j <= oz + n; j++) {
      const x = (i + 0.4 * sin(i * 12.9 + j * 78.2)) * s,
        z = (j + 0.4 * sin(i * 39.3 + j * 11.1)) * s,
        half = s * (0.12 + 0.08 * sin(i * 7.1 + j * 3.7));
      if (onWater(x, z)) segment(cam(x - half, 0, z), cam(x + half, 0, z));
    }
  stroke('#4f93ab', 1.1);
  flat(island, '#0d2230', '#74d8d2', 1.6);
}
function riverBed({ c, cam, flat, segment, stroke }) {
  const bank = (i, side) => [river[i][0] + side * riverHalf, river[i][1]];
  for (let i = 1; i < river.length; i++)
    flat([bank(i - 1, -1), bank(i - 1, 1), bank(i, 1), bank(i, -1)], '#071c30');
  c.beginPath();
  for (let i = 1; i < river.length; i++)
    for (const side of [-1, 1]) {
      const [ax, az] = bank(i - 1, side),
        [bx, bz] = bank(i, side);
      segment(cam(ax, 0, az), cam(bx, 0, bz));
    }
  stroke('#74d8d2', 1.4);
}
// The short lines between the lanes. Only the ones near the pilot are drawn.
function laneLines({ eye, cam, segment }, [x0, x1, z0, z1]) {
  const alongX = x1 - x0 > z1 - z0,
    [from, to, middle] = alongX ? [x0, x1, eye.x] : [z0, z1, eye.z],
    start = Math.max(from + 6, from + 6 + Math.ceil((middle - 260 - from) / 14) * 14);
  for (let a = start; a < Math.min(to, middle + 260); a += 14)
    for (const t of [0.25, 0.5, 0.75])
      if (alongX) {
        const z = z0 + t * (z1 - z0);
        segment(cam(a, 0, z), cam(a + 6, 0, z));
      } else {
        const x = x0 + t * (x1 - x0);
        segment(cam(x, 0, a), cam(x, 0, a + 6));
      }
}
function roadSurface(view) {
  for (const [x0, x1, z0, z1] of roads)
    view.flat(
      [
        [x0, z0],
        [x1, z0],
        [x1, z1],
        [x0, z1],
      ],
      '#0a1826',
      '#5b9fae',
      1.3,
    );
  view.c.beginPath();
  for (const road of roads) laneLines(view, road);
  view.stroke('#87d2c8', 1.5);
}
// Four short lines on the water are the mirror picture of a light above it.
function mirrorLight({ eye, R, cam, segment }, [x, y, z]) {
  for (let i = 0; i < 4; i++) {
    const depth = y * (0.7 + 0.22 * i),
      t = eye.y / (eye.y + depth),
      half = 1.9 - 0.35 * i;
    if (!onWater(eye.x + (x - eye.x) * t, eye.z + (z - eye.z) * t)) continue;
    segment(
      cam(x - half * R[0], -depth, z - half * R[2]),
      cam(x + half * R[0], -depth, z + half * R[2]),
    );
  }
}
// The lamps are on the ground, so the drone cannot hit a lamp that it does not see.
function groundLights(view) {
  const { c, f, quality, cam, glow, stroke } = view,
    step = quality === 'eco' ? 2 : 1;
  for (let i = 0; i < lights.length; i += step) {
    const [x, y, z, color] = lights[i],
      p = cam(x, y, z);
    if (p[2] >= 1) glow(p, clamp((f * 3) / p[2], 3, 34), color, 0.5);
  }
  for (const color of [amber, ice]) {
    c.beginPath();
    for (const light of mirrored) if (light[3] === color) mirrorLight(view, light);
    stroke(color + '8c', 1.7);
  }
}

// The rock colors by the light and the haze. A list for all rocks makes no new strings in a frame.
const rockLights = 16,
  rockColors = Array.from({ length: rockLights }, (_, i) =>
    Array.from({ length: hazeSteps }, (_, j) => {
      const light = i / (rockLights - 1),
        haze = j / (hazeSteps - 1),
        shade = light * (1 - 0.5 * haze);
      const color = [
        8 + shade * 50 + haze * 17,
        18 + shade * 84 + haze * 30,
        30 + shade * 94 + haze * 38,
      ];
      return 'rgb(' + color.map(Math.floor).join(',') + ')';
    }),
  ),
  rockEdges = hazed({ edge: '#69a3ad' }).map(({ edge }) => edge);
function rockSide(view, side, { d, color, edge, width }) {
  const { c, quality, cam, face, line } = view,
    { vertices, nx, nz, light } = side,
    reach = quality === 'eco' ? 70 : 130,
    [x, , z] = vertices[0],
    projected = vertices.map((v) => cam(v[0], v[1], v[2]));
  if (!face(projected, color(light), edge, width) || d > reach) return;
  c.globalAlpha = clamp((reach - d) / 40);
  if (nx * nx + nz * nz > 1.3) cliffLayers(view, vertices);
  const [a, b, q] = projected,
    t = 0.32 + (Math.abs(x * 73 + z * 97) % 77) / 230;
  face([a, blend(b, q, t), blend(q, b, 0.16)], '#00091842');
  line(blend(a, b, t), blend(a, q, 0.66), '#accbd658', 0.75);
  c.globalAlpha = 1;
}
function rock(view, { tile }, d) {
  const { eye, quality, cam, face } = view,
    haze = hazeStep(d),
    look = {
      d,
      edge: rockEdges[haze],
      width: clamp(1 - d / 600, 0.35, 0.9),
      color: (light) => rockColors[Math.round(light * (rockLights - 1))][haze],
    };
  const facing = ({ vertices: [[x, y, z]], nx, nz }) =>
    eye.y - y + nx * (eye.x - x) + nz * (eye.z - z) > 0;
  const [first, second] = tile.faces,
    isFar = d > (quality === 'eco' ? 170 : 330);
  // A square that is far away needs only one shape when the pilot sees both of its triangles.
  if (isFar && second && facing(first) && facing(second)) {
    const [a, q, b] = first.vertices;
    face(
      [a, q, second.vertices[0], b].map((v) => cam(v[0], v[1], v[2])),
      look.color((first.light + second.light) / 2),
      look.edge,
      look.width,
    );
    return;
  }
  const back = eye.x - tile.x + (eye.z - tile.z) < 0;
  for (const side of back && second ? [second, first] : tile.faces)
    if (facing(side)) rockSide(view, side, look);
}

function drawItem(view, b) {
  const d = view.boxDistance(b);
  if (b.tile) rock(view, b, d);
  else if (b.cables) drawCables(view, b, d);
  else solidBox(view, b, d, lookOf(b));
  itemLights(view, b, d);
}
function screensFor({ eye, boundsVisible }) {
  return towers.filter(
    (b) =>
      Math.max(b.x0 - eye.x, eye.x - b.x1, b.z0 - eye.z, eye.z - b.z1) < screenReach &&
      b.height > eye.y &&
      boundsVisible(b),
  );
}
export const scene = {
  draw(view) {
    floor(view);
    water(view);
    riverBed(view);
    roadSurface(view);
    groundLights(view);
    const { eye } = view,
      screens = screensFor(view),
      visible = (node) =>
        view.boundsVisible(node) && !screens.some((tower) => hides(tower, eye, node));
    farToNear(harborScene(), eye, visible, (b) => drawItem(view, b));
  },
};
