// Each row gives distance, altitude, then lateral offsets for Easy,
// Medium and Hard. The last four gates stand in the canyon.
// After the first gate, each early offset is more than half a gate wide.
// A drone that flies straight ahead misses these gates.
const windows = [
  [-616, 306, -9, -14, -17],
  [-548, 279, 14, 18, 21],
  [-482, 253, -14, -18, -22],
  [-415, 227, 13.75, 19, 22],
  [-351, 202, -13.75, -18, -21],
  [-284, 177, 13.75, 17, 20],
  [-220, 153, -13.75, -19, -22],
  [-153, 130, 13.75, 18, 21],
  [-88, 107, -14, -19, -22],
  [-24, 85, 12, 17, 21],
  [38, 56, -10, -18, -21],
  [78, 45, 4, 5, 6],
  [111, 34, -4, -5.5, -7],
  [143, 23, 5, 7, 8.5],
];
// The first and the last window are wider than the others, and the high ones are taller.
function halfWidth(i) {
  if (i === 0) return 16;
  return i === windows.length - 1 ? 15 : 13;
}
function halfHeight(y) {
  if (y > 85) return 20;
  return y > 46 ? 16 : 12;
}
export const gateRoutes = [0, 1, 2].map((tier) =>
  windows.map(([z, y, ...offsets], i) => ({
    x: offsets[tier],
    y,
    z,
    halfWidth: halfWidth(i) - 2 * tier,
    halfHeight: halfHeight(y) - 2 * tier,
  })),
);
// The canyon ends before the colony, so that the pilot can brake before Pad 07.
// z0 and z1 are rows of the terrain mesh. `feet` gives half the floor width for each level.
export const canyon = { z0: 32, z1: 144, feet: [18, 14.5, 11.5], wallRun: 8 };
// The flight path between two gates. The canyon turns with it.
export function gatePath(z, level) {
  const gates = gateRoutes[level - 1],
    n = gates.findIndex((g) => g.z >= z);
  if (n < 1) return gates.at(n);
  const a = gates[n - 1],
    b = gates[n],
    t = (z - a.z) / (b.z - a.z);
  return { x: a.x + (b.x - a.x) * 0.5 * (1 - Math.cos(Math.PI * t)), y: a.y + (b.y - a.y) * t };
}
// Tells a pilot between the canyon walls, or close before them, how to follow the next turn.
// It looks two seconds ahead.
// The result is empty outside the canyon. The position is in layout units, the velocity in m/s.
export function canyonTurn({ x, z, vx, vz, scale, level }) {
  const offset = Math.abs(x - gatePath(z, level).x);
  if (z < canyon.z0 - 32 || z > canyon.z1 || offset > canyon.feet[level - 1] + canyon.wallRun)
    return '';
  const drift = gatePath(z + (2 * vz) / scale, level).x - x - (2 * vx) / scale;
  return drift < 0 ? 'Bank left' : 'Bank right';
}
