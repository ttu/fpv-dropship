import { holdSeconds, rescues, rescueTarget } from './trip.mjs';

function insideCue({ slow, speedLimit }, place, ceilingText) {
  if (!slow) return `Slow down to ${speedLimit} m/s`;
  // A pilot above the bridge must not descend onto it.
  return place === 'under a bridge'
    ? `Go under the bridge · Below ${ceilingText} m`
    : `Descend below ${ceilingText} m`;
}
function wayCue({ aboard, waiting }, level, place) {
  if (aboard) return 'Patient aboard · Fly to the clinic';
  const choice = rescues[level - 1].anyOrder && waiting.length > 1;
  return (choice ? 'Nearest patient: ' : 'Fly to the patient ') + place;
}
function outsideCue(s, a, { place, roof }, left) {
  // The camera looks above the circle, so the pilot needs an early cue to brake.
  const near = (a.offset - a.padRadius) * s.scale;
  if (!a.slow && near < a.speed * 3) return 'Brake · Circle ahead';
  if (s.y < roof && near < 40) return 'Climb to the roof';
  if (s.rescue.hold) return `Back into the circle · ${left}`;
  if (near < 12) return 'Center the circle on radar';
  return wayCue(s.rescue, s.level, place);
}
export function rescueCue(s, a, ceilingText) {
  const { aboard, hold } = s.rescue,
    target = rescueTarget(s.rescue, s.level);
  const left = (holdSeconds - hold).toFixed(1) + ' s';
  if (a.ready) return (aboard ? 'Handing over · ' : 'Recovering · ') + left;
  return a.inside ? insideCue(a, target.place, ceilingText) : outsideCue(s, a, target, left);
}
