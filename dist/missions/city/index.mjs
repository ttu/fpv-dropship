import { cityTips, streetTip } from '../../shared/tips.mjs';
import { rules } from './rules.mjs';
import { scene } from './scene.mjs';

export const city = {
  id: '',
  name: 'City Free Flight',
  height: 9,
  ...rules,
  scene,
  texts: () => ({
    task: 'Weave between towers and fly under the bridges.',
    brief:
      'Explore the city in any direction. Skim the rooftops, dive through alleys and find the park, the building site and the road tunnel.',
  }),
  tips: {
    ...cityTips,
    'Tree strike': 'Climb over the trees or fly between them.',
    'Crane strike': 'Fly under the arm of the crane or climb over it.',
    'Tunnel strike': 'Line up with the lights before you fly in.',
    'Outside flight area': 'Stay below 350 m.',
  },
  otherTip: streetTip,
};
