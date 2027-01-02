import { lowAfter, warningStep, warningSteps } from '../../shared/terrain.mjs';
import { nearShortcut, passes, wayCenter } from './route.mjs';

// Names the side of the cliff in the pass as the pilot sees it.
// The ground between the green lights is the floor, not a cliff.
export function cliffWarning(s, margin) {
  let short = false;
  for (let i = 0; i <= warningSteps; i++) {
    const t = i * warningStep,
      x = (s.x + t * s.vx) / s.scale,
      z = (s.z + t * s.vz) / s.scale;
    if (i === 0) short = nearShortcut(x, z, s.level);
    const offset = x - wayCenter(z, s.level, short);
    if (lowAfter(s, margin, t) && Math.abs(offset) > passes[s.level - 1].rail)
      return offset * s.right[0] < 0 ? 'Cliff left!' : 'Cliff right!';
    // A rock step stops the drone before it gets to the cliff.
    if (lowAfter(s, 0, t)) return '';
    // The rock between the two ways is beside the way that the drone is in before it.
    short = nearShortcut(x, z, s.level);
  }
  return '';
}
