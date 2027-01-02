// Half the width and height of the way past the big ships, for each level.
export const openings = [
  [12, 9],
  [8, 6.5],
  [5.2, 4.2],
];
// Each row is a solid part: kind, x0, x1, base, height, z0, z1. The offsets start at
// the center of the way. No two parts overlap, because the drawing order needs that.
// An engine is a little farther from the center than the wall before it, so a drone
// that slides along the wall does not hit the front of the engine.
export function sideShip(side, w, start, end) {
  return [
    ['hull', 3, 15, -11, 5, start, start + 10],
    ['plate', 0, 20, -14, 10, start + 10, end - 8],
    ['hull', 3, 16, -22, -14, start + 14, end - 12],
    ['tower', 4, 12, 10, 25, start + 20, end - 12],
    ['engine', 2, 11, -10, 6, end - 8, end],
  ].map(([kind, near, far, ...rest]) => {
    const [a, b] = [side * (w + near), side * (w + far)];
    return [kind, Math.min(a, b), Math.max(a, b), ...rest];
  });
}
export function trenchShip(w, h, start, end) {
  const stern = end - 18;
  return [
    ['hull', -w - 7, w + 7, -h - 8, -h - 2, start, start + 12],
    ['hull', -w - 11, w + 11, -h - 10, -h, start + 12, stern],
    ['plate', -w - 11, -w, -h, h, start + 16, stern],
    ['plate', w, w + 11, -h, h, start + 16, stern],
    ['hull', -w - 9, -w - 3, h, h + 3, start + 22, start + 34],
    ['tower', w + 3, w + 10, h, h + 12, stern - 24, stern - 6],
    ['engine', -w - 10, -w - 0.5, -h - 3, h + 4, stern, end],
    ['engine', w + 0.5, w + 10, -h - 3, h + 4, stern, end],
  ];
}
export function wreck(w, h, start, end) {
  const middle = (start + end) / 2;
  return [
    ['wreck', -w - 5, w + 5, -h - 5, -h, start, end],
    ['wreck', -w - 4, -w, -h, h, start, end - 5],
    ['wreck', w, w + 4, -h, h, start + 5, end],
    ['wreck', -w - 5, w + 5, h, h + 4, start + 3, middle - 2],
    ['wreck', -w - 5, w + 5, h, h + 4, middle + 2, end],
    ['wreck', -w - 2, w - 2, h + 4, h + 9, start + 6, middle - 4],
    ['wreck', w + 9, w + 13, -h, -h + 5, start + 2, start + 9],
    ['wreck', -w - 14, -w - 9, h - 2, h + 3, middle, middle + 6],
  ];
}
export function passage(kind, x, y, rows) {
  const solids = rows.map(([kind, x0, x1, base, height, z0, z1]) => ({
    kind,
    x0: x + x0,
    x1: x + x1,
    base: y + base,
    height: y + height,
    z0,
    z1,
  }));
  const z0 = Math.min(...solids.map((b) => b.z0)),
    z1 = Math.max(...solids.map((b) => b.z1));
  return { type: 'passage', kind, x, y, z: (z0 + z1) / 2, z0, z1, solids };
}
