import test from 'node:test';
import assert from 'node:assert/strict';
import { advance, step, rad, rates, basis } from '../dist/shared/flight.mjs';
import { mountainWind } from '../dist/shared/wind.mjs';
import { landscape } from '../dist/shared/terrain.mjs';
import { stickFor } from './sticks.mjs';
import { defaults, spawn } from './spawn.mjs';
import { missions } from '../dist/missions/index.mjs';

const city = { ...defaults, course: 'city', start: 'hover' };
const speed = 49.17 / 3.6;
const rig = (overrides) => Object.assign(spawn(city), { y: 230 }, overrides);
function fly(s, t) {
  for (let i = 0; i < Math.round(t / step); i++) advance(s, city);
  assert.ok(!s.crash, s.crash);
}
function near(a, b, tol = 1e-8) {
  assert.ok(Math.abs(a - b) < tol, `${a} vs ${b}`);
}

test('sideslip slows equally left and right, while forward and reverse coasting stay unchanged', () => {
  for (const sign of [-1, 1]) {
    const side = rig({ vx: sign * speed }),
      straight = rig({ vz: sign * speed });
    fly(side, 3);
    fly(straight, 3);
    near(straight.z * sign, 29.711, 0.01);
    assert.ok(side.x * sign > 20 && side.x * sign < 23);
    assert.ok(side.vx * sign > 0 && Math.abs(side.vx) < Math.abs(straight.vz));
    near(side.vz, 0);
    near(side.y, 230);
    assert.deepEqual(side.q, straight.q);
  }
});

test('broadside drag increases with slip speed and rotor load, including during spool-down', () => {
  // Subtract the forward coast at equal speed and throttle to isolate the
  // extra damping in the body-right direction.
  function damping(v, motor, command = motor) {
    const side = rig({ vx: v, motor }),
      forward = rig({ vz: v, motor });
    side.input.thr = forward.input.thr = command;
    advance(side, city);
    advance(forward, city);
    return (forward.vz - side.vx) / (v * step);
  }
  const idle = damping(8, 0),
    hover = damping(8, 0.32),
    full = damping(8, 1);
  assert.ok(idle > 0 && hover > idle && full > hover);
  assert.ok(damping(16, 0.32) > hover);
  assert.ok(damping(8, 1, 0) > hover && damping(8, 0, 1) < hover);
});

test('drag follows body orientation and relative airflow rather than world axes', () => {
  const straight = rig({ vz: speed });
  const turned = rig({ vz: speed, q: [0, Math.SQRT1_2, 0, Math.SQRT1_2] });
  basis(turned);
  fly(turned, 1);
  fly(straight, 1);
  assert.ok(turned.vz < straight.vz);
  near(turned.vx, 0);
  const o = { ...city, course: 'port' },
    s = spawn(o);
  s.x = 8 * s.scale;
  s.z = 1428 * s.scale;
  s.y = 26 * s.scale; // Uniform wind clear of the peaks and turbulence.
  const wind = mountainWind(
    { ...s, x: 8, z: 1428, y: 26, time: step },
    landscape(missions.port.ground).peaks,
  );
  assert.ok(wind.vx > 0 && wind.exposure === 0);
  s.vx = wind.vx + 8;
  s.vz = wind.vz;
  const still = rig({ vx: 8 });
  advance(still, city);
  advance(s, o);
  assert.ok(!s.crash, s.crash);
  near(s.vx - wind.vx, still.vx);
  near(s.vz - wind.vz, still.vz);
});

test('a banked 90 degree turn retains forward speed and sheds excess sideways momentum', () => {
  const pitch = 20 * rad,
    bank = 35 * rad,
    turnTime = 2,
    ramp = 0.25,
    omega = Math.PI / 2 / turnTime;
  const input = (axis, rate) =>
    Math.sign(rate) * stickFor((x) => rates(x, axis, city), Math.abs(rate) / rad);
  for (const sign of [-1, 1]) {
    const s = rig({ vz: speed, motor: 0.35, q: [Math.sin(pitch / 2), 0, 0, Math.cos(pitch / 2)] });
    basis(s);
    // Replay the same timed stick movements without steering to a target.
    for (let i = 0; i < turnTime / step; i++) {
      const t = (i + 0.5) * step,
        fraction = Math.min(1, t / ramp, (turnTime - t) / ramp);
      const angle = bank * fraction,
        roll = t < ramp ? bank / ramp : t > turnTime - ramp ? -bank / ramp : 0;
      s.input.pitch = input(1, -Math.cos(pitch) * Math.sin(angle) * omega);
      s.input.yaw = sign * input(2, Math.cos(pitch) * Math.cos(angle) * omega);
      s.input.roll = sign * input(0, roll + Math.sin(pitch) * omega);
      s.input.thr = 0.35 + 0.05 * fraction ** 2;
      advance(s, city);
    }
    Object.assign(s.input, { pitch: 0, roll: 0, yaw: 0, thr: 0.35 });
    fly(s, 0.2);
    near(Math.atan2(s.fwd[0], s.fwd[2]) / rad, sign * 90, 0.1);
    assert.ok(s.vx * sign > 11 && s.vz > 2);
    const exit = s.z;
    fly(s, 2);
    // The original isotropic model coasted 6.98 m past this turn.
    assert.ok(s.z - exit > 3 && s.z - exit < 5);
  }
});
