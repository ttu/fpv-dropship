import { boxFace, resolveContact } from './contact.mjs';
import { layoutPoint, radius } from './scale.mjs';
// Route speed is in layout units per second.
export const lead = 20,
  flightHeight = 13;
export const chases = [
  { speed: 9, seconds: 75, range: 65, grace: 6, span: 112, swing: 29, clearance: 27, block: 24 },
  { speed: 11.5, seconds: 85, range: 48, grace: 4, span: 77, swing: 25, clearance: 16, block: 18 },
  { speed: 14.5, seconds: 95, range: 35, grace: 3, span: 52, swing: 21, clearance: 9, block: 13 },
];

function district(run, level) {
  const { span, swing, clearance, block, speed, seconds } = run;
  const points = [],
    towers = [];
  let length = 0;
  // Sample the street at one-unit intervals. Measure arc length so the
  // courier keeps the same airspeed on diagonals and straightaways.
  function add(x, y) {
    const last = points.at(-1);
    if (last) length += Math.hypot(x - last.x, y - last.y, 1);
    points.push({ x, y, z: points.length, length });
  }
  while (points.length <= 55) add(0, flightHeight);
  for (let i = 0; length < lead + speed * seconds + 240; i++) {
    const from = points.at(-1);
    const count = Math.round(span * [0.8, 1, 0.92, 1.19, 0.95, 1.07][i % 6]);
    const x = (i % 2 ? -1 : 1) * swing * (0.9 + 0.13 * Math.cos(i * 2.35));
    const y = flightHeight + level * 1.35 * Math.sin(1.7 * i + 1);
    for (let j = 1; j <= count; j++) {
      const t = (1 - Math.cos((Math.PI * j) / count)) * 0.5;
      add(from.x + (x - from.x) * t, from.y + (y - from.y) * t);
    }
  }
  // The entire bend must fit between the two inner facades, even where
  // it cuts diagonally across a block. Use these same boxes for impacts.
  for (let z = -block * 4, i = 0; z + block < points.length; z += block, i++) {
    const end = z + block - 3 - (i % 3);
    const xs = points.slice(Math.max(0, z), Math.max(1, end + 1)).map((p) => p.x);
    for (const side of [-1, 1]) {
      let edge = (side < 0 ? Math.min(...xs) : Math.max(...xs)) + side * clearance;
      for (let row = 0; row < 2; row++) {
        const id = i * 4 + side + row + 1;
        const width = 15 + ((id * 17) % 13);
        const height = 11 + level * 11 + row * 24 + ((id * 23) % 37);
        const x = edge + side * width;
        towers.push({ id, x0: Math.min(edge, x), x1: Math.max(edge, x), z0: z, z1: end, height });
        edge = x + side * 6;
      }
    }
  }
  const finish = points.find((p) => p.length >= lead + speed * seconds).z;
  return { points, towers, finish };
}
const districts = chases.map((run, i) => district(run, i + 1));
export const cityAt = (level) => districts[level - 1];

export function courierAt(time, level = 1) {
  const { points } = cityAt(level),
    speed = chases[level - 1].speed;
  const d = Math.max(0, Math.min(points.at(-1).length, lead + time * speed));
  let lo = 0,
    hi = points.length - 1;
  while (hi - lo > 1) {
    const i = (lo + hi) >> 1;
    if (points[i].length <= d) lo = i;
    else hi = i;
  }
  const a = points[lo],
    b = points[hi],
    t = (d - a.length) / (b.length - a.length);
  const left = points[Math.max(0, lo - 3)],
    right = points[Math.min(points.length - 1, hi + 3)];
  const heading = Math.atan2(right.x - left.x, right.z - left.z);
  const bend = Math.atan2(right.x - a.x, right.z - a.z) - Math.atan2(b.x - left.x, b.z - left.z);
  return {
    x: a.x + (b.x - a.x) * t,
    y: a.y + (b.y - a.y) * t,
    z: lo + t,
    heading,
    bank: Math.atan((bend * speed * speed) / 40),
  };
}

export function checkChase(s, dist, dt) {
  const run = chases[s.level - 1],
    p = layoutPoint(s),
    r = radius(s);
  for (const b of cityAt(s.level).towers) {
    if (p.z + r < b.z0 || p.z - r > b.z1 || p.y - r > b.height) continue;
    if (p.x + r >= b.x0 && p.x - r <= b.x1) {
      resolveContact(
        s,
        'Building strike',
        boxFace(p, s.scale, r, b.x0, b.x1, -Infinity, b.height, b.z0, b.z1),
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
