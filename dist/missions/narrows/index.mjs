import { clock } from '../../shared/clock.mjs';
import { outpostOtherTip, outpostTips } from '../../shared/tips.mjs';
import { strayArch } from '../../shared/recorded-tips.mjs';
import { limits } from './limits.mjs';
import { rules } from './rules.mjs';
import { scene } from './scene.mjs';

const landmarkTip = 'Fly around the radio tower and the wreck.';
export const narrows = {
  id: '07',
  name: 'Thread the Passes',
  finish: 'Uplink restored',
  height: 26,
  limits,
  ...rules,
  scene,
  texts(level) {
    const { seconds } = limits[level - 1],
      time = clock(seconds);
    return {
      seconds,
      task: `Follow the green lights through the passes. Reach the outpost within ${time}.`,
      brief: `Fly through the narrow passes to the outpost. Restore the uplink within ${time}.`,
      tip: 'At the radio tower, take the short slot ahead or the wide valley on the left. Expect strong turbulence above the peaks.',
    };
  },
  tips: {
    ...strayArch,
    ...outpostTips,
    'Time expired': 'Time ran out. The slot at the radio tower is the shortest way.',
    'Radio tower strike': landmarkTip,
    'Wreck strike': landmarkTip,
  },
  otherTip: outpostOtherTip,
};
