import { speedScale } from './scale.mjs';
const ceiling = 10, // m from the nearest surface
  slowest = 20, // km/h
  // The contact state has short gaps during a long slide. This time in seconds covers them.
  touchPause = 0.25;

/** Only a level that measures the distance to its surfaces earns points. */
export const earnsPoints = (mission) => !!mission.surfaceDistance;

// The distance in metres to the nearest ground or rock in any direction, at most `ceiling`.
export function surfaceDistance(s) {
  const k = s.scale;
  return k * s.mission.surfaceDistance({ x: s.x / k, y: s.y / k, z: s.z / k }, ceiling / k);
}

// Call this after each simulation step.
export function addPoints(s, dt) {
  if (!earnsPoints(s.mission)) return;
  // `ground` stays false on a slope, so use the contact state too.
  if (s.ground || s.bump.cooldown) s.touched = s.time;
  const speed = Math.sqrt(s.vx * s.vx + s.vy * s.vy + s.vz * s.vz),
    kmh = speed * speedScale;
  if (kmh < slowest || s.time - s.touched < touchPause) return;
  s.points += (ceiling - surfaceDistance(s)) * (kmh / 100) * speed * dt;
}
