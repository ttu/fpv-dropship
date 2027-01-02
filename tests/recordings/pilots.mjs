// Makes the stick inputs for the recordings. Only record.mjs uses this file.
import { advance, step } from '../../dist/shared/flight.mjs';
import { canyonRoute, flyCanyon } from '../canyon.mjs';
import { flyChase } from '../chase.mjs';
import { flyConvoy } from '../convoy.mjs';
import { landAt, pilotDescent } from '../landing.mjs';
import { flyLaps } from '../laps.mjs';
import { flyToOutpost, openRoute, routePoints } from '../outpost.mjs';
import { steer } from '../sticks.mjs';
import { flyRescue } from '../trips.mjs';
import { encodeSticks, optionsOf, replay } from './flights.mjs';
import { spawn } from '../spawn.mjs';

// Flights from the start to the end of a mission or a lap.
const fullFlights = {
  port: (o, watch) => flyToOutpost(o, openRoute('gap'), 19, watch),
  narrows: (o, watch) => flyToOutpost(o, routePoints('slot'), 18, watch),
  valley: (o, watch) => flyCanyon(o, canyonRoute(o.level), { watch }),
  descent: (o, watch) => pilotDescent(o, { each: watch }),
  carrier: (o, watch) => flyConvoy(o.level, false, o.topSpeed, watch),
  courier: flyChase,
  rescue: (o, watch) => flyRescue(o, [7, 9, 12][o.level - 1], undefined, watch).s,
  pad: (o, watch) => landAt(o, 1, -1, watch),
  circuit: (o, watch) => flyLaps(o, 1.5, o.topSpeed === 80 ? 7 : 9, watch),
  longcircuit: (o, watch) => flyLaps(o, 1.2, o.topSpeed === 80 ? 9 : 13, watch),
};

function capture(name, course, settings, fly) {
  const o = optionsOf(course, settings);
  let last = { ...spawn(o).input },
    changedAt = 0,
    steps = 0,
    sticks = '';
  const s = fly(o, ({ input }) => {
    if (Object.keys(last).some((axis) => input[axis] !== last[axis])) {
      sticks += encodeSticks(steps - changedAt, input);
      changedAt = steps;
      last = { ...input };
    }
    steps++;
  });
  const flight = { name, ...settings, steps, sticks },
    again = replay(course, flight);
  if (['x', 'y', 'z'].some((axis) => again[axis] !== s[axis]))
    throw Error(
      `${course} ${settings.level}: flight ${name} is different with its recorded sticks.`,
    );
  return { flight, s };
}

// The same random numbers on each computer.
const random = (seed) => () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
// Flies in random directions, so it hits different things and gets different warnings.
function wander(seed) {
  const next = random(seed * 7919 + 1);
  return (o, watch) => {
    const s = spawn(o);
    let way;
    for (let i = 0; i < 15 / step && !s.crash && !s.complete; i++) {
      if (i % 720 === 0) {
        const angle = (next() - 0.5) * (seed % 3 ? 2 : 6),
          speed = 8 + 18 * next();
        way = [speed * Math.sin(angle), 7 * next() - 4, speed * Math.cos(angle)];
      }
      if (i % 48 === 0)
        steer(s, o, 1.2 * (way[0] - s.vx), 1.5 * (way[1] - s.vy), 1.2 * (way[2] - s.vz));
      advance(s, o);
      watch(s);
    }
    return s;
  };
}
const holdThrottle = (thr, seconds) => (o, watch) => {
  const s = spawn(o);
  s.input.thr = thr ?? s.input.thr;
  for (let i = 0; i < seconds / step && !s.crash && !s.complete; i++) {
    advance(s, o);
    watch(s);
  }
  return s;
};

const speeds = [80, 142],
  starts = ['cruise', 'hover', 'pad'];
/** The flights of one level. The top speeds alternate, so each level has flights with both. */
export function flightsOf(course, level) {
  const settings = (n, start = starts[n % 3]) => ({
    level,
    topSpeed: speeds[(level + n) % 2],
    start,
  });
  const flights = [];
  if (fullFlights[course]) {
    const start = ['carrier', 'courier'].includes(course) ? 'cruise' : 'hover',
      { flight, s } = capture('full', course, settings(1, start), fullFlights[course]);
    if (!s.complete && !s.lap)
      throw Error(`${course} ${level}: the pilot did not finish. ${s.crash}`);
    flights.push(flight);
  } else {
    // Fly straight on, with the other top speed than the next flight.
    flights.push(
      capture('cruise', course, settings(1, 'cruise'), holdThrottle(undefined, 12)).flight,
    );
  }
  flights.push(capture('climb', course, settings(0), holdThrottle(0.8, 40)).flight);
  // Wait on the ground until the time ends.
  if (level === 1 && ['port', 'narrows', 'rescue'].includes(course))
    flights.push(capture('wait', course, settings(1, 'pad'), holdThrottle(undefined, 300)).flight);
  // Keep the flights that end in different ways, first the ones that end with a crash.
  const crashes = new Map(),
    contacts = new Map();
  for (let seed = 1; seed <= 80 && crashes.size < 3; seed++) {
    const { flight, s } = capture('wander ' + seed, course, settings(seed), wander(seed)),
      [ends, end] = s.crash ? [crashes, s.crash] : [contacts, s.bump.reason];
    if (!ends.has(end)) ends.set(end, flight);
  }
  return [...flights, ...[...crashes.values(), ...contacts.values()].slice(0, 3)];
}
