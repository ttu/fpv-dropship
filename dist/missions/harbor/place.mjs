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
