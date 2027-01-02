import { harborSolids } from './missions/harbor/solids.mjs';
import { harborGround } from './missions/harbor/ground.mjs';
import { landscape } from './shared/terrain.mjs';
// A tree of level and upright cuts through a fixed scene. It gives the correct
// far-to-near order from every eye position, which a sort by distance cannot do
// for long bridges, tall towers and hills. The items must not overlap.
// An item has the bounds x0, x1, base, height, z0 and z1. A cut can divide a box.
const axes = [
  ['x0', 'x1'],
  ['base', 'height'],
  ['z0', 'z1'],
];
const divisible = (item) => !item.tile && !item.cables;
const ascending = (items, side) => Float64Array.from(items, (b) => b[side]).sort();
// Counts the items on each side of a cut. The cuts come in ascending order,
// so each count continues from the one before it.
function counter(items, lo, hi) {
  const starts = ascending(items, lo),
    ends = ascending(items, hi);
  let started = 0,
    ended = 0;
  return (at) => {
    while (ended < ends.length && ends[ended] <= at) ended++;
    while (started < starts.length && starts[started] < at) started++;
    return { below: ended, above: starts.length - started, divided: started - ended };
  };
}
// Prefers a cut that divides few boxes and leaves two halves of the same size.
function bestCut(items) {
  const whole = items.filter((b) => !divisible(b));
  let best = null;
  for (const [axis, [lo, hi]] of axes.entries()) {
    const count = counter(items, lo, hi),
      countWhole = counter(whole, lo, hi);
    let last;
    for (const at of Float64Array.from([
      ...items.map((b) => b[lo]),
      ...items.map((b) => b[hi]),
    ]).sort()) {
      if (at === last) continue;
      last = at;
      const { below, above, divided } = count(at);
      if (countWhole(at).divided || below + divided === 0 || above + divided === 0) continue;
      const cost = divided * 6 + Math.abs(below - above);
      if (below + above && (!best || cost < best.cost)) best = { axis, at, cost };
    }
  }
  return best;
}
export function orderTree(items) {
  const node = {};
  for (const [lo, hi] of axes) {
    node[lo] = Math.min(...items.map((b) => b[lo]));
    node[hi] = Math.max(...items.map((b) => b[hi]));
  }
  if (items.length === 1) return Object.assign(node, { item: items[0] });
  const cut = bestCut(items);
  if (!cut) throw Error('Overlapping scenery: ' + items.map((b) => b.kind).join(', '));
  const { axis, at } = cut,
    [lo, hi] = axes[axis],
    below = [],
    above = [];
  for (const b of items) {
    if (b[hi] <= at) below.push(b);
    else if (b[lo] >= at) above.push(b);
    else {
      // `cut` lists the sides that continue in the next piece, so nobody sees them.
      below.push({ ...b, [hi]: at, cut: { ...b.cut, [hi]: true } });
      above.push({ ...b, [lo]: at, cut: { ...b.cut, [lo]: true } });
    }
  }
  return Object.assign(node, { axis, at, below: orderTree(below), above: orderTree(above) });
}
// True when a box stops the view from the eye to a point before the point itself.
function stopsView(box, eye, x, y, z) {
  let enter = 0,
    leave = 1;
  for (let axis = 0; axis < 3; axis++) {
    const from = axis === 0 ? eye.x : axis === 1 ? eye.y : eye.z,
      way = (axis === 0 ? x : axis === 1 ? y : z) - from,
      lo = box[axes[axis][0]],
      hi = box[axes[axis][1]];
    if (way === 0) {
      if (from <= lo || from >= hi) return false;
      continue;
    }
    const a = (lo - from) / way,
      b = (hi - from) / way;
    enter = Math.max(enter, Math.min(a, b));
    leave = Math.min(leave, Math.max(a, b));
    if (enter >= leave) return false;
  }
  return enter < 1 - 1e-6;
}
// The space behind a box is convex. So if all corners of an item are in it,
// the box hides the complete item.
export function hides(box, eye, item) {
  for (let i = 0; i < 8; i++)
    if (
      !stopsView(
        box,
        eye,
        i & 1 ? item.x1 : item.x0,
        i & 2 ? item.height : item.base,
        i & 4 ? item.z1 : item.z0,
      )
    )
      return false;
  return true;
}
// Visits the items from far to near. `visible` can reject a whole branch by its bounds.
export function farToNear(node, eye, visible, visit) {
  if (!visible(node)) return;
  if (node.item) {
    visit(node.item);
    return;
  }
  const side = node.axis === 0 ? eye.x : node.axis === 1 ? eye.y : eye.z;
  const first = side < node.at ? node.above : node.below;
  farToNear(first, eye, visible, visit);
  farToNear(first === node.above ? node.below : node.above, eye, visible, visit);
}
// Each square of the hills is one item. It reaches a little below its lowest
// corner, so a level square also has a thickness.
export function harborHills() {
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
let harborTree = null;
export function harborScene() {
  harborTree ??= orderTree([...harborSolids, ...harborHills()]);
  return harborTree;
}
