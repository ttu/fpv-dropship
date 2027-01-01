import { peakScale, sectors, station } from './meridian.mjs';
// Mission 7 uses the outpost, the wind and the coordinates of mission 1, with its own mountains.
// `passWidth` is the width of each narrow pass at flying height.
export const narrowSectors = [
  { seconds: 130, radius: 32, passWidth: 26.7 },
  { seconds: 110, radius: 27, passWidth: 19.6 },
  { seconds: 95, radius: 23, passWidth: 14.2 },
];
// The missions that end at the outpost.
export const outpostSectors = { port: sectors, narrows: narrowSectors };
export const toOutpost = (course) => Object.hasOwn(outpostSectors, course);
// The narrow passes run north between steep cliffs. The second one is the short slot.
// The bounds and the centers are on the 16-unit grid of the terrain.
export const narrows = [
  { x: 64, z0: 224, z1: 288 },
  { x: 16, z0: 560, z1: 688 },
  { x: -64, z0: 976, z1: 1040 },
  { x: 96, z0: 1312, z1: 1376 },
];
// The open valleys between the passes, as chains of x, z and half width.
// The third one goes around the slot.
export const valleys = [
  [
    [0, 0, 60],
    [30, 150, 60],
    [64, 224, 12],
  ],
  [
    [64, 288, 12],
    [50, 380, 60],
    [16, 470, 62],
    [16, 560, 12],
  ],
  [
    [16, 470, 62],
    [-150, 545, 46],
    [-200, 670, 46],
    [-130, 800, 48],
    [-10, 860, 60],
  ],
  [
    [16, 688, 12],
    [-10, 860, 60],
    [-64, 976, 12],
  ],
  [
    [-64, 1040, 12],
    [-20, 1170, 60],
    [96, 1312, 12],
  ],
  [
    [96, 1376, 12],
    [40, 1470, 60],
    [-30, 1570, 60],
    [32, 1792, 90],
  ],
];
// Low ridges cross the valleys from side to side. The highest one is above
// the reach of the outpost, so no flight can stay at one height.
export const ridges = [
  { z: 384, height: 40 },
  { z: 1168, height: 62 },
  { z: 1584, height: 44 },
];
// The radio tower stands where the routes split. The wreck lies where they meet again.
// The boxes are relative to the landmark: x, y and z, each from and to. The base is in the ground.
export const landmarks = [
  {
    kind: 'tower',
    strike: 'Radio tower strike',
    x: -40,
    y: 5,
    z: 528,
    boxes: [
      [-2, 2, 0, 96, -2, 2],
      [4, 16, 0, 12, -5, 5],
    ],
  },
  {
    kind: 'wreck',
    strike: 'Wreck strike',
    x: 22,
    y: 9,
    z: 856,
    boxes: [
      [-18, 10, 0, 15, -6, 6],
      [14, 28, 0, 11, -2, 9],
      [-8, 2, 15, 34, -1, 1],
    ],
  },
];
// The marker shows the first pass, so that it does not lead into the mountains.
const firstPass = { x: narrows[0].x, y: 26, z: narrows[0].z0 };
export const waypoint = (s, course) =>
  course === 'narrows' && s.z < firstPass.z ? firstPass : station;
// The cliffs beside a narrow pass. Each one leans out from its foot,
// so that the pass has its nominal width at flying height.
export const cliffRun = 4,
  cliffFoot = (level) => narrowSectors[level - 1].passWidth / 2 - 1;
// The distance to the nearest valley, or a negative number inside one.
export function outsideValleys(x, z) {
  let nearest = Infinity;
  for (const chain of valleys)
    for (let i = 1; i < chain.length; i++) {
      const [ax, az, from] = chain[i - 1],
        [bx, bz, to] = chain[i],
        dx = bx - ax,
        dz = bz - az,
        t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)));
      nearest = Math.min(
        nearest,
        Math.hypot(x - ax - t * dx, z - az - t * dz) - from - t * (to - from),
      );
    }
  return nearest;
}
export const narrowSummits = [
  // x, z, elevation, east-west and north-south radii
  [-112, 16, 92, 86, 78],
  [112, -16, 108, 88, 102],
  [-160, 128, 117, 86, 99],
  [-80, 144, 92, 56, 57],
  [160, 112, 106, 82, 80],
  [-96, 224, 98, 60, 58],
  [128, 240, 120, 60, 60],
  [-176, 352, 114, 86, 105],
  [-32, 304, 92, 56, 57],
  [176, 336, 104, 75, 92],
  [-144, 432, 95, 76, 71],
  [128, 480, 127, 75, 77],
  [-80, 624, 120, 88, 102],
  [64, 608, 122, 54, 61],
  [192, 608, 98, 90, 110],
  [-64, 704, 133, 61, 65],
  [144, 720, 110, 59, 68],
  [-208, 864, 102, 84, 94],
  [96, 832, 106, 58, 66],
  [176, 816, 136, 82, 102],
  [-128, 944, 98, 68, 72],
  [80, 944, 123, 60, 61],
  [-208, 1056, 128, 92, 102],
  [0, 1024, 114, 55, 61],
  [128, 1072, 113, 80, 97],
  [-144, 1168, 108, 58, 64],
  [96, 1168, 126, 60, 61],
  [-192, 1296, 107, 91, 99],
  [-32, 1296, 139, 57, 62],
  [144, 1264, 117, 77, 96],
  [-96, 1408, 102, 64, 69],
  [144, 1424, 107, 62, 66],
  [-144, 1536, 145, 78, 105],
  [96, 1584, 113, 56, 63],
  [176, 1536, 115, 81, 104],
  [-128, 1664, 128, 68, 79],
  [144, 1664, 120, 63, 70],
  [-112, 1792, 103, 84, 98],
  [176, 1808, 129, 83, 98],
  [16, 1936, 122, 123, 97],
  [0, -144, 92, 122, 88],
].map(([x, z, h, rx, rz]) => [x, z, h * peakScale, rx, rz]);
