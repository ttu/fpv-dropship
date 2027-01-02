// Makes the recordings again. Do this only after a change that the player must see or feel,
// never in a refactoring PR.
//
//   npm run record                         all missions and practice flights
//   npm run record -- port valley          only these
//   npm run record -- --calls port 2 3     print the canvas calls of view 3 on Medium
import { missions } from '../../dist/missions/index.mjs';
import { describeDrawings, drawLevel } from './drawings.mjs';
import { describe, load, save } from './file.mjs';
import { flightsOf } from './pilots.mjs';

function record(course) {
  const recording = {};
  for (const level of [1, 2, 3]) {
    const flights = flightsOf(course, level);
    recording[level] = {
      ...describe(course, level, flights),
      drawings: describeDrawings(drawLevel(course, level, flights)),
    };
  }
  save(course, recording);
  console.log(`tests/recordings/${course}.json`);
}

const [first, ...rest] = process.argv.slice(2);
if (first === '--calls') {
  const [course, level, number] = rest,
    drawings = drawLevel(course, Number(level), load(course)[level].flights);
  process.stdout.write(drawings[number - 1].calls.join('\n') + '\n');
} else {
  const courses = first ? [first, ...rest] : Object.keys(missions),
    unknown = courses.filter((course) => !Object.hasOwn(missions, course));
  if (unknown.length) throw Error(`There is no mission ${unknown.join(', ')}.`);
  courses.forEach(record);
}
