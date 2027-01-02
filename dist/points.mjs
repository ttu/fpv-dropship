import { speedScale } from './boarding.mjs';
import { archDistance } from './arch.mjs';
import { groundDistance } from './terrain.mjs';
const ceiling = 10, // m from the nearest surface
  slowest = 20, // km/h
  // The contact state has short gaps during a long slide. This time in seconds covers them.
  touchPause = 0.25;

export const earnsPoints = (course) => course === 'free';

// The distance in metres to the nearest ground or rock in any direction, at most `ceiling`.
export function surfaceDistance(s, course) {
  const k = s.scale,
    x = s.x / k,
    y = s.y / k,
    z = s.z / k;
  return k * archDistance(x, y, z, groundDistance(course, x, y, z, ceiling / k));
}

// Call this after each simulation step.
export function addPoints(s, course, dt) {
  if (!earnsPoints(course)) return;
  // `ground` stays false on a slope, so use the contact state too.
  if (s.ground || s.bump.cooldown) s.touched = s.time;
  const speed = Math.sqrt(s.vx * s.vx + s.vy * s.vy + s.vz * s.vz),
    kmh = speed * speedScale;
  if (kmh < slowest || s.time - s.touched < touchPause) return;
  s.points += (ceiling - surfaceDistance(s, course)) * (kmh / 100) * speed * dt;
}
