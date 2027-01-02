import test from 'node:test';
import assert from 'node:assert/strict';
import { advance, defaults, spawn, step } from '../dist/flight.mjs';
import { bendCue, passCenter, passes, wayCenter } from '../dist/defence.mjs';
import { failedFlightTip } from '../dist/missions.mjs';
import { obstacles, rockBetween, rockContact, rockDistance, rockWarning } from '../dist/rocks.mjs';
import { layoutPoint, layoutState } from '../dist/scale.mjs';
import { clearance, cliffWarning, heightAt } from '../dist/terrain.mjs';
import { canyonRoute, flyCanyon } from './canyon.mjs';

const levels = [1, 2, 3],
  presets = [80, 142],
  ways = [false, true];
const settings = (level, topSpeed = 80) => ({ ...defaults, course: 'valley', level, topSpeed });
const routes = levels.map((level) => ways.map((short) => canyonRoute(level, short)));
const each = (visit) => {
  for (const level of levels)
    for (const short of ways) visit(level, short, routes[level - 1][+short]);
};
// A drone at a place in the canyon, in layout units and layout units per second.
function place(level, [x, y, z], [vx, vy, vz]) {
  const s = spawn({ ...settings(level), start: 'hover' }),
    k = s.scale;
  return Object.assign(s, { x: x * k, y: y * k, z: z * k, vx: vx * k, vy: vy * k, vz: vz * k });
}

test('a pilot with only the sticks finishes each level by both ways, and the shortcut is faster', () => {
  for (const level of levels)
    for (const topSpeed of presets) {
      const [long, short] = routes[level - 1].map((route) => {
        const s = flyCanyon(settings(level, topSpeed), route, {
          watch: (s) => assert.ok(!s.defence.exposed, `radar at ${layoutPoint(s).z}`),
        });
        assert.ok(s.complete, s.crash);
        assert.equal(s.bump.count, 0, `${level} ${topSpeed} ${s.bump.reason}`);
        return s.time;
      });
      assert.ok(long - short > 2 && long - short < 6, `${long} ${short}`);
    }
});
test('the route goes through the same parts on each level, and Hard has more kinds of obstacles', () => {
  const kinds = obstacles.map((rocks) => new Set(rocks.map(({ kind }) => kind)).size);
  assert.ok(kinds[0] < kinds[1] && kinds[1] < kinds[2], kinds.join(' '));
  for (const rocks of obstacles) {
    const first = (...names) => rocks.find(({ kind }) => names.includes(kind)).row;
    assert.ok(first('pillar') < first('roof'));
    assert.ok(first('roof') < first('arch'));
    assert.ok(first('arch') < first('bridge', 'pipe'));
  }
  assert.ok(passes[2].exit.z < 2128); // the length of Hard before the parts
});
test('the rock roof leaves no way above it below the radar, so the pilot must dive', () => {
  for (const level of levels) {
    const { row } = obstacles[level - 1].find(({ kind }) => kind === 'roof'),
      { ceiling } = passes[level - 1],
      x = passCenter(row, level);
    for (let y = 0; y <= ceiling; y += 0.5) {
      const s = place(level, [x, y, row - 12], [0, 0, 20]);
      for (let i = 0; i < 1 / step && !s.bump.count; i++) {
        Object.assign(s, { vy: 0, y: y * s.scale });
        advance(s, settings(level));
      }
      assert.equal(s.bump.reason, 'Roof strike');
    }
    assert.ok(heightAt('valley', x, row, level) < -20);
  }
});
test('each obstacle stands in the ground and stops the drone exactly at the faces that the game draws', () => {
  for (const level of levels)
    for (const { tiles, reason } of obstacles[level - 1]) {
      let exposed = 0;
      for (const { faces } of tiles)
        for (const { vertices, nx, ny, nz } of faces) {
          const middle = [0, 1, 2].map((axis) => vertices.reduce((sum, v) => sum + v[axis], 0) / 3),
            at = (distance) => [
              middle[0] + distance * nx,
              middle[1] + distance * ny,
              middle[2] + distance * nz,
            ];
          // Skip the part inside the cliffs and the faces that touch another part.
          const [x, y, z] = at(0.5);
          if (heightAt('valley', x, z, level) > y || rockDistance(level, x, y, z, 1) < 0.49)
            continue;
          exposed++;
          const touch = (distance) => rockContact(place(level, at(distance), [0, 0, 0]));
          const r = 0.14 / 0.5625;
          assert.equal(touch(r + 0.02), null);
          for (const distance of [r - 0.02, -0.1]) {
            const hit = touch(distance);
            assert.equal(hit.reason, reason);
            // Inside the thin top of a pillar, another face can be nearer.
            const [fx, fy, fz] = hit.face;
            if (distance > 0) assert.ok(fx * nx + fy * ny + fz * nz > 0.9);
          }
        }
      assert.ok(exposed > 10, `${reason}: ${exposed}`);
    }
});
test('each obstacle reaches into the ground or the cliffs at its ends', () => {
  for (const level of levels)
    for (const { tiles, kind } of obstacles[level - 1]) {
      const ends = kind === 'pillar' ? [tiles[0]] : [tiles[0], tiles.at(-1)];
      for (const { faces } of ends)
        assert.ok(
          faces.some(({ vertices }) =>
            vertices.some(([x, y, z]) => heightAt('valley', x, z, level) > y),
          ),
          `${level} ${kind}`,
        );
    }
});
test('the text warns of each obstacle on the flight path before a strike', () => {
  const advice = {
    pillar: /^Pillar ahead · Bank (left|right)$/,
    arch: /^Arch · Fly through the middle$/,
    roof: /^Rock roof · Dive under it$/,
    fallen: /^Fallen pillar · Keep (left|right)$/,
    bridge: /^Bridge ahead · Fly lower$/,
    pipe: /^Pipe ahead · Fly lower$/,
    lowPipe: /^Pipe ahead · Climb$/,
  };
  for (const level of levels)
    for (const { kind, tiles, reason } of obstacles[level - 1]) {
      const tile = tiles[kind === 'arch' ? 5 : Math.floor(tiles.length / 2)],
        s = place(level, [tile.x, tile.centerY, tile.z - 25], [0, 0, 20]),
        cue = rockWarning(s, 2.4 * s.scale);
      assert.match(cue, advice[kind]);
      const side = /(left|right)$/.exec(cue)?.[1];
      if (kind === 'pillar')
        assert.equal(side, passCenter(tile.z, level) < tile.x ? 'left' : 'right');
      for (let i = 0; i < 2.5 / step && !s.bump.count; i++) {
        Object.assign(s, { vy: 0, y: tile.centerY * s.scale });
        advance(s, settings(level));
      }
      assert.equal(s.bump.reason, reason);
      assert.doesNotMatch(
        failedFlightTip({ ...s, crash: reason }, 'valley'),
        /lit opening|arrest the descent/,
      );
    }
});
test('beside a pillar, the text leads away from it, also between the pillar and the cliff', () => {
  for (const level of levels)
    for (const { kind, x, z, tiles } of obstacles[level - 1]) {
      if (kind !== 'pillar') continue;
      const { centerY } = tiles[Math.floor(tiles.length / 2)],
        // The distance from the middle to the surface at this height, on each side.
        edge = (way) => {
          let d = 12;
          while (rockDistance(level, x + way * d, centerY, z, 20) > 0.5) d -= 0.1;
          return d;
        };
      for (const way of [-1, 1]) {
        const s = place(level, [x + way * (edge(way) + 1), centerY, z - 25], [0, 0, 20]);
        // North is ahead, and a larger x is on the right.
        assert.equal(
          rockWarning(s, 2.4 * s.scale),
          'Pillar ahead · Bank ' + (way * s.right[0] > 0 ? 'right' : 'left'),
        );
      }
    }
});
test('the tip after a fallen pillar does not send the pilot back along the lights into it', () => {
  for (const level of [2, 3]) {
    const { reason } = obstacles[level - 1].find(({ kind }) => kind === 'fallen'),
      s = spawn(settings(level));
    assert.match(failedFlightTip({ ...s, crash: reason }, 'valley'), /low end/);
  }
});
test('at the fork the text names the shorter way, then follows the way that the pilot takes', () => {
  each((level, short, route) => {
    const { z0, z1 } = passes[level - 1].shortcut,
      cues = [];
    const s = flyCanyon(settings(level), route, {
      watch: (s) => {
        const { z } = layoutPoint(s);
        if (z > z0 - 40 && z < z1 - 15) cues.push([z, bendCue(layoutState(s))]);
      },
    });
    assert.ok(s.complete);
    assert.equal(cues[0][1], 'Fork · Left is shorter');
    for (const [z, cue] of cues)
      if (z > z0 + 0.3 * (z1 - z0)) assert.match(cue, short ? /^Shortcut · / : /^Bend \d+\/\d+ · /);
  });
});
test('between the two ways, the cliff warning names the side that the pilot sees', () => {
  for (const level of levels) {
    const { z0, z1 } = passes[level - 1].shortcut,
      z = (z0 + z1) / 2;
    for (const short of ways)
      for (const side of [-1, 1]) {
        const s = place(level, [wayCenter(z, level, short), 6, z], [side * 14, 0, 8]);
        s.y = Math.max(s.y, s.y - clearance(s, 'valley') + 4);
        assert.equal(cliffWarning(s, 2.4 * s.scale), side < 0 ? 'Cliff left!' : 'Cliff right!');
      }
  }
});
test('on Easy, the pilot sees the arrows of each big turn 2.5 seconds before it', () => {
  const { points, markers, rail } = passes[0],
    track = [];
  flyCanyon(settings(1), routes[0][0], { watch: (s) => track.push(layoutPoint(s)) });
  for (const { z, turn } of markers) {
    const next = points.findIndex((point) => point.z > z);
    if (Math.abs(points[next].x - points[next - 1].x) < 12) continue;
    const arrival = track.findIndex((p) => p.z >= z),
      from = track[Math.round(arrival - 2.5 / step)],
      arrow = { x: passCenter(z) - turn * (rail + 0.6), y: 12.6, z };
    assert.ok(z - from.z < 51); // the game draws the arrows within this distance
    for (let t = 0; t < 1; t += 0.02) {
      const [x, y, along] = ['x', 'y', 'z'].map(
        (axis) => from[axis] + t * (arrow[axis] - from[axis]),
      );
      assert.ok(heightAt('valley', x, along) < y, `turn at ${z}`);
    }
    assert.ok(!rockBetween(1, Object.values(from), Object.values(arrow)), `turn at ${z}`);
  }
});
