import test from 'node:test';
import assert from 'node:assert/strict';
import {
  eraseAllScores,
  flightScore,
  loadScores,
  recordScore,
  scoresKey,
} from '../../dist/scores.mjs';
import {
  assertDistances,
  assertName,
  assertRoutes,
  assertTipOutsideArea,
  assertTips,
} from '../level-checks.mjs';
import { bests, kindOf, memoryStore, noon } from '../score-store.mjs';

test('the texts of Free flight name the distance that earns points', () => {
  assertName('free', '', 'Free flight');
  assertDistances('free', () => 10);
});
test('a crash in Free flight shows its tip', () => {
  assertTips('free', {
    'Ground impact': 'Level out and raise throttle to arrest the descent.',
    'Terrain impact': 'Climb above the ridge or follow the valley floor.',
  });
  assertTipOutsideArea('free', 'Stay lower and turn back when the warning shows.');
});
test('Free flight scores its points, and more points are better on one list for all levels', () => {
  const store = memoryStore(),
    free = kindOf('free');
  assert.equal(flightScore('free', { points: 812.9, time: 30, crash: '' }), 812);
  assert.equal(flightScore('free', { points: 812.9, time: 30, crash: 'Ground impact' }), 812);
  assert.equal(flightScore('free', { points: 0.9, time: 30, crash: '' }), null);
  assert.equal(scoresKey(kindOf('free', { level: 3 })), scoresKey(free));
  for (const points of [500, 1234567, 90]) recordScore(store, free, points, noon);
  assert.deepEqual(bests(store, free), [1234567, 1234567, 1234567]);
  eraseAllScores(store);
  assert.deepEqual(loadScores(store, free), []);
  assertRoutes('free', [2]);
});
