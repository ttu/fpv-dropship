// Checks that the test files of the levels in tests/missions/ share.
import assert from 'node:assert/strict';
import { advance, step } from '../dist/shared/flight.mjs';
import { failedFlightTip, levels, missionCopy, missions } from '../dist/missions/index.mjs';
import {
  eraseAllScores,
  flightScore,
  loadScores,
  recordScore,
  scoreKinds,
  scoresKey,
} from '../dist/scores.mjs';
import { bests, memoryStore, noon } from './score-store.mjs';
import { defaults, spawn } from './spawn.mjs';

export const everyLevel = [1, 2, 3];
/** The texts of Easy, Medium and Hard. */
export const textsOf = (course) => everyLevel.map((level) => missionCopy(course, level));
export const assertName = (course, id, name) =>
  assert.deepEqual([missions[course].id, missions[course].name], [id, name]);
export const tipAfter = (course, crash, changes = {}) =>
  failedFlightTip({ ...spawn({ ...defaults, course }), crash, ...changes }, course);
export function assertTips(course, tips) {
  for (const [crash, tip] of Object.entries(tips)) assert.equal(tipAfter(course, crash), tip);
}

/** Flies with full throttle out of the flight area. */
export function assertTipOutsideArea(course, tip) {
  const o = { ...defaults, course },
    s = spawn(o);
  s.input.thr = 1;
  for (let i = 0; i < 60 / step && !s.crash; i++) advance(s, o);
  assert.equal(s.crash, 'Outside flight area');
  assert.equal(failedFlightTip(s, course), tip);
}

const crashesWithDistance = ['Hull destroyed', 'Leader escaped', 'Outside flight area'];
/**
 * Every distance in a text is simple and on the safe side of the real limit in metres, which is
 * always a maximum. Without `realLimit`, the texts must not contain a distance.
 */
export function assertDistances(course, realLimit) {
  let found = 0;
  for (const level of levels.keys())
    for (const topSpeed of [80, 142]) {
      const s = spawn({ ...defaults, course, level: level + 1, topSpeed });
      const { task, brief, tip = '' } = missionCopy(course, s.level, s.scale);
      const tips = crashesWithDistance.map((crash) => failedFlightTip({ ...s, crash }, course));
      for (const text of [task, brief, tip, ...tips])
        for (const [, shown] of text.matchAll(/([\d.]+) m\b(?!\/)/g)) {
          const where = `${course} ${s.level} at ${topSpeed} km/h: ${text}`;
          assert.ok(realLimit, where);
          const limit = realLimit(s);
          assert.match(shown, /^\d+(\.\d)?$/, where);
          assert.ok(+shown <= limit && +shown > limit - 0.1, `${where} The limit is ${limit} m.`);
          found++;
        }
    }
  assert.equal(found > 0, !!realLimit);
}

const defaultKinds = (course) =>
  scoreKinds.filter((kind) => kind.course === course && kind.topSpeed === 80 && kind.speed === 1);
/**
 * Compares the route number of each score list with `routes`. A level with a new route starts a
 * new list, and its old scores stay saved.
 */
export function assertRoutes(course, routes) {
  const kinds = defaultKinds(course);
  assert.equal(kinds.length, routes.length);
  for (const [i, kind] of kinds.entries()) {
    const firstKey = `vector.scores.${course}.${i + 1}.80.1`,
      old = [{ value: 90, at: noon }];
    assert.equal(scoresKey(kind), routes[i] > 1 ? `${firstKey}.route${routes[i]}` : firstKey);
    if (routes[i] === 1) continue;
    const store = memoryStore({ [firstKey]: old });
    assert.deepEqual(loadScores(store, kind), []);
    recordScore(store, kind, 120, noon);
    assert.deepEqual(bests(store, kind), [120, 120, 120]);
    eraseAllScores(store);
    assert.deepEqual(loadScores(store, kind), []);
    assert.deepEqual(store.read(firstKey), old);
  }
}
/** The score is the time of a successful flight. A crash gives no score. */
export function assertTimeScore(course) {
  const flight = { time: 20, points: 0, crash: '' };
  assert.equal(flightScore(course, { ...flight, complete: true }), 20);
  assertNoScoreForCrash(course);
}
export const assertNoScoreForCrash = (course) =>
  assert.equal(flightScore(course, { time: 20, points: 0, crash: 'Ground impact' }), null);
