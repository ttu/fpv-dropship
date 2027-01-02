import { resolveContact } from '../../shared/contact.mjs';
import { cityMap, openCity, streetSpeed } from '../../shared/city-blocks.mjs';
import { landmarks } from './landmarks.mjs';

const streets = cityMap(landmarks);
export const rules = {
  start: () => ({ cruise: streetSpeed }),
  streets,
  check(s) {
    const hit = streets.obstacle(s);
    if (hit) resolveContact(s, hit.reason, hit.face);
  },
  area: openCity,
};
