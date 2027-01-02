import test from 'node:test';
import assert from 'node:assert/strict';
import { missionCopy } from '../../dist/missions/index.mjs';
import {
  assertDistances,
  assertName,
  assertRoutes,
  assertTimeScore,
  assertTips,
} from '../level-checks.mjs';

test('the texts of Fly Under the Radar name the height of the radar grid', () => {
  assertName('valley', '02', 'Fly Under the Radar');
  assertDistances('valley', (s) => s.defence.ceiling * s.scale);
  // Hard at the Standard top speed.
  assert.match(missionCopy('valley', 3).task, /below the 8\.4 m grid/);
});
test('a crash in Fly Under the Radar shows its tip', () => {
  assertTips('valley', { 'Missed exit': 'Cross between the green uprights below the top bar.' });
});
test('Fly Under the Radar scores the time on its own lists', () => {
  assertTimeScore('valley');
  assertRoutes('valley', [2, 2, 2]);
});
