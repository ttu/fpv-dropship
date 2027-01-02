// Compares what the game draws for views of each level with the recording.
// See "Recordings" in AGENTS.md.
import test from 'node:test';
import assert from 'node:assert/strict';
import { missions } from '../dist/missions/index.mjs';
import { describeDrawings, drawLevel, partLength } from './recordings/drawings.mjs';
import { levelName, load } from './recordings/file.mjs';

function firstDifference(recorded, drawings, command) {
  const now = describeDrawings(drawings);
  for (const [i, [view, count, parts]] of recorded.entries()) {
    const [nowView, nowCount, nowParts] = now[i] ?? [];
    if (view === nowView && count === nowCount && parts === nowParts) continue;
    const other = nowParts?.split(' ') ?? [],
      part = parts.split(' ').findIndex((value, n) => value !== other[n]),
      from = Math.max(0, part) * partLength;
    return [
      `view ${i + 1}, ${view}: the first difference is after canvas call ${from}`,
      `  recorded: ${count} calls`,
      `  now:      ${nowView}, ${nowCount} calls, here ${drawings[i]?.calls.slice(from, from + 3).join('; ')}`,
      `  To see it, run this command on main and here, and compare: ${command} ${i + 1}`,
    ].join('\n');
  }
  return now.length === recorded.length ? '' : `${recorded.length} views before, ${now.length} now`;
}

for (const course of Object.keys(missions))
  for (const level of [1, 2, 3])
    test(`${levelName(course, level)} looks as in the recording`, () => {
      const { flights, drawings } = load(course)[level],
        command = `npm run -s record -- --calls ${course} ${level}`;
      const difference = firstDifference(drawings, drawLevel(course, level, flights), command);
      assert.ok(!difference, `${levelName(course, level)}, ${difference}`);
    });
