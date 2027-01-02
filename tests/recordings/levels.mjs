// Describes what does not need a flight: the texts of a level, its ground and the things to hit.
import { createHash } from 'node:crypto';
import { advance } from '../../dist/shared/flight.mjs';
import { missions, failedFlightTip, missionCopy } from '../../dist/missions/index.mjs';
import { scoreKind, scoresKey } from '../../dist/scores.mjs';
import { heightAt } from '../../dist/shared/terrain.mjs';
import { optionsOf } from './flights.mjs';
import { spawn } from '../spawn.mjs';

export const hash = (text) => createHash('sha256').update(text).digest('hex').slice(0, 8);
const range = (count) => Array.from({ length: count }, (_, i) => i);

// Each reason that can end a flight.
const reasons = [
  'Arch strike',
  'Bridge strike',
  'Building strike',
  'Cable strike',
  'Cargo strike',
  'Colony collision',
  'Crane strike',
  'Escort strike',
  'Excessive tilt',
  'Fallen pillar strike',
  'Gate strike',
  'Glass wall strike',
  'Ground impact',
  'Hard landing',
  'Hull destroyed',
  'Hull strike',
  'Leader escaped',
  'Leader strike',
  'Missed approach',
  'Missed exit',
  'Off pad',
  'Outpost collision',
  'Outside Pad 07',
  'Outside flight area',
  'Pillar strike',
  'Pipe strike',
  'Radio tower strike',
  'Railway strike',
  'Ram too slow',
  'Roof strike',
  'Ship strike',
  'Split rock strike',
  'Terrain impact',
  'Time expired',
  'Too much drift',
  'Tower strike',
  'Train strike',
  'Tree strike',
  'Tunnel strike',
  'Wreck strike',
];
function textsOf(course, level) {
  // Most tips are the same on each level, so Medium and Hard list only their own ones.
  const easy = level > 1 && textsOf(course, 1).tips;
  const at = (topSpeed) => {
    const o = optionsOf(course, { level, topSpeed, start: 'hover' }),
      s = spawn(o);
    const tips = reasons
      .map((crash) => [crash, failedFlightTip({ ...s, crash }, course)])
      .filter(([crash, tip]) => tip !== easy?.[crash]);
    return {
      o,
      copy: missionCopy(course, level, s.scale),
      tips: Object.fromEntries(tips),
    };
  };
  const { copy, tips, o } = at(80);
  return {
    copy,
    copyAtTopSpeed: at(142).copy,
    tips,
    scores: { kind: scoreKind(o), key: scoresKey(o) },
  };
}

// The part of the level that the samples cover, in layout units.
export function boundsOf(course, level) {
  const o = optionsOf(course, { level, topSpeed: 142, start: 'hover' }),
    s = spawn(o),
    target = missions[course].target?.(s),
    limit = (value, other) => (Number.isFinite(value) ? value : other);
  return {
    o,
    side: limit(s.area.side, 550),
    back: limit(s.area.back, -550),
    front: limit(s.area.front, ['valley', 'carrier'].includes(course) ? target.z + 60 : 550),
  };
}
const band = (from, length) => `z ${Math.round(from)} to ${Math.round(from + length)}`;
// The sum of 400 heights in each part of the ground. A small change of one height changes the sum.
function groundOf(course, level) {
  const { side, back, front } = boundsOf(course, level),
    [columns, rows, samples] = [6, 8, 20],
    width = (2 * side) / columns,
    length = (front - back) / rows;
  const sumAt = (x, z) => {
    let sum = 0;
    for (const i of range(samples))
      for (const j of range(samples))
        sum += heightAt(
          missions[course].ground,
          x + ((i + 0.43) / samples) * width,
          z + ((j + 0.57) / samples) * length,
          level,
        );
    return sum;
  };
  return range(rows).map((row) => {
    const z = back + row * length;
    return [band(z, length), ...range(columns).map((i) => sumAt(i * width - side, z))];
  });
}
// What a drone hits at many points, in bands along the level. The points are closer in the middle.
function solidsOf(course, level) {
  const { o, side, back, front } = boundsOf(course, level),
    heights = course === 'carrier' ? [-30, -12, -3, 3, 12, 30] : [0.1, 5, 14, 40],
    [bands, rows, columns] = [10, 11, 36],
    length = (front - back) / bands;
  const hit = (x, y, z) => {
    const s = Object.assign(spawn(o), { x, y, z, vx: 0, vy: 0, vz: 0 });
    advance(s, o);
    return s.bump.reason || s.crash;
  };
  return range(bands).map((n) => {
    const z0 = back + n * length,
      hits = [],
      counts = {};
    for (const row of range(rows))
      for (const column of range(columns)) {
        const t = ((column + 0.37) / columns) * 2 - 1,
          x = side * t ** 3,
          z = z0 + ((row + 0.61) / rows) * length,
          ground = heightAt(missions[course].ground, x, z, level);
        for (const y of heights) hits.push(hit(x, ground + y, z));
      }
    for (const reason of hits) if (reason) counts[reason] = (counts[reason] ?? 0) + 1;
    return [band(z0, length), counts, hash(hits.join())];
  });
}
export const describeLevel = (course, level) => ({
  texts: textsOf(course, level),
  ground: groundOf(course, level),
  solids: solidsOf(course, level),
});
