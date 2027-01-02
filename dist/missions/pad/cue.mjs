import { landingSites, tooLow } from './sites.mjs';

// A suggested starting point for the Easy hover exercise, never applied
// to the motor. The pilot controls the entire descent.
export const practiceThrottle = (hover) => Math.round(0.91 * hover);
function descentCue(s, a, hover) {
  if (a.drift < 0.3 && Math.abs(s.vy) < 0.2)
    return s.level === 1
      ? 'Ease throttle to ' + practiceThrottle(hover) + '%'
      : 'Ease throttle below ' + hover + '% to descend';
  return s.vy > 0.2 ? 'Lower throttle to descend' : 'Over pad · Land at ≤ ' + a.limit + ' m/s';
}
function approachCue(s, a) {
  if (tooLow(landingSites[s.level - 1], { dx: -a.dx, y: s.y, dz: -a.dz }))
    return s.level === 2 ? 'Climb above the tower' : 'Climb over the walls';
  if (a.drift > a.driftLimit) return 'Brake to ' + a.driftLimit + ' m/s';
  return a.overPad ? '' : 'Center the pad on radar';
}
export function practiceCue(s, a, hover) {
  // The way to the pad needs more tilt and speed than the touchdown.
  const far = a.offset > 40;
  if (a.tilted && !far) return 'Level the ship';
  if (a.speed > a.limit) return 'Raise throttle to slow down';
  if (far) return 'Approach the amber pad';
  return approachCue(s, a) || descentCue(s, a, hover);
}
