import test from 'node:test';
import assert from 'node:assert/strict';
import { advance, step } from '../dist/shared/flight.mjs';
import { beginImpact } from '../dist/shared/impact.mjs';
import { runs, wayfarer } from '../dist/missions/carrier/runs.mjs';
import { kestrel } from '../dist/missions/pad/sites.mjs';
import { lockDelay } from '../dist/shared/defence.mjs';
import { defaults, spawn } from './spawn.mjs';
import { urbanContact } from './streets.mjs';

const city = { ...defaults, course: 'city', start: 'hover' };
function ticks(s, o, n) {
  for (let i = 0; i < n; i++) advance(s, o);
}
function bridge(s, o, speed, along = 0) {
  Object.assign(s, {
    x: 6 * s.scale,
    y: 17 * s.scale,
    z: 36 * s.scale - 0.141,
    vx: along,
    vy: 0,
    vz: speed / 3.6,
  });
  advance(s, o);
}
test('a fast scrape keeps tangent speed, controls and full hull on both presets', () => {
  for (const topSpeed of [80, 142]) {
    const o = { ...city, topSpeed },
      s = spawn(o);
    bridge(s, o, 6, 20);
    assert.equal(s.bump.reason, 'Bridge strike');
    assert.equal(s.bump.hull, 100);
    assert.ok(!s.crash && s.vz <= 0 && s.vx > 19.5);
    assert.equal(urbanContact(s), '');
    s.input.roll = 0.4;
    ticks(s, o, 24);
    assert.ok(s.r > 0 && s.up[0] > 0 && !s.crash);
  }
});
test('direct impact damage rises with closing speed and only severe hits end a fresh flight', () => {
  for (const topSpeed of [80, 142]) {
    const o = { ...city, topSpeed };
    let previous = 100;
    for (const kmh of [18, 35, 50, 60, 70]) {
      const s = spawn(o);
      bridge(s, o, kmh);
      assert.ok(s.bump.hull < previous);
      previous = s.bump.hull;
      if (kmh < 65) {
        assert.ok(!s.crash && s.bump.hull > 0 && s.vz < 0);
        assert.equal(urbanContact(s), '');
        assert.equal(beginImpact(s), null);
      } else {
        assert.equal(s.bump.hull, 0);
        assert.equal(s.crash, 'Bridge strike');
        assert.ok(beginImpact(s));
      }
    }
  }
});
test('one contact cannot drain the hull at 240 Hz, separate hits accumulate until reset', () => {
  const s = spawn(city);
  bridge(s, city, 36);
  const loss = s.bump.loss;
  assert.ok(loss > 0 && loss < 50);
  for (let i = 0; i < 80; i++) bridge(s, city, 36);
  assert.equal(s.bump.hull, 100 - loss);
  assert.equal(s.bump.count, 1);
  for (let i = 2; i <= Math.ceil(100 / loss); i++) {
    ticks(s, city, 180);
    bridge(s, city, 36);
    assert.equal(s.bump.hull, Math.max(0, 100 - loss * i));
    assert.equal(!!s.crash, s.bump.hull === 0);
  }
  assert.equal(spawn(city).bump.hull, 100);
});
test('Landing practice still requires a new approach after a rough landing', () => {
  const o = { ...defaults, course: 'pad' },
    s = spawn(o);
  Object.assign(s, { x: kestrel.x * s.scale, z: kestrel.z * s.scale });
  Object.assign(s, { y: 0.15, vy: -8.5, motor: 0 });
  s.input.thr = 0;
  ticks(s, o, 240);
  assert.ok(s.bump.goAround && !s.complete && !s.crash && s.ground);
  const hull = s.bump.hull;
  assert.ok(hull > 75 && hull < 100);
  s.input.thr = 0.7;
  ticks(s, o, 100);
  assert.ok(!s.bump.goAround && s.y > 1 && !s.crash);
  Object.assign(s, { y: 0.141, vy: -1, vz: 0, motor: 0 });
  s.input.thr = 0;
  advance(s, o);
  assert.ok(s.complete && !s.crash);
  assert.equal(s.bump.hull, hull);
});
test('a slow ram can be followed by a successful breach without resetting', () => {
  const o = { ...defaults, course: 'carrier' },
    s = spawn(o);
  const p = wayfarer(step, 1);
  Object.assign(s, { x: p.x * s.scale, y: p.y * s.scale, z: runs[0].end * s.scale - 0.01, vz: 5 });
  advance(s, o);
  assert.ok(!s.complete && !s.crash && s.vz < 0 && s.defence.hull < 100);
  assert.equal(s.bump.reason, 'Ram too slow');
  s.vz = 12;
  advance(s, o);
  assert.ok(s.complete && !s.crash);
});
test('enemy fire and physical collisions drain the same hull independently', () => {
  const o = { ...defaults, course: 'valley', start: 'hover' },
    s = spawn(o);
  Object.assign(s, { y: 0.15, vy: -8 });
  advance(s, o);
  const hull = s.defence.hull;
  assert.ok(hull < 100 && hull > 50);
  assert.equal(s.defence.hits, 0);
  Object.assign(s, { y: 30, vy: 0 });
  ticks(s, o, Math.ceil(lockDelay / step) + 1);
  assert.equal(s.defence.hull, hull - 25);
  assert.equal(s.defence.hits, 1);
  assert.ok(!s.crash);
});
