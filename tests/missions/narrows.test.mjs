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

test('the texts of Thread the Passes name the time limit, which gets shorter', () => {
  assertName('narrows', '07', 'Thread the Passes');
  const texts = textsOf('narrows');
  for (const [i, { seconds, task, tip }] of texts.entries()) {
    assert.ok(seconds > 0);
    assert.ok(task.includes(['02:10', '01:50', '01:35'][i]));
    if (i) assert.ok(seconds < texts[i - 1].seconds);
    assert.doesNotMatch(task + tip, /dock|gate/i);
  }
  assertDistances('narrows');
});
test('a crash in Thread the Passes shows its tip', () => {
  assertTips('narrows', {
    'Time expired': 'Time ran out. The slot at the radio tower is the shortest way.',
  });
});
test('Thread the Passes scores the time on its own lists', () => {
  assertTimeScore('narrows');
  assertRoutes('narrows', [1, 1, 1]);
});
