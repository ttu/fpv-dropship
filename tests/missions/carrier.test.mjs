import test from 'node:test';
import assert from 'node:assert/strict';
import {
  assertDistances,
  assertName,
  assertRoutes,
  assertTimeScore,
  assertTips,
  textsOf,
} from '../level-checks.mjs';

test('the texts of Board the Enemy Ship name the speed of the ram, which gets higher', () => {
  assertName('carrier', '04', 'Board the Enemy Ship');
  const texts = textsOf('carrier');
  for (const [i, { ram, task, tip }] of texts.entries()) {
    assert.ok(ram > 0 && task.includes(ram + '+ km/h'));
    if (i) assert.ok(ram > texts[i - 1].ram);
    assert.doesNotMatch(task + tip, /dock|or less/i);
  }
  assertDistances('carrier');
});
test('a crash in Board the Enemy Ship shows its tip', () => {
  assertTips('carrier', { 'Outside flight area': 'Stay with the convoy. Follow the green gates.' });
});
test('Board the Enemy Ship scores the time on its own lists', () => {
  assertTimeScore('carrier');
  assertRoutes('carrier', [2, 2, 2]);
});
