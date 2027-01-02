import { boxFace, resolveContact, impactSeverity } from './contact.mjs';
import { layoutPoint, layoutState, radius } from './scale.mjs';
import { courierAt } from './courier.mjs';
import { wayfarer } from './boarding.mjs';
import { station } from './meridian.mjs';
import { landmarks, outpostSectors, toOutpost } from './narrows.mjs';
import { passes } from './defence.mjs';
import { recovery, rescueTarget, roofHeight } from './rescue.mjs';
import { colony, colonyObstacle } from './descent.mjs';
import { groundHeight, onFlatTop } from './terrain.mjs';
import { landingSites, siteObstacle, surfaceHeight, tooLow } from './landing.mjs';
import { missions } from './missions/index.mjs';
export const kestrel = { x: 8, y: 0.14, z: 81, vx: 0, vy: 0, vz: 0 };
const landingPads = landingSites.map(({ height }) => ({ ...kestrel, y: kestrel.y + height }));
// The height in metres of the surface below the drone. The ground has the height 0.
export function landingFloor(body, course) {
  if (course === 'rescue') return roofHeight(body.level, layoutPoint(body)) * body.scale;
  if (course === 'free') {
    const { x, z } = layoutPoint(body);
    return onFlatTop(x, z) ? groundHeight(body, course, body.x, body.z) : 0;
  }
  if (course !== 'pad') return 0;
  const { x, y, z } = layoutPoint(body),
    site = landingSites[(body.level ?? 1) - 1];
  return surfaceHeight(site, x - kestrel.x, y, z - kestrel.z) * (body.scale ?? 1);
}
// Speeds use physical m/s on both presets. The pad radii are in layout
// units so the painted rim, radar and touchdown test scale together.
export const limits = (course, level = 1) => missions[course].limits[level - 1];
export function destination(course, t, level = 1, trip) {
  switch (course) {
    case 'courier':
      return courierAt(t, level);
    case 'valley':
      return { ...passes[level - 1].exit, vx: 0, vy: 0, vz: 0 };
    case 'port':
    case 'narrows':
      return station;
    case 'carrier':
      return wayfarer(t, level);
    case 'descent':
      return colony;
    case 'pad':
      return landingPads[level - 1];
    case 'rescue':
      return rescueTarget(trip, level);
    default:
      return null;
  }
}
export function approach(s, course) {
  const p = destination(course, s.time, s.level, s.rescue),
    dx = p.x - s.x,
    dy = p.y - s.y,
    dz = p.z - s.z;
  const dist = Math.hypot(dx, dy, dz);
  if (course === 'rescue') return { p, dx, dy, dz, dist, ...recovery(s), ground: true };
  if (course !== 'pad' && course !== 'descent') return { p, dx, dy, dz, dist };
  const rules = limits(course, s.level),
    offset = Math.hypot(dx, dz);
  const speed = Math.max(0, -s.vy),
    drift = Math.hypot(s.vx, s.vz);
  // Below the deck of the tower, the drone is not over the pad.
  const overPad = offset <= rules.padRadius + 1e-8 && dy < 1;
  const tilted = s.up[1] < Math.cos((rules.tiltLimit * Math.PI) / 180);
  const fast = speed > rules.limit || drift > rules.driftLimit;
  // The limits define a clean touchdown. In mission 3 they only affect
  // the damage estimate, never mission eligibility.
  const clean = !fast && !tilted;
  const loss = clean ? 0 : Math.max(0, impactSeverity(speed * 3.6) - (s.bump?.peak ?? 0));
  const ready =
    overPad && (course === 'descent' ? s.defence.hull > loss : clean && !s.bump?.goAround);
  return {
    p,
    dx,
    dy,
    dz,
    dist,
    offset,
    speed,
    drift,
    ...rules,
    overPad,
    tilted,
    fast,
    ready,
    ground: true,
  };
}
// A suggested starting point for the Easy hover exercise, never applied
// to the motor. The pilot controls the entire descent.
export const practiceThrottle = (hover) => Math.round(0.91 * hover);
export function practiceCue(s, a, hover) {
  // The way to the pad needs more tilt and speed than the touchdown.
  const far = a.offset > 40;
  if (a.tilted && !far) return 'Level the ship';
  if (a.speed > a.limit) return 'Raise throttle to slow down';
  if (far) return 'Approach the amber pad';
  if (tooLow(landingSites[s.level - 1], -a.dx, s.y, -a.dz))
    return s.level === 2 ? 'Climb above the tower' : 'Climb over the walls';
  if (a.drift > a.driftLimit) return 'Brake to ' + a.driftLimit + ' m/s';
  if (!a.overPad) return 'Center the pad on radar';
  if (a.drift < 0.3 && Math.abs(s.vy) < 0.2) {
    return s.level === 1
      ? 'Ease throttle to ' + practiceThrottle(hover) + '%'
      : 'Ease throttle below ' + hover + '% to descend';
  }
  return s.vy > 0.2 ? 'Lower throttle to descend' : 'Over pad · Land at ≤ ' + a.limit + ' m/s';
}
// Only a completed Kestrel landing looks down, at the landing spot.
export function cameraTilt(s, o) {
  return o.course === 'pad' && s.complete ? -90 : o.tilt;
}
// At touchdown the camera almost touches the pad and sees only one color.
// This view is level and above the landing spot. The height above the pad is in layout units.
const touchdownHeight = 24;
export function touchdownView(body) {
  const [x, , z] = body.fwd,
    length = Math.hypot(x, z);
  return {
    ...body,
    y: landingFloor(body, 'pad') + touchdownHeight * body.scale,
    right: [z / length, 0, -x / length],
    up: [0, 1, 0],
    fwd: [x / length, 0, z / length],
  };
}
export function contact(body, course) {
  const s = layoutState(body),
    r = radius(body);
  const a = approach(s, course);
  if (toOutpost(course)) {
    if (course === 'narrows')
      for (const { strike, x, y, z, boxes } of landmarks) {
        if (Math.abs(s.x - x) > 40 || Math.abs(s.z - z) > 40) continue;
        for (const [x0, x1, y0, y1, z0, z1] of boxes) {
          const face = boxFace(
            s,
            body.scale,
            0,
            x + x0 - r,
            x + x1 + r,
            y + y0,
            y + y1 + r,
            z + z0 - r,
            z + z1 + r,
          );
          if (face[3] > 0) resolveContact(body, strike, face);
        }
      }
    // Radio handoff works from any direction. A wide miss lets the pilot turn back.
    if (a.dist <= outpostSectors[course][s.level - 1].radius) body.complete = true;
    else if (Math.abs(a.dx) < 65 && Math.abs(a.dy) < 8 && -10 < a.dz && a.dz < 0) {
      const { x, y, z } = a.p;
      resolveContact(
        body,
        'Hull strike',
        boxFace(s, body.scale, 0, x - 65, x + 65, y - 8, y + 8, z, z + 10),
      );
    }
    return;
  }
  if (a.ground) {
    const { x, z } = a.p;
    const floor = landingFloor(body, course);
    const obstacle = (dx, dz, w, d, h) => {
      const face = boxFace(
        s,
        body.scale,
        r,
        x + dx - w,
        x + dx + w,
        -Infinity,
        h,
        z + dz - d,
        z + dz + d,
      );
      if (face[3] <= 0) return false;
      resolveContact(body, course === 'pad' ? 'Outpost collision' : 'Colony collision', face);
      return true;
    };
    if (course === 'descent') {
      const b = colonyObstacle(a, s.y, r);
      if (b && obstacle(b.x, b.z, b.w / 2, b.d / 2, b.h)) return;
    } else if (s.level > 1) {
      const b = !floor && siteObstacle(landingSites[s.level - 1], -a.dx, s.y, -a.dz, r);
      if (b) {
        const [x0, x1] = [x + b.x - b.w / 2, x + b.x + b.w / 2],
          [z0, z1] = [z + b.z - b.d / 2, z + b.z + b.d / 2],
          face = boxFace(s, body.scale, r, x0, x1, b.y0 || -Infinity, b.y1, z0, z1);
        resolveContact(body, b.reason, face);
        return;
      }
    } else {
      const side = s.x < x ? -1 : 1;
      if (
        obstacle(side * 18, 15, 5, 7, 6.14) ||
        obstacle(side * 28.8, 12, 5, 4.5, 4.14) ||
        (Math.abs(a.dz) <= 10.5 &&
          obstacle(
            side * (Math.abs(a.dz) < 5 ? a.padRadius + 2 : 12),
            -Math.round(a.dz / 10) * 10,
            0.33,
            0.33,
            3.34,
          ))
      )
        return;
    }
    if (body.y > floor + 0.14) return;
    const reason = !a.overPad
      ? course === 'descent'
        ? 'Outside Pad 07'
        : 'Off pad'
      : a.speed > a.limit
        ? 'Hard landing'
        : a.drift > a.driftLimit
          ? 'Too much drift'
          : a.tilted
            ? 'Excessive tilt'
            : '';
    if (course === 'descent' && a.overPad) {
      // Score the first contact, before a rebound or a previous off-pad
      // contact can demand a go-around. Preserve the actual touchdown speed.
      if (reason) resolveContact(body, reason, [0, 1, 0, 0.14 - body.y]);
      if (body.crash || body.defence.hull <= 0) return;
      body.touchdownSpeed = a.speed;
      body.y = 0.14;
      body.vx = body.vy = body.vz = 0;
      body.ground = true;
      body.bump.goAround = false;
      body.complete = true;
      return;
    }
    if (body.bump.goAround) return;
    if (a.ready) {
      body.y = floor + 0.14;
      body.complete = true;
      return;
    }
    body.bump.goAround = true;
    body.bump.surface = floor;
    body.bump.landingReason = reason;
    resolveContact(body, reason, [0, 1, 0, floor + 0.14 - body.y]);
    return;
  }
}
