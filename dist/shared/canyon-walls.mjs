import { clamp } from './numbers.mjs';

export const alongCanyon = ({ z0, z1 }, z) => z >= z0 && z <= z1;
// A pass or a canyon is narrower than its cells. Move the grid lines beside its center
// onto the walls, so that the mesh needs no more cells. `side` counts the lines from the center.
export const wallLine = (side, center, foot, run) =>
  center + Math.sign(side) * [0, foot, foot + run][Math.abs(side)];
// Outside the rims, the rock slopes down to the mountains.
export const wallHeight = (outside, run, rim, outer) =>
  outside < 0.01 ? 0 : Math.max(outer, rim * clamp(1 - (outside - run) / 96));
