import { clamp, ease, random } from '../../shared/numbers.mjs';

// Free flight ends 254 units before the edge of its mesh, so the edge is never in view.
export const freeRadius = 1360;
// Free flight has the same hills as its first version up to this distance from the start.
export const startHills = 300;
// The mountains of Free flight outside the hills around the start. Each shape is a list of summits:
// east and north of its middle, height and radius. A round summit has a 1 at the end.
const mountainShapes = [
  // a sharp peak with a shoulder
  [
    [0, 0, 158, 72],
    [46, 22, 84, 50],
  ],
  // twin summits with a saddle between them
  [
    [-40, -8, 122, 62],
    [40, 8, 106, 58],
  ],
  // a ridge with several tops
  [
    [-88, 6, 62, 46],
    [-36, -6, 98, 52],
    [20, 8, 80, 48],
    [74, -4, 112, 56],
  ],
  // a broad dome
  [[0, 0, 62, 98, 1]],
  // small foothills
  [
    [-52, -34, 24, 38],
    [6, -48, 34, 42],
    [50, 4, 22, 36],
    [-14, 26, 40, 44],
    [34, 58, 28, 38],
  ],
  // a massif with a main summit and lower ones around it
  [
    [0, 0, 134, 92],
    [-58, 30, 92, 54],
    [34, -56, 76, 52],
    [48, 46, 64, 48],
  ],
  // a horseshoe of summits around a bowl that is open on one side
  [
    [-66, -44, 70, 46],
    [-72, 14, 104, 50],
    [-26, 62, 126, 54],
    [36, 58, 88, 48],
    [74, 8, 58, 44],
  ],
];
const shapeDistance = 130;
// Winding valleys cut through the mountains in both directions.
// A pilot can fly around each group of mountains. The result is the part of the height to remove.
export function valleyDepth(x, z) {
  const across = Math.abs(Math.sin(x / 118 + 0.9 * Math.sin(z / 130))),
    along = Math.abs(Math.sin(z / 126 + 0.9 * Math.sin(x / 150) + 1)),
    cut = 1 - ease(clamp(2.8 * Math.min(across, along) - 0.25));
  return 0.92 * cut * clamp((Math.hypot(x, z) - startHills) / 60);
}
export function freeMountains() {
  const summits = [],
    count = Math.ceil(freeRadius / shapeDistance);
  for (let i = -count; i <= count; i++)
    for (let j = -count; j <= count; j++) {
      const x = (i + 0.5 * (random(i, j, 56) - 0.5)) * shapeDistance,
        z = (j + 0.5 * (random(i, j, 122) - 0.5)) * shapeDistance;
      if (Math.hypot(x, z) < startHills) continue;
      const shape = mountainShapes[Math.floor(random(i, j, 4) * mountainShapes.length)],
        turn = 2 * Math.PI * random(i, j, 91),
        size = 0.75 + 0.5 * random(i, j, 83);
      for (const [east, north, height, radius, round] of shape)
        summits.push([
          x + east * Math.cos(turn) - north * Math.sin(turn),
          z + east * Math.sin(turn) + north * Math.cos(turn),
          height * size,
          radius,
          radius,
          round,
        ]);
    }
  return summits;
}
