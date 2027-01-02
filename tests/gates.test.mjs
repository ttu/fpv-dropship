import test from 'node:test';
import assert from 'node:assert/strict';
import { advance, rad, step } from '../dist/shared/flight.mjs';
import { depth, gateH, gateW } from '../dist/shared/gates.mjs';
import { layoutPoint, standardScale } from '../dist/shared/scale.mjs';
import { heightAt } from '../dist/shared/terrain.mjs';
import { distance, dot, flyLaps, line, position } from './laps.mjs';
import { defaults, spawn } from './spawn.mjs';
import { missions } from '../dist/missions/index.mjs';

const course = 'longcircuit',
  gates = missions[course].track,
  dive = gates.find((g) => g.dive),
  screens = [
    [360, 740],
    [740, 360],
    [1280, 800],
  ],
  flights = [
    { topSpeed: 80, speed: 9 },
    { topSpeed: 142, speed: 13 },
  ];
const options = (changes) => ({ ...defaults, course, start: 'hover', ...changes });

test('a pilot flies two laps of Long circuit with only the sticks', () => {
  for (const { topSpeed, speed } of flights) {
    const passed = [],
      o = options({ topSpeed });
    const s = flyLaps(o, 2, speed, (body, next) => body.next !== next && passed.push(next));
    assert.equal(s.crash, '');
    assert.equal(s.bump.count, 0, s.bump.reason);
    assert.deepEqual(
      passed,
      Array.from({ length: 2 * gates.length }, (_, i) => i % gates.length),
    );
    assert.ok(s.lap > 30 && s.lap < 60, String(s.lap));
  }
});

// Whether the camera of the drone shows a point. This is the projection in dist/shared/drawing/view.mjs.
function onScreen(s, o, target, w, h) {
  const p = position(layoutPoint(s)),
    away = position(target).map((v, i) => v - p[i]),
    tilt = o.tilt * rad,
    up = s.up.map((v, i) => v * Math.cos(tilt) - s.fwd[i] * Math.sin(tilt)),
    ahead = s.fwd.map((v, i) => v * Math.cos(tilt) + s.up[i] * Math.sin(tilt)),
    wide = w > h,
    zoom =
      (wide ? Math.min(w, h * 2.15) : Math.min(w * 1.31, h)) / (2 * Math.tan((o.view * rad) / 2)),
    far = dot(away, ahead);
  if (far <= 0) return false;
  const x = 0.5 + (zoom * dot(away, s.right)) / far / w,
    y = (wide ? 0.5 : 0.39) - (zoom * dot(away, up)) / far / h;
  // The instruments and, on an upright phone, the sticks cover the lower part.
  return x > 0.05 && x < 0.95 && y > 0.1 && y < (wide ? 0.8 : 0.66);
}
test('the next gate comes into view within 0.25 seconds of each gate, also on a phone', () => {
  for (const { topSpeed, speed } of flights)
    for (const [w, h] of screens) {
      const o = options({ topSpeed });
      let seen = true,
        passedAt = 0;
      flyLaps(o, 2, speed, (s, last) => {
        if (s.next !== last) {
          seen = false;
          passedAt = s.time;
        }
        seen ||= onScreen(s, o, gates[s.next], w, h);
        assert.ok(seen || s.time - passedAt < 0.25, `gate ${s.next + 1} at ${w}x${h}`);
      });
    }
});

test('Long circuit is twice as long as Gate circuit and climbs at least 15 m on Standard', () => {
  const length = (track) =>
    track.reduce((sum, a, i) => sum + distance(a, track[(i + 1) % track.length]), 0);
  const ratio = length(gates) / length(missions.circuit.track);
  assert.ok(ratio > 1.9 && ratio < 2.2, String(ratio));
  assert.equal(gates.length, 18);
  const heights = gates.map((g) => g.y * standardScale);
  assert.ok(Math.max(...heights) - Math.min(...heights) >= 15);
  for (const [x, , z] of line(gates, 1)) assert.equal(heightAt(missions[course].ground, x, z), 0);
});

// Starts next to the dive gate. The offsets are in layout units to its right, up and ahead.
function nearDive([right, up, ahead], velocity, topSpeed) {
  const o = options({ topSpeed }),
    s = spawn(o),
    { x, y, z, s: sin, c: cos } = dive;
  Object.assign(s, {
    x: (x + cos * right + sin * ahead) * s.scale,
    y: (y + up) * s.scale,
    z: (z - sin * right + cos * ahead) * s.scale,
    next: dive.id,
    ...velocity,
  });
  for (let i = 0; i < 0.5 / step; i++) advance(s, o);
  return s;
}
test('a dive gate counts only from above, and its flat frame and its legs are solid', () => {
  for (const topSpeed of [80, 142]) {
    const down = nearDive([0, 2, 0], { vy: -8 }, topSpeed);
    assert.deepEqual([down.next, down.bump.count], [dive.id + 1, 0]);
    const up = nearDive([0, -3, 0], { vy: 8 }, topSpeed);
    assert.deepEqual([up.next, up.bump.count], [dive.id, 0]);
    const over = nearDive([0, 1, -4], { vx: 12 * dive.s, vz: 12 * dive.c }, topSpeed);
    assert.deepEqual([over.next, over.bump.count], [dive.id, 0]);

    const frames = [
      [[gateW + 0.2, 2, 0], 1],
      [[0, 2, gateH + 0.2], 1],
      [[gateW + 0.2, -depth - 2, 0], -1],
    ];
    for (const [offset, way] of frames) {
      const s = nearDive(offset, { vy: -8 * way }, topSpeed);
      assert.equal(s.bump.reason, 'Gate strike');
      assert.equal(s.next, dive.id);
      assert.ok(Math.sign(layoutPoint(s).y - dive.y) === way, 'The frame sends the drone back.');
    }
    const leg = nearDive([gateW + 0.16, -6, -3], { vx: 8 * dive.s, vz: 8 * dive.c }, topSpeed);
    assert.equal(leg.bump.reason, 'Gate strike');
    const { x, z } = layoutPoint(leg);
    assert.ok((x - dive.x) * dive.s + (z - dive.z) * dive.c < 0);
    const under = nearDive([0, -6, -3], { vx: 8 * dive.s, vz: 8 * dive.c }, topSpeed);
    assert.equal(under.bump.count, 0);
  }
});
