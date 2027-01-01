import { integrate, clamp } from './flight.mjs';
import { navigation } from './navigation.mjs';
import { landingFloor } from './missions.mjs';
import { groundHeight } from './terrain.mjs';

const misses = new Set([
  'Courier escaped',
  'Time expired',
  'Missed exit',
  'Missed approach',
  'Outside flight area',
]);

// The recorded flight ends at collision. A separate airframe carries its
// inertia into the wreck so bouncing through a goal cannot count as a win.
export function beginImpact(s, course, reduced = false) {
  if (!s.crash || misses.has(s.crash)) return null;
  if (s.crash === 'Off pad' && s.vy >= -2.5 && Math.hypot(s.vx, s.vz) <= 4 && s.up[1] > 0.906)
    return null;
  const body = { ...s, q: s.q.slice(), motor: 0, input: { thr: 0, roll: 0, pitch: 0, yaw: 0 } };
  const space = course === 'carrier';
  const ground = space
    ? () => -Infinity
    : (x, z) =>
        Math.max(groundHeight(s, course, x, z), landingFloor({ ...body, x, z }, course)) + 0.14;
  // Use actual impact speed consistently across courses.
  // A destroyed hull still tumbles from the blast even when hovering.
  const force = s.crash === 'Hull destroyed' ? 1 : clamp(navigation(s, course).kmh / 320);
  const side =
    Math.sign(ground(s.x + 0.3, s.z) - ground(s.x - 0.3, s.z)) ||
    Math.sign(s.vx) ||
    ((s.defence?.hits || 0) % 2 ? -1 : 1);
  const impact = {
    body,
    ground,
    age: 0,
    side,
    reduced,
    force,
    duration: reduced ? 0.75 : 0.9 + 1.3 * force,
  };
  if (reduced) return impact;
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

// Fixed spokes keep each pulse continuous across dropped video frames.
const rays = Array.from({ length: 32 }, (_, i) => {
  const a = i * 2.39996;
  return {
    x: Math.cos(a),
    y: Math.sin(a),
    reach: 0.65 + 0.35 * Math.sin(13 * i + 0.8),
    length: 0.12 + 0.26 * Math.cos(i * 3.4) ** 2,
  };
});
export function vectorBurst(c, x, y, size, phase, angle = 0, opacity = 1) {
  if (phase < 0 || phase >= 1 || opacity <= 0) return;
  const spread = 1 - (1 - phase) ** 3,
    r = size * (0.1 + 0.9 * spread);
  c.save();
  c.translate(x, y);
  c.rotate(angle);
  c.lineJoin = 'miter';
  c.lineCap = 'butt';
  const width = clamp(size * 0.009, 1.8, 4);
  c.beginPath();
  for (const v of rays) {
    const tip = r * v.reach,
      tail = tip * (1 - v.length * (1 - phase));
    c.moveTo(v.x * tail, v.y * tail);
    c.lineTo(v.x * tip, v.y * tip);
  }
  // Broken octagonal shock front around a hollow centre.
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4,
      b = a + Math.PI / 4,
      ring = r * 0.48;
    const ax = Math.cos(a) * ring,
      ay = Math.sin(a) * ring;
    const dx = Math.cos(b) * ring - ax,
      dy = Math.sin(b) * ring - ay;
    c.moveTo(ax + 0.09 * dx, ay + 0.09 * dy);
    c.lineTo(ax + 0.91 * dx, ay + 0.91 * dy);
  }
  c.globalAlpha = opacity * clamp((1 - phase) * 1.6);
  c.strokeStyle = '#ff001d50';
  c.lineWidth = width * 3;
  c.stroke();
  c.strokeStyle = '#ff2034';
  c.lineWidth = width;
  c.stroke();
  c.restore();
}
export function drawImpact(c, w, h, fx) {
  const { age, side, reduced, duration } = fx,
    unit = Math.min(w, h);
  if (reduced) {
    vectorBurst(c, w * 0.5, h * 0.55, unit * 0.38, 0.32, 0, clamp(1 - age / duration));
    return;
  }
  if (fx.force < 0.4) {
    vectorBurst(c, w * 0.5, h * 0.56, unit * (0.26 + fx.force * 0.6), age / 0.85);
    return;
  }
  const phase = (age * 2.2) / duration;
  vectorBurst(c, w * (0.5 + side * 0.09), h * 0.56, unit * 0.56, phase / 0.9);
  vectorBurst(c, w * (0.5 - side * 0.28), h * 0.68, unit * 0.39, (phase - 0.55) / 0.85, 0.32);
  vectorBurst(c, w * (0.5 + side * 0.26), h * 0.34, unit * 0.43, (phase - 1.18) / 0.94, -0.21);
}
