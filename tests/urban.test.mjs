import test from 'node:test';
import assert from 'node:assert/strict';
import { advance, step } from '../dist/shared/flight.mjs';
import { navigation } from '../dist/shared/navigation.mjs';
import { heightAt } from '../dist/shared/terrain.mjs';
import { beginImpact } from '../dist/shared/impact.mjs';
import { defaults, spawn } from './spawn.mjs';
import { nearbyBlocks, urbanContact } from './streets.mjs';
import { missions } from '../dist/missions/index.mjs';

const city = { ...defaults, course: 'city' };
const at = (x, y, z) => urbanContact({ x, y, z });

test('each start is clear and the launch avenue runs underneath several bridges', () => {
  for (const start of ['pad', 'hover', 'cruise']) {
    const o = { ...city, start },
      s = spawn(o);
    assert.equal(urbanContact(s), '');
    assert.equal(s.defence, null);
    assert.equal(heightAt(missions.city.ground, s.x, s.z), 0);
    advance(s, o);
    assert.equal(s.crash, '');
  }
  const s = spawn(city);
  for (let i = 0; i < 55 / step; i++) advance(s, city);
  assert.equal(s.crash, '');
  assert.ok(s.z > 700 && !s.complete);
  const nav = navigation(s);
  assert.equal(nav.kmh, 3.6 * Math.hypot(s.vx, s.vy, s.vz));
  assert.equal(nav.height, s.y);
});

test('the truss, viaduct, pillars and skywalk have open space above and below', () => {
  assert.equal(at(0, 14.8, 40), '');
  assert.equal(at(0, 14.9, 40), 'Bridge strike');
  assert.equal(at(0, 19.2, 40), '');
  assert.equal(at(-18, 10, 40), 'Pillar strike');
  assert.equal(at(18, 10, 40), 'Pillar strike');
  assert.equal(at(144, 26, 40), '');
  assert.equal(at(144, 30, 40), 'Bridge strike');
  assert.equal(at(144, 33, 40), '');
  assert.equal(at(0, 42, 60), '');
  assert.equal(at(0, 45, 60), 'Bridge strike');
  assert.equal(at(0, 50, 60), '');
});

test('fly between the towers, clear a rooftop and trigger physical impacts', () => {
  assert.equal(at(40, 8, 68), '');
  assert.equal(at(25, 121, 68), '');
  for (const [x, y, z, reason] of [
    [25, 15, 68, 'Building strike'],
    [0, 16, 40, 'Bridge strike'],
    [-18, 9, 40, 'Pillar strike'],
  ]) {
    const s = spawn(city),
      k = s.scale;
    Object.assign(s, { x: x * k, y: y * k, z: z * k });
    advance(s, city);
    assert.equal(s.bump.reason, reason);
    assert.ok(!s.crash);
    assert.equal(beginImpact(s), null);
  }
});

test('the rendered city and collision boxes agree after flying several districts away', () => {
  const collect = (x, z) => {
    const boxes = [];
    nearbyBlocks(x, z, 100, (b) => boxes.push(...b.solids));
    return boxes;
  };
  const original = collect(-832, 1327);
  assert.ok(original.filter((b) => b.kind === 'tower' && b.height >= 80).length > 12);
  for (const b of original)
    assert.ok(at((b.x0 + b.x1) / 2, (b.base + b.height) / 2, (b.z0 + b.z1) / 2));
  for (let i = 0; i < 24; i++) collect(500 * i, 1234 * i);
  assert.deepEqual(collect(-832, 1327), original);
});

test('city uses the same FPV stick response as the chase', () => {
  const chase = { ...defaults, course: 'courier', start: 'hover' },
    a = spawn({ ...city, start: 'hover' }),
    b = spawn(chase);
  for (const s of [a, b]) Object.assign(s.input, { pitch: 0.12, roll: -0.2, yaw: 0.15, thr: 0.37 });
  for (let i = 0; i < 120; i++) {
    advance(a, city);
    advance(b, chase);
  }
  for (const key of ['vx', 'vy', 'vz', 'q', 'motor']) assert.deepEqual(a[key], b[key]);
});
