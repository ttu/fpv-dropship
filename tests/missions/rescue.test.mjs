import test from 'node:test';
import assert from 'node:assert/strict';
import { missionCopy } from '../../dist/missions/index.mjs';
import { rescues } from '../../dist/missions/rescue/trip.mjs';
import { courseScale } from '../../dist/shared/scale.mjs';
import {
  assertDistances,
  assertName,
  assertRoutes,
  assertTimeScore,
  assertTips,
  everyLevel,
} from '../level-checks.mjs';

test('the texts of Bring Them Home give the limits of the level', () => {
  assertName('rescue', '06', 'Bring Them Home');
  for (const topSpeed of [80, 142])
    for (const level of everyLevel) {
      const { tip, task } = missionCopy('rescue', level, courseScale({ topSpeed }));
      assert.ok(tip.includes(`${rescues[level - 1].speed} m/s or less`));
      assert.match(
        task,
        [/within 02:25\.$/, /within 01:30 each\.$/, /any order\. You have 01:15 for each\.$/][
          level - 1
        ],
      );
      assert.doesNotMatch(tip + task, /[{}]/);
      if (level > 1) assert.ok(rescues[level - 1].seconds < rescues[level - 2].seconds);
    }
  assertDistances('rescue', (s) => rescues[s.level - 1].ceiling * s.scale);
});
test('a crash in Bring Them Home shows its tip', () => {
  assertTips('rescue', {
    'Time expired': 'Time ran out. Fly faster between the stops and brake early.',
  });
});
test('Bring Them Home scores the time on its own lists', () => {
  assertTimeScore('rescue');
  assertRoutes('rescue', [2, 2, 2]);
});
