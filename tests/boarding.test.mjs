import test from 'node:test';
import assert from 'node:assert/strict';
import { advance, spawn, step, defaults, rad } from '../dist/flight.mjs';
import { areaWarning } from '../dist/bounds.mjs';
import { hides } from '../dist/scenery.mjs';
import { steer } from './sticks.mjs';
import {
  checkConvoy,
  boardingCue,
  runs,
  wayfarer,
  flagship,
  speedScale,
  escortAt,
  gapTiming,
} from '../dist/boarding.mjs';
import { beginImpact, beginBreach, advanceImpact } from '../dist/impact.mjs';
import { navigation } from '../dist/navigation.mjs';

const opts = { ...defaults, course: 'carrier' };
const escorts = (run) => run.objects.filter((b) => b.type === 'escort');
// The box of one part of a crossing ship, in the course, at a time.
function crossingBox(ship, part, time) {
  const p = escortAt(ship, time),
    [a, b] = [part.z0, part.z1].map((z) => p.x + p.side * z);
  return {
    x0: Math.min(a, b),
    x1: Math.max(a, b),
    base: p.y + part.base,
    height: p.y + part.height,
    z0: p.z + part.x0,
    z1: p.z + part.x1,
  };
}
const crossingBoxes = (ship, time) => ship.solids.map((part) => crossingBox(ship, part, time));
// What the drone hits at a point of the course, in layout units.
function strikeAt(tier, time, { x, y, z }) {
  const s = spawn({ ...opts, level: tier + 1 });
  Object.assign(s, { time, x: x * s.scale, y: y * s.scale, z: z * s.scale });
  checkConvoy(s, s.z);
  return s.bump.reason;
}
test('Wayfarer and Shadow Pass respond identically to the same acro sticks', () => {
  for (const start of ['cruise', 'hover'])
    for (const model of ['actual', 'betaflight']) {
      const o = { ...opts, start, model, hover: 38, power: 4.7, tilt: 27 };
      const pass = { ...o, course: 'valley' },
        a = spawn(o),
        b = spawn(pass);
      // Align the origins so the same maneuver has identical coordinates.
      a.y = b.y;
      for (const input of [
        {},
        { roll: 0.22, pitch: 0.16 },
        { yaw: 0.34, thr: 0.46 },
        { roll: -0.2, thr: 0.39 },
        {},
      ]) {
        for (const s of [a, b]) Object.assign(s.input, { pitch: 0, roll: 0, yaw: 0 }, input);
        for (let i = 0; i < 60; i++) {
          advance(a, o);
          advance(b, pass);
        }
        assert.ok(!a.crash && !b.crash);
        for (const k of ['x', 'y', 'z', 'vx', 'vy', 'vz', 'motor', 'q'])
          assert.deepEqual(a[k], b[k]);
      }
    }
});
test('a level Wayfarer hover needs throttle and can fall below the launch plane', () => {
  const o = { ...opts, start: 'hover' },
    s = spawn(o);
  assert.ok(Math.abs(s.input.thr - o.hover / 100) < 1e-8);
  for (let i = 0; i < 2 / step; i++) advance(s, o);
  assert.ok(Math.abs(s.y) < 1e-8 && s.z === 0);
  s.input.thr = 0;
  for (let i = 0; i < 0.5 / step; i++) advance(s, o);
  assert.ok(s.vy < -4 && s.y < -0.8 && !s.ground && !s.crash);
  s.input.thr = 0.65;
  for (let i = 0; i < 1 / step; i++) advance(s, o);
  assert.ok(s.vy > 0 && s.z === 0 && !s.crash);
});
test('bypassing the moving convoy above the patrols still costs four hits', () => {
  for (const level of [1, 2, 3]) {
    const o = { ...opts, level, start: 'pad' },
      s = spawn(o);
    assert.ok(!s.ground && s.vz > 0);
    assert.equal(navigation(s, 'carrier').kmh, 25.2);
    s.x = 120 * s.scale;
    s.y = 80 * s.scale;
    for (let i = 0; i < 50 / step && !s.crash; i++) advance(s, o);
    assert.equal(s.crash, 'Hull destroyed');
    assert.equal(s.defence.hits, 4);
    assert.equal(s.defence.next, 4);
    assert.ok(s.y > 70 * s.scale);
    const fx = beginImpact(s, 'carrier');
    advanceImpact(fx, 0.1);
    assert.ok(fx.body.y > s.y);
    assert.equal(s.complete, undefined);
  }
});
test('a ram requires forward closing speed at the marked hatch', () => {
  for (const level of [1, 2, 3]) {
    const { ram, end, width, height } = runs[level - 1],
      o = { ...opts, level };
    function hit(dx, dy, kmh, side = 0) {
      const s = spawn(o),
        p = wayfarer(step, level);
      Object.assign(s, {
        time: step,
        x: (p.x + dx) * s.scale,
        y: (p.y + dy) * s.scale,
        z: end * s.scale,
        vz: kmh / speedScale,
        vx: side,
      });
      checkConvoy(s, s.z - 0.005);
      return s;
    }
    const slow = hit(0, 0, ram - 0.1, 15);
    assert.equal(slow.bump.reason, 'Ram too slow');
    assert.ok(!slow.crash && !slow.complete && slow.vz < 0);
    assert.equal(Math.floor(slow.bump.speed), ram - 1);
    assert.equal(hit(width + 0.1, 0, ram + 10).bump.reason, 'Hull strike');
    assert.equal(hit(0, height + 0.1, ram + 10).bump.reason, 'Hull strike');
    assert.equal(hit(50, 0, ram + 10).bump.reason, 'Hull strike');
    assert.equal(hit(170, 20, ram + 10).bump.reason, 'Hull strike');
    assert.equal(hit(172, 0, ram + 10).crash, 'Missed approach');
    // The drone hits each part of the ship up to its visible edge.
    for (const b of flagship) {
      const y = (b.base + b.height) / 2;
      for (const x of [b.x0 + 0.1, b.x1 - 0.1]) {
        if (Math.abs(x) <= width && Math.abs(y) <= height) continue;
        assert.equal(hit(x, y, ram + 10).bump.reason, 'Hull strike');
      }
    }
    // A narrow spar supports each outboard flight deck.
    for (const side of [-1, 1]) {
      assert.equal(hit(side * 92, 8.5, ram + 10).crash, 'Missed approach');
      assert.equal(hit(side * 92, 8.1, ram + 10).bump.reason, 'Hull strike');
    }
    assert.equal(hit(0, 33.5, ram + 10).crash, 'Missed approach');
    assert.equal(hit(0, 65, ram + 10).crash, 'Missed approach');
    assert.equal(ram, [30, 40, 58][level - 1]);
    const win = hit(0, 0, ram);
    assert.ok(Math.abs(win.vz - [300, 400, 580][level - 1] / 36) < 1e-8);
    assert.equal(Math.round(navigation(win, 'carrier').kmh), ram);
    assert.ok(win.complete && !win.crash);
    const fx = beginBreach(win);
    assert.ok(!advanceImpact(fx, 0.2));
    assert.ok(advanceImpact(fx, 1));
    assert.ok(win.complete && !win.crash && fx.boarded);
  }
});
// Use only stick inputs, like the ground course tests. Bank through
// each bend, use throttle for the altitude changes and lead the hatch.
function pilot(level, rush = false, topSpeed = defaults.topSpeed, watch = () => {}) {
  const o = { ...opts, level, topSpeed },
    s = spawn(o),
    run = runs[level - 1],
    k = s.scale;
  const point = (p) => ({ x: p.x * k, y: p.y * k, z: p.z * k });
  const gates = run.gates.map((g) => ({ ...g, ...point(g) })),
    end = run.end * k;
  // Fly straight on until the end of the wreck, then turn to the hatch.
  const wreck = run.objects.find((b) => b.kind === 'wreck');
  const points = [{ x: 0, y: 0, z: 0 }, ...gates, point({ ...wreck, z: wreck.z1 })];
  for (let i = 0; i < 105 / step && !s.crash && !s.complete; i++) {
    if (i % 24 === 0) {
      const n = s.defence.next;
      const pace = [k === 1 ? 17 : 16, k === 1 ? 16 : 15, 11, 14, 14, 14, 14, 14, 12.5, 14, 15];
      const speed = rush
        ? 18 * k
        : n === gates.length
          ? k === 1
            ? 18
            : 19
          : k * (level < 3 ? 8 : pace[n]);
      const target = point(wayfarer(s.time + (end - s.z) / speed, level));
      const follow = (axis) => {
        const pos = (t) => {
          const z = s.z + (t + 0.15) * s.vz;
          let j = points.findLastIndex((p) => p.z <= z);
          if (j < 0) return 0;
          const a = points[j],
            b = points[j + 1] ?? target;
          const k = Math.min(1, (z - a.z) / (b.z - a.z));
          return a[axis] + (b[axis] - a[axis]) * (0.5 - 0.5 * Math.cos(Math.PI * k));
        };
        const x = pos(0),
          before = pos(-0.5),
          after = pos(0.5);
        return (
          4 * (after + before - 2 * x) +
          2.6 * (after - before - s['v' + axis]) +
          2 * (pos(-0.15) - s[axis])
        );
      };
      // Speed up gently, so the camera does not point at the floor of the wreck.
      steer(s, o, follow('x'), follow('y'), Math.min(4, speed - s.vz));
    }
    const next = s.defence.next;
    advance(s, o);
    watch(s);
    if (!rush) assert.equal(areaWarning(s), '');
    if (rush && s.bump.count) break;
    if (next !== s.defence.next && gates[next].patrol)
      assert.ok(
        gapTiming(gates[next], s.time).open,
        JSON.stringify({ level, next, time: s.time, patrol: gates[next].patrol }),
      );
  }
  return s;
}
test('a pilot can time all the patrols and ram the Wayfarer on every level', () => {
  for (const topSpeed of [80, 142])
    for (const level of [1, 2, 3]) {
      const s = pilot(level, false, topSpeed);
      assert.ok(s.complete, s.crash);
      if (level === 3) assert.ok(s.time < runs[2].seconds);
      assert.equal(s.defence.cleared, s.defence.gates.length);
      assert.equal(s.defence.hull, 100);
      assert.equal(s.bump.count, 0);
      assert.ok(boardingCue(s).closing >= runs[level - 1].ram);
    }
});

test('the drone hits the cargo', () => {
  for (const [tier, run] of runs.entries())
    for (const b of run.objects)
      if (b.type === 'cargo') assert.equal(strikeAt(tier, step, b), 'Cargo strike');
});

test('a crossing ship that sweeps across a slow drone hits it and pushes it along', () => {
  for (const [tier, run] of runs.entries())
    for (const ship of escorts(run)) {
      const s = spawn({ ...opts, level: tier + 1 }),
        k = s.scale,
        [hull] = crossingBoxes(ship, ship.transit),
        middle = (lo, hi) => ((lo + hi) / 2) * k;
      // The drone is just inside the face that leads the movement.
      Object.assign(s, {
        time: ship.transit,
        x: ship.vx ? (ship.vx > 0 ? hull.x1 : hull.x0) * k : middle(hull.x0, hull.x1),
        y: ship.vy ? (ship.vy > 0 ? hull.height : hull.base) * k : middle(hull.base, hull.height),
        z: ship.z * k,
        vx: 0,
        vy: 0,
        vz: 0,
      });
      checkConvoy(s, s.z);
      assert.equal(s.bump.reason, 'Escort strike');
      const speed = Math.abs(ship.vx + ship.vy) * k;
      assert.ok(Math.abs(s.bump.speed - speed * speedScale) < 1e-6);
      if (s.defence.hull) assert.ok((s.vx * ship.vx + s.vy * ship.vy) / speed >= speed);
    }
});

const passages = (run) => run.objects.filter((b) => b.type === 'passage');
const at = (x, y, z) => ({ x0: x, x1: x, base: y, height: y, z0: z, z1: z });
const clearView = (run, eye, target) =>
  passages(run).every(({ solids }) => !solids.some((b) => hides(b, eye, target)));
// The camera sees a point if it is on the screen, as in `draw` in view.mjs.
function onScreen(s, [w, h], x, y, z) {
  const tilt = defaults.tilt * rad,
    k = s.scale,
    d = [x - s.x / k, y - s.y / k, z - s.z / k],
    dot = (v) => d[0] * v[0] + d[1] * v[1] + d[2] * v[2],
    up = dot(s.up) * Math.cos(tilt) - dot(s.fwd) * Math.sin(tilt),
    ahead = dot(s.fwd) * Math.cos(tilt) + dot(s.up) * Math.sin(tilt),
    f =
      (w > h ? Math.min(w, h * 2.15) : Math.min(w * 1.31, h)) /
      (2 * Math.tan((defaults.view * rad) / 2)),
    px = w / 2 + (f * dot(s.right)) / ahead,
    py = (w > h ? 0.5 : 0.39) * h - (f * up) / ahead;
  return ahead > 0 && px > 0 && px < w && py > 0 && py < h;
}

test('the drone hits a ship exactly where the ship is', () => {
  for (const [tier, run] of runs.entries()) {
    const ships = [
      ...passages(run).map(({ solids, kind }) => [
        solids,
        step,
        kind === 'wreck' ? 'Wreck strike' : 'Ship strike',
      ]),
      ...escorts(run).map((b) => [crossingBoxes(b, b.transit), b.transit, 'Escort strike']),
    ];
    for (const [solids, time, reason] of ships)
      for (const b of solids) {
        const lows = [b.x0, b.base, b.z0],
          highs = [b.x1, b.height, b.z1];
        for (let axis = 0; axis < 3; axis++)
          for (const end of [0, 1])
            for (const u of [0.1, 0.5, 0.9]) {
              const strike = (gap) => {
                const p = lows.map((low, i) => low + u * (highs[i] - low));
                p[axis] = end ? highs[axis] + gap : lows[axis] - gap;
                const beside = solids.some(
                  (o) =>
                    o !== b &&
                    p[0] > o.x0 - 0.5 &&
                    p[0] < o.x1 + 0.5 &&
                    p[1] > o.base - 0.5 &&
                    p[1] < o.height + 0.5 &&
                    p[2] > o.z0 - 0.5 &&
                    p[2] < o.z1 + 0.5,
                );
                return beside ? null : strikeAt(tier, time, { x: p[0], y: p[1], z: p[2] });
              };
              const near = strike(0.2);
              if (near === null) continue;
              assert.equal(near, reason);
              assert.equal(strike(0.3), '');
            }
      }
  }
});

test('crossing ships and cargo never touch the big ships', () => {
  for (const run of runs)
    for (const b of run.objects) {
      if (b.type === 'passage') continue;
      const reach =
        b.type === 'cargo'
          ? [-b.d / 2, b.d / 2]
          : [Math.min(...b.solids.map((o) => o.x0)), Math.max(...b.solids.map((o) => o.x1))];
      for (const p of passages(run))
        assert.ok(b.z + reach[1] < p.z0 || b.z + reach[0] > p.z1, `${b.type} at ${b.z}`);
    }
});

test('the route lights between the gates never lead into a big ship', () => {
  for (const run of runs)
    for (const [i, b] of run.gates.entries())
      if (i) assert.ok(clearView(run, run.gates[i - 1], at(b.x, b.y, b.z)), `gate ${i + 1}`);
});

test('the route leads past a big ship, through a trench and a wreck, and the way out shows', () => {
  for (const [tier, run] of runs.entries()) {
    const kinds = passages(run).map((p) => p.kind);
    assert.deepEqual(kinds, [...(tier ? ['trench'] : []), 'ships', 'wreck']);
    const wreck = passages(run).at(-1),
      seconds = Object.fromEntries(kinds.map((kind) => [kind, 0]));
    let engines = 0;
    pilot(tier + 1, false, defaults.topSpeed, (s) => {
      const [x, y, z] = [s.x / s.scale, s.y / s.scale, s.z / s.scale];
      for (const { kind, solids } of passages(run)) {
        // The parts of the ships at the height of the drone, on its left and right.
        const walls = solids.filter((b) => z > b.z0 && z < b.z1 && y > b.base && y < b.height);
        if (!walls.some((b) => b.x1 < x) || !walls.some((b) => b.x0 > x)) continue;
        seconds[kind] += step;
        if (walls.every((b) => b.kind === 'engine')) engines += step;
      }
      if (z > wreck.z0 && z < wreck.z1 - 3) {
        assert.ok(clearView(run, { x, y, z }, at(wreck.x, wreck.y, wreck.z1)));
        for (const size of [
          [360, 740],
          [740, 360],
          [1280, 800],
        ])
          assert.ok(onScreen(s, size, wreck.x, wreck.y, wreck.z1), `L${tier + 1} ${size} z ${z}`);
      }
    });
    for (const kind of kinds) assert.ok(seconds[kind] > 0.5, kind + ' ' + seconds[kind]);
    if (tier) assert.ok(engines > 0.5);
  }
});

test('on Easy the next gate shows on a phone 2 to 3 seconds before each turn', () => {
  const run = runs[0],
    flight = [],
    passed = [];
  pilot(1, false, defaults.topSpeed, (s) => {
    if (s.defence.next > passed.length) passed.push(s.time);
    flight.push({ ...s });
  });
  for (const [i, time] of passed.slice(0, -1).entries()) {
    const { x, y, z } = run.gates[i + 1];
    for (const s of flight.filter((s) => s.time >= time - 3 && s.time <= time - 2)) {
      assert.ok(onScreen(s, [360, 740], x, y, z), `gate ${i + 2}`);
      const eye = { x: s.x / s.scale, y: s.y / s.scale, z: s.z / s.scale };
      assert.ok(clearView(run, eye, at(x, y, z)), `gate ${i + 2} is behind a ship`);
    }
  }
});

test('only Hard has a jump deadline and hovering cannot postpone it', () => {
  for (const level of [1, 2, 3]) {
    const o = { ...opts, level, start: 'hover' },
      s = spawn(o);
    s.time = runs[2].seconds - 2 * step;
    advance(s, o);
    assert.ok(!s.crash);
    advance(s, o);
    if (level === 3) {
      assert.equal(s.crash, 'Time expired');
      assert.equal(s.time, 60);
      assert.equal(beginImpact(s, 'carrier'), null);
      const retry = spawn(o);
      assert.equal(retry.time, 0);
      assert.equal(retry.defence.next, 0);
      assert.ok(!retry.crash);
    } else assert.ok(!s.crash);
  }
});
test('Hard requires precision, changes altitude and cannot be finished at launch speed', () => {
  const hard = runs[2],
    medium = runs[1];
  assert.equal(hard.gates.length, 11);
  assert.ok(
    hard.gates.every(
      (g) =>
        g.halfWidth < medium.gates[0].halfWidth / 2 &&
        g.halfHeight < medium.gates[0].halfHeight / 2,
    ),
  );
  const launch = spawn({ ...opts, level: 3 });
  assert.ok((hard.end * launch.scale) / launch.vz > hard.seconds);
  assert.ok(hard.gates.some((g, i) => i > 0 && Math.abs(g.y - hard.gates[i - 1].y) > 25));
  assert.ok(hard.width < medium.width && hard.height < medium.height);
});

test('on Hard rushing the first switchbacks intercepts a crossing frigate', () => {
  const s = pilot(3, true);
  assert.equal(s.bump.reason, 'Escort strike');
  assert.ok(s.defence.hull < 100);
  assert.equal(s.defence.cleared, 2);
});
test('each frigate crosses the forward view once and continues past the opposite edge', () => {
  for (const [tier, run] of runs.entries()) {
    assert.ok(!run.gates[0].patrol);
    const ships = escorts(run);
    assert.equal(ships.length, [2, 3, 10][tier]);
    const directions = new Set();
    for (const ship of ships) {
      const { vx, vy, solids, gate } = ship,
        g = run.gates[gate];
      assert.ok((vx === 0) !== (vy === 0));
      directions.add([Math.sign(vx), Math.sign(vy)].join(','));
      assert.ok(Math.max(...solids.map((b) => b.z1)) >= 198);
      // A stationary pilot watching from 100 units before the gate at
      // the default FOV sees both edges clear, including the far rim.
      const edge = (t, sign) => {
        for (const b of crossingBoxes(ship, t)) {
          const z = 100 + b.z1 - g.z;
          const distances = vx
            ? [b.x0 - g.x, b.x1 - g.x].map((x) => Math.sign(vx) * x)
            : [b.base - g.y, b.height - g.y].map((y) => Math.sign(vy) * y);
          for (const distance of distances)
            assert.ok(
              sign * distance > z * Math.tan((defaults.view * rad) / 2) * (vx ? 1 : 9 / 16),
            );
        }
      };
      edge(0, -1);
      edge(run.seconds ?? 115, 1);
      for (const t of [0, ship.transit, 60, 115, 180]) {
        const a = escortAt(ship, t),
          b = escortAt(ship, t + 1);
        assert.ok(Math.abs(b.x - a.x - vx) < 1e-8);
        assert.ok(Math.abs(b.y - a.y - vy) < 1e-8);
        assert.equal(b.z, ship.z);
      }
    }
    assert.equal(directions.size, [2, 3, 4][tier]);
    assert.ok([...directions].some((d) => d.startsWith('0,')));
    assert.ok([...directions].some((d) => d.endsWith(',0')));
  }
});
test('all frigates in visual range start outside the widest landscape launch view', () => {
  for (const run of runs)
    for (const b of escorts(run)) {
      if (b.z >= 265) continue;
      for (const { x0, x1, z1 } of crossingBoxes(b, 0))
        for (const x of [x0, x1]) assert.ok(Math.abs(x) > z1 * Math.tan((135 * rad) / 2));
    }
});
test('green windows allow a centered transit through the whole depth of the moving hulls', () => {
  for (const [tier, run] of runs.entries()) {
    const gates = run.gates.filter((g) => g.patrol);
    assert.equal(gates.length, [2, 3, 5][tier]);
    for (const g of gates) {
      const { peak, opens, closes } = g.patrol;
      const ships = run.objects.filter((b) => b.patrol === g.patrol);
      assert.equal(ships.length, tier === 2 ? 2 : 1);
      assert.ok(!gapTiming(g, opens - 0.001).open);
      for (const ship of ships) {
        const dir = ship.lead ? -1 : 1;
        assert.equal(strikeAt(tier, ship.transit + dir, g), 'Escort strike');
        assert.ok(!gapTiming(g, ship.transit + dir).open);
      }
      assert.ok(gapTiming(g, peak).open);
      if (tier === 2) {
        assert.ok(gapTiming(g, closes + 0.001).missed);
        assert.ok(gapTiming(g, g.patrol.clear).open);
        assert.equal(strikeAt(tier, g.patrol.clear, g), '');
      } else assert.equal(closes, Infinity);
      const speed = tier === 2 ? 14 : 8;
      for (const crossing of [opens + 0.001, peak, tier === 2 ? closes - 0.001 : peak + 8]) {
        assert.ok(gapTiming(g, crossing).open);
        for (let dz = -32; dz <= 32; dz += 0.25) {
          const t = crossing + dz / speed;
          assert.notEqual(strikeAt(tier, t, { x: g.x, y: g.y, z: g.z + dz }), 'Escort strike');
        }
      }
    }
  }
});
