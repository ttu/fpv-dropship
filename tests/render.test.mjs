import test from 'node:test';
import assert from 'node:assert/strict';
import { frameClock, displayScale, cameraScale, receiver } from '../dist/shared/drawing/video.mjs';
import { landscape } from '../dist/shared/terrain.mjs';
import { missions } from '../dist/missions/index.mjs';

test('frame budgets tolerate fractional refresh cadence, stalls and forced redraws', () => {
  for (const [quality, limit] of [
    ['balanced', 60],
    ['eco', 30],
    ['full', Infinity],
  ]) {
    for (const hz of [24, 30, 60, 90, 120, 144]) {
      const due = frameClock();
      let shown = 0;
      for (let i = 0; i < 5 * hz; i++) if (due((i * 1000) / hz, quality)) shown++;
      assert.equal(shown, 5 * Math.min(limit, hz), quality + ' at ' + hz + ' Hz');
    }
  }
  const due = frameClock();
  assert.ok(due(0, 'eco'));
  assert.ok(!due(5, 'eco'));
  assert.ok(due(6, 'eco', true));
  assert.ok(!due(10, 'eco'));
  assert.ok(due(10000, 'eco'));
  assert.ok(!due(10001, 'eco'));
  assert.ok(due(10002, 'full'));
});

test('balanced analog monitor matches its source on high-density phones', () => {
  for (const [w, h] of [
    [393, 852],
    [852, 393],
    [1920, 1080],
  ]) {
    const full = displayScale({ w, h, dpr: 3 }, 'weak', 'full');
    const balanced = displayScale({ w, h, dpr: 3 }, 'weak', 'balanced');
    const eco = displayScale({ w, h, dpr: 3 }, 'weak', 'eco');
    assert.equal(balanced, cameraScale(w, h, 'balanced'));
    assert.ok(eco < balanced && balanced < full);
    assert.ok(eco * eco * w * h <= 295001);
    assert.ok(balanced * balanced * w * h <= 440001);
    assert.ok(displayScale({ w, h, dpr: 1 }, 'clean', 'balanced') <= 1);
  }
});

test('balanced and eco retain analog playback without copying or filtering color channels', () => {
  const make = () => {
    const canvas = {},
      ctx = {
        canvas,
        copies: [],
        drawImage(source) {
          this.copies.push(source);
        },
        setTransform() {},
        createImageData(w, h) {
          return { data: new Uint8ClampedArray(w * h * 4) };
        },
        putImageData() {},
        fillRect() {},
        save() {},
        restore() {},
        createLinearGradient() {
          return { addColorStop() {} };
        },
      };
    canvas.getContext = () => ctx;
    return ctx;
  };
  const buffers = [],
    display = make(),
    old = globalThis.document;
  globalThis.document = {
    createElement() {
      const ctx = make();
      buffers.push(ctx);
      return ctx.canvas;
    },
  };
  try {
    const video = receiver(display);
    for (const quality of ['eco', 'balanced', 'full', 'eco']) {
      const camera = video.resize(393, 852, 'weak', quality);
      for (const c of [...buffers, display]) c.copies = [];
      video.record();
      video.play(1, false, false);
      assert.equal(
        buffers.some((c) => c.copies.length > 0),
        quality === 'full',
      );
      assert.equal(display.copies[0] === camera.canvas, quality !== 'full');
      assert.ok(display.copies.length > 10);
    }
  } finally {
    if (old === undefined) delete globalThis.document;
    else globalThis.document = old;
  }
});

test('terrain culling bounds contain all corners, including the shear and dips of the hard pass', () => {
  for (const course of ['port', 'narrows', 'valley', 'descent']) {
    for (const tile of landscape(missions[course].ground, 3).tiles) {
      for (const face of tile.faces)
        for (const [x, y, z] of face.vertices) {
          assert.ok(
            (tile.x - x) ** 2 + (tile.centerY - y) ** 2 + (tile.z - z) ** 2 <=
              tile.radius ** 2 + 1e-8,
          );
        }
    }
  }
});
