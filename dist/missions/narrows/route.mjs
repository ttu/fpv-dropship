import { station } from '../../shared/outpost.mjs';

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
// The marker shows the first pass, so that it does not lead into the mountains.
const firstPass = { x: narrows[0].x, y: 26, z: narrows[0].z0 };
export const waypoint = (s) => (s.z < firstPass.z ? firstPass : station);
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
