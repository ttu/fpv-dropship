// Draws the parts of a ship. They are boxes, and the rules test the same boxes.
import { clamp } from '../../shared/numbers.mjs';
import { farToNear } from '../../shared/drawing/order.mjs';
import { amber, blue, ice, red } from '../../shared/drawing/paint.mjs';

// The colors of each kind of part: side, front, top, edge and light.
const styles = {
  hull: ['#0c2433', '#0f2b3c', '#16384b', '#5f98ab', blue],
  plate: ['#0f2c3e', '#143447', '#1a4054', '#92dfef', ice],
  tower: ['#173647', '#1d4154', '#26526a', '#92dfef', ice],
  engine: ['#10283c', '#16344c', '#1d4463', '#6fb4ff', blue],
  enemy: ['#2b1a22', '#341f29', '#432a36', '#e08b84', red],
  wreck: ['#2a2322', '#352b27', '#40342d', '#b98a63', amber],
};
// Thin lines across a side. They show the speed of the drone.
function ribs({ c, segment, stroke }, { z0, z1 }, { away, edge, lw }, [start, end]) {
  if (away > 90) return;
  c.beginPath();
  for (let z = Math.ceil(z0 / 6) * 6; z < z1; z += 6) segment(start(z), end(z));
  stroke(edge + '70', lw);
}
function exhaust({ f, w, glow }, { x0, x1, base, height, z1, kind }, { at }) {
  if (kind !== 'engine') return;
  const p = at((x0 + x1) / 2, (base + height) / 2, z1);
  glow(p, clamp((f * 18) / p[2], 4, w), blue);
}
function ends({ face }, { x0, x1, base, height, z0, z1 }, { from, at, front, edge, lw }) {
  for (const z of [z0, z1])
    if (z === z0 ? from.z < z0 : from.z > z1)
      face(
        [at(x0, base, z), at(x1, base, z), at(x1, height, z), at(x0, height, z)],
        front,
        edge,
        lw,
      );
}
function sides(view, part, look) {
  const { face, line } = view,
    { x0, x1, base, height, z0, z1, kind } = part,
    { from, at, side, edge, light, lw } = look,
    lights = kind === 'engine' || kind === 'tower' ? [0.25, 0.5, 0.75] : [0.5];
  for (const x of [x0, x1]) {
    if (x === x0 ? from.x >= x0 : from.x <= x1) continue;
    face([at(x, base, z0), at(x, base, z1), at(x, height, z1), at(x, height, z0)], side, edge, lw);
    ribs(view, part, look, [(z) => at(x, base, z), (z) => at(x, height, z)]);
    for (const t of lights) {
      const y = base + t * (height - base);
      line(at(x, y, z0), at(x, y, z1), light, 1.6 * lw);
    }
  }
}
function topAndBottom(view, part, look) {
  const { x0, x1, base, height, z0, z1 } = part,
    { from, at, top, edge, lw } = look;
  for (const y of [base, height]) {
    if (y === base ? from.y >= base : from.y <= height) continue;
    view.face([at(x0, y, z0), at(x1, y, z0), at(x1, y, z1), at(x0, y, z1)], top, edge, lw);
    ribs(view, part, look, [(z) => at(x0, y, z), (z) => at(x1, y, z)]);
  }
}
function shipPart(view, part, { from, at }) {
  const { x0, x1, z0, z1, kind } = part,
    [side, front, top, edge, light] = styles[kind],
    away = Math.max(z0 - from.z, from.z - z1, x0 - from.x, from.x - x1, 0),
    lw = clamp((view.f * 0.2) / (away + 1), 0.7, 1.6),
    look = { from, at, side, front, top, edge, light, away, lw };
  // From ahead, the engine hides the middle of its exhaust.
  if (from.z <= z1) exhaust(view, part, look);
  ends(view, part, look);
  if (from.z > z1) exhaust(view, part, look);
  sides(view, part, look);
  topAndBottom(view, part, look);
}
const all = () => true;
/**
 * Draws the parts of a ship from far to near. `order` is their tree from `orderTree`. `from` is the
 * pilot in the frame of the ship, and `at` gives the point of the view for a place on the ship.
 */
export function shipParts(view, order, frame, isVisible = all) {
  farToNear(order, frame.from, isVisible, (part) => shipPart(view, part, frame));
}
