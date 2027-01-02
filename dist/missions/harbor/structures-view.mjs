// The look of the bridges, buildings and ships of the harbor.
import { clamp } from '../../shared/numbers.mjs';
import { towerLook, warningLight } from '../../shared/drawing/boxes.mjs';
import { amber, mint, red, shades } from '../../shared/drawing/paint.mjs';
import { cableRadius } from './place.mjs';

// A line on a wall, `up` above its lower edge. It is wider near the pilot, up to `widest`.
const wallLine =
  (color, up, widest) =>
  ({ f, line }, { b, d, at }) =>
    line(at(0, b.base + up), at(1, b.base + up), color, clamp((f * 0.3) / (d + 1), 1, widest));
const along = (details) => (view, wall) => wall.along && details(view, wall);
function trussBars({ c, segment, stroke }, { b: { base, height }, at, span }) {
  const count = Math.max(1, Math.round(span / 6));
  c.beginPath();
  for (let i = 0; i < count; i++)
    segment(at(i / count, i % 2 ? height : base), at((i + 1) / count, i % 2 ? base : height));
  stroke('#75acbf', 1.3);
}
function trainWindows({ face, line }, { b: { base, height: H }, at }) {
  face([at(0.06, H - 3.2), at(0.94, H - 3.2), at(0.94, H - 1.4), at(0.06, H - 1.4)], '#ffe2a0');
  line(at(0, base + 1.2), at(1, base + 1.2), '#ff8a5c', 1.6);
}
function warningStripes({ face }, { b: { base, height }, at }) {
  if (height - base <= 14 || base !== 0) return;
  for (const y of [1.4, height - 4.8])
    face([at(0, y), at(1, y + 1), at(1, y + 2), at(0, y + 1)], '#ffb85b');
}
function containerLines({ c, segment, stroke }, { b: { base, height }, d, at }) {
  if (d >= 200) return;
  c.beginPath();
  for (let y = base + 5; y < height; y += 5) segment(at(0, y), at(1, y));
  stroke('#07131f', 1.6);
}
// Lines along a bridge or a track, on its upper or its lower side.
const lanes = (color, places, below = places) =>
  function ({ c, cam, segment, stroke }, { b, d, y, above, longX }) {
    if (d > 300) return;
    const { x0, x1, z0, z1 } = b;
    c.beginPath();
    for (const t of above ? places : below)
      if (longX) segment(cam(x0, y, z0 + t * (z1 - z0)), cam(x1, y, z0 + t * (z1 - z0)));
      else segment(cam(x0 + t * (x1 - x0), y, z0), cam(x0 + t * (x1 - x0), y, z1));
    c.globalAlpha = clamp((300 - d) / 100);
    stroke(color, 1.5);
    c.globalAlpha = 1;
  };
const roadLanes = lanes('#6fb4c4', [0.03, 0.5, 0.97], [0.03, 0.97]);
const looks = {
  tower: towerLook,
  block: { shades: shades('#182b38', '#213845', '#2a4552', '#98d4dc'), wall: warningStripes },
  pier: { shades: shades('#122638', '#1a3345', '#203c4e', '#7fb9c6'), wall: warningStripes },
  pylon: {
    shades: shades('#2a4456', '#35566a', '#47697c', '#c4ecf5'),
    wall: ({ line }, { b, at }) => line(at(0.5, b.base), at(0.5, b.height), '#d8f4ff', 1.6),
  },
  beam: { shades: shades('#2a4456', '#35566a', '#1d3443', '#c4ecf5') },
  deck: {
    shades: shades('#0a1a2c', '#0d2134', '#10283a', '#ffd38c'),
    wall: along(wallLine(amber, 1, 3)),
    top: roadLanes,
  },
  truss: {
    shades: shades('#0a1a2c', '#0d2134', '#10283a', '#89eed9'),
    wall: along(trussBars),
    top: roadLanes,
  },
  rail: {
    shades: shades('#0a1a2c', '#0d2134', '#122c40', '#89caff'),
    wall: along(wallLine('#69bfff', 1.4, 2.6)),
    top: lanes('#a9dcff', [0.25, 0.75]),
  },
  train: {
    shades: shades('#5b2f35', '#6b3a3d', '#7a4a48', '#ffc7a0'),
    wall: along(trainWindows),
  },
  crane: { shades: shades('#7a3f1f', '#945026', '#a8602f', '#ffb068') },
  hull: {
    shades: shades('#26181f', '#33212a', '#2c3a44', '#c98a86'),
    wall: ({ line }, { at }) => line(at(0, 2.4), at(1, 2.4), '#e8674f', 1.6),
  },
  house: {
    shades: shades('#3c4f5b', '#4d6370', '#5b7380', '#d6eef2'),
    wall: ({ line }, { b: { height }, at }) =>
      line(at(0.1, height - 3), at(0.9, height - 3), '#ffe2a0', 2),
  },
  light: { shades: shades('#6a7780', '#87959d', '#9aa8ae', '#f0fbff') },
  lamp: { shades: shades('#ffd98a', '#ffe7b0', '#ffe7b0', '#fff6da') },
};
const cargoLooks = [
  shades('#5a2f2b', '#743c33', '#854a3d', '#d98a72'),
  shades('#1d4b52', '#27626a', '#327680', '#7fd3d6'),
  shades('#5c4a20', '#79622a', '#8c7234', '#e4c477'),
  shades('#2a3a66', '#354a80', '#425a95', '#90abe8'),
].map((colors) => ({ shades: colors, wall: containerLines }));
/** The look of a solid, for `solidBox`. */
export const lookOf = ({ kind, id }) =>
  kind === 'cargo' ? cargoLooks[id % cargoLooks.length] : looks[kind];

/** Draws the cables of a bridge at the distance `d`. */
export function drawCables({ c, f, cam, face, segment, stroke }, { cables }, d) {
  const r = cableRadius;
  // Two crossed strips show the true width of a near cable from all sides.
  if (d < 60)
    for (const [[ax, ay, az], [bx, by, bz]] of cables) {
      face(
        [cam(ax, ay - r, az), cam(bx, by - r, bz), cam(bx, by + r, bz), cam(ax, ay + r, az)],
        '#cfeaf2',
      );
      face(
        [cam(ax, ay, az - r), cam(bx, by, bz - r), cam(bx, by, bz + r), cam(ax, ay, az + r)],
        '#cfeaf2',
      );
    }
  c.beginPath();
  for (const [a, b] of cables) segment(cam(...a), cam(...b));
  c.globalAlpha = clamp(1.1 - d / 900, 0.4, 1);
  stroke('#cfeaf2', clamp((f * 2 * r) / (d + 40), 0.8, 3));
  c.globalAlpha = 1;
}

// The lamps along the edges of a bridge. From below, the deck hides the far edge. They are at
// fixed places in the level, so a cut of the deck does not move them.
function deckLamps({ c, eye, f, quality, cam, glow }, { x0, x1, z0, z1, height, kind }) {
  const color = kind === 'deck' ? amber : mint,
    limit = quality === 'eco' ? 260 : 900,
    hidden = (z) => eye.y < height && (z === z0 ? eye.z > z0 : eye.z < z1);
  for (let x = Math.ceil(x0 / 24) * 24; x < x1; x += 24)
    for (const z of [z0, z1]) {
      if (hidden(z)) continue;
      const p = cam(x, height, z);
      if (p[2] < 0.5 || p[2] > limit) continue;
      c.globalAlpha = clamp((limit - p[2]) / 100);
      glow(p, clamp((f * 1.8) / p[2], 2.2, 26), color);
    }
  c.globalAlpha = 1;
}
/** Draws the lights on a solid at the distance `d`. */
export function itemLights(view, b, d) {
  const { kind, x0, x1, z0, z1, height, cut } = b;
  if (kind === 'deck' || kind === 'truss') deckLamps(view, b);
  if (kind === 'pylon' && !cut?.height)
    warningLight(view, [(x0 + x1) / 2, height + 1, (z0 + z1) / 2], red, d);
  // The light of the lighthouse is strong, so it looks nearer than it is.
  else if (kind === 'lamp') warningLight(view, [-100, 61, 30], amber, d / 4);
  else if (kind === 'tower' && height > 100 && !cut) warningLight(view, [x0, height, z0], red, d);
}
