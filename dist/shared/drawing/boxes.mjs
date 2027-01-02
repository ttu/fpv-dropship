// Draws solids that are boxes: towers, bridges and other large objects. The rules of a level test
// the same boxes. `order.mjs` can cut a box. The sides at a cut have no line.
import { clamp } from '../numbers.mjs';
import { hazeStep, shades } from './paint.mjs';

// The coarse rows show from any distance. The rows between them become visible slowly, so that no
// detail appears suddenly. Each entry has the step between rows and the largest distance.
const windowRows = [
    [8, Infinity],
    [4, 520],
    [2, 330],
    [1, 130],
  ],
  rowHeight = 3.4,
  windowColors = ['#69bbbe', '#e0b877', '#78c4e6', '#83d5d9'];
function addWindows({ segment }, { at, b }, every) {
  const next = every === 8 ? 8 : every * 2,
    { base: low, height: high, id } = b;
  for (let j = every === 8 ? 0 : every; low + 4 + j * rowHeight < high - 1; j += next)
    for (let k = 0; k < 4; k++) {
      if ((j * 7 + id * 13 + k * 3) % 11 < 3) continue;
      const u = 0.08 + k * 0.215,
        y = low + 4 + j * rowHeight;
      segment(at(u, y), at(u + 0.17, y));
    }
}
function windows(view, wall) {
  const { c, f, quality, stroke } = view,
    { b, d } = wall,
    reach = quality === 'eco' ? 0.6 : 1;
  for (const [every, far] of windowRows) {
    const limit = far * reach,
      strength = limit === Infinity ? 1 : clamp((limit - d) / (limit * 0.3));
    if (!strength) return;
    c.beginPath();
    addWindows(view, wall, every);
    c.globalAlpha = strength * (0.62 + 0.38 * clamp(1 - d / 500));
    stroke(windowColors[b.id % 4], clamp((f * 0.7) / (d + 1), 1, 3.4));
    c.globalAlpha = 1;
  }
}
// A line on the roof shows where its edge is.
function roofLine({ c, cam, face }, { b, d, y, above }) {
  if (!above || d >= 300 || b.cut) return;
  const { x0, x1, z0, z1 } = b,
    m = 2;
  c.globalAlpha = clamp((300 - d) / 100);
  face(
    [
      cam(x0 + m, y, z0 + m),
      cam(x1 - m, y, z0 + m),
      cam(x1 - m, y, z1 - m),
      cam(x0 + m, y, z1 - m),
    ],
    null,
    '#83d5d9',
    1.2,
  );
  c.globalAlpha = 1;
}
/** The look of a tower, for `solidBox`. */
export const towerLook = {
  shades: shades('#0c1e30', '#102b3c', '#163147', '#619ba6'),
  windows: true,
  top: roofLine,
};

// Draws one side. `hidden` tells which edges continue in the next piece. It has the order of the
// points.
function panel({ c, face, segment, stroke }, quad, { fill, edge, lw }, hidden) {
  if (!face(quad, fill, hidden ? fill : edge, lw)) return false;
  if (!hidden) return true;
  c.beginPath();
  for (let i = 0; i < 4; i++) if (!hidden[i]) segment(quad[i], quad[(i + 1) % 4]);
  stroke(edge, lw);
  return true;
}
function wallDetails(view, wall, look) {
  if (look.windows) {
    windows(view, wall);
    return;
  }
  const { c, quality } = view,
    limit = quality === 'eco' ? 240 : 420;
  if (wall.d > limit) return;
  c.globalAlpha = clamp((limit - wall.d) / 120);
  look.wall?.(view, wall);
  c.globalAlpha = 1;
}
// Draws the wall between two corners, each x and z. `start` and `end` are the sides at its ends.
function drawWall(view, box, [ax, az, bx, bz], { start, end, along, fill }) {
  const { b, d, tone, lw, upright, look } = box,
    { base, height, cut } = b,
    [ox, oy, oz] = view.cam(ax, 0, az),
    [ex, ey, ez] = view.rot(bx - ax, 0, bz - az);
  const at = (u, y) => [
    ox + ex * u + upright[0] * y,
    oy + ey * u + upright[1] * y,
    oz + ez * u + upright[2] * y,
  ];
  const quad = [at(0, base), at(1, base), at(1, height), at(0, height)],
    hidden = cut && [cut.base, cut[end], cut.height, cut[start]];
  if (!panel(view, quad, { fill, edge: tone.edge, lw }, hidden)) return;
  wallDetails(view, { b, d, at, along, span: Math.abs(bx - ax + bz - az) }, look);
}
// The walls that the pilot can see. A wall at a cut is inside the box, so nobody sees it.
function drawWalls(view, box, longX) {
  const { eye } = view,
    { x0, x1, z0, z1, cut } = box.b,
    across = { along: !longX, fill: box.tone.side },
    length = { along: longX, fill: box.tone.front };
  const wall = (side, corners, look) => {
    if (!cut?.[side]) drawWall(view, box, corners, look);
  };
  if (eye.x < x0) wall('x0', [x0, z1, x0, z0], { ...across, start: 'z1', end: 'z0' });
  if (eye.x > x1) wall('x1', [x1, z0, x1, z1], { ...across, start: 'z0', end: 'z1' });
  if (eye.z < z0) wall('z0', [x0, z0, x1, z0], { ...length, start: 'x0', end: 'x1' });
  if (eye.z > z1) wall('z1', [x1, z1, x0, z1], { ...length, start: 'x1', end: 'x0' });
}
/**
 * Draws the box `b` at the distance `d`. `look` has these fields:
 * - `shades` has the colors, from `shades` in `paint.mjs`.
 * - `windows` shows windows on the walls.
 * - `wall(view, wall)` draws other details. The wall has the box `b`, its distance `d`, `span`
 *   and `at(u, y)`, which gives a point. `along` is true for the two longer walls.
 * - `top(view, top)` draws on the roof, or below the box. `y` is the height, `above` is true for
 *   the roof and `longX` is true for a box that is longer along x.
 */
export function solidBox(view, b, d, look) {
  const { x0, x1, z0, z1, base, height, cut } = b,
    { eye, cam, rot, f } = view,
    tone = look.shades[hazeStep(d)],
    longX = x1 - x0 > z1 - z0,
    lw = clamp((f * 0.2) / (d + 1), 0.6, 1.3);
  drawWalls(view, { b, d, tone, lw, look, upright: rot(0, 1, 0) }, longX);
  const above = eye.y > height && !cut?.height;
  if (!above && !(eye.y < base && !cut?.base)) return;
  const y = above ? height : base;
  panel(
    view,
    [cam(x0, y, z0), cam(x1, y, z0), cam(x1, y, z1), cam(x0, y, z1)],
    { fill: tone.top, edge: tone.edge, lw },
    cut && [cut.z0, cut.x1, cut.z1, cut.x0],
  );
  look.top?.(view, { b, d, y, above, longX });
}
/** A light that warns of a high object. `d` is its distance. */
export function warningLight({ f, cam, scale, glow, disk }, [x, y, z], color, d) {
  const p = cam(x, y, z);
  if (p[2] < 0.1) return;
  glow(p, clamp((f * 5) / (d + 1), 4, 40), color);
  disk(...scale(p), clamp((f * 0.5) / (d + 1), 0.9, 3), color);
}
