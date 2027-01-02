import test from 'node:test';
import {
  assertDistances,
  assertName,
  assertNoScoreForCrash,
  assertRoutes,
  assertTipOutsideArea,
  assertTips,
} from '../level-checks.mjs';

test('the texts of Long circuit contain no distance', () => {
  assertName('longcircuit', '', 'Long circuit');
  assertDistances('longcircuit');
});
test('a crash in Long circuit shows its tip', () => {
  assertTips('longcircuit', { 'Gate strike': 'Line up with the center of the next gate.' });
  assertTipOutsideArea('longcircuit', 'Stay lower and closer to the course.');
});
test('Long circuit scores laps on one list for all levels', () => {
  assertNoScoreForCrash('longcircuit');
  assertRoutes('longcircuit', [1]);
});
