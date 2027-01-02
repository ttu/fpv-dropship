import { limits } from './limits.mjs';
import { openings, passage, sideShip, trenchShip, wreck } from './passages.mjs';
import { formation } from './traffic.mjs';

// A gate is x, y and the distance z from launch along the convoy axis. A gate
// with `true` is between or inside the big ships, so it has the size of the opening.
const routes = [
  {
    ...limits[0],
    gap: 26,
    width: 9,
    height: 6,
    end: 546,
    turns: [
      [16, 0, 92],
      [-15, 0, 202],
      [4, 0, 250, true],
      [4, 0, 375, true],
      [-15, 0, 422],
      [0, 0, 458, true],
    ],
    passages: ([w, h]) => [
      passage('ships', 4, 0, [...sideShip(1, w, 234, 352), ...sideShip(-1, w, 290, 385)]),
      passage('wreck', 0, 0, wreck(w, h, 458, 504)),
    ],
  },
  {
    ...limits[1],
    gap: 22,
    width: 7.5,
    height: 5,
    end: 640,
    turns: [
      [17, 0, 92],
      [-17, 6, 194],
      [17, -6, 296],
      [2, 4, 346, true],
      [2, 4, 418, true],
      [-10, 0, 462, true],
      [16, 0, 516],
      [0, 0, 552, true],
    ],
    passages: ([w, h]) => [
      passage('trench', 2, 4, trenchShip(w, h, 328, 418)),
      passage('ships', -10, 0, [...sideShip(1, w, 438, 476), ...sideShip(-1, w, 430, 488)]),
      passage('wreck', 0, 0, wreck(w, h, 552, 592)),
    ],
  },
  // Hard alternates switchbacks with two same-side vertical reversals.
  {
    ...limits[2],
    gap: 22,
    width: 4.2,
    height: 2.9,
    end: 786,
    turns: [
      [-20, 6, 92],
      [21, -12, 175],
      [-18, 14, 254],
      [-12, -15, 316],
      [24, 8, 388],
      [8, -4, 440, true],
      [8, -4, 502, true],
      [-12, 12, 558],
      [6, -10, 620, true],
      [-10, 5, 696],
      [1, -1, 728, true],
    ],
    passages: ([w, h]) => [
      passage('trench', 8, -4, trenchShip(w, h, 422, 502)),
      passage('ships', 6, -10, [...sideShip(1, w, 584, 656), ...sideShip(-1, w, 600, 640)]),
      passage('wreck', 1, -1, wreck(w, h, 728, 754)),
    ],
  },
];
// Half the width and height of a gate in the open, for each level.
const openGates = [
  [13, 10],
  [10.5, 8],
  [4.5, 3.4],
];
function cargo({ x, y, z }, i, gap) {
  const side = x + Math.sign(x) * (gap + 9);
  return { type: 'cargo', x: side, y: y + (i % 2 ? -26 : 19), z: z + 30, w: 14, h: 9, d: 12 };
}
export const runs = routes.map(({ passages, ...run }, tier) => {
  const objects = passages(openings[tier]),
    gates = [];
  for (const [i, [x, y, z, inside]] of run.turns.entries()) {
    const [halfWidth, halfHeight] = inside
      ? openings[tier].map((half) => half - 1)
      : openGates[tier];
    const gate = { x, y, z, halfWidth, halfHeight };
    gates.push(gate);
    objects.push(...formation(gate, tier, i));
    if (!gate.patrol && !inside) objects.push(cargo(gate, i, run.gap));
  }
  return { ...run, objects, gates };
});

// The flagship maintains a steady diagonal course through the final run.
export function wayfarer(t, level = 1) {
  const [arrival, duration, vx, vy] = [
    [58, 115, 0.32, -0.12],
    [70, 100, -0.54, 0.18],
    [54, 60, 1.15, -0.52],
  ][level - 1];
  const elapsed = Math.min(duration, t) - arrival;
  return {
    x: vx * elapsed,
    y: vy * elapsed,
    z: runs[level - 1].end,
    vx: t < duration ? vx : 0,
    vy: t < duration ? vy : 0,
    vz: 0,
  };
}
