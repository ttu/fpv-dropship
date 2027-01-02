import { resolveContact } from '../../shared/contact.mjs';
import { groundHeight } from '../../shared/terrain.mjs';
import { archContact, archDistance } from './arch.mjs';
import { groundDistance } from './distance.mjs';
import { aboveFlatTop, freeGround, onFlatTop } from './ground.mjs';

// Terrain edges run along x = 0. From there, they make one vertical line through the view.
// Start over level ground beside them, and farther back to keep the path ahead clear.
const place = { x: -4, z: -20 };
export const rules = {
  start: () => place,
  ground: freeGround,
  // The flat top is a place to land, like the level ground.
  floor(s) {
    const k = s.scale ?? 1;
    return onFlatTop(s.x / k, s.z / k) ? groundHeight(s, s.x, s.z) : 0;
  },
  check(s) {
    const face = archContact(s);
    if (face) resolveContact(s, 'Arch strike', face);
  },
  isSafe: aboveFlatTop,
  surfaceDistance: (p, limit) => archDistance(p, groundDistance(p, limit)),
  area: () => ({ side: 1100, back: -1100, front: 1100 }),
};
