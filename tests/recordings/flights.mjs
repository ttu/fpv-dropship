// Replays recorded stick inputs and describes what the player gets: the way, the instruments,
// the warnings and the result. A refactoring PR can change the imports here, but not the recordings.
import { advance, defaults, spawn, step } from '../../dist/flight.mjs';
import { boardingCue } from '../../dist/boarding.mjs';
import { areaWarning } from '../../dist/bounds.mjs';
import { bendCue, canyonTurn } from '../../dist/defence.mjs';
import { descentCue } from '../../dist/descent.mjs';
import { advanceImpact, beginImpact } from '../../dist/impact.mjs';
import { clock, mountainWind, remaining } from '../../dist/meridian.mjs';
import { approach, practiceCue } from '../../dist/missions.mjs';
import { failedFlightTip } from '../../dist/missions/index.mjs';
import { outpostSectors } from '../../dist/narrows.mjs';
import { navigation } from '../../dist/navigation.mjs';
import { addPoints } from '../../dist/points.mjs';
import { rescueCue } from '../../dist/rescue.mjs';
import { rockWarning } from '../../dist/rocks.mjs';
import { layoutState } from '../../dist/scale.mjs';
import { flightScore } from '../../dist/scores.mjs';
import { cliffWarning, landscape, terrainWarning } from '../../dist/terrain.mjs';
import { stickSteps } from '../sticks.mjs';

const second = Math.round(1 / step),
  warningPeriod = second / 10;
export const optionsOf = (course, { level, topSpeed, start }) => ({
  ...defaults,
  course,
  level,
  topSpeed,
  start,
});

// Each change of the sticks has ten characters: the steps since the last change, then roll, pitch,
// yaw and throttle. Each number has two digits with the base 36.
const axes = ['roll', 'pitch', 'yaw', 'thr'],
  digits = (n) => n.toString(36).padStart(2, '0');
export const encodeSticks = (steps, input) =>
  digits(steps) +
  axes.map((axis) => digits(Math.round(input[axis] * stickSteps) + stickSteps)).join('');
function decodeSticks(text) {
  const changes = [];
  let at = 0;
  for (let i = 0; i < text.length; i += 10) {
    const [steps, ...values] = text
      .slice(i, i + 10)
      .match(/../g)
      .map((n) => parseInt(n, 36));
    at += steps;
    changes.push([
      at,
      Object.fromEntries(axes.map((axis, n) => [axis, (values[n] - stickSteps) / stickSteps])),
    ]);
  }
  return changes;
}

/** Flies with the recorded sticks. `watch` gets the state and the number of steps after each step. */
export function replay(course, flight, watch = () => {}) {
  const o = optionsOf(course, flight),
    s = spawn(o),
    changes = decodeSticks(flight.sticks);
  let next = 0;
  for (let i = 0; i < flight.steps; i++) {
    if (changes[next]?.[0] === i) Object.assign(s.input, changes[next++][1]);
    advance(s, o);
    addPoints(s, course, step);
    watch(s, i + 1);
  }
  return s;
}

const outpostCue = (s, { course }) =>
  clock(remaining(s, outpostSectors[course])) +
  ' · wind ' +
  mountainWind(s, landscape(course, s.level).peaks).speed.toFixed(1);
const cues = {
  port: outpostCue,
  narrows: outpostCue,
  valley: bendCue,
  descent: (s) => `${descentCue(s, approach(s, 'descent'))} · ${canyonTurn(s)}`,
  carrier: (s) => `gate ${boardingCue(s).next} · closing ${boardingCue(s).closing}`,
  courier: (s) => (s.lost ? `lost for ${s.lost.toFixed(1)} s` : 'in range'),
  rescue: (s) => rescueCue(s, approach(s, 'rescue'), '5'),
  pad: (s, o) => practiceCue(s, approach(s, 'pad'), o.hover),
};
function instruments(s, o) {
  const { height, range, kmh } = navigation(s, o.course),
    cue = cues[o.course]?.(layoutState(s), o) ?? '';
  return [s.x, s.y, s.z, height, range, kmh, cue];
}
function warnings(s, { course }) {
  const all = [areaWarning(s), terrainWarning(s, course) && 'Terrain'];
  if (course === 'valley') all.push(cliffWarning(s, 2.4 * s.scale), rockWarning(s, 2.4 * s.scale));
  return all.filter(Boolean).join(', ') || 'no warning';
}
// What can change at each step: hits, damage, gates, patients and laps.
const progress = ({ bump, defence, rescue, next, lap, ground }) => [
  `contact ${bump.count} ${bump.reason}`,
  `hull ${(defence ?? bump).hull}`,
  `gate ${defence?.next ?? next}`,
  `gates cleared ${defence?.cleared}`,
  `enemy hits ${defence?.hits}`,
  `enemy lock ${defence?.exposed}`,
  `patient ${rescue?.patient}`,
  `patient aboard ${rescue?.aboard}`,
  `lap ${lap.toFixed(2)}`,
  `on the ground ${ground}`,
];
// Where the wreck stops after a crash, or null if there is no crash animation.
function wreck(s, course) {
  const impact = beginImpact(s, course);
  if (!impact) return null;
  while (!advanceImpact(impact, 1 / 60));
  return [impact.body.x, impact.body.y, impact.body.z];
}

/** The description of one flight, as rows that start with the time in seconds. */
export function describeFlight(course, flight) {
  const o = optionsOf(course, flight),
    rows = [];
  let last = [...progress(spawn(o)), 'no warning'];
  const add = (steps, ...values) =>
    rows.push([Math.round((steps / second) * 1000) / 1000, ...values]);
  const s = replay(course, flight, (body, steps) => {
    const now = [...progress(body), steps % warningPeriod ? last.at(-1) : warnings(body, o)],
      changed = now.filter((text, i) => text !== last[i]);
    if (changed.length) add(steps, changed.join(', '));
    last = now;
    if (steps % (2 * second) === 0) add(steps, ...instruments(body, o));
  });
  add(flight.steps, ...instruments(s, o));
  return {
    rows,
    result: s.crash || (s.complete ? 'complete' : 'still flying'),
    score: flightScore(course, s),
    points: s.points,
    tip: s.crash && failedFlightTip(s, course),
    wreck: s.crash ? wreck(s, course) : null,
  };
}
