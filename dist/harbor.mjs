import { boxFace, segmentDistance } from './contact.mjs';
import { layoutPoint, radius } from './scale.mjs';
// One fixed place in layout units: x goes east and z goes north. Drawing and
// collision read the same solids and hills. The water and the land are both at height 0.
// The start is in an avenue between towers. It leads north, straight to the water.
export const harborStart = { x: 0, z: -430 };
export const railX = 240;
export const cableRadius = 0.4;
// Water polygons are convex. The drawing code tests points against them.
export const waters = [
  [
    [-130, -290],
    [250, -290],
    [300, -240],
    [300, 250],
    [250, 300],
    [-130, 300],
    [-180, 250],
    [-180, -240],
  ],
];
// Each road: x0, x1, z0, z1. The lanes follow the longer side.
export const roads = [
  [-14, 14, -520, -290],
  [-200, 600, -368, -332],
  [-200, 600, 322, 358],
  [348, 384, -332, 322],
  [-226, -190, -332, 322],
];
// The island for the lighthouse, inside the water.
export const island = [
  [-126, 18],
  [-112, 4],
  [-88, 4],
  [-74, 18],
  [-74, 42],
  [-88, 56],
  [-112, 56],
  [-126, 42],
];

// The canyon runs from south to north through the hills in the west. The hills
// use the terrain mesh, so its squares set the detail of the canyon walls.
const square = 16,
  canyonHalf = 26;
export const canyonCenter = (z) => -400 + 26 * Math.sin(z / 75);
// Each bridge lies on one row of squares. The rims below it have its height.
export const canyonBridges = [
  { row: -12, base: 46 },
  { row: 0, base: 60 },
  { row: 11, base: 40 },
].map(({ row, base }) => ({ z0: row * square, z1: (row + 1) * square, base }));
const middle = ({ z0, z1 }) => canyonCenter((z0 + z1) / 2);
const ramp = (from, to, v) => {
  const t = Math.max(0, Math.min(1, (v - from) / (to - from)));
  return t * t * (3 - 2 * t);
};
// The height at a corner of the terrain mesh.
export function hillHeight(x, z) {
  if (x > -240) return 0;
  const bridge = canyonBridges.find(({ z0, z1 }) => z === z0 || z === z1),
    offset = x - (bridge ? middle(bridge) : canyonCenter(z)),
    d = Math.abs(offset);
  if (d <= canyonHalf) return 0;
  // The rim stays level as far as the bridge reaches.
  if (bridge && d <= canyonHalf + 2 * square) return bridge.base;
  const rough = Math.sin(x * 1.9 + z * 0.7) + Math.sin(x * 0.43 - z * 1.37);
  const ridge = offset < 0 ? 42 * ramp(40, 120, d) : 0;
  const height =
    (54 + 9 * Math.sin(z / 53) + 6 * rough + ridge) *
    (0.72 + 0.28 * ramp(canyonHalf, canyonHalf + 24, d)) *
    ramp(-240, -330, x) *
    ramp(-616, -540, x) *
    ramp(352, 250, Math.abs(z));
  return height < 0.5 ? 0 : height;
}
function build() {
  const solids = [];
  function box(kind, x0, x1, z0, z1, base, height, id = solids.length) {
    solids.push({ kind, x0, x1, z0, z1, base, height, id });
  }
  // Extends a pattern along x or z without a remainder at the end.
  function pieces(from, to, length, add) {
    for (let a = from; a < to; a += length) add(a, Math.min(to, a + length));
  }

  // The cable bridge: its stays meet the deck every 20 units.
  const tall = { z: -110, base: 40, top: 43 };
  box('block', -196, -176, tall.z - 13, tall.z + 13, 0, 54);
  pieces(-176, 600, 48, (a, b) =>
    box('deck', a, b, tall.z - 9, tall.z + 9, tall.base, tall.top, 0),
  );
  for (const x of [330, 402, 474, 546])
    box('pier', x - 3, x + 3, tall.z - 6, tall.z + 6, 0, tall.base);
  for (const x of [-60, 140]) {
    for (const side of [-1, 1]) {
      const z = tall.z + side * 12.5;
      box('pylon', x - 2.5, x + 2.5, z - 2.5, z + 2.5, 0, 122);
      for (const way of [-1, 1]) {
        const reach = way * (x < 0 ? 1 : -1) > 0 ? 5 : 4,
          plane = tall.z + side * 9.6;
        const cables = [];
        for (let i = 1; i <= reach; i++)
          cables.push([
            [x + way * 2.5, 76 + 8 * i, plane],
            [x + way * (2.5 + 19 * i), tall.top, plane],
          ]);
        const end = x + way * (2.5 + 19 * reach);
        solids.push({
          kind: 'cables',
          cables,
          x0: Math.min(x + way * 2.5, end),
          x1: Math.max(x + way * 2.5, end),
          z0: plane - cableRadius,
          z1: plane + cableRadius,
          base: tall.top,
          height: 76 + 8 * reach + cableRadius,
          id: solids.length,
        });
      }
    }
    box('beam', x - 2.5, x + 2.5, tall.z - 10, tall.z + 10, 36, tall.base);
    box('beam', x - 2, x + 2, tall.z - 10, tall.z + 10, 100, 105);
  }

  // The double bridge: two decks with open air between them.
  const double = { z: 170, low: 32, high: 54 };
  box('block', -196, -176, double.z - 11, double.z + 11, 0, 64);
  pieces(-176, 600, 48, (a, b) => {
    box('truss', a, b, double.z - 7, double.z + 7, double.low, double.low + 4, 1);
    box('truss', a, b, double.z - 7, double.z + 7, double.high, double.high + 4, 1);
  });
  for (const x of [-128, -44, 44, 128, 212, 330, 402, 474, 546])
    for (const side of [-1, 1]) {
      const z = double.z + side * 4.5;
      box('pier', x - 2.5, x + 2.5, z - 2.5, z + 2.5, 0, double.low);
      box('pier', x - 2, x + 2, z - 2, z + 2, double.low + 4, double.high);
    }

  // The bridges from rim to rim over the canyon.
  for (const bridge of canyonBridges) {
    const { z0, z1, base } = bridge,
      center = middle(bridge),
      west = Math.ceil((center - canyonHalf) / square - 1) * square,
      east = Math.floor((center + canyonHalf) / square + 1) * square;
    box('truss', west - square, east + square, z0 + 3, z1 - 3, base, base + 4);
  }

  // The raised track, with a train that stands still on it.
  pieces(-600, 600, 40, (a, b) => {
    box('rail', railX - 4, railX + 4, a, b, 17, 20, 0);
    box('pier', railX - 2, railX + 2, a + 18, a + 22, 0, 17);
  });
  for (let i = 0; i < 6; i++)
    box('train', railX - 2.6, railX + 2.6, -44 + i * 24, -21.5 + i * 24, 20.4, 26, i);

  // A cargo ship at the east quay, below the cranes.
  box('hull', 264, 290, -70, 62, 0, 10);
  box('house', 267, 287, 40, 56, 10, 28);
  box('beam', 274, 280, 45, 51, 28, 35);
  for (const [i, z] of [-64, -44, -24, -4, 16].entries()) {
    box('cargo', 266.5, 276.5, z, z + 15, 10, 15 + 5 * (i % 3), i);
    box('cargo', 277.5, 287.5, z, z + 15, 10, 20 + 5 * ((i + 1) % 2), i + 1);
  }
  for (const z of [-50, -6, 38]) {
    for (const x of [304, 326])
      for (const side of [-1, 1])
        box('crane', x - 1.5, x + 1.5, z + side * 8 - 1.5, z + side * 8 + 1.5, 0, 44);
    box('crane', 254, 344, z - 2, z + 2, 48, 52);
    for (const x of [304, 326]) box('crane', x - 1.5, x + 1.5, z - 9.5, z + 9.5, 44, 48);
    box('crane', 302, 306, z - 2, z + 2, 52, 70);
  }
  for (const [i, z] of [-215, -190, -165, 90, 115, 205, 230].entries()) {
    box('cargo', 306, 318, z, z + 18, 0, 5 + 5 * (i % 3), i);
    box('cargo', 322, 334, z, z + 18, 0, 10 + 5 * (i % 2), i + 2);
  }

  // The lighthouse.
  box('house', -112, -88, 18, 42, 0, 8);
  box('light', -105, -95, 25, 35, 8, 40);
  box('light', -103, -97, 27, 33, 40, 58);
  box('lamp', -102, -98, 28, 32, 58, 64);

  // Groups of towers. Each entry: west and south corner, width, depth, height
  // and the height of a wider base, or 0.
  for (const [x, z, w, d, height, podium] of [
    // East shore, north of the cable bridge.
    [400, -70, 40, 34, 128, 14],
    [464, -76, 34, 46, 92, 0],
    [404, -8, 34, 40, 78, 0],
    [466, -4, 44, 34, 154, 18],
    [402, 62, 44, 34, 108, 0],
    [470, 58, 36, 44, 70, 0],
    [410, 118, 32, 26, 60, 0],
    // East shore, south of the cable bridge.
    [404, -184, 38, 38, 74, 0],
    [466, -190, 42, 46, 116, 16],
    [402, -248, 46, 36, 142, 0],
    [474, -262, 34, 40, 84, 0],
    [410, -312, 34, 34, 66, 0],
    // East shore, north of the double bridge.
    [402, 200, 42, 34, 96, 12],
    [468, 206, 38, 42, 134, 0],
    [408, 262, 34, 32, 72, 0],
    // North shore.
    [-196, 384, 38, 38, 84, 0],
    [-140, 390, 44, 34, 122, 14],
    [-74, 382, 34, 46, 96, 0],
    [-168, 448, 40, 38, 146, 0],
    [-96, 452, 46, 34, 74, 0],
    [40, 384, 38, 36, 112, 12],
    [98, 392, 44, 40, 156, 0],
    [160, 382, 36, 44, 88, 0],
    [58, 452, 44, 40, 82, 0],
    [128, 458, 38, 36, 128, 16],
    [286, 386, 40, 36, 104, 0],
    [350, 382, 34, 44, 140, 0],
    [408, 390, 46, 36, 80, 0],
    [310, 450, 44, 38, 78, 0],
    [380, 456, 38, 40, 118, 14],
    [480, 380, 40, 44, 98, 0],
    // South shore. The first eight stand along the avenue of the start.
    [-64, -484, 40, 42, 88, 0],
    [24, -484, 40, 42, 104, 0],
    [-66, -424, 42, 44, 124, 0],
    [24, -424, 42, 44, 148, 0],
    [-74, -326, 38, 30, 96, 0],
    [36, -326, 38, 30, 112, 0],
    [-126, -326, 36, 28, 70, 0],
    [90, -326, 40, 28, 84, 0],
    [-190, -430, 42, 36, 94, 0],
    [-126, -438, 36, 42, 134, 14],
    [-150, -504, 44, 38, 110, 0],
    [106, -440, 36, 46, 82, 0],
    [160, -426, 42, 34, 148, 0],
    [76, -508, 44, 40, 96, 0],
    [290, -432, 38, 40, 88, 0],
    [348, -440, 46, 36, 130, 16],
    [424, -428, 36, 42, 76, 0],
    [320, -506, 40, 38, 106, 0],
    [484, -444, 42, 40, 112, 0],
  ]) {
    const id = Math.abs(x * 7 + z * 3) % 97;
    if (podium) box('tower', x - 6, x + w + 6, z - 6, z + d + 6, 0, podium, id + 1);
    box('tower', x, x + w, z, z + d, podium, height, id);
  }
  return solids;
}
export const harborSolids = build();

// Look up solids by square, so a simulation step tests only the near ones.
const cell = 48,
  reach = 1,
  squares = new Map(),
  none = [];
const squareKey = (i, j) => i * 4096 + j;
for (const b of harborSolids)
  for (let i = Math.floor((b.x0 - reach) / cell); i <= Math.floor((b.x1 + reach) / cell); i++)
    for (let j = Math.floor((b.z0 - reach) / cell); j <= Math.floor((b.z1 + reach) / cell); j++) {
      const key = squareKey(i, j);
      if (!squares.has(key)) squares.set(key, []);
      squares.get(key).push(b);
    }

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
    const t = Math.max(
      0,
      Math.min(1, ((s.x - a[0]) * dx + (s.y - a[1]) * dy) / (dx * dx + dy * dy)),
    );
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
    if (
      s.x + r < b.x0 ||
      s.x - r > b.x1 ||
      s.z + r < b.z0 ||
      s.z - r > b.z1 ||
      s.y + r < b.base ||
      s.y - r > b.height
    )
      continue;
    const face = b.cables
      ? cableFace(s, k, r, b.cables)
      : boxFace(s, k, r, b.x0, b.x1, b.base || -Infinity, b.height, b.z0, b.z1);
    if (face && (!hit || face[3] < hit.face[3])) hit = { reason: reasons[b.kind], face };
  }
  return hit;
}
function solidDistance(x, y, z, b) {
  if (b.cables) {
    let nearest = Infinity;
    for (const [from, to] of b.cables)
      nearest = Math.min(nearest, segmentDistance(x, y, z, from, to));
    return Math.max(0, nearest - cableRadius);
  }
  const dx = Math.max(b.x0 - x, 0, x - b.x1),
    dy = Math.max(b.base - y, 0, y - b.height),
    dz = Math.max(b.z0 - z, 0, z - b.z1);
  return Math.sqrt(dx * dx + dy * dy + dz * dz);
}
// The distance to the nearest solid in layout units, or `limit` if no solid is nearer.
export function harborDistance(x, y, z, limit) {
  let nearest = limit;
  const endI = Math.floor((x + limit) / cell),
    endJ = Math.floor((z + limit) / cell);
  for (let i = Math.floor((x - limit) / cell); i <= endI; i++)
    for (let j = Math.floor((z - limit) / cell); j <= endJ; j++)
      for (const b of squares.get(squareKey(i, j)) ?? none)
        nearest = Math.min(nearest, solidDistance(x, y, z, b));
  return nearest;
}
