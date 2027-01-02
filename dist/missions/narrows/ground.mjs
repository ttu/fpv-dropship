import { clamp, ease, random } from '../../shared/numbers.mjs';
import { cliffFoot, mountainFloor, outpostPlan, passAt, raised } from '../../shared/outpost.mjs';
import { narrows, outsideValleys, ridges } from './route.mjs';

const summits = raised([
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
]);
function mountainHeight(x, z, peak, level) {
  let floor = mountainFloor(x, z);
  for (const ridge of ridges) {
    const near = clamp(1 - Math.abs(z - ridge.z) / 44);
    floor = Math.max(floor, (ridge.height + 9 * random(x, z, 77)) * ease(near));
  }
  const mountain = Math.max(peak, 104 + 30 * random(x, z, 311)),
    pass = passAt(narrows, z),
    offset = pass ? Math.abs(x - pass.x) : Infinity;
  if (offset < 56) return offset <= cliffFoot(level) + 0.01 ? floor : mountain;
  const slope = clamp(outsideValleys(x, z) / 44);
  return slope === 1 ? mountain : floor + (mountain - floor) * ease(slope);
}
export const narrowsGround = (level) => ({
  ...outpostPlan(level, summits, narrows),
  height: (x, z, peak) => mountainHeight(x, z, peak, level),
});
