import { boxFace, firstTouched, resolveContact, withFoundation } from '../../shared/contact.mjs';
import { layoutPoint, radius } from '../../shared/scale.mjs';
import { chases } from './chases.mjs';
import { cityAt, courierAt } from './route.mjs';

const strikes = { bridge: 'Bridge strike', rail: 'Railway strike', pier: 'Pillar strike' };
function hitBuilding(s, p) {
  const r = radius(s),
    solid = firstTouched(cityAt(s.level).solids, p, r);
  if (!solid) return;
  const face = boxFace(p, s.scale, r, withFoundation(solid));
  resolveContact(s, strikes[solid.kind] ?? 'Building strike', face);
}
// The speed of the leader along the contact normal adds to the speed of the drone.
function hitLeader(s, p, dist, dt) {
  const c = courierAt(s.time, s.level),
    next = courierAt(s.time + dt, s.level);
  const [x, y, z] =
    dist > 1e-8 ? [(p.x - c.x) / dist, (p.y - c.y) / dist, (p.z - c.z) / dist] : [0, 0, -1];
  const speed = s.launchDelay
    ? 0
    : (s.scale * ((next.x - c.x) * x + (next.y - c.y) * y + (next.z - c.z) * z)) / dt;
  resolveContact(s, 'Leader strike', [x, y, z, (2 - dist) * s.scale, speed]);
}
function keepInRange(s, dist, dt) {
  const { range, grace, seconds } = chases[s.level - 1];
  s.lost = dist > range ? s.lost + dt : 0;
  if (s.lost >= grace - 1e-8) s.crash = 'Leader escaped';
  if (s.time >= seconds - 1e-8) {
    s.time = seconds;
    if (s.lost) s.crash = 'Leader escaped';
    else s.complete = true;
  }
}
function checkChase(s, dt) {
  const p = layoutPoint(s),
    leader = courierAt(s.time, s.level),
    dist = Math.hypot(p.x - leader.x, p.y - leader.y, p.z - leader.z);
  hitBuilding(s, p);
  if (!s.crash && dist < 2) hitLeader(s, p, dist, dt);
  if (!s.crash && !s.launchDelay) keepInRange(s, dist, dt);
}

// A flight from rest starts before the leader.
const headStart = { pad: 3, hover: 2 };
export const rules = {
  target: ({ time, level }) => courierAt(time, level),
  start: (level) => ({ pace: chases[level - 1].speed }),
  state: (level, mode) => ({ lost: 0, launchDelay: headStart[mode] ?? 0 }),
  check: (s, from, dt) => checkChase(s, dt),
  area: (level) => ({ front: cityAt(level).finish + 80 }),
  range: Math.hypot,
  endsQuietly: (s) => s.crash === 'Leader escaped',
};
