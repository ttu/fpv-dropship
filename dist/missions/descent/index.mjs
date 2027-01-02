import { metresText } from '../../shared/scale.mjs';
import { strayTips } from '../../shared/recorded-tips.mjs';
import { boundaryTip, generalTip, landingTip, ridgeTip } from '../../shared/tips.mjs';
import { descentCeiling, limits } from './limits.mjs';
import { gateRoutes } from './route.mjs';
import { rules } from './rules.mjs';
import { scene } from './scene.mjs';
import { entry } from './sky.mjs';

// The touchdown itself can destroy the hull, so that tip comes before the reason.
const unlessDestroyed = (tip) => (s) =>
  s.defence.hull === 0 ? 'Hull destroyed. Slow down before touching down on Pad 07.' : tip(s);
const touchdownTip = unlessDestroyed((s) => landingTip(limits[s.level - 1]));
export const descent = {
  id: '03',
  name: 'Breach the Planet’s Defenses',
  finish: 'Medics reached',
  routes: [3, 2, 2],
  height: entry.y,
  limits,
  ...rules,
  scene,
  texts: (level, scale) => ({
    ...limits[level - 1],
    task: `Fly through ${gateRoutes[level - 1].length} gates to evade enemy fire. Land on Pad 07.`,
    brief: 'Drop from orbit through enemy air defenses. Follow the canyon to the medics on Pad 07.',
    tip: `Miss a gate and the batteries lock on. Clear the next gate or drop below ${metresText(descentCeiling * scale)} m. Touch down inside Pad 07 with any hull remaining. Hard landings can damage the ship.`,
  }),
  tips: {
    ...strayTips(),
    'Hull destroyed': 'A missed gate triggers fire. Clear the next gate to escape.',
    'Terrain impact': ridgeTip,
    'Colony collision': 'Stay above the rooftops and follow the amber approach lights.',
    'Outside Pad 07': 'Slow down over the amber circle before touching down.',
    'Hard landing': touchdownTip,
    'Too much drift': touchdownTip,
    'Excessive tilt': touchdownTip,
    'Outside flight area': unlessDestroyed(() => boundaryTip),
  },
  otherTip: unlessDestroyed(() => generalTip),
};
