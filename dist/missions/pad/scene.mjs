import { clamp } from '../../shared/numbers.mjs';
import { beacons, floor } from '../../shared/drawing/ground.mjs';
import { diamond, locator, radar } from '../../shared/drawing/marks.mjs';
import { amber, ice, red, tau } from '../../shared/drawing/paint.mjs';
import { between, relief } from '../../shared/drawing/relief.mjs';
import { circle, shine, siteAt } from '../../shared/drawing/site.mjs';
import { nightSky } from '../../shared/drawing/sky.mjs';
import { approach } from '../../shared/target.mjs';
import { limits } from './limits.mjs';
import { landingSites } from './sites.mjs';

const dawn = {
    light: ['#194d67', '#317d8b', '#6ab9a4', '#c2f6d5'],
    ridges: ['#94efd2', '#74caba', '#6295a8'],
  },
  hillTint = [73, 124, 111];
const padRadius = ({ eye }) => limits[eye.level - 1].padRadius;

function glassWall({ face, line }, { p, at, beam, e }, { x, z, w, y0, y1 }) {
  const low = y0 - p.y,
    high = y1 - p.y,
    left = x - w / 2,
    right = x + w / 2;
  face([at(left, low, z), at(right, low, z), at(right, high, z), at(left, high, z)], '#7fd4ff1c');
  for (let i = 0; i <= 4; i++) {
    const u = left + (i * w) / 4;
    line(at(u, low, z), at(u, high, z), '#8fd9f5', e * 0.8);
  }
  beam([left, high, z], [right, high, z], ice, 1.1);
}
// From below, the box hides the lamps that are not on its near sides.
function cornerLamps({ eye }, { p, way, lamp }, { x, z, w, d, y1 }, ends) {
  for (const i of [-1, 1])
    for (const j of ends)
      if (eye.y > y1 || i * (-way.dx - x) > w / 2 || j * (-way.dz - z) > d / 2)
        lamp([x + (i * w) / 2, y1 - p.y, z + (j * d) / 2], red);
}
function siteBlock(view, site, block) {
  const { p, way, box, caution, windows } = site,
    { x, z, w, d, y0, y1, kind } = block;
  if (kind === 'glass') {
    glassWall(view, site, block);
    return;
  }
  const low = y0 - p.y,
    high = y1 - p.y,
    front = z - d / 2,
    inFront = way.dz + front > 0;
  box([x, (low + high) / 2, z], [w, high - low, d]);
  if (kind === 'deck') {
    if (inFront) caution([x - w / 2, low, front - 0.02], w, high - low);
    cornerLamps(view, site, block, [-1, 1]);
    return;
  }
  if (inFront)
    for (let y = high - 2; y > low + 1; y -= 3)
      windows([x, y, front - 0.02], w * 0.85, Math.ceil(w * 0.6), '#b3e9f9');
  if (kind === 'building') cornerLamps(view, site, block, [-1]);
}
// The boxes stand on the ground or on each other. This draws them from far to near.
function siteBlocks(view, site, { blocks }) {
  const { eye } = view,
    { dx, dz } = site.way,
    beside = (dist, size) => Math.max(0, Math.abs(dist) - size / 2);
  // The pilot sees the lower side of a box in the air behind the boxes below it.
  const depth = (b) =>
    b.y0 > eye.y ? Infinity : Math.hypot(beside(dx + b.x, b.w), beside(dz + b.z, b.d));
  for (const b of blocks.slice().sort((b, d) => depth(d) - depth(b) || 0)) siteBlock(view, site, b);
}
// The buildings beside the open pad.
function outpost(view, { box, caution, windows, antenna, lamp }) {
  const rim = padRadius(view);
  for (const side of [-1, 1]) {
    const x = side * 18;
    box([x, 3, 15], [10, 6, 14], '#324655');
    box([x, 6.5, 16], [8, 2, 9], '#435d73');
    caution([x - 4, 1.2, 7.9], 8, 0.95);
    windows([x, 4, 7.99], 9, 8, '#b3e9f9');
    antenna([x, 7, 13], side < 0 ? 14 : 7);
    box([x * 1.6, 2, 12], [10, 4, 9], '#1f3145');
    windows([x * 1.6, 2.7, 7.5], 8, 6, shine);
    for (let j = -1; j <= 1; j++) {
      const dx = side * (j === 0 ? rim + 2 : 12),
        dz = j * 10;
      box([dx, 1.6, dz], [0.65, 3.2, 0.65]);
      lamp([dx, 3.2, dz], amber, 1.3);
    }
  }
}
function padSurface({ face }, { at, e }, rim, onPad) {
  for (let j = 0; j < 48; j++) {
    face([at(0, -0.08, 0), onPad(rim, j), onPad(rim, j + 1)], '#0e1e2b', '#0e1e2b', 1);
    face(
      [onPad(rim - 2, j), onPad(rim, j), onPad(rim, j + 1), onPad(rim - 2, j + 1)],
      j % 2 ? '#334553' : '#1f2c36',
      '#7c97af',
      e * 0.9,
    );
  }
}
function padMarkings(view, site) {
  const { face, glow, stroke } = view,
    { at, e, unit } = site,
    rim = padRadius(view);
  const onPad = (r, j) => at(r * Math.cos((j * tau) / 48), -0.08, r * Math.sin((j * tau) / 48));
  padSurface(view, site, rim, onPad);
  for (const r of [Math.min(6.8, rim - 2.5), rim]) {
    circle(view, (j) => onPad(r, j));
    stroke('#ffaa383b', e * 9);
    stroke(amber, e * 2.6);
    stroke('#fff5cc', e);
  }
  for (let j = 0; j < 48; j += 3) glow(onPad(rim, j), unit * 3.5, amber);
  // The letter H.
  const bar = (corners) =>
    face(
      corners.map(([x, z]) => at(x, -0.05, z)),
      '#ffe1a0',
    );
  for (const i of [-1, 1])
    bar([
      [i * 2.8, -4],
      [i * 1.65, -4],
      [i * 1.65, 4],
      [i * 2.8, 4],
    ]);
  bar([
    [-2, -0.65],
    [2, -0.65],
    [2, 0.65],
    [-2, 0.65],
  ]);
}
// The lights show the way to the pad. They do not steer the drone.
function approachLights({ f, glow, playing }, { p, at, way, beam }) {
  for (let j = 1; j <= 6; j++) {
    const t = j / 7,
      y = -p.y + 0.24,
      z = -p.z * (1 - t),
      x = -p.x * (1 - t);
    if (playing && way.dz + z < 1.6) continue;
    for (const i of [-1, 1]) {
      const u = i * 6;
      beam([u + x, y, z], [u + x, y, z + 1.6], amber, 1.17);
      glow(at(u + x, y, z), clamp((1.45 * f) / Math.max(1, z + way.dz), 3, 64), amber);
    }
  }
}
function landingPlace(view) {
  const { eye } = view,
    { p } = approach(eye),
    site = siteAt(view, p, amber),
    drill = landingSites[eye.level - 1];
  // The blocks of the tower are below the pad. The other ones stand beside it.
  if (drill.height) siteBlocks(view, site, drill);
  else if (eye.level === 1) outpost(view, site);
  if (eye.y > p.y) padMarkings(view, site);
  if (!drill.height) siteBlocks(view, site, drill);
  approachLights(view, site);
}
export const scene = {
  sky: (view) => nightSky(view, dawn),
  draw(view) {
    floor(view);
    beacons(view);
    between(relief(view, { tint: hillTint }), approach(view.eye).dist - 20, () =>
      landingPlace(view),
    );
  },
  marks(view, state) {
    if (state !== 'flying') return;
    const a = approach(view.eye),
      unit = clamp(view.f / Math.max(1, a.dist), 0.8, 36);
    locator(view, a.p);
    if (a.dist > 9) diamond(view, a.p, clamp(unit * 0.84, 9, 24), ['#e8ffff', 1.2]);
    if (a.offset < 40) radar(view, a);
  },
};
