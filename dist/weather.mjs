import { clamp } from './shared/numbers.mjs';
import { weather } from './missions/descent/sky.mjs';
const { base, top } = weather;
const smooth = (t) => t * t * (3 - 2 * t);
const fade = (lo, hi, x) => smooth(clamp((x - lo) / (hi - lo)));
function sequence(seed) {
  return () => (seed = (1664525 * seed + 1013904223) >>> 0) / 4294967296;
}
const rng = sequence(517);
const lattice = Float32Array.from({ length: 65536 }, rng);
function noise(x, y) {
  let i = Math.floor(x),
    j = Math.floor(y);
  let u = smooth(x - i),
    v = smooth(y - j);
  const a = i & 255,
    b = (i + 1) & 255,
    c = (j & 255) << 8,
    d = ((j + 1) & 255) << 8;
  return (
    (lattice[a + c] * (1 - u) + lattice[b + c] * u) * (1 - v) +
    (lattice[a + d] * (1 - u) + lattice[b + d] * u) * v
  );
}
function fbm(x, y) {
  let sum = 0,
    k = 0.52;
  for (let n = 0; n < 7; n++) {
    sum += noise(x, y) * k;
    k *= 0.507;
    let u = x * 1.72 - y * 1.12;
    y = x * 1.12 + y * 1.72 + 3.4;
    x = u;
  }
  return sum;
}
// A bank of small soft-edged cloud textures. Density gradients and directional
// self-shadowing are computed once. World-space layers provide motion parallax.
function* puff(seed, underside) {
  const n = 224,
    el = document.createElement('canvas');
  el.width = el.height = n;
  const ctx = el.getContext('2d'),
    image = ctx.createImageData(n, n),
    pix = image.data;
  const field = new Float32Array(n * n);
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      if (!x && y && y % 24 === 0) yield;
      let u = (x * 2) / n - 1,
        v = (y * 2) / n - 1,
        X = u * 3 + seed * 19.31,
        Y = v * 3 + seed * 3.27;
      const r = u * u + v * v;
      if (r > 1) continue;
      const t = fbm(X + noise(X * 0.87, Y * 0.73), Y + noise(X * 0.7, Y * 0.7 + 7));
      field[y * n + x] =
        Math.max(0, (1 - r) * 0.89 - 0.44 + (t - 0.43) * 1.46) * clamp((1 - r) * 4);
    }
  yield;
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      if (!x && y && y % 24 === 0) yield;
      const i = y * n + x,
        v = field[i];
      if (!v) continue;
      let shade = 0;
      for (let d of [1, 3, 7, 14, 24, 39]) {
        const other = x < d || y < d ? 0 : field[i - d * (n + 1)];
        shade += clamp(0.45 + (v - other) * 3.2 - 0.15 * Math.sqrt(d));
      }
      const a = fade(0, 0.29, v),
        sun = clamp(shade / 3.4 + 0.24 * (1 - y / n) - 0.1);
      const t = clamp(0.42 * (1 - y / n) + sun * 0.55 - 0.2 * v),
        light = sun * sun;
      let j = i * 4;
      if (underside) {
        pix[j] = 6 + 31 * t + 9 * light;
        pix[j + 1] = 18 + 58 * t + 17 * light;
        pix[j + 2] = 34 + 70 * t + 21 * light;
      } else {
        // Reflected sea-green light along the tops, deep blue in the shadowed folds.
        pix[j] = 6 + 56 * t + 93 * light;
        pix[j + 1] = 18 + 96 * t + 102 * light;
        pix[j + 2] = 40 + 118 * t + 50 * light;
      }
      pix[j + 3] = 255 * a;
    }
  ctx.putImageData(image, 0, 0);
  return el;
}
// Prepare a few scanlines per frame on the approach, before entering
// the clouds. A rapid dive can reuse a finished puff until the next is ready.
const atlas = [];
let pending;
function prepareClouds() {
  if (atlas.length === 7) return;
  if (!pending) pending = puff(atlas.length + 1, atlas.length >= 4);
  const step = pending.next();
  if (step.done) {
    atlas.push(step.value);
    pending = null;
  }
}
const droplets = Array.from({ length: 450 }, () => [rng(), rng(), rng()]);
const banks = [];
for (let row = 0; row < 3; row++) {
  const gap = [40, 58, 98][row];
  for (let i = -5; i <= 5; i++)
    for (let j = -5; j <= 5; j++) {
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
    }
}
function cloudLayer(ctx, camera, under, veil, strength) {
  if (!atlas.length) return;
  const { s, w, h, f, mid, cy, R, U, rot } = camera;
  const roll = Math.atan2(R[1], U[1]);
  const ac = Math.abs(Math.cos(roll)),
    as = Math.abs(Math.sin(roll));
  const batch = [];
  for (const a of banks) {
    // Wind transports each fixed-volume layer independently of the aircraft.
    const spacing = a.gap,
      span = spacing * 11;
    const wrap = (v) => v - span * Math.round(v / span);
    const x = wrap((a.i + a.x) * spacing - s.x + s.time * (1.9 + a.row * 0.67));
    const z = wrap((a.j + a.z) * spacing - s.z + s.time * 0.68);
    const y = (under ? base + 5 + a.row * 5 : top - 4 - a.row * 5) + (a.y - 0.5) * 16 - s.y;
    const p = rot(x, y, z),
      d = p[2];
    let radius = spacing * (1.34 + 0.77 * a.r),
      distance = Math.sqrt(x * x + y * y + z * z);
    if (
      d < 5 ||
      distance > span * 0.495 ||
      Math.abs(p[0]) * f > mid * d + radius * f ||
      Math.abs(p[1]) * f > h * d + radius * f
    )
      continue;
    const r = (f * radius) / d;
    const alpha =
      fade(4, spacing * 0.8, d) * (1 - fade(0.37, 0.49, distance / span)) * (1 - veil * 0.76);
    if (alpha < 0.015) continue;
    const scale = 0.33 + (0.67 * Math.abs(y)) / distance;
    const px = mid + (p[0] * f) / d,
      py = cy - (p[1] * f) / d;
    // Bound the rotated sprite, including the transparent corners.
    const rx = r * (ac + as * scale),
      ry = r * (as + ac * scale);
    if (px + rx < 0 || px - rx > w || py + ry < 0 || py - ry > h) continue;
    batch.push({ tex: under ? 4 + (a.tex % 3) : a.tex, x: px, y: py, r, scale, alpha, d });
  }
  batch.sort((a, b) => b.d - a.d);
  for (const cloud of batch) {
    const { tex, x, y, r, scale, alpha } = cloud;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(roll);
    ctx.globalAlpha = alpha * strength;
    ctx.drawImage(
      atlas[tex] ?? atlas[under && atlas.length > 4 ? 4 : 0],
      -r,
      -r * scale,
      2 * r,
      2 * r * scale,
    );
    ctx.restore();
  }
}
function fog(ctx, camera, density) {
  if (density < 0.001) return;
  const { w, h, s, R, U } = camera;
  ctx.save();
  ctx.fillStyle = '#708ea6';
  ctx.globalAlpha = density * (0.83 + 0.17 * fade(0.87, 1, density));
  ctx.fillRect(0, 0, w, h);
  const diagonal = Math.hypot(w, h),
    t = s.time + s.z * 0.022 + s.x * 0.011;
  ctx.translate(w * 0.5, h * 0.5);
  ctx.rotate(Math.atan2(R[1], U[1]));
  for (let i = 0; i < 5; i++) {
    const a = i * 2.7 + t * 0.46,
      r = diagonal * (0.57 + 0.17 * Math.sin(a * 0.84));
    let x = Math.cos(a) * diagonal * 0.45,
      y = Math.sin(a * 1.2) * diagonal * 0.31;
    ctx.globalAlpha = density * (0.38 + 0.2 * Math.sin(a));
    ctx.drawImage(atlas[(i + 2) % 7], x - r, y - r, r * 2, r * 2);
  }
  ctx.restore();
}
// Rain falls in world space. Streaks show both vertical and lateral movement.
function rain(c, camera, strength) {
  if (strength < 0.02) return;
  const { s, w, h, f, mid, cy, rot } = camera;
  const loop = (v) => v - Math.floor(v / 28 + 0.5) * 28;
  const velocity = rot(-2.8 - s.vx / s.scale, -19 - s.vy / s.scale, 2 - s.vz / s.scale);
  c.save();
  for (let k = 0; k < 2; k++) {
    c.beginPath();
    for (let i = k; i < droplets.length; i += 2) {
      const a = droplets[i];
      let p = rot(
        loop(a[0] * 28 - s.x - s.time * 2.8),
        loop(a[1] * 28 - s.y - s.time * 19),
        loop(a[2] * 28 - s.z + s.time * 2),
      );
      if (p[2] < 3) continue;
      let m = f / p[2],
        x = mid + p[0] * m,
        y = cy - p[1] * m;
      if (x < 0 || x > w || y < 0 || y > h) continue;
      let length = 0.009 * m;
      c.moveTo(x, y);
      c.lineTo(
        x + length * (velocity[0] - (velocity[2] * p[0]) / p[2]),
        y - length * (velocity[1] - (velocity[2] * p[1]) / p[2]),
      );
    }
    c.lineWidth = k ? 0.9 : 0.7;
    c.globalAlpha = (k ? 0.35 : 0.19) * strength;
    c.strokeStyle = '#c6e5f7';
    c.stroke();
  }
  c.restore();
}
// Wrap a textured sea, continents, cloud systems and settlement lights under
// the curved limb. Generate the surface once, then vary its projection as the
// ship descends. The near cloud layer takes over at atmospheric flight height.
let globe;
function oceanTexture(width) {
  const el = document.createElement('canvas'),
    w = (el.width = width),
    h = (el.height = Math.round((w * 586) / 1360));
  const ctx = el.getContext('2d'),
    im = ctx.createImageData(w, h),
    p = im.data;
  const dots = sequence(215);
  for (let j = 0; j < h; j++)
    for (let i = 0; i < w; i++) {
      const u = i / w,
        v = j / h,
        x = u * 13,
        y = 4.8 * Math.sqrt(v + 0.02);
      const coast = fbm(x + 1.6 * noise(x, y), y * 1.3 + 2.2);
      const land = fade(0.49, 0.54, coast),
        sun = 1 - fade(0.26, 0.66, u + 0.04 * coast);
      const cx = x - 5.67,
        cy = y - 2.73,
        r = Math.sqrt(cx * cx + cy * cy);
      const swirl = 2.9 * Math.exp(-r * r * 0.85);
      const X = cx * Math.cos(swirl) + cy * Math.sin(swirl),
        Y = cy * Math.cos(swirl) - cx * Math.sin(swirl);
      const vapor = fbm(X * 2 + 9 + noise(x * 2, y), Y * 3 + 13 + noise(x, y * 2) * 0.74);
      const cloud = fade(
        0.435,
        0.734,
        vapor + 0.063 * Math.sin(10 * r + 2.8 * swirl + Math.atan2(Y, X)),
      );
      const city =
        land * (1 - sun) * (1 - cloud) * fade(0.57, 0.74, noise(x * 5, y * 6)) * dots() ** 10 * 1.8;
      const light = (0.22 + sun * 0.78) * (0.98 - 0.46 * v),
        air = 0.28 * Math.exp(-v * 5);
      const n = (j * w + i) * 4;
      p[n] = 4 + light * (14 + land * 36 + cloud * 142) + city * 255 + air * 100;
      p[n + 1] = 12 + light * (52 + land * 57 + cloud * 139) + city * 176 + air * 193;
      p[n + 2] = 25 + light * (91 + land * 19 + cloud * 118) + city * 87 + air * 230;
      p[n + 3] = 255;
    }
  ctx.putImageData(im, 0, 0);
  return el;
}
function orbit(c, camera, strength) {
  const width = camera.quality === 'full' ? 1360 : camera.quality === 'eco' ? 544 : 816;
  if (!globe || globe.width < width) globe = oceanTexture(width);
  const { s, w, h, mid, cy, f, F, R, U } = camera;
  const dr = Math.hypot(U[1], R[1]),
    distance = Math.hypot(w, h);
  const t = clamp((s.y - 155) / 177);
  const radius = f * (2.55 + 5.8 * (1 - t) ** 2);
  const rim = cy + clamp(F[1] / Math.max(dr, 0.01), -4, 4) * f + f * (0.02 + 0.12 * t);
  const angle = Math.atan2(R[1], U[1]);
  c.save();
  c.globalAlpha = strength;
  c.translate(mid, cy);
  c.rotate(angle);
  c.translate(0, rim - cy);
  const haze = c.createRadialGradient(0, radius, 0, 0, radius, radius + f * 0.42);
  const k = radius / (radius + f * 0.42);
  for (const [a, col] of [
    [0, '#000816'],
    [k - 0.02, '#176194'],
    [k, '#c7fff9'],
    [k + (1 - k) * 0.04, '#73ffe9d9'],
    [k + (1 - k) * 0.16, '#3fbdffc7'],
    [k + (1 - k) * 0.4, '#186adb59'],
    [1, '#06439500'],
  ])
    haze.addColorStop(a, col);
  c.fillStyle = haze;
  c.fillRect(-distance, -f * 0.45, 2 * distance, 2 * distance + f * 0.45);
  c.beginPath();
  c.arc(0, radius, radius - f * 0.009, 0, 2 * Math.PI);
  c.clip();
  const scroll = Math.sin(Math.atan2(F[0], F[2])) * 0.42 + s.x * 0.0012;
  const scale = Math.max(w * 1.62, 3.8 * f, h * 1.55) * (1 + 0.64 * (1 - t));
  c.drawImage(globe, scale * (-0.5 - scroll * 0.36), 0, scale, scale * 0.46);
  const limb = c.createRadialGradient(0, radius, radius - f * 0.33, 0, radius, radius);
  limb.addColorStop(0, '#2074aa00');
  limb.addColorStop(0.76, '#378cd685');
  limb.addColorStop(0.94, '#76e4ffe5');
  limb.addColorStop(1, '#efffff');
  c.fillStyle = limb;
  c.fillRect(-distance, 0, 2 * distance, distance * 2);
  c.restore();
}
export function atmosphere(c, camera, ground, hills) {
  const y = camera.s.y,
    visibility = 1 - fade(base - 5, base + 19, y);
  const haze = fade(base - 7, base + 14, y) * (1 - fade(top - 12, top + 7, y));
  const under = y < (top + base) / 2;
  const space = fade(153, 235, y);
  prepareClouds();
  if (space > 0) orbit(c, camera, space);
  if (space === 1) return;
  cloudLayer(c, camera, under, haze, 1 - space);
  if (!under && y < 185) {
    c.save();
    c.globalAlpha = 1 - fade(151, 185, y);
    hills();
    c.restore();
  }
  if (visibility > 0) {
    c.save();
    c.globalAlpha = visibility;
    ground();
    c.restore();
  }
  fog(c, camera, haze);
  rain(c, camera, 1 - fade(top - 16, top + 1, y));
}
