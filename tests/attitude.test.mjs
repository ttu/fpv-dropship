import test from 'node:test';
import assert from 'node:assert/strict';
import { attitude, cameraHorizon } from '../dist/shared/drawing/instruments.mjs';
import { cameraTilt } from '../dist/shared/drawing/view.mjs';
import { descentCue } from '../dist/missions/descent/cue.mjs';
import { basis, rad } from '../dist/shared/flight.mjs';
import { defaults, spawn } from './spawn.mjs';

const near = (v, expected) =>
  assert.ok(Math.abs(v - expected) < 1e-8, `${v} differs from ${expected}`);
function axes(pitch, roll) {
  const x = (-pitch * rad) / 2,
    z = (-roll * rad) / 2;
  const s = {
    q: [
      Math.sin(x) * Math.cos(z),
      -Math.sin(x) * Math.sin(z),
      Math.cos(x) * Math.sin(z),
      Math.cos(x) * Math.cos(z),
    ],
  };
  basis(s);
  return s;
}
function camera(s, angle) {
  const t = Math.sin(angle * rad),
    a = Math.cos(angle * rad);
  return [
    s.right,
    s.up.map((v, i) => v * a - s.fwd[i] * t),
    s.fwd.map((v, i) => v * a + s.up[i] * t),
  ];
}
test('gauge reports body pitch and bank, including inverted flight', () => {
  for (const bank of [-179, -140, -90, -50, 0, 45, 90, 135, 179, 180]) {
    for (const pitch of [-67, -20, 0, 24, 64]) {
      const v = attitude(axes(pitch, bank));
      near(v.pitch, pitch);
      near(v.roll, bank);
      assert.ok(!v.vertical);
    }
  }
});
test('camera points at the horizon in the initial descent, while the gauge reads nose down', () => {
  const s = spawn({ ...defaults, course: 'descent' });
  const h = cameraHorizon(...camera(s, defaults.tilt), 300);
  near(attitude(s).pitch, -20);
  near(h.offset, 0);
  near(h.angle, 0);
  const hover = axes(0, 0);
  near(attitude(hover).pitch, 0);
  near(cameraHorizon(...camera(hover, 20), 300).offset, 300 * Math.tan(20 * rad));
});
test('Sable holds the selected camera angle from orbital entry to Pad 07', () => {
  for (const tilt of [0, 20, 37, 50]) {
    const o = { ...defaults, course: 'descent', tilt },
      s = spawn(o);
    const last = s.defence.gates.at(-1);
    for (const [time, z] of [
      [0, s.z],
      [12, 0],
      [60, last.z],
      [64, last.z + 25],
    ]) {
      Object.assign(s, { time, z });
      near(cameraTilt(s, o), tilt);
    }
  }
});
test('HUD follows the world horizontal plane for combined bank, pitch and camera uptilt', () => {
  const f = 350;
  for (const bank of [-164, -90, -35, 11, 45, 84, 170, 180]) {
    for (const pitch of [-70, -20, 0, 24, 64]) {
      for (const tilt of [0, 20, 50]) {
        const [R, U, F] = camera(axes(pitch, bank), tilt);
        const horizon = cameraHorizon(R, U, F, f);
        // Inverted at -70 degrees with 20 degrees uptilt the camera points straight down.
        if (bank === 180 && pitch === -70 && tilt === 20) {
          near(F[1], -1);
          assert.equal(horizon, null);
          continue;
        }
        const { angle, offset } = horizon;
        for (const along of [-150, 0, 150]) {
          const x = along * Math.cos(angle) - offset * Math.sin(angle);
          const y = along * Math.sin(angle) + offset * Math.cos(angle);
          near(x * R[1] - y * U[1] + f * F[1], 0);
          // A short tick on the downward side must project into the ground hemisphere.
          assert.ok(-Math.sin(angle) * R[1] - Math.cos(angle) * U[1] < 0);
        }
      }
    }
  }
});
test('at vertical pitch the sphere remains meaningful without projecting a false horizon', () => {
  for (const pitch of [-90, 90]) {
    const s = axes(pitch, 0),
      v = attitude(s);
    assert.ok(v.vertical);
    near(v.pitch, pitch);
    assert.ok(Number.isFinite(v.roll));
    assert.equal(cameraHorizon(...camera(s, 0), 320), null);
  }
});

test('cloud guidance prioritizes attitude recovery over holding course', () => {
  for (const y of [145, 85, 40]) {
    const s = { ...axes(-20, 145), y };
    assert.equal(descentCue(s, { speed: 8, offset: 130 }), 'Recover · Level the ship');
  }
});
