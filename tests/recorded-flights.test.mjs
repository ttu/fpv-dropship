// Flies each level with recorded stick inputs and compares the flight, the texts and the ground
// with the recording. See "Recordings" in AGENTS.md.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import { campaign, missions } from '../dist/missions/index.mjs';
import { describe, firstDifference, levelName, load } from './recordings/file.mjs';

const courses = Object.keys(missions);
for (const course of courses)
  for (const level of [1, 2, 3])
    test(`${levelName(course, level)} flies as in the recording`, () => {
      const recorded = load(course)[level],
        { drawings } = recorded, // recorded-drawings.test.mjs compares these
        now = { ...describe(course, level, recorded.flights), drawings };
      const difference = firstDifference(recorded, now, levelName(course, level));
      assert.ok(!difference, difference);
    });

test('each level has recorded flights with both top speeds, a warning, a crash and a tip', () => {
  const files = readdirSync(new URL('./recordings/', import.meta.url));
  assert.deepEqual(
    files.filter((name) => name.endsWith('.json')).sort(),
    courses.map((course) => course + '.json').sort(),
  );
  for (const course of courses)
    for (const level of [1, 2, 3]) {
      const { flights } = load(course)[level],
        name = levelName(course, level);
      assert.deepEqual([...new Set(flights.map((f) => f.topSpeed))].sort(), [142, 80], name);
      assert.ok(
        flights.some((f) => f.result !== 'complete' && f.tip),
        name,
      );
      const warning = /Flight area ends|Terrain|Cliff|lost for/;
      assert.ok(
        flights.some((f) => f.rows.some((row) => warning.test(row.join()))),
        name,
      );
      if (campaign.includes(course) || course === 'pad')
        assert.ok(
          flights.some((f) => f.result === 'complete'),
          name,
        );
    }
});

test('a difference names the level, the flight, the moment and both values', () => {
  const recorded = {
      flights: [
        {
          name: 'full',
          rows: [
            [1, 2, 3, 'low'],
            [2, 5, 6, 'high'],
          ],
        },
      ],
    },
    now = structuredClone(recorded);
  now.flights[0].rows[1][1] += 0.001;
  assert.equal(firstDifference(recorded, now, 'port Easy'), '');
  now.flights[0].rows[1][1] += 0.01;
  assert.equal(
    firstDifference(recorded, now, 'port Easy'),
    'port Easy, flights, full, rows, 2\n  recorded: [2,5,6,"high"]\n  now:      [2,5.011,6,"high"]',
  );
  now.flights[0].rows = [[1, 2, 3, 'low']];
  assert.match(firstDifference(recorded, now, 'port Easy'), /rows, 2\n.*"high"\]\n.*undefined$/);
});
