import test from 'node:test';
import assert from 'node:assert/strict';
import { updateDefence, lockDelay } from '../dist/shared/defence.mjs';
import { passCenter, passes } from '../dist/missions/valley/route.mjs';
import { descentCeiling } from '../dist/missions/descent/limits.mjs';
import { heightAt } from '../dist/shared/terrain.mjs';
import { step } from '../dist/shared/flight.mjs';
import { missions } from '../dist/missions/index.mjs';
import { gateRoutes } from '../dist/missions/descent/route.mjs';
import { defaults, spawn } from './spawn.mjs';

const [approachGates] = gateRoutes;
function patrol(course, level = 1) {
  const s = { time: 0, x: 0, y: 9, z: 0, defence: missions[course].state(level).defence };
  const move = (x, y, z) => {
    const from = { x: s.x, y: s.y, z: s.z };
    s.time += step;
    Object.assign(s, { x, y, z });
    updateDefence(s, from, step);
  };
  const hold = (seconds) => {
    for (let i = 0; i < Math.round(seconds / step); i++) move(s.x, s.y, s.z);
  };
  return { s, d: s.defence, move, hold };
}
test('only missions with defences track hull and lock', () => {
  for (const course of ['port', 'pad', 'free', 'circuit'])
    assert.equal(spawn({ ...defaults, course }).defence, null);
});
test('radar uses the fixed valley datum and cancels a pending shot at the ceiling', () => {
  const { d, move, hold } = patrol('valley'),
    { ceiling } = d;
  move(0, ceiling, 1);
  hold(4);
  assert.equal(d.exposed, false);
  move(0, ceiling + 0.01, 2);
  hold(lockDelay - 2 * step);
  assert.equal(d.exposed, true);
  assert.equal(d.hull, 100);
  move(0, ceiling, 3);
  assert.equal(d.countdown, lockDelay);
  move(0, ceiling + 0.01, 4);
  hold(lockDelay - step);
  assert.equal(d.hull, 75);
  hold(2);
  assert.equal(d.hull, 75);
  hold(0.2);
  assert.equal(d.hull, 50);
  move(0, 8, 5);
  hold(5);
  assert.equal(d.hull, 50);
});
test('missing a gate triggers fire until the next successful crossing', () => {
  const { d, move, hold } = patrol('descent');
  const [a, b] = approachGates;
  move(a.x + a.halfWidth + 1, a.y, a.z - 1);
  move(a.x + a.halfWidth + 1, a.y, a.z + 1);
  assert.ok(d.missed && d.exposed);
  assert.equal(d.next, 1);
  hold(1.5);
  assert.equal(d.hull, 75);
  move(a.x, a.y, a.z - 1);
  move(a.x, a.y, a.z + 1);
  assert.ok(d.exposed);
  assert.equal(d.cleared, 0);
  move(b.x, b.y, b.z - 1);
  move(b.x, b.y, b.z + 1);
  assert.equal(d.next, 2);
  assert.equal(d.cleared, 1);
  assert.ok(!d.exposed);
  hold(5);
  assert.equal(d.hull, 75);
});
test('gate crossing uses the interpolated position and low flight can evade a missed final gate', () => {
  const { d, move, hold } = patrol('descent');
  for (const g of approachGates.slice(0, -1)) {
    move(g.x, g.y + g.halfHeight - 1, g.z - 1);
    move(g.x, g.y + g.halfHeight + 1, g.z + 1);
  }
  assert.equal(d.cleared, approachGates.length - 1);
  const last = approachGates.at(-1);
  move(last.x, last.y + last.halfHeight + 3, last.z);
  assert.ok(d.exposed);
  move(last.x, descentCeiling - 1, last.z + 5);
  hold(5);
  assert.equal(d.hull, 100);
  assert.ok(!d.exposed);
});
test('the pass has a narrow part, an open bowl, a deep hole and little room under a fixed radar plane', () => {
  let previousNarrowest = Infinity;
  for (const level of [1, 2, 3]) {
    const { exit: exitGate, bends, rail, markers, ceiling, shortcut } = passes[level - 1];
    assert.equal(bends.length, [15, 21, 26][level - 1]);
    for (const { z, turn } of markers)
      assert.equal(Math.sign(passCenter(z + 1, level) - passCenter(z, level)), turn);
    for (const { x, z } of bends) assert.equal(passCenter(z, level), x);
    let trough = 0,
      crest = 0,
      narrowest = Infinity,
      widest = 0;
    for (let z = 0; z <= exitGate.z; z++) {
      const h = (u) => heightAt(missions.valley.ground, passCenter(z, level) + u, z, level);
      crest = Math.max(crest, h(0));
      trough = Math.min(trough, h(0));
      assert.ok(h(0) < ceiling - 3);
      for (const side of [-1, 1]) {
        assert.ok(h(side * rail) < ceiling - 2.5);
        // In the fork, the shortcut is on the left.
        const open = side < 0 && z > shortcut.z0 && z < shortcut.z1;
        if (!open) assert.ok(h(side * 56) > ceiling);
      }
      let width = 0;
      for (let u = -56; u <= 56; u += 0.5) if (h(u) < ceiling) width += 0.5;
      narrowest = Math.min(narrowest, width);
      widest = Math.max(widest, width);
    }
    assert.ok(crest > ceiling - 9 && trough < -20);
    assert.ok(widest > 3 * narrowest, `${widest} ${narrowest}`);
    assert.ok(narrowest < previousNarrowest);
    previousNarrowest = narrowest;
  }
  const { d, move } = patrol('valley'),
    { ceiling } = d;
  move(passCenter(112), ceiling + 0.5, 112);
  assert.ok(d.exposed);
  move(passCenter(112), ceiling - 0.5, 112);
  assert.ok(!d.exposed);
});
test('former antenna sites are clear of obstacles above the terrain', () => {
  for (const z of [34, 82, 130, 178, 226, 274])
    for (const side of [-1, 1]) {
      const { s, move } = patrol('valley');
      const x = passCenter(z) + side * 16;
      move(x, Math.max(s.defence.ceiling - 1, heightAt(missions.valley.ground, x, z) + 1), z);
      assert.ok(!s.crash);
    }
});
test('a ship that crosses outside the exit still misses the gate', () => {
  for (const level of [1, 2, 3]) {
    const { s, move } = patrol('valley', level);
    const exitGate = passes[level - 1].exit;
    move(exitGate.x - exitGate.halfWidth - 1, 10, exitGate.z);
    assert.equal(s.crash, 'Missed exit');
  }
});

test('Easy gives time to line up the next gate after one hit', () => {
  for (const [level, hits] of [
    [1, 1],
    [2, 2],
    [3, 3],
  ]) {
    const { d, move, hold } = patrol('descent', level),
      g = d.gates[0];
    move(50, g.y, g.z - 1);
    move(50, g.y, g.z + 1);
    hold(5.8);
    assert.equal(d.hits, hits);
  }
});

test('Wayfarer charges one hit per missed plane and allows recovery at any altitude', () => {
  const { s, d, move, hold } = patrol('carrier');
  const [a, b, c, e] = d.gates;
  move(a.x + a.halfWidth + 0.1, a.y, a.z);
  assert.ok(d.missed);
  assert.equal(d.hull, 75);
  hold(20);
  assert.equal(d.hits, 1);
  move(a.x, a.y, a.z - 1);
  move(a.x, a.y, a.z + 1);
  assert.equal(d.next, 1);
  assert.equal(d.cleared, 0);
  move(b.x, b.y + b.halfHeight - 1, b.z - 1);
  move(b.x, b.y + b.halfHeight + 1, b.z + 1);
  assert.equal(d.cleared, 1);
  assert.ok(!d.missed);
  move(c.x, c.y - c.halfHeight - 1, c.z);
  move(e.x, e.y + e.halfHeight + 1, e.z);
  assert.equal(d.hull, 25);
  assert.equal(d.hits, 3);
  assert.ok(!s.crash);
});

test('only Easy Shadow Pass has extra room to climb through the exit', () => {
  for (const level of [1, 2, 3]) {
    const { s, d, move } = patrol('valley', level);
    const { x, z } = d.exit;
    move(x, 18, z - 1);
    assert.equal(d.exposed, level !== 1);
    move(x, 18, z + 0.5);
    assert.equal(!!s.complete, level === 1);
    if (level > 1) assert.equal(s.crash, 'Missed exit');
  }
});
