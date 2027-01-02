import { canyonBridges, canyonHalf, middle, square } from './ground.mjs';
import { cableRadius, railX } from './place.mjs';

// Extends a pattern along x or z without a remainder at the end.
function pieces(from, to, length, add) {
  for (let a = from; a < to; a += length) add(a, Math.min(to, a + length));
}
const tall = { z: -110, base: 40, top: 43 };
// The cables between a pylon and the deck on one side.
function stays(x, way, plane) {
  const reach = way * (x < 0 ? 1 : -1) > 0 ? 5 : 4;
  const cables = [];
  for (let i = 1; i <= reach; i++)
    cables.push([
      [x + way * 2.5, 76 + 8 * i, plane],
      [x + way * (2.5 + 19 * i), tall.top, plane],
    ]);
  const end = x + way * (2.5 + 19 * reach);
  return {
    kind: 'cables',
    cables,
    x0: Math.min(x + way * 2.5, end),
    x1: Math.max(x + way * 2.5, end),
    z0: plane - cableRadius,
    z1: plane + cableRadius,
    base: tall.top,
    height: 76 + 8 * reach + cableRadius,
  };
}
// The cable bridge: its stays meet the deck every 20 units.
export function cableBridge({ solids, box }) {
  box('block', [-196, -176, tall.z - 13, tall.z + 13, 0, 54]);
  pieces(-176, 600, 48, (a, b) =>
    box('deck', [a, b, tall.z - 9, tall.z + 9, tall.base, tall.top], 0),
  );
  for (const x of [330, 402, 474, 546])
    box('pier', [x - 3, x + 3, tall.z - 6, tall.z + 6, 0, tall.base]);
  for (const x of [-60, 140]) {
    for (const side of [-1, 1]) {
      const z = tall.z + side * 12.5;
      box('pylon', [x - 2.5, x + 2.5, z - 2.5, z + 2.5, 0, 122]);
      for (const way of [-1, 1]) {
        solids.push({ ...stays(x, way, tall.z + side * 9.6), id: solids.length });
      }
    }
    box('beam', [x - 2.5, x + 2.5, tall.z - 10, tall.z + 10, 36, tall.base]);
    box('beam', [x - 2, x + 2, tall.z - 10, tall.z + 10, 100, 105]);
  }
}

// The double bridge: two decks with open air between them.
export function doubleBridge({ box }) {
  const double = { z: 170, low: 32, high: 54 };
  box('block', [-196, -176, double.z - 11, double.z + 11, 0, 64]);
  pieces(-176, 600, 48, (a, b) => {
    box('truss', [a, b, double.z - 7, double.z + 7, double.low, double.low + 4], 1);
    box('truss', [a, b, double.z - 7, double.z + 7, double.high, double.high + 4], 1);
  });
  for (const x of [-128, -44, 44, 128, 212, 330, 402, 474, 546])
    for (const side of [-1, 1]) {
      const z = double.z + side * 4.5;
      box('pier', [x - 2.5, x + 2.5, z - 2.5, z + 2.5, 0, double.low]);
      box('pier', [x - 2, x + 2, z - 2, z + 2, double.low + 4, double.high]);
    }
}

// The bridges from rim to rim over the canyon.
export function canyonCrossings({ box }) {
  for (const bridge of canyonBridges) {
    const { z0, z1, base } = bridge,
      center = middle(bridge),
      west = Math.ceil((center - canyonHalf) / square - 1) * square,
      east = Math.floor((center + canyonHalf) / square + 1) * square;
    box('truss', [west - square, east + square, z0 + 3, z1 - 3, base, base + 4]);
  }
}

// The raised track, with a train that stands still on it.
export function raisedTrack({ box }) {
  pieces(-600, 600, 40, (a, b) => {
    box('rail', [railX - 4, railX + 4, a, b, 17, 20], 0);
    box('pier', [railX - 2, railX + 2, a + 18, a + 22, 0, 17]);
  });
  for (let i = 0; i < 6; i++)
    box('train', [railX - 2.6, railX + 2.6, -44 + i * 24, -21.5 + i * 24, 20.4, 26], i);
}
