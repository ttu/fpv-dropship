import { layoutState } from './scale.mjs';
// Positions, radii, roofs and ceilings are in layout units. A ceiling is the height above the street or roof.
// Speeds are in m/s and the clock of each patient is in seconds.
export const launch = { x: 0, z: 148 };
export const holdSeconds = 3;
export const rescues = [
  {
    seconds: 145,
    radius: 16,
    ceiling: 15,
    speed: 5,
    clinic: { x: 0, z: 184 },
    stops: [{ x: -72, z: 472, radius: 13, place: 'around the corner' }],
  },
  {
    seconds: 90,
    radius: 13,
    ceiling: 12,
    speed: 4,
    clinic: { x: 0, z: 184 },
    stops: [
      { x: -38, z: 436.5, radius: 8, place: 'in a courtyard' },
      { x: 108, z: 40, radius: 11, place: 'under a bridge' },
    ],
  },
  {
    seconds: 75,
    radius: 9,
    ceiling: 9,
    speed: 3,
    anyOrder: true,
    // In the middle of a street, so that the way to each patient has two turns.
    clinic: { x: 36, z: 184 },
    stops: [
      { x: 108, z: 328, place: 'under a bridge' },
      { x: 96, z: 1, radius: 5.5, place: 'in an alley' },
      { x: -94.75, z: 235, roof: 60, place: 'on a roof' },
    ],
  },
];
// The player can choose a patient only on a level with `anyOrder`. The nearest one is then the target.
function nextStop(level, waiting, { x, z }) {
  if (!rescues[level - 1].anyOrder) return waiting[0];
  const range = (stop) => Math.hypot(stop.x - x, stop.z - z);
  return waiting.reduce((best, stop) => (range(stop) < range(best) ? stop : best), waiting[0]);
}
export function newRescue(course, level = 1) {
  if (course !== 'rescue') return null;
  const waiting = rescues[level - 1].stops,
    stop = nextStop(level, waiting, launch);
  return { patient: 0, waiting, stop, aboard: false, hold: 0, since: 0 };
}
function marker({ x, z, roof = 0, radius, place }, level) {
  const limits = rescues[level - 1];
  // The marker is at hover height, so a pilot who flies to it is low enough.
  return { x, y: roof + limits.ceiling / 2, z, roof, radius: radius ?? limits.radius, place };
}
// After the last hand-over, the clinic stays the target.
export const rescueTarget = ({ stop, aboard }, level = 1) =>
  marker((!aboard && stop) || rescues[level - 1].clinic, level);
// The patients that the player can fetch now.
export function patientMarkers({ stop, waiting, aboard }, level) {
  if (aboard || !stop) return [];
  const choices = rescues[level - 1].anyOrder ? waiting : [stop];
  return choices.map((choice) => marker(choice, level));
}
// The height of the roof below a drone in the circle of a patient on a roof, or 0.
export function roofHeight(level, { x, y, z }) {
  const { stops, radius } = rescues[level - 1];
  const below = stops.find(
    (stop) => stop.roof && y > stop.roof - 1 && Math.hypot(stop.x - x, stop.z - z) <= radius,
  );
  return below?.roof ?? 0;
}
export const patientTime = (s) =>
  Math.max(0, rescues[s.level - 1].seconds - (s.time - s.rescue.since));

// Compares a layout view of the flight with the rules for a recovery or a hand-over.
export function recovery(s) {
  const { ceiling, speed: speedLimit } = rescues[s.level - 1],
    { x, z, roof, radius } = rescueTarget(s.rescue, s.level);
  const offset = Math.hypot(x - s.x, z - s.z),
    speed = Math.hypot(s.vx, s.vy, s.vz);
  const inside = offset <= radius,
    low = s.y - roof <= ceiling,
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
  const trip = s.rescue,
    body = layoutState(s);
  if (!trip.aboard) {
    const stop = nextStop(s.level, trip.waiting, body);
    if (stop !== trip.stop) trip.hold = 0;
    trip.stop = stop;
  }
  if (recovery(body).ready) trip.hold += dt;
  if (trip.hold >= holdSeconds - 1e-8) {
    trip.hold = 0;
    trip.aboard = !trip.aboard;
    if (!trip.aboard) {
      trip.patient++;
      trip.since = s.time;
      trip.waiting = trip.waiting.filter((stop) => stop !== trip.stop);
      trip.stop = nextStop(s.level, trip.waiting, body);
      s.complete = !trip.stop;
    }
  } else if (patientTime(s) < 1e-8) s.crash = 'Time expired';
}
export function rescueCue(s, a, ceilingText) {
  const { aboard, hold, waiting } = s.rescue,
    { place, roof } = rescueTarget(s.rescue, s.level);
  const left = (holdSeconds - hold).toFixed(1) + ' s';
  if (a.ready) return (aboard ? 'Handing over · ' : 'Recovering · ') + left;
  if (a.inside) {
    if (!a.slow) return `Slow down to ${a.speedLimit} m/s`;
    // A pilot above the bridge must not descend onto it.
    return place === 'under a bridge'
      ? `Go under the bridge · Below ${ceilingText} m`
      : `Descend below ${ceilingText} m`;
  }
  // The camera looks above the circle, so the pilot needs an early cue to brake.
  const near = (a.offset - a.padRadius) * s.scale;
  if (!a.slow && near < a.speed * 3) return 'Brake · Circle ahead';
  if (s.y < roof && near < 40) return 'Climb to the roof';
  if (hold) return `Back into the circle · ${left}`;
  if (near < 12) return 'Center the circle on radar';
  if (aboard) return 'Patient aboard · Fly to the clinic';
  const choice = rescues[s.level - 1].anyOrder && waiting.length > 1;
  return (choice ? 'Nearest patient: ' : 'Fly to the patient ') + place;
}
