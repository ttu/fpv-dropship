import { nearShortcut, passes, wayCenter } from './route.mjs';

// The turn that the flight path needs: -1 is left and 1 is right.
function turnAhead({ x, z, vx, vz, level }, short) {
  // Target the flight path ahead of the nose, accounting for sideways drift.
  const look = Math.max(19, Math.min(24, vz * 1.65)),
    error = wayCenter(z + look, level, short) - x - vx * 1.65;
  return Math.abs(error) > passes[level - 1].rail * 0.52 ? Math.sign(error) : 0;
}
const turnTips = { '-1': 'Bank left', 0: 'Follow green lights', 1: 'Bank right' };
// Gives the text for the next bend. The position is in layout units and the velocity in m/s.
export function bendCue({ x, z, scale, level, ...s }) {
  const { bends, markers, shortcut } = passes[level - 1];
  const vx = s.vx / scale,
    vz = s.vz / scale;
  // The two ways are still one open area in the first fifth of the fork.
  const split = shortcut.z0 + 0.2 * (shortcut.z1 - shortcut.z0);
  if (z > shortcut.z0 - 45 && z < split) return 'Fork · Left is shorter';
  const short = nearShortcut(x, z, level);
  const turn = turnAhead({ x, z, vx, vz, level }, short);
  // A bank against the next arrows only corrects drift. The green lights show that better.
  const arrows = markers.find((marker) => marker.z > z);
  const agrees = short || !arrows || arrows.turn === turn;
  const tip = turnTips[agrees ? turn : 0];
  if (short) return 'Shortcut · ' + tip;
  const next = bends.findIndex((bend) => bend.z > z);
  return next === -1 ? tip : 'Bend ' + (next + 1) + '/' + bends.length + ' · ' + tip;
}
