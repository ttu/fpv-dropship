import { advance, step } from '../dist/shared/flight.mjs';
import { station } from '../dist/shared/outpost.mjs';
import { heightAt } from '../dist/shared/terrain.mjs';
import { steer } from './sticks.mjs';
import { spawn } from './spawn.mjs';
import { missions } from '../dist/missions/index.mjs';

// Two ways to the outpost, as x and z in layout units. They differ only between the tower and the wreck.
const split = [30, 440],
  meeting = [-26, 890];
const between = {
  slot: [
    [16, 540],
    [16, 700],
  ],
  valley: [
    [-60, 490],
    [-150, 550],
    [-196, 670],
    [-140, 790],
    [-70, 850],
  ],
};
export const routePoints = (way) => [
  [0, 0],
  [30, 130],
  [64, 205],
  [64, 300],
  [50, 380],
  split,
  ...between[way],
  meeting,
  [-64, 960],
  [-64, 1056],
  [-20, 1170],
  [96, 1296],
  [96, 1392],
  [40, 1470],
  [-20, 1570],
  [station.x, station.z],
];
// Mission 1. The ways differ only at the mountain with the shortcut.
const pastMountain = {
  gap: [
    [16, 780],
    [16, 884],
  ],
  left: [
    [0, 710],
    [-44, 820],
    [-44, 850],
  ],
  right: [
    [50, 710],
    [76, 820],
    [74, 850],
  ],
};
export const openRoute = (way) => [
  [0, 0],
  [46, 88],
  [52, 160],
  [40, 250],
  [51, 372],
  [50, 480],
  [72, 585],
  [72, 610],
  ...pastMountain[way],
  [16, 980],
  [20, 1050],
  [20, 1110],
  [8, 1190],
  [40, 1290],
  [40, 1380],
  [72, 1530],
  [72, 1610],
  [station.x, station.z],
];
function along(points, length) {
  for (let i = 1; i < points.length; i++) {
    const [ax, az] = points[i - 1],
      [bx, bz] = points[i],
      part = Math.hypot(bx - ax, bz - az);
    if (length <= part || i === points.length - 1) {
      const t = length / part;
      return [ax + t * (bx - ax), az + t * (bz - az)];
    }
    length -= part;
  }
}
// A test pilot that flies along the points with the sticks only. `watch` sees each step.
export function flyToOutpost(o, points, speed, watch = () => {}) {
  const s = spawn(o),
    k = s.scale;
  let done = 0;
  for (let i = 0; i < 300 / step && !s.crash && !s.complete; i++) {
    if (i % 24 === 0) {
      const from = (d) => {
        const [x, z] = along(points, d);
        return Math.hypot(x - s.x / k, z - s.z / k);
      };
      while (from(done + 2) < from(done)) done += 2;
      const [x, z] = along(points, done + (speed * 0.75) / k),
        dx = x * k - s.x,
        dz = z * k - s.z,
        far = Math.hypot(dx, dz);
      let y = station.y;
      for (let d = 0; d < 90; d += 6) {
        const [px, pz] = along(points, done + d);
        y = Math.max(y, heightAt(missions[o.course].ground, px, pz, s.level) + 14);
      }
      steer(
        s,
        o,
        2.2 * ((dx / far) * speed - s.vx),
        1.4 * (y * k - s.y) - 2 * s.vy,
        2.2 * ((dz / far) * speed - s.vz),
      );
    }
    advance(s, o);
    watch(s);
  }
  return s;
}
