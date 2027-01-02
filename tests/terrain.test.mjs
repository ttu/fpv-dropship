import test from 'node:test';
import assert from 'node:assert/strict';
import { advance, step, basis } from '../dist/shared/flight.mjs';
import { flightArea } from '../dist/shared/bounds.mjs';
import { clearance, landscape, heightAt, terrainWarning } from '../dist/shared/terrain.mjs';
import { freeCanyon } from '../dist/missions/free/places.mjs';
import { passCenter } from '../dist/missions/valley/route.mjs';
import { gateRoutes, canyon } from '../dist/missions/descent/route.mjs';
import { settlement, colony } from '../dist/missions/descent/colony.mjs';
import { defaults, spawn } from './spawn.mjs';
import { missions } from '../dist/missions/index.mjs';

test('height queries match both triangles of the rendered ridges in every landscape', () => {
  for (const course of [
    'free',
    'harbor',
    'circuit',
    'longcircuit',
    'descent',
    'valley',
    'port',
    'narrows',
  ]) {
    for (const level of ['port', 'descent', 'narrows'].includes(course) ? [1, 2, 3] : [1])
      for (const tile of landscape(missions[course].ground, level).tiles)
        for (const {
          vertices: [a, b, c],
        } of tile.faces) {
          const [x, y, z] = a.map((v, i) => 0.5 * v + 0.4 * b[i] + 0.1 * c[i]);
          assert.ok(Math.abs(heightAt(missions[course].ground, x, z, level) - y) < 1e-8);
        }
  }
});
test('free flight starts clear of the terrain edges and stays clear for three seconds', () => {
  const { points, spacing } = landscape(missions.free.ground);
  // Only the canyon, far from the start, has moved lines.
  const nearStart = points.filter(([, , z]) => z < freeCanyon.z0);
  assert.ok(nearStart.every(([x]) => x % spacing === 0));
  for (const topSpeed of [80, 142])
    for (const start of ['cruise', 'hover', 'pad']) {
      const o = { ...defaults, course: 'free', start, topSpeed };
      const s = spawn(o);
      assert.ok(start === 'pad' || !terrainWarning(s));
      const label = `${start} at ${topSpeed} km/h`;
      for (let i = 0; i < 3 / step; i++) {
        advance(s, o);
        const x = s.x / s.scale;
        assert.ok(Math.abs(x - spacing * Math.round(x / spacing)) > 3, label);
        assert.ok(!s.bump.count && !s.crash, label);
        if (start !== 'pad') assert.ok(clearance(s) > 1, label);
      }
    }
});
test('mountains fill the whole flight area of Free flight and go on beyond the view at its limits', () => {
  const { side } = flightArea(missions.free, 1, 1),
    view = 254; // The renderer draws the terrain up to this distance.
  // No area as large as the view is flat.
  for (let x = -side - view; x < side + view; x += 200)
    for (let z = -side - view; z < side + view; z += 200) {
      let highest = 0;
      for (let u = 0; u <= 200; u += 8)
        for (let v = 0; v <= 200; v += 8)
          highest = Math.max(
            highest,
            heightAt(
              missions.free.ground,
              Math.min(x + u, side + view - 1),
              Math.min(z + v, side + view - 1),
            ),
          );
      assert.ok(highest > 10, `${highest} at ${x}, ${z}`);
    }
});
test('Free flight has summits of many heights in every part of the area', () => {
  const { side } = flightArea(missions.free, 1, 1),
    { points, stride } = landscape(missions.free.ground),
    summits = points.filter(([x, y, z], n) => {
      if (y < 12 || Math.abs(x) > side || Math.abs(z) > side) return false;
      for (let row = -2; row <= 2; row++)
        for (let line = -2; line <= 2; line++)
          if (points[n + row * stride + line][1] > y) return false;
      return true;
    });
  const between = (low, high) => summits.filter(([, y]) => y >= low && y < high).length;
  for (const [low, high] of [
    [12, 40],
    [40, 80],
    [80, 120],
    [120, 200],
  ])
    assert.ok(between(low, high) >= 25, `${between(low, high)} from ${low} to ${high}`);
  // The arch and the flat top stand in two of these parts.
  const part = side / 4;
  for (let x = -side; x < side; x += part)
    for (let z = -side; z < side; z += part) {
      const inside = summits.filter(
        (p) => p[0] >= x && p[0] < x + part && p[2] >= z && p[2] < z + part,
      );
      assert.ok(inside.length >= 2, `${inside.length} at ${x}, ${z}`);
    }
});
test('a 34 m ridge blocks low flight and clears the same path one metre above the crest', () => {
  const o = { ...defaults, course: 'free', start: 'hover', topSpeed: 142 };
  for (const y of [16, 35]) {
    // Face the crest so this tests clearance over the full approach.
    const s = Object.assign(spawn(o), {
      x: 0,
      y,
      z: 64,
      vx: -19,
      q: [0, -Math.SQRT1_2, 0, Math.SQRT1_2],
    });
    basis(s);
    const initial = clearance(s);
    assert.equal(terrainWarning(s), true);
    for (let i = 0; i < 5 / step && !s.bump.count; i++) advance(s, o);
    if (y === 16) {
      assert.equal(s.bump.reason, 'Terrain impact');
      assert.ok(!s.crash);
      assert.ok(clearance(s) >= 0.14 - 1e-6 && clearance(s) < 0.16 && initial > 10);
    } else {
      assert.ok(!s.crash && s.x < -48);
      assert.equal(heightAt(missions[o.course].ground, -48, 64), 34);
    }
  }
});
test('a broadside coast hits the lower slope but loses speed before the crest at 35 m', () => {
  const o = { ...defaults, course: 'free', start: 'hover', topSpeed: 142 };
  for (const y of [16, 35]) {
    const s = Object.assign(spawn(o), { x: 0, y, z: 64, vx: -19 });
    for (let i = 0; i < 5 / step && !s.bump.count; i++) advance(s, o);
    if (y === 16) {
      assert.equal(s.bump.reason, 'Terrain impact');
      assert.ok(!s.crash);
    } else assert.ok(!s.crash && s.x > -48 && s.x < -30 && s.vx < 0);
  }
});
test('gates, pad and settlement foundations are clear and descent peaks rise above cloud', () => {
  for (const { ground, track } of [missions.circuit, missions.longcircuit])
    for (const g of track) assert.equal(heightAt(ground, g.x, g.z), 0);
  for (let x = -12; x <= 12; x++)
    for (let z = -12; z <= 12; z++)
      assert.equal(heightAt(missions.descent.ground, colony.x + x, colony.z + z), 0);
  for (const b of settlement)
    for (const i of [-1, 0, 1])
      for (const j of [-1, 0, 1]) {
        assert.equal(
          heightAt(
            missions.descent.ground,
            colony.x + b.x + (i * b.w) / 2,
            colony.z + b.z + (j * b.d) / 2,
          ),
          0,
        );
      }
  assert.ok(
    heightAt(missions.descent.ground, -96, 128) > 150 &&
      heightAt(missions.descent.ground, 128, 160) > 150,
  );
});

test('the last four gates stand between rock walls, closer together on each level', () => {
  const widths = gateRoutes.map((gates, i) => {
    const height = (x, z) => heightAt(missions.descent.ground, x, z, i + 1);
    for (const g of gates.slice(-4)) {
      for (let u = -g.halfWidth; u <= g.halfWidth; u++) assert.equal(height(g.x + u, g.z), 0);
      for (const side of [-1, 1]) {
        const wall = g.x + side * (canyon.feet[i] + canyon.wallRun + 4);
        assert.ok(height(wall, g.z) > g.y + g.halfHeight);
      }
    }
    // The colony side is open and level, with room to brake before the pad.
    const last = gates.at(-1);
    assert.ok(colony.z - last.z > 90);
    for (let z = canyon.z1 + 16; z <= colony.z; z++)
      for (let x = -20; x <= 70; x++) assert.equal(height(x, z), 0);
    let width = 0;
    while (height(last.x + width, last.z) < last.y) width += 0.1;
    return width;
  });
  assert.ok(widths[0] > widths[1] + 2 && widths[1] > widths[2] + 2);
});

test('the launch pad remains usable and a low pass collides with the first crest', () => {
  const o = { ...defaults, course: 'valley', start: 'pad' },
    pad = spawn(o);
  for (let i = 0; i < 240; i++) advance(pad, o);
  assert.ok(pad.ground && !pad.crash);
  const s = Object.assign(spawn({ ...o, start: 'hover' }), {
    x: 0,
    y: 5 * pad.scale,
    z: 12 * pad.scale,
    vz: 12 * pad.scale,
  });
  assert.ok(clearance(s) > 3 * pad.scale);
  assert.ok(terrainWarning(s, 2.4 * pad.scale));
  for (let i = 0; i < 3 / step && !s.bump.count; i++) advance(s, o);
  assert.equal(s.bump.reason, 'Terrain impact');
  assert.ok(!s.crash);
  assert.ok(clearance(s) >= 0.14 - 1e-6 && clearance(s) < 0.16);
});

test('a ship in a deep gully may descend below launch height before impact', () => {
  const o = { ...defaults, course: 'valley', start: 'hover' };
  const s = spawn(o);
  Object.assign(s, { x: passCenter(144) * s.scale, z: 144 * s.scale, y: -2 * s.scale });
  advance(s, o);
  assert.ok(!s.ground && !s.crash && clearance(s) > 2 * s.scale);
  s.input.thr = 0;
  for (let i = 0; i < 2 / step && !s.bump.count; i++) advance(s, o);
  assert.equal(s.bump.reason, 'Terrain impact');
  assert.ok(!s.crash);
  assert.ok(s.y < -4 * s.scale);
});
