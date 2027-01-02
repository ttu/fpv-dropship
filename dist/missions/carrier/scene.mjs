import { clamp } from '../../shared/numbers.mjs';
import { incoming, locator, routeWindows } from '../../shared/drawing/marks.mjs';
import { orderTree } from '../../shared/drawing/order.mjs';
import { amber, gradient, mint, red } from '../../shared/drawing/paint.mjs';
import { siteAt } from '../../shared/drawing/site.mjs';
import { starField } from '../../shared/drawing/sky.mjs';
import { boardingCue } from './rules.mjs';
import { runs, wayfarer } from './runs.mjs';
import { shipParts } from './ship-view.mjs';
import { aboard, flagship } from './ships.mjs';
import { escortAt, gapTiming } from './traffic.mjs';

// A ship does not change, so its drawing order is necessary only once.
const orders = new Map(
  [flagship, ...runs.flatMap(({ objects }) => objects.map((b) => b.solids).filter(Boolean))].map(
    (solids) => [solids, orderTree(solids)],
  ),
);
function spaceSky(view) {
  const { c, w, h, mid, cy } = view,
    light = c.createRadialGradient(mid, cy, 0, mid, cy, Math.hypot(w, h) * 0.66);
  c.fillStyle = gradient(light, [0, '#112838', 0.37, '#081927', 0.78, '#030915', 1, '#020611']);
  c.fillRect(-1, -1, w + 2, h + 2);
  starField(view, true);
}

function openHatch({ box, beam }, { width: X, height: Y }) {
  box([0, 0, 0.42], [2 * X, 2 * Y, 0.84], '#04101b', '#8effd0');
  for (let j = 0; j < 4; j++)
    for (const k of [-1, 1]) {
      const u = X * (1 - j * 0.21),
        v = Y * (1 - j * 0.21);
      beam([-u, k * v, 0], [u, k * v, 0], mint, 0.7);
      beam([k * u, -v, 0], [k * u, v, 0], mint, 0.7);
    }
}
// The lit door has the size that the rules test.
function closedHatch({ line }, { at, box, beam }, { width: X, height: Y }) {
  box([0, 0, 0.42], [2 * X, 2 * Y, 0.84], '#533820', '#ffc05c');
  for (const k of [-1, 1]) {
    beam([-X, Y * k, 0], [X, Y * k, 0], amber, 1.7);
    beam([X * k, -Y, 0], [X * k, Y, 0], amber, 1.7);
    beam([k * X * 0.72, -Y * 0.52, 0], [k * X * 0.32, 0, 0], amber);
    beam([k * X * 0.72, Y * 0.52, 0], [k * X * 0.32, 0, 0], amber);
    line(at(k * 0.4, -Y, 0), at(k * 0.4, Y, 0), '#0c1820', 2);
  }
}
function enemyShip(view) {
  const { eye, line, face } = view,
    p = wayfarer(eye.time, eye.level),
    site = siteAt(view, p),
    { at, e } = site,
    run = runs[eye.level - 1];
  // The bow points away from the pilot.
  const from = { x: eye.x - p.x, y: eye.y - p.y, z: p.z - eye.z };
  shipParts(view, orders.get(flagship), { from, at: (x, y, z) => at(x, y, -z) });
  for (const k of [-1, 1]) line(at(k * 86, 0, 0), at(k * 166, 0, 0), red, e * 1.6);
  // The bay around the hatch.
  for (const [x, y, trim] of [
    [36, 16, '#b0605c'],
    [26, 12, '#8a4a4c'],
  ])
    face([at(-x, -y, 0), at(x, -y, 0), at(x, y, 0), at(-x, y, 0)], '#10080e', trim, e * 1.15);
  if (eye.complete) openHatch(site, run);
  else closedHatch(view, site, run);
}
function freight(view, cargo) {
  const { line } = view,
    { w, h, d } = cargo,
    { at, box, way, e } = siteAt(view, cargo),
    X = w / 2,
    Y = h / 2,
    Z = -d / 2;
  box([0, 0, 0], [w, h, d], '#081622', '#62879e');
  if (view.eye.z >= cargo.z + Z || way.dist > 162) return;
  // These lines are not bright, so that the pilot sees the cyan edges of the moving ships.
  for (const k of [-1, 1]) {
    line(at(-X + 1, k * (Y - 1), Z), at(X - 1, k * (Y - 1), Z), '#829aab', e);
    line(at(-X + 1.5, k * (Y - 1), Z), at(X - 1.5, -k * (Y - 1), Z), '#62879e', e);
  }
}
// A ship that crosses the way, with its bounds at this time.
function crossingShip(b, time) {
  const ship = escortAt(b, time),
    { x0, x1, base, height, z1 } = orders.get(b.solids),
    stern = ship.x + ship.side * z1;
  ship.bounds = {
    x0: Math.min(ship.x, stern),
    x1: Math.max(ship.x, stern),
    base: ship.y + base,
    height: ship.y + height,
    z0: ship.z + x0,
    z1: ship.z + x1,
  };
  return ship;
}
function escort(view, ship) {
  shipParts(view, orders.get(ship.solids), {
    from: aboard(ship, view.eye),
    at: (x, y, z) => view.cam(ship.x + ship.side * z, ship.y + y, ship.z + x),
  });
}
function passage(view, p) {
  const { eye, w, f, cam, face, glow, boundsVisible } = view;
  // The way out of the wreck is lit, so the pilot sees it from the other end.
  const exit = p.kind === 'wreck' && cam(p.x, p.y, p.z1);
  if (exit) glow(exit, clamp((f * 14) / exit[2], 4, 0.5 * w), mint);
  shipParts(view, orders.get(p.solids), { from: eye, at: cam }, boundsVisible);
  if (!exit || eye.z >= p.z1) return;
  const [floor, left, right, roof] = p.solids,
    corner = (x, y) => cam(x, y, p.z1);
  face(
    [
      corner(left.x1, floor.height),
      corner(right.x0, floor.height),
      corner(right.x0, roof.base),
      corner(left.x1, roof.base),
    ],
    null,
    mint,
    2.4,
  );
}
const drawObject = { passage, escort, cargo: freight };
// A ship is much longer than the distance between two ships. The order is therefore by the depth,
// not by the distance to a bow that can be far outside the screen.
const distanceTo = (b, eye) =>
  b.type === 'passage' ? Math.max(b.z0 - eye.z, eye.z - b.z1, 0) : Math.abs(b.z - eye.z);
// The two ships of a crossing have the same depth. The gap between them is along their course.
function gapTo({ type, vx, bounds }, eye) {
  if (type !== 'escort') return 0;
  return vx
    ? Math.max(bounds.x0 - eye.x, eye.x - bounds.x1)
    : Math.max(bounds.base - eye.y, eye.y - bounds.height);
}
function objectsInView({ eye, cam, boundsVisible }) {
  const isVisible = (b) =>
    b.type === 'cargo'
      ? cam(b.x, b.y, b.z)[2] > -12
      : boundsVisible(b.bounds ?? orders.get(b.solids));
  return runs[eye.level - 1].objects
    .map((b) => (b.type === 'escort' ? crossingShip(b, eye.time) : b))
    .filter(isVisible)
    .sort((a, b) => distanceTo(b, eye) - distanceTo(a, eye) || gapTo(b, eye) - gapTo(a, eye));
}
// A frame around the hatch. It is green when the drone is fast enough.
function hatchFrame({ c, f, cam, scale, stroke }, aim, fast) {
  const p = cam(aim.x, aim.y, aim.z),
    [x, y] = scale(p),
    r = clamp((f * 2.1) / p[2], 12, 30);
  c.save();
  c.translate(x, y);
  c.beginPath();
  for (let i = 0; i < 4; i++) {
    c.moveTo(-r, -0.48 * r);
    c.lineTo(-r, -r);
    c.lineTo(-0.48 * r, -r);
    c.rotate(Math.PI / 2);
  }
  stroke('#071119', 5);
  stroke(fast ? '#a1ffcb' : '#ffc05c', 2.5);
  c.restore();
}
const isBlocked = (time) => (gate) => gapTiming(gate, time)?.open === false;
export const scene = {
  sky: spaceSky,
  draw(view) {
    const { c } = view,
      run = runs[view.eye.level - 1];
    // After the ram, the camera moves back to show the open hull.
    if (view.eye.complete) {
      const { x, y } = wayfarer(view.eye.time, view.eye.level);
      view.eye = { ...view.eye, x, y, z: view.eye.z - 22 };
    }
    const { eye } = view;
    c.save();
    c.globalAlpha = clamp((340 - Math.abs(run.end - eye.z)) / 150);
    if (c.globalAlpha > 0) enemyShip(view);
    c.restore();
    for (const b of objectsInView(view)) {
      // Traffic that is far away is weak. The next crossing is clear long before the pilot is there.
      const alpha = clamp((265 - distanceTo(b, eye)) / 130);
      if (!alpha) continue;
      c.save();
      c.globalAlpha = alpha;
      drawObject[b.type](view, b);
      c.restore();
    }
  },
  marks(view, state) {
    if (state === 'complete') return;
    const { eye } = view,
      { run, next, aim, closing } = boardingCue(eye);
    routeWindows(view, { dot: 2.4, isBlocked: isBlocked(eye.time) });
    if (!locator(view, aim) && next === -1) hatchFrame(view, aim, closing >= run.ram);
    if (state === 'flying') incoming(view);
  },
};
