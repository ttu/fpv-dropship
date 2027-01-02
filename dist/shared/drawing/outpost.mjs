// The outpost of the flights that end there, and the marks that show the way to it.
import { clamp } from '../numbers.mjs';
import { approach } from '../target.mjs';
import { diamond, locator } from './marks.mjs';
import { blue, ice, mint, red, tau } from './paint.mjs';
import { shine, siteAt } from './site.mjs';

// The solar panels on the side `x`, which is -1 or 1.
function panels({ line }, { at, box, e }, x) {
  for (let j = 0; j < 3; j++) {
    const center = x * (40 + j * 10);
    box([center, 0, 9], [9.3, 17 - j * 1.9, 1], '#142c43', '#8aa9be');
    for (let t = -3; t <= 3; t++) {
      const u = center + t * 1.25;
      line(at(u, -8 + j * 0.9, 8.48), at(u, 8 - j * 0.9, 8.48), '#496985', e * 0.7);
    }
    for (let t = -2; t <= 2; t++)
      line(at(center - 4.5, t * 2.7, 8.45), at(center + 4.5, t * 2.7, 8.45), '#7291ad', e * 0.85);
  }
}
function wing(view, site, x) {
  const { box, beam, lamp, antenna, caution, windows, accent } = site;
  panels(view, site, x);
  box([x * 44, 0, 6], [40, 1.9, 3], '#203342');
  beam([x * 36, 0.42, 4.4], [x * 63, 0.42, 4.4], blue, 0.88);
  lamp([x * 63, 1, 5], red, 1.5);
  box([x * 26, 0, 5], [21, 6, 6], '#2a3a4b', '#98b4c5');
  for (let j = 0; j < 4; j++) box([x * (20 + j * 3.1), 0, 3], [1.3, 6.8, 4], '#0a1522');
  box([x * 33, 0, 4], [5.5, 13, 7], '#395466', '#879faf');
  box([x * 33, 0, 0], [4.2, 9, 3], '#2c4154');
  beam([x * 32, 3, -1.6], [x * 32, -3, -1.6], accent, 0.85);
  beam([x * 34, 3, -1.6], [x * 34, -3, -1.6], accent, 0.85);
  antenna([x * 33, 6.5, 3], x > 0 ? 5 : 12);
  antenna([x * 30.7, 6, 4], x > 0 ? 10 : 6);
  caution([x * 26 - 4, -2.36, 1], 8, 0.96);
  windows([x * 26, 1, 1], 9, 8, '#90eaba');
  windows([x * 26, -0.5, 1], 10, 9, shine);
  lamp([x * 33, -6, 0], red, 1.4);
}
function ringTools({ c, face, segment, stroke }, { at, e }) {
  const polar = (r, i, z) => {
    const t = (i * tau) / 48;
    return at(r * Math.cos(t), r * Math.sin(t), z);
  };
  // A ring from the radius and depth `inner` to `outer`. `color` is a text or a function.
  function band(inner, outer, color, [border, width]) {
    const [r, z] = inner,
      [R, Z] = outer;
    for (let j = 0; j < 48; j++)
      face(
        [polar(r, j, z), polar(r, j + 1, z), polar(R, j + 1, Z), polar(R, j, Z)],
        typeof color === 'string' ? color : color(j),
        border,
        e * width,
      );
  }
  // A lit circle. It has an opening at each part that `gap` divides.
  function rail([r, z], col, size, gap = 0) {
    c.beginPath();
    for (let j = 0; j < 48; j++)
      if (!gap || j % gap !== 0) segment(polar(r, j, z), polar(r, j + 1, z));
    stroke(col + '22', e * size * 6);
    stroke(col + '58', e * size * 3);
    stroke(col, e * size * 1.6);
    stroke('#e6ffff', e * size * 0.62);
  }
  return { polar, band, rail };
}
function lockRings({ band, rail }, accent) {
  const every = (n, rest, color, other) => (j) => (j % n === rest ? color : other);
  band([20.3, 8], [20.3, 0.9], '#112239', ['#7595a9', 0.78]);
  band([9, 8], [8.85, 0], every(3, 0, '#0e273b', '#1b4a57'), ['#5993a6', 0.8]);
  rail([9, 7], blue, 1.5);
  rail([8.95, 4], accent, 0.98, 4);
  band([17.25, 0.8], [20.3, 0.9], every(3, 0, '#516e81', '#2a414f'), ['#8eafbe', 1]);
  band([14.4, 1.75], [17.2, 0.8], every(4, 0, '#192c3c', '#0a1623'), ['#688da6', 0.8]);
  band([11.9, 0.4], [14.4, 1.75], every(3, 1, '#1a3347', '#3b586e'), ['#9ab9cb', 0.88]);
  band([9, 0], [11.9, 0.4], every(2, 1, '#081928', '#1b3341'), ['#78adc5', 0.85]);
  rail([20.1, 0.86], blue, 1.05, 4);
  rail([17.3, 0.8], blue, 1, 6);
  rail([11.55, 0.2], accent, 1.16, 4);
  rail([8.94, 0.04], accent, 2.23);
}
function lockLights({ line, face, glow }, { box, lamp, e, unit, accent }, polar) {
  for (let j = 0; j < 48; j++) {
    if (j % 6 === 0) {
      const t = (tau * j) / 48,
        x = 18.9 * Math.cos(t),
        y = 18.9 * Math.sin(t);
      box([x, y, 0.8], [2.4, 2.4, 1.5], '#243748');
      lamp([x, y, 0], mint, 1.25);
    } else {
      const color = j % 3 ? '#b7d7e6' : '#81f6c0';
      line(polar(15.6, j + 0.13, 1.1), polar(15.6, j + 0.41, 1.1), color, 1.5 * e);
      line(polar(16.2, j + 0.53, 1.2), polar(16.2, j + 0.82, 1.2), shine, e);
    }
    if (j % 12 === 0)
      face([polar(11.35, j - 0.78, 0), polar(11.35, j + 0.78, 0), polar(9.5, j, 0)], '#b9fffc');
    if (j % 4 === 0) glow(polar(9, j, 0), unit * 4, accent);
  }
}
/** The station with its round lock in the middle. */
export function outpost(view) {
  const site = siteAt(view, approach(view.eye).p, ice);
  for (const side of [-1, 1]) wing(view, site, side);
  const rings = ringTools(view, site);
  lockRings(rings, site.accent);
  lockLights(view, site, rings.polar);
}
const cyan = '#84eaff';
/** Shows the next place on the way, also before the start and during a pause. */
export function outpostMarks(view, state) {
  if (state === 'complete') return;
  const { eye, f } = view,
    { dist } = approach(eye),
    p = eye.mission.waypoint(eye),
    hidden = locator(view, p, { color: cyan });
  if (dist > 9 && !hidden)
    diamond(view, p, clamp(clamp(f / Math.max(1, dist), 0.8, 36) * 0.84, 9, 24), [cyan, 2.3]);
}
