import { clock } from '../../shared/clock.mjs';
import { outpost, outpostMarks } from '../../shared/drawing/outpost.mjs';
import { between, relief } from '../../shared/drawing/relief.mjs';
import { approach } from '../../shared/target.mjs';
import { outpostOtherTip, outpostTips } from '../../shared/tips.mjs';
import { strayArch, strayLandmarks } from '../../shared/recorded-tips.mjs';
import { limits } from './limits.mjs';
import { rules } from './rules.mjs';

export const port = {
  id: '01',
  name: 'Race to the Outpost',
  finish: 'Uplink restored',
  routes: [2, 2, 2],
  height: 26,
  limits,
  ...rules,
  scene: {
    draw: (view) => between(relief(view), approach(view.eye).dist - 20, () => outpost(view)),
    marks: outpostMarks,
  },
  texts(level) {
    const { seconds } = limits[level - 1],
      time = clock(seconds);
    return {
      seconds,
      task: `Reach the cyan diamond within ${time}. Stay low between peaks.`,
      brief: `Find a route through the mountains to the outpost. Restore the uplink within ${time}.`,
      tip: 'The cyan diamond marks the outpost. Halfway, a narrow gap through a mountain saves time. Expect strong turbulence above the peaks.',
    };
  },
  tips: {
    ...strayArch,
    ...strayLandmarks,
    ...outpostTips,
    'Time expired': 'Time ran out. Cut through a gap between the peaks.',
  },
  otherTip: outpostOtherTip,
};
