import { layoutPoint } from './scale.mjs';
import { runs } from './boarding.mjs';
// The radar plane stays at a fixed height above the launch site as the terrain rises.
export const descentCeiling = 15;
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
export const gateRoutes = [0, 1, 2].map((tier) =>
  windows.map(([z, y, ...offsets], i) => ({
    x: offsets[tier],
    y,
    z,
    halfWidth: (i === 0 ? 16 : i === windows.length - 1 ? 15 : 13) - 2 * tier,
    halfHeight: (y > 85 ? 20 : y > 46 ? 16 : 12) - 2 * tier,
  })),
);
export const approachGates = gateRoutes[0];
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
// Row positions of the entrance, successive bend apices, and exit.
// A cosine join keeps the tangent continuous at every reversal.
export const passes = [
  {
    width: 12,
    wall: 14,
    rail: 7,
    gate: 12,
    points: [
      [14, 0],
      [60, -9],
      [106, 4],
      [146, -9],
      [205, 16],
      [240, 9],
      [292, 20],
      [347, -2],
      [395, 12],
      [451, -11],
      [488, -3],
      [533, -18],
      [589, 5],
      [634, -10],
      [692, 14],
      [731, 5],
      [774, 18],
      [833, -7],
      [880, 9],
      [930, -11],
      [975, 3],
      [1013, -8],
      [1063, 12],
      [1114, -6],
      [1168, 15],
    ],
  },
  {
    width: 7.6,
    wall: 10,
    rail: 4.7,
    gate: 8,
    points: [
      [12, 0],
      [60, -12],
      [118, 13],
      [171, -12],
      [218, 9],
      [265, -16],
      [324, 12],
      [374, -8],
      [428, 18],
      [481, -7],
      [530, 15],
      [571, -3],
      [628, 23],
      [681, -2],
      [729, 16],
      [782, -11],
      [840, 15],
      [891, -9],
      [936, 11],
      [984, -13],
      [1032, 8],
      [1086, -20],
      [1131, 1],
      [1184, -16],
      [1240, 11],
      [1293, -14],
      [1344, 12],
      [1390, -9],
      [1442, 19],
      [1503, -10],
      [1558, 16],
      [1612, -9],
      [1663, 14],
      [1712, -7],
    ],
  },
  {
    width: 5.2,
    wall: 7.5,
    rail: 3.3,
    gate: 5.5,
    points: [
      [8, 0],
      [47, -14],
      [94, 12],
      [135, -11],
      [183, 16],
      [225, -7],
      [269, 17],
      [314, -10],
      [350, 8],
      [390, -13],
      [438, 16],
      [481, -6],
      [532, 19],
      [579, -9],
      [620, 14],
      [663, -12],
      [708, 15],
      [752, -8],
      [792, 11],
      [837, -15],
      [884, 12],
      [927, -12],
      [970, 9],
      [1018, -19],
      [1062, 7],
      [1103, -15],
      [1148, 10],
      [1191, -13],
      [1235, 12],
      [1283, -17],
      [1325, 6],
      [1369, -21],
      [1418, 9],
      [1460, -12],
      [1506, 16],
      [1554, -10],
      [1592, 9],
      [1633, -14],
      [1681, 15],
      [1726, -9],
      [1769, 17],
      [1815, -11],
      [1856, 12],
      [1900, -15],
      [1946, 11],
      [1985, -9],
      [2033, 19],
      [2081, -10],
      [2128, 17],
    ],
  },
].map(({ points, gate, ...shape }, tier) => {
  const ceiling = tier === 0 ? 20 : 15;
  const [z, x] = points.at(-1);
  const exit = { x, z, y: ceiling / 2, halfWidth: gate, halfHeight: ceiling / 2 };
  const bends = points.slice(1, -1).map(([z, x]) => ({ x, z }));
  const markers = points.slice(0, -1).map(([start, x], i) => {
    const [end, target] = points[i + 1];
    return { z: start + 0.28 * (end - start), turn: Math.sign(target - x) };
  });
  return { ...shape, points, exit, ceiling, bends, markers };
});
export function passCenter(z, level = 1) {
  const { points, exit } = passes[level - 1];
  if (z <= points[0][0]) return points[0][1];
  for (let i = 1; i < points.length; i++) {
    const [end, b] = points[i];
    if (z > end) continue;
    const [start, a] = points[i - 1],
      t = (z - start) / (end - start);
    return a + (b - a) * 0.5 * (1 - Math.cos(Math.PI * t));
  }
  return exit.x;
}
// Gives the text for the next bend. The position is in layout units and the velocity in m/s.
export function bendCue({ x, z, scale, level, ...s }) {
  const { bends, markers, rail } = passes[level - 1];
  const vx = s.vx / scale,
    vz = s.vz / scale;
  // Target the flight path ahead of the nose, accounting for sideways drift.
  const look = Math.max(19, Math.min(24, vz * 1.65));
  const error = passCenter(z + look, level) - x - vx * 1.65;
  const turn = Math.abs(error) > rail * 0.52 ? Math.sign(error) : 0;
  // A bank against the next arrows only corrects drift. The green lights show that better.
  const arrows = markers.find((marker) => marker.z > z);
  const agrees = !arrows || arrows.turn === turn;
  const tip = turn && agrees ? (turn < 0 ? 'Bank left' : 'Bank right') : 'Follow green lights';
  const next = bends.findIndex((bend) => bend.z > z);
  return next === -1 ? tip : 'Bend ' + (next + 1) + '/' + bends.length + ' · ' + tip;
}
export const defences = {
  valley: {},
  descent: { ceiling: descentCeiling },
  carrier: { singleShot: true },
};
export const lockDelay = 1.35,
  shotLead = 0.34;
const cadence = [2.1, 1.8, 2.4],
  damage = 25;

export function newDefence(course, level = 1) {
  if (!defences[course]) return null;
  // Allow a pilot on Easy to recover at the next window after one hit.
  const gates =
    course === 'carrier'
      ? runs[level - 1].gates
      : course === 'descent'
        ? gateRoutes[level - 1]
        : null;
  const intervalScale = gates ? [3.25, 1.8, 1][level - 1] : 1;
  const exit = gates ? null : passes[level - 1].exit;
  const ceiling = course === 'valley' ? passes[level - 1].ceiling : defences[course].ceiling;
  return {
    gates,
    exit,
    ceiling,
    intervalScale,
    hull: 100,
    exposed: false,
    countdown: lockDelay,
    hits: 0,
    lastHit: -Infinity,
    next: 0,
    cleared: 0,
    missed: false,
    lastGate: -Infinity,
  };
}

// Test the interpolated crossing, even if a fast ship crossed a whole plane
// between samples. These are guidance windows, not solid training hoops.
function inside(g, s, ox, oy, oz) {
  const t = (g.z - oz) / (s.z - oz);
  return (
    Math.abs(ox + (s.x - ox) * t - g.x) <= g.halfWidth &&
    Math.abs(oy + (s.y - oy) * t - g.y) <= g.halfHeight
  );
}
function hit(s, d) {
  d.hits++;
  d.lastHit = s.time;
  d.hull = Math.max(0, d.hull - damage);
  if (!d.hull) s.crash = 'Hull destroyed';
}
export function updateDefence(s, course, ox, oy, oz, dt) {
  const d = s.defence;
  if (!d) return;
  const pos = layoutPoint(s),
    k = s.scale ?? 1;
  ox /= k;
  oy /= k;
  oz /= k;
  const { singleShot } = defences[course],
    { ceiling, gates, exit } = d;
  if (gates) {
    while (d.next < gates.length && oz < gates[d.next].z && pos.z >= gates[d.next].z) {
      const gate = gates[d.next++];
      d.missed = !inside(gate, pos, ox, oy, oz);
      d.lastGate = s.time;
      if (!d.missed) d.cleared++;
      else if (singleShot) {
        hit(s, d);
        if (s.crash) return;
      }
    }
  }
  if (singleShot) return;
  d.exposed = pos.y > ceiling && (!gates || d.missed);
  if (!d.exposed) d.countdown = lockDelay;
  else {
    d.countdown -= dt;
    if (d.countdown <= 1e-8) {
      d.countdown += cadence[d.hits % cadence.length] * d.intervalScale;
      hit(s, d);
      if (s.crash) return;
    }
  }
  if (exit && oz < exit.z && pos.z >= exit.z) {
    if (inside(exit, pos, ox, oy, oz) && s.y > 0.14) s.complete = true;
    else s.crash = 'Missed exit';
  }
}
