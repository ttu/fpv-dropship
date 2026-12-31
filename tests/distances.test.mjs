import test from 'node:test';
import assert from 'node:assert/strict';
import { chases } from '../dist/courier.mjs';
import { defaults, spawn } from '../dist/flight.mjs';
import { failedFlightTip, levels, missionCopy, missions } from '../dist/missions.mjs';
import { rescues } from '../dist/rescue.mjs';
import { distance } from '../dist/navigation.mjs';

// The real limits in metres. Every one of them is a maximum.
const realLimit = {
  valley: (s) => s.defence.ceiling * s.scale,
  descent: (s) => s.defence.ceiling * s.scale,
  courier: (s) => chases[s.level - 1].range * s.scale,
  city: (s) => s.area.top,
  harbor: () => 10,
  rescue: (s) => rescues[s.level - 1].ceiling * s.scale,
  free: () => 10,
};
const crashes = ['Hull destroyed', 'Courier escaped', 'Outside flight area'];

test('every distance in a mission text is simple and on the safe side of the real limit', () => {
  const found = new Set();
  for (const course of Object.keys(missions))
    for (const level of levels.keys())
      for (const topSpeed of [80, 142]) {
        const s = spawn({ ...defaults, course, level: level + 1, topSpeed });
        const { task, brief, tip = '' } = missionCopy(course, s.level, s.scale);
        const tips = crashes.map((crash) => failedFlightTip({ ...s, crash }, course));
        for (const text of [task, brief, tip, ...tips])
          for (const [, shown] of text.matchAll(/([\d.]+) m\b(?!\/)/g)) {
            const where = `${course} ${s.level} at ${topSpeed} km/h: ${text}`;
            const limit = realLimit[course](s);
            assert.match(shown, /^\d+(\.\d)?$/, where);
            assert.ok(+shown <= limit && +shown > limit - 0.1, `${where} The limit is ${limit} m.`);
            found.add(course);
          }
      }
  assert.deepEqual([...found].sort(), Object.keys(realLimit).sort());
});

test('Fly Under the Radar shows 8.4 m on Hard at the Standard top speed', () => {
  assert.match(missionCopy('valley', 3).task, /below the 8\.4 m grid/);
});

test('the distance to a target has at most one decimal', () => {
  for (const [metres, text] of [
    [0, '0 m'],
    [656.2, '657 m'],
    [1000, '1.0 km'],
    [1196, '1.2 km'],
    [12345, '12.3 km'],
  ])
    assert.equal(distance(metres), text);
});
