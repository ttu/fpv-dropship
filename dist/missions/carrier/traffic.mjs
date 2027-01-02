import { radius, standardScale } from '../../shared/scale.mjs';
import { bridge, classes, halfBeam, keel, shipLength } from './ships.mjs';

// Sparse traffic by gate index. Empty stretches let the pilot line up
// before the next crossing. Hard adds a second ship behind each opening.
const traffic = [
  { 1: [23, 'right'], 4: [51, 'down'] },
  { 1: [23, 'left'], 2: [36, 'up'], 6: [64, 'right'] },
  { 1: [10.4, 'right'], 2: [19.3, 'left'], 4: [27.1, 'up'], 7: [41.2, 'down'], 9: [49.5, 'right'] },
];
export function gapTiming(g, time) {
  const p = g.patrol;
  if (!p) return null;
  if (time >= p.clear) return { open: true, seconds: Infinity };
  if (time < p.opens) return { open: false, seconds: p.opens - time };
  if (time < p.closes) return { open: true, seconds: p.closes - time };
  return { open: false, seconds: 0, missed: true };
}
export function escortAt(ship, time) {
  // Extrapolate in both directions. A frigate never parks or reverses
  // in the camera frustum, even if the pilot stops to watch it pass.
  const dt = time - ship.transit;
  return { ...ship, x: ship.x + ship.vx * dt, y: ship.y + ship.vy * dt };
}
// The drone is largest, in layout units, on the Standard scale.
const podRadius = radius({ scale: standardScale });
// The way of a ship that crosses a gate, and the length that must pass before the gate is clear.
// Vertical passages run between the keel of one ship and the bridge of the other.
function verticalWay(gate, { length, height }, lead, { sign, speed }) {
  const edge = lead ? sign : -sign,
    side = lead ? 1 : -1,
    reach = (edge > 0 ? -keel : bridge) * height + gate.halfHeight;
  return {
    side,
    x: gate.x - side * 32 * length,
    y: gate.y + edge * (reach + podRadius + 1),
    vx: 0,
    vy: sign * speed,
    span: (bridge - keel) * height + 2 * gate.halfHeight,
  };
}
// Horizontal passages run from the stern of one ship to the bow of the other.
function horizontalWay(gate, { length }, lead, { sign, speed }) {
  const edge = lead ? sign : -sign,
    side = -sign;
  return {
    side,
    x: gate.x - side * (lead ? shipLength : 0) * length + edge * (gate.halfWidth + podRadius + 1),
    y: gate.y + edge,
    vx: sign * speed,
    vy: 0,
    span: shipLength * length + 2 * gate.halfWidth,
  };
}
function crossingShip(gate, index, lead, crossing) {
  const size = classes[(index + (lead ? 0 : 1)) % classes.length],
    { patrol } = gate,
    way = crossing.vertical ? verticalWay : horizontalWay,
    { span, ...ship } = way(gate, size, lead, crossing);
  // Anchor the trailing edge at the opening and the next bow at
  // closing. Allow the pod to cross the entire beam at approach speed.
  const buffer = (halfBeam * size.beam + podRadius) / (crossing.hard ? 10 : 7) + 0.18;
  const transit = lead ? patrol.opens - buffer : patrol.closes + buffer;
  if (!lead) patrol.clear = transit + (span + 2 * podRadius + 2) / crossing.speed + buffer;
  return {
    type: 'escort',
    solids: size.solids,
    z: gate.z,
    lead,
    gate: index,
    patrol,
    transit,
    ...ship,
  };
}
function crossingSpeed(vertical, tier, index) {
  if (vertical) return [13, 16, 19][tier];
  // The first Hard crossing is only eight seconds from launch. Allow
  // the whole ship to enter from beyond the widest forward view.
  return tier === 2 && index === 1 ? 110 : [58, 60, 62][tier];
}
// Adds the time window of the gate, and returns the ships that cross there.
export function formation(gate, tier, index) {
  if (!traffic[tier][index]) return [];
  const [peak, direction] = traffic[tier][index],
    vertical = direction === 'up' || direction === 'down',
    sign = direction === 'up' || direction === 'right' ? 1 : -1,
    halfWindow = [7, 4.7, 1.8][tier],
    hard = tier === 2;
  gate.patrol = {
    peak,
    direction,
    clear: Infinity,
    opens: peak - halfWindow,
    closes: hard ? peak + halfWindow : Infinity,
  };
  const crossing = { vertical, sign, speed: crossingSpeed(vertical, tier, index), hard };
  return (hard ? [true, false] : [true]).map((lead) => crossingShip(gate, index, lead, crossing));
}
