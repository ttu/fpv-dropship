import { solidBox, towerLook, warningLight } from '../../shared/drawing/boxes.mjs';
import { floor } from '../../shared/drawing/ground.mjs';
import { farToNear, hides, orderTree } from '../../shared/drawing/order.mjs';
import { amber, mint, red, shades } from '../../shared/drawing/paint.mjs';
import { drawStreets, nearStreets } from '../../shared/drawing/streets.mjs';
import { clamp } from '../../shared/numbers.mjs';

const concrete = shades('#182b38', '#213845', '#2a4552', '#98d4dc'),
  yellow = shades('#5f4a12', '#7a6018', '#8c6f1e', '#ffd94f');
// The crossed bars of a crane. `point(i, side)` is on one of the two long edges.
function crossedBars({ c, segment, stroke }, count, point) {
  c.beginPath();
  for (let i = 0; i < count; i++) segment(point(i, i % 2), point(i + 1, 1 - (i % 2)));
  stroke('#ffd94f', 1.2);
}
function mastBars(view, { b: { base, height }, at }) {
  const count = Math.round((height - base) / 4);
  crossedBars(view, count, (i, side) => at(side, base + (i / count) * (height - base)));
}
function jibBars(view, { b: { base, height }, at, along, span }) {
  if (!along) return;
  const count = Math.round(span / 4);
  crossedBars(view, count, (i, side) => at(i / count, side ? height : base));
}
function tunnelLines({ f, line }, { at, along, d }) {
  for (const y of [3, 10])
    line(at(0, y), at(1, y), along ? amber : '#5f98ab', clamp((f * 0.3) / (d + 1), 1, 5));
}
const looks = {
  trunk: { shades: shades('#4a382c', '#5c4636', '#5c4636', '#a8825f') },
  crown: { shades: shades('#123f2c', '#185238', '#206a47', '#63d792') },
  column: { shades: shades('#7a3f1f', '#945026', '#a8602f', '#ffb068') },
  core: { shades: shades('#25333d', '#30414c', '#3a4d59', '#8fa9b5') },
  slab: { shades: shades('#3a4650', '#4a5862', '#263640', '#ffb068') },
  mast: { shades: yellow, wall: mastBars },
  jib: { shades: yellow, wall: jibBars },
  weight: { shades: shades('#3c4f5b', '#4d6370', '#5b7380', '#d6eef2') },
  tunnel: { shades: concrete, wall: tunnelLines },
  lid: { shades: concrete },
  tower: towerLook,
};

function parkGround({ f, cam, glow }, plot, { x0, x1, z0, z1, x, z }) {
  plot([x0, x1, z0, z1], '#0d3324', '#63d792', 1.4);
  plot([x0, x1, z - 1.5, z + 1.5], '#4d5f5c');
  plot([x - 1.5, x + 1.5, z0, z1], '#4d5f5c');
  for (let t = 0.06; t < 1; t += 0.11) {
    const a = cam(x0 + t * (x1 - x0), 0.1, z + 2),
      b = cam(x + 2, 0.1, z0 + t * (z1 - z0));
    for (const p of [a, b]) glow(p, clamp((f * 1.2) / p[2], 2, 24), mint, 0.5);
  }
}
function roadGround({ c, cam, segment, stroke }, plot, { x0, x1, z }) {
  plot([x0 - 6, x1 + 6, z - 8.6, z + 8.6], '#0a1826', amber, 1.6);
  c.beginPath();
  for (let a = x0 - 4; a < x1 + 4; a += 7) segment(cam(a, 0, z), cam(a + 3.5, 0, z));
  stroke('#ffe2a0', 1.8);
}
function landmarkGround(view, { kind, x0, x1, z0, z1 }) {
  const ground = { x0, x1, z0, z1, x: (x0 + x1) / 2, z: (z0 + z1) / 2 };
  const plot = ([west, east, south, north], fill, edge, lw = 1) =>
    view.flat(
      [
        [west, south],
        [east, south],
        [east, north],
        [west, north],
      ],
      fill,
      edge,
      lw,
    );
  if (kind === 'park') parkGround(view, plot, ground);
  else if (kind === 'site') plot([x0, x1, z0, z1], '#2b2620', '#ffd94f', 1.8);
  else roadGround(view, plot, ground);
}

const lampWidth = (f, d) => clamp((f * 0.5) / (d + 1), 1.5, 6);
function tunnelLamps({ eye, f, cam, line }, { x0, x1, z0, z1, base }, d) {
  if (eye.y > base) return;
  const z = (z0 + z1) / 2;
  for (let x = x0 + 4; x < x1; x += 7)
    line(cam(x, base, z - 5), cam(x, base, z + 5), '#ffe2a0', lampWidth(f, d));
}
// Without these lines, a pilot inside cannot see how far it is to a floor or a ceiling.
function slabLines({ c, eye, cam, segment, stroke }, { x0, x1, z0, z1, base, height }, d) {
  if (d > 60 || (eye.y > base && eye.y < height)) return;
  const y = eye.y < base ? base : height;
  c.beginPath();
  for (let t = 1; t < 6; t++)
    segment(cam(x0, y, z0 + (t / 6) * (z1 - z0)), cam(x1, y, z0 + (t / 6) * (z1 - z0)));
  for (let t = 1; t < 6; t++)
    segment(cam(x0 + (t / 6) * (x1 - x0), y, z0), cam(x0 + (t / 6) * (x1 - x0), y, z1));
  c.globalAlpha = clamp((60 - d) / 30);
  stroke(eye.y < base ? '#b98a5a' : '#6f8794', 1.2);
  c.globalAlpha = 1;
}
// The lit frame of the entrance on the side of the pilot. It is in front of all other parts.
function entrance({ eye, f, cam, line, boxDistance }, { x0, x1, solids }) {
  if (eye.x >= x0 && eye.x <= x1) return;
  const [south, north, lid] = solids,
    x = eye.x < x0 ? x0 : x1,
    width = lampWidth(f, boxDistance(lid)),
    left = cam(x, lid.base, south.z1),
    right = cam(x, lid.base, north.z0);
  line(cam(x, 0, south.z1), left, amber, width);
  line(left, right, amber, width);
  line(right, cam(x, 0, north.z0), amber, width);
}
function landmarkPart(view, b) {
  const d = view.boxDistance(b);
  solidBox(view, b, d, looks[b.kind]);
  if (b.kind === 'lid') tunnelLamps(view, b, d);
  if (b.kind === 'slab') slabLines(view, b, d);
  if (b.kind === 'jib' && !b.cut) warningLight(view, [b.x0, b.height, b.z0], red, d);
}
// A landmark does not change, so its drawing order is necessary only once.
const orders = new WeakMap();
function orderOf(place) {
  if (!orders.has(place)) orders.set(place, orderTree(place.solids));
  return orders.get(place);
}
function drawLandmark(view, place) {
  const { eye, boundsVisible, boxDistance } = view;
  // The floor and the ceiling around a pilot hide most other floors.
  const screens =
    boxDistance(place) === 0
      ? place.solids.filter((b) => b.kind === 'slab' && Math.abs(b.base - eye.y) < 13)
      : [];
  const visible = (node) => boundsVisible(node) && !screens.some((slab) => hides(slab, eye, node));
  farToNear(orderOf(place), eye, visible, (b) => landmarkPart(view, b));
  if (place.kind === 'tunnel') entrance(view, place);
}
export const scene = {
  draw(view) {
    floor(view);
    const { items, places } = nearStreets(view);
    for (const place of places) landmarkGround(view, place);
    for (const item of items) if (item.b.solids) item.draw = () => drawLandmark(view, item.b);
    drawStreets(view, items);
  },
};
