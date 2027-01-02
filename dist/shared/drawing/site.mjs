// Tools for the buildings and lights around one place, for example a landing pad or a ship.
import { clamp } from '../numbers.mjs';
import { mint, red } from './paint.mjs';
import { near } from './view.mjs';

export const dark = '#152536',
  steel = '#758fa4',
  shine = '#e3f6ff';
/** The points of a circle with 48 parts, as lines in one path. `point(j)` is from `cam`. */
export function circle({ c, segment }, point) {
  c.beginPath();
  for (let j = 0; j < 48; j++) segment(point(j), point(j + 1));
}
function lightTools(view, { at, e, accent }) {
  const { line, glow, scale, disk } = view;
  /** A bright bar between two points. */
  function beam(from, to, col = accent, size = 1) {
    const u = at(...from),
      v = at(...to);
    if (u[2] < near && v[2] < near) return;
    line(u, v, col + '21', e * size * 8);
    line(u, v, col + '49', e * size * 3);
    line(u, v, col, e * size * 1.65);
    line(u, v, '#edffff', e * size * 0.48);
  }
  function lamp(place, col = accent, k = 1) {
    const l = at(...place);
    if (l[2] < near) return;
    glow(l, clamp(view.f / l[2], 0.85, 22) * k * 2.7, col);
    disk(...scale(l), e * k, col);
    disk(...scale(l), 0.58 * e * k, '#fbffff');
  }
  /** A row of windows. Some of them are dark. */
  function windows([x, y, z], w, count, col) {
    for (let i = 0; i < count; i++) {
      if ((i * 37 + Math.round(y * 9)) % 5 === 0) continue;
      const u = x + (i / count - 0.5) * w;
      line(at(u, y, z), at(u + (w / count) * 0.58, y, z), i % 4 ? col : '#eff8ff', 1.35 * e);
    }
  }
  return { beam, lamp, windows };
}
function wallTools(view, { at, e, way }) {
  const { face } = view;
  /** A box from its center and its size. Only the sides that face the camera are drawn. */
  function box([x, y, z], [w, h, d], paint = dark, trim = steel) {
    const x1 = x - w / 2,
      x2 = x + w / 2,
      y1 = y - h / 2,
      y2 = y + h / 2,
      z1 = z - d / 2,
      z2 = z + d / 2;
    const a = at(x1, y1, z1),
      b = at(x2, y1, z1),
      g = at(x2, y2, z1),
      j = at(x1, y2, z1);
    const A = at(x1, y1, z2),
      B = at(x2, y1, z2),
      G = at(x2, y2, z2),
      J = at(x1, y2, z2);
    if (-way.dx < x1) face([a, j, J, A], '#1a3347', trim, e * 0.8);
    if (-way.dx > x2) face([b, g, G, B], '#112234', trim, e * 0.8);
    if (-way.dy > y2) face([j, g, G, J], '#51677c', trim, e * 0.85);
    if (-way.dy < y1) face([a, b, B, A], '#060f1b', trim, e * 0.8);
    if (-way.dz < z1) face([a, b, g, j], paint, trim, e * 0.84);
    if (-way.dz > z2) face([A, B, G, J], paint, trim, e * 0.84);
  }
  /** A sign with warning stripes. The point is its lower left corner. */
  function caution([x, y, z], w, h) {
    const n = 8,
      u = w / n;
    face([at(x, y, z), at(x + w, y, z), at(x + w, y + h, z), at(x, y + h, z)], '#0d1b29');
    for (let i = 0; i < n; i++) {
      const j = x + u * i;
      face(
        [at(j, y, z), at(j + u * 0.48, y, z), at(j + u, y + h, z), at(j + u * 0.52, y + h, z)],
        '#9abac9',
      );
    }
  }
  return { box, caution };
}
/**
 * The tools for the place `p`. Their positions are from that place, in layout units. `at` gives a
 * point for the view, `way` is the way from the camera, and `unit` and `e` are the sizes of a
 * light and of an edge at this distance.
 */
export function siteAt(view, p, accent = mint) {
  const { eye, cam, f, line } = view,
    dx = p.x - eye.x,
    dy = p.y - eye.y,
    dz = p.z - eye.z,
    dist = Math.hypot(dx, dy, dz),
    unit = clamp(f / Math.max(1, dist), 0.8, 36);
  const site = {
    p,
    accent,
    way: { dx, dy, dz, dist },
    unit,
    e: clamp(unit * 0.095, 0.7, 2.4),
    at: (x, y, z) => cam(p.x + x, p.y + y, p.z + z),
  };
  Object.assign(site, lightTools(view, site), wallTools(view, site));
  site.antenna = ([x, y, z], h) => {
    site.box([x, y + h * 0.14, z], [0.9, h * 0.28, 0.87], '#344f63');
    line(site.at(x, y, z), site.at(x, y + h, z), shine, site.e);
    site.lamp([x, y + h, z], red, 1.25);
  };
  return site;
}
