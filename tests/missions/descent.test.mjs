import test from 'node:test';
import assert from 'node:assert/strict';
import { defaults, spawn } from '../../dist/flight.mjs';
import { approach } from '../../dist/missions.mjs';
import { layoutState } from '../../dist/scale.mjs';
import {
  assertDistances,
  assertName,
  assertRoutes,
  assertTimeScore,
  assertTipOutsideArea,
  assertTips,
  textsOf,
} from '../level-checks.mjs';

test('the texts of Breach the Planet’s Defenses have the landing limits, which get lower', () => {
  assertName('descent', '03', 'Breach the Planet’s Defenses');
  const texts = textsOf('descent');
  for (const [i, { limit, tip }] of texts.entries()) {
    const s = spawn({ ...defaults, course: 'descent', level: i + 1 });
    assert.equal(approach(layoutState(s), 'descent').limit, limit);
    if (i) assert.ok(limit < texts[i - 1].limit);
    assert.match(tip, /Pad 07 with any hull remaining/);
  }
  assertDistances('descent', (s) => s.defence.ceiling * s.scale);
});
test('a crash in Breach the Planet’s Defenses shows its tip', () => {
  assertTips('descent', {
    'Outside Pad 07': 'Slow down over the amber circle before touching down.',
    'Hull destroyed': 'A missed gate triggers fire. Clear the next gate to escape.',
  });
  assertTipOutsideArea('descent', 'Stay lower and closer to the course.');
});
test('Breach the Planet’s Defenses scores the time on its own lists', () => {
  assertTimeScore('descent');
  assertRoutes('descent', [3, 2, 2]);
});
