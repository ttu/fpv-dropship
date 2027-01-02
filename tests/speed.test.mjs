import test from 'node:test';
import assert from 'node:assert/strict';
import { advance, basis, step, rad } from '../dist/shared/flight.mjs';
import { navigation } from '../dist/shared/navigation.mjs';
import { layoutPoint } from '../dist/shared/scale.mjs';
import { blockSize } from '../dist/shared/city-blocks.mjs';
import { defaults, spawn } from './spawn.mjs';
import { urbanContact } from './streets.mjs';

const city = { ...defaults, course: 'city', start: 'hover' };
const original = { ...city, topSpeed: 142 };

// Full power at the trim angle, above the tallest roof. Measure actual
// displacement in the final second independently of the speedometer.
function run(o) {
  const s = spawn(o);
  const h = (69.27 * rad) / 2;
  s.q = [Math.sin(h), 0, 0, Math.cos(h)];
  basis(s);
  s.y = 205;
  s.input.thr = 1;
  for (let i = 0; i < 12 / step; i++) advance(s, o);
  const start = s.z,
    ref = layoutPoint(s);
  for (let i = 0; i < 1 / step; i++) advance(s, o);
  assert.ok(!s.crash, s.crash);
  assert.ok(Math.abs(s.vy) < 0.01);
  const speed = 3.6 * (s.z - start);
  assert.ok(Math.abs(navigation(s).kmh - speed) < 0.01);
  return { speed, blockTime: blockSize / (layoutPoint(s).z - ref.z) };
}

test('standard and original top speeds have matching city block times', () => {
  const a = run(city),
    b = run(original);
  assert.ok(Math.abs(a.speed - 80) < 0.1);
  assert.ok(Math.abs(b.speed - 142.22) < 0.1);
  assert.ok(Math.abs(a.blockTime - 1.8225) < 0.001);
  assert.ok(Math.abs(a.blockTime - b.blockTime) < 0.001);
});

test('both presets use the same physical drone clearance at the rendered bridge', () => {
  for (const o of [city, original]) {
    const s = spawn(o),
      k = s.scale;
    assert.equal(layoutPoint(s).y, 9);
    s.z = 40 * k;
    s.y = 15 * k - 0.15;
    assert.equal(urbanContact(s), '');
    s.y += 0.02;
    assert.equal(urbanContact(s), 'Bridge strike');
    s.y = 19 * k + 0.15;
    assert.equal(urbanContact(s), '');
  }
});

test('both presets preserve the same stick, thrust and gravity response below cruise', () => {
  const a = spawn(city),
    b = spawn(original);
  for (const s of [a, b]) {
    s.y = 190;
    Object.assign(s.input, { pitch: 0.16, yaw: -0.23, roll: 0.18, thr: 0.42 });
  }
  for (let i = 0; i < 0.7 / step; i++) {
    advance(a, city);
    advance(b, original);
  }
  for (const k of ['q', 'motor', 'vx', 'vy', 'vz', 'x', 'y', 'z']) assert.deepEqual(a[k], b[k]);
  assert.ok(!a.crash && !b.crash);
});
