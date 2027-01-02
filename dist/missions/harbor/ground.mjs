import { clamp, ease } from '../../shared/numbers.mjs';

// The canyon runs from south to north through the hills in the west. The hills
// use the terrain mesh, so its squares set the detail of the canyon walls.
export const square = 16,
  canyonHalf = 26;
export const canyonCenter = (z) => -400 + 26 * Math.sin(z / 75);
// Each bridge lies on one row of squares. The rims below it have its height.
export const canyonBridges = [
  { row: -12, base: 46 },
  { row: 0, base: 60 },
  { row: 11, base: 40 },
].map(({ row, base }) => ({ z0: row * square, z1: (row + 1) * square, base }));
// The center of the canyon below a bridge.
export const middle = ({ z0, z1 }) => canyonCenter((z0 + z1) / 2);
const ramp = (from, to, v) => ease(clamp((v - from) / (to - from)));
// The height at a corner of the terrain mesh.
function hillHeight(x, z) {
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
// Only the hills around the canyon rise above the level ground.
export const harborGround = () => ({ peaks: [], height: hillHeight });
