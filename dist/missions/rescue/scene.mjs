import { clamp } from '../../shared/numbers.mjs';
import { floor } from '../../shared/drawing/ground.mjs';
import { diamond, locator, radar } from '../../shared/drawing/marks.mjs';
import { amber, ice, mint, tau } from '../../shared/drawing/paint.mjs';
import { circle } from '../../shared/drawing/site.mjs';
import { drawStreets, nearStreets } from '../../shared/drawing/streets.mjs';
import { near } from '../../shared/drawing/view.mjs';
import { approach } from '../../shared/target.mjs';
import { patientMarkers, rescues, rescueTarget } from './trip.mjs';

// The light is higher than the highest tower, so it also shows from above the roofs.
const lightHeight = 230;
function ring(view, { x, z, roof = 0, radius: rim }, color) {
  const { eye, f, cam, face, stroke } = view,
    d = Math.hypot(x - eye.x, eye.y - roof, z - eye.z),
    width = clamp((f * 0.12) / Math.max(1, d), 0.8, 4);
  const at = (r, i) =>
    cam(x + r * Math.cos((i * tau) / 48), roof + 0.04, z + r * Math.sin((i * tau) / 48));
  face(
    Array.from({ length: 48 }, (_, i) => at(rim, i)),
    '#0e1e2bcc',
  );
  for (const r of [rim * 0.55, rim]) {
    circle(view, (i) => at(r, i));
    stroke(color + '40', width * 5);
    stroke(color, width * 1.6);
  }
}
function clinicPad(view) {
  const { eye, cam, face } = view,
    { clinic, radius } = rescues[eye.level - 1],
    { x, z } = clinic;
  const bar = (w, d) =>
    face(
      [
        [-w, -d],
        [w, -d],
        [w, d],
        [-w, d],
      ].map(([u, v]) => cam(x + u, 0.05, z + v)),
      '#d8ffe9',
    );
  ring(view, { x, z, radius }, mint);
  bar(4.5, 1.5);
  bar(1.5, 4.5);
}
function skyLight({ eye, f, cam, line, glow }, { x, z, roof }, color) {
  const bottom = cam(x, roof, z),
    top = cam(x, lightHeight, z),
    width = clamp((f * 0.5) / Math.max(1, Math.hypot(x - eye.x, z - eye.z)), 1.2, 7);
  line(bottom, top, color + '30', width * 5);
  line(bottom, top, color, width);
  line(bottom, top, '#f4fff9', width * 0.35);
  glow(top, width * 9, color);
}
// The bodies of two people, as lines between points. One lies on a stretcher. `wave` is the way
// of the hand of the other one, who stands beside it.
const people = (wave) => [
  {
    color: amber,
    lines: [
      [
        [-1, 0.45, 0],
        [0.6, 0.45, 0],
      ],
    ],
    head: [0.85, 0.5, 0],
  },
  {
    color: ice,
    lines: [
      [
        [-0.2, 0, 1],
        [0, 0.85, 1],
        [0.2, 0, 1],
      ],
      [
        [0, 0.85, 1],
        [0, 1.45, 1],
        [0.35 + wave, 2.05, 1],
      ],
    ],
    head: [0, 1.65, 1],
  },
];
function patient({ c, eye, f, cam, scale, line, segment, stroke, disk }, { x, z, roof }) {
  const m = 1 / eye.scale,
    at = (u, y, v) => cam(x + u * m, roof + y * m, z + v * m),
    d = Math.hypot(x - eye.x, eye.y - roof, z - eye.z),
    width = clamp((f * 0.16 * m) / Math.max(1, d), 1, 9);
  line(at(-1.1, 0.3, 0), at(1.1, 0.3, 0), '#dfeaf2', width * 1.7);
  for (const { color, lines, head } of people(0.35 * Math.sin(eye.time * 6))) {
    for (const points of lines) {
      c.beginPath();
      points.slice(1).forEach((p, i) => segment(at(...points[i]), at(...p)));
      stroke(color, width);
    }
    const h = at(...head);
    if (h[2] > near) disk(...scale(h), clamp((f * 0.14 * m) / h[2], 1, 30), '#fff5cc');
  }
}
// A pilot above the roof sees the patient in front of the tower. A pilot below it sees only the
// tower.
function markerDepth({ eye }, { x, z, roof }, items) {
  const tower =
    roof &&
    items.find(({ b }) => b?.height === roof && b.x0 < x && x < b.x1 && b.z0 < z && z < b.z1);
  if (tower) return tower.d + (eye.y > roof ? -0.01 : 0.01);
  return (x - eye.x) ** 2 + (z - eye.z) ** 2;
}
function drawMarker(view, place, { aboard, color }) {
  if (place.roof) ring(view, place, amber);
  skyLight(view, place, color);
  if (!aboard) patient(view, place);
}
// The player can also choose a patient who is not the nearest one.
function otherPatients(view, target, arrow) {
  const { c, eye } = view;
  c.save();
  c.globalAlpha = 0.6;
  for (const other of patientMarkers(eye.rescue, eye.level))
    if ((other.x !== target.x || other.z !== target.z) && !locator(view, other, arrow))
      diamond(view, other, 9, [amber, 2.3]);
  c.restore();
}
export const scene = {
  draw(view) {
    floor(view);
    const { level, rescue } = view.eye,
      { aboard } = rescue,
      { items } = nearStreets(view),
      patients = patientMarkers(rescue, level),
      targets = aboard ? [rescueTarget(rescue, level)] : patients,
      look = { aboard, color: aboard ? mint : amber };
    clinicPad(view);
    for (const place of patients) if (!place.roof) ring(view, place, amber);
    for (const place of targets)
      items.push({
        draw: () => drawMarker(view, place, look),
        d: markerDepth(view, place, items),
      });
    drawStreets(
      view,
      items,
      targets.map((place) => () => skyLight(view, place, look.color)),
    );
  },
  marks(view, state) {
    if (state !== 'flying') return;
    const { eye, f, wide, h } = view,
      { aboard } = eye.rescue,
      a = approach(eye),
      color = aboard ? mint : amber,
      // On a phone on its side, the sticks would cover an arrow at the edge.
      arrow = { color: aboard ? '#99ffc8' : amber, reach: wide && h < 500 ? 0.2 : 0.4 };
    otherPatients(view, a.p, arrow);
    // Inside the circle, an arrow has no useful direction. The radar shows the center.
    if (!a.inside) locator(view, a.p, arrow);
    const unit = clamp(f / Math.max(1, a.dist), 0.8, 36);
    if (a.dist > 9) diamond(view, a.p, clamp(unit * 0.84, 9, 24), [color, 2.3]);
    if (a.offset < 40) radar(view, a);
  },
};
