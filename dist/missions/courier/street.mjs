// The parts of the route of the leader. Each part continues from the last point.

// Sample the route at intervals of about one unit. Measure arc length so the
// courier keeps the same airspeed on diagonals and straightaways.
export function addPoint(city, { x, y, z }, { pace, room = city.run.clearance, reach }) {
  const last = city.points.at(-1);
  const length = last ? last.length + Math.hypot(x - last.x, y - last.y, z - last.z) : 0;
  city.points.push({ x, y, z, length, speed: pace });
  city.clear({ x, z }, room, reach);
}
export function leg(city, length, { x, y }, way) {
  const from = city.points.at(-1),
    count = Math.round(length);
  for (let j = 1; j <= count; j++) {
    const t = (1 - Math.cos((Math.PI * j) / count)) * 0.5;
    addPoint(
      city,
      { x: from.x + (x - from.x) * t, y: from.y + (y - from.y) * t, z: from.z + j },
      way,
    );
  }
}
export const straight = (city, length, way) => leg(city, length, city.points.at(-1), way);
// The distance to the end of the block.
export const blockEnd = ({ points, run: { block } }) => block - (points.at(-1).z % block);
