import { tracks } from './gates.mjs';
import { hasObjective, levels, missions } from './missions/index.mjs';
import { earnsPoints } from './points.mjs';
import { courseScale } from './scale.mjs';
import { choices } from './settings.mjs';
const latest = 50;
// Only this flight has best laps from older versions.
const lapCourse = 'circuit';
// Follow the Leader ends at a fixed time, so a longer flight is better there.
const longerIsBetter = (course) => course === 'courier';
const higherIsBetter = (course) => longerIsBetter(course) || earnsPoints(course);

// Each flight, level, top speed and time scale has its own scores. Only flights with an objective have levels.
export const scoreKind = ({ course, level, topSpeed, speed }) => ({
  course,
  level: hasObjective(course) ? level : 1,
  topSpeed,
  speed,
});
export const scoreKinds = Object.keys(missions)
  .filter((course) => hasObjective(course) || tracks[course] || earnsPoints(course))
  .flatMap((course) =>
    (hasObjective(course) ? levels : levels.slice(0, 1)).flatMap((_, i) =>
      choices.topSpeed.flatMap((topSpeed) =>
        choices.speed.map((speed) => ({ course, level: i + 1, topSpeed, speed })),
      ),
    ),
  );
// The first route has no number in the key, so that scores from older versions still load.
export function scoresKey({ course, level, topSpeed, speed }) {
  const route = missions[course].routes?.[level - 1] ?? 1,
    key = ['vector.scores', course, level, topSpeed, speed].join('.');
  return route > 1 ? `${key}.route${route}` : key;
}
// Older versions kept only the best lap, as a number without a date.
const oldBestKey = (kind) =>
  'vector.best.' + kind.speed + (courseScale(kind) === 1 ? '' : '.standard');

// The time or the points of a flight that ended, or null if it gives no score.
// Laps count during the flight.
export function flightScore(course, body) {
  if (earnsPoints(course)) return Math.floor(body.points) || null;
  const counts = body.complete || (body.crash && longerIsBetter(course));
  return (hasObjective(course) && counts && body.time) || null;
}

const validValue = (value) => Number.isFinite(value) && value > 0 && value < 1e9;
const validDate = (at) => Number.isFinite(at) && at > 0 && !Number.isNaN(new Date(at).getTime());

// `store` reads, saves and removes values by key. A score without a date has `at: null`.
// The list is in the order of the flights, with the old best lap first.
export function loadScores(store, kind) {
  const saved = store.read(scoresKey(kind), []);
  const scores = (Array.isArray(saved) ? saved : [])
    .filter((score) => validValue(score?.value) && validDate(score.at))
    .map(({ value, at }) => ({ value, at }));
  const oldBest = kind.course === lapCourse ? store.read(oldBestKey(kind), null) : null;
  return validValue(oldBest) ? [{ value: oldBest, at: null }, ...scores] : scores;
}
function saveScores(store, kind, scores) {
  const dated = scores.filter((score) => score.at !== null);
  if (dated.length) store.save(scoresKey(kind), dated);
  else store.remove(scoresKey(kind));
}

// The best scores of today, of today and the six days before it, and ever.
export function bestScores(course, scores, now) {
  const midnight = (days) => {
    const date = new Date(now);
    return new Date(date.getFullYear(), date.getMonth(), date.getDate() + days).getTime();
  };
  const best = (list) =>
    list.reduce((a, b) => {
      const better = higherIsBetter(course) ? a?.value > b.value : a?.value < b.value;
      return better ? a : b;
    }, null);
  const since = (start) => scores.filter(({ at }) => at >= start && at < midnight(1));
  return { today: best(since(midnight(0))), week: best(since(midnight(-6))), ever: best(scores) };
}

// Returns the scores with the new one, also when the browser cannot save them.
export function recordScore(store, kind, value, now) {
  const scores = [...loadScores(store, kind), { value, at: now }];
  const dated = scores.filter((score) => score.at !== null);
  const keep = new Set([
    ...dated.slice(-latest),
    ...Object.values(bestScores(kind.course, dated, now)),
  ]);
  const kept = scores.filter((score) => score.at === null || keep.has(score));
  saveScores(store, kind, kept);
  return kept;
}

export function eraseScore(store, kind, { value, at }) {
  if (at === null) store.remove(oldBestKey(kind));
  else
    saveScores(
      store,
      kind,
      loadScores(store, kind).filter((score) => score.value !== value || score.at !== at),
    );
}
export function eraseAllScores(store) {
  for (const kind of scoreKinds) {
    store.remove(scoresKey(kind));
    if (kind.course === lapCourse) store.remove(oldBestKey(kind));
  }
}
