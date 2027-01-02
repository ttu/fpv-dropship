import test from 'node:test';
import assert from 'node:assert/strict';
import { scoresKey } from '../../dist/scores.mjs';
import {
  assertDistances,
  assertName,
  assertNoScoreForCrash,
  assertRoutes,
  assertTipOutsideArea,
  assertTips,
} from '../level-checks.mjs';
import { kindOf } from '../score-store.mjs';

test('the texts of Gate circuit contain no distance', () => {
  assertName('circuit', '', 'Gate circuit');
  assertDistances('circuit');
});
test('a crash in Gate circuit shows its tip', () => {
  assertTips('circuit', {
    'Ground impact': 'Level out and raise throttle to arrest the descent.',
    'Gate strike': 'Line up with the center of the next gate.',
  });
  assertTipOutsideArea('circuit', 'Stay lower and closer to the course.');
});
test('Gate circuit scores laps on one list for all levels', () => {
  assertNoScoreForCrash('circuit');
  assertRoutes('circuit', [1]);
  assert.equal(scoresKey(kindOf('circuit', { level: 3 })), scoresKey(kindOf('circuit')));
});
