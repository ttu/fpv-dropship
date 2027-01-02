import { resolveContact } from './contact.mjs';
import { radius } from './scale.mjs';

// Half the width and height of the opening, the cut of its corners and the depth of the frame.
export const gateW = 3.35,
  gateH = 2.53,
  cut = 0.46,
  depth = 0.68;
const place = ([x, y, z, heading, dive = false], id) => {
  const angle = heading * (Math.PI / 180),
    s = Math.sin(angle),
    c = Math.cos(angle),
    ahead = [s, 0, c];
  return {
    x,
    y,
    z,
    s,
    c,
    angle,
    id,
    dive,
    ahead,
    // The way through the gate, and the way to the top edge of its frame.
    normal: dive ? [0, -1, 0] : ahead,
    up: dive ? ahead : [0, 1, 0],
    // The top of the legs, from the center of the gate.
    legTop: dive ? -depth : -gateH,
  };
};
/**
 * The gates of a flight with laps. Each row is x, y, z in layout units, the heading in degrees, and
 * true for a dive gate. Drawing and collision use the same axes of a gate.
 */
export const placeGates = (rows) => rows.map(place);

// Where the drone is at a gate, or null if it is not at the frame or the opening.
// `across` and `height` start at the center. `distance` is the way after the front of the frame,
// and `opening` is the distance outside the opening, which is negative inside it.
function atGate(gate, body, from) {
  const k = body.scale,
    r = radius(body),
    x = body.x / k - gate.x,
    z = body.z / k - gate.z,
    y = body.y / k - gate.y;
  if (Math.abs(x) > 5 || Math.abs(z) > 5) return null;
  const across = x * gate.c - z * gate.s,
    u = Math.abs(across),
    leg = y < gate.legTop && Math.abs(u - gateW - 0.16) < 0.15 + r;
  // The legs of a dive gate are upright below its flat frame.
  const [nx, ny, nz] = leg ? gate.ahead : gate.normal,
    distance = x * nx + z * nz + y * ny,
    before = (from.x / k - gate.x) * nx + (from.z / k - gate.z) * nz + (from.y / k - gate.y) * ny;
  if (Math.min(distance, before) > depth + r || Math.max(distance, before) < -r) return null;
  const [upX, upY, upZ] = gate.up,
    height = x * upX + z * upZ + y * upY,
    v = Math.abs(height);
  const opening = Math.max(u - gateW, v - gateH, (u + v - (gateW + gateH - cut)) * 0.707107);
  return { across, height, leg, distance, before, opening };
}
function sideFace({ c, s, up }, horizontal, vertical, distance) {
  const [upX, upY, upZ] = up;
  return [
    c * horizontal + upX * vertical,
    upY * vertical,
    upZ * vertical - s * horizontal,
    distance,
  ];
}
function legFace(gate, { across }, r) {
  const beside = Math.abs(across) - gateW - 0.16;
  return sideFace(gate, Math.sign(across) * Math.sign(beside || 1), 0, 0.15 + r - Math.abs(beside));
}
// The part of the contact normal along one axis: a full side, the other side or the cut corner.
function share(own, other) {
  if (own) return 1;
  return other ? 0 : Math.SQRT1_2;
}
function frameFace(gate, { across, height, opening }, r) {
  const beside = opening === Math.abs(across) - gateW,
    above = opening === Math.abs(height) - gateH,
    inner = opening < 0.2,
    sign = inner ? -1 : 1;
  return sideFace(
    gate,
    Math.sign(across) * share(beside, above) * sign,
    Math.sign(height) * share(above, beside) * sign,
    inner ? opening + r + 0.005 : 0.4 + r - opening,
  );
}
// Choose the nearer face of the frame or its bevel in gate coordinates.
function strikeFace(gate, at, r) {
  const [nx, ny, nz] = at.leg ? gate.ahead : gate.normal,
    { distance } = at;
  const front =
    distance < depth / 2 ? [-nx, -ny, -nz, distance + r] : [nx, ny, nz, depth + r - distance];
  const side = (at.leg ? legFace : frameFace)(gate, at, r);
  return side[3] < front[3] ? side : front;
}
function countGate(body, gate, count) {
  if (gate.id === 0) {
    if (body.started) body.lap = body.time - body.last;
    body.started = true;
    body.last = body.time;
  }
  body.next = (body.next + 1) % count;
}
/** Counts the gates and resolves a strike. `from` is the position before the step, in metres. */
export function flyGates(body, track, from) {
  const r = radius(body);
  for (const gate of track) {
    const at = atGate(gate, body, from);
    if (!at) continue;
    const { leg, opening, before, distance } = at;
    if (leg || (opening >= -r - 0.005 && opening < 0.4 + r)) {
      const face = strikeFace(gate, at, r);
      face[3] *= body.scale;
      resolveContact(body, 'Gate strike', face);
      return;
    }
    const passed = before < 0 && distance >= 0 && opening < -r - 0.005;
    if (passed && gate.id === body.next) countGate(body, gate, track.length);
  }
}
