import test from 'node:test';
import assert from 'node:assert/strict';
import { advance, defaults, spawn, step } from '../dist/flight.mjs';
import {
  canyonBridges,
  canyonCenter,
  harborObstacle,
  harborSolids,
  railX,
  waters,
} from '../dist/harbor.mjs';
import { addPoints } from '../dist/points.mjs';
import { farToNear, harborScene, hides } from '../dist/scenery.mjs';
import { heightAt } from '../dist/terrain.mjs';
import { steer } from './sticks.mjs';

const speeds = [80, 142];
const options = (changes) => ({ ...defaults, course: 'harbor', start: 'hover', ...changes });
const obstacleAt = (x, y, z) => harborObstacle({ x, y, z })?.reason ?? '';
const clamp = (v, limit) => Math.max(-limit, Math.min(limit, v));

// Places a new drone in layout units. A flight then uses only the sticks.
function hoverAt(o, [x, y, z]) {
  const s = spawn(o);
  return Object.assign(s, { x: x * s.scale, y: y * s.scale, z: z * s.scale });
}
// Flies through the points in layout units and returns the drone and the lowest and highest height.
function flyRoute(o, points, speed = 12) {
  const s = hoverAt(o, points[0]),
    k = s.scale;
  let target = 1;
  for (let i = 0; i < 300 / step && target < points.length; i++) {
    if (i % 24 === 0) {
      const [x, y, z] = points[target].map((v) => v * k),
        dx = x - s.x,
        dz = z - s.z,
        rest = Math.hypot(dx, dz);
      if (rest < 6 * k) {
        target++;
        continue;
      }
      steer(
        s,
        o,
        clamp(1.5 * ((dx / rest) * speed - s.vx), 9),
        clamp(2 * (y - s.y) - 2.5 * s.vy, 7),
        clamp(1.5 * ((dz / rest) * speed - s.vz), 9),
      );
    }
    advance(s, o);
    addPoints(s, 'harbor', step);
    assert.equal(s.bump.count, 0, `${s.bump.reason} at ${[s.x / k, s.y / k, s.z / k]}`);
    assert.equal(s.crash, '');
  }
  assert.equal(target, points.length, 'The flight did not reach the end of the route.');
  return s;
}

test('each start is in an avenue between tall buildings, with open water ahead', () => {
  const towers = harborSolids.filter((b) => b.kind === 'tower' && b.height > 80);
  for (const topSpeed of speeds)
    for (const start of ['pad', 'hover', 'cruise']) {
      const o = options({ start, topSpeed }),
        s = spawn(o),
        x = s.x / s.scale,
        z = s.z / s.scale;
      for (const side of [-1, 1])
        assert.ok(
          towers.some((b) => {
            const gap = side < 0 ? x - b.x1 : b.x0 - x;
            return gap > 10 && gap < 30 && b.z0 < z + 20 && b.z1 > z + 20;
          }),
        );
      const shore = Math.min(...waters[0].map((point) => point[1]));
      assert.ok(s.fwd[2] > 0.9 && shore > z && shore - z < 150);
      for (let i = 0; i < 30 / step; i++) advance(s, o);
      assert.equal(s.crash, '');
      assert.equal(s.bump.count, 0);
    }
});

test('without input, the flying start leads over the water to the end of the flight area', () => {
  for (const topSpeed of speeds) {
    const o = options({ start: 'cruise', topSpeed }),
      s = spawn(o);
    for (let i = 0; i < 90 / step && !s.crash; i++) advance(s, o);
    assert.equal(s.crash, 'Outside flight area');
    assert.equal(s.bump.count, 0);
    assert.ok(s.z / s.scale > 549 && s.time > 40);
  }
});

test('a pilot can fly under each tall bridge, between the two decks and over the cables', () => {
  for (const topSpeed of speeds) {
    const o = options({ topSpeed });
    for (const x of [-120, 40, 180])
      flyRoute(o, [
        [x, 20, -170],
        [x, 20, -50],
      ]);
    for (const y of [16, 45, 66])
      flyRoute(o, [
        [0, y, 110],
        [0, y, 230],
      ]);
    flyRoute(o, [
      [40, 134, -190],
      [40, 134, -30],
    ]);
  }
});

test('a pilot can follow the train track across the harbor, above it and below it', () => {
  for (const topSpeed of speeds) {
    const o = options({ topSpeed });
    flyRoute(o, [
      [railX, 27, -500],
      [railX, 27, -90],
      [railX, 32, -56],
      [railX, 31, 112],
      [railX, 26, 146],
      [railX, 26, 500],
    ]);
    flyRoute(o, [
      [railX - 8, 9, -500],
      [railX - 8, 9, 500],
    ]);
  }
});

test('a pilot can fly through the whole canyon under its bridges, low and high, both ways', () => {
  for (const topSpeed of speeds)
    for (const [height, speed, way] of [
      [6, 12, 1],
      [30, 16, 1],
      [18, 12, -1],
    ]) {
      const route = Array.from({ length: 36 }, (_, i) => {
        const z = way * (-420 + i * 24);
        return [canyonCenter(z), height, z];
      });
      flyRoute(options({ topSpeed }), route, speed);
    }
});

test('each canyon bridge reaches from rim to rim, high above the river', () => {
  for (const { z0, z1, base } of canyonBridges) {
    const z = (z0 + z1) / 2,
      deck = harborSolids.find((b) => b.kind === 'truss' && b.x1 < -240 && b.z0 > z0 && b.z1 < z1);
    assert.equal(deck.base, base);
    for (const x of [deck.x0 + 1, deck.x1 - 1])
      for (const side of [z0 + 0.01, z, z1 - 0.01])
        assert.ok(Math.abs(heightAt('harbor', x, side) - base) < 1e-9);
    assert.equal(heightAt('harbor', canyonCenter(z), z), 0);
    // No rock comes up through the deck.
    for (let x = deck.x0; x <= deck.x1; x++) assert.ok(heightAt('harbor', x, z) <= base + 1e-9);
  }
});

test('the canyon walls stop the drone at the drawn rock', () => {
  for (const topSpeed of speeds)
    for (const side of [-1, 1]) {
      const o = options({ topSpeed }),
        s = hoverAt(o, [canyonCenter(90), 24, 90]),
        k = s.scale;
      for (let i = 0; i < 20 / step && !s.bump.count; i++) {
        if (i % 24 === 0) steer(s, o, side * 5 - s.vx, 2 * (24 * k - s.y) - 2.5 * s.vy, -s.vz);
        advance(s, o);
      }
      assert.equal(s.bump.reason, 'Terrain impact');
      assert.ok(Math.abs(s.x / k - canyonCenter(90)) < 48);
      const gap = s.y - k * heightAt('harbor', s.x / k, s.z / k);
      assert.ok(gap > 0.13 && gap < 0.3 * k + 0.3, String(gap));
    }
});

test('water, bridges, train, cables and towers stop the drone', () => {
  const hits = [
    [[0, 20, -110], [0, 1, 0], 'Bridge strike'],
    [[-60, 20, -150], [0, 0, 1], 'Pillar strike'],
    [[0, 45, 170], [0, 1, 0], 'Bridge strike'],
    [[railX, 40, 30], [0, -1, 0], 'Train strike'],
    [[railX, 40, 300], [0, -1, 0], 'Bridge strike'],
    [[380, 40, -50], [1, 0, 0], 'Building strike'],
    [[272, 40, 2], [0, -1, 0], 'Cargo strike'],
    [[-10, 80, -140], [0, 0, 1], 'Cable strike'],
    [[-10, 80, -80], [0, 0, -1], 'Cable strike'],
  ];
  for (const topSpeed of speeds)
    for (const [from, direction, reason] of hits) {
      const o = options({ topSpeed }),
        s = hoverAt(o, from);
      if (reason === 'Cable strike') {
        // Aim at one cable: the plane of the cables is open between them.
        const cable = harborSolids
          .filter((b) => b.cables && b.x0 < -10 && b.x1 > -10)
          .flatMap((b) => b.cables)[2];
        const t = (-10 - cable[0][0]) / (cable[1][0] - cable[0][0]);
        s.y = (cable[0][1] + t * (cable[1][1] - cable[0][1])) * s.scale;
      }
      const height = s.y;
      for (let i = 0; i < 12 / step && !s.bump.count; i++) {
        if (i % 24 === 0)
          steer(
            s,
            o,
            4 * direction[0] - s.vx,
            direction[1] ? 4 * direction[1] - s.vy : 2 * (height - s.y) - 2.5 * s.vy,
            4 * direction[2] - s.vz,
          );
        advance(s, o);
      }
      assert.equal(
        s.bump.reason,
        reason,
        `from ${from} at ${[s.x, s.y, s.z].map((v) => v / s.scale)}`,
      );
      assert.equal(harborObstacle(s), null, 'The contact moves the drone out of the solid.');
    }
  const o = options({ start: 'hover' }),
    s = hoverAt(o, [0, 30, 0]);
  s.input.thr = 0;
  for (let i = 0; i < 5 / step && !s.bump.count; i++) advance(s, o);
  assert.equal(s.bump.reason, 'Ground impact');
});

test('every solid stops the drone where it is drawn', () => {
  for (const { cables, x0, x1, z0, z1, base, height } of harborSolids) {
    if (cables)
      for (const [a, b] of cables) {
        const [x, y, z] = a.map((v, i) => 0.6 * v + 0.4 * b[i]);
        assert.equal(obstacleAt(x, y + 0.1, z), 'Cable strike');
      }
    else assert.ok(obstacleAt((x0 + x1) / 2, (base + height) / 2, (z0 + z1) / 2));
  }
});

// A repeatable sequence of numbers from 0 to 1.
function sequence(seed) {
  return () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
}
// The part of a line inside the bounds of an item, or null.
function crossing({ x0, x1, base, height, z0, z1 }, eye, ray) {
  let from = 0,
    to = Infinity;
  for (const [p, d, lo, hi] of [
    [eye.x, ray[0], x0, x1],
    [eye.y, ray[1], base, height],
    [eye.z, ray[2], z0, z1],
  ]) {
    const a = (lo - p) / d,
      b = (hi - p) / d;
    from = Math.max(from, Math.min(a, b));
    to = Math.min(to, Math.max(a, b));
  }
  return to - from > 1e-9 ? [from, to] : null;
}

test('from any place, nearer scenery is drawn after the scenery behind it', () => {
  const random = sequence(27);
  let pairs = 0;
  for (let n = 0; n < 150; n++) {
    const eye = {
      x: random() * 1100 - 550,
      y: random() ** 2 * 200,
      z: random() * 1100 - 550,
    };
    const items = [];
    farToNear(
      harborScene(),
      eye,
      () => true,
      (item) => items.push(item),
    );
    for (let i = 0; i < 40; i++) {
      const ray = [random() - 0.5, (random() - 0.5) * 0.5, random() - 0.5];
      const hits = items.map((item) => crossing(item, eye, ray)).filter(Boolean);
      for (let j = 1; j < hits.length; j++, pairs++)
        assert.ok(hits[j][1] <= hits[j - 1][0] + 1e-6, 'drawn in the wrong order');
    }
  }
  assert.ok(pairs > 3000, String(pairs));
});

test('scenery that is left out behind a tower is completely behind it', () => {
  const random = sequence(5),
    towers = harborSolids.filter((b) => b.kind === 'tower');
  let left = 0;
  for (let n = 0; n < 60; n++) {
    const eye = { x: random() * 400 - 200, y: 2 + random() * 60, z: -random() * 160 - 290 };
    if (obstacleAt(eye.x, eye.y, eye.z)) continue;
    for (const tower of towers) {
      assert.ok(!hides(tower, eye, tower));
      for (const item of harborSolids) {
        if (!hides(tower, eye, item)) continue;
        left++;
        for (let i = 0; i < 5; i++) {
          const ray = [
            item.x0 + random() * (item.x1 - item.x0) - eye.x,
            item.base + random() * (item.height - item.base) - eye.y,
            item.z0 + random() * (item.z1 - item.z0) - eye.z,
          ];
          assert.ok(crossing(tower, eye, ray)?.[0] < 1);
        }
      }
    }
  }
  assert.ok(left > 1000, String(left));
});

test('points rise close to the water, a bridge, a roof and a canyon wall, and stop far from them', () => {
  // The canyon floor is more than 10 m below this route, so only the wall is near.
  const wall = (offset) =>
    [-136, -126, -116, -106, -96].map((z) => [canyonCenter(z) + offset, 24, z]);
  const along = (x, y) => [
    [x, y, -150],
    [x, y, -70],
  ];
  const roof = (y) => [
    [484, y, -80],
    [484, y, 50],
  ];
  for (const topSpeed of speeds) {
    const o = options({ topSpeed }),
      k = spawn(o).scale,
      pointsOf = (route) => flyRoute(o, route, 12).points;
    assert.ok(pointsOf(along(0, 6)) > pointsOf(along(0, 12)));
    assert.ok(pointsOf(along(0, 43 + 3 / k)) > 50, 'over the deck');
    assert.ok(pointsOf(along(0, 40 - 3 / k)) > 50, 'under the deck');
    assert.ok(pointsOf(roof(154 + 3 / k)) > 50, 'over a roof');
    assert.equal(pointsOf(roof(154 + 14 / k)), 0);
    assert.ok(pointsOf(wall(30)) > 50, 'beside a canyon wall');
    assert.equal(pointsOf(wall(0)), 0);
  }
});

test('a slide on a roof earns nothing after the touch', () => {
  const o = options(),
    s = hoverAt(o, [484, 154, 0]);
  s.y += 1;
  s.input.thr = 0;
  for (let i = 0; i < 1 / step && !s.bump.count; i++) advance(s, o);
  assert.equal(s.bump.reason, 'Building strike');
  let fast = 0;
  for (let i = 0; i < 1.5 / step; i++) {
    if (i % 24 === 0) steer(s, o, 0, -3, 8);
    advance(s, o);
    addPoints(s, 'harbor', step);
    if (s.vz * 3.6 > 20) fast += step;
  }
  assert.ok(fast > 0.3, String(fast));
  assert.equal(s.crash, '');
  assert.equal(s.points, 0);
});
