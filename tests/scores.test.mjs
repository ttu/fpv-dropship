import test from 'node:test';
import assert from 'node:assert/strict';
import {
  eraseAllScores,
  eraseScore,
  loadScores,
  recordScore,
  scoreKinds,
  scoresKey,
} from '../dist/scores.mjs';
import { bests, kindOf, memoryStore, noon, values } from './score-store.mjs';

const port = kindOf('port');
const circuit = kindOf('circuit');
const courier = kindOf('courier');
const daysAgo = (days, hour = 12) => new Date(2026, 2, 31 - days, hour).getTime();

test('each flight, level, top speed and time scale has its own scores', () => {
  const store = memoryStore();
  assert.equal(new Set(scoreKinds.map(scoresKey)).size, scoreKinds.length);
  scoreKinds.forEach((kind, i) => recordScore(store, kind, i + 1, noon));
  scoreKinds.forEach((kind, i) => assert.deepEqual(values(loadScores(store, kind)), [i + 1]));
  for (const changes of [{ level: 2 }, { topSpeed: 142 }, { speed: 0.8 }])
    assert.notEqual(scoresKey(kindOf('port', changes)), scoresKey(port));
});

test('today starts at midnight, and the week is today and the six days before it', () => {
  const store = memoryStore({
    [scoresKey(port)]: [
      { value: 10, at: daysAgo(7, 23) },
      { value: 20, at: daysAgo(6, 0) },
      { value: 30, at: daysAgo(1, 23) },
      { value: 40, at: daysAgo(0, 0) },
    ],
  });
  assert.deepEqual(bests(store, port), [40, 20, 10]);
  assert.deepEqual(bests(store, port, daysAgo(-1)), [undefined, 30, 10]);
  assert.deepEqual(bests(store, port, daysAgo(-30)), [undefined, undefined, 10]);
});

test('a score from a wrong clock in the future is a best ever only', () => {
  const store = memoryStore({ [scoresKey(port)]: [{ value: 10, at: daysAgo(-400) }] });
  recordScore(store, port, 20, noon);
  assert.deepEqual(bests(store, port), [20, 20, 10]);
});

test('the latest 50 scores and the current bests stay', () => {
  const store = memoryStore();
  recordScore(store, port, 1, daysAgo(20));
  recordScore(store, port, 2, daysAgo(3));
  recordScore(store, port, 3, daysAgo(0, 1));
  for (let i = 0; i < 60; i++) recordScore(store, port, 100 + i, noon + i);
  const kept = values(loadScores(store, port));
  assert.deepEqual(kept, [1, 2, 3, ...Array.from({ length: 50 }, (_, i) => 110 + i)]);
  assert.deepEqual(bests(store, port), [3, 2, 1]);
});

test('equal best scores do not go over the limit', () => {
  const store = memoryStore();
  for (let i = 0; i < 80; i++) recordScore(store, courier, 75, noon + i);
  assert.equal(loadScores(store, courier).length, 50);
  assert.deepEqual(bests(store, courier), [75, 75, 75]);
});

test('an old best lap is a best ever without a date until the player erases it', () => {
  const store = memoryStore({ 'vector.best.1.standard': 30, 'vector.best.0.8': 25 });
  assert.deepEqual(bests(store, circuit), [undefined, undefined, 30]);
  assert.deepEqual(bests(store, kindOf('circuit', { speed: 0.8, topSpeed: 142 })), [
    undefined,
    undefined,
    25,
  ]);
  for (const kind of [port, kindOf('longcircuit')])
    assert.deepEqual(bests(store, kind), [undefined, undefined, undefined]);
  for (let i = 0; i < 60; i++) recordScore(store, circuit, 40 + i, noon + i);
  assert.deepEqual(bests(store, circuit), [40, 40, 30]);
  assert.equal(store.read('vector.best.1.standard'), 30);
  eraseScore(store, circuit, loadScores(store, circuit)[0]);
  assert.deepEqual(bests(store, circuit), [40, 40, 40]);
});

test('erase removes one score or all scores, and nothing else', () => {
  const other = { 'vector.completed': { port: true }, 'vector.flight.1': { hover: 28 } };
  const store = memoryStore({
    ...other,
    'vector.best.1': 31,
    'vector.best.0.6.standard': 'damaged',
  });
  for (const value of [50, 40, 60]) recordScore(store, port, value, noon + value);
  recordScore(store, courier, 20, noon);
  eraseScore(store, port, { value: 40, at: noon + 40 });
  assert.deepEqual(values(loadScores(store, port)), [50, 60]);
  assert.deepEqual(bests(store, port), [50, 50, 50]);
  assert.deepEqual(values(loadScores(store, courier)), [20]);
  eraseAllScores(store);
  for (const kind of scoreKinds) assert.deepEqual(loadScores(store, kind), []);
  assert.deepEqual([...store.items.keys()], Object.keys(other));
});

test('damaged saved scores do not hide the valid scores', () => {
  const good = { value: 42, at: noon };
  const damaged = [
    null,
    5,
    'abc',
    [],
    {},
    { value: '41', at: noon },
    { value: -1, at: noon },
    { value: 0, at: noon },
    { value: 1e300, at: noon },
    { value: 41 },
    { value: 41, at: null },
    { value: 41, at: 'today' },
    { value: 41, at: 1e300 },
  ];
  const store = memoryStore({ [scoresKey(port)]: [...damaged, good, ...damaged] });
  assert.deepEqual(loadScores(store, port), [good]);
  recordScore(store, port, 50, noon);
  assert.deepEqual(values(loadScores(store, port)), [42, 50]);
  for (const value of [null, 5, 'abc', {}, { length: 3 }, true])
    assert.deepEqual(loadScores(memoryStore({ [scoresKey(port)]: value }), port), []);
  for (const value of ['30', -5, 0, {}, [30], true])
    assert.deepEqual(loadScores(memoryStore({ 'vector.best.1.standard': value }), circuit), []);
});

test('a new score still counts for the result when the browser cannot save it', () => {
  const blocked = { read: (_, fallback) => fallback, save() {}, remove() {} };
  assert.deepEqual(recordScore(blocked, port, 42, noon), [{ value: 42, at: noon }]);
});
