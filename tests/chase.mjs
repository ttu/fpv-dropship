import assert from 'node:assert/strict';
import { advance, step } from '../dist/shared/flight.mjs';
import { areaWarning } from '../dist/shared/bounds.mjs';
import { chases, lead } from '../dist/missions/courier/chases.mjs';
import { courierAt } from '../dist/missions/courier/route.mjs';
import { steer, stickStep } from './sticks.mjs';
import { spawn } from './spawn.mjs';

// The angle between the nose of the drone and the courier, seen from above the drone.
function angleTo(s, p) {
  const along = (axis) =>
    (p.x * s.scale - s.x) * axis[0] +
    (p.y * s.scale - s.y) * axis[1] +
    (p.z * s.scale - s.z) * axis[2];
  return Math.atan2(along(s.right), along(s.fwd));
}
// Follows the courier with the sticks, at the distance from the start.
export function flyChase(o, watch = () => {}) {
  const { level } = o,
    run = chases[level - 1];
  const s = spawn(o);
  for (let i = 0; i < run.seconds / step + 1 && !s.crash && !s.complete; i++) {
    if (i % 24 === 0) {
      const t = s.time - lead / run.speed + 0.15,
        h = 0.45;
      const p = courierAt(t, level),
        a = courierAt(t - h, level),
        b = courierAt(t + h, level);
      const accel = (k) =>
        (s.scale * (a[k] + b[k] - 2 * p[k])) / (h * h) +
        2 * (s.scale * p[k] - s[k]) +
        2.6 * ((s.scale * (b[k] - a[k])) / (2 * h) - s['v' + k]);
      steer(s, o, accel('x'), accel('y'), accel('z'));
      const angle = angleTo(s, courierAt(s.time, level));
      assert.ok(Math.abs(angle) < 0.6, `The courier is out of view at ${s.time}`);
      s.input.yaw = stickStep(Math.max(-0.6, Math.min(0.6, 1.2 * angle)));
    }
    advance(s, o);
    assert.equal(s.lost, 0);
    assert.equal(areaWarning(s), '');
    watch(s);
  }
  return s;
}
