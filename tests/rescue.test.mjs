import test from 'node:test';
import assert from 'node:assert/strict';
import { advance, defaults, spawn, step } from '../dist/flight.mjs';
import { failedFlightTip, levels, missionCopy } from '../dist/missions.mjs';
import { navigation } from '../dist/navigation.mjs';
import {
  holdSeconds,
  launch,
  patientMarkers,
  patientTime,
  recovery,
  rescueCue,
  rescues,
  rescueTarget,
} from '../dist/rescue.mjs';
import { courseScale, layoutState, standardScale } from '../dist/scale.mjs';
import { nearbyBlocks, urbanContact } from '../dist/urban.mjs';
import { steer } from './sticks.mjs';

const topSpeeds = [80, 142];
const settings = (changes) => ({ ...defaults, course: 'rescue', start: 'hover', ...changes });

// Holds a point in layout units with the two sticks. `speed` is the limit in m/s.
function steerTo(s, o, { x, y, z }, speed) {
  const dx = x * s.scale - s.x,
    dz = z * s.scale - s.z,
    distance = Math.max(0.01, Math.hypot(dx, dz));
  const pace = Math.min(speed, Math.sqrt(3.6 * distance), distance * 0.8);
  const climb = Math.max(-4, Math.min(0.8 * speed, 1.2 * (y * s.scale - s.y)));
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
// The corners on the way from the clinic to each patient, with a height of 8 if there is no other.
// The pillars of a bridge are in the middle of its street, so the way passes beside them.
const ways = [
  [[{ x: 0, z: 472 }]],
  [
    [{ x: 0, z: 436.5 }],
    [
      { x: 0, z: 48.5 },
      { x: 108, z: 48.5 },
    ],
  ],
  [
    [
      { x: 72, z: 184 },
      { x: 72, z: 336.5 },
      { x: 108, z: 336.5 },
    ],
    [
      { x: 72, z: 184 },
      { x: 72, z: 1 },
    ],
    [
      { x: -72, z: 184, y: 66 },
      { x: -72, z: 235, y: 66 },
    ],
  ],
];
const hoverOver = ({ x, z, roof = 0 }) => ({ x, z, y: roof + 6 });
// Returns the time of each trip, from the start or a hand-over to the next hand-over.
function flyMission(o, speed, order = rescues[o.level - 1].stops.map((_, i) => i)) {
  const s = spawn(o),
    trips = [];
  const at =
    ({ x, y = 8, z }) =>
    () =>
      Math.hypot(s.x - x * s.scale, s.y - y * s.scale, s.z - z * s.scale) < 2.5;
  const follow = (path) => {
    for (const p of path) flyTo(s, o, { y: 8, ...p }, speed, at(p));
  };
  // A longer course on the Original top speed needs a faster pilot for the same clock.
  speed *= s.scale / standardScale;
  const crossing = { x: 0, z: 184 };
  if (o.level === 3) follow([crossing]);
  for (const i of order) {
    const { clinic, stops } = rescues[o.level - 1],
      way = ways[o.level - 1][i],
      { since, patient } = s.rescue;
    follow(way);
    flyTo(s, o, hoverOver(stops[i]), speed, () => s.rescue.aboard);
    if (s.rescue.aboard) assert.equal(s.rescue.stop, stops[i]);
    follow([...way].reverse());
    flyTo(s, o, hoverOver(clinic), speed, () => s.rescue.patient > patient);
    trips.push((s.complete ? s.time : s.rescue.since) - since);
  }
  return { s, trips };
}
// Puts the drone at the first patient before the flight starts.
function atPatient(changes, height, dx = 0) {
  const o = settings(changes),
    s = spawn(o),
    { x, z, roof } = rescueTarget(s.rescue, s.level);
  Object.assign(s, { x: (x + dx) * s.scale, y: (roof + height) * s.scale, z: z * s.scale });
  return [s, o];
}

const orders = {
  1: [[0]],
  2: [[0, 1]],
  3: [
    [0, 1, 2],
    [0, 2, 1],
    [1, 0, 2],
    [1, 2, 0],
    [2, 0, 1],
    [2, 1, 0],
  ],
};
for (const [level, speed] of [
  [1, 7],
  [2, 9],
  [3, 12],
])
  for (const topSpeed of topSpeeds)
    for (const order of orders[level])
      test(`${levels[level - 1]} at ${topSpeed} km/h: the sticks bring every patient home in time in the order ${order}`, (t) => {
        const { s, trips } = flyMission(settings({ level, topSpeed }), speed, order);
        t.diagnostic(trips.map((x) => x.toFixed(1)).join(' '));
        assert.equal(s.crash, '');
        assert.ok(s.complete);
        assert.equal(s.bump.hull, 100);
        assert.equal(s.rescue.patient, order.length);
      });

// Distances from a place to the nearest solid in a range of heights.
function gapTo({ x, z }, low, high) {
  let gap = Infinity;
  nearbyBlocks(x, z, 60, ({ solids }) => {
    for (const b of solids) {
      if (b.base >= high || b.height <= low) continue;
      const dx = Math.max(b.x0 - x, x - b.x1, 0),
        dz = Math.max(b.z0 - z, z - b.z1, 0);
      gap = Math.min(gap, Math.hypot(dx, dz));
    }
  });
  return gap;
}
test('the circles and the launch are clear of the city', () => {
  for (const { stops, clinic, radius, ceiling } of rescues)
    for (const place of [clinic, ...stops]) {
      const { roof = 0 } = place,
        free = gapTo(place, roof, roof + ceiling + 2);
      assert.ok(free >= (place.radius ?? radius) + 0.4, `${free} at ${place.x} ${place.z}`);
      // Only the patient under a bridge has something above the circle.
      const covered = gapTo(place, roof, Infinity) < (place.radius ?? radius);
      assert.equal(covered, place.place === 'under a bridge');
    }
  assert.ok(gapTo(launch, 0, Infinity) > 10);
});

test('the circle on a roof is on one tower', () => {
  const { stops, radius } = rescues[2];
  const { x, z, roof } = stops.find((stop) => stop.roof);
  const tower = [];
  nearbyBlocks(x, z, 0, ({ solids }) => {
    for (const b of solids)
      if (b.x0 <= x - radius && b.x1 >= x + radius && b.z0 <= z - radius && b.z1 >= z + radius)
        tower.push(b.height);
  });
  assert.deepEqual(tower, [roof]);
});

test('no patient is on a straight street from the clinic', () => {
  for (const { clinic, stops } of rescues)
    for (const stop of stops) {
      const height = 8;
      let hidden = false;
      for (let t = 0; t <= 1 && !hidden; t += 0.005)
        hidden = !!urbanContact({
          x: clinic.x + t * (stop.x - clinic.x),
          y: height,
          z: clinic.z + t * (stop.z - clinic.z),
        });
      assert.ok(hidden, `${stop.place} ${stop.x} ${stop.z}`);
    }
});

test('on Hard the nearest waiting patient is the target and all who wait have a marker', () => {
  const o = settings({ level: 3 }),
    s = spawn(o),
    { stops } = rescues[2];
  assert.equal(patientMarkers(s.rescue, 3).length, 3);
  for (const stop of stops) {
    Object.assign(s, {
      x: stop.x * s.scale,
      y: (stop.roof ?? 0) * s.scale + 4,
      z: stop.z * s.scale,
    });
    advance(s, o);
    assert.equal(s.rescue.stop, stop);
  }
  const first = flyMission(o, 12, [2]).s;
  const left = patientMarkers(first.rescue, 3).map(({ place }) => place);
  assert.deepEqual(left, ['under a bridge', 'in an alley']);
  assert.equal(patientMarkers(spawn(settings({ level: 2 })).rescue, 2).length, 1);
});

test('a pilot can land on the roof and take the patient aboard', () => {
  for (const topSpeed of topSpeeds) {
    const o = settings({ level: 3, topSpeed }),
      s = spawn(o),
      { x, z, roof } = rescues[2].stops[2];
    Object.assign(s, { x: x * s.scale, y: roof * s.scale + 1, z: z * s.scale });
    s.input.thr = s.motor = 0.24;
    for (let i = 0; i < 5 / step; i++) {
      if (i % 24 === 0) steer(s, o, -s.vx, 2 * (-1 - s.vy), -s.vz);
      if (s.ground) s.input.thr = 0;
      advance(s, o);
    }
    assert.ok(s.ground && s.rescue.aboard);
    assert.ok(Math.abs(s.y - roof * s.scale - 0.14) < 0.01);
    assert.ok(Math.abs(navigation(s, 'rescue').height - 0.14) < 0.01);
    assert.equal(s.bump.hull, 100);
  }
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
  const [s, o] = atPatient({ level: 3 }, 6, 7),
    { x, z, roof, radius } = rescueTarget(s.rescue, 3),
    inside = { x: x + 7, y: roof + 6, z },
    outside = { x: x + radius + 4, y: roof + 6, z };
  flyTo(s, o, inside, 2, () => s.rescue.hold > 1);
  flyTo(s, o, outside, 3, () => !recovery(layoutState(s)).inside);
  const { hold } = s.rescue;
  assert.ok(hold > 1 && hold < holdSeconds);
  flyTo(s, o, outside, 2, () => false, 2);
  assert.equal(s.rescue.hold, hold);
  const cue = rescueCue(layoutState(s), recovery(layoutState(s)), '5');
  assert.match(cue, /^Back into the circle/);
  flyTo(s, o, inside, 2, () => s.rescue.aboard);
  assert.ok(s.rescue.aboard);
});

test('the distance points to the clinic after a recovery and to the next patient after a hand-over', () => {
  const o = settings({ level: 2 }),
    { stops, clinic, seconds } = rescues[1];
  const [s] = atPatient({ level: 2 }, 6);
  const range = () => navigation(s, 'rescue').range;
  const from = ({ x, z }) => Math.hypot(x * s.scale - s.x, z * s.scale - s.z);
  assert.equal(range(), from(stops[0]));
  flyTo(s, o, hoverOver(stops[0]), 9, () => s.rescue.aboard);
  assert.equal(range(), from(clinic));
  assert.ok(
    patientTime(s) < seconds - holdSeconds + 0.1,
    'The clock continues after the recovery.',
  );
  const start = ways[1][0][0];
  flyTo(s, o, { ...start, y: 8 }, 9, () => Math.hypot(s.x, s.z - start.z * s.scale) < 2.5);
  flyTo(s, o, hoverOver(clinic), 9, () => !s.rescue.aboard);
  assert.equal(range(), from(stops[1]));
  assert.equal(patientTime(s), seconds);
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
    return rescueCue(layoutState(body), recovery(layoutState(body)), '8.4');
  };
  assert.equal(cue({ z: 0 }), 'Fly to the patient around the corner');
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

test('the cues name the place of the patient and the way onto a roof or under a bridge', () => {
  const s = spawn(settings({ level: 3 })),
    [bridge, alley, roof] = rescues[2].stops;
  const cue = (stop, changes) => {
    const body = {
      ...s,
      vx: 0,
      vy: 0,
      vz: 0,
      x: stop.x * s.scale,
      z: stop.z * s.scale,
      ...changes,
    };
    body.rescue = { ...s.rescue, stop, ...changes.rescue };
    return rescueCue(layoutState(body), recovery(layoutState(body)), '5');
  };
  assert.equal(cue(alley, { z: 200 }), 'Nearest patient: in an alley');
  assert.equal(
    cue(roof, { z: 300, y: 60, rescue: { waiting: [roof] } }),
    'Fly to the patient on a roof',
  );
  assert.equal(cue(roof, { x: -72 * s.scale, y: 5 }), 'Climb to the roof');
  assert.equal(cue(bridge, { y: 20 }), 'Go under the bridge · Below 5 m');
});

test('the mission text gives the limits of the level', () => {
  for (const topSpeed of topSpeeds)
    for (const level of [1, 2, 3]) {
      const { tip, task } = missionCopy('rescue', level, courseScale({ topSpeed }));
      assert.ok(tip.includes(`${rescues[level - 1].speed} m/s or less`));
      assert.match(
        task,
        [/within 02:25\.$/, /within 01:30 each\.$/, /any order\. You have 01:15 for each\.$/][
          level - 1
        ],
      );
      assert.doesNotMatch(tip + task, /[{}]/);
    }
});
