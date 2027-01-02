export const colony = { x: 27, y: 0.14, z: 236, vx: 0, vy: 0, vz: 0 };
export const settlement = [];
// Shared by the scene and collision model. Positions are relative to Pad 07.
function block([x, z, w, d], h, kind = 'hab') {
  settlement.push({ x, z, w, d, h, kind });
}
for (const side of [-1, 1]) {
  block([side * 28, -11, 11, 19], side < 0 ? 12 : 7);
  block([side * 33, 12, 16, 15], side < 0 ? 8 : 17);
  block([side * 52, 5, 13, 28], 12);
  block([side * 58, -26, 19, 16], 7);
  block([side * 73, 10, 9, 12], side < 0 ? 32 : 25, 'spire');
  block([side * 34, 38, 19, 14], 9);
  block([side * 23, 56, 15, 16], 19);
  block([side * 55, 47, 10, 12], 29, 'spire');
  block([side * 14, 12, 1, 1], 6, 'light');
  block([side * 14, -12, 1, 1], 6, 'light');
  block([side * 44, -40, 4, 4], 19, 'tower');
  for (let i = 0; i < 6; i++) block([side * (15 + 2 * i), -22 - 9 * i, 0.6, 0.6], 1.3, 'flare');
}
block([-7, 39, 13, 15], 35, 'spire');
block([10, 33, 12, 12], 12);
block([12, 65, 21, 15], 8);
block([-26, 22, 4, 4], 29, 'tower');
block([45, 28, 5, 5], 40, 'tower');
block([-78, -10, 15, 13], 13);
block([79, -13, 15, 13], 18);
export function colonyObstacle(a, y, r = 0.15) {
  if (y > 41 || a.offset > 98) return false;
  return settlement.find(
    (b) => y < b.h + r && Math.abs(a.dx + b.x) < b.w / 2 + r && Math.abs(a.dz + b.z) < b.d / 2 + r,
  );
}
