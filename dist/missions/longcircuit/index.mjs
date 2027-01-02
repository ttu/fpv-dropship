import { lapScene } from '../../shared/drawing/laps.mjs';
import { strayTips } from '../../shared/recorded-tips.mjs';
import { boundaryTip, gateTip, generalTip, ridgeTip } from '../../shared/tips.mjs';
import { longcircuitGround } from './ground.mjs';
import { track } from './track.mjs';

export const longcircuit = {
  id: '',
  name: 'Long circuit',
  ground: longcircuitGround,
  track,
  // Without this distance, lamp posts of Gate circuit would stand in the way.
  scene: lapScene(track, 14),
  texts: () => ({
    task: `Fly through ${track.length} gates. Dive through the flat one.`,
    brief: 'Fly a longer timed lap with a fast straight, a climb, a dive and a slalom.',
  }),
  tips: {
    ...strayTips(gateTip),
    'Gate strike': gateTip,
    'Terrain impact': ridgeTip,
    'Outside flight area': boundaryTip,
  },
  otherTip: generalTip,
};
