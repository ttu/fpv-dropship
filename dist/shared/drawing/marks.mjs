// The marks for the pilot. The renderer draws them on the monitor after the video signal, so a bad
// signal does not hide them. Some levels also draw gates in the camera picture with these tools.
import { shotLead } from '../defence.mjs';
import { clamp } from '../numbers.mjs';
import { vectorBurst } from '../burst.mjs';
import { amber, ice, mint, red, tau } from './paint.mjs';

/**
 * Shows an arrow to a place outside the screen. Returns false if the place is on the screen.
 * `reach` is the distance of the arrow from the middle, as a part of the width.
 */
export function locator(view, place, { color = '#99ffc8', reach = 0.4 } = {}) {
  const { c, w, h, mid, cy, scale, path } = view,
    p = view.cam(place.x, place.y, place.z),
    [x, y] = scale(p);
  if (p[2] > 0.1 && x > w * 0.05 && x < w * 0.95 && y > h * 0.1 && y < h * 0.9) return false;
  const angle = Math.atan2(-p[1], p[0] || 0.00001),
    dx = Math.cos(angle),
    dy = Math.sin(angle),
    r = Math.min((w * reach) / Math.abs(dx), (h * 0.28) / Math.abs(dy));
  c.save();
  c.translate(mid + r * dx, cy + r * dy);
  c.rotate(angle);
  c.shadowBlur = 5;
  c.shadowColor = '#012641';
  path([
    [10, 0],
    [-7, -8],
    [-4, 0],
    [-7, 8],
  ]);
  c.fillStyle = color;
  c.fill();
  c.restore();
  return true;
}
export function diamond({ c, cam, scale, stroke }, p, r, [color, width]) {
  const point = cam(p.x, p.y, p.z);
  if (point[2] <= 0.5) return;
  const [x, y] = scale(point);
  c.beginPath();
  c.moveTo(x - r, y);
  c.lineTo(x, y - r);
  c.lineTo(x + r, y);
  c.lineTo(x, y + r);
  c.closePath();
  stroke('#00122eaa', 4);
  stroke(color, width);
}
// The place of the radar on a wide screen: the part of the height and the smallest distance from
// the top. `tall` is the part of the height on other screens.
const usualRadar = { span: 18, high: 0.22, top: 54, tall: 0.239 };
/**
 * The place to land from above. `a` is the approach of the level. `span` is the distance at the
 * edge of the circle in layout units. `place` can replace each value of `usualRadar`.
 */
export function radar(view, a, place = usualRadar) {
  const { c, h, mid, wide, eye, path, disk, stroke } = view,
    { span, high, top, tall } = place,
    radius = clamp(h * 0.079, 26, 52),
    facing = Math.atan2(eye.fwd[0], eye.fwd[2]),
    r = Math.min(1, a.offset / span) * radius * 0.84,
    theta = Math.atan2(a.dx, a.dz) - facing;
  c.save();
  c.translate(mid, wide ? Math.max(h * high, top + radius) : h * tall);
  disk(0, 0, radius, '#041724de');
  stroke('#78aec4', 1);
  c.beginPath();
  c.moveTo(-radius, 0);
  c.lineTo(radius, 0);
  c.moveTo(0, -radius);
  c.lineTo(0, radius);
  stroke('#79a5c078', 1);
  disk(
    r * Math.sin(theta),
    -r * Math.cos(theta),
    (a.padRadius / span) * radius * 0.84,
    a.ready ? '#66ffb638' : '#ffad353e',
  );
  stroke(a.ready ? '#93ffbf' : '#ffcd84', 1.7);
  if (a.progress) {
    c.beginPath();
    c.arc(0, 0, radius, -Math.PI / 2, -Math.PI / 2 + a.progress * tau);
    stroke(mint, 4);
  }
  path([
    [0, -6],
    [-4, 5],
    [0, 3],
    [4, 5],
  ]);
  c.fillStyle = '#93ffbf';
  c.fill();
  c.restore();
}

// The colors of a gate: the lines, the light in their middle and the strength.
const look = {
  next: { color: mint, core: '#e1fff5', width: 1.77 },
  blocked: { color: amber, core: '#fff0cc', width: 1.77 },
  later: { color: ice, core: null, width: 2.1 },
};
function gateRails({ line, glow }, { at, k, color, core, width }, exit) {
  const rail = (a, b) => {
    line(a, b, color + '46', k * 6);
    line(a, b, '#021725ed', k * 3.35);
    line(a, b, color, k * width);
    if (core) line(a, b, core, k * 0.56);
  };
  const corner = (side, end) => {
    rail(at(side, end * 0.62), at(side, end));
    rail(at(side, end), at(side * 0.69, end));
    if (!core) return;
    glow(at(side, end), k * 8, color);
    for (let i = 0; i < 3; i++) {
      const a = 0.62 - 0.065 * i;
      line(at(side * a, end), at(side * (a - 0.035), end), color, k * 1.5);
    }
  };
  const dashes = (side) => {
    for (let i = -5; i < 5; i++) {
      line(at(side, i * 0.12), at(side, i * 0.12 + 0.066), color, k * 0.86);
      line(at(i * 0.12, side), at(i * 0.12 + 0.066, side), color, k * 0.86);
    }
  };
  for (const side of [-1, 1]) {
    for (const end of [-1, 1]) corner(side, end);
    if (exit) {
      rail(at(side, -0.62), at(side, 0.62));
      rail(at(side * 0.69, 1), at(0, 1));
    } else dashes(side);
    if (!core) continue;
    rail(at(side * 0.93, 0.12), at(side * 0.84, 0));
    rail(at(side * 0.84, 0), at(side * 0.93, -0.12));
  }
}
/**
 * A gate that has no solid frame. Its opening is the one that the rules test, and the lines are
 * just outside it. `kind` is a key of `look`, and `exit` is true for the gate that ends a flight.
 */
export function windowGate(view, gate, kind, exit = false) {
  const { c, f, cam } = view,
    { x, y, z, halfWidth: u, halfHeight: v } = gate,
    center = cam(x, y, z);
  if (center[2] < 0.6) return;
  c.save();
  c.globalAlpha = kind === 'later' ? 0.68 : clamp(center[2] / 4, 0.28, 1);
  const k = clamp((f / center[2]) * 0.205, 1.6, 6),
    at = (i, j) => cam(x + i * u, y + j * v, z);
  gateRails(view, { ...look[kind], at, k }, exit);
  c.restore();
}
/**
 * The next three gates of the enemy defence, with dots on the way between them. `dot` is the
 * smallest size of a dot. `isBlocked` tells if a ship is in the next gate.
 */
export function routeWindows(view, { dot = 1.75, isBlocked = () => false } = {}) {
  const { eye, f, cam, scale, disk } = view,
    { next, gates } = eye.defence;
  // The dots show where the turn goes before the current gate fills the screen.
  for (let j = next; j < Math.min(next + 2, gates.length - 1); j++) {
    const a = gates[j],
      b = gates[j + 1];
    for (let n = 1; n < 12; n++) {
      const t = n / 12,
        p = cam(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t, a.z + (b.z - a.z) * t);
      if (p[2] < 3) continue;
      const [x, y] = scale(p),
        r = clamp((f * 0.25) / p[2], dot, 4);
      disk(x, y, r + 1.1, '#0c243acc');
      disk(x, y, r, j === next ? '#b8ffe6' : '#76b2c4');
    }
  }
  const nextKind = (gate) => (isBlocked(gate) ? 'blocked' : 'next');
  for (let i = Math.min(gates.length - 1, next + 2); i >= next; i--)
    windowGate(view, gates[i], i === next ? nextKind(gates[i]) : 'later');
}

const flashTime = 0.36;
function tracer({ c, halos, stroke }, from, to, t) {
  const pos = (n) => from.map((v, i) => v + (to[i] - v) * n),
    [a, b] = pos(Math.max(0, t - 0.65)),
    [u, v] = pos(t);
  c.beginPath();
  c.moveTo(a, b);
  c.lineTo(u, v);
  stroke('#ff421e55', 9);
  stroke('#ff5732', 3.5);
  stroke('#fff5b4', 1.4);
  c.drawImage(halos[red], u - 28, v - 28, 56, 56);
}
/**
 * The shot of the enemy. It comes from the side during the last part of the countdown. If the
 * pilot is safe again before its end, there is no shot.
 */
export function incoming(view) {
  const { c, eye, w, h, mid, cy } = view,
    d = eye.defence,
    since = eye.time - d.lastHit,
    hit = !(d.exposed && d.countdown <= shotLead);
  if (hit && since > flashTime) return;
  const side = (d.hits - (hit ? 1 : 0)) % 2 ? 1 : -1,
    x = mid + side * w * 0.14,
    y = cy + h * 0.055;
  c.save();
  c.globalAlpha = hit ? clamp(1 - since / flashTime) : 1;
  if (hit)
    vectorBurst(c, x, y, {
      size: Math.min(w, h) * 0.23,
      phase: since / flashTime,
      angle: side * 0.4,
    });
  else tracer(view, [mid + side * w * 0.47, h * 0.29], [x, y], 1 - d.countdown / shotLead);
  c.restore();
}
