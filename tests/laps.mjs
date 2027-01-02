import { advance, rad, rates, step } from '../dist/shared/flight.mjs';
import { clamp } from '../dist/shared/numbers.mjs';
import { layoutPoint } from '../dist/shared/scale.mjs';
import { steer, stickFor, stickStep } from './sticks.mjs';
import { spawn } from './spawn.mjs';
import { missions } from '../dist/missions/index.mjs';

export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const position = ({ x, y, z }) => [x, y, z];
export const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);

// The line that the pilot follows, as points in layout units. It is smooth and goes
// straight through each gate, and at 45 degrees down through a dive gate.
export function line(gates, laps) {
  const way = ({ ahead, normal }) => {
    const sum = ahead.map((v, i) => v + normal[i]),
      length = Math.hypot(...sum);
    return sum.map((v) => v / length);
  };
  const points = [];
  for (let n = 0; n < laps * gates.length; n++) {
    const a = gates[n % gates.length],
      b = gates[(n + 1) % gates.length],
      length = distance(a, b),
      [from, to, out, into] = [position(a), position(b), way(a), way(b)];
    for (let i = 0; i < length; i++) {
      const t = i / length,
        h = t * t * (3 - 2 * t);
      points.push(
        from.map(
          (v, j) =>
            v * (1 - h) + to[j] * h + length * t * (1 - t) * ((1 - t) * out[j] - t * into[j]),
        ),
      );
    }
  }
  return points;
}
// Flies with the two sticks and turns the nose to the line ahead, as a player does.
export function flyLaps(o, laps, speed, eachStep = () => {}) {
  const s = spawn(o),
    k = s.scale,
    points = line(missions[o.course].track, laps);
  let at = 0;
  for (let i = 0; i < 300 / step && at < points.length - 7 && !s.crash; i++) {
    if (i % 24 === 0) {
      const p = position(layoutPoint(s)),
        away = (n) => Math.hypot(...points[n].map((v, j) => v - p[j]));
      while (at < points.length - 7 && away(at + 1) < away(at)) at++;
      const way = [0, 1, 2].map((j) => points[at + 6][j] - points[at + 3][j]),
        length = Math.hypot(...way),
        v = [s.vx, s.vy, s.vz];
      const pull = way.map((w, j) =>
        clamp(3 * ((w / length) * speed - v[j]) + 4 * k * (points[at][j] - p[j]), -14, 14),
      );
      steer(s, o, ...pull);
      const error = Math.atan2(dot(way, s.right), dot(way, s.fwd));
      s.input.yaw = stickStep(
        Math.sign(error) *
          stickFor((x) => rates(x, 2, o), Math.min(250, (Math.abs(error) * 4) / rad)),
      );
    }
    const { next } = s;
    advance(s, o);
    eachStep(s, next);
  }
  return s;
}
