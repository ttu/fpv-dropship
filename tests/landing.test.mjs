import test from 'node:test';
import assert from 'node:assert/strict';
import { advance, spawn, step, defaults, rad } from '../dist/flight.mjs';
import {
  approach,
  contact,
  destination,
  missionCopy,
  practiceThrottle,
  practiceCue,
  cameraTilt,
  kestrel,
  touchdownView,
} from '../dist/missions.mjs';
import { layoutState } from '../dist/scale.mjs';
import { flyTo, hoverAbove, steer } from './sticks.mjs';
import { descentCue } from '../dist/descent.mjs';

function hoverOverPad(o) {
  const s = spawn(o);
  hoverAbove(s, o, kestrel.x * s.scale, kestrel.z * s.scale);
  return s;
}
function practice(o, throttle) {
  const s = hoverOverPad(o);
  s.input.thr = throttle / 100;
  for (let i = 0; i < 15 / step && !s.complete && !s.bump.count; i++) advance(s, o);
  return s;
}
test('Easy Kestrel accepts a broad throttle range from a hover over the pad', () => {
  const o = { ...defaults, course: 'pad' };
  assert.equal(practiceThrottle(o.hover), 29);
  for (let throttle = 0; throttle <= 31; throttle++) {
    const s = practice(o, throttle);
    assert.ok(s.complete && !s.crash && !s.bump.count, throttle + '%');
  }
  assert.ok(practice({ ...o, level: 2 }, 0).bump.goAround);
});
// Flies from the normal start to a point on the pad, in layout units from its center.
function landAt(o, dx, dz) {
  const s = spawn(o),
    p = destination(o.course, 0, o.level);
  const x = (p.x + dx) * s.scale,
    z = (p.z + dz) * s.scale;
  for (let i = 0; i < 60 / step && !s.complete && !s.crash && !s.bump.count; i++) {
    if (i % 24 === 0) {
      const down = Math.hypot(x - s.x, z - s.z) < 0.5 ? 1.2 : 0;
      steer(s, o, flyTo(x - s.x, s.vx), 2 * (-down - s.vy), flyTo(z - s.z, s.vz));
    }
    advance(s, o);
  }
  return s;
}
test('Kestrel starts with the pad ahead, close to the horizon', () => {
  let previous = 0;
  for (const level of [1, 2, 3])
    for (const topSpeed of [80, 142]) {
      const o = { ...defaults, course: 'pad', topSpeed, level };
      const s = layoutState(spawn(o)),
        a = approach(s, 'pad');
      assert.equal(s.fwd[2], 1);
      assert.ok(Math.abs(a.dx) < a.dz * Math.tan(15 * rad));
      // A phone on its side shows about 6 degrees below the horizon above the instruments.
      assert.ok(-a.dy < a.dz * Math.tan(6 * rad));
      if (topSpeed === 80) assert.ok(a.offset > previous);
      previous = a.offset;
      assert.equal(practiceCue(s, a, o.hover), 'Approach the amber pad');
    }
});
test('at Kestrel the camera keeps the selected uptilt while the ship climbs and flies to the pad', () => {
  for (const level of [1, 2, 3])
    for (const tilt of [0, 20, 50]) {
      const o = { ...defaults, course: 'pad', level, tilt },
        s = spawn(o),
        { x, y, z } = s;
      assert.equal(cameraTilt(s, o), tilt);
      s.input.thr = 0.5;
      for (let i = 0; i < 1 / step; i++) advance(s, o);
      assert.ok(s.y > y + 1 && s.x === x && s.z === z);
      assert.equal(cameraTilt(s, o), tilt);
      hoverAbove(s, o, kestrel.x * s.scale, kestrel.z * s.scale);
      assert.ok(approach(layoutState(s), 'pad').overPad);
      assert.equal(cameraTilt(s, o), tilt);
    }
});
test('the Kestrel cue allows speed and tilt until the pad is near', () => {
  const o = { ...defaults, course: 'pad', level: 3 },
    s = layoutState(spawn(o));
  Object.assign(s, { vz: 10, up: [0, Math.cos(35 * rad), Math.sin(35 * rad)] });
  assert.equal(practiceCue(s, approach(s, 'pad'), o.hover), 'Approach the amber pad');
  s.z = kestrel.z - 30;
  assert.equal(practiceCue(s, approach(s, 'pad'), o.hover), 'Level the ship');
  s.up = [0, 1, 0];
  assert.equal(practiceCue(s, approach(s, 'pad'), o.hover), 'Brake to 3 m/s');
});
test('a Kestrel touchdown shows the landing spot from above and keeps the result', () => {
  for (const topSpeed of [80, 142])
    for (const level of [1, 2, 3])
      for (const [dx, dz] of [
        [0, 0],
        [5, -6],
      ]) {
        const o = { ...defaults, course: 'pad', topSpeed, level };
        const s = landAt(o, dx, dz);
        assert.ok(s.complete && !s.crash);
        const before = structuredClone(s),
          view = touchdownView(s),
          eye = layoutState(view);
        assert.equal(cameraTilt(eye, o), -90);
        assert.equal(view.x, s.x);
        assert.equal(view.z, s.z);
        assert.deepEqual(view.up, [0, 1, 0]);
        assert.ok(Math.abs(Math.hypot(...view.fwd) - 1) < 1e-9);
        assert.ok(view.fwd[0] * s.fwd[0] + view.fwd[2] * s.fwd[2] > 0);
        // An upright phone at the smallest field of view shows 32 degrees to each side.
        assert.ok(approach(eye, 'pad').offset < eye.y * Math.tan(32 * rad));
        assert.deepEqual(s, before);
      }
});
test('the Easy hint works with both speeds and custom hover and thrust settings', () => {
  for (const topSpeed of [80, 142])
    for (const hover of [20, 32, 50])
      for (const power of [3, 5.5, 10]) {
        const o = { ...defaults, course: 'pad', topSpeed, hover, power };
        const s = layoutState(hoverOverPad(o)),
          thr = practiceThrottle(hover);
        assert.ok(practiceCue(s, approach(s, 'pad'), hover).includes(thr + '%'));
        assert.ok(practice(o, thr).complete);
      }
});
test('landing cues, limits and scoring agree all around both rims at every difficulty', () => {
  for (const course of ['pad', 'descent'])
    for (const topSpeed of [80, 142])
      for (const level of [1, 2, 3]) {
        const o = { ...defaults, course, topSpeed, level },
          m = missionCopy(course, level);
        const p = destination(course, 0, level);
        const pad = course === 'pad';
        assert.equal(m.limit, (pad ? [8, 5, 1.7] : [5, 3.2, 1.7])[level - 1]);
        assert.equal(m.driftLimit, (pad ? [10, 7, 3] : [7, 5, 3])[level - 1]);
        assert.equal(m.tiltLimit, (pad ? [50, 40, 25] : [40, 30, 25])[level - 1]);
        assert.equal(m.padRadius, (pad ? [12.5, 11, 10] : [16, 14, 12])[level - 1]);
        if (pad) assert.ok(m.tip.includes(m.tiltLimit + '°'));
        else assert.match(m.tip, /any hull remaining/);
        const check = (r, angle, down, drift, tilt, reason) => {
          const s = spawn(o);
          Object.assign(s, {
            x: (p.x + r * Math.cos(angle)) * s.scale,
            z: (p.z + r * Math.sin(angle)) * s.scale,
            y: 0.14,
            vx: drift,
            vz: 0,
            vy: -down,
            up: [Math.sin(tilt * rad), Math.cos(tilt * rad), 0],
          });
          const a = approach(layoutState(s), course);
          assert.equal(a.ready, course === 'descent' ? a.overPad : !reason);
          contact(s, course);
          assert.equal(!!s.complete, a.ready);
          assert.equal(s.bump.reason, reason);
          if (!reason) assert.equal((s.defence ?? s.bump).hull, 100);
        };
        for (let j = 0; j < 48; j++) {
          check(m.padRadius, (j * Math.PI) / 24, m.limit, m.driftLimit, m.tiltLimit, '');
          check(
            m.padRadius + 0.05,
            (j * Math.PI) / 24,
            1,
            0,
            0,
            pad ? 'Off pad' : 'Outside Pad 07',
          );
        }
        check(0, 0, m.limit + 0.05, 0, 0, 'Hard landing');
        check(0, 0, 1, m.driftLimit + 0.05, 0, 'Too much drift');
        check(0, 0, 1, 0, m.tiltLimit + 1, 'Excessive tilt');
      }
});
test('a fast final approach to Sable warns before the drone reaches the pad', () => {
  const s = layoutState(spawn({ ...defaults, course: 'descent' }));
  Object.assign(s, { x: 27, y: 18, z: 194, vz: 12, vy: -3 });
  assert.equal(descentCue(s, approach(s, 'descent')), 'Brake before touchdown');
  s.z = 222;
  s.vz = 5;
  assert.equal(descentCue(s, approach(s, 'descent')), 'Over 07 · Set down gently');
});

function finalApproach(level, topSpeed, fromRim, down, drift) {
  const o = { ...defaults, course: 'descent', level, topSpeed };
  const s = spawn(o),
    p = destination(o.course, 0, level);
  s.defence.next = s.defence.cleared = s.defence.gates.length;
  Object.assign(s, {
    x: p.x * s.scale,
    z: (p.z - missionCopy(o.course, level).padRadius) * s.scale - fromRim,
    y: 0.1405,
    vx: 0,
    vz: drift,
    vy: -down,
    q: [0, 0, 0, 1],
    motor: 0,
  });
  s.input.thr = 0;
  return { s, o };
}
function runTicks(s, o, n) {
  for (let i = 0; i < n && !s.complete && !s.crash; i++) advance(s, o);
}
test('Sable credits a gentle approach that rolls across the Pad 07 rim', () => {
  for (const level of [1, 2, 3])
    for (const topSpeed of [80, 142]) {
      const { s, o } = finalApproach(level, topSpeed, 0.05, 1, 2);
      advance(s, o);
      assert.ok(!s.complete && !approach(layoutState(s), o.course).overPad);
      runTicks(s, o, 240);
      assert.ok(approach(layoutState(s), o.course).overPad);
      assert.ok(s.complete && !s.crash && !s.bump.goAround);
      assert.equal(s.defence.hull, 100);
      assert.equal(s.defence.cleared, 14);
    }
});
test('Sable counts any surviving touchdown, even with excessive drift or tilt', () => {
  for (const level of [1, 2, 3])
    for (const topSpeed of [80, 142]) {
      for (const [fromRim, down, drift] of [
        [0.05, 6, 2],
        [0.05, 1, 8],
        [-1, 6, 0],
        [-1, 1, 8],
      ]) {
        const { s, o } = finalApproach(level, topSpeed, fromRim, down, drift);
        runTicks(s, o, 360);
        assert.ok(s.complete && !s.crash && s.ground && !s.bump.goAround);
        assert.ok(s.defence.hull > 0);
      }
      const { s, o } = finalApproach(level, topSpeed, -1, 1, 9);
      s.defence.hull = 1;
      s.q = [0, 0, Math.sin(35 * rad), Math.cos(35 * rad)];
      advance(s, o);
      assert.ok(s.complete && !s.crash && s.defence.hull === 1);
    }
});
test('Pad 07 resolves damage once and awards even 1% hull, never 0%', () => {
  for (const topSpeed of [80, 142])
    for (const level of [1, 2, 3]) {
      for (const hull of [12, 10, 9, 1]) {
        const { s, o } = finalApproach(level, topSpeed, -2, 5.5, 0);
        s.defence.hull = hull;
        const a = approach(layoutState(s), o.course);
        assert.equal(a.ready, hull > 9);
        advance(s, o);
        assert.equal(s.bump.loss, 9);
        assert.equal(s.defence.hull, Math.max(0, hull - 9));
        assert.equal(!!s.complete, hull > 9);
        assert.equal(s.crash, hull > 9 ? '' : 'Hard landing');
        assert.ok(!s.bump.goAround);
        if (s.complete) assert.ok(s.touchdownSpeed > 5.5 && s.touchdownSpeed < 5.6 && s.ground);
        advance(s, o);
        assert.equal(s.bump.count, 1);
      }
    }
});
test('touching down outside Pad 07 or flying over it is insufficient', () => {
  const { s, o } = finalApproach(1, 80, 0.5, 1, 2);
  runTicks(s, o, 360);
  assert.ok(!s.complete && !s.crash && s.ground);
  s.z = 236 * s.scale;
  s.y = 0.2;
  s.vy = -1;
  advance(s, o);
  assert.ok(!s.complete);
  runTicks(s, o, 60);
  assert.ok(s.complete && !s.crash);
});
