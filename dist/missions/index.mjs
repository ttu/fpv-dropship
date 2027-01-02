// The list of missions and practice flights, in the order of the picker. The keys identify
// links and saved data. "A level" in AGENTS.md describes one entry.
import { standardScale } from '../shared/scale.mjs';
import { port } from './port/index.mjs';
import { valley } from './valley/index.mjs';
import { descent } from './descent/index.mjs';
import { carrier } from './carrier/index.mjs';
import { courier } from './courier/index.mjs';
import { rescue } from './rescue/index.mjs';
import { narrows } from './narrows/index.mjs';
import { free } from './free/index.mjs';
import { pad } from './pad/index.mjs';
import { circuit } from './circuit/index.mjs';
import { longcircuit } from './longcircuit/index.mjs';
import { city } from './city/index.mjs';
import { harbor } from './harbor/index.mjs';

export const missions = {
  port,
  valley,
  descent,
  carrier,
  courier,
  rescue,
  narrows,
  free,
  pad,
  circuit,
  longcircuit,
  city,
  harbor,
};
export const levels = ['Easy', 'Medium', 'Hard'];
export const campaign = Object.keys(missions).filter((k) => missions[k].id);
export const practice = Object.keys(missions).filter((k) => !missions[k].id);
// A practice flight can have a landing target and instruments without
// a campaign number or a saved completion.
export function hasObjective(course) {
  return !!missions[course]?.finish;
}
export function nextFlight(course, level) {
  if (practice.includes(course)) return { course, level };
  const index = campaign.indexOf(course) + 1;
  return {
    course: campaign[index % campaign.length],
    level: index === campaign.length ? (level % levels.length) + 1 : level,
  };
}
export function missionCopy(course, level = 1, k = standardScale) {
  const { id, name, finish, routes, height, texts } = missions[course];
  return { id, name, finish, routes, height, ...texts(level, k) };
}
export function failedFlightTip(s, course) {
  const { tips, otherTip } = missions[course],
    tip = tips[s.crash] ?? otherTip;
  return typeof tip === 'function' ? tip(s) : tip;
}
