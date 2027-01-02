// Limits for a landing that counts. Speeds are in m/s, angles in degrees.
// The radius of the pad is in layout units, as the painted rim and the radar.
export const limits = [
  { limit: 8, driftLimit: 10, tiltLimit: 50, padRadius: 12.5 },
  { limit: 5, driftLimit: 7, tiltLimit: 40, padRadius: 11 },
  { limit: 1.7, driftLimit: 3, tiltLimit: 25, padRadius: 8 },
];
