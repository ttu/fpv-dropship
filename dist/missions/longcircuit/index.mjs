import { tracks } from '../../gates.mjs';
import { strayTips } from '../../shared/recorded-tips.mjs';
import { boundaryTip, gateTip, generalTip, ridgeTip } from '../../shared/tips.mjs';

export const longcircuit = {
  id: '',
  name: 'Long circuit',
  texts: () => ({
    task: `Fly through ${tracks.longcircuit.length} gates. Dive through the flat one.`,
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
