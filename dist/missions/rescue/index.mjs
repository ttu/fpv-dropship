import { clock } from '../../shared/clock.mjs';
import { metresText } from '../../shared/scale.mjs';
import { strayCityPlaces } from '../../shared/recorded-tips.mjs';
import { cityTips, streetTip } from '../../shared/tips.mjs';
import { limits } from './limits.mjs';
import { rules } from './rules.mjs';
import { scene } from './scene.mjs';
import { holdSeconds, rescues } from './trip.mjs';

function task(level) {
  const { stops, anyOrder } = rescues[level - 1],
    time = clock(limits[level - 1].seconds);
  if (stops.length === 1) return `Bring the patient to the clinic within ${time}.`;
  const patients = `${stops.length} patients`;
  return anyOrder
    ? `Bring ${patients} to the clinic in any order. You have ${time} for each.`
    : `Bring ${patients} to the clinic within ${time} each.`;
}
export const rescue = {
  id: '06',
  name: 'Bring Them Home',
  finish: 'Brought home',
  routes: [2, 2, 2],
  height: 9,
  limits,
  ...rules,
  scene,
  texts(level, scale) {
    const { ceiling, speed } = limits[level - 1];
    return {
      task: task(level),
      brief:
        'Hurt people wait around the city. Hover low, take them aboard and fly back to the clinic.',
      tip: `Stay inside the circle for ${holdSeconds} seconds, below ${metresText(ceiling * scale)} m and at ${speed} m/s or less. Hover or land. Each patient has a full clock, which runs until the clinic.`,
    };
  },
  tips: {
    ...strayCityPlaces,
    ...cityTips,
    'Time expired': 'Time ran out. Fly faster between the stops and brake early.',
    'Outside flight area': 'Stay lower. Fly along the streets or just above the rooftops.',
  },
  otherTip: streetTip,
};
