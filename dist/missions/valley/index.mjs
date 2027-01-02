import { layoutPoint, metresText } from '../../shared/scale.mjs';
import { strayTips } from '../../shared/recorded-tips.mjs';
import { boundaryTip, generalTip } from '../../shared/tips.mjs';
import { limits } from './limits.mjs';
import { nearShortcut, passes, wayCenter } from './route.mjs';
import { rules } from './rules.mjs';
import { scene } from './scene.mjs';

const gridText = (level, scale) => metresText(limits[level - 1].ceiling * scale);
function cliffTip(s) {
  const { x, z } = layoutPoint(s),
    side = x - wayCenter(z, s.level, nearShortcut(x, z, s.level));
  if (Math.abs(side) <= passes[s.level - 1].rail)
    return 'Climb over the rises and stay below the red grid.';
  return `Bank ${side > 0 ? 'left' : 'right'} earlier. Pitch back slightly to slow down.`;
}
export const valley = {
  id: '02',
  name: 'Fly Under the Radar',
  finish: 'Pass cleared',
  routes: [2, 2, 2],
  height: 10.4,
  limits,
  ...rules,
  scene,
  texts(level, scale) {
    const grid = gridText(level, scale),
      bends = passes[level - 1].bends.length,
      kind = ['broad', 'tight', 'sharp'][level - 1];
    return {
      task: `Follow the green lights through ${bends} bends below the ${grid} m grid.`,
      brief: `Follow the green arrows around ${bends} ${kind} bends in Shadow Pass. Fly between pillars, dive under a rock roof and pick a way at the fork.`,
      tip: `The ground rises under a fixed ${grid} m ceiling. Stay below the red grid to evade fire. Duck back under it to break lock. Each shot costs 25% hull.`,
    };
  },
  tips: {
    ...strayTips(),
    'Pillar strike': 'Follow the green lights around the pillars.',
    'Fallen pillar strike': 'Climb over the low end of the fallen pillar.',
    'Split rock strike': 'Turn early and fly through the middle of the crack.',
    'Roof strike': 'Lower the throttle early and dive under the rock roof.',
    'Bridge strike': 'Fly below the lit edge of the bridge.',
    'Pipe strike': 'Climb over the low pipes and fly under the high ones.',
    'Terrain impact': cliffTip,
    'Hull destroyed': (s) =>
      `Drop below the ${gridText(s.level, s.scale)} m radar grid to break lock.`,
    'Missed exit': 'Cross between the green uprights below the top bar.',
    'Outside flight area': boundaryTip,
  },
  otherTip: generalTip,
};
