// The scene of a flight with laps: the gates of its track and the marks on the ground between them.
import { clamp } from '../numbers.mjs';
import { gateW as W, gateH as H, cut, depth } from '../gates.mjs';
import { beacons, floor, lampPosts } from './ground.mjs';
import { blue, mint } from './paint.mjs';
import { relief } from './relief.mjs';

// The curve from one gate to the next. It starts and ends in the direction of the gates.
function curve(a, b, t) {
  const n = Math.hypot(a.x - b.x, a.z - b.z),
    h = t * t * (3 - 2 * t),
    u = n * t * (1 - t) * (1 - t),
    v = n * t * t * (t - 1);
  return [a.x * (1 - h) + b.x * h + u * a.s + v * b.s, a.z * (1 - h) + b.z * h + u * a.c + v * b.c];
}
// The way along the ground in short pieces, eight for each gate.
const wayOf = (gates) =>
  gates.flatMap((a, i) => {
    const b = gates[(i + 1) % gates.length];
    return Array.from({ length: 8 }, (_, k) => {
      const p = curve(a, b, k / 8),
        q = curve(a, b, (k + 1) / 8),
        l = Math.hypot(p[0] - q[0], p[1] - q[1]);
      return { p, q, s: (q[0] - p[0]) / l, c: (q[1] - p[1]) / l, k };
    });
  });
function wayEdge({ c, cam, segment, stroke }, way, side) {
  const r = side * 4.8;
  c.beginPath();
  for (const { p, q, s, c: cs } of way)
    segment(cam(p[0] + cs * r, 0.02, p[1] - s * r), cam(q[0] + cs * r, 0.02, q[1] - s * r));
  stroke('#67baebc9', 1.15);
  c.beginPath();
  for (const { p, s, c: cs } of way) {
    const a = p[0] + cs * r,
      b = p[1] - s * r;
    segment(cam(a, 0.026, b), cam(a + s * 0.73, 0.026, b + cs * 0.73));
  }
  stroke('#aedcfa', 2.45);
}
function wayMarks(view, way) {
  const { eye, cam, face } = view;
  for (const side of [-1, 1]) wayEdge(view, way, side);
  for (const { p, s, c: cs, k } of way) {
    if (k % 2 || Math.hypot(p[0] - eye.x, p[1] - eye.z) > 58) continue;
    const at = (x, z) => cam(p[0] + x * cs + z * s, 0.026, p[1] - x * s + z * cs);
    for (const u of [-0.54, 0])
      face(
        [
          at(-0.68, u - 0.4),
          at(0, u),
          at(0.68, u - 0.4),
          at(0.68, u - 0.22),
          at(0, u + 0.19),
          at(-0.68, u - 0.22),
        ],
        '#8afbc2c9',
      );
  }
}

// The colors and the measures of one gate for the drawing. `at` is in the plane of the frame, and
// `upright` keeps its height also for a dive gate, which has a flat frame.
function gateLook({ cam, eye, f }, a, active, distance) {
  const [nx, ny, nz] = a.normal,
    [ux, uy, uz] = a.up,
    coming = (eye.x - a.x) * nx + (eye.y - a.y) * ny + (eye.z - a.z) * nz < 0,
    k = f / Math.max(1, distance);
  return {
    a,
    active,
    k,
    lw: clamp(k * 0.054, 1, 7),
    color: active ? mint : blue,
    pale: active ? '#ddfffc' : '#a9d9ff',
    side: coming ? 0 : depth,
    back: coming ? depth : 0,
    at: (x, y, d = 0) =>
      cam(a.x + a.c * x + ux * y + nx * d, a.y + uy * y + ny * d, a.z - a.s * x + uz * y + nz * d),
    upright: (x, y, d) => cam(a.x + a.c * x + a.s * d, a.y + y, a.z - a.s * x + a.c * d),
  };
}
// The eight corners of the frame, at the distance r outside its opening.
function ring({ at }, r, d) {
  const x = W + r,
    y = H + r,
    l = cut + r * 0.48;
  return [
    at(-x + l, y, d),
    at(x - l, y, d),
    at(x, y - l, d),
    at(x, -y + l, d),
    at(x - l, -y, d),
    at(-x + l, -y, d),
    at(-x, -y + l, d),
    at(-x, y - l, d),
  ];
}
function outline({ c, segment, stroke }, corners, col, width) {
  c.beginPath();
  for (let i = 0; i < 8; i++) segment(corners[i], corners[(i + 1) % 8]);
  stroke(col, width);
}
function strip({ face }, [one, two], fill, [edge, width]) {
  for (let i = 0; i < 8; i++) {
    const j = (i + 1) % 8;
    face([one[i], one[j], two[j], two[i]], fill, edge, width);
  }
}
function legs({ line, glow }, { a, upright, side, k, lw, color }) {
  for (const sign of [-1, 1]) {
    const along = a.dive ? depth / 2 : side,
      pole = upright(sign * (W + 0.15), -a.y, along);
    glow(pole, k * 3.1, color, 0.28);
    line(pole, upright(sign * (W + 0.15), a.legTop + 0.16, along), '#071524', lw * 6.8);
    line(pole, upright(sign * (W + 0.15), a.legTop + 0.14, along), color, lw * 1.35);
  }
}
function frame(view, gate) {
  const { side, back, color, lw, active } = gate,
    inner = ring(gate, 0, side),
    outer = ring(gate, 0.39, side);
  strip(view, [ring(gate, 0.39, back), outer], '#182937', [color, 1]);
  strip(view, [ring(gate, 0, back), inner], active ? '#236353' : '#294975', [color, 0.8]);
  outline(view, ring(gate, 0.01, back), color, lw * 1.1);
  strip(view, [inner, outer], active ? '#143c35' : '#122440', [color, lw * 0.83]);
}
function frameLamps({ line }, { at, side, color, pale, lw }) {
  for (const sign of [-1, 1]) {
    for (let j = 0; j < 4; j++) {
      const y = -H + cut + (H - cut) * j * 0.5,
        x = sign * (W + 0.19);
      line(at(x, y + 0.13, side), at(x, y + (H - cut) * 0.5 - 0.13, side), color, lw * 1.6);
    }
    for (const l of [-1, 1]) {
      const x = W + 0.18,
        y = H + 0.18;
      line(at(sign * (x - 0.57), l * y, side), at(sign * x, l * (y - 0.57), side), pale, lw * 1.8);
    }
    line(at(sign * 1.58, H + 0.19, side), at(sign * 2.7, H + 0.19, side), color, lw * 1.8);
  }
}
// The black and white squares above the first gate.
function startBanner({ face }, { at, side }) {
  for (let j = 0; j < 2; j++)
    for (let i = 0; i < 14; i++) {
      const x = (i - 7) * 0.208,
        y = H + j * 0.195;
      face(
        [
          at(x, y, side),
          at(x + 0.209, y, side),
          at(x + 0.209, y + 0.196, side),
          at(x, y + 0.196, side),
        ],
        (i + j) % 2 ? '#e1ffff' : '#04101c',
      );
    }
}
function frameLight(view, gate) {
  const { c, glow } = view,
    { side, k, lw, color, pale } = gate,
    outer = ring(gate, 0.39, side),
    inner = ring(gate, 0.005, side);
  c.save();
  c.globalCompositeOperation = 'lighter';
  outline(view, outer, color + '0b', lw * 12);
  outline(view, outer, color + '14', lw * 6);
  outline(view, outer, color + '2f', lw * 2.8);
  outline(view, outer, color, lw * 1.23);
  outline(view, outer, pale, lw * 0.59);
  outline(view, inner, color + '28', lw * 5);
  outline(view, inner, pale, lw * 0.81);
  for (const p of outer) glow(p, k * 0.92, color);
  c.restore();
}
// The arrows above a dive gate point down into it.
function diveArrows({ line }, { upright, pale, lw }) {
  for (const y of [1, 2.2, 3.4]) {
    const tip = upright(0, y, 0);
    for (const x of [-1, 1]) line(tip, upright(x, y + 0.9, 0), pale, lw * 1.8);
  }
}
function gateName({ id }, started) {
  if (id) return 'GATE ' + String(id + 1).padStart(2, '0');
  return started ? 'FINISH' : 'START';
}
// Writes the text with space between the letters, and returns its width.
function spacedText(c, text, size) {
  const widthOf = (ch) => c.measureText(ch).width + 0.14 * size;
  let width = 0;
  for (const ch of text) width += widthOf(ch);
  let left = -width / 2;
  for (const ch of text) {
    const own = widthOf(ch);
    c.fillStyle = '#edffff';
    c.fillText(ch, left + own / 2, 0);
    left += own;
  }
  return width;
}
function gateLabel(view, { a, upright, k }) {
  const { c, eye, scale, stroke } = view,
    label = upright(0, (a.dive ? 4.3 : H) + 1.04, 0);
  if (label[2] <= 0.5) return;
  const [x, y] = scale(label),
    size = clamp(k * 0.55, 13, 35);
  c.save();
  c.translate(x, y);
  c.font = 'bold ' + size + 'px ' + 'Arial, sans-serif';
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.shadowColor = '#041123';
  c.shadowBlur = 6;
  const width = spacedText(c, gateName(a, eye.started), size);
  for (const sign of [-1, 1])
    for (let i = 0; i < 2; i++) {
      const x = sign * (width * 0.5 + size * (0.6 + 0.43 * i));
      c.beginPath();
      c.moveTo(x + sign * size * 0.29, -size * 0.35);
      c.lineTo(x, 0);
      c.lineTo(x + sign * size * 0.29, size * 0.35);
      stroke(i ? '#79e4ab' : '#aeffcf', size * 0.112);
    }
  c.restore();
}
function drawGate(view, a, active) {
  const center = view.cam(a.x, a.y, a.z),
    distance = center[2];
  if (distance < -5 || Math.abs(center[0]) * view.f > view.mid * (distance + 6) + view.f * 6)
    return;
  const gate = gateLook(view, a, active, distance);
  legs(view, gate);
  // A gate that is far away is only one line.
  if (gate.k < 6) {
    outline(view, ring(gate, 0.16, gate.side), gate.color, 1.65);
    return;
  }
  frame(view, gate);
  if (gate.k > 11) {
    frameLamps(view, gate);
    if (a.id === 0) startBanner(view, gate);
  }
  frameLight(view, gate);
  if (a.dive) diveArrows(view, gate);
  if (active && distance > 3) gateLabel(view, gate);
}
function drawGates(view) {
  const { eye } = view,
    d = (g) => (g.x - eye.x) ** 2 + (g.z - eye.z) ** 2 + (g.y - eye.y) ** 2;
  for (const a of [...eye.mission.track].sort((a, b) => d(b) - d(a)))
    drawGate(view, a, a.id === eye.next);
}
/**
 * The scene of a level with the gates of `track`. `clear` is the distance from the way to the
 * nearest lamp post. Without it, the level has all posts.
 */
export function lapScene(track, clear = 0) {
  const way = wayOf(track),
    posts = lampPosts.filter(([x, z]) =>
      way.every(({ p }) => Math.hypot(x - p[0], z - p[1]) > clear),
    );
  return {
    draw(view) {
      floor(view);
      beacons(view, posts);
      relief(view)();
      wayMarks(view, way);
      drawGates(view);
    },
  };
}
