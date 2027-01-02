import { beacons, floor } from '../../shared/drawing/ground.mjs';
import { relief } from '../../shared/drawing/relief.mjs';
import { strayTips } from '../../shared/recorded-tips.mjs';
import { generalTip, ridgeTip } from '../../shared/tips.mjs';
import { archTiles } from './arch.mjs';
import { rules } from './rules.mjs';

export const free = {
  id: '',
  name: 'Free flight',
  routes: [2],
  ...rules,
  scene: {
    draw(view) {
      floor(view);
      beacons(view);
      relief(view, { rocks: archTiles })();
    },
  },
  texts: () => ({
    task: 'Fly the passes or skim the ridgelines.',
    brief:
      'Fly around the mountains in any direction. Far out are an arch, a canyon and a flat mountaintop.',
    tip: 'Fly less than 10 m from any surface and faster than 20 km/h to earn points. Closer and faster earns more.',
  }),
  tips: {
    ...strayTips(),
    'Arch strike': 'Aim for the middle of the arch or climb over it.',
    'Terrain impact': ridgeTip,
    'Outside flight area': 'Stay lower and turn back when the warning shows.',
  },
  otherTip: generalTip,
};
