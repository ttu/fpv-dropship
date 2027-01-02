import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { loadSettings, preset } from '../dist/settings.mjs';
import { advance } from '../dist/shared/flight.mjs';
import { spawn } from './spawn.mjs';

// No value is a default, so a lost setting is visible.
const saved = {
  view: 120,
  tilt: 35,
  hover: 28,
  power: 7.3,
  start: 'hover',
  speed: 0.8,
  topSpeed: 142,
  model: 'betaflight',
  dead: 0,
  travel: 85,
  mode: 1,
  input: 'fixed',
  course: 'city',
  level: 3,
  actual: [
    [200, 800, 0.3],
    [210, 810, 0],
    [0, 10, 1],
  ],
  betaflight: [
    [1.2, 0.8, 0.2],
    [0.01, 0, 0],
    [2.55, 0.99, 1],
  ],
  horizon: 'gauge',
  video: 'clean',
  graphics: 'eco',
};

test('good saved settings load without a change', () => {
  assert.deepEqual(Object.keys(saved).sort(), Object.keys(preset).sort());
  assert.deepEqual(loadSettings(saved), saved);
  assert.deepEqual(loadSettings(preset), preset);
});

test('a new player starts with Free flight on Easy', () => {
  const { course, level } = loadSettings({});
  assert.deepEqual({ course, level }, { course: 'free', level: 1 });
});

test('settings that are not in an older save get the defaults', () => {
  assert.deepEqual(loadSettings({ hover: 28 }), { ...preset, hover: 28 });
});

test('a save that is not a list of settings gives the defaults', () => {
  for (const value of [{}, [], 'abc', 5, true]) assert.deepEqual(loadSettings(value), preset);
});

test('a damaged setting gets its default and the other settings stay', () => {
  for (const [key, values] of Object.entries({
    hover: ['abc', '28', null, 0, 500],
    power: [0, null],
    view: [{}, 1000],
    tilt: [-20],
    dead: [100],
    travel: [[], 0],
    mode: [77, 0, 1.5, '2', null],
    topSpeed: ['fast', 81, null],
    speed: [0, 1000, 'slow', null],
    course: ['zzz', 'toString', null],
    level: [8, 0, null],
    model: ['zzz', 'toString', null],
    start: [null],
    input: [1],
    horizon: [null],
    video: ['zzz'],
    graphics: [null],
    actual: [null, 'abc', [], 5],
    betaflight: [null, {}],
  }))
    for (const value of values) {
      const loaded = loadSettings({ ...saved, [key]: value });
      assert.deepEqual(loaded, { ...saved, [key]: preset[key] }, `${key}: ${value}`);
      const flight = spawn(loaded);
      for (let i = 0; i < 240; i++) advance(flight, loaded);
      assert.ok([flight.x, flight.y, flight.z, flight.motor].every(Number.isFinite));
    }
});

test('a damaged number in a rate table does not change the other rates', () => {
  const actual = [[200, 'abc', 0.3], null, [0, 10, 1]];
  assert.deepEqual(loadSettings({ ...saved, actual }).actual, [
    [200, 650, 0.3],
    preset.actual[1],
    [0, 10, 1],
  ]);
});

test('the maximum rate is never below the center rate', () => {
  const actual = [[900, null, 0.3], saved.actual[1], saved.actual[2]];
  assert.deepEqual(loadSettings({ ...saved, actual }).actual[0], [900, 900, 0.3]);
});

test('each choice on the settings page loads again', () => {
  const page = readFileSync(new URL('../dist/index.html', import.meta.url), 'utf8');
  const lists = [...page.matchAll(/<select id="(\w+)">(.*?)<\/select>/g)];
  assert.equal(lists.length, 9);
  for (const [, id, options] of lists) {
    const key = id === 'speedSelect' ? 'speed' : id;
    for (const [, text] of options.matchAll(/value="([^"]+)"/g)) {
      const value = typeof preset[key] === 'number' ? Number(text) : text;
      assert.equal(loadSettings({ [key]: value })[key], value);
    }
  }
});
