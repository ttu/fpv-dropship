import test from 'node:test';
import assert from 'node:assert/strict';
import { advance, step } from '../dist/shared/flight.mjs';
import { beginImpact } from '../dist/shared/impact.mjs';
import { heightAt, landscape } from '../dist/shared/terrain.mjs';
import { clock, remaining } from '../dist/shared/clock.mjs';
import { mountainWind } from '../dist/shared/wind.mjs';
import { shortcut, summits } from '../dist/missions/port/ground.mjs';
import { station, cliffFoot, cliffRun } from '../dist/shared/outpost.mjs';
import { missions, missionCopy } from '../dist/missions/index.mjs';
import { limits } from '../dist/missions/port/limits.mjs';
import { standardScale } from '../dist/shared/scale.mjs';
import { flyToOutpost, openRoute } from './outpost.mjs';
import { defaults, spawn } from './spawn.mjs';

const o = { ...defaults, course: 'port', start: 'hover' };
const { peaks } = landscape(missions[o.course].ground);

test('the terrain, gusts and shear use the same summits', () => {
  for (const [x, z, height] of summits) {
    // The mountain with the shortcut has its summit on top of both cliffs.
    const split = x === shortcut.x && z > shortcut.z0 && z < shortcut.z1,
      cliffTop = split ? cliffFoot(1) + cliffRun : 0;
    for (const side of [-1, 1])
      assert.ok(Math.abs(heightAt(missions.port.ground, x + side * cliffTop, z) - height) < 1e-9);
    const high = mountainWind({ x, y: height + 1, z, time: 0, level: 1 }, peaks);
    assert.equal(high.shear, 1);
  }
  const route = [44, 58, 70, 78].map((z) =>
    mountainWind({ x: 0, y: 30, z, time: 1, level: 1 }, peaks),
  );
  assert.ok(route.every((w, i) => w.shear === 0 && (!i || w.speed > route[i - 1].speed)));
  assert.ok(
    mountainWind({ x: 0, y: 30, z: 78, time: 1, level: 3 }, peaks).speed > route.at(-1).speed,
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
test('a pilot with only the sticks finishes each level at both top speeds, and the shortcut is faster', () => {
  for (const [topSpeed, speed] of [
    [80, 17],
    [142, 30],
  ])
    for (const level of [1, 2, 3]) {
      const [gap, left, right] = ['gap', 'left', 'right'].map((way) => {
        const s = flyToOutpost({ ...o, level, topSpeed }, openRoute(way), speed);
        assert.ok(s.complete && !s.bump.count, `${topSpeed} ${level} ${way}: ${s.crash}`);
        return s.time;
      });
      const label = `${topSpeed} ${level}: ${[gap, left, right]}`;
      assert.ok(Math.min(left, right) - gap > 0.4, label);
      const { seconds } = limits[level - 1],
        margin = [2, 1.7, 1.4][level - 1];
      for (const time of [gap, left, right])
        assert.ok(Math.abs(seconds / time - margin) < 0.15, label);
    }
});
test('a slow flight reaches the outpost in time only on Easy', () => {
  for (const level of [1, 2, 3]) {
    const s = flyToOutpost({ ...o, level }, openRoute('left'), 9);
    assert.equal(s.crash, level === 1 ? '' : 'Time expired');
  }
});
test('the shortcut is about 15, 11 and 8 m wide with low ground, and the ways around it stay open', () => {
  const { x, z0, z1 } = shortcut;
  for (const level of [1, 2, 3]) {
    const highest = (from, to, z) => {
      let height = 0;
      for (let dx = from; dx <= to; dx++)
        height = Math.max(height, heightAt(missions.port.ground, x + dx, z, level));
      return height;
    };
    for (let z = z0 + 48; z <= z1 - 48; z += 4) {
      const edge = (way) => {
        let d = 0;
        while (heightAt(missions.port.ground, x + way * d, z, level) < station.y) d += 0.1;
        return d;
      };
      const metres = (edge(-1) + edge(1)) * standardScale;
      assert.ok(Math.abs(metres - [15, 11, 8][level - 1]) < 1.3, `${level} ${z}: ${metres}`);
      assert.ok(heightAt(missions.port.ground, x, z, level) < 18);
      assert.ok(highest(-66, -50, z) < station.y && highest(50, 66, z) < station.y, `${z}`);
    }
  }
});
test('time expires without a physical crash and a fresh launch resets the timer', () => {
  for (const level of [1, 2, 3]) {
    const opts = { ...o, level },
      s = spawn(opts),
      seconds = limits[level - 1].seconds;
    assert.ok(missionCopy('port', level).task.includes(clock(seconds)));
    s.time = seconds - 2 * step;
    advance(s, opts);
    assert.equal(clock(remaining(s, limits)), '00:01');
    advance(s, opts);
    assert.equal(s.crash, 'Time expired');
    assert.equal(beginImpact(s), null);
    assert.equal(remaining(s, limits), 0);
    assert.equal(remaining(spawn(opts), limits), seconds);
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
  const { tiles, spacing, stride, rows } = landscape(missions.port.ground);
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
    assert.equal(heightAt(missions.port.ground, 0, 128, level), 91 * 1.5);
    assert.equal(heightAt(missions.port.ground, -144, 1536, level), 145 * 1.5);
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
