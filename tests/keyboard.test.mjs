import test from 'node:test';
import assert from 'node:assert/strict';
import { advance, step } from '../dist/shared/flight.mjs';
import { moveStick } from '../dist/keyboard.mjs';
import { kestrel } from '../dist/missions/pad/sites.mjs';
import { hoverAbove } from './sticks.mjs';
import { defaults, spawn } from './spawn.mjs';

const axes = ['thr', 'yaw', 'pitch', 'roll'];
const rates = [30, 60, 144];

// Presses keys as the page does and moves the sticks in fixed steps from each drawn frame.
function pilot({ fps = 60, thr = 0.32, afterStep = () => {} } = {}) {
  const held = new Map(),
    input = { thr, yaw: 0, pitch: 0, roll: 0 };
  let elapsed = 0;
  const me = {
    input,
    press: (...codes) => codes.forEach((code) => held.has(code) || held.set(code, 0)),
    release: (...codes) => codes.forEach((code) => held.delete(code)),
    fly(seconds) {
      for (let frame = Math.round(seconds * fps); frame > 0; frame--) {
        elapsed += 1 / fps;
        while (elapsed >= step) {
          for (const axis of axes) moveStick(input, axis, held, step);
          elapsed -= step;
          afterStep();
        }
      }
    },
    // The throttle change in percentage points.
    change(seconds) {
      const before = input.thr;
      me.fly(seconds);
      return (input.thr - before) * 100;
    },
    timeUntil(done) {
      let frames = 0;
      while (!done(input)) {
        me.fly(1 / fps);
        assert.ok(++frames < fps * 5, 'the stick must arrive');
      }
      return frames / fps;
    },
  };
  return me;
}
const near = (actual, expected, tolerance, message) =>
  assert.ok(Math.abs(actual - expected) <= tolerance, `${message ?? ''} ${actual} ~ ${expected}`);
const isGentle = (change) => near(Math.abs(change), 2.45, 0.3, '0.1 s of throttle');

for (const fps of rates) {
  test(`a held key moves the throttle from a hover to its ends in time at ${fps} fps`, () => {
    for (const [keys, end, seconds] of [
      [['KeyW'], 1, 0.55],
      [['KeyS'], 0, 0.38],
      [['ShiftLeft', 'KeyW'], 1, 0.34],
      [['ShiftRight', 'KeyS'], 0, 0.16],
    ]) {
      const p = pilot({ fps });
      p.press(...keys);
      near(
        p.timeUntil(({ thr }) => thr === end),
        seconds,
        1 / fps + 0.015,
        keys,
      );
    }
  });

  test(`the other sticks reach their limit in time and center at once at ${fps} fps`, () => {
    for (const [key, axis, sign] of [
      ['ArrowRight', 'roll', 1],
      ['ArrowLeft', 'roll', -1],
      ['ArrowUp', 'pitch', 1],
      ['ArrowDown', 'pitch', -1],
      ['KeyD', 'yaw', 1],
      ['KeyA', 'yaw', -1],
    ])
      for (const [shift, limit, seconds] of [
        [[], 0.36, 0.054],
        [['ShiftLeft'], 1, 0.15],
      ]) {
        const p = pilot({ fps });
        p.press(key, ...shift);
        near(
          p.timeUntil((input) => Math.abs(input[axis] - sign * limit) < 1e-9),
          seconds,
          1 / fps + 0.005,
          key,
        );
        p.fly(0.5);
        near(p.input[axis], sign * limit, 1e-9);
        assert.equal(p.input.thr, 0.32);
        p.release(key);
        p.fly(1 / 30);
        assert.equal(p.input[axis], 0);
      }
  });

  test(`a short tap changes the throttle a little and it stays there at ${fps} fps`, () => {
    for (const key of ['KeyW', 'KeyS']) {
      const p = pilot({ fps });
      p.press(key);
      isGentle(p.change(0.1));
      p.release(key);
      assert.equal(p.change(1), 0);
    }
  });
}

test('the throttle change does not depend on the frame rate', () => {
  for (const seconds of [0.5, 1 / 6, 1 / 3]) {
    const [a, b, c] = rates.map((fps) => {
      const p = pilot({ fps });
      p.press('KeyS');
      p.fly(seconds);
      return p.input.thr;
    });
    // One simulation step can fall in the next frame.
    near(a, b, 2 * step);
    near(b, c, 2 * step);
  }
});

test('W and S together stop the throttle, and the key that stays starts gently', () => {
  const p = pilot();
  p.press('KeyW');
  p.fly(0.3);
  p.press('KeyS');
  assert.equal(p.change(0.5), 0);
  p.release('KeyS');
  isGentle(p.change(0.1));
});

test('a direct change from W to S starts gently', () => {
  const p = pilot();
  p.press('KeyW');
  p.fly(0.35);
  p.release('KeyW');
  p.press('KeyS');
  const change = p.change(0.1);
  assert.ok(change < 0);
  isGentle(change);
});

test('a quick second press of the same key starts gently', () => {
  const p = pilot();
  p.press('KeyW');
  p.fly(0.35);
  p.release('KeyW');
  p.press('KeyW'); // No simulation step sees the release.
  isGentle(p.change(0.1));
});

test('the key repeat of the keyboard does not start the press again', () => {
  const p = pilot();
  p.press('KeyW');
  for (let i = 0; i < 12; i++) {
    p.press('KeyW');
    p.fly(0.05);
  }
  assert.equal(p.input.thr, 1);
});

test('Shift makes a held throttle key fast only while it is down', () => {
  const p = pilot({ thr: 0 });
  p.press('KeyW');
  p.fly(0.05);
  p.press('ShiftLeft');
  near(p.change(0.05), 10, 0.9);
  p.release('ShiftLeft');
  near(p.change(0.05), 1.2, 0.2);
});

test('short taps of S land on Easy Kestrel from a hover over the pad', () => {
  const o = { ...defaults, course: 'pad' },
    s = spawn(o),
    p = pilot({ afterStep: () => s.complete || s.crash || advance(s, o) });
  hoverAbove(s, o, kestrel.x * s.scale, kestrel.z * s.scale);
  s.input = p.input;
  p.input.thr = spawn(o).input.thr;
  for (let i = 0; i < 2; i++) {
    p.press('KeyS');
    p.fly(0.1);
    p.release('KeyS');
    p.fly(0.3);
  }
  p.fly(12);
  assert.ok(s.complete && !s.crash && !s.bump.count);
});
