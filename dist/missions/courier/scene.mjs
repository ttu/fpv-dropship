import { clamp } from '../../shared/numbers.mjs';
import { floor } from '../../shared/drawing/ground.mjs';
import { locator } from '../../shared/drawing/marks.mjs';
import { amber, red } from '../../shared/drawing/paint.mjs';
import { crossing, tower } from '../../shared/drawing/streets.mjs';
import { cityAt, courierAt } from './route.mjs';

// The plates of one half of the ship: their corners and their color. The corners are from the
// middle of the ship to the side, up and ahead.
const plates = [
  [
    [
      [0.28, 0.2, 2],
      [2.65, 0.48, -1.45],
      [1.16, -0.16, -1.05],
      [0.3, -0.24, -1.5],
    ],
    '#7a4627',
  ],
  [
    [
      [1, 0.18, 0],
      [1.6, 1.04, -1.9],
      [1.12, 0.03, -1.56],
    ],
    '#3c3540',
  ],
  [
    [
      [0, 0.47, 0.8],
      [0.44, 0.2, 2.3],
      [1.33, 0.16, -1.6],
      [0, 0.58, -1.35],
    ],
    '#514243',
  ],
  [
    [
      [0, 0.58, -1.35],
      [1.33, 0.16, -1.6],
      [0.86, -0.51, -1.58],
      [0, -0.52, -1.62],
    ],
    '#221e2a',
  ],
];
// Turns a point of the ship to its heading, climb and bank.
function onShip({ cam }, { x, y, z, heading, climb, bank }) {
  const { sin, cos } = Math;
  return (u, v, l) => {
    const r = u * cos(bank) + v * sin(bank),
      up = v * cos(bank) - u * sin(bank),
      ahead = l * cos(climb) - up * sin(climb);
    return cam(
      x + r * cos(heading) + ahead * sin(heading),
      y + up * cos(climb) + l * sin(climb),
      z + ahead * cos(heading) - r * sin(heading),
    );
  };
}
function leader(view, ship) {
  const { f, face, glow, line } = view,
    { braking } = ship,
    at = onShip(view, ship);
  for (const side of [-1, 1]) {
    for (const [points, color] of plates)
      face(
        points.map(([u, v, l]) => at(side * u, v, l)),
        color,
        '#ffca73',
        1.45,
      );
    const a = at(side * 0.44, -0.06, -1.7),
      b = at(side * 1.03, -0.06, -1.7);
    glow(a, clamp((f * 1.2) / Math.max(a[2], 1), 7, 55), braking ? red : amber, 0.73);
    line(a, b, braking ? '#ff3b30' : '#ff8b22', braking ? 8 : 5);
    line(a, b, '#fff6b8', 2.4);
  }
}
// The buildings on the screen with their distance.
function buildingsInView({ eye, boundsVisible }) {
  const visible = [];
  for (const b of cityAt(eye.level).solids) {
    const dz = Math.max(b.z0 - eye.z, eye.z - b.z1, 0);
    if (dz > 220) continue;
    const dy = Math.max(b.base - eye.y, eye.y - b.height, 0),
      d = Math.hypot(dz, dy, Math.max(b.x0 - eye.x, eye.x - b.x1, 0));
    if (d <= 220 && boundsVisible(b)) visible.push({ b, d });
  }
  return visible;
}
// The short trail shows the way of the leader, also around a corner.
function trail({ c, eye, cam, rot, line }, speed) {
  if (eye.launchDelay) return;
  for (let i = 0; i < 10; i++) {
    const a = courierAt(eye.time - (3 + i * 1.9) / speed, eye.level),
      b = courierAt(eye.time - (4 + i * 1.9) / speed, eye.level),
      start = cam(a.x, a.y, a.z),
      end = cam(b.x, b.y, b.z);
    if (Math.hypot(a.x - eye.x, a.z - eye.z) < 4) continue;
    c.globalAlpha = 0.92 - 0.078 * i;
    for (const side of [-1, 1]) {
      const { sin, cos } = Math,
        shift = rot(side * 0.74 * cos(a.heading), -0.15, -side * 0.74 * sin(a.heading));
      line(
        start.map((n, j) => n + shift[j]),
        end.map((n, j) => n + shift[j]),
        amber,
        2,
      );
    }
  }
  c.globalAlpha = 1;
}
export const scene = {
  draw(view) {
    floor(view);
    const { eye } = view,
      ship = courierAt(eye.time, eye.level);
    // The distance of a building is the one to its nearest point. A corner can then hide the
    // leader for a moment.
    const items = [
      { d: Math.hypot(ship.x - eye.x, ship.y - eye.y, ship.z - eye.z) },
      ...buildingsInView(view),
    ];
    for (const { b, d } of items.sort((a, b) => b.d - a.d)) {
      if (!b) leader(view, ship);
      else if (b.kind === 'tower' || b.kind === 'roof') tower(view, b, d, false);
      else crossing(view, b, d);
    }
    trail(view, ship.speed);
  },
  // The corners of a frame around the leader.
  marks(view, state) {
    if (state === 'complete') return;
    const { c, eye, w, h, f, cam, scale, stroke } = view,
      ship = courierAt(eye.time, eye.level);
    if (locator(view, ship, { color: amber })) return;
    const a = cam(ship.x, ship.y, ship.z),
      [x, y] = scale(a),
      r = clamp((3.2 * f) / a[2], 16, Math.min(w, h) * 0.22),
      t = r * 0.56;
    c.beginPath();
    for (const i of [-1, 1])
      for (const j of [-1, 1]) {
        c.moveTo(x + i * (r - 8), y + j * t);
        c.lineTo(x + i * r, y + j * t);
        c.lineTo(x + i * r, y + j * (t - 7));
      }
    stroke('#21171c', 3.6);
    stroke(eye.lost ? '#ff785f' : '#ffd481', 1.8);
  },
};
