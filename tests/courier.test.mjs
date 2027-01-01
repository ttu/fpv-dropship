import test from 'node:test';
import assert from 'node:assert/strict';
import { defaults, spawn, advance, step } from '../dist/flight.mjs';
import { chases, cityAt, courierAt, lead } from '../dist/courier.mjs';
import { navigation } from '../dist/navigation.mjs';
import { beginImpact } from '../dist/impact.mjs';
import { areaWarning } from '../dist/bounds.mjs';
import { standardScale } from '../dist/scale.mjs';
import { steer } from './sticks.mjs';

const options = (level) => ({ ...defaults, course: 'courier', level });
const gapTo = (b, p) =>
  Math.hypot(
    Math.max(b.x0 - p.x, p.x - b.x1, 0),
    Math.max(b.base - p.y, p.y - b.height, 0),
    Math.max(b.z0 - p.z, p.z - b.z1, 0),
  );
// Every position of the courier in one flight, 20 times per second.
const flightOf = (level) =>
  Array.from({ length: chases[level - 1].seconds * 20 + 1 }, (_, i) => courierAt(i / 20, level));
const spread = (values) => [Math.min(...values), Math.max(...values)];
// The angle between the nose of the drone and the courier, seen from above the drone.
function angleTo(s, p) {
  const along = (axis) =>
    (p.x * s.scale - s.x) * axis[0] +
    (p.y * s.scale - s.y) * axis[1] +
    (p.z * s.scale - s.z) * axis[2];
  return Math.atan2(along(s.right), along(s.fwd));
}
for (const level of [1, 2, 3])
  for (const topSpeed of [80, 142]) {
    const o = { ...options(level), topSpeed },
      run = chases[level - 1];
    test(`a stick-only pilot can follow the whole chase at level ${level} and ${topSpeed} km/h`, () => {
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
          s.input.yaw = Math.max(-0.6, Math.min(0.6, 1.2 * angle));
        }
        advance(s, o);
        assert.equal(s.lost, 0);
        assert.equal(areaWarning(s), '');
      }
      assert.equal(s.crash, '', s.crash + ' at ' + s.time);
      assert.equal(s.bump.count, 0, s.bump.reason);
      assert.ok(s.complete);
      assert.equal(s.time, run.seconds);
    });
  }
test('increasing difficulty raises speed, height changes and turn rate and narrows streets', () => {
  let last = { turn: 0, rise: 0, change: 0 };
  for (const [i, run] of chases.entries()) {
    const flight = flightOf(i + 1);
    let turn = 0;
    for (let j = 1; j < flight.length; j++) {
      const p = flight[j - 1],
        q = flight[j];
      const speed = Math.hypot(p.x - q.x, p.y - q.y, p.z - q.z) * 20;
      assert.ok(Math.abs(speed - q.speed) < 0.6, `${speed} is not ${q.speed}`);
      assert.ok(Math.abs(q.speed - p.speed) * 20 <= run.brake + 0.1, 'The speed never jumps');
      const angle = q.heading - p.heading;
      turn = Math.max(turn, Math.abs(Math.atan2(Math.sin(angle), Math.cos(angle))) * 20);
    }
    const [bottom, top] = spread(flight.map((p) => p.y)),
      [slow, fast] = spread(flight.map((p) => p.speed));
    const now = { turn, rise: top - bottom, change: fast / slow };
    for (const key of Object.keys(now)) assert.ok(now[key] > last[key] * 1.1, key);
    if (i) {
      assert.ok(run.speed > chases[i - 1].speed);
      assert.ok(run.clearance < chases[i - 1].clearance);
    }
    last = now;
  }
  assert.ok(last.rise * standardScale >= 15);
  assert.ok(last.change >= 4 / 3);
});
test('the courier passes under a bridge and over a roof, and touches nothing', () => {
  for (const level of [1, 2, 3]) {
    const flight = flightOf(level),
      { solids } = cityAt(level);
    for (const b of solids)
      for (const p of flight) assert.ok(gapTo(b, p) > 2.9, `${b.kind} at ${p.z} on level ${level}`);
    const passes = (kind, side) =>
      solids.some(
        (b) =>
          b.kind === kind &&
          flight.some((p) => p.z > b.z0 && p.z < b.z1 && p.x > b.x0 && p.x < b.x1 && side(b, p)),
      );
    assert.ok(passes('bridge', (b, p) => p.y < b.base));
    assert.ok(passes('roof', (b, p) => p.y > b.height));
  }
});
test('on Medium and Hard, the courier circles a tower once and follows the railway', () => {
  for (const level of [1, 2, 3]) {
    const flight = flightOf(level);
    let turned = 0,
      most = 0;
    for (let i = 1; i < flight.length; i++) {
      const angle = flight[i].heading - flight[i - 1].heading;
      turned += Math.atan2(Math.sin(angle), Math.cos(angle));
      most = Math.max(most, Math.abs(turned));
    }
    const rails = cityAt(level).solids.filter((b) => b.kind === 'rail');
    const beside = flight.filter((p) => rails.some((b) => gapTo(b, p) < 7)).length / 20;
    const laps = Math.round(most / (2 * Math.PI));
    assert.equal(laps, level > 1 ? 1 : 0);
    assert.equal(beside > 5, level > 1);
  }
});
test('the drone hits a bridge, a pillar and a roof exactly at their edges', () => {
  const o = options(2),
    { solids } = cityAt(2);
  const hit = (b, y) => {
    const s = spawn(o);
    Object.assign(s, {
      x: ((b.x0 + b.x1) / 2) * s.scale,
      y: y * s.scale,
      z: ((b.z0 + b.z1) / 2) * s.scale,
      vx: 0,
      vz: 0,
    });
    advance(s, o);
    return s.bump.reason;
  };
  for (const [kind, reason] of [
    ['bridge', 'Bridge strike'],
    ['rail', 'Bridge strike'],
    ['pier', 'Pillar strike'],
    ['roof', 'Building strike'],
  ]) {
    const b = solids.find((b) => b.kind === kind);
    assert.equal(hit(b, b.height - (kind === 'pier' ? 2 : 0.1)), reason);
    if (kind !== 'pier') assert.equal(hit(b, b.height + 0.4), '');
    if (kind === 'bridge') {
      assert.equal(hit(b, b.base + 0.1), reason);
      assert.equal(hit(b, b.base - 0.4), '');
    }
  }
});
test('the brake lights come on before the courier slows down', () => {
  const flight = flightOf(3);
  for (let i = 1; i < flight.length - 1; i++)
    if (flight[i + 1].speed < flight[i].speed - 0.01) assert.ok(flight[i - 1].braking);
});
test('recovering before timeout restores tracking, losing it ends the flight without a crash animation', () => {
  const o = options(3),
    s = spawn(o);
  assert.ok(Math.abs(navigation(s, o.course).range - lead * s.scale) < 1e-9);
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
    b = cityAt(3).solids.find((b) => b.z0 === 0);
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
