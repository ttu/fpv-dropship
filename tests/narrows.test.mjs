import test from 'node:test';
import assert from 'node:assert/strict';
import { advance, step } from '../dist/shared/flight.mjs';
import { heightAt } from '../dist/shared/terrain.mjs';
import { station, cliffFoot } from '../dist/shared/outpost.mjs';
import { landmarks } from '../dist/missions/narrows/landmarks.mjs';
import { narrows, waypoint } from '../dist/missions/narrows/route.mjs';
import { missions, failedFlightTip } from '../dist/missions/index.mjs';
import { limits } from '../dist/missions/narrows/limits.mjs';
import { areaWarning } from '../dist/shared/bounds.mjs';
import { layoutPoint, layoutState, standardScale } from '../dist/shared/scale.mjs';
import { flyToOutpost, routePoints } from './outpost.mjs';
import { defaults, spawn } from './spawn.mjs';

const routes = ['slot', 'valley'];
test('a pilot with only the sticks finishes each level by the slot and by the valley, and the slot is faster', () => {
  for (const level of [1, 2, 3]) {
    const [slot, valley] = routes.map((way) =>
      flyToOutpost({ ...defaults, course: 'narrows', level }, routePoints(way), 17, (s) =>
        assert.equal(areaWarning(s), ''),
      ),
    );
    for (const s of [slot, valley]) assert.ok(s.complete && !s.bump.count, s.crash);
    assert.ok(valley.time - slot.time > 5);
    const { seconds } = limits[level - 1],
      margin = [2, 1.7, 1.4][level - 1];
    for (const { time } of [slot, valley])
      assert.ok(Math.abs(seconds / time - margin) < 0.2, `${level}: ${seconds / time}`);
  }
});
test('a pilot finishes each level by both routes at the original top speed', () => {
  for (const level of [1, 2, 3])
    for (const way of routes) {
      const o = { ...defaults, course: 'narrows', level, topSpeed: 142 },
        s = flyToOutpost(o, routePoints(way), 30);
      assert.ok(s.complete && !s.bump.count, s.crash);
    }
});
test('a slow flight to the outpost runs out of time on Medium and Hard', () => {
  for (const level of [2, 3]) {
    const s = flyToOutpost({ ...defaults, course: 'narrows', level }, routePoints('valley'), 9);
    assert.equal(s.crash, 'Time expired');
  }
});
test('the narrow passes are about 15, 11 and 8 m wide between steep cliffs', () => {
  for (const level of [1, 2, 3])
    for (const { x, z0, z1 } of narrows)
      for (let z = z0; z <= z1; z += 8)
        for (const y of [26, 38, 50]) {
          const edge = (way) => {
            let d = 0;
            while (heightAt(missions.narrows.ground, x + way * d, z, level) < y) d += 0.1;
            return d;
          };
          const metres = (edge(-1) + edge(1)) * standardScale;
          assert.ok(Math.abs(metres - [15, 11, 8][level - 1]) < 1.3, `${level} ${z}: ${metres}`);
        }
});
// Finds if a flight at one height can get from the start to the reach of the outpost.
function opensAt(height, level) {
  const cell = 2,
    { radius } = limits[level - 1],
    seen = new Set(['0,0']),
    open = [[0, 0]];
  while (open.length) {
    const [i, j] = open.pop();
    if (Math.hypot(i * cell - station.x, height - station.y, j * cell - station.z) <= radius)
      return true;
    for (const [a, b] of [
      [i, j + 1],
      [i + 1, j],
      [i - 1, j],
      [i, j - 1],
    ]) {
      const key = a + ',' + b;
      if (seen.has(key) || Math.abs(a * cell) > 550 || Math.abs(j * cell) > 1920) continue;
      seen.add(key);
      if (heightAt(missions.narrows.ground, a * cell, b * cell, level) < height) open.push([a, b]);
    }
  }
  return false;
}
test('no flight at one height gets to the outpost', () => {
  for (const level of [1, 2, 3]) {
    const highest = station.y + limits[level - 1].radius;
    // A lower flight meets the same ridges, so the highest one decides.
    for (const height of [station.y, highest]) assert.ok(!opensAt(height, level));
  }
});
// True when no ground is between the pilot and the point.
function sees(s, p) {
  for (let i = 1; i < 100; i++) {
    const t = i / 100,
      at = (axis) => s[axis] + (p[axis] - s[axis]) * t;
    if (heightAt(missions.narrows.ground, at('x'), at('z'), s.level) > at('y')) return false;
  }
  return true;
}
// Projects a point as the camera does on a 360x740 phone, above the instruments.
function onPhone(s, { x, y, z }) {
  const tilt = (defaults.tilt * Math.PI) / 180,
    f = (360 * 1.31) / (2 * Math.tan((defaults.view * Math.PI) / 360)),
    to = [x - s.x, y - s.y, z - s.z],
    along = (axis) => axis.reduce((sum, v, i) => sum + v * to[i], 0),
    up = along(s.up),
    ahead = along(s.fwd),
    depth = ahead * Math.cos(tilt) + up * Math.sin(tilt),
    height = (f * (up * Math.cos(tilt) - ahead * Math.sin(tilt))) / depth;
  return depth > 0 && Math.abs(f * along(s.right)) < 180 * depth && height > -140 && height < 280;
}
test('on Easy, the pilot sees the lights of each pass on a phone at least 3 seconds before it', () => {
  for (const way of routes) {
    const track = [];
    flyToOutpost({ ...defaults, course: 'narrows' }, routePoints(way), 17, (s) => {
      if (Math.round(s.time / step) % 24 === 0) track.push(layoutState(s));
    });
    for (const pass of way === 'slot' ? narrows : narrows.filter((_, i) => i !== 1)) {
      const arrival = track.find(({ z }) => z >= pass.z0).time,
        seen = track.find(
          (s) =>
            s.time > arrival - 7 &&
            [-1, 1].every((side) => {
              const light = { x: pass.x + side * cliffFoot(1), y: 74, z: pass.z0 - 2 };
              return sees(s, light) && onPhone(s, light);
            }),
        );
      assert.ok(seen && arrival - seen.time >= 3, `${way} ${pass.z0}`);
    }
  }
});
test('on Easy, the pilot sees the place of each big turn 2.5 seconds before it', () => {
  for (const way of routes) {
    const points = routePoints(way),
      track = [];
    flyToOutpost({ ...defaults, course: 'narrows' }, points, 17, (s) => track.push(layoutPoint(s)));
    for (let i = 1; i < points.length - 1; i++) {
      const heading = (n) =>
        Math.atan2(points[n + 1][0] - points[n][0], points[n + 1][1] - points[n][1]);
      if (Math.abs(heading(i) - heading(i - 1)) < 0.4) continue;
      const [x, z] = points[i],
        distances = track.map((p) => Math.hypot(p.x - x, p.z - z)),
        turn = distances.indexOf(Math.min(...distances)),
        before = track[Math.round(turn - 2.5 / step)];
      assert.ok(sees({ ...before, level: 1 }, track[turn]), `${way} at ${x}, ${z}`);
    }
  }
});
test('the marker leads from the start through the first pass without contact, and then to the outpost', () => {
  for (const level of [1, 2, 3]) {
    const o = { ...defaults, course: 'narrows', level },
      start = waypoint(layoutState(spawn(o)));
    assert.ok(Math.abs(start.x - narrows[0].x) < 1 && start.z === narrows[0].z0);
    let passed = false;
    flyToOutpost(
      o,
      [
        [0, 0],
        [start.x, start.z],
        [start.x, narrows[0].z1],
      ],
      17,
      (s) => {
        passed ||= waypoint(layoutState(s)) === station;
        if (!passed) assert.equal(s.bump.count, 0);
      },
    );
    assert.ok(passed);
  }
});
test('the landmarks stand on the ground and stop the ship', () => {
  for (const { strike, x, y, z, boxes } of landmarks) {
    for (const level of [1, 2, 3])
      for (const [x0, x1, y0, , z0, z1] of boxes.filter((box) => box[2] === 0))
        for (const dx of [x0, x1])
          for (const dz of [z0, z1]) {
            const ground = heightAt(missions.narrows.ground, x + dx, z + dz, level);
            assert.ok(ground >= y + y0 && ground < y + 11, `${strike}: ${ground}`);
          }
    const [x0, , y0, y1, z0, z1] = boxes[0],
      o = { ...defaults, course: 'narrows', start: 'hover' },
      s = spawn(o),
      k = s.scale;
    Object.assign(s, {
      x: (x + x0 - 4) * k,
      y: (y + Math.min(40, (y0 + y1) * 0.8)) * k,
      z: (z + (z0 + z1) / 2) * k,
      vx: 20,
    });
    for (let i = 0; i < 0.5 / step && !s.crash; i++) advance(s, o);
    assert.equal(s.crash, strike);
    assert.match(failedFlightTip(s, 'narrows'), /radio tower and the wreck/);
  }
});
