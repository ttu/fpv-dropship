// The clouds, the fog and the rain between orbit and the ground.
import { clamp } from '../../shared/numbers.mjs';
import { sequence } from '../../shared/drawing/paint.mjs';
import { belowClouds, weather } from './sky.mjs';

const { base, top } = weather;
const smooth = (t) => t * t * (3 - 2 * t);
/** Goes from 0 at `lo` to 1 at `hi`, slowly at both ends. */
export const fade = (lo, hi, x) => smooth(clamp((x - lo) / (hi - lo)));
const rng = sequence(517);
const lattice = Float32Array.from({ length: 65536 }, rng);
export function noise(x, y) {
  const i = Math.floor(x),
    j = Math.floor(y),
    u = smooth(x - i),
    v = smooth(y - j),
    a = i & 255,
    b = (i + 1) & 255,
    c = (j & 255) << 8,
    d = ((j + 1) & 255) << 8;
  return (
    (lattice[a + c] * (1 - u) + lattice[b + c] * u) * (1 - v) +
    (lattice[a + d] * (1 - u) + lattice[b + d] * u) * v
  );
}
/** Noise with large and small details. */
export function fbm(x, y) {
  let sum = 0,
    k = 0.52;
  for (let n = 0; n < 7; n++) {
    sum += noise(x, y) * k;
    k *= 0.507;
    const u = x * 1.72 - y * 1.12;
    y = x * 1.12 + y * 1.72 + 3.4;
    x = u;
  }
  return sum;
}

// The textures of small clouds with soft edges. Their light is part of the texture. The layers
// are at fixed places in the level, so near clouds move faster past the pilot.
const size = 224;
function density(x, y, seed) {
  const u = (x * 2) / size - 1,
    v = (y * 2) / size - 1,
    r = u * u + v * v;
  if (r > 1) return 0;
  const X = u * 3 + seed * 19.31,
    Y = v * 3 + seed * 3.27,
    t = fbm(X + noise(X * 0.87, Y * 0.73), Y + noise(X * 0.7, Y * 0.7 + 7));
  return Math.max(0, (1 - r) * 0.89 - 0.44 + (t - 0.43) * 1.46) * clamp((1 - r) * 4);
}
// The light comes from the upper left. Other parts of the cloud in that direction make a shadow.
function shadeAt(field, x, y) {
  const i = y * size + x;
  let shade = 0;
  for (const d of [1, 3, 7, 14, 24, 39]) {
    const other = x < d || y < d ? 0 : field[i - d * (size + 1)];
    shade += clamp(0.45 + (field[i] - other) * 3.2 - 0.15 * Math.sqrt(d));
  }
  return shade;
}
function puffPixel(pixels, field, [x, y], underside) {
  const i = y * size + x,
    v = field[i],
    j = i * 4;
  if (!v) return;
  const sun = clamp(shadeAt(field, x, y) / 3.4 + 0.24 * (1 - y / size) - 0.1),
    t = clamp(0.42 * (1 - y / size) + sun * 0.55 - 0.2 * v),
    light = sun * sun;
  if (underside) {
    pixels[j] = 6 + 31 * t + 9 * light;
    pixels[j + 1] = 18 + 58 * t + 17 * light;
    pixels[j + 2] = 34 + 70 * t + 21 * light;
  } else {
    // The upper sides show the green light of the sea. The shadows are deep blue.
    pixels[j] = 6 + 56 * t + 93 * light;
    pixels[j + 1] = 18 + 96 * t + 102 * light;
    pixels[j + 2] = 40 + 118 * t + 50 * light;
  }
  pixels[j + 3] = 255 * fade(0, 0.29, v);
}
// Makes one texture, and stops after some rows. The next frame continues from there.
function* puff(seed, underside) {
  const el = document.createElement('canvas');
  el.width = el.height = size;
  const c = el.getContext('2d'),
    image = c.createImageData(size, size),
    field = new Float32Array(size * size);
  for (let y = 0; y < size; y++) {
    if (y && y % 24 === 0) yield;
    for (let x = 0; x < size; x++) field[y * size + x] = density(x, y, seed);
  }
  yield;
  for (let y = 0; y < size; y++) {
    if (y && y % 24 === 0) yield;
    for (let x = 0; x < size; x++) puffPixel(image.data, field, [x, y], underside);
  }
  c.putImageData(image, 0, 0);
  return el;
}
const atlas = [];
let pending = null;
/**
 * Does a small part of the work for the textures. Call it in each frame before the pilot is in the
 * clouds. In a fast dive, the clouds use the textures that are ready.
 */
export function prepareClouds() {
  if (atlas.length === 7) return;
  pending ??= puff(atlas.length + 1, atlas.length >= 4);
  const step = pending.next();
  if (!step.done) return;
  atlas.push(step.value);
  pending = null;
}

const droplets = Array.from({ length: 450 }, () => [rng(), rng(), rng()]);
// The places of the clouds in three layers. `i` and `j` are the square of the cloud.
function placeBanks() {
  const banks = [],
    squares = Array.from({ length: 11 }, (_, n) => n - 5);
  for (const [row, gap] of [40, 58, 98].entries())
    for (const i of squares)
      for (const j of squares)
        banks.push({
          i,
          j,
          gap,
          row,
          x: rng() * 0.86,
          z: rng() * 0.86,
          y: rng(),
          r: rng(),
          tex: Math.floor(rng() * 4),
        });
  return banks;
}
const banks = placeBanks();
// The place of a cloud from the camera. The wind moves each layer with its own speed. The
// pattern repeats after `span`.
function bankPlace(a, { x, y, z, time }, under) {
  const span = a.gap * 11,
    wrap = (v) => v - span * Math.round(v / span),
    height = under ? base + 5 + a.row * 5 : top - 4 - a.row * 5;
  return [
    wrap((a.i + a.x) * a.gap - x + time * (1.9 + a.row * 0.67)),
    height + (a.y - 0.5) * 16 - y,
    wrap((a.j + a.z) * a.gap - z + time * 0.68),
  ];
}
// The picture of one cloud on the screen, or null. `turn` is the size of the turn of the camera.
function cloudPicture({ eye, w, h, f, mid, cy, rot }, a, { under, veil, turn }) {
  const spacing = a.gap,
    span = spacing * 11,
    [x, y, z] = bankPlace(a, eye, under),
    p = rot(x, y, z),
    d = p[2],
    radius = spacing * (1.34 + 0.77 * a.r),
    distance = Math.sqrt(x * x + y * y + z * z);
  const beside = Math.abs(p[0]) * f > mid * d + radius * f,
    above = Math.abs(p[1]) * f > h * d + radius * f;
  if (d < 5 || distance > span * 0.495 || beside || above) return null;
  const alpha =
    fade(4, spacing * 0.8, d) * (1 - fade(0.37, 0.49, distance / span)) * (1 - veil * 0.76);
  if (alpha < 0.015) return null;
  const r = (f * radius) / d,
    scale = 0.33 + (0.67 * Math.abs(y)) / distance,
    px = mid + (p[0] * f) / d,
    py = cy - (p[1] * f) / d,
    // The size with the turn of the camera, with the transparent corners.
    rx = r * (turn.cos + turn.sin * scale),
    ry = r * (turn.sin + turn.cos * scale);
  if (px + rx < 0 || px - rx > w || py + ry < 0 || py - ry > h) return null;
  return { tex: a.tex, x: px, y: py, r, scale, alpha, d };
}
/** Draws the clouds from far to near. `veil` is the strength of the fog, and hides them. */
export function cloudLayer(view, veil, strength) {
  if (!atlas.length) return;
  const { c, eye, R, U } = view,
    roll = Math.atan2(R[1], U[1]),
    under = belowClouds(eye.y),
    look = {
      under,
      veil,
      turn: { cos: Math.abs(Math.cos(roll)), sin: Math.abs(Math.sin(roll)) },
    };
  const clouds = banks.map((a) => cloudPicture(view, a, look)).filter(Boolean);
  for (const { tex, x, y, r, scale, alpha } of clouds.sort((a, b) => b.d - a.d)) {
    c.save();
    c.translate(x, y);
    c.rotate(roll);
    c.globalAlpha = alpha * strength;
    c.drawImage(
      atlas[under ? 4 + (tex % 3) : tex] ?? atlas[under && atlas.length > 4 ? 4 : 0],
      -r,
      -r * scale,
      2 * r,
      2 * r * scale,
    );
    c.restore();
  }
}
export function fog({ c, eye, w, h, R, U }, density) {
  if (density < 0.001) return;
  c.save();
  c.fillStyle = '#708ea6';
  c.globalAlpha = density * (0.83 + 0.17 * fade(0.87, 1, density));
  c.fillRect(0, 0, w, h);
  const diagonal = Math.hypot(w, h),
    t = eye.time + eye.z * 0.022 + eye.x * 0.011;
  c.translate(w * 0.5, h * 0.5);
  c.rotate(Math.atan2(R[1], U[1]));
  for (let i = 0; i < 5; i++) {
    const a = i * 2.7 + t * 0.46,
      r = diagonal * (0.57 + 0.17 * Math.sin(a * 0.84)),
      x = Math.cos(a) * diagonal * 0.45,
      y = Math.sin(a * 1.2) * diagonal * 0.31;
    c.globalAlpha = density * (0.38 + 0.2 * Math.sin(a));
    c.drawImage(atlas[(i + 2) % 7], x - r, y - r, r * 2, r * 2);
  }
  c.restore();
}
// Adds the line of one drop to the path. The same drops repeat around the pilot.
function addDrop({ c, eye, w, h, f, mid, cy, rot }, drop, velocity) {
  const loop = (v) => v - Math.floor(v / 28 + 0.5) * 28,
    p = rot(
      loop(drop[0] * 28 - eye.x - eye.time * 2.8),
      loop(drop[1] * 28 - eye.y - eye.time * 19),
      loop(drop[2] * 28 - eye.z + eye.time * 2),
    );
  if (p[2] < 3) return;
  const m = f / p[2],
    x = mid + p[0] * m,
    y = cy - p[1] * m,
    length = 0.009 * m;
  if (x < 0 || x > w || y < 0 || y > h) return;
  c.moveTo(x, y);
  c.lineTo(
    x + length * (velocity[0] - (velocity[2] * p[0]) / p[2]),
    y - length * (velocity[1] - (velocity[2] * p[1]) / p[2]),
  );
}
/** The lines of the rain show how fast the drone falls and moves to the side. */
export function rain(view, strength) {
  if (strength < 0.02) return;
  const { c, eye, rot } = view,
    velocity = rot(-2.8 - eye.vx / eye.scale, -19 - eye.vy / eye.scale, 2 - eye.vz / eye.scale);
  c.save();
  for (let k = 0; k < 2; k++) {
    c.beginPath();
    for (let i = k; i < droplets.length; i += 2) addDrop(view, droplets[i], velocity);
    c.lineWidth = k ? 0.9 : 0.7;
    c.globalAlpha = (k ? 0.35 : 0.19) * strength;
    c.strokeStyle = '#c6e5f7';
    c.stroke();
  }
  c.restore();
}
