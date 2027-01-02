import test from 'node:test';
import assert from 'node:assert/strict';
import { advance, step } from '../dist/shared/flight.mjs';
import { beginImpact, advanceImpact } from '../dist/shared/impact.mjs';
import { drawImpact } from '../dist/shared/burst.mjs';
import { defaults, spawn } from './spawn.mjs';

test('a fatal cliff collision cuts the motors, spins the airframe, and preserves the original flight', () => {
  const o = { ...defaults, course: 'valley', level: 3 },
    s = spawn(o);
  s.defence.hull = 5;
  for (let i = 0; i < 12 / step && !s.crash; i++) advance(s, o);
  assert.equal(s.crash, 'Terrain impact');
  const original = structuredClone({ ...s, mission: null }),
    fx = beginImpact(s);
  assert.ok(fx);
  assert.equal(fx.body.motor, 0);
  let peakRoll = 0;
  for (let i = 0; i < Math.floor(fx.duration * 60) - 1; i++) {
    assert.equal(advanceImpact(fx, 1 / 60), false);
    const b = fx.body;
    peakRoll = Math.max(peakRoll, Math.abs(b.r));
    assert.ok(Math.abs(Math.hypot(...b.q) - 1) < 1e-8);
    assert.ok(b.y >= fx.ground(b.x, b.z) - 1e-6);
  }
  assert.ok(peakRoll > 0);
  assert.equal(advanceImpact(fx, 0.3), true);
  assert.equal(fx.age, fx.duration);
  assert.deepEqual({ ...s, mission: null }, original);
  assert.equal(beginImpact(spawn(o)), null);
});

// Sum angular travel over the whole animation. A final attitude alone could
// look upright after several complete rolls.
function motion(fx) {
  let degrees = 0,
    rise = 0;
  const b = fx.body,
    y = b.y;
  while (fx.age < fx.duration) {
    const dt = Math.min(1 / 120, fx.duration - fx.age);
    advanceImpact(fx, dt);
    degrees += (Math.hypot(b.r, b.p, b.yaw) * dt * 180) / Math.PI;
    rise = Math.max(rise, b.y - y);
  }
  return { degrees, rise };
}
test('slow impacts bounce in practice and finish the mission on Pad 07', () => {
  for (const course of ['free', 'pad', 'descent']) {
    const o = { ...defaults, course, start: 'hover', level: 3 },
      s = spawn(o);
    const [x, z] = course === 'pad' ? [8, 81] : course === 'descent' ? [27, 236] : [0, 0];
    Object.assign(s, { x: x * s.scale, z: z * s.scale, y: 0.145, vy: -5, vz: 0 });
    advance(s, o);
    assert.equal(s.bump.reason, course === 'free' ? 'Ground impact' : 'Hard landing');
    assert.equal(Math.round(s.bump.speed), 18);
    if (course === 'descent') assert.ok(s.complete && !s.crash && s.ground && s.vy === 0);
    else assert.ok(!s.crash && !s.complete && s.vy > 0 && s.vy < 1);
    assert.equal(beginImpact(s), null);
    assert.ok((s.defence ?? s.bump).hull >= 90);
  }
});
test('rotation follows impact speed across the 50 km/h mark on both practice courses', () => {
  for (const course of ['free', 'pad']) {
    let previous = 0;
    for (const kmh of [18, 35, 49, 50, 51, 100, 200, 320]) {
      const s = Object.assign(spawn({ ...defaults, course, start: 'hover' }), {
        x: (8 * 9) / 16,
        z: (81 * 9) / 16,
        y: 0.14,
        vz: kmh / 3.6,
        crash: 'Ground impact',
      });
      const { degrees } = motion(beginImpact(s));
      assert.ok(degrees > previous);
      if (kmh <= 51) assert.ok(degrees < 12);
      if (kmh === 100) assert.ok(degrees < 40);
      if (kmh === 320) assert.ok(degrees > 180);
      previous = degrees;
    }
  }
});

const pass = { ...defaults, course: 'valley' };
test('each survivable shot keeps the pilot in control until hull destruction', () => {
  const s = spawn(pass);
  s.input.thr = 0.38;
  let hits = 0;
  for (let i = 0; i < 20 / step && !s.crash; i++) {
    advance(s, pass);
    if (s.defence.hits === hits) continue;
    hits++;
    if (hits < 4) assert.equal(beginImpact(s), null);
  }
  assert.equal(hits, 4);
  assert.equal(s.crash, 'Hull destroyed');
  const fx = beginImpact(s);
  assert.ok(fx);
  assert.equal(advanceImpact(fx, 0.8), false);
  assert.notDeepEqual(fx.body.up, s.up);
  assert.ok(advanceImpact(fx, 2));
});

test('only physical failures and hull loss start the crash sequence', () => {
  const s = spawn(pass);
  for (const [course, crash] of [
    ['carrier', 'Missed approach'],
    ['courier', 'Leader escaped'],
    ['port', 'Time expired'],
    ['valley', 'Missed exit'],
    ['valley', 'Outside flight area'],
    ['valley', ''],
  ]) {
    assert.equal(beginImpact({ ...spawn({ ...pass, course }), crash }), null);
  }
  for (const crash of [
    'Ground impact',
    'Gate strike',
    'Outpost collision',
    'Hard landing',
    'Hull strike',
    'Colony collision',
    'Too much drift',
    'Excessive tilt',
    'Outside Pad 07',
    'Approach too fast',
  ]) {
    const fx = beginImpact({ ...s, crash });
    assert.ok(fx);
    assert.equal(advanceImpact(fx, 0.5), false);
    assert.ok(advanceImpact(fx, 2));
  }
});

test('reduced motion gives a brief impact cue with a stationary camera', () => {
  const s = spawn(pass);
  s.crash = 'Ground impact';
  const fx = beginImpact(s, true);
  assert.ok(!advanceImpact(fx, 0.2));
  assert.deepEqual(fx.body.q, s.q);
  assert.equal(fx.body.z, s.z);
  assert.ok(advanceImpact(fx, 0.6));
});

test('the crash effects, physics and all camera modules load from the same build', async () => {
  const { readdir } = await import('node:fs/promises');
  const { generatedFiles } = await import('../scripts/version.mjs');
  const dist = new URL('../dist/', import.meta.url);
  const html = generatedFiles()['index.html'];
  const version = html.match(/app\.mjs\?v=(\w+)/)[1];
  const { imports } = JSON.parse(html.match(/<script type="importmap">([\s\S]*?)<\/script>/)[1]);
  for (const file of await readdir(dist)) {
    if (file.endsWith('.mjs') && file !== 'app.mjs')
      assert.equal(imports['./' + file], './' + file + '?v=' + version);
  }
  assert.ok(html.includes('style.css?v=' + version));
});

test('impact graphics use only red line strokes and clear before retry', () => {
  const strokes = [];
  const c = {
    save() {},
    restore() {},
    translate() {},
    rotate() {},
    beginPath() {},
    moveTo() {},
    lineTo() {},
    stroke() {
      strokes.push(this.strokeStyle);
    },
  };
  for (const reduced of [true, false]) {
    const fx = beginImpact({ ...spawn(pass), crash: 'Terrain impact', vz: 70 }, reduced);
    for (const time of reduced ? [0.2] : [0.1, fx.duration * 0.5, fx.duration * 0.85]) {
      strokes.length = 0;
      fx.age = time;
      drawImpact(c, 900, 450, fx);
      assert.ok(strokes.length > 0 && strokes.every((color) => /^#ff[02]/.test(color)));
    }
    strokes.length = 0;
    fx.age = fx.duration;
    drawImpact(c, 900, 450, fx);
    assert.equal(strokes.length, 0);
  }
});
