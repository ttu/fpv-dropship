import test from 'node:test';
import assert from 'node:assert/strict';
import { advance, spawn, step, defaults } from '../dist/flight.mjs';
import { beginImpact } from '../dist/impact.mjs';
import { heightAt, landscape } from '../dist/terrain.mjs';
import { clock, remaining, sectors, mountainWind, station, summits } from '../dist/meridian.mjs';
import { missionCopy } from '../dist/missions.mjs';

const o = { ...defaults, course: 'port', start: 'hover' };
const { peaks } = landscape(o.course);

test('the terrain, gusts and shear use the same summits', () => {
  for (const [x, z, height] of summits) {
    assert.equal(heightAt('port', x, z), height);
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
    assert.equal(heightAt('port', 0, 128, level), 91 * 1.5);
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
