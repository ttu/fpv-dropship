import test from 'node:test';
import assert from 'node:assert/strict';
import { advance, step } from '../dist/shared/flight.mjs';
import { areaWarning, flightArea } from '../dist/shared/bounds.mjs';
import { steer } from './sticks.mjs';
import { defaults, spawn } from './spawn.mjs';
import { missions } from '../dist/missions/index.mjs';

const outside = 'Outside flight area';
const hover = (course, level = 1, topSpeed = defaults.topSpeed) => {
  const o = { ...defaults, course, level, topSpeed, start: 'hover' };
  return [spawn(o), o];
};
// Fly with a constant target velocity until the flight ends. Return the last warning
// and how long it showed without a break.
function flyOut(s, o, [vx, vy, vz]) {
  let warning = '',
    since = 0;
  for (let i = 0; i < 200 / step && !s.crash && !s.complete; i++) {
    if (i % 24 === 0) steer(s, o, vx - s.vx, vy - s.vy, vz - s.vz);
    const next = areaWarning(s);
    if (next !== warning) since = s.time;
    warning = next;
    advance(s, o);
  }
  return { warning, seconds: s.time - since };
}

test('full throttle in Free flight warns a few seconds before the flight ends', () => {
  for (const topSpeed of [80, 142]) {
    const [s, o] = hover('free', 1, topSpeed);
    s.input.thr = 1;
    let warned;
    while (!s.crash) {
      if (areaWarning(s)) warned ??= s.time;
      advance(s, o);
    }
    assert.equal(s.crash, outside);
    assert.equal(areaWarning(s), 'Flight area ends · Descend');
    assert.ok(s.time - warned > 2 && s.time - warned < 6, String(s.time - warned));
  }
});

test('each limit warns with the way back before the flight ends', () => {
  const up = [0, 14, 0];
  const cases = [
    ['free', up, 'Descend'],
    ['pad', up, 'Descend'],
    ['circuit', up, 'Descend'],
    ['city', up, 'Descend'],
    ['harbor', up, 'Descend'],
    ['rescue', up, 'Descend'],
    ['descent', up, 'Descend'],
    ['descent', [0, 0, -14], 'Turn back'],
    ['valley', [0, 0, -14], 'Turn back'],
    ['carrier', up, 'Descend'],
    ['carrier', [0, -14, 0], 'Climb'],
    ['carrier', [14, 0, 0], 'Turn back'],
    ['carrier', [-14, 0, 0], 'Turn back'],
    ['carrier', [0, 0, -14], 'Turn back'],
  ];
  for (const [course, velocity, way] of cases) {
    const [s, o] = hover(course);
    const { warning, seconds } = flyOut(s, o, velocity);
    assert.equal(s.crash, outside, course);
    assert.equal(warning, 'Flight area ends · ' + way, course);
    assert.ok(seconds > 2 && seconds < 6, course + ' ' + seconds);
  }
  // Start above the peaks to reach the sides, the front and the back.
  for (const [course, ...velocity] of ['free', 'harbor'].flatMap((course) => [
    [course, 14, 0, 0],
    [course, -14, 0, 0],
    [course, 0, 0, 14],
    [course, 0, 0, -14],
  ])) {
    const [s, o] = hover(course);
    s.y = 200;
    const { warning, seconds } = flyOut(s, o, velocity);
    assert.equal(s.crash, outside);
    assert.equal(warning, 'Flight area ends · Turn back');
    assert.ok(seconds > 2 && seconds < 6, String(seconds));
  }
});

test('a pilot who turns back after the warning keeps flying', () => {
  for (const [course, out] of [
    ['free', [0, 20, 0]],
    ['carrier', [0, 14, 0]],
    ['carrier', [14, 0, 0]],
  ]) {
    const [s, o] = hover(course);
    let warned = false;
    for (let i = 0, back = 0; back < 5 / step; i++) {
      warned ||= !!areaWarning(s);
      if (warned) back++;
      const [vx, vy, vz] = warned ? out.map((v) => -v / 4) : out;
      if (i % 24 === 0) steer(s, o, vx - s.vx, vy - s.vy, vz - s.vz);
      advance(s, o);
      assert.equal(s.crash, '', course);
    }
    assert.equal(areaWarning(s), '', course);
  }
});

test('the flight area keeps its limits on both course scales', () => {
  for (const k of [9 / 16, 1]) {
    const box = { side: 550 * k, bottom: -Infinity, top: 350, back: -550 * k, front: 550 * k };
    const free = { ...box, side: 1100 * k, back: -1100 * k, front: 1100 * k };
    assert.deepEqual(flightArea(missions.free, 1, k), free);
    for (const course of ['harbor', 'pad', 'circuit', 'longcircuit'])
      assert.deepEqual(flightArea(missions[course], 1, k), box);
    assert.deepEqual(flightArea(missions.port, 1, k), { ...box, front: 1920 * k });
    assert.deepEqual(flightArea(missions.descent, 1, k), { ...box, top: 420 * k, back: -770 * k });
    assert.deepEqual(flightArea(missions.carrier, 1, k), {
      side: 125 * k,
      bottom: -85 * k,
      top: 85 * k,
      back: -90 * k,
      front: Infinity,
    });
    assert.equal(flightArea(missions.city, 1, k).top, 350);
  }
});
