import test from 'node:test';
import assert from 'node:assert/strict';
import { advance, step } from '../dist/shared/flight.mjs';
import { failedFlightTip, missions } from '../dist/missions/index.mjs';
import { orderTree } from '../dist/shared/drawing/order.mjs';
import { steer } from './sticks.mjs';
import { defaults, spawn } from './spawn.mjs';
import { nearbyBlocks } from './streets.mjs';

const topSpeeds = [80, 142];
const settings = (topSpeed) => ({ ...defaults, course: 'city', start: 'hover', topSpeed });
function landmarksNear(x, z, radius) {
  const places = [];
  missions.city.streets.nearbyBlocks(x, z, radius, ({ place }) => place && places.push(place));
  return places;
}
const near = landmarksNear(0, 220, 100);
const center = ({ x0, x1, z0, z1 }) => [(x0 + x1) / 2, (z0 + z1) / 2];
const first = (kind) =>
  near
    .filter((place) => place.kind === kind)
    .sort((a, b) => Math.hypot(...center(a)) - Math.hypot(...center(b)))[0];
const slabsOf = ({ solids }) => solids.filter((b) => b.kind === 'slab');

// Flies through points in layout units with the two sticks, without a touch.
function flyRoute(s, o, points, speed = 7) {
  speed *= Math.sqrt(s.scale / 0.5625);
  for (const [px, py, pz] of points) {
    const error = () => [px * s.scale - s.x, py * s.scale - s.y, pz * s.scale - s.z];
    for (let i = 0; Math.hypot(...error()) > 1.2; i++) {
      assert.ok(i < 60 / step, `The drone did not reach ${px} ${py} ${pz}.`);
      if (i % 24 === 0) {
        const [dx, dy, dz] = error(),
          range = Math.hypot(dx, dz) || 1,
          pace = Math.min(speed, Math.sqrt(3.6 * range), range * 0.8);
        steer(
          s,
          o,
          1.6 * ((dx / range) * pace - s.vx),
          Math.max(-4, Math.min(5, 1.2 * dy)) - 2 * s.vy,
          1.6 * ((dz / range) * pace - s.vz),
        );
      }
      advance(s, o);
      assert.equal(s.bump.count, 0, `${s.bump.reason} on the way to ${px} ${py} ${pz}`);
    }
  }
}

for (const topSpeed of topSpeeds)
  test(`at ${topSpeed} km/h, the sticks fly from the start through the park, the frame and the tunnel`, () => {
    const o = settings(topSpeed),
      s = spawn(o),
      [parkX, parkZ] = center(first('park')),
      site = first('site'),
      tunnel = first('tunnel'),
      tunnelZ = center(tunnel)[1],
      floor = slabsOf(site)[2],
      bay = (floor.x0 + center(floor)[0]) / 2,
      side = (floor.z0 + center(floor)[1]) / 2,
      y = floor.height + 6;
    flyRoute(s, o, [
      [0, 9, 70],
      [0, 9, parkZ],
      // Low over the lawn, between the trees, and back.
      [parkX, 7, parkZ],
      [0, 9, parkZ],
      // In on the south side of a floor and out on the west side.
      [0, y, parkZ],
      [bay, y, site.z0 - 8],
      [bay, y, side],
      [0, y, side],
      // Down to the road, and west through both halves of the tunnel.
      [0, 7, side],
      [0, 7, tunnelZ],
      [tunnel.x0 - 20, 7, tunnelZ],
      [-145, 7, tunnelZ],
    ]);
    assert.equal(s.crash, '');
  });

test('the sticks fly in on one side and out on the other side of at least five high floors', () => {
  const site = first('site'),
    slabs = slabsOf(site);
  assert.ok(slabs.length >= 6);
  for (const slab of slabs.slice(0, -1)) {
    const o = settings(80),
      s = spawn(o),
      side = (slab.z0 + center(slab)[1]) / 2,
      y = slab.height + 6;
    Object.assign(s, { x: (site.x0 - 12) * s.scale, y: y * s.scale, z: side * s.scale });
    flyRoute(s, o, [[site.x1 + 5, y, side]]);
  }
});

test('the first of each place is within 300 m of the start, and more follow', () => {
  for (const kind of ['park', 'site', 'tunnel']) {
    assert.ok(Math.hypot(...center(first(kind))) < 300, kind);
    for (const [x, z] of [
      [1500, 0],
      [-1500, 900],
      [0, -2000],
    ])
      assert.ok(
        landmarksNear(x, z, 500).some((place) => place.kind === kind),
        `${kind} near ${x} ${z}`,
      );
  }
});

test('the parts of a place stay in its block and do not overlap', () => {
  for (const place of landmarksNear(900, 900, 1500)) {
    for (const b of place.solids) {
      assert.ok(b.x0 < b.x1 && b.base < b.height && b.z0 < b.z1, b.kind);
      assert.ok(b.x0 >= place.x0 && b.x1 <= place.x1 && b.z0 >= place.z0 && b.z1 <= place.z1);
    }
    // This throws when two parts overlap.
    orderTree(place.solids);
  }
});

test('the drone hits every part that it sees, and each part has its own message', () => {
  const at = (b) => ({
    x: (b.x0 + b.x1) / 2,
    y: (b.base + b.height) / 2,
    z: (b.z0 + b.z1) / 2,
  });
  for (const place of near)
    for (const b of place.solids) assert.ok(missions.city.streets.obstacle(at(b)));
  for (const [kind, part, reason, tip] of [
    ['park', 'crown', 'Tree strike', /trees/],
    ['site', 'jib', 'Crane strike', /crane/],
    ['site', 'column', 'Building strike', /wider/],
    ['tunnel', 'tunnel', 'Tunnel strike', /lights/],
  ]) {
    const o = settings(80),
      s = spawn(o),
      b = first(kind).solids.find((solid) => solid.kind === part),
      { x, y } = at(b);
    // Fly north into the south side of the part.
    Object.assign(s, { x: x * s.scale, y: y * s.scale, z: b.z0 * s.scale - 1, vz: 6 });
    for (let i = 0; i < 0.4 / step && !s.bump.count; i++) advance(s, o);
    assert.equal(s.bump.reason, reason);
    assert.match(failedFlightTip({ ...s, crash: reason }, 'city'), tip);
  }
});

test('the city of Bring Them Home has no landmarks', () => {
  nearbyBlocks(0, 220, 600, ({ place, solids }) => {
    assert.ok(!place);
    for (const { kind } of solids)
      assert.ok(['tower', 'walk', 'bridge', 'pier', 'rail'].includes(kind), kind);
  });
  const { x0, x1 } = first('site');
  const s = spawn({ ...defaults, course: 'rescue', start: 'hover' });
  Object.assign(s, { x: ((x0 + x1) / 2 - 12) * s.scale, y: 20, z: 212 * s.scale });
  advance(s, { ...defaults, course: 'rescue', start: 'hover' });
  assert.equal(s.bump.reason, 'Building strike');
});
