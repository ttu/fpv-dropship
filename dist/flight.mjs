import { newContactState, tickContact, resolveContact } from './contact.mjs';
import {
  courseScale,
  standardKmh,
  standardScale,
  layoutState,
  layoutPoint,
  radius,
} from './scale.mjs';
import { harborObstacle, harborStart } from './harbor.mjs';
import { inCity, urbanObstacle } from './urban.mjs';
import { launch, newRescue, updateRescue } from './rescue.mjs';
import { checkChase, courierAt, chases } from './courier.mjs';
import { checkConvoy } from './boarding.mjs';
import { flightArea, outsideArea } from './bounds.mjs';
import { newDefence, updateDefence } from './defence.mjs';
import { entry } from './descent.mjs';
import { tracks, gateW, gateH, cut, depth } from './gates.mjs';
import { mountainWind, remaining } from './meridian.mjs';
import { outpostSectors, toOutpost } from './narrows.mjs';
import { archContact } from './arch.mjs';
import { heightAt, landscape } from './terrain.mjs';
import { rockContact } from './rocks.mjs';
import { contact, kestrel, landingFloor } from './missions.mjs';
import { campaign, missions, hasObjective } from './missions/index.mjs';
import { drills } from './landing.mjs';
export const step = 1 / 240,
  rad = Math.PI / 180;
export const clamp = (n, min = 0, max = 1) => Math.max(min, Math.min(max, n));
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
  course: campaign[0],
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
const g = 9.81,
  idle = 0.026;
// Quadratic side coefficient (1/m) and additional rotor damping at hover (1/s).
const sideAreaDrag = 0.009,
  hoverRotorDrag = 0.19;
// Fit idle, hover stick and peak thrust independently. The motor command is
// filtered before converting rotor speed to thrust, normalized to earth gravity.
function exponent(o) {
  return Math.log((1 - idle) / (o.power - idle)) / Math.log(o.hover / 100);
}
export function thrust(t, o) {
  return idle + (o.power - idle) * t ** exponent(o);
}
export function spawn(o, index = 0) {
  const drop = o.course === 'descent',
    space = o.course === 'carrier';
  const practice = o.course === 'pad';
  const target = (tracks[o.course] ?? tracks.circuit)[index],
    ground = !practice && !drop && !space && o.start === 'pad';
  const flying = !practice && !ground && (drop || o.start !== 'hover');
  const k = courseScale(o);
  const pace = o.course === 'courier' && flying && k < 1 ? chases[(o.level ?? 1) - 1].speed * k : 0;
  // Match the courier on the opening straight. Trim only the initial state.
  // Acro controls and the selected camera uptilt take over from tick one.
  const chasePitch = Math.atan((pace * (0.012 * pace + 0.052 + (0.13 * o.hover) / 100)) / g);
  const pitch = drop ? 20 * rad : pace ? chasePitch : flying ? o.tilt * rad : 0,
    yaw = target.angle;
  // Trim the longer low-level run for cruise instead of the launch speed.
  // The lower city bridges leave little room for a climb or slow sink.
  const compact = inCity(o.course) && k < 1;
  const low = hasObjective(o.course) || inCity(o.course) || o.course === 'harbor';
  const cruise = compact ? 13.66 : low ? 12.6 : 8.5;
  const flow = Math.sin(pitch) * (pace || cruise);
  // Start the drop at the same thrust even if the pilot customized the throttle curve.
  const initialLift = drop
    ? thrust(0.303, defaults)
    : 1 / Math.cos(pitch) + (flow * (0.082 + 0.017 * flow)) / g;
  const thr = ground ? 0 : ((initialLift - idle) / (o.power - idle)) ** (1 / exponent(o));
  const a = Math.sin(pitch * 0.5),
    b = Math.cos(pitch * 0.5),
    c = Math.sin(yaw * 0.5),
    d = Math.cos(yaw * 0.5);
  const v = pace || (flying ? Math.min(7, Math.sqrt((Math.tan(pitch) * g) / 0.016)) : 0);
  let s = {
    level: o.level ?? 1,
    x: target.x - target.s * 16,
    y: ground ? 0.14 : target.y,
    z: target.z - target.c * 16,
    vx: target.s * v,
    vy: 0,
    vz: target.c * v,
    q: [a * d, b * c, -a * c, b * d],
    p: 0,
    r: 0,
    yaw: 0,
    motor: thr,
    input: { pitch: 0, roll: 0, yaw: 0, thr },
    time: 0,
    last: 0,
    next: index,
    started: false,
    lap: 0,
    points: 0,
    touched: -Infinity,
    crash: '',
    bump: newContactState(),
    ground,
    defence: newDefence(o.course, o.level),
    rescue: newRescue(o.course, o.level),
  };
  if (o.course === 'courier') {
    s.lost = 0;
    s.launchDelay = ground ? 3 : flying ? 0 : 2;
  }
  if (drop) {
    s.z = entry.z;
    s.vz = 10;
    s.vy = -4.5;
  }
  if (low && !ground) s.y = missions[o.course].height;
  if (o.course === 'free') {
    // Terrain edges run along x = 0. From there, they make one vertical line through the view.
    // Start over level ground beside them, and farther back to keep the path ahead clear.
    s.x = -4;
    s.z = -20;
  }
  if (o.course === 'harbor') Object.assign(s, harborStart);
  if (s.rescue) Object.assign(s, launch);
  if (practice) {
    const { dx, dz, height } = drills[s.level - 1];
    s.x = kestrel.x + dx;
    s.z = kestrel.z + dz;
    s.y = height;
  }
  s.scale = k;
  s.area = flightArea(o.course, s.level, k);
  s.x *= s.scale;
  s.z *= s.scale;
  if (!ground) s.y *= s.scale;
  basis(s);
  return s;
}
function collision(body, gates, oldX, oldY, oldZ) {
  const s = layoutPoint(body),
    r = radius(body);
  for (const a of gates) {
    let x = s.x - a.x,
      z = s.z - a.z,
      y = s.y - a.y;
    if (Math.abs(x) > 5 || Math.abs(z) > 5) continue;
    const across = x * a.c - z * a.s,
      u = Math.abs(across),
      leg = y < a.legTop && Math.abs(u - gateW - 0.16) < 0.15 + r;
    // The legs of a dive gate are upright below its flat frame.
    const [nx, ny, nz] = leg ? a.ahead : a.normal,
      d = x * nx + z * nz + y * ny,
      prev = (oldX - a.x) * nx + (oldZ - a.z) * nz + (oldY - a.y) * ny;
    if (Math.min(d, prev) > depth + r || Math.max(d, prev) < -r) continue;
    const [upX, upY, upZ] = a.up,
      height = x * upX + z * upZ + y * upY,
      v = Math.abs(height);
    const opening = Math.max(u - gateW, v - gateH, (u + v - (gateW + gateH - cut)) * 0.707107);
    if (leg || (opening >= -r - 0.005 && opening < 0.4 + r)) {
      // Choose the nearer face of the frame or its bevel in gate coordinates.
      let face = d < depth / 2 ? [-nx, -ny, -nz, d + r] : [nx, ny, nz, depth + r - d];
      const sx = Math.sign(across),
        sy = Math.sign(height);
      const side = (horizontal, vertical, distance) => {
        if (distance < face[3])
          face = [
            a.c * horizontal + upX * vertical,
            upY * vertical,
            upZ * vertical - a.s * horizontal,
            distance,
          ];
      };
      if (leg) {
        side(sx * Math.sign(u - gateW - 0.16 || 1), 0, 0.15 + r - Math.abs(u - gateW - 0.16));
      } else {
        const h = opening === u - gateW ? 1 : opening === v - gateH ? 0 : Math.SQRT1_2;
        const vertical = opening === v - gateH ? 1 : opening === u - gateW ? 0 : Math.SQRT1_2;
        const sign = opening < 0.2 ? -1 : 1;
        side(
          sx * h * sign,
          sy * vertical * sign,
          sign < 0 ? opening + r + 0.005 : 0.4 + r - opening,
        );
      }
      face[3] *= body.scale;
      resolveContact(body, 'Gate strike', face);
      return;
    }
    if (a.id === body.next && prev < 0 && d >= 0 && opening < -r - 0.005) {
      if (a.id === 0) {
        if (body.started) body.lap = body.time - body.last;
        body.started = true;
        body.last = body.time;
      }
      body.next = (body.next + 1) % gates.length;
    }
  }
}
function servo(measured, target, tau, limit, dt) {
  return measured + clamp((target - measured) * (1 - Math.exp(-dt / tau)), -limit * dt, limit * dt);
}
// Increase resistance smoothly above cruise. At the standard level-flight
// limit the frame and rotor disk experience the same drag as the original
// at its top speed. Limit the multiplier for extreme mountain gusts.
export function dragFactor(airspeed, o) {
  if (o.topSpeed !== standardKmh || airspeed <= 14) return 1;
  const t = (airspeed - 14) / (standardKmh / 3.6 - 14);
  return 1 + Math.min(1, (1 / standardScale - 1) * t * t);
}
export function advance(s, o, dt = step) {
  if (s.crash || s.complete) return;
  tickContact(s, dt);
  // A stationary launch gets a short head start. The pilot has full control
  // while the courier waits and the chase clock remains at zero.
  if (s.launchDelay > 0) s.launchDelay = s.launchDelay <= dt + 1e-8 ? 0 : s.launchDelay - dt;
  else s.time += dt;
  const i = s.input;
  let wind;
  if (toOutpost(o.course)) {
    const limits = outpostSectors[o.course];
    if (remaining(s, limits) < 1e-8) {
      s.time = limits[s.level - 1].seconds;
      s.crash = 'Time expired';
      return;
    }
    // Static friction holds a ground start on the launch vertex until lift-off.
    if (!s.ground) wind = mountainWind(layoutState(s), landscape(o.course, s.level).peaks);
  }
  // Gusts add rotation without scaling the pilot’s commanded rates.
  // Closed-loop rate response. Stick centering brakes rotation, never attitude.
  s.r = servo(s.r, rates(i.roll, 0, o) * rad + (wind?.roll ?? 0), 0.024, 305, dt);
  s.p = servo(s.p, rates(i.pitch, 1, o) * rad + (wind?.pitch ?? 0), 0.025, 285, dt);
  s.yaw = servo(s.yaw, rates(i.yaw, 2, o) * rad, 0.038, 147, dt);
  s.motor = servo(s.motor, i.thr, s.motor < i.thr ? 0.022 : 0.032, 60, dt);
  if (!s.ground || s.motor > 0.07) integrate(s, dt);
  const k = s.scale,
    ox = s.x,
    oy = s.y,
    oz = s.z;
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
  // The convoy is a floorless FPV course. Only its obstacles and bounds
  // differ from terrain flight, never the forces applied to the aircraft.
  if (o.course === 'carrier') {
    checkConvoy(s, oz);
    if (!s.crash) updateDefence(s, o.course, ox, oy, oz, dt);
    return;
  }
  const point = layoutPoint(s);
  const terrain = k * heightAt(o.course, point.x, point.z, s.level);
  const slope = terrain !== 0 && terrain !== landingFloor(s, o.course);
  s.ground = false;
  if (slope && s.y <= terrain + 0.14) {
    // Project out along the slope rather than lifting a fast pilot up a cliff.
    const h = (dx, dz) => heightAt(o.course, point.x + dx, point.z + dz, s.level);
    const x = h(-0.01, 0) - h(0.01, 0),
      z = h(0, -0.01) - h(0, 0.01);
    const n = Math.hypot(x, 0.02, z),
      ny = 0.02 / n;
    resolveContact(s, 'Terrain impact', [x / n, ny, z / n, (terrain + 0.14 - s.y) * ny]);
    s.y = Math.max(s.y, k * heightAt(o.course, s.x / k, s.z / k, s.level) + 0.14);
    if (!s.crash && s.defence) updateDefence(s, o.course, ox, oy, oz, dt);
    return;
  }
  if (s.defence) updateDefence(s, o.course, ox, oy, oz, dt);
  if (s.crash || s.complete) return;
  if (inCity(o.course) || o.course === 'harbor') {
    // The roof of a patient is a surface to land on, not an obstacle.
    const hit = inCity(o.course)
      ? !landingFloor(s, o.course) && urbanObstacle(s, o.course)
      : harborObstacle(s);
    if (hit) resolveContact(s, hit.reason, hit.face);
    if (s.rescue && !s.crash) updateRescue(s, dt);
  } else if (o.course === 'free') {
    const face = archContact(s);
    if (face) resolveContact(s, 'Arch strike', face);
  } else if (o.course === 'courier') {
    const p = courierAt(s.time, s.level);
    checkChase(s, Math.hypot(point.x - p.x, point.y - p.y, point.z - p.z), dt);
  } else if (o.course === 'valley') {
    const hit = rockContact(s);
    if (hit) resolveContact(s, hit.reason, hit.face);
  } else if (hasObjective(o.course)) contact(s, o.course);
  if (s.crash || s.complete) return;
  const floor = landingFloor(s, o.course) + 0.14;
  if (!slope && s.y <= floor) {
    if (uy < 0.79 || s.vy < -3.1 || Math.hypot(s.vx, s.vz) > 5) {
      resolveContact(s, 'Ground impact', [0, 1, 0, floor - s.y]);
      if (s.crash) return;
    }
    s.y = floor;
    s.vy = Math.max(s.vy, 0);
    s.vx *= Math.exp(-dt * 12);
    s.vz *= Math.exp(-dt * 12);
    s.ground = s.vy === 0;
  }
  const gates = tracks[o.course];
  if (gates) collision(s, gates, ox / k, oy / k, oz / k);
  if (outsideArea(s)) s.crash = 'Outside flight area';
}
