import { strayArch } from '../../shared/recorded-tips.mjs';
import { rules } from './rules.mjs';
import { scene } from './scene.mjs';

export const harbor = {
  id: '',
  name: 'Harbor Free Flight',
  height: 12,
  ...rules,
  scene,
  texts: () => ({
    task: 'Fly under the tall bridges, along the track and through the canyon.',
    brief:
      'Explore an open harbor at night. Fly under the tall bridges, along the raised train track and through the canyon in the west.',
  }),
  tips: {
    ...strayArch,
    'Bridge strike': 'Aim below the lit edge or climb over the span.',
    'Terrain impact': 'Climb above the rim or stay in the middle of the canyon.',
    'Pillar strike': 'Line up between the supports.',
    'Cable strike': 'Fly under the deck or over the cables.',
    'Train strike': 'Climb over the train or fly beside the track.',
    'Building strike': 'Bank earlier or take a wider road.',
    'Crane strike': 'Fly under the arm of the crane or stay over the water.',
    'Ship strike': 'Climb over the ship or fly around it.',
    'Cargo strike': 'Climb over the containers.',
    'Outside flight area': 'Stay lower and closer to the harbor.',
  },
  otherTip: 'Add throttle to level off above the water.',
};
