import { clock } from '../../shared/clock.mjs';
import { metresText } from '../../shared/scale.mjs';
import { strayArch } from '../../shared/recorded-tips.mjs';
import { chases, flightHeight } from './chases.mjs';
import { limits } from './limits.mjs';
import { rules } from './rules.mjs';
import { scene } from './scene.mjs';

const routes = [
    'wide turns, a low bridge and a low roof',
    'a bridge, a roof, a circle around a tower and a raised railway',
    'steep climbs and dives, tight alleys and sudden braking',
  ],
  railwayTip = 'Fly beside the railway, like the leader.',
  rangeText = (level, scale) => metresText(limits[level - 1].range * scale);
export const courier = {
  id: '05',
  name: 'Follow the Leader',
  finish: 'Leader tracked',
  routes: [2, 2, 2],
  height: flightHeight,
  limits,
  ...rules,
  scene,
  // The flight ends at a fixed time, so a longer one is better.
  longerIsBetter: true,
  texts(level, scale) {
    const { seconds, grace } = limits[level - 1],
      { slow, fast } = chases[level - 1],
      time = clock(seconds),
      range = rangeText(level, scale),
      kmh = (speed) => Math.round(speed * scale * 3.6);
    return {
      seconds,
      range,
      task: `Track the amber ship for ${time}. Stay within ${range} m.`,
      brief: `The leader flies at ${kmh(slow)} to ${kmh(fast)} km/h. Expect ${routes[level - 1]}.`,
      tip: `Stay within ${range} m for ${time}. If you fall behind, catch up within ${grace} seconds and finish in range. Red engines mean that the leader brakes.`,
    };
  },
  tips: {
    ...strayArch,
    'Leader escaped': (s) =>
      `Stay within ${rangeText(s.level, s.scale)} m. Follow the amber trail around corners.`,
    'Leader strike': 'Pitch back to brake. Leave room for the leader to turn.',
    'Ground impact': 'Add throttle as you bank to hold altitude.',
    'Bridge strike': 'Dive with the leader and aim below the lit edge.',
    'Railway strike': railwayTip,
    'Pillar strike': railwayTip,
  },
  otherTip: 'Follow the amber trail between buildings. Leave room to bank.',
};
