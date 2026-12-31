import test from 'node:test';
import assert from 'node:assert/strict';
import { advance, defaults, spawn, step } from '../dist/flight.mjs';
import { failedFlightTip, levels, missionCopy } from '../dist/missions.mjs';
import { navigation } from '../dist/navigation.mjs';
import {
  clinic,
  holdSeconds,
  launch,
  patientTime,
  recovery,
  rescueCue,
  rescues,
  rescueTarget,
} from '../dist/rescue.mjs';
import { courseScale, layoutState } from '../dist/scale.mjs';
import { nearbyBlocks } from '../dist/urban.mjs';
import { steer } from './sticks.mjs';

const topSpeeds = [80, 142];
const settings = (changes) => ({ ...defaults, course: 'rescue', start: 'hover', ...changes });

// Holds a point in layout units with the two sticks. `speed` is the limit in m/s.
function steerTo(s, o, { x, y, z }, speed) {
  const dx = x * s.scale - s.x,
    dz = z * s.scale - s.z,
    distance = Math.max(0.01, Math.hypot(dx, dz));
  const pace = Math.min(speed, Math.sqrt(3.6 * distance), distance * 0.8);
  const climb = Math.max(-3, Math.min(3, 1.2 * (y * s.scale - s.y)));
  steer(
    s,
    o,
    1.6 * ((dx / distance) * pace - s.vx),
    climb - 2 * s.vy,
    1.6 * ((dz / distance) * pace - s.vz),
  );
}
function flyTo(s, o, point, speed, done, limit = 60) {
  for (let i = 0; i < limit / step && !s.crash && !s.complete && !done(s); i++) {
    if (i % 24 === 0) steerTo(s, o, point, speed);
    advance(s, o);
  }
}
// Every stop is on the wide launch avenue or on a street that crosses it.
function flyMission(o, speed) {
  const s = spawn(o),
    targets = [];
  while (!s.crash && !s.complete) {
    const { patient, aboard } = s.rescue,
      target = rescueTarget(s.rescue, s.level),
      corner = { x: 0, y: 8, z: aboard ? s.z / s.scale : target.z };
    targets.push(target);
    const atCorner = () => Math.hypot(s.x, s.z - corner.z * s.scale) < 4;
    if (Math.abs(target.z - corner.z) > 1 || Math.abs(target.x) > 1)
      flyTo(s, o, corner, speed, atCorner);
    flyTo(
      s,
      o,
      { ...target, y: 8 },
      speed,
      () => s.rescue.aboard !== aboard || s.rescue.patient !== patient,
    );
  }
  return { s, targets };
}
// Puts the drone at the first patient before the flight starts.
function atPatient(changes, height, dx = 0) {
  const o = settings(changes),
    s = spawn(o),
    { x, z } = rescueTarget(s.rescue, s.level);
  Object.assign(s, { x: (x + dx) * s.scale, y: height * s.scale, z: z * s.scale });
  return [s, o];
}

for (const [level, speed] of [
  [1, 7],
  [2, 9],
  [3, 12],
])
  for (const topSpeed of topSpeeds)
    test(`${levels[level - 1]} at ${topSpeed} km/h: the sticks bring every patient home in time`, () => {
      const { s, targets } = flyMission(settings({ level, topSpeed }), speed);
      assert.equal(s.crash, '');
      assert.ok(s.complete);
      assert.equal(s.bump.hull, 100);
      const { stops } = rescues[level - 1];
      assert.equal(s.rescue.patient, stops.length);
      assert.deepEqual(
        targets.map(({ x, z }) => ({ x, z })),
        stops.flatMap((stop) => [stop, clinic]),
      );
    });

test('the circles, the air above them and the launch are clear of the city', () => {
  const gapTo = ({ x, z }, lowest) => {
    let gap = Infinity;
    nearbyBlocks(x, z, 60, ({ solids }) => {
      for (const b of solids) {
        if (b.base > lowest) continue;
        const dx = Math.max(b.x0 - x, x - b.x1, 0),
          dz = Math.max(b.z0 - z, z - b.z1, 0);
        gap = Math.min(gap, Math.hypot(dx, dz));
      }
    });
    return gap;
  };
  for (const { stops, radius } of rescues)
    for (const place of [clinic, ...stops]) {
      assert.ok(gapTo(place, 0) >= radius + 3, `Buildings near ${place.x} ${place.z}`);
      assert.ok(gapTo(place, Infinity) >= radius, `Bridges near ${place.x} ${place.z}`);
    }
  assert.ok(gapTo(launch, Infinity) > 10);
});

test('a recovery works in a low hover and on the ground', () => {
  for (const topSpeed of topSpeeds)
    for (const level of [1, 2, 3]) {
      const [low, o] = atPatient({ level, topSpeed }, 5);
      const [ground] = atPatient({ level, topSpeed }, 0.2);
      ground.input.thr = ground.motor = 0;
      for (const s of [low, ground]) {
        for (let i = 0; i < (holdSeconds - 0.1) / step; i++) advance(s, o);
        assert.ok(!s.rescue.aboard);
        for (let i = 0; i < 0.2 / step; i++) advance(s, o);
        assert.ok(s.rescue.aboard);
        assert.equal(s.bump.hull, 100);
      }
      assert.ok(ground.ground);
    }
});

test('a pass that is high, fast or outside the circle recovers nobody', () => {
  for (const topSpeed of topSpeeds)
    for (const level of [1, 2, 3]) {
      const { ceiling, radius, speed } = rescues[level - 1];
      const [high, o] = atPatient({ level, topSpeed }, ceiling + 1);
      const [outside] = atPatient({ level, topSpeed }, 5, radius + 1);
      const [fast] = atPatient({ level, topSpeed }, 5);
      fast.vz = speed + 3;
      for (const s of [high, outside, fast]) {
        for (let i = 0; i < 0.5 / step; i++) advance(s, o);
        assert.equal(s.rescue.hold, 0);
      }
    }
});

test('the count pauses outside the circle and continues after the return', () => {
  const [s, o] = atPatient({ level: 3 }, 6, 8),
    { x, z } = rescueTarget(s.rescue, 3),
    inside = { x: x + 8, y: 6, z },
    outside = { x: x + 14, y: 6, z };
  flyTo(s, o, inside, 2, () => s.rescue.hold > 1);
  flyTo(s, o, outside, 3, () => !recovery(layoutState(s)).inside);
  const { hold } = s.rescue;
  assert.ok(hold > 1 && hold < holdSeconds);
  flyTo(s, o, outside, 2, () => false, 2);
  assert.equal(s.rescue.hold, hold);
  const cue = rescueCue(s, recovery(layoutState(s)), '5');
  assert.match(cue, /^Back into the circle/);
  flyTo(s, o, inside, 2, () => s.rescue.aboard);
  assert.ok(s.rescue.aboard);
});

test('the distance points to the clinic after a recovery and to the next patient after a hand-over', () => {
  const o = settings({ level: 2 }),
    s = spawn(o),
    [first, second] = rescues[1].stops;
  const range = () => navigation(s, 'rescue').range;
  const from = ({ x, z }) => Math.hypot(x * s.scale - s.x, z * s.scale - s.z);
  assert.equal(range(), from(first));
  const start = { x: 0, y: 8, z: clinic.z };
  flyTo(s, o, start, 9, () => Math.hypot(s.x, s.z - clinic.z * s.scale) < 4);
  flyTo(s, o, { ...first, y: 8 }, 9, () => s.rescue.aboard);
  assert.equal(range(), from(clinic));
  assert.ok(patientTime(s) < rescues[1].seconds - 20, 'The clock continues after the recovery.');
  flyTo(s, o, start, 9, () => !s.rescue.aboard);
  assert.equal(range(), from(second));
  assert.equal(patientTime(s), rescues[1].seconds);
});

test('the flight ends with a tip when the time of a patient runs out', () => {
  for (const level of [1, 2, 3]) {
    const o = settings({ level }),
      s = spawn(o),
      { seconds } = rescues[level - 1];
    flyTo(s, o, { ...launch, y: 8 }, 3, () => false, seconds + 1);
    assert.equal(s.crash, 'Time expired');
    assert.ok(Math.abs(s.time - seconds) < 0.01);
    assert.match(failedFlightTip(s, 'rescue'), /^Time ran out/);
  }
});

test('the cues say how to reach the circle, slow down and descend', () => {
  const o = settings({ level: 1 }),
    s = spawn(o),
    { x, z } = rescueTarget(s.rescue, 1);
  const cue = (changes) => {
    const body = { ...s, vx: 0, vy: 0, vz: 0, y: 5, x: x * s.scale, z: z * s.scale, ...changes };
    return rescueCue(body, recovery(layoutState(body)), '8.4');
  };
  assert.equal(cue({ z: 0 }), 'Fly to the patient');
  assert.equal(cue({ z: (z - 30) * s.scale, vz: 12 }), 'Brake · Circle ahead');
  assert.equal(cue({ z: (z - 20) * s.scale }), 'Center the circle on radar');
  assert.equal(cue({ vz: 6 }), 'Slow down to 5 m/s');
  assert.equal(cue({ y: 9 }), 'Descend below 8.4 m');
  assert.equal(cue({}), 'Recovering · 3.0 s');
  assert.equal(
    cue({ z: 0, rescue: { ...s.rescue, aboard: true } }),
    'Patient aboard · Fly to the clinic',
  );
});

test('the mission text gives the limits of the level', () => {
  for (const topSpeed of topSpeeds)
    for (const level of [1, 2, 3]) {
      const { tip, task } = missionCopy('rescue', level, courseScale({ topSpeed }));
      assert.ok(tip.includes(`${rescues[level - 1].speed} m/s or less`));
      assert.match(task, /within 0\d:\d\d( each)?\.$/);
      assert.doesNotMatch(tip + task, /[{}]/);
    }
});
