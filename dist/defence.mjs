import { layoutPoint } from './scale.mjs';
import { runs } from './boarding.mjs';
import { descentCeiling } from './missions/descent/limits.mjs';
import { limits as valleyLimits } from './missions/valley/limits.mjs';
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
  const { ceiling } = valleyLimits[tier];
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
// Gives the text for the next bend. The position is in layout units and the velocity in m/s.
export function bendCue({ x, z, scale, level, ...s }) {
  const { bends, markers, rail, shortcut } = passes[level - 1];
  const vx = s.vx / scale,
    vz = s.vz / scale;
  // The two ways are still one open area in the first fifth of the fork.
  const split = shortcut.z0 + 0.2 * (shortcut.z1 - shortcut.z0);
  if (z > shortcut.z0 - 45 && z < split) return 'Fork · Left is shorter';
  const short = nearShortcut(x, z, level);
  // Target the flight path ahead of the nose, accounting for sideways drift.
  const look = Math.max(19, Math.min(24, vz * 1.65));
  const error = wayCenter(z + look, level, short) - x - vx * 1.65;
  const turn = Math.abs(error) > rail * 0.52 ? Math.sign(error) : 0;
  // A bank against the next arrows only corrects drift. The green lights show that better.
  const arrows = markers.find((marker) => marker.z > z);
  const agrees = short || !arrows || arrows.turn === turn;
  const tip = turn && agrees ? (turn < 0 ? 'Bank left' : 'Bank right') : 'Follow green lights';
  if (short) return 'Shortcut · ' + tip;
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
