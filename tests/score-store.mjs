// A store for scores that works as the browser, and short ways to read it.
import { defaults } from '../dist/flight.mjs';
import { bestScores, loadScores, scoreKind } from '../dist/scores.mjs';

export const noon = new Date(2026, 2, 31, 12).getTime(); // A week with a change to summer time in Europe.
export const settings = { ...defaults, topSpeed: 80, speed: 1, level: 1 };
export const kindOf = (course, changes = {}) => scoreKind({ ...settings, course, ...changes });

// Keeps text, as the browser does, so each read is the same as after a reload.
export function memoryStore(saved = {}) {
  const items = new Map(Object.entries(saved).map(([key, value]) => [key, JSON.stringify(value)]));
  return {
    items,
    read: (key, fallback) => JSON.parse(items.get(key) ?? 'null') ?? fallback,
    save: (key, value) => items.set(key, JSON.stringify(value)),
    remove: (key) => items.delete(key),
  };
}
export const values = (scores) => scores.map((score) => score.value);
export function bests(store, kind, now = noon) {
  const { today, week, ever } = bestScores(kind.course, loadScores(store, kind), now);
  return [today?.value, week?.value, ever?.value];
}
