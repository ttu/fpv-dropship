// North is +Z. The terrain mesh and wind field share these summits.
// Positions and radii use the local flight coordinates, before conversion to metres.
export const station = { x: 32, y: 26, z: 1792, vx: 0, vy: 0, vz: 0 };
export const sectors = [
  { seconds: 120, radius: 32, gust: 1 },
  { seconds: 105, radius: 27, gust: 1.35 },
  { seconds: 85, radius: 23, gust: 1.7 },
];
// Raise the relief without moving the peaks or changing their footprints.
export const peakScale = 1.5,
  jetBase = 80,
  jetTop = 128;
export const summits = [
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
].map(([x, z, h, rx, rz]) => [x, z, h * peakScale, rx, rz]);
// A narrow gap splits the mountain at z 832 from south to north. It is an optional shortcut.
// The center and the bounds are on the 16-unit grid of the terrain.
export const shortcut = { x: 16, z0: 768, z1: 896 };
export function remaining(s, limits = sectors) {
  return Math.max(0, limits[s.level - 1].seconds - s.time);
}
export function clock(seconds) {
  const t = Math.ceil(seconds);
  return String(Math.floor(t / 60)).padStart(2, '0') + ':' + String(t % 60).padStart(2, '0');
}
const smooth = (t) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));
export function mountainWind(s, peaks) {
  const { x, y, z, time, level } = s;
  let exposure = 0,
    crest = 0;
  for (const [px, pz, h, rx, rz] of peaks) {
    const u = (x - px) / rx,
      v = (z - pz) / rz;
    if (Math.abs(u) > 1.65 || Math.abs(v) > 1.65) continue;
    const d = Math.hypot(u, v);
    exposure = Math.max(exposure, smooth(1 - d / 1.65));
    crest = Math.max(crest, smooth((0.85 - d) / 0.6) * smooth((y / h - 0.55) / 0.35));
  }
  // The jet stream extends across the valleys above the ridgelines.
  const shear = Math.max(crest, smooth((y - jetBase) / (jetTop - jetBase)));
  // The valleys shelter the pilot. Keep a little turbulence along the
  // lower slopes, with progressively stronger gusts as the drone climbs.
  exposure *= 0.32 + 0.68 * smooth((y - 28) / (jetBase - 28));
  const gust = sectors[level - 1].gust * exposure;
  const speed = 1 + gust * 13 + shear * 39;
  const phase = time * 1.7 + z * 0.035 + x * 0.019;
  const angle = 0.8 * Math.sin(phase) + 0.35 * Math.cos(time * 0.83);
  const power = gust * gust * 0.34 + shear * 3.7;
  return {
    speed,
    shear,
    exposure,
    vx: speed * Math.cos(angle),
    vz: speed * Math.sin(angle),
    vy: (gust * 3 + shear * 12) * Math.sin(phase * 1.4),
    roll: power * (0.8 + Math.sin(phase * 2.7)),
    pitch: power * 0.53 * Math.cos(phase * 1.7),
  };
}
