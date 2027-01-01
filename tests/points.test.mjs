import test from 'node:test';
import assert from 'node:assert/strict';
import { advance, defaults, spawn, step } from '../dist/flight.mjs';
import { harborSolids } from '../dist/harbor.mjs';
import { missions } from '../dist/missions.mjs';
import { addPoints, earnsPoints, surfaceDistance } from '../dist/points.mjs';
import { clearance, groundHeight, heightAt } from '../dist/terrain.mjs';
import { steer } from './sticks.mjs';

const settings = { ...defaults, course: 'free', start: 'hover' };
const flat = { x: -4, z: -20 };
const peak = { x: -27, z: 36 };
const presets = [80, 142];

// The middle of a steep face of a mountain, in layout units. No other face is as near in front of it.
const mountainside = { x: -117.3, z: -261.3 };

// A place at a distance from the mountainside, straight out from it.
function besideMountain(s, distance) {
  const { x, z } = mountainside,
    height = (dx, dz) => heightAt('free', x + dx, z + dz),
    slopeX = height(0.5, 0) - height(-0.5, 0),
    slopeZ = height(0, 0.5) - height(0, -0.5),
    out = distance / Math.hypot(slopeX, 1, slopeZ);
  return {
    steepness: (Math.atan(Math.hypot(slopeX, slopeZ)) * 180) / Math.PI,
    x: x * s.scale - out * slopeX,
    y: height(0, 0) * s.scale + out,
    z: z * s.scale - out * slopeZ,
  };
}

// The points of one second at a constant distance and speed.
function pointsPerSecond(place, distance, kmh, topSpeed = defaults.topSpeed) {
  const s = Object.assign(spawn({ ...settings, topSpeed }), { vz: kmh / 3.6 });
  if (place === 'mountainside') {
    const { x, y, z } = besideMountain(s, distance);
    Object.assign(s, { x, y, z });
  } else s.y = distance; // The start is above flat ground.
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

test('the points for a second depend on the distance to the surface and on the speed', () => {
  for (const topSpeed of presets) {
    const s = spawn({ ...settings, topSpeed }),
      side = besideMountain(s, 3);
    assert.ok(side.steepness > 60);
    assert.ok(side.y - groundHeight(s, 'free', side.x, side.z) > 6);
    for (const place of ['flat', 'mountainside']) {
      assert.equal(pointsPerSecond(place, 2, 80, topSpeed), 142);
      assert.equal(pointsPerSecond(place, 3, 80, topSpeed), 124);
      assert.equal(pointsPerSecond(place, 5, 80, topSpeed), 89);
      assert.equal(pointsPerSecond(place, 2, 40, topSpeed), 36);
      assert.equal(pointsPerSecond(place, 10, 80, topSpeed), 0);
      assert.equal(pointsPerSecond(place, 2, 20.1, topSpeed), 9);
      assert.equal(pointsPerSecond(place, 2, 19.9, topSpeed), 0);
    }
  }
});

// The nearest of many points on the ground and on the solids. It is a little too far, never too near.
function sampledDistance(s, course) {
  const k = s.scale,
    reach = 10 / k,
    p = [s.x / k, s.y / k, s.z / k];
  let nearest = reach;
  const sample = (x, y, z) =>
    (nearest = Math.min(nearest, Math.hypot(x - p[0], y - p[1], z - p[2])));
  for (let x = -reach; x <= reach; x += 0.25)
    for (let z = -reach; z <= reach; z += 0.25)
      sample(p[0] + x, heightAt(course, p[0] + x, p[2] + z), p[2] + z);
  for (const b of course === 'harbor' ? harborSolids : []) {
    if (b.cables) {
      for (const [from, to] of b.cables)
        for (let t = 0; t <= 1; t += 0.001) {
          const [x, y, z] = from.map((v, i) => v + t * (to[i] - v)),
            gap = Math.hypot(x - p[0], y - p[1], z - p[2]) - 0.4;
          nearest = Math.min(nearest, gap);
        }
    } else
      sample(
        ...[
          [b.x0, b.x1],
          [b.base, b.height],
          [b.z0, b.z1],
        ].map(([low, high], i) => Math.max(low, Math.min(high, p[i]))),
      );
  }
  return nearest * k;
}

test('the distance is to the nearest ground or solid in any direction', () => {
  let seed = 39,
    sideways = 0;
  const random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  for (const course of ['free', 'harbor'])
    for (const topSpeed of presets)
      for (let n = 0; n < 60; n++) {
        const s = spawn({ ...settings, course, topSpeed }),
          // Half of the places in the harbor are near a solid, and the rest are in the hills.
          b = harborSolids[Math.floor(random() * harborSolids.length)],
          near = course === 'harbor' && n % 2,
          x = near ? b.x0 + random() * (b.x1 - b.x0) + random() * 30 - 15 : random() * 500 - 250,
          z = near ? b.z0 + random() * (b.z1 - b.z0) + random() * 30 - 15 : random() * 500 - 250;
        s.x = s.scale * (course === 'harbor' && !near ? x / 2 - 400 : x);
        s.z = s.scale * z;
        s.y = groundHeight(s, course, s.x, s.z) + random() * 15;
        if (near) s.y = s.scale * (b.base + random() * (b.height - b.base + 15));
        if (s.y < groundHeight(s, course, s.x, s.z)) continue;
        const distance = surfaceDistance(s, course),
          sampled = sampledDistance(s, course);
        assert.ok(
          distance <= sampled + 1e-9 && sampled - distance < 0.15,
          `${distance} ${sampled}`,
        );
        if (distance < 9 && distance < clearance(s, course) - 1) sideways++;
      }
  assert.ok(sideways > 40, String(sideways));
});

test('a closer, a faster and a longer flight over the slopes each earn more', () => {
  const flight = circle(40, 3);
  assert.ok(flight.slope > 100);
  assert.ok(flight.points > circle(40, 5).points * 1.2);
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
