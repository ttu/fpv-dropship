import { strayTips } from '../../shared/recorded-tips.mjs';
import { boundaryTip, gateTip, generalTip, ridgeTip } from '../../shared/tips.mjs';

export const circuit = {
  id: '',
  name: 'Gate circuit',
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
