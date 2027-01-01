import { layoutState } from '../dist/scale.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { advance, spawn, step, defaults } from '../dist/flight.mjs';
import { gateRoutes } from '../dist/defence.mjs';
import {
  campaign,
  practice,
  hasObjective,
  missions,
  failedFlightTip,
  nextFlight,
  missionCopy,
  approach,
  destination,
} from '../dist/missions.mjs';
import { navigation, distance } from '../dist/navigation.mjs';
import { rescues } from '../dist/rescue.mjs';
import { flightPhase } from '../dist/descent.mjs';

test('missions 1, 3 and 4 have names that say what the player does', () => {
  assert.equal(missions.port.name, 'Race to the Outpost');
  assert.equal(missions.descent.name, 'Breach the Planet’s Defenses');
  assert.equal(missions.carrier.name, 'Board the Enemy Ship');
  for (const course of campaign)
    for (const level of [1, 2, 3]) {
      const texts = [
        ...Object.values(missionCopy(course, level)),
        failedFlightTip(
          { ...spawn({ ...defaults, course, level }), crash: 'Time expired' },
          course,
        ),
      ];
      assert.doesNotMatch(texts.join(' '), /Meridian|Sable|Wayfarer/i, `${course} ${level}`);
    }
});

test('seven missions progress from Easy to Hard, then start a fresh run', () => {
  assert.deepEqual(campaign, [
    'port',
    'valley',
    'descent',
    'carrier',
    'courier',
    'rescue',
    'narrows',
  ]);
  let at = { course: defaults.course, level: defaults.level };
  for (let level = 1; level <= 3; level++) {
    for (const [i, course] of campaign.entries()) {
      assert.deepEqual(at, { course, level });
      const m = missionCopy(course, level);
      assert.equal(+m.id, i + 1);
      assert.doesNotMatch(m.tip + m.task, /[{}]/);
      if (course === 'port' || course === 'narrows') {
        assert.ok(m.seconds > 0);
        if (level > 1) assert.ok(m.seconds < missionCopy(course, level - 1).seconds);
        assert.doesNotMatch(m.task + m.tip, /dock|gate/i);
      } else if (course === 'carrier') {
        assert.ok(m.ram > 0 && m.task.includes(m.ram + '+ km/h'));
        if (level > 1) assert.ok(m.ram > missionCopy(course, level - 1).ram);
        assert.doesNotMatch(m.task + m.tip, /dock|or less/i);
      } else if (course === 'courier') {
        assert.ok(m.seconds > 0 && m.task.includes(m.range + ' m'));
        assert.ok(navigation(spawn({ ...defaults, course, level }), course).range < m.range);
      } else if (course === 'rescue') {
        if (level > 1) assert.ok(rescues[level - 1].seconds < rescues[level - 2].seconds);
      } else if (course !== 'valley') {
        const a = approach(layoutState(spawn({ ...defaults, course, level })), course);
        assert.equal(a.limit, m.limit);
        if (level > 1) assert.ok(a.limit < missionCopy(course, level - 1).limit);
        assert.match(m.tip, /Pad 07 with any hull remaining/);
      }
      at = nextFlight(course, level);
    }
  }
  assert.deepEqual(at, { course: 'port', level: 1 });
});
test('Kestrel is a repeatable, unnumbered landing exercise at each difficulty', () => {
  assert.deepEqual(practice, ['free', 'pad', 'circuit', 'longcircuit', 'city', 'harbor']);
  assert.ok(
    hasObjective('pad') &&
      !hasObjective('circuit') &&
      !hasObjective('longcircuit') &&
      !hasObjective('city') &&
      !hasObjective('harbor') &&
      !hasObjective('free'),
  );
  for (const level of [1, 2, 3]) {
    const m = missionCopy('pad', level);
    assert.equal(m.id, '');
    assert.ok(m.task.includes(m.limit + ' m/s'));
    assert.deepEqual(nextFlight('pad', level), { course: 'pad', level });
    assert.deepEqual(nextFlight('descent', level), { course: 'carrier', level });
  }
});
test('each descent alternates sides and descends through progressively tighter gates', () => {
  for (const [i, gates] of gateRoutes.entries()) {
    assert.equal(gates.length, 14);
    for (const [j, g] of gates.entries()) {
      if (j) {
        const prev = gates[j - 1];
        assert.ok(prev.z < g.z && prev.y > g.y && prev.x * g.x < 0);
      }
      if (i) {
        const easier = gateRoutes[i - 1][j];
        assert.ok(g.halfWidth < easier.halfWidth && g.halfHeight < easier.halfHeight);
        assert.ok(Math.abs(g.x) > Math.abs(easier.x));
      }
    }
  }
});
test('all missions and practices report actual 3D drone velocity in km/h', () => {
  for (const course of [...campaign, ...practice]) {
    const s = spawn({ ...defaults, course });
    for (const [vx, vy, vz, kmh] of [
      [0, 0, 0, 0],
      [3, -4, 12, 46.8],
      [0, 5, 0, 18],
      [-10, 0, 0, 36],
    ]) {
      assert.ok(Math.abs(navigation({ ...s, vx, vy, vz }, course).kmh - kmh) < 1e-8);
    }
  }
});
test('drone speed stays independent of the pass distance scale and stops in a hover', () => {
  const pass = { ...defaults, course: 'valley' },
    s = spawn(pass),
    initial = navigation(s, 'valley');
  assert.equal(initial.kmh, 25.2);
  assert.equal(distance(initial.range), '657 m');
  for (const [index, length] of ['657 m', '963 m', '1.2 km'].entries()) {
    const start = spawn({ ...pass, level: index + 1 });
    assert.equal(distance(navigation(start, 'valley').range), length);
    assert.equal(approach(layoutState(start), 'valley').p.z, start.defence.exit.z);
  }
  for (let i = 0; i < 6 / step; i++) advance(s, pass);
  const current = navigation(s, 'valley');
  assert.ok(current.kmh > 40 && current.kmh < 50);
  assert.ok(Math.abs(initial.range - current.range - s.z) < 1e-6);
  for (const course of [
    'valley',
    'port',
    'narrows',
    'pad',
    'carrier',
    'free',
    'city',
    'harbor',
    'circuit',
  ]) {
    assert.equal(navigation(spawn({ ...defaults, course, start: 'hover' }), course).kmh, 0);
  }
});
test('approach, range and impact stay on the same metre scale at any distance', () => {
  const p = destination('pad', 0),
    eps = 0.00001;
  const nav = (d) => navigation({ ...p, z: p.z - d, vz: 1, time: 0 }, 'pad');
  for (const d of [5, 29, 30, 40, 58, 80]) {
    const rate = (nav(d + eps).range - nav(d - eps).range) / (2 * eps);
    assert.equal(nav(d).kmh, 3.6);
    assert.ok(Math.abs(nav(d).kmh - 3.6 * rate) < 1e-5);
  }
});
test('Sable uses Shadow Pass speed even at orbital altitude and on final approach', () => {
  for (const level of [1, 2, 3]) {
    const o = { ...defaults, course: 'descent', level },
      s = spawn(o);
    const launch = navigation(s, 'descent');
    assert.equal(launch.height, 332 * s.scale);
    assert.equal(Math.round(launch.kmh), 39);
    for (const [y, z] of [
      [332, -680],
      [200, -340],
      [155, -220],
      [54, 120],
      [5, 231],
    ]) {
      const state = { ...s, x: 27, y, z, vx: 3, vy: -4.5, vz: 10 };
      assert.equal(navigation(state, 'descent').kmh, navigation(state, 'valley').kmh);
    }
    const final = { ...s, x: 27, y: 1, z: 236, vx: 1, vy: -2, vz: 0 };
    assert.equal(navigation(final, 'descent').kmh, 3.6 * Math.hypot(1, 2));
  }
});
test('orbital phases use the same local metres throughout descent', () => {
  const s = spawn({ ...defaults, course: 'descent' });
  assert.equal(navigation(s, 'descent').height, 332 * s.scale);
  assert.deepEqual([332, 211, 148, 74, 20].map(flightPhase), [
    'ORBIT',
    'ENTRY',
    'SKY',
    'CLOUD',
    'FINAL',
  ]);
  for (const y of [332, 215, 155, 40]) {
    const state = { ...s, y: y * s.scale };
    assert.equal(navigation(state, 'descent').height, state.y);
  }
});

test('the longer Sable approach uses gentler turns on Easy', () => {
  const start = spawn({ ...defaults, course: 'descent' });
  assert.equal(destination('descent', 0).z * start.scale - start.z, 916 * start.scale);
  const [easy, medium] = gateRoutes;
  const slope = (gates, i) => Math.abs(gates[i].x - gates[i - 1].x) / (gates[i].z - gates[i - 1].z);
  for (let i = 1; i < easy.length; i++) {
    assert.ok(slope(easy, i) < 0.43);
    assert.ok(slope(easy, i) < slope(medium, i));
  }
});
