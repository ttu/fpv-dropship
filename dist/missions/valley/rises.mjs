import { random } from '../../shared/numbers.mjs';
import { passes } from './route.mjs';

// A succession of offset spurs crosses the route. Each one has its own
// crest position, height, run and skew across the floor of the pass.
const spursInPass = [
  [34, 7.3, 25, 0.45],
  [63, -4.8, 20, -0.35],
  [83, 2.4, 16, -0.45],
  [111, 8.1, 26, -0.53],
  [142, -6.2, 22, 0.55],
  [168, 6.6, 22, 0.38],
  [190, -4.5, 17, -0.35],
  [213, 7.5, 24, -0.46],
  [240, -5.7, 21, 0.36],
  [263, 4.8, 18, 0.5],
  [285, -4.8, 19, -0.45],
  [307, 7.3, 21, 0.35],
  [331, -5.7, 20, 0.38],
  [354, 5.5, 20, -0.44],
  [376, -3.6, 17, 0.4],
  [398, 7.7, 23, -0.33],
  [424, -5.4, 22, 0.45],
  [449, 6.8, 19, -0.43],
  [470, -6.1, 18, 0.3],
  [491, 7.6, 21, 0.38],
  [514, -3.3, 15, -0.4],
];
// Vary the distance, skew and height of each rise in the extended pass.
// Index nearby crests by row so a sample only has to check a few slopes.
export const slopes = new Map();
for (let z = 538, i = 0; z < passes.at(-1).exit.z + 30; i++) {
  const h = i % 2 ? -3.8 - random(i, 1, 65) * 2.5 : 5 + random(i, 2, 85) * 3;
  spursInPass.push([z, h, 16 + random(i, 3, 33) * 7, (random(i, 4, 91) - 0.5) * 1.1]);
  z += 20 + Math.round(random(i, 5, 74) * 10);
}
for (const spur of spursInPass) {
  const [crest, , span, skew] = spur,
    reach = span + Math.abs(skew) * 27;
  for (let z = 4 * Math.ceil((crest - reach) / 4); z <= crest + reach; z += 4) {
    if (!slopes.has(z)) slopes.set(z, []);
    slopes.get(z).push(spur);
  }
}
