import { resolveContact } from '../../shared/contact.mjs';
import { newDefence } from '../../shared/defence.mjs';
import { valleyGround } from './ground.mjs';
import { rockContact } from './rocks.mjs';
import { passes } from './route.mjs';

const target = ({ level }) => passes[level - 1].exit;
const state = (level) => {
  const { exit, ceiling } = passes[level - 1];
  return { defence: newDefence({ exit, ceiling }) };
};
function check(s) {
  const hit = rockContact(s);
  if (hit) resolveContact(s, hit.reason, hit.face);
}

export const rules = {
  target,
  state,
  ground: valleyGround,
  check,
  // The exit gate ends the flight, so the area needs no limit there.
  area: () => ({ front: Infinity }),
  range: (dx, dy, dz) => Math.max(0, dz),
  altitude: (s) => s.y,
  endsQuietly: (s) => s.crash === 'Missed exit',
};
