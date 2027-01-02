// Layouts are authored once. Physics always integrates actual metres and
// seconds. One layout unit is 9/16 m on Standard and 1 m on Original.
export const standardKmh = 80,
  standardScale = 9 / 16;
export const courseScale = (o) => (o.topSpeed === standardKmh ? standardScale : 1);
export const radius = (s) => 0.14 / (s.scale ?? 1);
export function layoutPoint(s) {
  const k = s.scale ?? 1;
  return { x: s.x / k, y: s.y / k, z: s.z / k };
}
// Read-only geometry view. Velocities and timings stay in SI units.
export function layoutState(s) {
  return { ...s, ...layoutPoint(s) };
}
// Every limit that uses this is a maximum. Round down, so a player who obeys the text stays inside it.
export const metresText = (limit) => Math.floor(limit * 10) / 10;
// Converts metres per second to km/h.
export const speedScale = 3.6;
