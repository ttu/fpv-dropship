// Draws views of each level on a canvas that only writes down what the game draws.
import { advanceImpact, beginBreach, beginImpact } from '../../dist/shared/impact.mjs';
import { basis } from '../../dist/shared/flight.mjs';
import { heightAt } from '../../dist/shared/terrain.mjs';
import { optionsOf, replay } from './flights.mjs';
import { boundsOf, hash } from './levels.mjs';
import { spawn } from '../spawn.mjs';
import { missions } from '../../dist/missions/index.mjs';

let log = [];
// Math.sin can have other last digits on another computer, so the drawing keeps fewer digits.
// The offset keeps simple values, such as 0.125, away from the limit between two results.
function rounded(value) {
  const digits = Math.abs(value) < 1000 ? 100 : 1;
  return Math.round(value * digits + 0.237) / digits || 0;
}
function written(value) {
  if (typeof value === 'number') return rounded(value);
  if (Array.isArray(value)) return `[${value.map(written)}]`;
  if (value?.getContext) return `canvas ${value.width}x${value.height}`;
  if (typeof value === 'object') return 'gradient';
  // A font or a color can contain a long number.
  return String(value).replace(/\d+\.\d{3,}/g, (number) => rounded(Number(number)));
}
const answers = {
  measureText: (text) => ({ width: text.length * 8 }),
  createImageData: (width, height) => ({ data: new Uint8ClampedArray(width * height * 4) }),
};
const gradient = {
  addColorStop: (at, color) => log.push(`addColorStop ${rounded(at)} ${color}`),
};
function fakeContext(canvas) {
  const state = { canvas };
  return new Proxy(state, {
    get: (_, name) =>
      (state[name] ??= (...args) => {
        log.push(`${name} ${args.map(written).join(' ')}`);
        return (answers[name] ?? (() => gradient))(...args);
      }),
    set(_, name, value) {
      state[name] = value;
      log.push(`${name} = ${written(value)}`);
      return true;
    },
  });
}
function fakeCanvas(clientWidth = 300, clientHeight = 150) {
  const canvas = { width: 300, height: 150, clientWidth, clientHeight },
    context = fakeContext(canvas);
  canvas.getContext = () => context;
  return canvas;
}
// Some modules of the game make a canvas while they load.
globalThis.document = { createElement: () => fakeCanvas() };
globalThis.window = { devicePixelRatio: 2 };
const { renderer } = await import('../../dist/shared/drawing/renderer.mjs');
const { compass, gyro } = await import('../../dist/shared/drawing/instruments.mjs');

// The views use these in turn, so each level has all of them.
const screens = [
    [360, 740],
    [740, 360],
    [1280, 800],
  ],
  looks = [
    { video: 'clean', graphics: 'balanced', horizon: 'both' },
    { video: 'weak', graphics: 'full', horizon: 'gauge' },
    { video: 'stable', graphics: 'eco', horizon: 'both' },
    { video: 'clean', graphics: 'full', horizon: 'off' },
  ];
// One camera draws all levels. Each view starts with resize(), which clears what it remembers.
const world = fakeCanvas(),
  dials = [compass(fakeCanvas(300, 60)), gyro(fakeCanvas(110, 110))],
  view = renderer(world);
/** Adds the calls for one view to `drawings`. */
function draw(drawings, name, body, { o, state, impact = null }) {
  const n = drawings.length,
    [width, height] = screens[n % screens.length],
    look = looks[n % looks.length],
    settings = { ...o, ...look };
  Object.assign(world, { clientWidth: width, clientHeight: height });
  view.resize(look.video, look.graphics);
  for (const dial of dials) dial.resize();
  const calls = (log = []);
  view.draw(body, settings, state === 'flying', impact);
  view.present(n * 1.37 + 0.4, settings, state);
  for (const dial of dials) dial.draw(body);
  drawings.push({ view: `${name}, ${width}x${height} ${look.graphics} ${look.video}`, calls });
  log = []; // resize() of the next view is not part of this drawing
}

// Places in a level: across and along as a part of its size, the height above the ground,
// the direction and the angle down. They show what no flight gets close to. Each level uses three.
const places = [
  [0.02, 0.3, 60, 0.3, 0.35],
  [-0.05, 0.55, 22, 2.6, 0.1],
  [0.31, 0.72, 110, -1.9, 0.5],
  [-0.29, 0.14, 12, 0.9, 0],
  [-0.43, 0.38, 45, 1.3, 0.2],
  [0.55, 0.47, 30, -1.2, 0.1],
  [0.09, 0.64, 14, 0.2, 0],
  [-0.03, 0.83, 40, 3.3, 0.2],
  [0.06, 0.21, 90, -0.4, 0.6],
];
// Special places of the practice flights, as x and z in layout units. Each level uses one.
const sights = {
  free: [
    [-482, -400, 16, 0.05, 0],
    [610, -490, 70, 0.1, 0.2],
    [331, 490, 20, 0.05, 0],
  ],
  city: [
    [3, 92, 14, 0.05, 0.1],
    [7, 168, 30, 0.05, 0.1],
    [-152, 221, 12, 1.5, 0],
  ],
  harbor: [
    [-394, -262, 24, 0.05, 0],
    [17, -205, 30, 0.1, 0],
    [131, 62, 25, -2.1, 0.1],
  ],
};
function viewsOf(course, level) {
  const { side, back, front } = boundsOf(course, level);
  const own = places
    .filter((_, i) => i % 3 === level - 1)
    .map(([across, along, ...rest]) => [across * side, back + along * (front - back), ...rest]);
  return sights[course] ? [...own, sights[course][level - 1]] : own;
}
function bodyAt(course, level, [x, z, height, yaw, pitch]) {
  const { o } = boundsOf(course, level),
    s = spawn(o);
  const [a, b, c, d] = [
    Math.sin(pitch / 2),
    Math.cos(pitch / 2),
    Math.sin(yaw / 2),
    Math.cos(yaw / 2),
  ];
  Object.assign(s, {
    x,
    z,
    y: heightAt(missions[course].ground, x, z, level) + height,
    q: [a * d, b * c, -a * c, b * d],
  });
  basis(s);
  return { o, s };
}

const moments = [0.04, 0.25, 0.5, 0.75, 1];
/** The drawings of one level: moments of its first flight, an impact and the places. */
export function drawLevel(course, level, flights) {
  const drawings = [],
    [first] = flights,
    o = optionsOf(course, first),
    steps = moments.map((part) => Math.round(part * first.steps));
  const end = replay(course, first, (s, step) => {
    if (!steps.includes(step)) return;
    const state = s.complete ? 'complete' : step === steps[1] ? 'paused' : 'flying';
    draw(drawings, `flight ${first.name} at ${(step / 240).toFixed(1)} s`, s, { o, state });
  });
  const breach = course === 'carrier' && end.complete && [first, beginBreach(end)];
  for (const [flight, impact] of [breach, firstImpact(course, flights)].filter(Boolean)) {
    advanceImpact(impact, 0.3);
    const setup = { o: optionsOf(course, flight), state: 'impact', impact };
    draw(drawings, `impact of flight ${flight.name}`, impact.body, setup);
  }
  for (const [i, place] of viewsOf(course, level).entries()) {
    const { s, o } = bodyAt(course, level, place);
    draw(drawings, `place ${i + 1}`, s, { o, state: i % 2 ? 'ready' : 'flying' });
  }
  return drawings;
}
function firstImpact(course, flights) {
  for (const flight of flights) {
    const impact = beginImpact(replay(course, flight));
    if (impact) return [flight, impact];
  }
}

export const partLength = 500;
/** A short description of each drawing: the number of calls, and a hash for each 500 calls. */
export const describeDrawings = (drawings) =>
  drawings.map(({ view, calls }) => {
    const parts = [];
    for (let i = 0; i < calls.length; i += partLength)
      parts.push(hash(calls.slice(i, i + partLength).join('\n')).slice(0, 5));
    return [view, calls.length, parts.join(' ')];
  });
