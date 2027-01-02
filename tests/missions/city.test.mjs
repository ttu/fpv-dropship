import test from 'node:test';
import {
  assertDistances,
  assertName,
  assertNoScoreForCrash,
  assertRoutes,
  assertTipOutsideArea,
  assertTips,
} from '../level-checks.mjs';

test('the tip of City Free Flight names the height of the flight area', () => {
  assertName('city', '', 'City Free Flight');
  assertDistances('city', (s) => s.area.top);
  assertTipOutsideArea('city', 'Stay below 350 m.');
});
test('a crash in City Free Flight shows its tip', () => {
  assertTips('city', { 'Bridge strike': 'Aim below the lit edge or climb over the span.' });
});
test('City Free Flight has no score', () => {
  assertNoScoreForCrash('city');
  assertRoutes('city', []);
});
