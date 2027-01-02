// The position of the amber pad of Landing practice, in layout units.
export const kestrel = { x: 8, y: 0.14, z: 81, vx: 0, vy: 0, vz: 0 };
// The places of Landing practice, one for each level. The scene and the collision model share them.
// Positions are in layout units from the center of the pad. Heights are above the ground.
const block = (reason, [x, z, w, d], [y0, y1], kind = 'building') => ({
  reason,
  x,
  z,
  w,
  d,
  y0,
  y1,
  kind,
});
// `height` is the height of the pad. `clear` is the height that the drone needs
// to cross the edge of the place, which is `half` from the center on each side.
const openPad = { height: 0, clear: 0, half: 0, blocks: [] };
const tower = {
  height: 16,
  clear: 16,
  half: 12,
  blocks: [
    block('Tower strike', [0, 0, 10, 10], [0, 14.5], 'shaft'),
    block('Tower strike', [0, 0, 24, 24], [14.5, 16], 'deck'),
  ],
};
// The glass wall lets the pilot see the pad from the start, but makes a low approach impossible.
const courtyard = {
  height: 0,
  clear: 8,
  half: 10,
  blocks: [
    block('Building strike', [0, 16, 20, 12], [0, 16]),
    block('Building strike', [-16, 2, 12, 24], [0, 22]),
    block('Building strike', [16, 2, 12, 24], [0, 30]),
    block('Glass wall strike', [0, -10.25, 20, 0.5], [0, 8], 'glass'),
  ],
};
export const landingSites = [openPad, tower, courtyard];
// Start points relative to the pad, in layout units. The height is above the ground.
// A phone on its side shows about 6 degrees below the horizon above the instruments,
// so the pad must not be far below.
export const drills = [
  { dx: 0, dz: -75, height: 7 },
  { dx: -12, dz: -90, height: 24 },
  { dx: 26, dz: -105, height: 9 },
];

// A place is dx and dz from the center of the pad, and y above the ground.
// The height of the surface below the drone. A drone just below the edge of the deck is beside it.
// The tolerance is larger than the distance that the fastest drone moves in one step.
const contactDepth = 0.3;
export function surfaceHeight({ height, half }, { dx, y, dz }) {
  const above = Math.abs(dx) <= half && Math.abs(dz) <= half && y > height - contactDepth;
  return above ? height : 0;
}
export const siteObstacle = ({ blocks }, { dx, y, dz }, r) =>
  blocks.find(
    (b) =>
      y > b.y0 - r &&
      y < b.y1 + r &&
      Math.abs(dx - b.x) < b.w / 2 + r &&
      Math.abs(dz - b.z) < b.d / 2 + r,
  );
// True if the tower or a wall is between the drone and a landing on the pad.
export const tooLow = ({ height, clear, half }, { dx, y, dz }) =>
  y < height - contactDepth || (y < clear && Math.max(Math.abs(dx), Math.abs(dz)) > half);
