import { tickContact, resolveContact } from './contact.mjs';
import { updateDefence } from './defence.mjs';
import { flyGates } from './gates.mjs';
import { outsideArea } from './bounds.mjs';
import { landingFloor } from './landing.mjs';
import { clamp } from './numbers.mjs';
import { layoutPoint, standardKmh, standardScale } from './scale.mjs';
import { groundHeight, heightAt } from './terrain.mjs';
export const step = 1 / 240,
  rad = Math.PI / 180;
export const defaults = {
  view: 105,
  tilt: 20,
  hover: 32,
  power: 5.5,
  start: 'cruise',
  speed: 1,
  topSpeed: standardKmh,
  model: 'actual',
  dead: 3,
  travel: 100,
  mode: 2,
  input: 'relative',
  level: 1,
  actual: [
    [120, 650, 0.55],
    [120, 650, 0.55],
    [100, 500, 0.5],
  ],
  betaflight: [
    [1, 0.7, 0.15],
    [1, 0.7, 0.15],
    [1, 0.6, 0.1],
  ],
};
// Normalized per-axis commands. Actual and classic Betaflight use different expo curves.
export function rates(value, axis, opt) {
  const x = Math.sign(value) * clamp((Math.abs(value) - opt.dead / 100) / (1 - opt.dead / 100));
  const [a, b, e] = opt[opt.model][axis],
    u = Math.abs(x);
  if (opt.model === 'actual') return a * x + Math.max(0, b - a) * u * x * (1 - e + e * x ** 4);
  const rc = a + 14.54 * Math.max(a - 2, 0);
  return clamp((200 * rc * x * (1 - e + e * u ** 3)) / Math.max(0.01, 1 - u * b), -1998, 1998);
}
export const axesFor = (mode) =>
  ['yaw', 'thr', 'roll', 'pitch'].map(
    (_, i) =>
      [
        ['yaw', 'pitch', 'roll', 'thr'],
        ['yaw', 'thr', 'roll', 'pitch'],
        ['roll', 'pitch', 'yaw', 'thr'],
        ['roll', 'thr', 'yaw', 'pitch'],
      ][mode - 1][i],
  );
// Body coordinates are right, up, forward. Positive pitch command is nose down.
// Integrate the body rotation using the exponential map, even at full stick.
export function integrate(s, dt) {
  const [x, y, z, w] = s.q;
  const h = (Math.sqrt(s.p * s.p + s.r * s.r + s.yaw * s.yaw) * dt) / 2;
  const m = dt * 0.5 * (h > 1e-8 ? Math.sin(h) / h : 1),
    a = m * s.p,
    b = m * s.yaw,
    c = -m * s.r,
    d = Math.cos(h);
  const X = w * a + x * d + y * c - z * b,
    Y = w * b + y * d + z * a - x * c,
    Z = w * c + z * d + x * b - y * a,
    W = w * d - x * a - y * b - z * c;
  const n = 1 / Math.sqrt(X * X + Y * Y + Z * Z + W * W);
  s.q[0] = X * n;
  s.q[1] = Y * n;
  s.q[2] = Z * n;
  s.q[3] = W * n;
  basis(s);
}
export function basis(s) {
  const [x, y, z, w] = s.q;
  s.right = [1 - 2 * (y * y + z * z), 2 * (x * y + w * z), 2 * (x * z - w * y)];
  s.up = [2 * (x * y - w * z), 1 - 2 * (x * x + z * z), 2 * (y * z + w * x)];
  s.fwd = [2 * (x * z + w * y), 2 * (y * z - w * x), 1 - 2 * (x * x + y * y)];
}
export const g = 9.81,
  idle = 0.026;
// Quadratic side coefficient (1/m) and additional rotor damping at hover (1/s).
const sideAreaDrag = 0.009,
  hoverRotorDrag = 0.19;
// Fit idle, hover stick and peak thrust independently. The motor command is
// filtered before converting rotor speed to thrust, normalized to earth gravity.
export function exponent(o) {
  return Math.log((1 - idle) / (o.power - idle)) / Math.log(o.hover / 100);
}
export function thrust(t, o) {
  return idle + (o.power - idle) * t ** exponent(o);
}
// `way` has the time constant in seconds and the largest change per second.
function servo(measured, target, way, dt) {
  const limit = way.limit * dt;
  return measured + clamp((target - measured) * (1 - Math.exp(-dt / way.tau)), -limit, limit);
}
const servos = {
  roll: { tau: 0.024, limit: 305 },
  pitch: { tau: 0.025, limit: 285 },
  yaw: { tau: 0.038, limit: 147 },
  motorUp: { tau: 0.022, limit: 60 },
  motorDown: { tau: 0.032, limit: 60 },
};
// Increase resistance smoothly above cruise. At the standard level-flight
// limit the frame and rotor disk experience the same drag as the original
// at its top speed. Limit the multiplier for extreme mountain gusts.
export function dragFactor(airspeed, o) {
  if (o.topSpeed !== standardKmh || airspeed <= 14) return 1;
  const t = (airspeed - 14) / (standardKmh / 3.6 - 14);
  return 1 + Math.min(1, (1 / standardScale - 1) * t * t);
}
// Gusts add rotation without scaling the pilot’s commanded rates.
// Closed-loop rate response. Stick centering brakes rotation, never attitude.
function turn(s, o, wind, dt) {
  const i = s.input;
  s.r = servo(s.r, rates(i.roll, 0, o) * rad + (wind?.roll ?? 0), servos.roll, dt);
  s.p = servo(s.p, rates(i.pitch, 1, o) * rad + (wind?.pitch ?? 0), servos.pitch, dt);
  s.yaw = servo(s.yaw, rates(i.yaw, 2, o) * rad, servos.yaw, dt);
  s.motor = servo(s.motor, i.thr, s.motor < i.thr ? servos.motorUp : servos.motorDown, dt);
  if (!s.ground || s.motor > 0.07) integrate(s, dt);
}
function move(s, o, wind, dt) {
  // Aerodynamic forces depend on the velocity relative to the moving air.
  const vx = s.vx - (wind?.vx ?? 0),
    vy = s.vy - (wind?.vy ?? 0),
    vz = s.vz - (wind?.vz ?? 0);
  const [ux, uy, uz] = s.up,
    normal = vx * ux + vy * uy + vz * uz;
  const airspeed = Math.sqrt(vx * vx + vy * vy + vz * vz);
  // Baseline air resistance and the extra area normal to the rotor disk.
  const factor = dragFactor(airspeed, o);
  const drag = factor * (0.012 * airspeed * factor + 0.052 + 0.13 * s.motor);
  const load = thrust(s.motor, o);
  const flow = normal * factor;
  const lift = g * load - flow * (0.082 + 0.017 * Math.abs(flow));
  // Resolve sideslip in the craft's frame, even when banked or inverted.
  // Broadside frame drag is quadratic. Rotor damping grows with estimated
  // RPM (sqrt of thrust), so spooling up gives more bite during a turn.
  const [rx, ry, rz] = s.right;
  const slip = vx * rx + vy * ry + vz * rz;
  const sideDrag = slip * (sideAreaDrag * Math.abs(slip) + hoverRotorDrag * Math.sqrt(load));
  s.vx += dt * (ux * lift - drag * vx - rx * sideDrag);
  s.vy += dt * (uy * lift - drag * vy - ry * sideDrag - g);
  s.vz += dt * (uz * lift - drag * vz - rz * sideDrag);
  s.x += dt * s.vx;
  s.y += dt * s.vy;
  s.z += dt * s.vz;
}
// Project out along the slope rather than lifting a fast pilot up a cliff.
function pushOut(s, terrain) {
  const { ground } = s.mission,
    { x, z } = layoutPoint(s),
    h = (dx, dz) => heightAt(ground, x + dx, z + dz, s.level);
  const nx = h(-0.01, 0) - h(0.01, 0),
    nz = h(0, -0.01) - h(0, 0.01);
  const n = Math.hypot(nx, 0.02, nz),
    ny = 0.02 / n;
  resolveContact(s, 'Terrain impact', [nx / n, ny, nz / n, (terrain + 0.14 - s.y) * ny]);
  s.y = Math.max(s.y, groundHeight(s, s.x, s.z) + 0.14);
}
// Keeps the drone on a level surface and slows it down there.
function settle(s, dt) {
  const floor = landingFloor(s) + 0.14;
  if (s.y > floor) return;
  if (s.up[1] < 0.79 || s.vy < -3.1 || Math.hypot(s.vx, s.vz) > 5) {
    resolveContact(s, 'Ground impact', [0, 1, 0, floor - s.y]);
    if (s.crash) return;
  }
  s.y = floor;
  s.vy = Math.max(s.vy, 0);
  s.vx *= Math.exp(-dt * 12);
  s.vz *= Math.exp(-dt * 12);
  s.ground = s.vy === 0;
}
// The position before the step, in metres. All steps use one object, so that no step allocates it.
const from = { x: 0, y: 0, z: 0 };
// A launch from rest gets a short head start. The pilot has full control
// while the courier waits and the chase clock remains at zero.
function countTime(s, dt) {
  if (s.launchDelay > 0) s.launchDelay = s.launchDelay <= dt + 1e-8 ? 0 : s.launchDelay - dt;
  else s.time += dt;
}
const ended = (s) => s.crash || s.complete;
// The rules of the level, then the surface, the gates and the end of the flight area.
function checkPlace(s, slope, dt) {
  const { check, track } = s.mission;
  check?.(s, from, dt);
  if (ended(s)) return;
  if (!slope) settle(s, dt);
  if (s.crash) return;
  if (track) flyGates(s, track, from);
  if (outsideArea(s)) s.crash = 'Outside flight area';
}
function touchPlace(s, dt) {
  const terrain = groundHeight(s, s.x, s.z),
    slope = terrain !== 0 && terrain !== landingFloor(s),
    inSlope = slope && s.y <= terrain + 0.14;
  s.ground = false;
  if (inSlope) pushOut(s, terrain);
  if (!s.crash && s.defence) updateDefence(s, from, dt);
  if (!inSlope && !ended(s)) checkPlace(s, slope, dt);
}
/** Moves the flight by one step. `s` comes from spawn(), and `o` has the settings. */
export function advance(s, o, dt = step) {
  if (ended(s)) return;
  const { mission } = s;
  tickContact(s, dt);
  countTime(s, dt);
  mission.beforeStep?.(s);
  if (s.crash) return;
  // Static friction holds a ground start on the launch vertex until lift-off.
  const wind = s.ground ? undefined : mission.wind?.(s);
  turn(s, o, wind, dt);
  from.x = s.x;
  from.y = s.y;
  from.z = s.z;
  move(s, o, wind, dt);
  // In space there is no surface. Only the obstacles and limits of the level are different from
  // terrain flight, never the forces applied to the aircraft.
  if (mission.space) mission.check(s, from, dt);
  else touchPlace(s, dt);
}
