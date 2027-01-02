import { readFileSync, writeFileSync } from 'node:fs';
import { levels } from '../../dist/missions/index.mjs';
import { describeFlight } from './flights.mjs';
import { describeLevel } from './levels.mjs';

const fileOf = (course) => new URL(`./${course}.json`, import.meta.url);
/** The recording of a mission or practice flight: an object with one entry for each level. */
export const load = (course) => JSON.parse(readFileSync(fileOf(course), 'utf8'));

// One line for each row, so that a diff shows what changed.
function lines(value, indent = '') {
  const short = JSON.stringify(value);
  if (typeof value !== 'object' || !value || short.length < 140) return short;
  const inside = indent + ' ',
    [open, close] = Array.isArray(value) ? '[]' : '{}';
  const entries = Object.entries(value).map(
    ([key, item]) =>
      inside + (open === '{' ? JSON.stringify(key) + ': ' : '') + lines(item, inside),
  );
  return `${open}\n${entries.join(',\n')}\n${indent}${close}`;
}
/** Three decimals are enough, and the other digits can differ on another computer. */
export const plain = (value) =>
  JSON.parse(
    JSON.stringify(value, (_, item) =>
      typeof item === 'number' ? Math.round(item * 1000) / 1000 || 0 : item,
    ),
  );
export const save = (course, recording) =>
  writeFileSync(fileOf(course), lines(plain(recording)) + '\n');

/** Everything about a level except its drawings. `flights` has the recorded sticks. */
export const describe = (course, level, flights) =>
  plain({
    ...describeLevel(course, level),
    flights: flights.map((flight) => ({ ...flight, ...describeFlight(course, flight) })),
  });

const closeTo = (a, b) => Math.abs(a - b) < 0.0021;
/** Names the first difference, or returns an empty text. */
export function firstDifference(recorded, now, path) {
  if (typeof recorded === 'number' && typeof now === 'number' && closeTo(recorded, now)) return '';
  const row = (value) => !Array.isArray(value) || value.every((item) => typeof item !== 'object');
  const nested = [recorded, now].every((value) => value && typeof value === 'object');
  if (!nested) return recorded === now ? '' : changed(recorded, now, path);
  for (const key of new Set([...Object.keys(recorded), ...Object.keys(now)])) {
    const item = recorded[key] ?? now[key],
      label = Array.isArray(recorded) ? (item?.name ?? item?.[0] ?? key) : key,
      inside = `${path}, ${label}`,
      found = firstDifference(recorded[key], now[key], inside);
    if (found)
      return Array.isArray(recorded) && row(recorded) ? changed(recorded, now, path) : found;
  }
  return '';
}
const changed = (recorded, now, path) =>
  `${path}\n  recorded: ${JSON.stringify(recorded)}\n  now:      ${JSON.stringify(now)}`;
export const levelName = (course, level) => `${course} ${levels[level - 1]}`;
