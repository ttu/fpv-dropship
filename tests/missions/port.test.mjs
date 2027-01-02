import test from 'node:test';
import assert from 'node:assert/strict';
import { advance, step } from '../../dist/shared/flight.mjs';
import { station } from '../../dist/shared/outpost.mjs';
import { flightScore, loadScores, recordScore } from '../../dist/scores.mjs';
import { heightAt } from '../../dist/shared/terrain.mjs';
import {
  assertDistances,
  assertName,
  assertRoutes,
  assertTimeScore,
  assertTips,
  textsOf,
} from '../level-checks.mjs';
import { bests, kindOf, memoryStore, noon, settings, values } from '../score-store.mjs';
import { steer } from '../sticks.mjs';
import { spawn } from '../spawn.mjs';
import { missions } from '../../dist/missions/index.mjs';

test('the texts of Race to the Outpost name the time limit, which gets shorter', () => {
  assertName('port', '01', 'Race to the Outpost');
  const texts = textsOf('port');
  for (const [i, { seconds, task, tip }] of texts.entries()) {
    assert.ok(seconds > 0);
    assert.ok(task.includes(['02:00', '01:45', '01:25'][i]));
    if (i) assert.ok(seconds < texts[i - 1].seconds);
    assert.doesNotMatch(task + tip, /dock|gate/i);
  }
  assertDistances('port');
});
test('a crash in Race to the Outpost shows its tip', () => {
  assertTips('port', { 'Time expired': 'Time ran out. Cut through a gap between the peaks.' });
});
test('Race to the Outpost scores the time on its own lists', () => {
  assertTimeScore('port');
  assertRoutes('port', [2, 2, 2]);
});

const port = kindOf('port');
// Finds the lowest route through the peaks, with one point for each 16 units of z.
function meridianRoute() {
  const count = station.z / 16,
    xs = Array.from({ length: 61 }, (_, i) => (i - 30) * 8),
    next = [];
  let cost = xs.map((x) => (x === station.x ? 0 : 1e9));
  for (let row = count - 1; row >= 0; row--) {
    next[row] = xs.map((_, i) =>
      [i, i - 1, i + 1]
        .filter((j) => xs[j] !== undefined)
        .reduce((a, b) => (cost[b] < cost[a] ? b : a)),
    );
    cost = xs.map((x, i) => {
      const height = Math.max(
        ...[-12, 0, 12].map((dx) => heightAt(missions.port.ground, x + dx, row * 16, 1)),
      );
      return cost[next[row][i]] + height ** 2 / 20;
    });
  }
  const route = [];
  for (let row = 0, i = 30; row < count; i = next[row][i], row++) route.push(xs[i]);
  route.push(station.x);
  return (z) => {
    const at = Math.max(0, Math.min(count - 0.001, z / 16)),
      row = Math.floor(at);
    return route[row] + (route[row + 1] - route[row]) * (at - row);
  };
}
function flyToMeridian(route, speed) {
  const o = { ...settings, course: 'port', start: 'hover' },
    s = spawn(o),
    k = s.scale;
  for (let i = 0; i < 200 / step && !s.crash && !s.complete; i++) {
    if (i % 24 === 0) {
      const z = s.z / k;
      let y = station.y;
      if (station.z - z >= 120)
        for (let d = 0; d < 50; d += 5)
          y = Math.max(y, heightAt(missions.port.ground, route(z + d), z + d, 1) + 12);
      const vx = ((route(z + 30) - route(z + 10)) / 20) * speed;
      steer(
        s,
        o,
        0.8 * (route(z + (speed * 0.6) / k) * k - s.x) + 1.6 * (vx - s.vx),
        y * k - s.y - 2 * s.vy,
        1.5 * (speed - s.vz),
      );
    }
    advance(s, o);
  }
  assert.equal(s.crash, '');
  return s;
}

test('two flights to Meridian both give a score, and the faster one is the best', () => {
  const store = memoryStore(),
    route = meridianRoute();
  const [slow, fast] = [14, 18].map((speed) => flyToMeridian(route, speed));
  assert.ok(fast.time < slow.time);
  recordScore(store, port, flightScore('port', slow), noon);
  recordScore(store, port, flightScore('port', fast), noon + 1);
  assert.deepEqual(values(loadScores(store, port)), [slow.time, fast.time]);
  assert.deepEqual(bests(store, port), [fast.time, fast.time, fast.time]);
});
