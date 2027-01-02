import { lapScene } from '../../shared/drawing/laps.mjs';
import { strayTips } from '../../shared/recorded-tips.mjs';
import { boundaryTip, gateTip, generalTip, ridgeTip } from '../../shared/tips.mjs';
import { trainingGround } from '../../shared/training-ground.mjs';
import { track } from './track.mjs';

export const circuit = {
  id: '',
  name: 'Gate circuit',
  ground: trainingGround,
  track,
  scene: lapScene(track),
  // Older versions of the game saved the best lap of this flight in another way.
  oldBestLap: true,
  texts: () => ({
    task: 'Fly through all 12 gates and return to the start.',
    brief: 'Practice linked turns and fly a timed lap.',
  }),
  tips: {
    ...strayTips(gateTip),
    'Gate strike': gateTip,
    'Terrain impact': ridgeTip,
    'Outside flight area': boundaryTip,
  },
  otherTip: generalTip,
};
