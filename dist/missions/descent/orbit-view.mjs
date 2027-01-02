// The sky and the planet from orbit. On the way down, the planet fades and the clouds of
// `weather-view.mjs` come.
import { clamp } from '../../shared/numbers.mjs';
import { gradient, sequence } from '../../shared/drawing/paint.mjs';
import { farMountains, horizonLight, starField } from '../../shared/drawing/sky.mjs';
import { belowClouds } from './sky.mjs';
import { fade, fbm, noise } from './weather-view.mjs';

const orbitLight = [
    0,
    '#020919',
    0.25,
    '#0a1c37',
    0.35,
    '#143955',
    0.41,
    '#24607c',
    0.467,
    '#478f9e',
    0.489,
    '#79cabb',
    0.496,
    '#c1f5d9',
    0.51,
    '#487887',
    0.63,
    '#1a3756',
    0.81,
    '#11273e',
    1,
    '#091426',
  ],
  cloudyLight = [
    0,
    '#040c1b',
    0.27,
    '#0f2039',
    0.42,
    '#234665',
    0.49,
    '#79adb6',
    0.53,
    '#2b5066',
    0.62,
    '#0e2538',
    1,
    '#091825',
  ];
function sun({ c, f, rot, scale, disk }) {
  const place = rot(-0.68, 0.17, 1);
  if (place[2] <= 0.1) return;
  const [x, y] = scale(place),
    r = f / place[2],
    light = [0, '#b7fbffdc', 0.14, '#7adbfc8c', 0.5, '#498ede3f', 1, '#3c89db00'];
  c.save();
  c.globalCompositeOperation = 'lighter';
  disk(x, y, 0.54 * r, gradient(c.createRadialGradient(x, y, 0, x, y, 0.54 * r), light));
  disk(x, y, 0.06 * r, '#f0ffff');
  c.restore();
}
/** How dark the sky is above the clouds, from 0 to 1. */
export const spaceDark = (height) => clamp((height - 150) / 80);
export function orbitSky(view) {
  const { c, eye, w, h } = view,
    cloudy = belowClouds(eye.y);
  horizonLight(view, cloudy ? cloudyLight : orbitLight);
  if (cloudy) {
    c.globalAlpha = 1;
    farMountains(view);
    return;
  }
  if (eye.y > 150) {
    c.globalAlpha = spaceDark(eye.y);
    c.fillStyle = '#020717';
    c.fillRect(0, 0, w, h);
    c.globalAlpha = 1;
  }
  starField(view);
  sun(view);
}

// One pixel of the planet at u and v, which go from 0 to 1. `dot` gives a random number
// for the lights of a city.
function planetColor(u, v, dot) {
  const x = u * 13,
    y = 4.8 * Math.sqrt(v + 0.02),
    coast = fbm(x + 1.6 * noise(x, y), y * 1.3 + 2.2),
    land = fade(0.49, 0.54, coast),
    day = 1 - fade(0.26, 0.66, u + 0.04 * coast),
    cloud = cloudAt(x, y);
  const city =
      land * (1 - day) * (1 - cloud) * fade(0.57, 0.74, noise(x * 5, y * 6)) * dot() ** 10 * 1.8,
    light = (0.22 + day * 0.78) * (0.98 - 0.46 * v),
    air = 0.28 * Math.exp(-v * 5);
  return [
    4 + light * (14 + land * 36 + cloud * 142) + city * 255 + air * 100,
    12 + light * (52 + land * 57 + cloud * 139) + city * 176 + air * 193,
    25 + light * (91 + land * 19 + cloud * 118) + city * 87 + air * 230,
  ];
}
// The clouds turn around the center of a storm.
function cloudAt(x, y) {
  const cx = x - 5.67,
    cy = y - 2.73,
    r = Math.sqrt(cx * cx + cy * cy),
    swirl = 2.9 * Math.exp(-r * r * 0.85),
    X = cx * Math.cos(swirl) + cy * Math.sin(swirl),
    Y = cy * Math.cos(swirl) - cx * Math.sin(swirl),
    vapor = fbm(X * 2 + 9 + noise(x * 2, y), Y * 3 + 13 + noise(x, y * 2) * 0.74);
  return fade(0.435, 0.734, vapor + 0.063 * Math.sin(10 * r + 2.8 * swirl + Math.atan2(Y, X)));
}
function planetTexture(width) {
  const el = document.createElement('canvas'),
    w = (el.width = width),
    h = (el.height = Math.round((w * 586) / 1360)),
    c = el.getContext('2d'),
    image = c.createImageData(w, h),
    dot = sequence(215);
  for (let j = 0; j < h; j++)
    for (let i = 0; i < w; i++) {
      const [r, g, b] = planetColor(i / w, j / h, dot),
        n = (j * w + i) * 4;
      image.data[n] = r;
      image.data[n + 1] = g;
      image.data[n + 2] = b;
      image.data[n + 3] = 255;
    }
  c.putImageData(image, 0, 0);
  return el;
}
const textureWidth = { eco: 544, balanced: 816, full: 1360 };
// It is slow to make the picture of the planet, so the game keeps it. Only its place changes.
let planet = null;
function planetFor(quality) {
  const width = textureWidth[quality];
  if (!planet || planet.width < width) planet = planetTexture(width);
  return planet;
}
function airLight(c, radius, size) {
  const k = radius / (radius + size),
    light = c.createRadialGradient(0, radius, 0, 0, radius, radius + size);
  return gradient(light, [
    0,
    '#000816',
    k - 0.02,
    '#176194',
    k,
    '#c7fff9',
    k + (1 - k) * 0.04,
    '#73ffe9d9',
    k + (1 - k) * 0.16,
    '#3fbdffc7',
    k + (1 - k) * 0.4,
    '#186adb59',
    1,
    '#06439500',
  ]);
}
const edgeLight = [0, '#2074aa00', 0.76, '#378cd685', 0.94, '#76e4ffe5', 1, '#efffff'];
/** Draws the planet below the pilot. `strength` is from 0 to 1. */
export function orbit(view, strength) {
  const { c, eye, w, h, mid, cy, f, F, R, U } = view,
    texture = planetFor(view.quality),
    distance = Math.hypot(w, h),
    t = clamp((eye.y - 155) / 177),
    radius = f * (2.55 + 5.8 * (1 - t) ** 2),
    down = clamp(F[1] / Math.max(Math.hypot(U[1], R[1]), 0.01), -4, 4),
    rim = cy + down * f + f * (0.02 + 0.12 * t);
  c.save();
  c.globalAlpha = strength;
  c.translate(mid, cy);
  c.rotate(Math.atan2(R[1], U[1]));
  c.translate(0, rim - cy);
  c.fillStyle = airLight(c, radius, f * 0.42);
  c.fillRect(-distance, -f * 0.45, 2 * distance, 2 * distance + f * 0.45);
  c.beginPath();
  c.arc(0, radius, radius - f * 0.009, 0, 2 * Math.PI);
  c.clip();
  const scroll = Math.sin(Math.atan2(F[0], F[2])) * 0.42 + eye.x * 0.0012,
    scale = Math.max(w * 1.62, 3.8 * f, h * 1.55) * (1 + 0.64 * (1 - t));
  c.drawImage(texture, scale * (-0.5 - scroll * 0.36), 0, scale, scale * 0.46);
  c.fillStyle = gradient(
    c.createRadialGradient(0, radius, radius - f * 0.33, 0, radius, radius),
    edgeLight,
  );
  c.fillRect(-distance, 0, 2 * distance, distance * 2);
  c.restore();
}
