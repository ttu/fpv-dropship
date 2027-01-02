import { boxFace, resolveContact, touches, withFoundation } from '../../shared/contact.mjs';
import { clamp } from '../../shared/numbers.mjs';
import { layoutPoint, radius } from '../../shared/scale.mjs';
import { harborGround } from './ground.mjs';
import { cableRadius, harborStart } from './place.mjs';
import { harborSolids } from './solids.mjs';

// Look up solids by square, so a simulation step tests only the near ones.
const cell = 48,
  reach = 1,
  squares = new Map(),
  none = [];
const squareKey = (i, j) => i * 4096 + j;
function addToSquares(b) {
  for (let i = Math.floor((b.x0 - reach) / cell); i <= Math.floor((b.x1 + reach) / cell); i++)
    for (let j = Math.floor((b.z0 - reach) / cell); j <= Math.floor((b.z1 + reach) / cell); j++) {
      const key = squareKey(i, j);
      if (!squares.has(key)) squares.set(key, []);
      squares.get(key).push(b);
    }
}
harborSolids.forEach(addToSquares);

const reasons = {
  tower: 'Building strike',
  house: 'Building strike',
  light: 'Building strike',
  lamp: 'Building strike',
  deck: 'Bridge strike',
  truss: 'Bridge strike',
  beam: 'Bridge strike',
  rail: 'Bridge strike',
  block: 'Pillar strike',
  pier: 'Pillar strike',
  pylon: 'Pillar strike',
  cables: 'Cable strike',
  train: 'Train strike',
  crane: 'Crane strike',
  hull: 'Ship strike',
  cargo: 'Cargo strike',
};
// The nearest cable that the drone touches, as a contact face.
function cableFace(s, k, r, cables) {
  let face = null;
  for (const [a, b] of cables) {
    const dx = b[0] - a[0],
      dy = b[1] - a[1];
    const t = clamp(((s.x - a[0]) * dx + (s.y - a[1]) * dy) / (dx * dx + dy * dy));
    const x = s.x - a[0] - t * dx,
      y = s.y - a[1] - t * dy,
      z = s.z - a[2],
      distance = Math.hypot(x, y, z),
      depth = (r + cableRadius - distance) * k;
    if (depth > 0 && distance > 0 && (!face || depth > face[3]))
      face = [x / distance, y / distance, z / distance, depth];
  }
  return face;
}
export function harborObstacle(body) {
  const s = layoutPoint(body),
    k = body.scale ?? 1,
    r = radius(body);
  let hit = null;
  for (const b of squares.get(squareKey(Math.floor(s.x / cell), Math.floor(s.z / cell))) ?? none) {
    if (!touches(s, r, b)) continue;
    const face = b.cables ? cableFace(s, k, r, b.cables) : boxFace(s, k, r, withFoundation(b));
    if (face && (!hit || face[3] < hit.face[3])) hit = { reason: reasons[b.kind], face };
  }
  return hit;
}

export const rules = {
  start: () => harborStart,
  ground: harborGround,
  check(s) {
    const hit = harborObstacle(s);
    if (hit) resolveContact(s, hit.reason, hit.face);
  },
};
