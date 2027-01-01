import { boxFace, resolveContact } from './contact.mjs';
import { layoutPoint, radius } from './scale.mjs';
// Route speeds are in layout units per second, and accelerations in units per second squared.
export const lead = 20,
  flightHeight = 13;
// The courier flies at `slow` in sharp turns and climbs, and at `fast` on long straight parts.
// A dive or a climb takes the distance `slope`. `low` and `high` are the heights under a bridge
// and over a roof.
export const chases = [
  {
    speed: 9.5,
    slow: 8.5,
    fast: 11,
    accelerate: 1.5,
    brake: 1.5,
    seconds: 75,
    range: 65,
    grace: 6,
    span: 112,
    swing: 29,
    clearance: 27,
    block: 24,
    alley: 15,
    slope: 45,
    low: 9,
    bridge: 15,
    roof: 10,
    high: 17,
    moves: ['bend', 'bridge', 'bend', 'alley', 'roof', 'dash', 'bend'],
  },
  {
    speed: 12.5,
    slow: 10,
    fast: 16,
    accelerate: 4,
    brake: 5,
    seconds: 85,
    range: 48,
    grace: 4,
    span: 77,
    swing: 25,
    clearance: 16,
    block: 18,
    alley: 8,
    slope: 45,
    low: 7,
    bridge: 12.5,
    roof: 16,
    high: 23,
    rail: 15,
    orbit: 20,
    moves: [...['bend', 'bridge', 'roof', 'circle', 'rail', 'alley', 'bend', 'dash', 'bend']],
  },
  {
    speed: 15.5,
    slow: 11.5,
    fast: 21,
    accelerate: 7,
    brake: 10,
    seconds: 95,
    range: 35,
    grace: 3,
    span: 52,
    swing: 21,
    clearance: 9,
    block: 13,
    alley: 5,
    slope: 60,
    low: 5.5,
    bridge: 10.5,
    roof: 28,
    high: 35,
    rail: 19,
    orbit: 20,
    moves: [
      ...['bend', 'dash', 'bend', 'bridge', 'roof', 'bend', 'alley', 'circle', 'bend', 'rail'],
      ...['alley', 'bend', 'dash', 'bend', 'bridge', 'roof', 'bend', 'dash'],
    ],
  },
];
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

function district(run, level) {
  const { span, swing, clearance, block, speed, slow, fast, seconds } = run;
  const points = [],
    solids = [],
    edges = new Map(),
    covers = new Map();
  // Keep the facades of each block at least `room` away from this place.
  // `reach` also clears the blocks in front and behind, where the route turns around.
  function clear(x, z, room, reach = 0) {
    for (let i = Math.floor((z - reach) / block); i <= Math.floor((z + reach) / block); i++) {
      const [left, right] = edges.get(i) ?? [Infinity, -Infinity];
      edges.set(i, [Math.min(left, x - room), Math.max(right, x + room)]);
    }
  }
  // Sample the route at intervals of about one unit. Measure arc length so the
  // courier keeps the same airspeed on diagonals and straightaways.
  function add(x, y, z, pace, room, reach) {
    const last = points.at(-1);
    const length = last ? last.length + Math.hypot(x - last.x, y - last.y, z - last.z) : 0;
    points.push({ x, y, z, length, speed: pace });
    clear(x, z, room, reach);
  }
  function leg(length, x, y, pace, room = clearance) {
    const from = points.at(-1),
      count = Math.round(length);
    for (let j = 1; j <= count; j++) {
      const t = (1 - Math.cos((Math.PI * j) / count)) * 0.5;
      add(from.x + (x - from.x) * t, from.y + (y - from.y) * t, from.z + j, pace, room);
    }
  }
  function straight(length, pace, room) {
    const { x, y } = points.at(-1);
    leg(length, x, y, pace, room);
  }
  // A bridge or a low roof fills the street for one block.
  function cross(height, pace, cover) {
    leg(run.slope, points.at(-1).x, height, pace);
    straight(block - (points.at(-1).z % block), pace);
    covers.set(points.at(-1).z / block, cover);
    straight(block, pace);
  }
  let bends = 0;
  function bend(pace = speed, y = flightHeight + level * 1.35 * Math.sin(1.7 * bends + 1)) {
    const i = bends++,
      x = (i % 2 ? -1 : 1) * swing * (0.9 + 0.13 * Math.cos(i * 2.35));
    leg(span * [0.8, 1, 0.92, 1.19, 0.95, 1.07][i % 6], x, y, pace);
  }
  const fly = {
    bend: () => bend(),
    dash: () => straight(span * 0.7, fast),
    bridge: () =>
      cross(run.low, speed, { kind: 'bridge', base: run.bridge, height: run.bridge + 4 }),
    roof: () => cross(run.high, slow, { kind: 'roof', base: 0, height: run.roof }),
    alley() {
      bend(slow);
      straight(3 * block, speed, run.alley);
    },
    rail() {
      const base = run.rail,
        height = base + 3;
      bend(speed, height + 3);
      const from = points.at(-1),
        x = from.x - Math.sign(from.x) * railOffset;
      straight(railLength, fast);
      for (let z = from.z; z <= from.z + railLength; z++) clear(x, z, 7);
      const box = (kind, half, z0, z1, base, height) =>
        solids.push({ kind, id: 1, x0: x - half, x1: x + half, z0, z1, base, height });
      // Short pieces sort by distance. The track starts and ends in a building.
      for (let z = from.z + 12; z < from.z + railLength - 12; z += 30) {
        box('rail', 3, z, z + 30, base, height);
        box('pier', 2.4, z + 13.5, z + 16.5, 0, base);
      }
      for (const z of [from.z, from.z + railLength - 12])
        box('tower', 4.5, z, z + 12, 0, height + 14);
    },
    circle() {
      const radius = run.orbit;
      bend(slow);
      straight(radius + clearance + block, slow);
      const { x, y, z } = points.at(-1),
        side = -Math.sign(x),
        center = x + side * radius,
        count = Math.round(2 * Math.PI * radius);
      for (let j = 1; j <= count; j++) {
        const a = (2 * Math.PI * j) / count;
        add(
          center - side * radius * Math.cos(a),
          y,
          z + radius * Math.sin(a),
          slow,
          clearance,
          clearance,
        );
      }
      const half = radius * 0.42;
      solids.push({
        kind: 'tower',
        id: 3,
        x0: center - half,
        x1: center + half,
        z0: z - half,
        z1: z + half,
        base: 0,
        height: 64,
      });
    },
  };
  add(0, flightHeight, 0, speed, clearance);
  straight(opening, speed);
  for (const move of run.moves) fly[move]();
  while (points.at(-1).length < lead + fast * seconds + tail) bend();
  addTimes(points, run);
  // The entire bend must fit between the two inner facades, even where
  // it cuts diagonally across a block. Use these same boxes for impacts.
  for (let z = -block * 4, i = 0; z + block < points.at(-1).z; z += block, i++) {
    const end = z + block - 3 - (i % 3),
      street = edges.get(z / block) ?? [-clearance, clearance],
      cover = covers.get(z / block);
    if (cover) solids.push({ ...cover, id: i, x0: street[0], x1: street[1], z0: z, z1: end });
    for (const side of [-1, 1]) {
      let edge = street[side < 0 ? 0 : 1];
      for (let row = 0; row < 2; row++) {
        const id = i * 4 + side + row + 1;
        const width = 15 + ((id * 17) % 13);
        const height = 11 + level * 11 + row * 24 + ((id * 23) % 37);
        const x = edge + side * width;
        solids.push({
          kind: 'tower',
          id,
          x0: Math.min(edge, x),
          x1: Math.max(edge, x),
          z0: z,
          z1: end,
          base: 0,
          height,
        });
        edge = x + side * 6;
      }
    }
  }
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

const strikes = { bridge: 'Bridge strike', rail: 'Bridge strike', pier: 'Pillar strike' };
export function checkChase(s, dist, dt) {
  const run = chases[s.level - 1],
    p = layoutPoint(s),
    r = radius(s);
  for (const b of cityAt(s.level).solids) {
    if (p.z + r < b.z0 || p.z - r > b.z1 || p.y - r > b.height || p.y + r < b.base) continue;
    if (p.x + r >= b.x0 && p.x - r <= b.x1) {
      resolveContact(
        s,
        strikes[b.kind] ?? 'Building strike',
        boxFace(p, s.scale, r, b.x0, b.x1, b.base || -Infinity, b.height, b.z0, b.z1),
      );
      break;
    }
  }
  if (s.crash) return;
  if (dist < 2) {
    const c = courierAt(s.time, s.level),
      next = courierAt(s.time + dt, s.level);
    const [x, y, z] =
      dist > 1e-8 ? [(p.x - c.x) / dist, (p.y - c.y) / dist, (p.z - c.z) / dist] : [0, 0, -1];
    const speed = s.launchDelay
      ? 0
      : (s.scale * ((next.x - c.x) * x + (next.y - c.y) * y + (next.z - c.z) * z)) / dt;
    resolveContact(s, 'Courier strike', [x, y, z, (2 - dist) * s.scale, speed]);
    if (s.crash) return;
  }
  if (s.launchDelay) return;
  s.lost = dist > run.range ? s.lost + dt : 0;
  if (s.lost >= run.grace - 1e-8) s.crash = 'Courier escaped';
  if (s.time >= run.seconds - 1e-8) {
    s.time = run.seconds;
    if (s.lost) s.crash = 'Courier escaped';
    else s.complete = true;
  }
}
