import { advance, rates, rad, step, thrust, dragFactor } from '../dist/shared/flight.mjs';
import { clamp } from '../dist/shared/numbers.mjs';

// Test pilot uses the same two sticks and rate curves as the player.
// It samples the upcoming curve ten times per second, with no position,
// velocity or attitude changes outside the normal physics integrator.
export function stickFor(curve, target) {
  let low = 0,
    high = 1;
  for (let i = 0; i < 16; i++) {
    const mid = (low + high) / 2;
    if (curve(mid) < target) low = mid;
    else high = mid;
  }
  return (low + high) / 2;
}

// A pilot moves a stick in steps of 0.002, so that the recordings can keep each position exactly.
export const stickSteps = 500;
export const stickStep = (value) => Math.round(value * stickSteps) / stickSteps;

// Test pilot commands only the normal acro sticks, including braking
// over the landing pad. Aim the lift vector along the desired acceleration.
export function steer(s, o, ax, ay, az) {
  const speed = Math.hypot(s.vx, s.vy, s.vz),
    factor = dragFactor(speed, o);
  const drag = factor * (0.012 * speed * factor + 0.052 + 0.13 * s.motor);
  const force = [ax + drag * s.vx, ay + 9.81 + drag * s.vy, az + drag * s.vz];
  const mag = Math.hypot(...force);
  const rate = (axis, basis) => {
    const error = force.reduce((a, v, i) => a + v * basis[i], 0) / mag;
    return Math.sign(error) * stickFor((x) => rates(x, axis, o), (Math.abs(error) * 5) / rad);
  };
  s.input.roll = stickStep(rate(0, s.right));
  s.input.pitch = stickStep(rate(1, s.fwd));
  const normal = factor * (s.vx * s.up[0] + s.vy * s.up[1] + s.vz * s.up[2]);
  s.input.thr = stickStep(
    stickFor((v) => thrust(v, o), (mag + normal * (0.082 + 0.017 * Math.abs(normal))) / 9.81),
  );
}

// Acceleration that flies to a point and stops there.
export const flyTo = (error, velocity) => clamp(0.5 * error, -5, 5) - 1.4 * velocity;

// Flies from the start to a hover above a point at the start height, with centered sticks.
// The point is in metres.
export function hoverAbove(s, o, x, z) {
  const height = s.y;
  for (let i = 0; i < 40 / step; i++) {
    if (i % 24 === 0)
      steer(s, o, flyTo(x - s.x, s.vx), 2 * (height - s.y) - 2.4 * s.vy, flyTo(z - s.z, s.vz));
    advance(s, o);
  }
  s.input.pitch = s.input.roll = 0;
}
