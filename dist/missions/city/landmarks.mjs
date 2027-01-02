// Places that break the pattern of the endless city, in layout units.
// The pattern repeats after 10 blocks west to east and 8 blocks south to north.
// Each row of patterns moves 5 blocks, so a straight street does not meet every row.
// Both numbers fit the cycles of the street widths, so each copy gets the same ground.
const columns = 10,
  rows = 8,
  places = {
    '0,2': park,
    '1,2': park,
    '0,3': site,
    '9,3': tunnel,
    '8,3': tunnel,
  };
const mod = (n, k) => ((n % k) + k) % k;
const placeAt = (i, j) => places[mod(i + 5 * Math.floor(j / rows), columns) + ',' + mod(j, rows)];
const hasLandmark = (i, j) => !!placeAt(i, j);

// Adds a box by its center and half widths.
const post = (add, kind, { x, z, half }, heights) =>
  add(kind, [x - half, x + half, z - half, z + half], heights);

// Trees stand around an open lawn. The crowns are boxes, because a crash uses the same boxes.
function park({ x0, x1, z0, z1, id }, add) {
  const dx = (x1 - x0) / 4,
    dz = (z1 - z0) / 4;
  for (let i = 0; i < 4; i++)
    for (let j = 0; j < 4; j++) {
      const middle = i % 3 > 0 && j % 3 > 0;
      if (middle || (i + j) % 2) continue;
      const mix = (id >>> (i * 4 + j)) & 7,
        x = x0 + (i + 0.5) * dx + (mix % 3) - 1,
        z = z0 + (j + 0.5) * dz + (mix >> 1) - 1.5,
        top = 12 + mix * 0.6;
      post(add, 'trunk', { x, z, half: 0.6 }, [0, 4]);
      post(add, 'crown', { x, z, half: 3.2 }, [4, top * 0.6]);
      post(add, 'crown', { x, z, half: 2.1 }, [top * 0.6, top * 0.85]);
      post(add, 'crown', { x, z, half: 1 }, [top * 0.85, top]);
    }
  return 'park';
}

// An unfinished skyscraper: floors on columns, with no walls. Two cranes stand beside it.
const storey = 13;
// The columns stand on a grid of three by three. The core is in the middle.
function floorColumns({ a, b, c, d, x, z }, add, heights) {
  for (const u of [a + 1, x, b - 1])
    for (const v of [c + 1, z, d - 1])
      if (u !== x || v !== z) post(add, 'column', { x: u, z: v, half: 0.7 }, heights);
  post(add, 'core', { x, z, half: 4 }, heights);
}
function site({ x0, x1, z0, z1, id }, add) {
  const a = x0 + 2,
    b = x1 - 7,
    c = z0 + 7,
    d = z1 - 2,
    x = (a + b) / 2,
    z = (c + d) / 2,
    floors = 8 + (id % 3),
    top = floors * storey;
  for (let n = 0; n <= floors; n++) {
    const base = n * storey,
      last = n === floors,
      height = base + (last ? 6 : storey - 1);
    floorColumns({ a, b, c, d, x, z }, add, [base, height]);
    if (!last) add('slab', [a, b, c, d], [height, height + 1]);
  }
  // The masts stand in front of columns, so they do not block the way between them.
  const east = top + 22,
    south = top + 36;
  post(add, 'mast', { x: x1 - 3, z, half: 1.2 }, [0, east]);
  add('jib', [x0, x1, z - 1.2, z + 1.2], [east, east + 3]);
  add('weight', [x1 - 1.7, x1, z - 1.2, z + 1.2], [east - 4, east]);
  post(add, 'mast', { x, z: z0 + 3, half: 1.2 }, [0, south]);
  add('jib', [x - 1.2, x + 1.2, z0, z1], [south, south + 3]);
  add('weight', [x - 1.2, x + 1.2, z0, z0 + 1.7], [south - 4, south]);
  return 'site';
}

// A road from avenue to avenue below an office building. Two blocks in a row line up.
function tunnel({ x0, x1, z0, z1, id }, add) {
  const middle = (z0 + z1) / 2,
    wall = 9,
    roof = 14,
    podium = 22;
  add('tunnel', [x0, x1, z0, middle - wall], [0, roof]);
  add('tunnel', [x0, x1, middle + wall, z1], [0, roof]);
  add('lid', [x0, x1, z0, z1], [roof, podium]);
  add('tower', [x0 + 4, x1 - 4, z0 + 4, z1 - 4], [podium, podium + 40 + (id % 40)]);
  return 'tunnel';
}

// `ground` is the free ground of the block between its streets. The result has the bounds of
// the place and the boxes that the drawing and the collision share.
function landmark(i, j, ground) {
  const solids = [];
  const kind = placeAt(i, j)(ground, (part, [x0, x1, z0, z1], [base, height]) =>
    solids.push({ kind: part, x0, x1, z0, z1, base, height, id: ground.id }),
  );
  return {
    ...ground,
    kind,
    base: 0,
    height: Math.max(...solids.map((b) => b.height)),
    solids,
  };
}
const strikes = {
  trunk: 'Tree strike',
  crown: 'Tree strike',
  column: 'Building strike',
  core: 'Building strike',
  slab: 'Building strike',
  mast: 'Crane strike',
  jib: 'Crane strike',
  weight: 'Crane strike',
  tunnel: 'Tunnel strike',
  lid: 'Tunnel strike',
};
export const landmarks = { has: hasLandmark, build: landmark, strikes };
