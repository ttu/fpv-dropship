import { strayTips } from '../../shared/recorded-tips.mjs';
import { boundaryTip, generalTip, landingTip, ridgeTip } from '../../shared/tips.mjs';
import { limits } from './limits.mjs';
import { rules } from './rules.mjs';
import { scene } from './scene.mjs';
import { drills } from './sites.mjs';

const places = [
  {
    task: 'Fly to the amber pad and land',
    brief: 'Begin in a level hover, fly to the pad and set down on the H.',
  },
  {
    task: 'Land on top of the tower',
    brief: 'Fly to the raised pad and set down on the H. A landing beside the pad does not count.',
  },
  {
    task: 'Fly over the glass wall and land',
    brief: 'Fly over the glass wall, then descend steeply between the buildings to the small pad.',
  },
];
const touchdownTip = (s) => landingTip(limits[s.level - 1]);
export const pad = {
  id: '',
  name: 'Landing practice',
  finish: 'Touchdown',
  routes: [1, 2, 2],
  height: drills[0].height,
  limits,
  ...rules,
  scene,
  texts(level) {
    const rules = limits[level - 1],
      { task, brief } = places[level - 1];
    return {
      ...rules,
      task: `${task} at ${rules.limit} m/s down or less.`,
      brief,
      tip: `Pitch forward to fly to the pad. Pitch back to brake, then level out over it. Touch down at ${rules.limit} m/s down and ${rules.driftLimit} m/s across or less, within ${rules.tiltLimit}° of level.`,
    };
  },
  tips: {
    ...strayTips(),
    'Terrain impact': ridgeTip,
    'Off pad': 'Center the amber circle on the radar before descending.',
    'Tower strike': 'Stay above the tower until the pad is below you.',
    'Glass wall strike': 'Climb over the glass wall before you descend to the pad.',
    'Building strike': 'Brake over the pad, then descend between the buildings.',
    'Outpost collision': 'Approach between the two amber light rows.',
    'Hard landing': touchdownTip,
    'Too much drift': touchdownTip,
    'Excessive tilt': touchdownTip,
    'Outside flight area': boundaryTip,
  },
  otherTip: generalTip,
};
