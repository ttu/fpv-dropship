import { advance, step } from '../dist/shared/flight.mjs';
import { approach } from '../dist/shared/target.mjs';
import { landingFloor } from '../dist/shared/landing.mjs';
import { layoutState } from '../dist/shared/scale.mjs';
import { flyTo, steer } from './sticks.mjs';
import { spawn } from './spawn.mjs';
import { missions } from '../dist/missions/index.mjs';

export function landing(s, o) {
  const { dx, dz } = approach(layoutState(s));
  const brake = (error, v) => Math.max(-5, Math.min(5, error - 1.9 * v));
  const height = s.y - landingFloor(s),
    down = Math.min(3.2, 0.65 + height * 0.26);
  steer(s, o, brake(dx * s.scale, s.vx), (-down - s.vy) * 1.8, brake(dz * s.scale, s.vz));
}
// Follows the gates with the sticks, then lands. `move` changes the route, for a pilot who misses.
export function pilotDescent(o, { move = (g) => g, each = () => {} } = {}) {
  const s = spawn(o);
  const points = [
    { x: s.x, y: s.y, z: s.z },
    ...s.defence.gates
      .map(move)
      .map((g) => ({ x: g.x * s.scale, y: g.y * s.scale, z: g.z * s.scale })),
  ];
  function line(z) {
    const n = points.findIndex((g) => g.z >= z);
    if (n === 0) return points[0].x;
    if (n === -1) return points.at(-1).x;
    const a = points[n - 1],
      b = points[n];
    const t = (z - a.z) / (b.z - a.z);
    return a.x + (b.x - a.x) * (0.5 - 0.5 * Math.cos(t * Math.PI));
  }
  for (let i = 0; i < 110 / step && !s.complete && !s.crash; i++) {
    if (i % 24 === 0) {
      const j = s.defence.next;
      if (j === s.defence.gates.length) {
        const { dx, dz, overPad } = approach(layoutState(s));
        // Glide to the pad first. The colony is close below.
        if (overPad) landing(s, o);
        else
          steer(
            s,
            o,
            flyTo(dx * s.scale, s.vx),
            2 * (10 * s.scale - s.y) - 2.8 * s.vy,
            flyTo(dz * s.scale, s.vz),
          );
      } else {
        const a = points[j],
          b = points[j + 1];
        const slope = (b.y - a.y) / (b.z - a.z);
        const target = a.y + slope * (s.z - a.z);
        const x = (t) => line(s.z + (t + 0.1) * s.vz);
        const vx = (x(0.6) - x(-0.6)) / 1.2;
        const ax = (x(0.6) + x(-0.6) - 2 * x(0)) / 0.36;
        steer(
          s,
          o,
          ax + 2 * (x(-0.1) - s.x) + 2.6 * (vx - s.vx),
          2 * (target - s.y) + 2.6 * (slope * s.vz - s.vy),
          11 * Math.sqrt(s.scale) - s.vz,
        );
      }
    }
    const { next } = s.defence;
    advance(s, o);
    each(s, s.defence.next > next ? s.defence.gates[next + 1] : undefined);
  }
  return s;
}
// Flies from the normal start to a point on the pad, in layout units from its center.
export function landAt(o, dx, dz, watch = () => {}) {
  const s = spawn(o),
    p = missions[o.course].target({ level: o.level });
  const x = (p.x + dx) * s.scale,
    z = (p.z + dz) * s.scale;
  for (let i = 0; i < 60 / step && !s.complete && !s.crash && !s.bump.count; i++) {
    if (i % 24 === 0) {
      const down = Math.hypot(x - s.x, z - s.z) < 0.5 ? 1.2 : 0;
      steer(s, o, flyTo(x - s.x, s.vx), 2 * (-down - s.vy), flyTo(z - s.z, s.vz));
    }
    advance(s, o);
    watch(s);
  }
  return s;
}
