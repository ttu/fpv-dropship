import test from 'node:test';
import assert from 'node:assert/strict';
import { advance, defaults, spawn, step } from '../dist/flight.mjs';
import { station } from '../dist/meridian.mjs';
import { heightAt } from '../dist/terrain.mjs';
import {
  bestScores,
  eraseAllScores,
  eraseScore,
  flightScore,
  loadScores,
  recordScore,
  scoreKind,
  scoreKinds,
  scoresKey,
} from '../dist/scores.mjs';
import { steer } from './sticks.mjs';

const settings = { ...defaults, topSpeed: 80, speed: 1, level: 1 };
const kindOf = (course, changes = {}) => scoreKind({ ...settings, course, ...changes });
const port = kindOf('port');
const circuit = kindOf('circuit');
const courier = kindOf('courier');
const noon = new Date(2026, 2, 31, 12).getTime(); // A week with a change to summer time in Europe.
const daysAgo = (days, hour = 12) => new Date(2026, 2, 31 - days, hour).getTime();

// Keeps text, as the browser does, so each read is the same as after a reload.
function memoryStore(saved = {}) {
  const items = new Map(Object.entries(saved).map(([key, value]) => [key, JSON.stringify(value)]));
  return {
    items,
    read: (key, fallback) => JSON.parse(items.get(key) ?? 'null') ?? fallback,
    save: (key, value) => items.set(key, JSON.stringify(value)),
    remove: (key) => items.delete(key),
  };
}
const values = (scores) => scores.map((score) => score.value);
function bests(store, kind, now = noon) {
  const { today, week, ever } = bestScores(kind.course, loadScores(store, kind), now);
  return [today?.value, week?.value, ever?.value];
}

// Finds the lowest route through the peaks, with one point for each 16 units of z.
function meridianRoute() {
  const count = station.z / 16,
    xs = Array.from({ length: 61 }, (_, i) => (i - 30) * 8),
    next = [];
  let cost = xs.map((x) => (x === station.x ? 0 : 1e9));
  for (let row = count - 1; row >= 0; row--) {
    next[row] = xs.map((_, i) =>
      [i, i - 1, i + 1]
        .filter((j) => xs[j] !== undefined)
        .reduce((a, b) => (cost[b] < cost[a] ? b : a)),
    );
    cost = xs.map((x, i) => {
      const height = Math.max(...[-12, 0, 12].map((dx) => heightAt('port', x + dx, row * 16, 1)));
      return cost[next[row][i]] + height ** 2 / 20;
    });
  }
  const route = [];
  for (let row = 0, i = 30; row < count; i = next[row][i], row++) route.push(xs[i]);
  route.push(station.x);
  return (z) => {
    const at = Math.max(0, Math.min(count - 0.001, z / 16)),
      row = Math.floor(at);
    return route[row] + (route[row + 1] - route[row]) * (at - row);
  };
}
function flyToMeridian(route, speed) {
  const o = { ...settings, course: 'port', start: 'hover' },
    s = spawn(o),
    k = s.scale;
  for (let i = 0; i < 200 / step && !s.crash && !s.complete; i++) {
    if (i % 24 === 0) {
      const z = s.z / k;
      let y = station.y;
      if (station.z - z >= 120)
        for (let d = 0; d < 50; d += 5)
          y = Math.max(y, heightAt('port', route(z + d), z + d, 1) + 12);
      const vx = ((route(z + 30) - route(z + 10)) / 20) * speed;
      steer(
        s,
        o,
        0.8 * (route(z + (speed * 0.6) / k) * k - s.x) + 1.6 * (vx - s.vx),
        y * k - s.y - 2 * s.vy,
        1.5 * (speed - s.vz),
      );
    }
    advance(s, o);
  }
  assert.equal(s.crash, '');
  return s;
}

test('two flights to Meridian both give a score, and the faster one is the best', () => {
  const store = memoryStore(),
    route = meridianRoute();
  const [slow, fast] = [14, 18].map((speed) => flyToMeridian(route, speed));
  assert.ok(fast.time < slow.time);
  recordScore(store, port, flightScore('port', slow), noon);
  recordScore(store, port, flightScore('port', fast), noon + 1);
  assert.deepEqual(values(loadScores(store, port)), [slow.time, fast.time]);
  assert.deepEqual(bests(store, port), [fast.time, fast.time, fast.time]);
});

test('only Follow the Leader gives a score for a crash, and there longer is better', () => {
  const o = { ...settings, course: 'courier' },
    crashed = spawn(o);
  crashed.input.thr = 1; // A climb loses the courier.
  for (let i = 0; i < 60 / step && !crashed.crash; i++) advance(crashed, o);
  assert.ok(crashed.crash);
  assert.equal(flightScore('courier', crashed), crashed.time);
  for (const course of [
    'port',
    'valley',
    'descent',
    'carrier',
    'rescue',
    'narrows',
    'pad',
    'circuit',
    'city',
  ])
    assert.equal(flightScore(course, crashed), null);
  const flying = { time: 20, crash: '' };
  assert.equal(flightScore('courier', flying), null);
  for (const course of [
    'port',
    'valley',
    'descent',
    'carrier',
    'courier',
    'rescue',
    'narrows',
    'pad',
  ])
    assert.equal(flightScore(course, { ...flying, complete: true }), 20);
  const store = memoryStore();
  for (const time of [12, 75, 30]) recordScore(store, courier, time, noon);
  assert.deepEqual(bests(store, courier), [75, 75, 75]);
});

test('each flight, level, top speed and time scale has its own scores', () => {
  const store = memoryStore();
  assert.equal(new Set(scoreKinds.map(scoresKey)).size, scoreKinds.length);
  scoreKinds.forEach((kind, i) => recordScore(store, kind, i + 1, noon));
  scoreKinds.forEach((kind, i) => assert.deepEqual(values(loadScores(store, kind)), [i + 1]));
  for (const changes of [{ level: 2 }, { topSpeed: 142 }, { speed: 0.8 }])
    assert.notEqual(scoresKey(kindOf('port', changes)), scoresKey(port));
  assert.equal(scoresKey(kindOf('circuit', { level: 3 })), scoresKey(circuit));
  assert.ok(scoreKinds.some(({ course }) => course === 'longcircuit'));
  assert.ok(!scoreKinds.some(({ course }) => course === 'city'));
});

test('only the levels with a new route start a new list, and their old scores stay saved', () => {
  const key = (course, level) => `vector.scores.${course}.${level}.80.1`,
    old = [{ value: 90, at: noon }],
    changed = [
      ...[1, 2, 3].map((level) => kindOf('valley', { level })),
      ...[1, 2, 3].map((level) => kindOf('port', { level })),
      ...[1, 2, 3].map((level) => kindOf('descent', { level })),
      ...[2, 3].map((level) => kindOf('pad', { level })),
      ...[1, 2, 3].map((level) => kindOf('carrier', { level })),
      ...[1, 2, 3].map((level) => kindOf('courier', { level })),
      ...[1, 2, 3].map((level) => kindOf('rescue', { level })),
      kindOf('free'),
    ];
  for (const kind of scoreKinds.filter(({ topSpeed, speed }) => topSpeed === 80 && speed === 1))
    if (!changed.some(({ course, level }) => kind.course === course && kind.level === level))
      assert.equal(scoresKey(kind), key(kind.course, kind.level));
  for (const kind of changed) {
    const oldKey = key(kind.course, kind.level),
      store = memoryStore({ [oldKey]: old });
    assert.deepEqual(loadScores(store, kind), []);
    recordScore(store, kind, 120, noon);
    assert.deepEqual(bests(store, kind), [120, 120, 120]);
    eraseAllScores(store);
    assert.deepEqual(loadScores(store, kind), []);
    assert.deepEqual(store.read(oldKey), old);
  }
});

test('Harbor Free Flight gives no score, and its old scores stay saved', () => {
  const key = scoresKey(kindOf('harbor')),
    old = [{ value: 90, at: noon }],
    store = memoryStore({ [key]: old });
  for (const crash of ['', 'Building strike'])
    assert.equal(flightScore('harbor', { points: 90.5, time: 30, crash }), null);
  assert.ok(!scoreKinds.some(({ course }) => course === 'harbor'));
  eraseAllScores(store);
  assert.deepEqual(store.read(key), old);
});

test('Free flight scores its points, and more points are better on one list for all levels', () => {
  const store = memoryStore(),
    free = kindOf('free');
  assert.equal(flightScore('free', { points: 812.9, time: 30, crash: '' }), 812);
  assert.equal(flightScore('free', { points: 812.9, time: 30, crash: 'Ground impact' }), 812);
  assert.equal(flightScore('free', { points: 0.9, time: 30, crash: '' }), null);
  assert.equal(scoresKey(kindOf('free', { level: 3 })), scoresKey(free));
  for (const points of [500, 1234567, 90]) recordScore(store, free, points, noon);
  assert.deepEqual(bests(store, free), [1234567, 1234567, 1234567]);
  eraseAllScores(store);
  assert.deepEqual(loadScores(store, free), []);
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
