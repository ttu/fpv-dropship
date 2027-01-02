import { layoutPoint } from './scale.mjs';

export const lockDelay = 1.35,
  shotLead = 0.34;
const cadence = [2.1, 1.8, 2.4],
  damage = 25;

/**
 * The state of the enemy defence at the start of a flight. Positions are in layout units.
 * `gates`: the windows that the pilot must cross. `exit`: the gate that ends the flight.
 * `ceiling`: the height where the enemy sees the drone. `intervalScale`: a longer time between shots.
 * `singleShot`: each missed gate costs one hit, and nothing else does.
 */
export const newDefence = ({
  gates = null,
  exit = null,
  ceiling,
  intervalScale = 1,
  singleShot = false,
}) => ({
  gates,
  exit,
  ceiling,
  intervalScale,
  singleShot,
  hull: 100,
  exposed: false,
  countdown: lockDelay,
  hits: 0,
  lastHit: -Infinity,
  next: 0,
  cleared: 0,
  missed: false,
  lastGate: -Infinity,
});

// Test the interpolated crossing, even if a fast ship crossed a whole plane
// between samples. These are guidance windows, not solid training hoops.
// `from` is the position before the step in metres, and k converts it to layout units.
function inside(g, s, from, k) {
  const ox = from.x / k,
    oy = from.y / k,
    oz = from.z / k,
    t = (g.z - oz) / (s.z - oz);
  return (
    Math.abs(ox + (s.x - ox) * t - g.x) <= g.halfWidth &&
    Math.abs(oy + (s.y - oy) * t - g.y) <= g.halfHeight
  );
}
function hit(s) {
  const d = s.defence;
  d.hits++;
  d.lastHit = s.time;
  d.hull = Math.max(0, d.hull - damage);
  if (!d.hull) s.crash = 'Hull destroyed';
}
function crossGates(s, pos, from, k) {
  const d = s.defence,
    { gates, singleShot } = d;
  while (d.next < gates.length && from.z / k < gates[d.next].z && pos.z >= gates[d.next].z) {
    const gate = gates[d.next++];
    d.missed = !inside(gate, pos, from, k);
    d.lastGate = s.time;
    if (!d.missed) d.cleared++;
    else if (singleShot) {
      hit(s);
      if (s.crash) return;
    }
  }
}
function shoot(s, height, dt) {
  const d = s.defence;
  d.exposed = height > d.ceiling && (!d.gates || d.missed);
  if (!d.exposed) {
    d.countdown = lockDelay;
    return;
  }
  d.countdown -= dt;
  if (d.countdown <= 1e-8) {
    d.countdown += cadence[d.hits % cadence.length] * d.intervalScale;
    hit(s);
  }
}
/** Call this after each step. `from` is the position before the step, in metres. */
export function updateDefence(s, from, dt) {
  const { gates, exit, singleShot } = s.defence,
    pos = layoutPoint(s),
    k = s.scale ?? 1;
  if (gates) crossGates(s, pos, from, k);
  if (singleShot) return;
  shoot(s, pos.y, dt);
  if (s.crash || !exit) return;
  if (from.z / k < exit.z && pos.z >= exit.z) {
    if (inside(exit, pos, from, k) && s.y > 0.14) s.complete = true;
    else s.crash = 'Missed exit';
  }
}
