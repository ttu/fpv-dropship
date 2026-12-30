import test from 'node:test';
import assert from 'node:assert/strict';
import { defaults, spawn, advance, step } from '../dist/flight.mjs';
import { chases, cityAt, courierAt, lead } from '../dist/courier.mjs';
import { navigation } from '../dist/navigation.mjs';
import { beginImpact } from '../dist/impact.mjs';
import { areaWarning } from '../dist/bounds.mjs';
import { steer } from './sticks.mjs';

const options = (level) => ({ ...defaults, course: 'courier', level });
for (const level of [1, 2, 3]) {
  const o = options(level),
    run = chases[level - 1];
  test('a stick-only pilot can follow the whole chase at level ' + level, () => {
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
      }
      advance(s, o);
      assert.equal(s.lost, 0);
      assert.equal(areaWarning(s), '');
    }
    assert.equal(s.crash, '', s.crash + ' at ' + s.time);
    assert.ok(s.complete);
    assert.equal(s.time, run.seconds);
  });
}
test('increasing difficulty raises speed and peak turn rate and narrows streets', () => {
  let last = 0;
  for (const [i, run] of chases.entries()) {
    let peak = 0,
      p = courierAt(0, i + 1);
    for (let j = 1; j <= run.seconds * 10; j++) {
      const q = courierAt(j * 0.1, i + 1);
      assert.ok(Math.abs(Math.hypot(p.x - q.x, p.y - q.y, p.z - q.z) * 10 - run.speed) < 0.08);
      peak = Math.max(peak, Math.abs(q.heading - p.heading) * 10);
      p = q;
    }
    assert.ok(peak > last * 1.35);
    if (i) {
      assert.ok(run.speed > chases[i - 1].speed);
      assert.ok(run.clearance < chases[i - 1].clearance);
    }
    last = peak;
  }
});
test('recovering before timeout restores tracking, losing it ends the flight without a crash animation', () => {
  const o = options(3),
    s = spawn(o);
  assert.equal(navigation(s, o.course).range, lead * s.scale);
  s.z = -25;
  advance(s, o);
  assert.ok(s.lost > 0);
  s.z = 0;
  advance(s, o);
  assert.equal(s.lost, 0);
  s.z = -45;
  for (let i = 0; i < chases[2].grace / step; i++) advance(s, o);
  assert.equal(s.crash, 'Courier escaped');
  assert.equal(beginImpact(s, o.course), null);
});
test('contact with the courier or a tower registers a recoverable contact', () => {
  const o = options(3),
    s = spawn(o);
  s.z = lead * s.scale;
  advance(s, o);
  assert.equal(s.bump.reason, 'Courier strike');
  assert.ok(!s.crash);
  const other = spawn(o),
    b = cityAt(3).towers.find((b) => b.z0 === 0);
  other.x = ((b.x0 + b.x1) * other.scale) / 2;
  advance(other, o);
  assert.equal(other.bump.reason, 'Building strike');
  assert.ok(!other.crash);
});
test('hover and ground launches give the pilot a head start with active flight controls', () => {
  for (const [start, delay] of [
    ['hover', 2],
    ['pad', 3],
  ]) {
    const o = { ...options(3), start },
      s = spawn(o),
      height = s.y;
    s.input.thr = 0.34;
    for (let i = 0; i < delay / step; i++) advance(s, o);
    assert.equal(s.time, 0);
    assert.equal(s.launchDelay, 0);
    assert.ok(s.y > height);
    advance(s, o);
    assert.equal(s.time, step);
  }
});
test('finishing outside range fails even during the recovery countdown', () => {
  const o = options(1),
    s = spawn(o);
  s.time = chases[0].seconds - step;
  advance(s, o);
  assert.equal(s.crash, 'Courier escaped');
  assert.ok(!s.complete);
});
