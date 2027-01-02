import { clamp } from '../../shared/numbers.mjs';
import { floor } from '../../shared/drawing/ground.mjs';
import { incoming, locator, radar, routeWindows } from '../../shared/drawing/marks.mjs';
import { between, relief } from '../../shared/drawing/relief.mjs';
import { approach } from '../../shared/target.mjs';
import { orbit, orbitSky, spaceDark } from './orbit-view.mjs';
import { landingPlace } from './pad-view.mjs';
import { belowClouds, weather } from './sky.mjs';
import { cloudLayer, fade, fog, prepareClouds, rain } from './weather-view.mjs';

const { base, top } = weather;
// Above this height, the hills are not visible.
const hillsEnd = 185;
const usualHills = { far: 338, tint: [58, 99, 123], edge: '#79b7cc76' };
// The part of a face above the height `lowest`, or null.
function partAbove(vertices, lowest) {
  if (vertices.every((p) => p[1] <= lowest)) return null;
  if (!vertices.some((p) => p[1] < lowest)) return vertices;
  const part = [];
  let a = vertices.at(-1);
  for (const b of vertices) {
    if (a[1] < lowest !== b[1] < lowest) {
      const t = (lowest - a[1]) / (b[1] - a[1]);
      part.push([a[0] + t * (b[0] - a[0]), lowest, a[2] + t * (b[2] - a[2])]);
    }
    if (b[1] >= lowest) part.push(b);
    a = b;
  }
  return part;
}
// High mountains have snow.
function snowColor(shade, { alt, light }) {
  const glint = clamp((alt - 80) * 0.017) * light,
    r = Math.floor(12 + shade * 62 + glint * 74),
    g = Math.floor(25 + shade * 103 + glint * 79),
    b = Math.floor(46 + shade * 128 + glint * 71);
  return 'rgb(' + r + ',' + g + ',' + b + ')';
}
// From above, only the tops of the mountains are higher than the clouds.
function hillsAbove(height) {
  const lowest = Math.min(top, height - 9);
  return {
    ...usualHills,
    edge: '#aaeaff8f',
    gleam: '#9be3ff40',
    lowest,
    cut: (vertices) => partAbove(vertices, lowest),
    color: snowColor,
    fade: (alt) => clamp((alt - lowest + 14) / 39),
  };
}
function inLayer(c, alpha, draw) {
  c.save();
  c.globalAlpha = alpha;
  draw();
  c.restore();
}
function landscapeBelow(view, hills) {
  floor(view);
  between(hills, approach(view.eye).offset - 50, () => landingPlace(view));
}
// The place of the radar leaves room for the instruments of this level.
const radarPlace = { span: 25, high: 0.248, top: 61, tall: 0.263 };
export const scene = {
  // The sky changes with the height, so a new height can need a new picture.
  skyPhase: ({ y }) => Math.round(spaceDark(y) * 35),
  sky: orbitSky,
  inCloud: ({ y }) => y >= base && y <= top,
  draw(view) {
    const { c, eye, impact } = view,
      { y } = eye,
      haze = fade(base - 7, base + 14, y) * (1 - fade(top - 12, top + 7, y)),
      visibility = 1 - fade(base - 5, base + 19, y),
      space = fade(153, 235, y);
    prepareClouds();
    if (space > 0) orbit(view, space);
    if (space < 1) {
      const hills = y < hillsEnd && relief(view, belowClouds(y) ? usualHills : hillsAbove(y));
      cloudLayer(view, haze, 1 - space);
      if (!belowClouds(y) && hills) inLayer(c, 1 - fade(151, hillsEnd, y), hills);
      if (visibility > 0) inLayer(c, visibility, () => landscapeBelow(view, hills));
      fog(view, haze);
      rain(view, 1 - fade(top - 16, top + 1, y));
    }
    if (!impact) routeWindows(view);
  },
  marks(view, state) {
    if (state !== 'flying') return;
    incoming(view);
    const { eye } = view,
      { next, gates } = eye.defence;
    if (next < gates.length) {
      locator(view, gates[next]);
      return;
    }
    if (eye.y >= 68) return;
    const a = approach(eye);
    if (a.offset < 48) radar(view, a, radarPlace);
    else locator(view, a.p);
  },
};
