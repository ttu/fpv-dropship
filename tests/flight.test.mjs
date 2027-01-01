import { layoutState } from '../dist/scale.mjs';
import { flyTo, steer, stickFor } from './sticks.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { advance, spawn, step, defaults, axesFor, rad, thrust, rates } from '../dist/flight.mjs';
import { bendCue, canyonTurn, passCenter, passes } from '../dist/defence.mjs';
import { areaWarning } from '../dist/bounds.mjs';
import { clearance, cliffWarning, groundHeight, terrainWarning } from '../dist/terrain.mjs';
import { contact, approach, landingFloor } from '../dist/missions.mjs';

const near = (x, y, tol = 1e-6) => assert.ok(Math.abs(x - y) < tol, `${x} differs from ${y}`);
function fly(course, commands = [], duration = 16, settings = {}, stopAtContact = false) {
  const o = { ...defaults, course, ...settings },
    s = spawn(o);
  for (let tick = 0; tick < duration / step && !s.complete && !s.crash; tick++) {
    for (const [t, i] of commands) if (tick === Math.round(t / step)) Object.assign(s.input, i);
    advance(s, o);
    if (stopAtContact && s.bump.count) break;
  }
  return s;
}
test('Mode 2 and rate curves', () => {
  assert.deepEqual(axesFor(2), ['yaw', 'thr', 'roll', 'pitch']);
  const o = { ...defaults, dead: 0 };
  near(rates(0, 0, o), 0);
  near(rates(1, 0, o), 650);
  near(rates(-1, 2, o), -500);
  near(rates(0.5, 0, o), 60 + 530 * (0.55 / 64 + 0.45 / 4));
  near(rates(-1, 0, { ...o, model: 'betaflight' }), -200 / 0.3);
  near(rates(0.02, 0, defaults), 0);
});
test('neutral lift, inverted thrust and zero-stick attitude retention', () => {
  near(thrust(0.32, defaults), 1);
  near(thrust(1, defaults), 5.5);
  const hover = fly('free', [], 8, { start: 'hover' });
  near(hover.y, 3.55 * hover.scale);
  const states = [1.0, 1.3].map((d) =>
    fly(
      'free',
      [
        [0, { roll: 0.4 }],
        [0.22, { roll: 0 }],
      ],
      d,
      { start: 'hover' },
    ),
  );
  assert.ok(states[0].vx > 0 && states[0].up[1] < 0.98);
  near(states[0].up[0], states[1].up[0]);
  const flipped = fly(
    'free',
    [
      [0, { roll: 1 }],
      [180 / 650, { roll: 0 }],
    ],
    0.57,
    { start: 'hover' },
  );
  assert.ok(flipped.up[1] < -0.985 && flipped.vy < -5);
  const cut = fly('free', [[0, { thr: 0 }]], 0.5, { start: 'hover' });
  assert.ok(cut.vy < -4 && cut.y < 2.8);
});
test('pitch forward accelerates and yaw right rotates clockwise', () => {
  const s = fly(
    'free',
    [
      [0, { pitch: 0.3 }],
      [0.3, { pitch: 0 }],
    ],
    0.8,
    { start: 'hover' },
  );
  assert.ok(s.fwd[1] < 0 && s.vz > 0);
  const y = fly('free', [[0, { yaw: 0.5 }]], 0.5, { start: 'hover' });
  assert.ok(y.fwd[0] > 0.5);
  near(y.x, spawn({ ...defaults, course: 'free', start: 'hover' }).x);
  near(y.y, 3.55 * y.scale);
  near(Math.hypot(...y.q), 1);
});
test('Meridian blocks a straight run at cruise height', () => {
  const s = fly('port', [], 16, {}, true);
  assert.equal(s.bump.reason, 'Terrain impact');
  assert.ok(!s.crash && s.bump.hull < 100);
});
function landing(s, o) {
  const { dx, dz } = approach(layoutState(s), o.course);
  const brake = (error, v) => Math.max(-5, Math.min(5, error - 1.9 * v));
  const height = s.y - landingFloor(s, o.course),
    down = Math.min(3.2, 0.65 + height * 0.26);
  steer(s, o, brake(dx * s.scale, s.vx), (-down - s.vy) * 1.8, brake(dz * s.scale, s.vz));
}
test('Kestrel starts at rest, and a pilot lands with the sticks on each level', () => {
  for (const level of [1, 2, 3]) {
    const o = { ...defaults, course: 'pad', level },
      s = spawn(o);
    for (const start of ['pad', 'cruise', 'hover']) {
      const hover = fly('pad', [], 3, { level, start });
      assert.ok(!hover.ground && !hover.crash);
      near(hover.y, s.y);
      near(hover.vy, 0);
      near(hover.x, s.x);
      near(hover.z, s.z);
    }
    const offset = approach(layoutState(s), o.course).offset;
    assert.ok(offset > [70, 85, 100][level - 1]);
    for (let i = 0; i < 60 / step && !s.complete && !s.crash; i++) {
      const { dx, dz, overPad } = approach(layoutState(s), o.course);
      if (i % 24 === 0) {
        if (overPad) landing(s, o);
        else steer(s, o, flyTo(dx * s.scale, s.vx), -2 * s.vy, flyTo(dz * s.scale, s.vz));
      }
      if (level === 1) assert.equal(s.input.roll, 0);
      advance(s, o);
    }
    assert.ok(s.complete, s.crash);
    assert.ok(approach(layoutState(s), 'pad').offset < 2);
  }
});
test('Hard landing limits are enforced independently', () => {
  for (let [vx, vy, tilt, reason] of [
    [4.5, -1, 0, 'Too much drift'],
    [0, -3, 0, 'Hard landing'],
    [0, -1, 29, 'Excessive tilt'],
  ]) {
    const s = {
      ...spawn({ ...defaults, course: 'pad', topSpeed: 142, level: 3 }),
      time: 1,
      x: 8,
      y: 0.139,
      z: 81,
      vx,
      vy,
      vz: 0,
      up: [0, Math.cos(tilt * rad), 0],
    };
    contact(s, 'pad', 81, step);
    assert.equal(s.bump.reason, reason);
    assert.ok(!s.crash && !s.complete);
  }
});
test('training gates register once, in order', () => {
  let s = fly('circuit', [], 4);
  assert.equal(s.next, 2);
  assert.ok(s.started);
  assert.ok(!s.crash);
});

test('Sable Colony starts in free descent and needs active piloting', () => {
  for (const start of ['pad', 'cruise', 'hover']) {
    const s = fly('descent', [], 0, { start });
    near(s.y, 332 * s.scale);
    near(s.z, -680 * s.scale);
    near(s.vy, -4.5);
    near(s.vz, 10);
    assert.ok(!s.ground);
  }
});
test('a flight without stick input clears at most one gate to Sable Colony and loses its hull', () => {
  for (const level of [1, 2, 3])
    for (const topSpeed of [80, 142])
      for (const start of ['pad', 'cruise', 'hover']) {
        const s = fly('descent', [], 90, { level, topSpeed, start });
        assert.ok(s.defence.cleared <= 1, `cleared ${s.defence.cleared} on level ${level}`);
        assert.equal(s.crash, 'Hull destroyed');
      }
});
// Projects a point as the camera does on a 360x740 phone, in pixels from the middle of the view.
function onPhone(s, o, p) {
  const tilt = o.tilt * rad,
    f = (360 * 1.31) / (2 * Math.tan((o.view * rad) / 2)),
    to = [p.x - s.x, p.y - s.y, p.z - s.z],
    along = (axis) => axis.reduce((sum, v, i) => sum + v * to[i], 0),
    up = along(s.up),
    ahead = along(s.fwd),
    depth = ahead * Math.cos(tilt) + up * Math.sin(tilt);
  return {
    depth,
    x: (f * along(s.right)) / depth,
    y: (f * (up * Math.cos(tilt) - ahead * Math.sin(tilt))) / depth,
  };
}
// Follows the gates with the sticks, then lands. `move` changes the route, for a pilot who misses.
function pilotDescent(o, { move = (g) => g, each = () => {} } = {}) {
  const s = spawn(o);
  const points = [
    { x: s.x, y: s.y, z: s.z },
    ...s.defence.gates
      .map(move)
      .map((g) => ({ x: g.x * s.scale, y: g.y * s.scale, z: g.z * s.scale })),
  ];
  function line(z) {
    const n = points.findIndex((g) => g.z >= z);
    if (n === 0) return points[0].x;
    if (n === -1) return points.at(-1).x;
    const a = points[n - 1],
      b = points[n];
    const t = (z - a.z) / (b.z - a.z);
    return a.x + (b.x - a.x) * (0.5 - 0.5 * Math.cos(t * Math.PI));
  }
  for (let i = 0; i < 110 / step && !s.complete && !s.crash; i++) {
    if (i % 24 === 0) {
      const j = s.defence.next;
      if (j === s.defence.gates.length) {
        const { dx, dz, overPad } = approach(layoutState(s), o.course);
        // Glide to the pad first. The colony is close below.
        if (overPad) landing(s, o);
        else
          steer(
            s,
            o,
            flyTo(dx * s.scale, s.vx),
            2 * (10 * s.scale - s.y) - 2.8 * s.vy,
            flyTo(dz * s.scale, s.vz),
          );
      } else {
        const a = points[j],
          b = points[j + 1];
        const slope = (b.y - a.y) / (b.z - a.z);
        const target = a.y + slope * (s.z - a.z);
        const x = (t) => line(s.z + (t + 0.1) * s.vz);
        const vx = (x(0.6) - x(-0.6)) / 1.2;
        const ax = (x(0.6) + x(-0.6) - 2 * x(0)) / 0.36;
        steer(
          s,
          o,
          ax + 2 * (x(-0.1) - s.x) + 2.6 * (vx - s.vx),
          2 * (target - s.y) + 2.6 * (slope * s.vz - s.vy),
          11 * Math.sqrt(s.scale) - s.vz,
        );
      }
    }
    const { next } = s.defence;
    advance(s, o);
    each(s, s.defence.next > next ? s.defence.gates[next + 1] : undefined);
  }
  return s;
}
// True if no ground hides the point, in layout units, from the drone.
function inSight(s, o, p) {
  for (let t = 0; t < 1; t += 0.02) {
    const at = (axis) => s[axis] + t * (p[axis] * s.scale - s[axis]);
    if (groundHeight(s, o.course, at('x'), at('z')) > at('y')) return false;
  }
  return true;
}
test('flights through all fourteen windows can touch down at every level', () => {
  for (const level of [1, 2, 3]) {
    const o = { ...defaults, course: 'descent', level };
    const s = pilotDescent(o, {
      each(s, following) {
        assert.equal(areaWarning(s), '');
        if (!following) return;
        const gate = `level ${level}, gate ${s.defence.next + 1}`,
          { depth, x, y } = onPhone(layoutState(s), o, following);
        // The instruments start 140 px below the middle of the view.
        assert.ok(depth > 0 && Math.abs(x) < 180 && Math.abs(y) < 140, gate);
        assert.ok(inSight(s, o, following), gate);
      },
    });
    assert.equal(s.bump.count, 0);
    const a = approach(layoutState(s), 'descent');
    assert.equal(s.defence.cleared, 14);
    assert.equal(s.defence.hull, 100);
    assert.ok(s.complete, s.crash);
    assert.ok(a.offset < 2);
    assert.ok(s.touchdownSpeed < a.limit && a.drift < a.driftLimit);
  }
});
test('a pilot who misses a canyon gate can clear the next one or land', () => {
  for (const topSpeed of [80, 142])
    for (const level of [1, 2, 3]) {
      const o = { ...defaults, course: 'descent', level, topSpeed };
      const routes = {
        // Wide of the last gate before the canyon.
        wide: [1, (g, i) => (i === 9 ? { ...g, x: g.x + 30 } : g)],
        ...Object.fromEntries(
          // Above one gate in the canyon. The last one is missed below it, out of the lock.
          [10, 11, 12, 13].map((n) => [
            `gate ${n + 1}`,
            [1, (g, i) => (i === n ? { ...g, y: n === 13 ? 7 : g.y + g.halfHeight + 4 } : g)],
          ]),
        ),
        // Below all gates in the canyon.
        low: [3, (g, i) => (i > 10 ? { ...g, y: 8 } : g)],
      };
      for (const [name, [missed, move]] of Object.entries(routes)) {
        const s = pilotDescent(o, { move }),
          label = `${name}, level ${level}, ${topSpeed} km/h: ${s.crash}`;
        assert.ok(s.complete, label);
        assert.equal(s.defence.cleared, 14 - missed, label);
      }
    }
});
test('a pilot who does not turn in the canyon hits a wall, and the warning names the turn', () => {
  for (const level of [1, 2, 3])
    for (const side of [-1, 1]) {
      const o = { ...defaults, course: 'descent', level };
      let hit, cue;
      const s = pilotDescent(o, {
        move: (g, i) => (i > 10 ? { ...g, x: g.x + side * 40 } : g),
        each(s) {
          if (hit) return;
          if (s.bump.count) hit = { reason: s.bump.reason, z: s.z / s.scale };
          else if (terrainWarning(s, 'descent')) cue = canyonTurn(layoutState(s));
        },
      });
      assert.equal(hit.reason, 'Terrain impact');
      assert.ok(hit.z > 38 && hit.z < 143 && s.defence.hull < 100);
      assert.equal(cue, side > 0 ? 'Bank left' : 'Bank right');
    }
});
test('colony obstacles block landing but survivable hard contacts count', () => {
  for (const [x, y, z, vy, vx, reason] of [
    [-1, 5, 225, -1, 0, 'Colony collision'],
    [27, 0.13, 236, -3, 0, 'Hard landing'],
    [27, 0.13, 236, -1, 5, 'Too much drift'],
    [27, 0.13, 249, -1, 0, 'Outside Pad 07'],
  ]) {
    const s = {
      ...spawn({ ...defaults, course: 'descent', topSpeed: 142, level: 3 }),
      time: 1,
      x,
      y,
      z,
      vx,
      vy,
      vz: 0,
      up: [0, 1, 0],
    };
    contact(s, 'descent', z, step);
    assert.equal(s.bump.reason, reason);
    assert.ok(!s.crash);
    assert.equal(!!s.complete, reason === 'Hard landing' || reason === 'Too much drift');
  }
});

test('banking through the first sector of Shadow Pass avoids the hillside', () => {
  const s = fly(
    'valley',
    [
      [2, { roll: -0.2 }],
      [2.12, { roll: 0 }],
      [7, { roll: 0.2 }],
      [7.32, { roll: 0 }],
      [17, { roll: -0.2 }],
      [17.2, { roll: 0 }],
    ],
    23.2,
    { topSpeed: 142 },
  );
  assert.ok(!s.crash && s.z >= 292);
  assert.equal(s.defence.hull, 100);
  // Missing the right turn now takes the ship into the hillside.
  assert.equal(fly('valley', [], 25, { topSpeed: 142 }, true).bump.reason, 'Terrain impact');
});
function bankThroughBends(s, o, route = (z) => passCenter(z, s.level), height = 12.95) {
  const x = (t) => s.scale * route((s.z + s.vz * (t + 0.1)) / s.scale);
  const dt = 0.6,
    velocity = (x(dt) - x(-dt)) / (2 * dt),
    accel = (x(dt) + x(-dt) - 2 * x(0)) / (dt * dt);
  const ax = accel + 2.6 * (velocity - s.vx) + 2.4 * (x(-0.1) - s.x) + s.vx * 0.27;
  const ay = (height * s.scale - s.y) * 2 - 2.7 * s.vy;
  // Pitch back for the tighter bends so lateral acceleration stays manageable.
  if (o.course === 'valley' && s.scale < 1) {
    steer(s, o, ax - s.vx * 0.27, ay, 1.8 * (13.6 * s.scale - s.vz));
    return;
  }
  const bank = Math.atan2(ax, (9.81 + ay) / 0.95);
  const rate = ((bank - Math.asin(s.up[0])) * 5.2) / rad;
  const normal = s.vx * s.up[0] + s.vy * s.up[1] + s.vz * s.up[2];
  const lift = (9.81 + ay + 0.27 * s.vy) / s.up[1] + normal * (0.082 + 0.017 * Math.abs(normal));
  s.input.roll = Math.sign(rate) * stickFor((v) => rates(v, 0, o), Math.abs(rate));
  s.input.thr = stickFor((v) => thrust(v, o), lift / 9.81);
}
test('the tighter bends can be flown without radar or terrain contact on both presets', () => {
  for (const topSpeed of [80, 142])
    for (const level of [1, 2, 3]) {
      const o = { ...defaults, course: 'valley', level, topSpeed },
        s = spawn(o);
      const straight = fly('valley', [], 8, { level, topSpeed }, true);
      if (level > 1) assert.equal(straight.bump.reason, 'Terrain impact');
      if (level > 1) assert.ok(straight.z < passes[level - 1].bends[0].z * straight.scale);
      for (let i = 0; i < 220 / step && !s.complete && !s.crash; i++) {
        if (i % Math.round(0.1 / step) === 0) bankThroughBends(s, o);
        advance(s, o);
        assert.equal(areaWarning(s), '');
        assert.ok(
          !s.defence.exposed && clearance(s, 'valley') > s.scale,
          JSON.stringify({
            level,
            y: s.y,
            z: s.z,
            x: s.x,
            crash: s.crash,
            exposed: s.defence.exposed,
          }),
        );
      }
      assert.ok(s.complete, s.crash);
      assert.equal(s.defence.hull, 100);
      assert.ok(s.z >= passes[level - 1].exit.z * s.scale);
    }
});
test('the bend text never points against the next arrows on the walls', () => {
  for (const level of [1, 2, 3]) {
    const o = { ...defaults, course: 'valley', level },
      s = spawn(o),
      seen = new Set();
    for (let i = 0; i < 220 / step && !s.complete && !s.crash; i++) {
      if (i % Math.round(0.1 / step) === 0) {
        bankThroughBends(s, o);
        const cue = bendCue(layoutState(s)),
          arrows = passes[level - 1].markers.find(({ z }) => z * s.scale > s.z),
          bank = /Bank (left|right)/.exec(cue)?.[1];
        if (bank) seen.add(bank);
        if (bank && arrows) assert.equal(bank, arrows.turn < 0 ? 'left' : 'right', cue);
      }
      advance(s, o);
    }
    assert.ok(s.complete, s.crash);
    assert.equal(seen.size, 2);
  }
});
test('the cliff warning names the side of the cliff that the drone hits', () => {
  const sides = new Set();
  for (const topSpeed of [80, 142])
    for (const level of [1, 2, 3])
      for (const roll of [-0.25, 0.25]) {
        const o = { ...defaults, course: 'valley', level, topSpeed },
          s = spawn(o),
          margin = 2.4 * s.scale;
        let cue;
        for (let i = 0; i < 20 / step && !s.bump.count && !s.crash; i++) {
          s.input.roll = s.time > 1 && s.time < 1.25 ? roll : 0;
          cue = cliffWarning(s, margin);
          if (cue) assert.ok(terrainWarning(s, 'valley', margin));
          advance(s, o);
        }
        assert.equal(s.bump.reason, 'Terrain impact');
        const left = s.x / s.scale < passCenter(s.z / s.scale, level);
        assert.equal(cue, left ? 'Cliff left!' : 'Cliff right!');
        sides.add(cue);
        // A pilot who looks back sees the same cliff on the other side.
        s.right = s.right.map((v) => -v);
        assert.equal(cliffWarning(s, margin), left ? 'Cliff right!' : 'Cliff left!');
      }
  assert.equal(sides.size, 2);
});
test('a short climb evades fire, a longer one costs hull and still allows escape', () => {
  const run = (t) =>
    fly(
      'valley',
      [
        [1, { thr: 0.375 }],
        [t, { thr: 0.322 }],
        [t * 2 - 1, { thr: 0.348 }],
        [12, { roll: 0.2 }],
        [12.15, { roll: 0 }],
      ],
      23.2,
      { topSpeed: 142 },
    );
  for (const [t, hull] of [
    [4.5, 100],
    [5.6, 100],
    [6, 75],
    [6.8, 50],
  ]) {
    const s = run(t);
    assert.ok(!s.crash && s.z >= 292);
    assert.equal(s.defence.hull, hull);
    assert.ok(!s.defence.exposed);
  }
});
test('sustained radar contact destroys the ship and retry restores the hull', () => {
  const s = fly('valley', [[0, { thr: 0.38 }]], 20);
  assert.equal(s.crash, 'Hull destroyed');
  assert.equal(s.defence.hits, 4);
  assert.equal(s.defence.hull, 0);
  assert.equal(fly('valley', [], 0).defence.hull, 100);
});

test('both routes around the summits are flyable on the sticks at each difficulty', () => {
  for (const level of [1, 2, 3])
    for (const side of [-1, 1]) {
      const o = { ...defaults, course: 'port', level },
        s = spawn(o);
      const points = [
        [0, 0],
        [128, side * 70],
        [232, 0],
        [336, side * 70],
        [464, 4],
        [592, 16 + side * 72],
        [704, 40],
        [832, 16 + side * 70],
        [944, -24],
        [1056, -32 + side * 72],
        [1168, -40],
        [1296, -16 + side * 71],
        [1408, 8],
        [1536, 16 + side * 72],
        [1664, 32],
        [1792, 32],
      ];
      function route(z) {
        for (let i = 1; i < points.length; i++) {
          const [a, b] = points[i - 1],
            [u, v] = points[i];
          if (z < u) return b + (v - b) * (0.5 - 0.5 * Math.cos((Math.PI * (z - a)) / (u - a)));
        }
        return 32;
      }
      for (let i = 0; i < 300 / step && !s.complete && !s.crash; i++) {
        if (i % 24 === 0) bankThroughBends(s, o, route, 34);
        advance(s, o);
        assert.equal(areaWarning(s), '');
        assert.ok(
          clearance(s, 'port') > 6 * s.scale,
          JSON.stringify({ level, side, y: s.y, z: s.z, x: s.x, crash: s.crash }),
        );
      }
      assert.ok(s.complete, s.crash);
      assert.ok(s.time < 168);
    }
});
