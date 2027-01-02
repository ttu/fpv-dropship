import test from 'node:test';
import assert from 'node:assert/strict';
import { receiver, reception } from '../dist/shared/drawing/video.mjs';

test('a held video field keeps the same tracking and noise pattern', () => {
  const field = reception(0, 'weak');
  assert.deepEqual(reception(0.02, 'weak'), field);
  assert.notEqual(reception(0.08, 'weak').tick, field.tick);
  assert.notEqual(reception(1, 'weak').roll, field.roll);
});

test('signal loss increases with cloud cover and the strongest tears stay below centre', () => {
  let min = Infinity,
    max = 0;
  for (let i = 0; i < 60 * 18; i++) {
    const t = i / 18;
    const { level, head, fault } = reception(t, 'weak');
    min = Math.min(min, level);
    max = Math.max(max, level);
    assert.ok(level > reception(t, 'stable').level);
    assert.ok(reception(t, 'weak', true).level > level);
    assert.ok(reception(t, 'weak', false, true).level > level);
    assert.ok(head > 0.95 && head < 1);
    assert.ok(fault > 0.6 && fault < 0.8);
  }
  assert.ok(max - min > 0.35);
});

test('clean mode bypasses the video buffers and playback even in a storm', () => {
  const output = {};
  const video = receiver(output);
  assert.equal(video.resize(390, 844, 'clean'), output);
  assert.equal(reception(5, 'clean', true, true).level, 0);
  video.record();
  video.play(5, true, true);
});
