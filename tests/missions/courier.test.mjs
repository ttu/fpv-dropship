import test from 'node:test';
import assert from 'node:assert/strict';
import { chases } from '../../dist/missions/courier/chases.mjs';
import { advance, step } from '../../dist/shared/flight.mjs';
import { navigation } from '../../dist/shared/navigation.mjs';
import { flightScore, recordScore } from '../../dist/scores.mjs';
import {
  assertDistances,
  assertName,
  assertRoutes,
  assertTips,
  textsOf,
} from '../level-checks.mjs';
import { bests, kindOf, memoryStore, noon, settings } from '../score-store.mjs';
import { defaults, spawn } from '../spawn.mjs';

test('the texts of Follow the Leader name the range, and the flight starts inside it', () => {
  assertName('courier', '05', 'Follow the Leader');
  for (const [i, { seconds, range, task }] of textsOf('courier').entries()) {
    assert.ok(seconds > 0 && task.includes(range + ' m'));
    const s = spawn({ ...defaults, course: 'courier', level: i + 1 });
    assert.ok(navigation(s).range < range);
  }
  assertDistances('courier', (s) => chases[s.level - 1].range * s.scale);
});
test('a crash in Follow the Leader shows its tip', () => {
  assertTips('courier', {
    'Ground impact': 'Add throttle as you bank to hold altitude.',
    'Bridge strike': 'Dive with the leader and aim below the lit edge.',
    'Railway strike': 'Fly beside the railway, like the leader.',
    'Pillar strike': 'Fly beside the railway, like the leader.',
  });
});
test('Follow the Leader also gives a score for a crash, and there longer is better', () => {
  const o = { ...settings, course: 'courier' },
    crashed = spawn(o);
  crashed.input.thr = 1; // A climb loses the courier.
  for (let i = 0; i < 60 / step && !crashed.crash; i++) advance(crashed, o);
  assert.ok(crashed.crash);
  assert.equal(flightScore('courier', crashed), crashed.time);
  const flying = { time: 20, crash: '' };
  assert.equal(flightScore('courier', flying), null);
  assert.equal(flightScore('courier', { ...flying, complete: true }), 20);
  const store = memoryStore(),
    courier = kindOf('courier');
  for (const time of [12, 75, 30]) recordScore(store, courier, time, noon);
  assert.deepEqual(bests(store, courier), [75, 75, 75]);
  assertRoutes('courier', [2, 2, 2]);
});
