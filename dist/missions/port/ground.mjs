import { mountainFloor, outpostPlan, raised } from '../../shared/outpost.mjs';

export const summits = raised([
  // x, z, elevation, east-west and north-south radii
  [-112, 16, 82, 86, 78],
  [112, -16, 108, 88, 102],
  [-160, 128, 117, 86, 99],
  [0, 128, 91, 56, 57],
  [160, 112, 106, 82, 80],
  [-96, 224, 98, 60, 58],
  [96, 240, 120, 60, 60],
  [-176, 352, 114, 86, 105],
  [0, 336, 86, 56, 57],
  [176, 336, 104, 75, 92],
  [-112, 464, 95, 76, 71],
  [128, 464, 127, 75, 77],
  // A broad saddle bends east, narrows, then winds west.
  [-144, 592, 120, 88, 102],
  [16, 592, 122, 54, 61],
  [192, 608, 98, 90, 110],
  [-64, 704, 133, 61, 65],
  [144, 720, 110, 59, 68],
  [-144, 816, 102, 84, 94],
  [16, 832, 106, 58, 66],
  [176, 816, 136, 82, 102],
  [-128, 944, 98, 68, 72],
  [80, 944, 123, 60, 61],
  [-208, 1056, 128, 92, 102],
  [-32, 1056, 114, 55, 61],
  [128, 1072, 113, 80, 97],
  [-144, 1168, 108, 58, 64],
  [64, 1184, 126, 60, 61],
  // The last two divides open into the station basin.
  [-192, 1296, 107, 91, 99],
  [-16, 1296, 139, 57, 62],
  [144, 1280, 117, 77, 96],
  [-96, 1408, 102, 64, 69],
  [112, 1408, 107, 62, 66],
  [-144, 1536, 145, 78, 105],
  [16, 1536, 113, 56, 63],
  [176, 1536, 115, 81, 104],
  [-80, 1664, 128, 68, 79],
  [144, 1664, 120, 63, 70],
  [-112, 1792, 103, 84, 98],
  [176, 1808, 129, 83, 98],
  [16, 1936, 122, 123, 97],
  [0, -144, 92, 122, 88],
]);
// A narrow gap splits the mountain at z 832 from south to north. It is an optional shortcut.
// The center and the bounds are on the 16-unit grid of the terrain.
export const shortcut = { x: 16, z0: 768, z1: 896 };
// Cuts the shortcut through its mountain. The crest moves onto the top of both cliffs,
// so that the two halves keep the height of the mountain.
function cutShortcut(heights, { spacing, extent, across, stride }) {
  const { x, z0, z1 } = shortcut;
  for (let z = z0; z <= z1; z += spacing) {
    const middle = (z / spacing + extent) * stride + across + x / spacing,
      crest = heights[middle];
    heights.fill(0, middle - 1, middle + 2);
    for (const top of [middle - 2, middle + 2]) heights[top] = Math.max(heights[top], crest);
  }
}
export const portGround = (level) => ({
  ...outpostPlan(level, summits, [shortcut]),
  adjust: cutShortcut,
  height: (x, z, peak) => Math.max(peak, mountainFloor(x, z)),
});
