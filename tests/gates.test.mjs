import test from 'node:test';
import assert from 'node:assert/strict';
import { advance, clamp, defaults, rad, rates, spawn, step } from '../dist/flight.mjs';
import { depth, gateH, gateW, tracks } from '../dist/gates.mjs';
import { layoutPoint, standardScale } from '../dist/scale.mjs';
import { heightAt } from '../dist/terrain.mjs';
import { steer, stickFor } from './sticks.mjs';

const course = 'longcircuit',
  gates = tracks[course],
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
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const position = ({ x, y, z }) => [x, y, z];
const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
const options = (changes) => ({ ...defaults, course, start: 'hover', ...changes });

// The line that the pilot follows, as points in layout units. It is smooth and goes
// straight through each gate, and at 45 degrees down through a dive gate.
function line(laps) {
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
function flyLaps(o, laps, speed, eachStep = () => {}) {
  const s = spawn(o),
    k = s.scale,
    points = line(laps);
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
      s.input.yaw =
        Math.sign(error) *
        stickFor((x) => rates(x, 2, o), Math.min(250, (Math.abs(error) * 4) / rad));
    }
    const { next } = s;
    advance(s, o);
    eachStep(s, next);
  }
  return s;
}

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

// Whether the camera of the drone shows a point. This is the projection in dist/view.mjs.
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
  const ratio = length(gates) / length(tracks.circuit);
  assert.ok(ratio > 1.9 && ratio < 2.2, String(ratio));
  assert.equal(gates.length, 18);
  const heights = gates.map((g) => g.y * standardScale);
  assert.ok(Math.max(...heights) - Math.min(...heights) >= 15);
  for (const [x, , z] of line(1)) assert.equal(heightAt(course, x, z), 0);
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
