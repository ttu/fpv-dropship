import assert from 'node:assert/strict';
import { advance, step } from '../dist/shared/flight.mjs';
import { gapTiming } from '../dist/missions/carrier/traffic.mjs';
import { runs, wayfarer } from '../dist/missions/carrier/runs.mjs';
import { areaWarning } from '../dist/shared/bounds.mjs';
import { steer } from './sticks.mjs';
import { defaults, spawn } from './spawn.mjs';

const opts = { ...defaults, course: 'carrier' };
// Use only stick inputs, like the ground course tests. Bank through
// each bend, use throttle for the altitude changes and lead the hatch.
export function flyConvoy(level, rush = false, topSpeed = defaults.topSpeed, watch = () => {}) {
  const o = { ...opts, level, topSpeed },
    s = spawn(o),
    run = runs[level - 1],
    k = s.scale;
  const point = (p) => ({ x: p.x * k, y: p.y * k, z: p.z * k });
  const gates = run.gates.map((g) => ({ ...g, ...point(g) })),
    end = run.end * k;
  // Fly straight on until the end of the wreck, then turn to the hatch.
  const wreck = run.objects.find((b) => b.kind === 'wreck');
  const points = [{ x: 0, y: 0, z: 0 }, ...gates, point({ ...wreck, z: wreck.z1 })];
  for (let i = 0; i < 105 / step && !s.crash && !s.complete; i++) {
    if (i % 24 === 0) {
      const n = s.defence.next;
      const pace = [k === 1 ? 17 : 16, k === 1 ? 16 : 15, 11, 14, 14, 14, 14, 14, 12.5, 14, 15];
      const speed = rush
        ? 18 * k
        : n === gates.length
          ? k === 1
            ? 18
            : 19
          : k * (level < 3 ? 8 : pace[n]);
      const target = point(wayfarer(s.time + (end - s.z) / speed, level));
      const follow = (axis) => {
        const pos = (t) => {
          const z = s.z + (t + 0.15) * s.vz;
          let j = points.findLastIndex((p) => p.z <= z);
          if (j < 0) return 0;
          const a = points[j],
            b = points[j + 1] ?? target;
          const k = Math.min(1, (z - a.z) / (b.z - a.z));
          return a[axis] + (b[axis] - a[axis]) * (0.5 - 0.5 * Math.cos(Math.PI * k));
        };
        const x = pos(0),
          before = pos(-0.5),
          after = pos(0.5);
        return (
          4 * (after + before - 2 * x) +
          2.6 * (after - before - s['v' + axis]) +
          2 * (pos(-0.15) - s[axis])
        );
      };
      // Speed up gently, so the camera does not point at the floor of the wreck.
      steer(s, o, follow('x'), follow('y'), Math.min(4, speed - s.vz));
    }
    const next = s.defence.next;
    advance(s, o);
    watch(s);
    if (!rush) assert.equal(areaWarning(s), '');
    if (rush && s.bump.count) break;
    if (next !== s.defence.next && gates[next].patrol)
      assert.ok(
        gapTiming(gates[next], s.time).open,
        JSON.stringify({ level, next, time: s.time, patrol: gates[next].patrol }),
      );
  }
  return s;
}
