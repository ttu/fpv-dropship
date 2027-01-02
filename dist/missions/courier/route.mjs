import { chases, flightHeight, lead } from './chases.mjs';
import { addBuildings } from './buildings.mjs';
import { addPoint, blockEnd, leg, straight } from './street.mjs';

const opening = 55,
  tail = 240,
  railLength = 144,
  railOffset = 9;

// Brake in time for each slow part, and accelerate only after it.
function addTimes(points, { accelerate, brake }) {
  const gap = (i) => points[i + 1].length - points[i].length;
  for (let i = points.length - 2; i >= 0; i--)
    points[i].speed = Math.min(
      points[i].speed,
      Math.sqrt(points[i + 1].speed ** 2 + 2 * brake * gap(i)),
    );
  points[0].time = 0;
  for (let i = 0; i < points.length - 1; i++) {
    const a = points[i],
      b = points[i + 1];
    b.speed = Math.min(b.speed, Math.sqrt(a.speed ** 2 + 2 * accelerate * gap(i)));
    b.time = a.time + (2 * gap(i)) / (a.speed + b.speed);
  }
}

function bend(city, pace = city.run.speed, height) {
  const { span, swing } = city.run,
    i = city.bends++,
    y = height ?? flightHeight + city.level * 1.35 * Math.sin(1.7 * i + 1),
    x = (i % 2 ? -1 : 1) * swing * (0.9 + 0.13 * Math.cos(i * 2.35));
  leg(city, span * [0.8, 1, 0.92, 1.19, 0.95, 1.07][i % 6], { x, y }, { pace });
}
// A bridge or a low roof fills the street for one block.
function cross(city, height, pace, cover) {
  const { slope, block } = city.run;
  leg(city, slope, { x: city.points.at(-1).x, y: height }, { pace });
  straight(city, blockEnd(city), { pace });
  city.covers.set(city.points.at(-1).z / block, cover);
  straight(city, block, { pace });
}
function rail(city) {
  const base = city.run.rail,
    height = base + 3;
  bend(city, city.run.speed, height + 3);
  const from = city.points.at(-1),
    x = from.x - Math.sign(from.x) * railOffset;
  straight(city, railLength, { pace: city.run.fast });
  for (let z = from.z; z <= from.z + railLength; z++) city.clear({ x, z }, 7);
  const box = (kind, half, [z0, z1], [base, height]) =>
    city.solids.push({ kind, id: 1, x0: x - half, x1: x + half, z0, z1, base, height });
  // Short pieces sort by distance. The track starts and ends in a building.
  for (let z = from.z + 12; z < from.z + railLength - 12; z += 30) {
    box('rail', 3, [z, z + 30], [base, height]);
    box('pier', 2.4, [z + 13.5, z + 16.5], [0, base]);
  }
  for (const z of [from.z, from.z + railLength - 12])
    box('tower', 4.5, [z, z + 12], [0, height + 14]);
}
function circle(city) {
  const { orbit: radius, slow, clearance, block } = city.run;
  bend(city, slow);
  straight(city, radius + clearance + block, { pace: slow });
  const { x, y, z } = city.points.at(-1),
    side = -Math.sign(x),
    center = x + side * radius,
    count = Math.round(2 * Math.PI * radius);
  for (let j = 1; j <= count; j++) {
    const a = (2 * Math.PI * j) / count,
      point = { x: center - side * radius * Math.cos(a), y, z: z + radius * Math.sin(a) };
    addPoint(city, point, { pace: slow, reach: clearance });
  }
  const half = radius * 0.42;
  city.solids.push({
    kind: 'tower',
    id: 3,
    x0: center - half,
    x1: center + half,
    z0: z - half,
    z1: z + half,
    base: 0,
    height: 64,
  });
}
const moves = {
  bend: (city) => bend(city),
  dash: (city) => straight(city, city.run.span * 0.7, { pace: city.run.fast }),
  bridge(city) {
    const { low, speed, bridge } = city.run;
    cross(city, low, speed, { kind: 'bridge', base: bridge, height: bridge + 4 });
  },
  roof(city) {
    const { high, slow, roof } = city.run;
    cross(city, high, slow, { kind: 'roof', base: 0, height: roof });
  },
  alley(city) {
    const { slow, block, speed, alley } = city.run;
    bend(city, slow);
    straight(city, 3 * block, { pace: speed, room: alley });
  },
  rail,
  circle,
};
// `edges` has the two sides of the street at each block, and `covers` has what is above it.
function newCity(run, level) {
  const edges = new Map();
  // Keep the facades of each block at least `room` away from this place.
  // `reach` also clears the blocks in front and behind, where the route turns around.
  function clear({ x, z }, room, reach = 0) {
    const { block } = run;
    for (let i = Math.floor((z - reach) / block); i <= Math.floor((z + reach) / block); i++) {
      const [left, right] = edges.get(i) ?? [Infinity, -Infinity];
      edges.set(i, [Math.min(left, x - room), Math.max(right, x + room)]);
    }
  }
  return { run, level, points: [], solids: [], edges, covers: new Map(), bends: 0, clear };
}
function district(run, level) {
  const city = newCity(run, level),
    { points, solids } = city,
    { speed, fast, seconds } = run;
  addPoint(city, { x: 0, y: flightHeight, z: 0 }, { pace: speed });
  straight(city, opening, { pace: speed });
  for (const move of run.moves) moves[move](city);
  while (points.at(-1).length < lead + fast * seconds + tail) bend(city);
  addTimes(points, run);
  addBuildings(city);
  // The opening has a constant speed, so the flight starts `lead` units along the route.
  return { points, solids, finish: points[pointAt(points, lead / speed + seconds)].z };
}
// The last point that the courier passes before this time.
function pointAt(points, time) {
  let lo = 0,
    hi = points.length - 1;
  while (hi - lo > 1) {
    const i = (lo + hi) >> 1;
    if (points[i].time <= time) lo = i;
    else hi = i;
  }
  return lo;
}
const districts = chases.map((run, i) => district(run, i + 1));
export const cityAt = (level) => districts[level - 1];

export function courierAt(time, level = 1) {
  const { points } = cityAt(level);
  const at = Math.max(0, Math.min(points.at(-1).time, lead / chases[level - 1].speed + time));
  const i = pointAt(points, at),
    a = points[i],
    b = points[i + 1],
    t = (at - a.time) / (b.time - a.time);
  const left = points[Math.max(0, i - 3)],
    right = points[Math.min(points.length - 1, i + 4)];
  const along = [right.x - left.x, right.z - left.z],
    heading = Math.atan2(...along),
    turn = Math.atan2(right.x - a.x, right.z - a.z) - Math.atan2(b.x - left.x, b.z - left.z);
  const speed = a.speed + (b.speed - a.speed) * t;
  return {
    x: a.x + (b.x - a.x) * t,
    y: a.y + (b.y - a.y) * t,
    z: a.z + (b.z - a.z) * t,
    speed,
    // The brake lights come on just before the courier slows down, so the player can react.
    braking: points[Math.min(points.length - 1, i + 8)].speed < a.speed - 1e-6,
    heading,
    climb: Math.atan2(right.y - left.y, Math.hypot(...along)),
    // The heading jumps by a full turn behind the circled tower. Keep the smaller angle.
    bank: Math.atan((Math.atan2(Math.sin(turn), Math.cos(turn)) * speed * speed) / 40),
  };
}
