import { integrate } from './flight.mjs';
import { landingFloor } from './landing.mjs';
import { clamp } from './numbers.mjs';
import { speedScale } from './scale.mjs';
import { groundHeight } from './terrain.mjs';

const misses = new Set(['Time expired', 'Outside flight area']);
const isMiss = (s) => misses.has(s.crash) || !!s.mission.endsQuietly?.(s);

// The height where the wreck lies, in metres.
const wreckGround = (body) =>
  body.mission.space
    ? () => -Infinity
    : (x, z) => Math.max(groundHeight(body, x, z), landingFloor({ ...body, x, z })) + 0.14;
// Toward the lower side of a slope, or else the side of the flight.
const sideOf = (s, ground) =>
  Math.sign(ground(s.x + 0.3, s.z) - ground(s.x - 0.3, s.z)) ||
  Math.sign(s.vx) ||
  ((s.defence?.hits || 0) % 2 ? -1 : 1);
function throwWreck(impact, s) {
  const { body, ground, side, force } = impact,
    { space } = s.mission;
  body.r = side * force * (3 + 4 * force);
  body.p = -1.7 * force;
  body.yaw = -side * 1.3 * force;
  if (s.crash === 'Hull destroyed') {
    body.vx -= side * 4;
    body.vy += 2;
  } else if (s.y <= ground(s.x, s.z) + 0.2) {
    rebound(impact, true);
  } else {
    // Recoil clear of the face of a building, gate or docking bay.
    body.vx = -s.vx * 0.34 - side * 2 * force;
    body.vz = -s.vz * 0.35;
    body.vy = space ? -s.vy * 0.35 : 2.6 * force;
  }
}
// The recorded flight ends at collision. A separate airframe carries its
// inertia into the wreck so bouncing through a goal cannot count as a win.
export function beginImpact(s, reduced = false) {
  if (!s.crash || isMiss(s)) return null;
  const body = { ...s, q: s.q.slice(), motor: 0, input: { thr: 0, roll: 0, pitch: 0, yaw: 0 } };
  const ground = wreckGround(body);
  // Use actual impact speed consistently across courses.
  // A destroyed hull still tumbles from the blast even when hovering.
  const kmh = Math.hypot(s.vx, s.vy, s.vz) * speedScale,
    force = s.crash === 'Hull destroyed' ? 1 : clamp(kmh / 320);
  const impact = {
    body,
    ground,
    age: 0,
    side: sideOf(s, ground),
    reduced,
    force,
    duration: reduced ? 0.75 : 0.9 + 1.3 * force,
  };
  if (!reduced) throwWreck(impact, s);
  return impact;
}
function rebound({ body: s, ground, force }, initial) {
  // Estimate the normal on the actual triangle mesh, including sloping walls.
  const x = ground(s.x - 0.1, s.z) - ground(s.x + 0.1, s.z);
  const z = ground(s.x, s.z - 0.1) - ground(s.x, s.z + 0.1);
  const n = Math.hypot(x, 0.2, z),
    nx = x / n,
    ny = 0.2 / n,
    nz = z / n;
  const approach = Math.min(0, nx * s.vx + ny * s.vy + nz * s.vz);
  const kick = initial ? force * force : 0;
  const impulse = -(1.06 + 0.36 * force) * approach + 3 * kick;
  s.vx = (s.vx + nx * impulse) * 0.68;
  s.vz = (s.vz + nz * impulse) * 0.68;
  s.vy = (s.vy + ny * impulse) * 0.78 + 2 * kick;
  s.y = ground(s.x, s.z) + 0.04 * kick;
  if (!initial && approach < -1.5) {
    s.p = -s.p * 0.56;
    s.yaw *= -0.75;
    s.r *= 0.72;
  }
}
// A successful ram locks the pod into the hatch. Keep the impact speed
// for the debrief while the camera recoils and the red breach flashes play.
export function beginBreach(s, reduced = false) {
  return {
    boarded: true,
    body: { ...s },
    z: s.z,
    age: 0,
    duration: reduced ? 0.5 : 1.04,
    reduced,
    side: 1,
    force: 1,
  };
}
export function advanceImpact(fx, dt) {
  const s = fx.body;
  const remaining = fx.duration - fx.age;
  const elapsed = Math.min(remaining, Math.max(0, dt));
  const steps = Math.ceil(elapsed * 120);
  if (fx.boarded) {
    if (!fx.reduced) s.z = fx.z - 1.6 * fx.body.scale * (1 - Math.exp(-12 * (fx.age + elapsed)));
  } else if (!fx.reduced && steps) {
    const h = elapsed / steps;
    for (let i = 0; i < steps; i++) {
      const t = fx.age + i * h;
      s.time += h;
      s.vy -= 9.81 * h;
      const drag = Math.exp(-0.6 * h);
      s.vx *= drag;
      s.vz *= drag;
      s.x += s.vx * h;
      s.z += s.vz * h;
      s.y += s.vy * h;
      if (s.y < fx.ground(s.x, s.z)) rebound(fx, false);
      const decay = Math.exp(-((t < 1.25 ? 0.7 : 2.35) + 4 * (1 - fx.force)) * h);
      s.r *= decay;
      s.p = (s.p + 3.8 * fx.force * Math.sin(t * 7) * h) * decay;
      s.yaw *= decay;
      integrate(s, h);
    }
  }
  fx.age += elapsed;
  return elapsed >= remaining;
}
