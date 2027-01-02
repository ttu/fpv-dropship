import test from 'node:test';
import assert from 'node:assert/strict';
import { eraseAllScores, flightScore, scoresKey } from '../../dist/scores.mjs';
import {
  assertDistances,
  assertName,
  assertRoutes,
  assertTipOutsideArea,
  assertTips,
} from '../level-checks.mjs';
import { kindOf, memoryStore, noon } from '../score-store.mjs';

test('the texts of Harbor Free Flight contain no distance', () => {
  assertName('harbor', '', 'Harbor Free Flight');
  assertDistances('harbor');
});
test('a crash in Harbor Free Flight shows its tip', () => {
  assertTips('harbor', {
    'Bridge strike': 'Aim below the lit edge or climb over the span.',
    'Cable strike': 'Fly under the deck or over the cables.',
    'Terrain impact': 'Climb above the rim or stay in the middle of the canyon.',
    'Ground impact': 'Add throttle to level off above the water.',
  });
  assertTipOutsideArea('harbor', 'Stay lower and closer to the harbor.');
});
test('Harbor Free Flight gives no score, and its old scores stay saved', () => {
  const key = scoresKey(kindOf('harbor')),
    old = [{ value: 90, at: noon }],
    store = memoryStore({ [key]: old });
  for (const crash of ['', 'Building strike'])
    assert.equal(flightScore('harbor', { points: 90.5, time: 30, crash }), null);
  assertRoutes('harbor', []);
  eraseAllScores(store);
  assert.deepEqual(store.read(key), old);
});
