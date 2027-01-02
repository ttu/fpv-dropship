import test from 'node:test';
import assert from 'node:assert/strict';
import { defaults, spawn } from '../dist/flight.mjs';
import { failedFlightTip, levels, missions } from '../dist/missions/index.mjs';

function tip(course, crash, changes = {}) {
  return failedFlightTip({ ...spawn({ ...defaults, course }), crash, ...changes }, course);
}

test('no flight asks for more throttle after it leaves the flight area', () => {
  for (const course of Object.keys(missions))
    for (const level of levels.keys())
      assert.doesNotMatch(
        tip(course, 'Outside flight area', { level: level + 1 }),
        /(raise|add) throttle/i,
        course,
      );
});
