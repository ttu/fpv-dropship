// The solid parts of a crossing ship. Each row is kind, bow, stern, base, height and
// half the width, in units of the class. Like in the big ships, z goes from the bow to
// the stern and no two parts overlap. The bow, engine, keel and tower set the safe gaps.
export const shipLength = 55;
export const keel = -9;
export const bridge = 11;
export const halfBeam = 5.5;
const crossingParts = [
  ['hull', 0, 8, -4, 5, halfBeam],
  ['plate', 8, 47, -5, 6, 6.5],
  ['hull', 20, 42, keel, -5, halfBeam],
  ['tower', 27, 37, 6, bridge, halfBeam],
  ['engine', 47, shipLength, -6, 6.5, halfBeam],
];
export const classes = [
  { length: 4, height: 3, beam: 1.8 },
  { length: 4.8, height: 3.4, beam: 2 },
  { length: 3.6, height: 2.8, beam: 1.7 },
].map((size) => ({
  ...size,
  solids: crossingParts.map(([kind, bow, stern, base, height, half]) => ({
    kind,
    x0: -half * size.beam,
    x1: half * size.beam,
    base: base * size.height,
    height: height * size.height,
    z0: bow * size.length,
    z1: stern * size.length,
  })),
}));
// The solid parts of the Wayfarer, in layout units from the center of its hatch. Like in
// the other ships, z goes from the bow to the stern. The pilot comes from behind and
// sees the stern. All sterns are at 0, so one plane is enough for the collision.
const mirrored = [
  ['engine', 50, 81, 0, 22, 30],
  ['engine', 50, 81, -22, 0, 30],
  ['enemy', 81, 104, -8, 8, 40],
  ['enemy', 104, 171, -21, 21, 70],
];
export const flagship = [
  ['enemy', -50, 50, -20, 20, 90],
  ['enemy', -22, 22, 20, 33, 40],
  ['enemy', -36, 36, -33, -20, 60],
  ...mirrored,
  ...mirrored.map(([kind, x0, x1, ...rest]) => [kind, -x1, -x0, ...rest]),
].map(([kind, x0, x1, base, height, length]) => ({
  kind,
  x0,
  x1,
  base,
  height,
  z0: -length,
  z1: 0,
}));
// The position of a point in the frame of a crossing ship, which has its bow at 0.
// The big ships and the crossing ships then share the drawing and the collision.
export function aboard(ship, p) {
  return { x: p.z - ship.z, y: p.y - ship.y, z: ship.side * (p.x - ship.x) };
}
