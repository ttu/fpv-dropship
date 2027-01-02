import assert from 'node:assert/strict';
import { advance, step } from '../dist/shared/flight.mjs';
import { rescues } from '../dist/missions/rescue/trip.mjs';
import { standardScale } from '../dist/shared/scale.mjs';
import { steer } from './sticks.mjs';
import { spawn } from './spawn.mjs';

// Holds a point in layout units with the two sticks. `speed` is the limit in m/s.
function steerTo(s, o, { x, y, z }, speed) {
  const dx = x * s.scale - s.x,
    dz = z * s.scale - s.z,
    distance = Math.max(0.01, Math.hypot(dx, dz));
  const pace = Math.min(speed, Math.sqrt(3.6 * distance), distance * 0.8);
  const climb = Math.max(-4, Math.min(0.8 * speed, 1.2 * (y * s.scale - s.y)));
  steer(
    s,
    o,
    1.6 * ((dx / distance) * pace - s.vx),
    climb - 2 * s.vy,
    1.6 * ((dz / distance) * pace - s.vz),
  );
}
export function flyTo(s, o, point, speed, done, limit = 60, watch = () => {}) {
  for (let i = 0; i < limit / step && !s.crash && !s.complete && !done(s); i++) {
    if (i % 24 === 0) steerTo(s, o, point, speed);
    advance(s, o);
    watch(s);
  }
}
// The corners on the way from the clinic to each patient, with a height of 8 if there is no other.
// The pillars of a bridge are in the middle of its street, so the way passes beside them.
export const ways = [
  [[{ x: 0, z: 472 }]],
  [
    [{ x: 0, z: 436.5 }],
    [
      { x: 0, z: 48.5 },
      { x: 108, z: 48.5 },
    ],
  ],
  [
    [
      { x: 72, z: 184 },
      { x: 72, z: 336.5 },
      { x: 108, z: 336.5 },
    ],
    [
      { x: 72, z: 184 },
      { x: 72, z: 1 },
    ],
    [
      { x: -72, z: 184, y: 66 },
      { x: -72, z: 235, y: 66 },
    ],
  ],
];
export const hoverOver = ({ x, z, roof = 0 }) => ({ x, z, y: roof + 6 });
// Returns the time of each trip, from the start or a hand-over to the next hand-over.
export function flyRescue(o, speed, order = rescues[o.level - 1].stops.map((_, i) => i), watch) {
  const s = spawn(o),
    trips = [];
  const at =
    ({ x, y = 8, z }) =>
    () =>
      Math.hypot(s.x - x * s.scale, s.y - y * s.scale, s.z - z * s.scale) < 2.5;
  const follow = (path) => {
    for (const p of path) flyTo(s, o, { y: 8, ...p }, speed, at(p), 60, watch);
  };
  // A longer course on the Original top speed needs a faster pilot for the same clock.
  speed *= s.scale / standardScale;
  const crossing = { x: 0, z: 184 };
  if (o.level === 3) follow([crossing]);
  for (const i of order) {
    const { clinic, stops } = rescues[o.level - 1],
      way = ways[o.level - 1][i],
      { since, patient } = s.rescue;
    follow(way);
    flyTo(s, o, hoverOver(stops[i]), speed, () => s.rescue.aboard, 60, watch);
    if (s.rescue.aboard) assert.equal(s.rescue.stop, stops[i]);
    follow([...way].reverse());
    flyTo(s, o, hoverOver(clinic), speed, () => s.rescue.patient > patient, 60, watch);
    trips.push((s.complete ? s.time : s.rescue.since) - since);
  }
  return { s, trips };
}
