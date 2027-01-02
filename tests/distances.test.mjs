import test from 'node:test';
import assert from 'node:assert/strict';
import { distance } from '../dist/shared/navigation.mjs';

test('the distance to a target has at most one decimal', () => {
  for (const [metres, text] of [
    [0, '0 m'],
    [656.2, '657 m'],
    [1000, '1.0 km'],
    [1196, '1.2 km'],
    [12345, '12.3 km'],
  ])
    assert.equal(distance(metres), text);
});
