import test from 'node:test';
import assert from 'node:assert/strict';
import { advance, step } from '../dist/shared/flight.mjs';
import { gateW } from '../dist/shared/gates.mjs';
import { missions, campaign, practice, missionCopy } from '../dist/missions/index.mjs';
import { navigation } from '../dist/shared/navigation.mjs';
import { layoutPoint } from '../dist/shared/scale.mjs';
import { passes } from '../dist/missions/valley/route.mjs';
import { chases, lead } from '../dist/missions/courier/chases.mjs';
import { defaults, spawn } from './spawn.mjs';

const near = (x, y) => assert.ok(Math.abs(x - y) < 1e-7, x + ' vs ' + y);
test('all courses cover the same amount of scenery per second at their respective top speeds', () => {
  for (const course of [...campaign, ...practice])
    for (const level of [1, 2, 3]) {
      const launch = (topSpeed) => spawn({ ...defaults, course, level, topSpeed, start: 'hover' });
      const original = launch(142),
        standard = launch(80);
      near(standard.scale, 9 / 16);
      near(original.scale, 1);
      const before = navigation(original),
        after = navigation(standard);
      near(after.range, (before.range * 9) / 16);
      near(after.height, (before.height * 9) / 16);
      for (const axis of ['x', 'y', 'z']) {
        standard[axis] += 80 / 3.6;
        original[axis] += 142.22222222222223 / 3.6;
        near(layoutPoint(standard)[axis], layoutPoint(original)[axis]);
      }
    }
});

test('both presets use the same physical pilot clearance at a circuit gate', () => {
  for (const topSpeed of [80, 142])
    for (const gap of [0.12, 0.16]) {
      const o = { ...defaults, course: 'circuit', topSpeed, start: 'hover' },
        s = spawn(o);
      s.x = gateW * s.scale - gap;
      s.z = missions.circuit.track[0].z * s.scale - 0.005;
      s.vz = 4;
      advance(s, o);
      assert.equal(s.bump.reason, gap < 0.14 ? 'Gate strike' : '');
      assert.ok(!s.crash);
      assert.equal(s.next, gap < 0.14 ? 0 : 1);
    }
});

test('Shadow Pass locks on at the real ceiling and shows it rounded down for both presets', () => {
  for (const level of [1, 2, 3])
    for (const topSpeed of [80, 142])
      for (const dy of [-0.01, 0.01]) {
        const o = { ...defaults, course: 'valley', topSpeed, level, start: 'hover' },
          s = spawn(o);
        const ceiling = level === 1 ? 20 : 15;
        near(passes[level - 1].exit.y + passes[level - 1].exit.halfHeight, ceiling);
        s.y = ceiling * s.scale + dy;
        advance(s, o);
        assert.equal(s.defence.exposed, dy > 0);
        near(navigation(s).height, s.y);
        const label =
          level === 1 ? (topSpeed === 80 ? '11.2 m' : '20 m') : topSpeed === 80 ? '8.4 m' : '15 m';
        assert.ok(missionCopy('valley', level, s.scale).task.includes(label));
        assert.ok(
          missionCopy('descent', level, s.scale).tip.includes(topSpeed === 80 ? '8.4 m' : '15 m'),
        );
      }
});

test('the standard flying start matches the courier on the first straight', () => {
  for (const level of [1, 2, 3]) {
    const o = { ...defaults, course: 'courier', level },
      s = spawn(o);
    near(s.vz, chases[level - 1].speed * s.scale);
    for (let i = 0; i < 3 / step; i++) advance(s, o);
    assert.equal(s.crash, '');
    assert.ok(Math.abs(navigation(s).range - lead * s.scale) < 0.2);
  }
});
