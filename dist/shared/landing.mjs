// What the levels with a place to land share: the instruments and the contact with the surface.
import { boxFace, resolveContact } from './contact.mjs';
import { radius } from './scale.mjs';
import { toTarget } from './target.mjs';

/** The height in metres of the surface below the drone. The ground has the height 0. */
export const landingFloor = (body) => body.mission.floor?.(body) ?? 0;

/**
 * Compares the flight with the limits for a touchdown on the pad. `s` is in layout units, and the
 * speeds are in m/s. A level decides itself when the drone is `ready` to land.
 */
export function landingApproach(s) {
  const { p, dx, dy, dz, dist } = toTarget(s),
    rules = s.mission.limits[s.level - 1],
    offset = Math.hypot(dx, dz),
    speed = Math.max(0, -s.vy),
    drift = Math.hypot(s.vx, s.vz);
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
    // Below the deck of the tower, the drone is not over the pad.
    overPad: offset <= rules.padRadius + 1e-8 && dy < 1,
    tilted: s.up[1] < Math.cos((rules.tiltLimit * Math.PI) / 180),
    fast: speed > rules.limit || drift > rules.driftLimit,
    ready: false,
    ground: true,
  };
}
// The reason why a touchdown does not count, or an empty text. `outside` is the one beside the pad.
function landingProblem({ overPad, speed, limit, drift, driftLimit, tilted }, outside) {
  if (!overPad) return outside;
  if (speed > limit) return 'Hard landing';
  if (drift > driftLimit) return 'Too much drift';
  return tilted ? 'Excessive tilt' : '';
}
/** The touchdown on the floor. After a bad one, the pilot must go around. */
export function touchDown(body, a, floor, outside) {
  const reason = landingProblem(a, outside),
    { bump } = body;
  if (bump.goAround) return;
  if (a.ready) {
    body.y = floor + 0.14;
    body.complete = true;
    return;
  }
  bump.goAround = true;
  bump.surface = floor;
  bump.landingReason = reason;
  resolveContact(body, reason, [0, 1, 0, floor + 0.14 - body.y]);
}
/** A touchdown that damages the hull, but always ends the flight if the hull survives. */
export function setDown(body, a) {
  const reason = landingProblem(a, '');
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
}
/**
 * The contact face of a block beside the pad, or null if the drone does not touch it. `s` and the
 * target `p` are in layout units. `block` has its center from the target, its sizes and its height.
 */
export function blockFace(s, p, { x, z, w, d, h }) {
  // Most blocks are far away. Skip them before the calculation of the face.
  if (Math.abs(p.x + x - s.x) > w / 2 + 1 || Math.abs(p.z + z - s.z) > d / 2 + 1) return null;
  const face = boxFace(s, s.scale, radius(s), {
    x0: p.x + x - w / 2,
    x1: p.x + x + w / 2,
    base: -Infinity,
    height: h,
    z0: p.z + z - d / 2,
    z1: p.z + z + d / 2,
  });
  return face[3] > 0 ? face : null;
}
