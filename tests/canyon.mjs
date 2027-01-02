import { advance, step } from '../dist/shared/flight.mjs';
import { passes, wayCenter } from '../dist/missions/valley/route.mjs';
import { rockDistance } from '../dist/missions/valley/rocks.mjs';
import { heightAt } from '../dist/shared/terrain.mjs';
import { steer } from './sticks.mjs';
import { spawn } from './spawn.mjs';
import { missions } from '../dist/missions/index.mjs';

// The middle of the largest free space between the ground, the obstacles and the radar grid.
function freeHeight(x, z, level) {
  const { ceiling } = passes[level - 1];
  let best = [0, 0],
    from = null;
  for (let y = heightAt(missions.valley.ground, x, z, level) + 1; y <= ceiling; y += 0.5) {
    const free = rockDistance(level, { x, y, z }, 1.5) >= 1.5;
    if (free) from ??= y;
    if (from !== null && y - from > best[1] - best[0]) best = [from, y];
    if (!free) from = null;
  }
  return (best[0] + best[1]) / 2;
}
const smooth = (values, half) =>
  values.map((_, i) => {
    const part = values.slice(Math.max(0, i - half), i + half + 1);
    return part.reduce((a, b) => a + b) / part.length;
  });
// The way through the canyon as points at each layout unit of its length.
// `short` takes the shortcut at the fork.
export function canyonRoute(level, short = false) {
  const end = passes[level - 1].exit.z + 20,
    route = [];
  for (let z = 0; z < end;) {
    const x = wayCenter(z, level, short);
    route.push({ x, z });
    z += 1 / Math.hypot(1, (wayCenter(z + 0.5, level, short) - x) / 0.5);
  }
  const heights = smooth(
    smooth(
      route.map(({ x, z }) => freeHeight(x, z, level)),
      10,
    ),
    6,
  );
  // The smooth line can cut off the top of a steep rise.
  const clear = heights.map((y, i) =>
    Math.max(y, heightAt(missions.valley.ground, route[i].x, route[i].z, level) + 3),
  );
  const line = smooth(clear, 8);
  return route.map((point, i) => ({ ...point, y: line[i] }));
}
// A test pilot that flies along the route with the sticks only. The speed is in layout units
// per second. `climb` gives extra height at a time. `watch` sees each step.
export function flyCanyon(o, route, { speed = 13.6, climb = () => 0, watch = () => {} } = {}) {
  const s = spawn(o),
    k = s.scale,
    axes = ['x', 'y', 'z'],
    at = (n) => route[Math.max(0, Math.min(route.length - 1, Math.round(n)))];
  let n = 0;
  for (let i = 0; i < 240 / step && !s.crash && !s.complete; i++) {
    if (i % 12 === 0) {
      const away = (point) => Math.hypot(point.x - s.x / k, point.z - s.z / k);
      while (n < route.length - 1 && away(route[n + 1]) < away(route[n])) n++;
      const lead = n + speed * 0.1,
        span = speed * 0.3,
        accel = axes.map((axis) => {
          const [from, here, to] = [at(lead - span), at(lead), at(lead + span)].map((p) => p[axis]),
            velocity = ((to - from) * k) / 0.6,
            turn = ((to + from - 2 * here) * k) / 0.09,
            extra = axis === 'y' ? climb(s.time) : 0,
            error = (at(n)[axis] + extra) * k - s[axis];
          return turn + 2.8 * (velocity - s['v' + axis]) + (axis === 'z' ? 0 : 2.4 * error);
        });
      steer(s, o, ...accel);
    }
    advance(s, o);
    watch(s);
  }
  return s;
}
