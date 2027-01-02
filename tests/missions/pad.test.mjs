import test from 'node:test';
import assert from 'node:assert/strict';
import {
  assertDistances,
  assertName,
  assertRoutes,
  assertTimeScore,
  assertTipOutsideArea,
  assertTips,
  textsOf,
} from '../level-checks.mjs';

test('the texts of Landing practice name the landing speed of the level', () => {
  assertName('pad', '', 'Landing practice');
  for (const { limit, task } of textsOf('pad')) assert.ok(task.includes(limit + ' m/s'));
  assertDistances('pad');
});
test('a crash in Landing practice shows its tip', () => {
  assertTips('pad', {
    'Off pad': 'Center the amber circle on the radar before descending.',
    'Hard landing': 'Land level at 8 m/s down and 10 m/s across or less.',
  });
  assertTipOutsideArea('pad', 'Stay lower and closer to the course.');
});
test('Landing practice scores the time on its own lists', () => {
  assertTimeScore('pad');
  assertRoutes('pad', [1, 2, 2]);
});
