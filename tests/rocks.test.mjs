import test from 'node:test';
import assert from 'node:assert/strict';
import { advance, step } from '../dist/shared/flight.mjs';
import { bendCue } from '../dist/missions/valley/cue.mjs';
import { passCenter, passes, wayCenter } from '../dist/missions/valley/route.mjs';
import { missions, failedFlightTip } from '../dist/missions/index.mjs';
import {
  obstacles,
  rockBetween,
  rockContact,
  rockDistance,
  rockWarning,
} from '../dist/missions/valley/rocks.mjs';
import { layoutPoint, layoutState } from '../dist/shared/scale.mjs';
import { clearance, heightAt, terrainWarning } from '../dist/shared/terrain.mjs';
import { cliffWarning } from '../dist/missions/valley/warnings.mjs';
import { canyonRoute, flyCanyon } from './canyon.mjs';
import { defaults, spawn } from './spawn.mjs';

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
    assert.ok(first('roof') < first('split'));
    assert.ok(first('split') < first('bridge', 'pipe'));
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
    assert.ok(heightAt(missions.valley.ground, x, row, level) < -20);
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
          if (
            heightAt(missions.valley.ground, x, z, level) > y ||
            rockDistance(level, { x, y, z }, 1) < 0.49
          )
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
      const ends = kind === 'pillar' || kind === 'split' ? [tiles[0]] : [tiles[0], tiles.at(-1)];
      for (const { faces } of ends)
        assert.ok(
          faces.some(({ vertices }) =>
            vertices.some(([x, y, z]) => heightAt(missions.valley.ground, x, z, level) > y),
          ),
          `${level} ${kind}`,
        );
    }
});
// A place just inside the side of the crack. The middle of each half is in the cliff.
function crackSide(level, row, { x: middle, centerY }) {
  let x = passCenter(row, level);
  const way = Math.sign(middle - x);
  while (rockDistance(level, { x, y: centerY, z: row }, 1) > 0.1) x += way * 0.1;
  return x + way;
}
test('the text warns of each obstacle on the flight path before a strike', () => {
  const advice = {
    pillar: /^Pillar ahead · Bank (left|right)$/,
    split: /^Split rock · Keep (left|right)$/,
    roof: /^Rock roof · Dive under it$/,
    fallen: /^Fallen pillar · Keep (left|right)$/,
    bridge: /^Bridge ahead · Fly lower$/,
    pipe: /^Pipe ahead · Fly lower$/,
    lowPipe: /^Pipe ahead · Climb$/,
  };
  for (const level of levels)
    for (const { kind, row, tiles, reason } of obstacles[level - 1]) {
      const tile = tiles[Math.floor(tiles.length / 2)],
        // Farther away, the ground is on the straight line to these two.
        away = ['split', 'fallen'].includes(kind) ? 12 : 25,
        x = kind === 'split' ? crackSide(level, row, tile) : tile.x,
        s = place(level, [x, tile.centerY, tile.z - away], [0, 0, 20]),
        cue = rockWarning(s, 2.4 * s.scale);
      assert.match(cue, advice[kind]);
      const side = /(left|right)$/.exec(cue)?.[1];
      if (kind === 'pillar' || kind === 'split')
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
test('a split rock leaves a gap of at least 6 m, and a strike beside it gets its own tip', () => {
  for (const level of levels) {
    const k = spawn(settings(level)).scale,
      rows = new Set(obstacles[level - 1].filter((o) => o.kind === 'split').map((o) => o.row));
    assert.ok(rows.size > 0);
    for (const row of rows) {
      const { x, floor } = passes[level - 1].points.find((point) => point.z === row);
      for (let z = row - 8; z <= row + 8; z++)
        for (let y = floor + 1; y <= passes[level - 1].ceiling; y++) {
          const free = (way) => {
            let d = 0;
            while (d < 20 && rockDistance(level, { x: x + way * d, y, z }, 1) > 0.1) d += 0.1;
            return d;
          };
          assert.ok((free(-1) + free(1)) * k > 6, `${level} ${row} ${y}`);
        }
    }
    const tip = failedFlightTip(
      { ...spawn(settings(level)), crash: 'Split rock strike' },
      'valley',
    );
    assert.match(tip, /crack/);
  }
});
test('at a rock step, the text tells a low pilot to climb, and the tip after a strike also does', () => {
  for (const level of levels) {
    const { points, ceiling } = passes[level - 1],
      steps = points.filter(
        ({ z, floor }, i) => i && floor - points[i - 1].floor > 8 && z - points[i - 1].z <= 10,
      );
    assert.equal(steps.length, [1, 1, 2][level - 1]);
    for (const { x, z, floor } of steps) {
      assert.ok(ceiling - heightAt(missions.valley.ground, x, z, level) > 9);
      const s = place(level, [x, floor - 5, z - 12], [0, 0, 20]);
      assert.ok(terrainWarning(s, 2.4 * s.scale));
      assert.equal(cliffWarning(s, 2.4 * s.scale), '');
      for (let i = 0; i < 2 / step && !s.bump.count; i++) {
        Object.assign(s, { vy: 0, y: (floor - 5) * s.scale });
        advance(s, settings(level));
      }
      assert.equal(s.bump.reason, 'Terrain impact');
      assert.match(failedFlightTip({ ...s, crash: s.bump.reason }, 'valley'), /^Climb over/);
    }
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
          while (rockDistance(level, { x: x + way * d, y: centerY, z }, 20) > 0.5) d -= 0.1;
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
        s.y = Math.max(s.y, s.y - clearance(s) + 4);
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
      assert.ok(heightAt(missions.valley.ground, x, along) < y, `turn at ${z}`);
    }
    assert.ok(!rockBetween(1, Object.values(from), Object.values(arrow)), `turn at ${z}`);
  }
});
