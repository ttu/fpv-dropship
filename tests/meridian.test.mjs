import test from 'node:test';
import assert from 'node:assert/strict';
import { advance, spawn, step, defaults } from '../dist/flight.mjs';
import { beginImpact } from '../dist/impact.mjs';
import { heightAt, landscape } from '../dist/terrain.mjs';
import {
  clock,
  cliffFoot,
  landmarks,
  mountainWind,
  narrows,
  remaining,
  sectors,
  station,
  summits,
  waypoint,
} from '../dist/meridian.mjs';
import { failedFlightTip, missionCopy } from '../dist/missions.mjs';
import { areaWarning } from '../dist/bounds.mjs';
import { layoutPoint, layoutState, standardScale } from '../dist/scale.mjs';
import { flyToOutpost, routePoints } from './outpost.mjs';

const o = { ...defaults, course: 'port', start: 'hover' };
const { peaks } = landscape(o.course);

test('the terrain, gusts and shear use the same summits', () => {
  for (const [x, z, height] of summits) {
    assert.equal(heightAt('port', x, z), height);
    const high = mountainWind({ x, y: height + 1, z, time: 0, level: 1 }, peaks);
    assert.equal(high.shear, 1);
  }
  const route = [-20, -36, -50, -60].map((z) =>
    mountainWind({ x: 0, y: 30, z, time: 1, level: 1 }, peaks),
  );
  assert.ok(route.every((w, i) => w.shear === 0 && (!i || w.speed > route[i - 1].speed)));
  assert.ok(
    mountainWind({ x: 0, y: 30, z: -60, time: 1, level: 3 }, peaks).speed > route.at(-1).speed,
  );
});
test('Meridian keeps full acro rates in the jet while gusts still rotate and push the craft', () => {
  for (const model of ['actual', 'betaflight'])
    for (const level of [1, 2, 3]) {
      function response(course, stick) {
        const opts = { ...o, course, model, level },
          s = spawn(opts);
        s.y = 125;
        Object.assign(s.input, { roll: stick, pitch: stick, yaw: stick });
        advance(s, opts);
        return s;
      }
      // Compare the stick contribution at the same instant, removing only
      // the gust measured with centered sticks. Avoid servo saturation.
      const gust = response('port', 0),
        calm = response('valley', 0);
      assert.ok(gust.vx > 0 && gust.r > 0 && gust.p > 0);
      for (const stick of [-0.22, 0.22]) {
        const high = response('port', stick),
          low = response('valley', stick);
        for (const axis of ['p', 'r', 'yaw']) {
          assert.ok(Math.abs(high[axis] - gust[axis] - (low[axis] - calm[axis])) < 1e-10);
        }
      }
    }
});
test('time expires without a physical crash and a fresh launch resets the timer', () => {
  for (const level of [1, 2, 3]) {
    const opts = { ...o, level },
      s = spawn(opts),
      seconds = sectors[level - 1].seconds;
    assert.ok(missionCopy('port', level).task.includes(clock(seconds)));
    s.time = seconds - 2 * step;
    advance(s, opts);
    assert.equal(clock(remaining(s)), '00:01');
    advance(s, opts);
    assert.equal(s.crash, 'Time expired');
    assert.equal(beginImpact(s, 'port'), null);
    assert.equal(remaining(s), 0);
    assert.equal(remaining(spawn(opts)), seconds);
  }
});
test('a wide flyby can turn back and reach the station at speed from either side', () => {
  const k = spawn(o).scale;
  const target = { x: station.x * k, y: station.y * k, z: station.z * k };
  const wide = Object.assign(spawn(o), target, { x: target.x + 70 * k, vz: 17 });
  advance(wide, o);
  assert.ok(!wide.crash && !wide.complete);
  for (const sign of [-1, 1]) {
    const s = Object.assign(spawn(o), target, { z: target.z + sign * 32.01 * k, vz: -sign * 19 });
    advance(s, o);
    assert.ok(s.complete && !s.crash);
  }
});

test('Meridian has continuous sloping terrain all the way to the distant station', () => {
  const { tiles, spacing, stride, rows } = landscape('port');
  assert.equal(station.z, 4 * 448);
  assert.equal(tiles.length, (stride - 1) * (rows.length - 1));
  assert.ok(tiles.at(-1).z > station.z + spacing);
  for (const tile of tiles) for (const { nx, nz } of tile.faces) assert.ok(Math.hypot(nx, nz) > 0);
});
test('a ground start holds against the wind until the pilot takes off', () => {
  const opts = { ...o, start: 'pad' },
    s = spawn(opts);
  for (let i = 0; i < 2 / step; i++) advance(s, opts);
  assert.ok(s.ground && !s.crash);
  s.input.thr = 0.45;
  for (let i = 0; i < 1 / step; i++) advance(s, opts);
  assert.ok(!s.ground && !s.crash && s.y > 1);
});

test('taller Meridian peaks shelter low flight and leave a higher band before the jet', () => {
  for (const level of [1, 2, 3]) {
    assert.equal(heightAt('port', -32, 304, level), 92 * 1.5);
    assert.equal(heightAt('port', -144, 1536, level), 145 * 1.5);
    const wind = (x, y, z) => mountainWind({ x, y, z, time: 1, level }, peaks);
    const low = wind(54, 24, 128),
      high = wind(54, 80, 128);
    assert.ok(low.speed > 1 && low.speed < high.speed);
    assert.ok(low.exposure < high.exposure);
    assert.equal(wind(0, 79, 0).shear, 0);
    assert.equal(wind(0, 104, 0).shear, 0.5);
    assert.equal(wind(0, 128, 0).shear, 1);
    assert.equal(wind(0, 137, 128).shear, 1);
  }
});

const routes = ['slot', 'valley'];
test('a pilot with only the sticks finishes each level by the slot and by the valley, and the slot is faster', () => {
  for (const level of [1, 2, 3]) {
    const [slot, valley] = routes.map((way) =>
      flyToOutpost({ ...defaults, course: 'port', level }, routePoints(way), 17, (s) =>
        assert.equal(areaWarning(s), ''),
      ),
    );
    for (const s of [slot, valley]) assert.ok(s.complete && !s.bump.count, s.crash);
    assert.ok(valley.time - slot.time > 5);
    const { seconds } = sectors[level - 1],
      margin = [2, 1.7, 1.4][level - 1];
    for (const { time } of [slot, valley])
      assert.ok(Math.abs(seconds / time - margin) < 0.2, `${level}: ${seconds / time}`);
  }
});
test('a pilot finishes each level by both routes at the original top speed', () => {
  for (const level of [1, 2, 3])
    for (const way of routes) {
      const o = { ...defaults, course: 'port', level, topSpeed: 142 },
        s = flyToOutpost(o, routePoints(way), 30);
      assert.ok(s.complete && !s.bump.count, s.crash);
    }
});
test('a slow flight to the outpost runs out of time on Medium and Hard', () => {
  for (const level of [2, 3]) {
    const s = flyToOutpost({ ...defaults, course: 'port', level }, routePoints('valley'), 9);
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
            while (heightAt('port', x + way * d, z, level) < y) d += 0.1;
            return d;
          };
          const metres = (edge(-1) + edge(1)) * standardScale;
          assert.ok(Math.abs(metres - [15, 11, 8][level - 1]) < 1.3, `${level} ${z}: ${metres}`);
        }
});
// Finds if a flight at one height can get from the start to the reach of the outpost.
function opensAt(height, level) {
  const cell = 2,
    { radius } = sectors[level - 1],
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
      if (heightAt('port', a * cell, b * cell, level) < height) open.push([a, b]);
    }
  }
  return false;
}
test('no flight at one height gets to the outpost', () => {
  for (const level of [1, 2, 3]) {
    const highest = station.y + sectors[level - 1].radius;
    // A lower flight meets the same ridges, so the highest one decides.
    for (const height of [station.y, highest]) assert.ok(!opensAt(height, level));
  }
});
// True when no ground is between the pilot and the point.
function sees(s, p) {
  for (let i = 1; i < 100; i++) {
    const t = i / 100,
      at = (axis) => s[axis] + (p[axis] - s[axis]) * t;
    if (heightAt('port', at('x'), at('z'), s.level) > at('y')) return false;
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
    flyToOutpost({ ...defaults, course: 'port' }, routePoints(way), 17, (s) => {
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
    flyToOutpost({ ...defaults, course: 'port' }, points, 17, (s) => track.push(layoutPoint(s)));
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
    const o = { ...defaults, course: 'port', level },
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
            const ground = heightAt('port', x + dx, z + dz, level);
            assert.ok(ground >= y + y0 && ground < y + 11, `${strike}: ${ground}`);
          }
    const [x0, , y0, y1, z0, z1] = boxes[0],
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
    assert.match(failedFlightTip(s, 'port'), /radio tower and the wreck/);
  }
});
