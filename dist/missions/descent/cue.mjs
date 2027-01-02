import { weather } from './sky.mjs';

function cloudCue({ y }, down) {
  if (y > weather.top)
    return down < 3 ? 'Lower throttle to descend' : 'Hold course into the cloud deck';
  return down > 13 ? 'Reduce descent rate' : 'In cloud · Hold course';
}
const isTooFast = ({ y }, { speed, limit }) =>
  speed > 11 || (speed > 6 && y < 38) || (speed > limit && y < 12);
function padCue({ drift, driftLimit, tilted, speed, limit }) {
  if (drift > driftLimit) return 'Brake to stay over Pad 07';
  if (tilted) return 'Level the ship';
  return speed > limit ? 'Slow descent to protect hull' : 'Over 07 · Set down gently';
}
function searchCue({ y, scale }, { drift, driftLimit, offset, padRadius }) {
  if (y < 6) return 'Climb clear of the buildings';
  // Give the pilot time to brake before crossing the rim after the last gate.
  if (drift > driftLimit && offset < Math.max(34, padRadius + (drift * 1.5) / (scale ?? 1)))
    return 'Brake before touchdown';
  return offset < 34 ? 'Center the pad on radar' : 'Find amber Pad 07';
}
function finalCue(s, a) {
  if (isTooFast(s, a)) return 'Raise throttle · Slow descent';
  if (a.speed > 7 && a.offset > 75 && s.y < 63) return 'Raise throttle · Find Pad 07';
  return a.overPad ? padCue(a) : searchCue(s, a);
}
export function descentCue(s, a) {
  if (a.overPad && s.y < 38 && !a.ready) return 'Raise throttle · Hull at risk';
  if (s.up[1] < 0.3) return 'Recover · Level the ship';
  return s.y > weather.base + 12 ? cloudCue(s, a.speed) : finalCue(s, a);
}
