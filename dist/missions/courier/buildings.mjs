// Two rows of towers stand on each side of the street. `i` counts the blocks.
function towerRows({ level, solids }, street, i, [z0, z1]) {
  for (const side of [-1, 1]) {
    let edge = street[side < 0 ? 0 : 1];
    for (let row = 0; row < 2; row++) {
      const id = i * 4 + side + row + 1;
      const width = 15 + ((id * 17) % 13);
      const height = 11 + level * 11 + row * 24 + ((id * 23) % 37);
      const x = edge + side * width;
      solids.push({
        kind: 'tower',
        id,
        x0: Math.min(edge, x),
        x1: Math.max(edge, x),
        z0,
        z1,
        base: 0,
        height,
      });
      edge = x + side * 6;
    }
  }
}
// The entire bend must fit between the two inner facades, even where
// it cuts diagonally across a block. Use these same boxes for impacts.
export function addBuildings(city) {
  const { points, solids, edges, covers, run } = city,
    { block, clearance } = run;
  for (let z = -block * 4, i = 0; z + block < points.at(-1).z; z += block, i++) {
    const end = z + block - 3 - (i % 3),
      street = edges.get(z / block) ?? [-clearance, clearance],
      cover = covers.get(z / block);
    if (cover) solids.push({ ...cover, id: i, x0: street[0], x1: street[1], z0: z, z1: end });
    towerRows(city, street, i, [z, end]);
  }
}
