import test from 'node:test';
import assert from 'node:assert/strict';
import { advance, spawn, step, defaults, rad } from '../dist/flight.mjs';
import { areaWarning } from '../dist/bounds.mjs';
import { steer } from './sticks.mjs';
import {
  checkConvoy,
  boardingCue,
  runs,
  wayfarer,
  speedScale,
  rake,
  escortHull,
  escortAt,
  escortHit,
  gapTiming,
} from '../dist/boarding.mjs';
import { beginImpact, beginBreach, advanceImpact } from '../dist/impact.mjs';
import { navigation } from '../dist/navigation.mjs';

const opts = { ...defaults, course: 'carrier' };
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
    // The rounded wingtip is solid at its center, clear at its outer corner.
    assert.equal(hit(170, 0, ram + 10).bump.reason, 'Hull strike');
    // A narrow spar supports each outboard flight deck.
    for (const side of [-1, 1]) {
      assert.equal(hit(side * 99, 14, ram + 10).crash, 'Missed approach');
      assert.equal(hit(side * 99, 0, ram + 10).bump.reason, 'Hull strike');
      assert.equal(hit(side * 146, 14, ram + 10).bump.reason, 'Hull strike');
    }
    assert.equal(hit(170, 15, ram + 10).crash, 'Missed approach');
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
function pilot(level, rush = false, topSpeed = defaults.topSpeed) {
  const o = { ...opts, level, topSpeed },
    s = spawn(o),
    run = runs[level - 1],
    k = s.scale;
  const point = (p) => ({ x: p.x * k, y: p.y * k, z: p.z * k });
  const gates = run.gates.map((g) => ({ ...g, ...point(g) })),
    end = run.end * k;
  const points = [{ x: 0, y: 0, z: 0 }, ...gates];
  for (let i = 0; i < 105 / step && !s.crash && !s.complete; i++) {
    if (i % 24 === 0) {
      const n = s.defence.next;
      const pace =
        k === 1 ? [17, 16, 11, 14, 14, 14, 12.5, 14, 15] : [16, 15, 10.5, 14, 14, 14, 12.5, 14, 15];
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
      steer(s, o, follow('x'), follow('y'), speed - s.vz);
    }
    const next = s.defence.next;
    advance(s, o);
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
      assert.ok(boardingCue(s).closing >= runs[level - 1].ram);
    }
});

test('convoy collision follows the frigate silhouette and the cargo', () => {
  for (const level of [1, 2, 3]) {
    const o = { ...opts, level },
      run = runs[level - 1];
    for (const b of run.objects) {
      if (b.type === 'cargo') {
        const s = spawn(o);
        Object.assign(s, { x: b.x * s.scale, y: b.y * s.scale, z: b.z * s.scale });
        advance(s, o);
        assert.equal(s.bump.reason, 'Cargo strike');
        assert.ok(!s.crash);
      } else {
        const p = escortAt(b, step),
          { length, height, beam } = b.size;
        const hit = (u, v) =>
          escortHit(p, {
            x: p.x + p.side * u * length,
            y: p.y + v * height,
            z: p.z - rake * u * beam,
          });
        assert.ok(hit(10, 0));
        assert.ok(hit(8, 6.5));
        assert.ok(!hit(18, 6.5));
        assert.ok(!hit(45, 5.5));
        assert.ok(hit(51, 5.5));
        assert.ok(hit(0.2, 0));
        assert.ok(!hit(0.2, 2));
        assert.ok(hit(54.9, 2));
        assert.ok(!hit(54.9, 5.5));
        assert.ok(!hit(10, 8));
        assert.ok(hit(32, 10));
        assert.ok(hit(46, -4));
        assert.ok(!hit(56, -4));
      }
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
  assert.equal(hard.gates.length, 9);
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
    const ships = run.objects.filter((b) => b.type === 'escort');
    assert.equal(ships.length, [2, 3, 10][tier]);
    const directions = new Set();
    for (const ship of ships) {
      const { vx, vy, size, gate } = ship,
        g = run.gates[gate];
      assert.ok((vx === 0) !== (vy === 0));
      directions.add([Math.sign(vx), Math.sign(vy)].join(','));
      assert.ok(55 * size.length >= 198);
      // A stationary pilot watching from 100 units before the gate at
      // the default FOV sees both edges clear, including the far rim.
      const edge = (t, sign) => {
        const b = escortAt(ship, t);
        for (const [u, v] of escortHull.outline) {
          const z = 100 + b.z - g.z + (escortHull.depth - rake * u) * size.beam;
          const x = b.x - g.x + b.side * u * size.length,
            y = b.y - g.y + v * size.height;
          const distance = vx ? Math.sign(vx) * x : Math.sign(vy) * y;
          assert.ok(sign * distance > z * Math.tan((defaults.view * rad) / 2) * (vx ? 1 : 9 / 16));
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
    for (const b of run.objects) {
      if (b.type !== 'escort' || b.z >= 265) continue;
      const p = escortAt(b, 0);
      for (const [u] of escortHull.outline) {
        const z = p.z + (escortHull.depth - rake * u) * p.size.beam;
        assert.ok(Math.abs(p.x + u * p.side * p.size.length) > z * Math.tan((135 * rad) / 2));
      }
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
        assert.ok(escortHit(escortAt(ship, ship.transit + dir), g));
        assert.ok(!gapTiming(g, ship.transit + dir).open);
      }
      assert.ok(gapTiming(g, peak).open);
      if (tier === 2) {
        assert.ok(gapTiming(g, closes + 0.001).missed);
        assert.ok(gapTiming(g, g.patrol.clear).open);
        assert.ok(ships.every((b) => !escortHit(escortAt(b, g.patrol.clear), g)));
      } else assert.equal(closes, Infinity);
      const speed = tier === 2 ? 14 : 8;
      for (const crossing of [opens + 0.001, peak, tier === 2 ? closes - 0.001 : peak + 8]) {
        assert.ok(gapTiming(g, crossing).open);
        for (let dz = -32; dz <= 32; dz += 0.25) {
          const t = crossing + dz / speed;
          for (const b of ships)
            assert.ok(!escortHit(escortAt(b, t), { x: g.x, y: g.y, z: g.z + dz }));
        }
      }
    }
  }
});
