// The level ground: a grid and the lamp posts on it.
import { clamp } from '../numbers.mjs';
import { heightAt } from '../terrain.mjs';
import { blue, ice, sequence, tau } from './paint.mjs';

const gridSize = (height) => {
  if (height > 68) return 12;
  if (height > 23) return 6;
  return height < 1.6 ? 1 : 3;
};
const isMajor = (v, s) => Math.round(v / s) % 5 === 0;
function gridLines({ cam, segment }, { s, ox, oz }, major) {
  const n = 42;
  for (let i = -n; i <= n; i++) {
    const x = ox + i * s,
      z = oz + i * s;
    if (isMajor(x, s) === major) segment(cam(x, 0, oz - n * s), cam(x, 0, oz + n * s));
    if (isMajor(z, s) === major) segment(cam(ox - n * s, 0, z), cam(ox + n * s, 0, z));
  }
}
/** The grid on the ground. Its lines show the speed and the height. */
export function floor(view) {
  const { c, eye, cam, segment, stroke } = view,
    s = gridSize(eye.y),
    ox = Math.round(eye.x / s) * s,
    oz = Math.round(eye.z / s) * s;
  c.beginPath();
  gridLines(view, { s, ox, oz }, false);
  stroke('#416a9075', 0.86);
  c.beginPath();
  gridLines(view, { s, ox, oz }, true);
  stroke('#639dc299', 1.23);
  // The bright crossings show the scale near the ground.
  c.beginPath();
  for (let i = -7; i <= 7; i++)
    for (let j = -7; j <= 7; j++) {
      const x = ox + i * s,
        z = oz + j * s,
        r = s * 0.028;
      segment(cam(x - r, 0.003, z), cam(x + r, 0.003, z));
      segment(cam(x, 0.003, z - r), cam(x, 0.003, z + r));
    }
  stroke('#a4ebe2ae', 1.25);
}

// Each post has x, z, the height and a number that selects its color.
function placePosts() {
  const posts = [],
    rand = sequence(127);
  for (let i = 0; i < 130; i++) {
    const a = rand() * tau,
      d = 88 + rand() * 82;
    posts.push([Math.sin(a) * d + 32, Math.cos(a) * d + 20, 0.8 + rand() ** 3 * 6.4, rand()]);
  }
  for (const side of [-1, 1])
    for (let i = 0; i < 13; i++) {
      const z = 8 + i * 8,
        x = side * (15 + rand() * 13);
      if (side === 1 && z > 27) continue;
      posts.push([x, z, i % 3 ? 1 + rand() * 1.3 : 3 + rand() * 4, rand()]);
    }
  return posts;
}
export const lampPosts = placePosts();
/** The lamp posts are only marks. The drone does not hit them. */
export function beacons({ eye, mid, f, cam, line, glow }, posts = lampPosts) {
  for (const [x, z, height, m] of posts) {
    if (heightAt(eye.mission.ground, x, z) > 0.1) continue;
    const top = cam(x, height, z),
      bottom = cam(x, 0, z);
    if (top[2] < 0.12 || Math.abs(top[0]) * f > mid * top[2] + f * 2.75) continue;
    const k = f / top[2],
      color = m > 0.48 ? blue : ice;
    line(top, bottom, '#101c29', clamp(k * 0.17, 1.5, 16));
    line(top, bottom, color, clamp(k * 0.04, 0.7, 4));
    line(top, cam(x, height * 0.8, z), '#e0f6ff', clamp(k * 0.09, 1, 7));
    glow(top, clamp(k * 0.85, 5, 85), color);
    glow(bottom, clamp(k * 2.7, 4, 132), color, 0.28);
  }
}
