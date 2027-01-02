import { outsideArea } from '../../shared/bounds.mjs';
import { boxFace, resolveContact } from '../../shared/contact.mjs';
import { newDefence, updateDefence } from '../../shared/defence.mjs';
import { layoutPoint, radius, speedScale } from '../../shared/scale.mjs';
import { trainingGround } from '../../shared/training-ground.mjs';
import { runs, wayfarer } from './runs.mjs';
import { aboard, flagship } from './ships.mjs';
import { escortAt } from './traffic.mjs';

// Use the same whole km/h for the HUD and the impact threshold.
function closingSpeed(s) {
  return Math.floor(s.vz * speedScale + 1e-8);
}

export function boardingCue(s) {
  const run = runs[s.level - 1],
    target = wayfarer(s.time, s.level);
  const next = s.defence.next < run.gates.length ? s.defence.next : -1;
  const closing = closingSpeed(s);
  return { run, target, next, aim: run.gates[next] ?? target, closing };
}

function solidFace(solids, p, k, r) {
  for (const b of solids)
    if (
      p.x > b.x0 - r &&
      p.x < b.x1 + r &&
      p.y > b.base - r &&
      p.y < b.height + r &&
      p.z > b.z0 - r &&
      p.z < b.z1 + r
    )
      return boxFace(p, k, r, b);
  return null;
}
// The speed of the ship along the contact normal makes the difference between
// a light scrape and a ship that sweeps across the pilot.
function escortFace(ship, p, k, r) {
  const face = solidFace(ship.solids, aboard(ship, p), k, r);
  if (!face) return null;
  const [across, up, aft, depth] = face,
    nx = ship.side * aft;
  return [nx, up, across, depth, k * (nx * ship.vx + up * ship.vy)];
}
function cargoFace({ x, y, z, w, h, d }, p, k, r) {
  if (
    Math.abs(p.z - z) > d / 2 + r ||
    Math.abs(p.x - x) > w / 2 + r ||
    Math.abs(p.y - y) > h / 2 + r
  )
    return null;
  return boxFace(p, k, r, {
    x0: x - w / 2,
    x1: x + w / 2,
    base: y - h / 2,
    height: y + h / 2,
    z0: z - d / 2,
    z1: z + d / 2,
  });
}
function objectFace(b, s, pos, r) {
  if (b.type === 'cargo') return cargoFace(b, pos, s.scale, r);
  if (b.type === 'passage')
    return pos.z < b.z0 - r || pos.z > b.z1 + r ? null : solidFace(b.solids, pos, s.scale, r);
  // Most ticks are far from the ship. Skip them before the copy of the ship.
  return Math.abs(pos.z - b.z) > 16 ? null : escortFace(escortAt(b, s.time), pos, s.scale, r);
}
function strikeReason({ type, kind }) {
  if (type === 'escort') return 'Escort strike';
  if (type === 'cargo') return 'Cargo strike';
  return kind === 'wreck' ? 'Wreck strike' : 'Ship strike';
}
function hitsObject(s, pos) {
  const r = radius(s);
  for (const b of runs[s.level - 1].objects) {
    const face = objectFace(b, s, pos, r);
    if (!face) continue;
    resolveContact(s, strikeReason(b), face);
    return true;
  }
  return false;
}
// The drone crosses the plane of the stern.
function arrive(s, pos) {
  const run = runs[s.level - 1],
    p = wayfarer(s.time, s.level),
    dx = pos.x - p.x,
    dy = pos.y - p.y;
  const stern = [0, 0, -1, s.z - run.end * s.scale];
  if (Math.abs(dx) <= run.width && Math.abs(dy) <= run.height) {
    if (closingSpeed(s) < run.ram) resolveContact(s, 'Ram too slow', stern);
    else s.complete = true;
  } else if (solidFace(flagship, { x: dx, y: dy, z: 0 }, s.scale, radius(s)))
    resolveContact(s, 'Hull strike', stern);
  else s.crash = 'Missed approach';
}

// The shared FPV integrator has already moved the dropship this tick. `oldZ` is in metres.
export function checkConvoy(s, oldZ) {
  const { seconds, end } = runs[s.level - 1];
  if (seconds && s.time >= seconds - 1e-8) {
    s.time = seconds;
    s.crash = 'Time expired';
    return;
  }
  const pos = layoutPoint(s);
  if (hitsObject(s, pos)) return;
  if (oldZ < end * (s.scale ?? 1) && pos.z >= end) arrive(s, pos);
  else if (outsideArea(s)) s.crash = 'Outside flight area';
}

export const rules = {
  space: true,
  target: ({ time, level }) => wayfarer(time, level),
  starts: ['cruise', 'hover'],
  state: (level) => ({
    defence: newDefence({ gates: runs[level - 1].gates, singleShot: true }),
  }),
  // The convoy has no ground. Only the recordings need this one, so delete it together with them.
  ground: trainingGround,
  check(s, from, dt) {
    checkConvoy(s, from.z);
    if (!s.crash) updateDefence(s, from, dt);
  },
  // The Wayfarer ends the flight, so the area needs no limit there.
  area: () => ({ side: 125, bottom: -85, top: 85, back: -90, front: Infinity }),
  range: Math.hypot,
  altitude: (s, range) => range,
  endsQuietly: (s) => s.crash === 'Missed approach',
};
