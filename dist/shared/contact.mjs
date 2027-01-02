// Contact normals point out of the obstacle. Physics uses metres and seconds,
// including the speed of a moving surface along its normal.
export function newContactState() {
  return {
    hull: 100,
    reason: '',
    speed: 0,
    loss: 0,
    flash: 0,
    cooldown: 0,
    peak: 0,
    count: 0,
    goAround: false,
    surface: 0,
  };
}
export function tickContact(s, dt) {
  const b = s.bump;
  b.flash = Math.max(0, b.flash - dt);
  b.cooldown = Math.max(0, b.cooldown - dt);
  if (!b.cooldown) b.peak = 0;
  // A drone that falls off the landing tower also leaves the surface.
  if (Math.abs(s.y - b.surface) > 1) b.goAround = false;
}

// The radar and the actual contact use the same damage curve.
export function impactSeverity(speed) {
  if (speed < 12) return 0;
  return speed >= 65 ? 100 : Math.round(5 + 80 * ((speed - 12) / 53) ** 1.6);
}

// Use the existing defence hull on armed courses. A grazing pass can be
// fast on the speedometer but carry very little energy into the wall.
export function resolveContact(s, reason, [nx, ny, nz, depth, surface = 0]) {
  const b = s.bump,
    health = s.defence ?? b;
  const closing = Math.max(0, surface - nx * s.vx - ny * s.vy - nz * s.vz);
  const speed = closing * 3.6;
  const severity = impactSeverity(speed);
  // A corner can touch several faces on consecutive ticks. Charge only
  // the strongest part of that impact, but always resolve penetration.
  const loss = Math.max(0, severity - b.peak);
  if (loss || !b.cooldown) {
    b.count++;
    b.reason = reason;
    b.speed = speed;
    b.loss = loss;
    b.flash = loss ? 1.05 : 0;
    b.cooldown = 0.65;
    b.peak = severity;
    health.hull = Math.max(0, health.hull - loss);
  }
  if (!health.hull) {
    s.crash = reason;
    return;
  }
  const push = Math.max(0, depth) + 0.001;
  s.x += nx * push;
  s.y += ny * push;
  s.z += nz * push;
  // Preserve tangential motion and the pilot's attitude. Gentle contacts
  // settle without repeated bouncing. Harder hits rebound a little.
  const impulse = closing + Math.min(3, Math.max(0, closing - 2) * 0.22);
  s.vx += nx * impulse;
  s.vy += ny * impulse;
  s.vz += nz * impulse;
}

// True if an aircraft with the radius r touches the solid. Each step tests many solids. Most of
// them are far away in z, so test z first. Do not destructure, because that reads all six values.
export const touches = (p, r, solid) =>
  p.z + r >= solid.z0 &&
  p.z - r <= solid.z1 &&
  p.x + r >= solid.x0 &&
  p.x - r <= solid.x1 &&
  p.y + r >= solid.base &&
  p.y - r <= solid.height;
// A solid on the ground has no lower face. A drone cannot be pushed out through the ground.
export const withFoundation = (solid) => ({ ...solid, base: solid.base || -Infinity });
// The closest exposed face of a solid expanded by the aircraft radius r. The position and the
// solid are in layout units, and k converts the depth to metres.
export function boxFace(p, k, r, { x0, x1, base, height, z0, z1 }) {
  const distances = [p.x - x0, x1 - p.x, p.y - base, height - p.y, p.z - z0, z1 - p.z];
  const d = Math.min(...distances),
    i = distances.indexOf(d);
  const face = [0, 0, 0, (d + r) * k];
  face[i >> 1] = i % 2 ? 1 : -1;
  return face;
}

// The distance from the point p to the straight line that starts at a and ends at b.
export function segmentDistance({ x, y, z }, a, b) {
  const dx = b[0] - a[0],
    dy = b[1] - a[1],
    dz = b[2] - a[2],
    along = (x - a[0]) * dx + (y - a[1]) * dy + (z - a[2]) * dz,
    t = Math.max(0, Math.min(1, along / (dx * dx + dy * dy + dz * dz))),
    ox = x - a[0] - t * dx,
    oy = y - a[1] - t * dy,
    oz = z - a[2] - t * dz;
  return Math.sqrt(ox * ox + oy * oy + oz * oz);
}
/** The first solid in the list that an aircraft with the radius r touches, or undefined. */
export function firstTouched(solids, p, r) {
  for (const solid of solids) if (touches(p, r, solid)) return solid;
}
