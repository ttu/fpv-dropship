import { layoutState } from './scale.mjs';
// Positions, radii and ceilings are in layout units, on streets without a span above them.
// Speeds are in m/s and the clock of each patient is in seconds.
export const clinic = { x: 0, z: 184 };
export const launch = { x: 0, z: 148 };
export const holdSeconds = 3;
export const rescues = [
  { seconds: 180, radius: 16, ceiling: 15, speed: 5, stops: [{ x: 0, z: 472 }] },
  {
    seconds: 120,
    radius: 13,
    ceiling: 12,
    speed: 4,
    stops: [
      { x: 288, z: 184 },
      { x: 0, z: -104 },
    ],
  },
  {
    seconds: 105,
    radius: 10,
    ceiling: 9,
    speed: 3,
    stops: [
      { x: -72, z: 472 },
      { x: -360, z: 184 },
      { x: 0, z: -284 },
    ],
  },
];
export const newRescue = (course) =>
  course === 'rescue' ? { patient: 0, aboard: false, hold: 0, since: 0 } : null;
export function rescueTarget({ patient, aboard }, level = 1) {
  const { stops, ceiling } = rescues[level - 1];
  // After the last hand-over, the clinic stays the target.
  const { x, z } = (!aboard && stops[patient]) || clinic;
  // The marker is at hover height, so a pilot who flies to it is low enough.
  return { x, y: ceiling / 2, z };
}
export const patientTime = (s) =>
  Math.max(0, rescues[s.level - 1].seconds - (s.time - s.rescue.since));

// Compares a layout view of the flight with the rules for a recovery or a hand-over.
export function recovery(s) {
  const { radius, ceiling, speed: speedLimit } = rescues[s.level - 1],
    { x, z } = rescueTarget(s.rescue, s.level);
  const offset = Math.hypot(x - s.x, z - s.z),
    speed = Math.hypot(s.vx, s.vy, s.vz);
  const inside = offset <= radius,
    low = s.y <= ceiling,
    slow = speed <= speedLimit;
  return {
    offset,
    speed,
    speedLimit,
    ceiling,
    padRadius: radius,
    inside,
    low,
    slow,
    ready: inside && low && slow,
    progress: s.rescue.hold / holdSeconds,
  };
}
export function updateRescue(s, dt) {
  const trip = s.rescue;
  if (recovery(layoutState(s)).ready) trip.hold += dt;
  if (trip.hold >= holdSeconds - 1e-8) {
    trip.hold = 0;
    trip.aboard = !trip.aboard;
    if (!trip.aboard) {
      trip.patient++;
      trip.since = s.time;
      s.complete = trip.patient === rescues[s.level - 1].stops.length;
    }
  } else if (patientTime(s) < 1e-8) s.crash = 'Time expired';
}
export function rescueCue(s, a, ceilingText) {
  const { aboard, hold } = s.rescue;
  const left = (holdSeconds - hold).toFixed(1) + ' s';
  if (a.ready) return (aboard ? 'Handing over · ' : 'Recovering · ') + left;
  if (a.inside)
    return a.slow ? `Descend below ${ceilingText} m` : `Slow down to ${a.speedLimit} m/s`;
  // The camera looks above the circle, so the pilot needs an early cue to brake.
  const near = (a.offset - a.padRadius) * s.scale;
  if (!a.slow && near < a.speed * 3) return 'Brake · Circle ahead';
  if (hold) return `Back into the circle · ${left}`;
  if (near < 12) return 'Center the circle on radar';
  return aboard ? 'Patient aboard · Fly to the clinic' : 'Fly to the patient';
}
