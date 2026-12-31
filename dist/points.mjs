import { speedScale } from './boarding.mjs';
import { clearance } from './terrain.mjs';
const ceiling = 10, // m
  slowest = 20, // km/h
  // The contact state has short gaps during a long slide. This time in seconds covers them.
  touchPause = 0.25;

export const earnsPoints = (course) => course === 'free' || course === 'harbor';

// Call this after each simulation step. The height is the ALT on the display.
export function addPoints(s, course, dt) {
  if (!earnsPoints(course)) return;
  // `ground` stays false on a slope, so use the contact state too.
  if (s.ground || s.bump.cooldown) s.touched = s.time;
  const speed = Math.sqrt(s.vx * s.vx + s.vy * s.vy + s.vz * s.vz),
    kmh = speed * speedScale;
  if (kmh < slowest || s.time - s.touched < touchPause) return;
  const height = clearance(s, course);
  if (height < ceiling) s.points += (ceiling - height) * (kmh / 100) * speed * dt;
}
