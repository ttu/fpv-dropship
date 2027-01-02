import test from 'node:test';
import assert from 'node:assert/strict';
import { advance, step } from '../dist/shared/flight.mjs';
import { archDistance, archTiles } from '../dist/missions/free/arch.mjs';
import { missions, failedFlightTip } from '../dist/missions/index.mjs';
import { navigation } from '../dist/shared/navigation.mjs';
import { addPoints } from '../dist/shared/points.mjs';
import { layoutPoint } from '../dist/shared/scale.mjs';
import { arch, flatTop, freeCanyon } from '../dist/missions/free/places.mjs';
import { heightAt, terrainWarning } from '../dist/shared/terrain.mjs';
import { onFlatTop } from '../dist/missions/free/ground.mjs';
import { flyTo, steer } from './sticks.mjs';
import { defaults, spawn } from './spawn.mjs';

const settings = { ...defaults, course: 'free', start: 'hover' };
const presets = [80, 142];
const { z0, z1, center } = freeCanyon;

test('a pilot with only the sticks flies under the arch and through the canyon', () => {
  const routes = [
    { from: arch.z - 50, to: arch.z + 50, way: () => arch.x },
    { from: z0 - 30, to: z1 + 10, way: (z) => center(Math.max(z0, Math.min(z, z1))) },
  ];
  for (const topSpeed of presets)
    for (const { from, to, way } of routes) {
      const o = { ...settings, topSpeed },
        s = spawn(o),
        k = s.scale,
        speed = 18 * k,
        height = 9 * k;
      Object.assign(s, { x: way(from) * k, y: height, z: from * k });
      for (let i = 0; i < 60 / step && s.z / k < to; i++) {
        if (i % 24 === 0) {
          const z = s.z / k,
            slope = (way(z + 14) - way(z + 6)) / 8,
            vz = speed / Math.hypot(1, slope);
          steer(
            s,
            o,
            1.2 * (way(z + 4) * k - s.x) + 2.4 * (slope * vz - s.vx),
            2 * (height - s.y) - 2.4 * s.vy,
            2 * (vz - s.vz),
          );
        }
        advance(s, o);
        addPoints(s, step);
        assert.equal(s.bump.count, 0, `${s.bump.reason} at ${s.x / k}, ${s.z / k}`);
        const { x, y, z } = layoutPoint(s);
        if (Math.abs(z - arch.z) < 1) assert.ok(Math.abs(x - arch.x) < 18 && y < 28);
      }
      assert.ok(s.z / k >= to && s.points > 0);
    }
});
test('a flight close below the top of the arch earns points', () => {
  const s = spawn(settings),
    k = s.scale;
  let y = 20;
  while (archDistance({ x: arch.x, y, z: arch.z }, 50) * k > 2) y += 0.1;
  Object.assign(s, { x: arch.x * k, y: y * k, z: arch.z * k, vz: 15 });
  assert.ok(s.y > 12); // The ground is too far away to give points.
  addPoints(s, step);
  assert.ok(s.points > 0);
});
test('the canyon is wide at the south end and narrow at the north end, between steep cliffs', () => {
  const width = (z) => {
    const edge = (way) => {
      let d = 0;
      while (heightAt(missions.free.ground, center(z) + way * d, z) < 12) d += 0.1;
      return d;
    };
    return edge(-1) + edge(1);
  };
  const widths = [];
  for (let z = z0; z <= z1; z += 32) widths.push(width(z));
  assert.ok(widths.every((w, i) => i === 0 || w < widths[i - 1]));
  assert.ok(widths[0] > 55 && widths.at(-1) < 20 && widths.at(-1) > 16, widths.join(' '));
});
test('a pilot flies to the flat top, lands on it and takes off again', () => {
  for (const topSpeed of presets) {
    const o = { ...settings, topSpeed },
      s = spawn(o),
      k = s.scale,
      top = flatTop.height * k;
    const fly = (seconds, height, sink = 0) => {
      for (let i = 0; i < seconds / step && !s.ground; i++) {
        if (i % 24 === 0) {
          const across = (target, at, v) =>
            sink || s.y > height - 3 ? flyTo(target * k - at, v) : -1.4 * v;
          steer(
            s,
            o,
            across(flatTop.x, s.x, s.vx),
            sink ? 2 * (-sink - s.vy) : flyTo(height - s.y, s.vy),
            across(flatTop.z, s.z, s.vz),
          );
        }
        advance(s, o);
      }
    };
    fly(250, 130 * k); // Above the mountains on the way.
    fly(20, top + 5);
    assert.equal(s.bump.count, 0);
    fly(15, top, 1);
    assert.ok(s.ground && !s.crash && !s.bump.count);
    s.input = { pitch: 0, roll: 0, yaw: 0, thr: 0 };
    for (let i = 0; i < 3 / step; i++) advance(s, o);
    assert.ok(s.ground && !s.crash && !s.bump.count && Math.hypot(s.vx, s.vz) < 0.01);
    assert.ok(onFlatTop(s.x / k, s.z / k) && Math.abs(s.y - top - 0.14) < 1e-6);
    s.input.thr = 0.5;
    for (let i = 0; i < 1 / step; i++) advance(s, o);
    assert.ok(s.y > top + 1 && !s.bump.count);
  }
});
test('over the flat top, ALT shows the height above it and no warning tells the pilot to climb', () => {
  for (const topSpeed of presets) {
    const s = spawn({ ...settings, topSpeed }),
      k = s.scale,
      top = flatTop.height * k;
    for (const height of [0.14, 5]) {
      Object.assign(s, { x: flatTop.x * k, y: top + height, z: flatTop.z * k, vy: -1 });
      assert.ok(Math.abs(navigation(s).height - height) < 1e-6);
      assert.ok(!terrainWarning(s));
    }
    // A level flight over the rim, in any direction, is no danger.
    for (let turn = 0; turn < 8; turn++) {
      const east = Math.cos((turn * Math.PI) / 4),
        north = Math.sin((turn * Math.PI) / 4);
      for (let way = -40; way <= 40; way += 2) {
        Object.assign(s, {
          x: (flatTop.x + way * east) * k,
          y: top + 3,
          z: (flatTop.z + way * north) * k,
          vx: 2 * east,
          vy: 0,
          vz: 2 * north,
        });
        assert.ok(!terrainWarning(s), `${turn} ${way}`);
      }
    }
    // A flight that sinks into the cliff gets the warning.
    Object.assign(s, {
      x: (flatTop.x - 46) * k,
      y: top + 3,
      z: flatTop.z * k,
      vx: 4,
      vy: -4,
      vz: 0,
    });
    assert.ok(terrainWarning(s));
    // Below the top, the same mountain is a cliff.
    Object.assign(s, { x: (flatTop.x - 52) * k, y: top - 2, vx: 15, vy: 0, vz: 0 });
    assert.ok(terrainWarning(s));
  }
});
test('a slow, low flight from the flat top into the higher mountain beside it gets a warning', () => {
  for (const topSpeed of presets) {
    const s = spawn({ ...settings, topSpeed }),
      k = s.scale,
      speed = 2,
      y = flatTop.height * k + 1;
    // The seconds from the middle of the top to the mountain at the north-west corner.
    const place = (t) => ({
      x: flatTop.x * k - t * speed * Math.SQRT1_2,
      z: flatTop.z * k + t * speed * Math.SQRT1_2,
    });
    let strike = 0;
    while (k * heightAt(missions.free.ground, place(strike).x / k, place(strike).z / k) < y)
      strike += 0.02;
    for (const early of [1.5, 1, 0.5]) {
      const v = speed * Math.SQRT1_2;
      Object.assign(s, place(strike - early), { y, vx: -v, vy: 0, vz: v });
      assert.ok(terrainWarning(s), `${topSpeed} km/h, ${early} s before the strike`);
    }
  }
});
test('a fall on the flat top crashes, and its cliffs stop the ship', () => {
  const s = spawn(settings),
    k = s.scale;
  Object.assign(s, { x: flatTop.x * k, y: flatTop.height * k + 1, z: flatTop.z * k, vy: -22 });
  for (let i = 0; i < 2 / step && !s.bump.count; i++) advance(s, settings);
  assert.equal(s.crash, 'Ground impact');
  const beside = Object.assign(spawn(settings), {
    x: (flatTop.x - 52) * k,
    y: 30 * k,
    z: flatTop.z * k,
    vx: 15,
  });
  for (let i = 0; i < 2 / step && !beside.bump.count; i++) advance(beside, settings);
  assert.equal(beside.bump.reason, 'Terrain impact');
});
// Flies straight at a point of the arch. `gap` is the distance in metres one step before the contact.
function strikeArch(from, to, topSpeed) {
  const o = { ...settings, topSpeed },
    s = spawn(o),
    k = s.scale,
    way = to.map((v, i) => v - from[i]),
    length = Math.hypot(...way),
    [vx, vy, vz] = way.map((v) => (v / length) * 30);
  Object.assign(s, { x: from[0] * k, y: from[1] * k, z: from[2] * k, vx, vy, vz });
  let gap;
  for (let i = 0; i < 3 / step && !s.bump.count; i++) {
    const { x, y, z } = layoutPoint(s);
    gap = k * archDistance({ x, y, z }, 100);
    advance(s, o);
  }
  return { s, gap };
}
test('the arch stops the ship at its surface, from every side', () => {
  let strikes = 0;
  for (const topSpeed of presets)
    for (const tile of archTiles.slice(1, -1))
      for (let a = 0; a < 12; a++)
        for (const lift of [-16, 0, 16]) {
          const angle = (a * Math.PI) / 6,
            from = [
              tile.x + 40 * Math.cos(angle),
              tile.centerY + lift,
              tile.z + 40 * Math.sin(angle),
            ];
          // Do not start in a hill or in the other side of the arch.
          const inArch = Math.abs(from[0] - arch.x) < 45 && Math.abs(from[2] - arch.z) < 18;
          if (inArch || heightAt(missions.free.ground, from[0], from[2]) > from[1] - 2) continue;
          const { s, gap } = strikeArch(from, [tile.x, tile.centerY, tile.z], topSpeed);
          if (s.bump.reason !== 'Arch strike') continue; // A hill is in the way.
          // The ship has a radius of 0.14 m and flies at most 0.14 m in one step.
          assert.ok(gap >= 0.14 && gap < 0.28, String(gap));
          if (s.bump.loss) strikes++;
        }
  assert.ok(strikes > 200, String(strikes));
  const crash = { ...spawn(settings), crash: 'Arch strike' };
  assert.match(failedFlightTip(crash, 'free'), /middle of the arch/);
});
test('a slow touch pushes the ship off the arch, and the space below the arch is clear', () => {
  const s = spawn(settings),
    k = s.scale;
  Object.assign(s, { x: arch.x * k, y: 20 * k, z: arch.z * k });
  s.input.thr = 0.4;
  for (let i = 0; i < 20 / step && !s.bump.count; i++) advance(s, settings);
  assert.equal(s.bump.reason, 'Arch strike');
  assert.ok(!s.crash && s.y / k > 25);
  for (let x = arch.x - 16; x <= arch.x + 16; x += 4)
    for (let z = arch.z - 14; z <= arch.z + 14; z += 7) {
      assert.equal(heightAt(missions.free.ground, x, z), 0);
      for (let y = 2; y <= 18; y += 4)
        assert.ok(archDistance({ x, y, z }, 50) > 1, `${x} ${y} ${z}`);
    }
});
test('a new player flies both ways around the start without contact', () => {
  for (const topSpeed of presets)
    for (const turn of [-1, 1]) {
      const o = { ...settings, topSpeed },
        s = spawn(o),
        k = s.scale;
      for (let i = 0; i < 40 / step; i++) {
        if (i % 24 === 0) {
          const dz = s.z - 10 * k,
            r = Math.hypot(s.x, dz),
            out = 24 * k - r;
          steer(
            s,
            o,
            1.5 * ((5 * turn * dz + out * s.x) / r - s.vx),
            2 * (20 * k - s.y) - 2.4 * s.vy,
            1.5 * ((-5 * turn * s.x + out * dz) / r - s.vz),
          );
        }
        advance(s, o);
        assert.ok(!s.bump.count, s.bump.reason);
      }
    }
});
test('the start has open ground and plain hills, and no special place is in view', () => {
  const start = layoutPoint(spawn(settings)),
    view = 254;
  for (const [x, z] of [
    [arch.x, arch.z],
    [flatTop.x, flatTop.z],
    [freeCanyon.x, z0],
  ])
    assert.ok(Math.hypot(x - start.x, z - start.z) > view + 100);
  assert.equal(heightAt(missions.free.ground, start.x, 0), 0);
  assert.ok(
    heightAt(missions.free.ground, 64, 96) > 40 && heightAt(missions.free.ground, 0, 160) > 15,
  );
});
// Ways through the valleys between the mountains, in layout units. One goes around the start in the
// west, south and east. The other goes through the north.
const valleyWays = [
  [
    [-4, 420],
    [-84, 348],
    [-372, 348],
    [-444, 276],
    [-468, 116],
    [-364, -28],
    [-620, -244],
    [-812, -508],
    [-828, -580],
    [-788, -620],
    [-580, -620],
    [-420, -484],
    [-276, -420],
    [-100, -444],
    [68, -556],
    [212, -540],
    [460, -276],
    [484, -156],
    [724, 20],
    [836, -164],
    [812, -420],
    [764, -468],
    [780, -516],
    [700, -644],
    [700, -772],
    [556, -852],
    [500, -852],
    [428, -964],
    [252, -1020],
    [76, -1004],
    [-44, -884],
    [-348, -788],
  ],
  [
    [-444, 420],
    [-396, 404],
    [-276, 556],
    [-284, 764],
    [-52, 716],
    [68, 628],
    [92, 652],
    [60, 748],
    [-76, 924],
    [-108, 1004],
    [-76, 1060],
    [124, 1020],
    [260, 900],
    [532, 1092],
    [620, 996],
    [836, 620],
    [828, 500],
    [676, 332],
  ],
];
test('a pilot with only the sticks flies through the valleys between the mountains', () => {
  for (const topSpeed of presets)
    for (const way of valleyWays) {
      const o = { ...settings, topSpeed },
        s = spawn(o),
        k = s.scale,
        speed = 26 * k,
        height = 26 * k;
      Object.assign(s, { x: way[0][0] * k, y: height, z: way[0][1] * k });
      let leg = 1,
        highest = 0;
      for (let i = 0; i < 300 / step && leg < way.length; i++) {
        if (i % 24 === 0) {
          const [fromX, fromZ] = way[leg - 1],
            [toX, toZ] = way[leg],
            length = Math.hypot(toX - fromX, toZ - fromZ),
            alongX = (toX - fromX) / length,
            alongZ = (toZ - fromZ) / length,
            x = s.x / k - fromX,
            z = s.z / k - fromZ,
            aside = (x * alongZ - z * alongX) * k;
          if (x * alongX + z * alongZ > length - 12) leg++;
          steer(
            s,
            o,
            1.6 * (speed * alongX - s.vx) - 1.2 * aside * alongZ,
            2 * (height - s.y) - 2.4 * s.vy,
            1.6 * (speed * alongZ - s.vz) + 1.2 * aside * alongX,
          );
          for (const side of [-60, 60])
            highest = Math.max(highest, heightAt(missions.free.ground, s.x / k + side, s.z / k));
        }
        advance(s, o);
        assert.equal(s.bump.count, 0, `${s.bump.reason} at ${s.x / k}, ${s.z / k}`);
      }
      assert.equal(leg, way.length);
      assert.ok(highest > 90, String(highest));
    }
});
