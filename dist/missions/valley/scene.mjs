import { clamp } from '../../shared/numbers.mjs';
import { heightAt } from '../../shared/terrain.mjs';
import { incoming, locator, windowGate } from '../../shared/drawing/marks.mjs';
import { mint, red, tau } from '../../shared/drawing/paint.mjs';
import { relief } from '../../shared/drawing/relief.mjs';
import { near } from '../../shared/drawing/view.mjs';
import { valleyGround } from './ground.mjs';
import { obstacles, rockBetween } from './rocks.mjs';
import { nearShortcut, passes, wayCenter } from './route.mjs';

const inFork = (z, level) => {
  const { z0, z1 } = passes[level - 1].shortcut;
  return z > z0 && z < z1;
};
const bed = (x, z, level) => heightAt(valleyGround, x, z, level);
// Returns a function that tells if the pilot sees a place, which is near the ground without `y`.
// The ground and the rocks can hide it.
function sightOf({ eye }) {
  const { level } = eye;
  return (x, z, y = bed(x, z, level) + 0.22) => {
    const dx = x - eye.x,
      dz = z - eye.z,
      dy = y - eye.y,
      n = Math.ceil(Math.hypot(dx, dz) / 3);
    for (let i = 1; i < n; i++) {
      const t = i / n;
      if (bed(eye.x + t * dx, eye.z + t * dz, level) > eye.y + t * dy) return false;
    }
    return !rockBetween(level, [eye.x, eye.y, eye.z], [x, y, z]);
  };
}

// The height of the radar is the same everywhere, so the places where its grid meets the walls do
// not change. It is slow to find them, so the game keeps them.
const walls = new Map();
// Finds the wall between a place above the floor and a place in the rock.
function findWall(free, rock, z, { level, ceiling }) {
  for (let j = 0; j < 7; j++) {
    const middle = (free + rock) * 0.5;
    if (bed(middle, z, level) < ceiling) free = middle;
    else rock = middle;
  }
  return free;
}
// The two walls at the height of the grid. `part` is 'all', or 'short' or 'long' for the two sides
// of the line halfway between the ways of the fork.
function wallsAt(z, part, grid) {
  const { level, ceiling } = grid,
    key = level + '/' + z + part;
  if (walls.has(key)) return walls.get(key);
  const x = wayCenter(z, level, part === 'short'),
    middle = (wayCenter(z, level, true) + wayCenter(z, level, false)) / 2;
  const wall = (side) => {
    const between = part === (side < 0 ? 'long' : 'short');
    if (between && bed(middle, z, level) < ceiling) return middle;
    return findWall(x, between ? middle : x + side * 64, z, grid);
  };
  const found = [wall(-1), wall(1)];
  walls.set(key, found);
  return found;
}
// The lines of the grid along the way.
function gridLength({ cam, segment, stroke, c }, { z, end, a, b, A, B, ceiling }, alert) {
  c.beginPath();
  for (let x = Math.ceil((a - 3) / 6) * 6 + 3; x < b; x += 6)
    segment(cam(x, ceiling, z), cam(clamp(x, A, B), ceiling, end));
  stroke('#ff8766', 2.1 + alert * 0.5);
}
// The small crosses where the lines meet.
function gridCrosses(view, { z, a, b, ceiling, major, distance }) {
  const { c, f, cam, segment, stroke, glow } = view;
  c.beginPath();
  for (let x = Math.ceil((a - 3) / 6) * 6 + 3; x < b; x += 6) {
    const p = cam(x, ceiling, z);
    if (p[2] < 1) continue;
    segment(cam(x - 0.17, ceiling, z), cam(x + 0.17, ceiling, z));
    segment(cam(x, ceiling, z - 0.32), cam(x, ceiling, z + 0.32));
    if (major && distance < 50) glow(p, clamp((f * 0.36) / p[2], 3, 23), red);
  }
  stroke('#ffdfb6', 2.7);
}
function gridCell(view, sees, { z, end, part }, grid) {
  const { c, eye, cam, face, line } = view,
    { level, ceiling, alert } = grid,
    [a, b] = wallsAt(z, part, grid),
    [A, B] = wallsAt(end, part, grid),
    [l, r, L, R] = [
      cam(a, ceiling, z),
      cam(b, ceiling, z),
      cam(A, ceiling, end),
      cam(B, ceiling, end),
    ];
  if (Math.max(l[2], r[2], L[2], R[2]) < near) return;
  const distance = Math.abs(z + 4 - eye.z);
  if (distance > 21 && !sees(wayCenter(z, level, part === 'short'), z, ceiling)) return;
  const cell = { z, end, a, b, A, B, ceiling, distance, major: z % 24 === 0 },
    // A band of light moves along the grid. The grid itself does not move.
    pulse = Math.pow(0.5 + 0.5 * Math.cos(((z + eye.time * 9 - 24) * tau) / 64), 10),
    fade = clamp((63 - distance) / 35) * (0.69 + alert * 0.31);
  c.globalAlpha = fade;
  face([l, r, R, L], alert > 0.6 ? '#ff382327' : '#ff623c0f');
  line(l, r, '#ff7956', 1.45 + alert * 0.6);
  gridLength(view, cell, alert);
  if (cell.major || pulse > 0.02) {
    c.globalAlpha = fade * (0.58 + pulse * 0.41);
    line(l, r, '#ff553745', 7);
    line(l, r, '#ffb48b', 1.8);
  }
  c.globalAlpha = fade;
  line(l, L, '#ff7049', 2.4);
  line(r, R, '#ff7049', 2.4);
  gridCrosses(view, cell);
}
function radarGrid(view, sees) {
  const { c, eye } = view,
    { exit, ceiling } = eye.defence,
    { level } = eye,
    grid = { level, ceiling, alert: clamp((eye.y - ceiling + 4) / 4) },
    origin = Math.floor(eye.z / 8) * 8;
  c.save();
  for (let z = origin - 64; z <= Math.min(origin + 64, exit.z); z += 8) {
    const end = Math.min(z + 8, exit.z);
    if (z === end) continue;
    const parts = inFork(z, level) || inFork(end, level) ? ['short', 'long'] : ['all'];
    for (const part of parts) gridCell(view, sees, { z, end, part }, grid);
  }
  c.restore();
}

// A green light is on the side of each obstacle that is next to the free way.
function openingLights({ c, eye, f, cam, line }, sees) {
  c.save();
  for (const { z, edge } of obstacles[eye.level - 1]) {
    const ahead = z - eye.z;
    if (ahead < -8 || ahead > 96) continue;
    c.globalAlpha = clamp((96 - ahead) / 30);
    for (let i = 1; i < edge.length; i++) {
      const [a, b] = [edge[i - 1], edge[i]],
        // A point just outside the edge, so that its own obstacle does not hide it.
        [x, y, south] = a.map((v, axis) => (v + b[axis]) / 2);
      if (!sees(x, south - 0.3, y)) continue;
      const [from, to] = [cam(...a), cam(...b)],
        k = clamp(f / Math.max(from[2], to[2], 1), 1, 80);
      line(from, to, '#72ffbd55', clamp(k * 0.5, 2, 14));
      line(from, to, mint, clamp(k * 0.16, 1.2, 6));
    }
  }
  c.restore();
}
// One pair of lamps beside the way, with a line to the next pair.
function wayLamps({ eye, f, cam, line, glow }, sees, z, short) {
  const { level } = eye,
    { rail: lane } = passes[level - 1],
    ground = (x, z, h) => cam(x, bed(x, z, level) + h, z),
    x = wayCenter(z, level, short),
    p = ground(x, z, 0.18);
  if (p[2] < 0.3 || p[2] > 158) return;
  const k = clamp(f / p[2], 1, 80);
  for (const side of [-1, 1]) {
    const u = side * lane,
      rail = (v, h) => ground(wayCenter(v, level, short) + u, v, h);
    if (!sees(x + u, z)) continue;
    for (let v = z; v < z + 8; v += 2)
      line(rail(v, 0.07), rail(v + 2, 0.07), '#91d8c99e', clamp(k * 0.08, 1, 3));
    line(rail(z, 0.19), rail(z + 2, 0.19), mint, clamp(k * 0.23, 1.6, 10));
    glow(rail(z, 0.19), k * 1.72, mint, 0.53);
  }
  if (z % 16 !== 0 || !sees(x, z)) return;
  for (const side of [-1, 1]) {
    const from = z - 1.6,
      across = side * Math.min(lane * 0.5, 2.4);
    line(
      ground(wayCenter(from, level, short) + across, from, 0.16),
      ground(x, z, 0.16),
      '#a1ffd7f0',
      clamp(k * 0.31, 1, 11),
    );
  }
}
// Two bright arrows are on the outside of each bend. They are high enough to show above the next
// rise, also if a cliff hides the way after the bend.
function bendArrows({ c, eye, f, cam, line, glow }, sees) {
  const { markers, rail: lane } = passes[eye.level - 1],
    y = 12.6;
  for (const { z, turn } of markers) {
    const x = wayCenter(z, eye.level, false) - turn * (lane + 0.6),
      p = cam(x, y, z);
    if (p[2] < 4 || p[2] > 51 || !sees(x, z, y)) continue;
    const k = clamp((f / p[2]) * 0.17, 1.8, 7);
    c.save();
    c.globalAlpha = clamp((p[2] - 4) / 10) * clamp((51 - p[2]) / 14);
    for (const shift of [0, 1.7]) {
      const tail = x + turn * shift,
        tip = cam(tail + turn * 1.03, y, z);
      for (const side of [-1, 1]) {
        const a = cam(tail, y + side * 1.15, z);
        line(a, tip, '#041720', k * 2.65);
        line(a, tip, '#72ffbd55', k * 2);
        line(a, tip, '#aeffcf', k);
      }
      glow(tip, k * 5, mint, 0.8);
    }
    c.restore();
  }
}
// The marks are on the real ground, so a rise hides the lamps behind it.
function routeMarks(view) {
  const { eye } = view,
    { exit } = passes[eye.level - 1],
    sees = sightOf(view),
    first = Math.max(8, Math.floor((eye.z - 96) / 8) * 8);
  for (let z = first; z < Math.min(exit.z, eye.z + 96); z += 8) {
    wayLamps(view, sees, z, false);
    if (inFork(z, eye.level)) wayLamps(view, sees, z, true);
  }
  radarGrid(view, sees);
  openingLights(view, sees);
  bendArrows(view, sees);
  if (Math.abs(exit.z - eye.z) < 86 && sees(exit.x, exit.z, exit.y))
    windowGate(view, exit, 'next', true);
}
const rockTiles = obstacles.map((rocks) => rocks.flatMap(({ tiles }) => tiles)),
  hills = { far: 104, tint: [58, 120, 125], detail: 46, layered: true };
export const scene = {
  draw(view) {
    relief(view, { ...hills, rocks: rockTiles[view.eye.level - 1] })();
    if (!view.impact) routeMarks(view);
  },
  marks(view, state) {
    if (state !== 'flying') return;
    incoming(view);
    const { x, z, level, defence } = view.eye,
      ahead = Math.min(z + 24, defence.exit.z);
    locator(view, { x: wayCenter(ahead, level, nearShortcut(x, z, level)), y: 11, z: ahead });
  },
};
