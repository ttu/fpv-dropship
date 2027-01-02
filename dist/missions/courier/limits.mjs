// The length of the flight in seconds, the largest distance to the leader in layout units,
// and the seconds that the pilot has to catch up.
export const limits = [
  { seconds: 75, range: 65, grace: 6 },
  { seconds: 85, range: 48, grace: 4 },
  { seconds: 95, range: 35, grace: 3 },
];
