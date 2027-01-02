import { limits } from './limits.mjs';
// The route of mission 2. Each row gives the distance after the previous row, the lateral
// position, half the floor width, the floor height and, for some rows, an obstacle (rocks.mjs).
// A cosine join keeps the tangent continuous at every reversal.
// The floor has natural rises where its height is near 0. At other heights, it is more even.
// `width` and `wall` describe the narrowest place. At the row `fork`, the route swings to the right
// for two rows, and a shortcut goes straight ahead.
export const passes = [
  {
    width: 9,
    wall: 9,
    rail: 7,
    gate: 12,
    rows: [
      // A wide entrance, then narrow walls.
      [14, 0, 20, 0],
      [56, -10, 24, 0],
      [52, 8, 20, 0],
      [48, -9, 9.5, 0],
      [50, 9, 9, 0],
      [50, -7, 9.5, 0],
      // Rock pillars.
      [46, 10, 24, 0, 'pillar'],
      [48, -11, 24, 0, 'pillar'],
      [48, 10, 24, 0, 'pillar'],
      // The drop under a rock roof, and the climb to the radar grid.
      [40, 0, 16, -3],
      [48, 0, 15, -24],
      [14, 0, 15, -24, 'roof'],
      [14, 0, 15, -24],
      [64, 0, 16, 11],
      [18, 0, 16, 11],
      // A rock step with a slope behind it, a split rock, then the fork.
      [42, -9, 18, -4],
      [10, -9, 18, 8],
      [48, 9, 18, -4, 'split'],
      [44, 0, 20, -3, 'fork'],
      [90, 60, 15, 0],
      [90, 0, 22, 0],
      // An open bowl, then a long straight with bridges.
      [54, 8, 34, 0],
      [60, -6, 34, 0],
      [50, 0, 14, -5],
      [50, 0, 14, -5, 'bridge'],
      [60, 0, 14, -5, 'bridge'],
      [60, 0, 14, 0],
    ],
  },
  {
    width: 7.6,
    wall: 9,
    rail: 4.7,
    gate: 8,
    rows: [
      [12, 0, 15, 0],
      [48, -12, 18, 0],
      [54, 12, 15, 0],
      [50, -11, 7.6, 0],
      [46, 9, 7.6, 0],
      [46, -13, 7.6, 0],
      [50, 8, 7.6, 0],
      [46, -9, 18, 0, 'pillar'],
      [46, 11, 18, 0, 'pillar'],
      [46, -9, 18, 0, 'pillar'],
      [46, 10, 18, 0, 'pillar'],
      [40, 0, 12, -3],
      [46, 0, 12, -26],
      [14, 0, 12, -26, 'roof'],
      [14, 0, 12, -26],
      [70, 0, 12, 7.5],
      [18, 0, 12, 7.5],
      [44, -9, 15, -5],
      [10, -9, 15, 4],
      [46, 8, 15, -5, 'fallen'],
      [46, -9, 15, -5, 'split'],
      [44, 0, 16, -3, 'fork'],
      [78, 56, 12, 0],
      [78, 0, 18, 0],
      // Tight switchbacks.
      [42, 13, 9, 0],
      [42, -13, 9, 0],
      [42, 13, 9, 0],
      [42, -12, 9, 0],
      [52, 8, 30, 0],
      [60, -6, 30, 0],
      [46, 0, 11, -6],
      [44, 0, 11, -6, 'bridge'],
      [44, 0, 11, -6, 'lowPipe'],
      [44, 0, 11, -6, 'bridge'],
      [46, 0, 11, 0],
    ],
  },
  {
    width: 5.2,
    wall: 7.5,
    rail: 3.3,
    gate: 5.5,
    rows: [
      [8, 0, 13, 0],
      [40, -13, 15, 0],
      [44, 12, 13, 0],
      [42, -12, 5.2, 0],
      [44, 13, 5.2, 0],
      [44, -10, 5.2, 0],
      [42, 14, 5.2, 0],
      [44, -12, 5.2, 0],
      [42, 11, 16, 0, 'pillar'],
      [42, -12, 16, 0, 'pillar'],
      [42, 12, 16, 0, 'pillar'],
      [42, -11, 16, 0, 'pillar'],
      [42, 12, 16, 0, 'pillar'],
      [38, 0, 10, -3],
      [44, 0, 10, -30],
      [12, 0, 10, -30, 'roof'],
      [12, 0, 10, -30],
      [70, 0, 10, 8],
      [16, 0, 10, 8],
      [46, -10, 14, -6],
      [10, -10, 14, 4],
      [42, 9, 14, -6, 'fallen'],
      [42, -10, 14, -6, 'split'],
      [32, 10, 14, -6],
      [10, 10, 14, 4],
      [42, -9, 14, -6, 'split'],
      [40, 0, 14, -3, 'fork'],
      [66, 54, 9, 0],
      [66, 0, 16, 0],
      [38, 16, 6.5, 0],
      [38, -15, 6.5, 0],
      [38, 16, 6.5, 0],
      [38, -16, 6.5, 0],
      [38, 15, 6.5, 0],
      [48, -10, 28, 0],
      [52, 9, 28, 0, 'pillar'],
      [44, 0, 9, -6],
      [42, 0, 9, -6, 'bridge'],
      [42, 0, 9, -6, 'lowPipe'],
      [42, 0, 9, -6, 'pipe'],
      [42, 0, 9, -6, 'lowPipe'],
      [42, 0, 9, -6, 'bridge'],
      [46, 0, 9, 0],
    ],
  },
].map(({ rows, gate, ...shape }, tier) => {
  const { ceiling } = limits[tier];
  let end = 0;
  const points = rows.map(([after, x, width, floor, obstacle]) => {
    end += after;
    return { z: end, x, width, floor, obstacle };
  });
  const { x, z } = points.at(-1);
  const exit = { x, z, y: ceiling / 2, halfWidth: gate, halfHeight: ceiling / 2 };
  const bends = [],
    markers = [];
  points.slice(1).forEach((to, i) => {
    const from = points[i],
      turn = Math.sign(to.x - from.x);
    if (!turn) return;
    if (markers.length && markers.at(-1).turn !== turn) bends.push({ x: from.x, z: from.z });
    markers.push({ z: from.z + 0.28 * (to.z - from.z), turn });
  });
  const fork = points.findIndex(({ obstacle }) => obstacle === 'fork'),
    { x: straight, z: z0 } = points[fork];
  const shortcut = { x: straight, z0, z1: points[fork + 2].z, width: shape.width };
  return { ...shape, points, exit, ceiling, bends, markers, shortcut };
});
// The center, half the floor width and the floor height of the route.
export function passShape(z, level = 1) {
  const { points } = passes[level - 1],
    next = points.findIndex((point) => point.z >= z);
  if (next < 1) return points.at(next);
  const a = points[next - 1],
    b = points[next],
    part = 0.5 * (1 - Math.cos((Math.PI * (z - a.z)) / (b.z - a.z))),
    join = (key) => a[key] + (b[key] - a[key]) * part;
  return { x: join('x'), width: join('width'), floor: join('floor') };
}
export const passCenter = (z, level = 1) => passShape(z, level).x;
// The center of the shortcut or of the long way. Both are the same outside the fork.
export function wayCenter(z, level, short) {
  const { x, z0, z1 } = passes[level - 1].shortcut;
  return short && z > z0 && z < z1 ? x : passCenter(z, level);
}
// True if the shortcut is the nearer way.
export function nearShortcut(x, z, level) {
  const { shortcut } = passes[level - 1];
  return z > shortcut.z0 && z < shortcut.z1 && x < (shortcut.x + passCenter(z, level)) / 2;
}
