import { strayArch } from '../../shared/recorded-tips.mjs';
import { limits } from './limits.mjs';
import { rules } from './rules.mjs';
import { scene } from './scene.mjs';
import { runs } from './runs.mjs';

const sternTip = 'Aim between the amber chevrons on the stern.',
  openingTip = 'Slow down before the opening. Line up with the green gate at its entrance.';
function hardTexts(level) {
  const { ram, seconds } = limits[level - 1],
    crossings = runs[level - 1].gates.filter((gate) => gate.patrol).length;
  return {
    ram,
    seconds,
    task: `Jump in ${seconds}s. Time ${crossings} gaps and ram the hatch at ${ram}+ km/h.`,
    brief: `Board the enemy ship before it jumps in ${seconds} seconds.`,
    tip: `Pitch back to brake and time each green opening. Add throttle in turns to hold height. Each missed gate costs 25% hull. Ram at ${ram}+ km/h.`,
  };
}
export const carrier = {
  id: '04',
  name: 'Board the Enemy Ship',
  finish: 'Hull breached',
  routes: [2, 2, 2],
  height: 0,
  limits,
  ...rules,
  scene,
  texts(level) {
    const { ram, seconds } = limits[level - 1];
    if (seconds) return hardTexts(level);
    return {
      ram,
      task: `Time the green gaps. Ram the amber hatch at ${ram}+ km/h.`,
      brief: 'Carry the boarding team through the escort fleet and breach the enemy ship.',
      tip: `Pitch forward for speed. Use throttle to hold height. Cross on green. Each miss costs 25% hull. Ram at ${ram}+ km/h.`,
    };
  },
  tips: {
    ...strayArch,
    'Time expired': 'The enemy ship jumped. Pitch forward earlier and cut inside the turns.',
    'Ram too slow': (s) =>
      `Pitch forward and add throttle. Hit the hatch at ${limits[s.level - 1].ram} km/h or faster.`,
    'Hull strike': sternTip,
    'Missed approach': sternTip,
    'Hull destroyed': 'Avoid the escorts and fly through the green frames.',
    'Escort strike': 'Pitch back to brake. Adjust throttle to hold height until the gap opens.',
    'Ship strike': openingTip,
    'Wreck strike': openingTip,
    'Outside flight area': 'Stay with the convoy. Follow the green gates.',
  },
  otherTip: 'Bank toward the green gate. Level out as you clear the gap.',
};
