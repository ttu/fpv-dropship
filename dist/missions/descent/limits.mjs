// Limits for a touchdown without damage. Speeds are in m/s, angles in degrees.
// The radius of the pad is in layout units, as the painted rim and the radar.
export const limits = [
  { limit: 5, driftLimit: 7, tiltLimit: 40, padRadius: 16 },
  { limit: 3.2, driftLimit: 5, tiltLimit: 30, padRadius: 14 },
  { limit: 1.7, driftLimit: 3, tiltLimit: 25, padRadius: 12 },
];
// The radar plane stays at a fixed height above the launch site as the terrain rises.
export const descentCeiling = 15;
