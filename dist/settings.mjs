import { defaults } from './shared/flight.mjs';
import { levels, missions } from './missions/index.mjs';
import { standardKmh } from './shared/scale.mjs';
// A new player starts with Free flight, not with the first mission.
export const preset = {
  ...defaults,
  course: 'free',
  horizon: 'both',
  video: 'weak',
  graphics: 'balanced',
};
// Key, label, minimum, maximum, step and unit of each slider.
export const ranges = [
  ['tilt', 'Camera uptilt', 0, 50, 1, '°'],
  ['view', 'Field of view', 80, 135, 1, '°'],
  ['hover', 'Hover throttle', 20, 50, 1, '%'],
  ['power', 'Thrust to weight', 3, 10, 0.1, '×'],
  ['dead', 'Stick deadband', 0, 12, 1, '%'],
  ['travel', 'Stick travel', 75, 125, 5, '%'],
];
// Minimum, maximum and step of each column in the rate table.
export const rateLimits = {
  actual: [
    [0, 1000, 10],
    [10, 1990, 10],
    [0, 1, 0.01],
  ],
  betaflight: [
    [0.01, 2.55, 0.01],
    [0, 0.99, 0.01],
    [0, 1, 0.01],
  ],
};
// The values of each list on the settings page, and of the mission picker.
export const choices = {
  start: ['cruise', 'hover', 'pad'],
  speed: [1, 0.8, 0.6],
  topSpeed: [standardKmh, 142],
  model: Object.keys(rateLimits),
  mode: [1, 2, 3, 4],
  input: ['relative', 'fixed'],
  horizon: ['both', 'gauge', 'off'],
  video: ['weak', 'stable', 'clean'],
  graphics: ['balanced', 'eco', 'full'],
  course: Object.keys(missions),
  level: levels.map((_, i) => i + 1),
};
const inRange = (value, min, max) => typeof value === 'number' && value >= min && value <= max;
function rateTable(saved, model) {
  return preset[model].map((row, axis) => {
    const clean = row.map((fallback, column) => {
      const value = saved?.[axis]?.[column],
        [min, max] = rateLimits[model][column];
      return inRange(value, min, max) ? value : fallback;
    });
    // The settings page also keeps the maximum rate at or above the center rate.
    if (model === 'actual') clean[1] = Math.max(clean[0], clean[1]);
    return clean;
  });
}
// Browser storage can hold anything. Keep each valid setting and replace the rest.
export function loadSettings(saved) {
  const clean = { ...preset };
  for (const [key, values] of Object.entries(choices))
    if (values.includes(saved[key])) clean[key] = saved[key];
  for (const [key, , min, max] of ranges)
    if (inRange(saved[key], min, max)) clean[key] = saved[key];
  for (const model of Object.keys(rateLimits)) clean[model] = rateTable(saved[model], model);
  return clean;
}
