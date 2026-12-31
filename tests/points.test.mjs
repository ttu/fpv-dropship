import test from 'node:test';
import assert from 'node:assert/strict';
import { advance, defaults, spawn, step } from '../dist/flight.mjs';
import { missions } from '../dist/missions.mjs';
import { addPoints, earnsPoints } from '../dist/points.mjs';
import { clearance, groundHeight } from '../dist/terrain.mjs';
import { steer } from './sticks.mjs';

const settings = { ...defaults, course: 'free', start: 'hover' };
const peak = { x: -27, z: 36 };
const flat = { x: -4, z: -20 };

// The points of one second at a constant height and speed.
function pointsPerSecond({ x, z }, height, kmh) {
  const s = Object.assign(spawn(settings), { x, z, vz: kmh / 3.6 });
  s.y = groundHeight(s, 'free', x, z) + height;
  for (let i = 0; i < 1 / step; i++) addPoints(s, 'free', step);
  return Math.round(s.points);
}

// Flies a circle over the peaks and the valley floor, at a height above the highest ground ahead.
function circle(kmh, height, seconds = 30) {
  const s = spawn(settings),
    speed = kmh / 3.6,
    radius = 60;
  let slope = 0;
  for (let i = 0; i < seconds / step; i++) {
    if (i % 24 === 0) {
      const dz = s.z - flat.z,
        r = Math.hypot(s.x, dz),
        inward = Math.max(-0.6, Math.min(0.6, (radius - r) / 12)),
        k = speed / Math.hypot(1, inward) / r,
        pull = speed ** 2 / radius / r;
      let ground = -Infinity;
      for (let t = 0; t <= 1.4; t += 0.1)
        ground = Math.max(ground, groundHeight(s, 'free', s.x + t * s.vx, s.z + t * s.vz));
      steer(
        s,
        settings,
        1.5 * (k * (inward * s.x - dz) - s.vx) - pull * s.x,
        3 * (ground + height - s.y) - 3 * s.vy,
        1.5 * (k * (inward * dz + s.x) - s.vz) - pull * dz,
      );
    }
    const before = s.points;
    advance(s, settings);
    addPoints(s, 'free', step);
    if (groundHeight(s, 'free', s.x, s.z) > 1) slope += s.points - before;
  }
  assert.equal(s.crash, '');
  return { points: s.points, slope };
}

test('the points for a second depend on the height above the ground and on the speed', () => {
  for (const place of [flat, peak]) {
    assert.equal(pointsPerSecond(place, 2, 80), 142);
    assert.equal(pointsPerSecond(place, 5, 80), 89);
    assert.equal(pointsPerSecond(place, 2, 40), 36);
    assert.equal(pointsPerSecond(place, 10, 80), 0);
    assert.equal(pointsPerSecond(place, 2, 20.1), 9);
    assert.equal(pointsPerSecond(place, 2, 19.9), 0);
  }
});

test('a lower, a faster and a longer flight over the slopes each earn more', () => {
  const flight = circle(40, 3);
  assert.ok(flight.slope > 100);
  assert.ok(circle(40, 1.5).points > flight.points * 1.2);
  assert.ok(circle(70, 3).points > flight.points * 1.2);
  assert.ok(circle(40, 3, 60).points > flight.points * 1.5);
});

test('a slide down a slope earns nothing', () => {
  const s = Object.assign(spawn(settings), peak);
  s.y = groundHeight(s, 'free', s.x, s.z) + 1;
  s.input.thr = 0;
  let fast = 0;
  for (let i = 0; i < 20 / step; i++) {
    advance(s, settings);
    addPoints(s, 'free', step);
    if (Math.hypot(s.vx, s.vy, s.vz) * 3.6 > 20 && clearance(s, 'free') < 0.2) fast += step;
  }
  assert.equal(s.crash, '');
  assert.ok(fast > 3);
  assert.equal(s.points, 0);
});

test('a hover and a flight on another course earn nothing', () => {
  for (const course of Object.keys(missions)) {
    const o = { ...settings, course, start: earnsPoints(course) ? 'hover' : 'cruise' },
      s = spawn(o);
    for (let i = 0; i < 3 / step; i++) {
      advance(s, o);
      addPoints(s, course, step);
    }
    assert.equal(s.points, 0);
  }
});
