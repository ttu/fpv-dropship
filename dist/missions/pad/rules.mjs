import { boxFace, resolveContact } from '../../shared/contact.mjs';
import { blockFace, landingApproach, landingFloor, touchDown } from '../../shared/landing.mjs';
import { layoutPoint, layoutState, radius } from '../../shared/scale.mjs';
import { trainingGround } from '../../shared/training-ground.mjs';
import { limits } from './limits.mjs';
import { drills, kestrel, landingSites, siteObstacle, surfaceHeight } from './sites.mjs';
import { landedView } from './view.mjs';

const landingPads = landingSites.map(({ height }) => ({ ...kestrel, y: kestrel.y + height }));
const target = ({ level }) => landingPads[level - 1];
function start(level) {
  const { dx, dz, height } = drills[level - 1];
  return { x: kestrel.x + dx, y: height, z: kestrel.z + dz };
}
function floor(body) {
  const { x, y, z } = layoutPoint(body),
    site = landingSites[(body.level ?? 1) - 1];
  return surfaceHeight(site, { dx: x - kestrel.x, y, dz: z - kestrel.z }) * (body.scale ?? 1);
}
// The limits define a clean touchdown. Only a clean one counts.
function approach(s) {
  const a = landingApproach(s);
  a.ready = a.overPad && !a.fast && !a.tilted && !s.bump?.goAround;
  return a;
}
// A landing that ends slowly and level beside the pad leaves no wreck.
const endsQuietly = (s) =>
  s.crash === 'Off pad' && s.vy >= -2.5 && Math.hypot(s.vx, s.vz) <= 4 && s.up[1] > 0.906;

// Two buildings and a row of light posts stand on each side of the open pad.
const buildings = [-1, 1].flatMap((side) => [
    { x: side * 18, z: 15, w: 10, d: 14, h: 6.14 },
    { x: side * 28.8, z: 12, w: 10, d: 9, h: 4.14 },
  ]),
  posts = [-1, 1].flatMap((side) =>
    [
      [limits[0].padRadius + 2, 0],
      [12, -10],
      [12, 10],
    ].map(([x, z]) => ({ x: side * x, z, w: 0.66, d: 0.66, h: 3.34 })),
  ),
  openPadBlocks = [...buildings, ...posts];
// The light rows end at this distance from the center of the pad.
const rowEnd = 10.5;
function hitsOpenPad(body, s, { p, dz }) {
  for (const block of Math.abs(dz) > rowEnd ? buildings : openPadBlocks) {
    const face = blockFace(s, p, block);
    if (!face) continue;
    resolveContact(body, 'Outpost collision', face);
    return true;
  }
  return false;
}
function hitsSite(body, s, a) {
  const r = radius(body),
    b = siteObstacle(landingSites[s.level - 1], { dx: -a.dx, y: s.y, dz: -a.dz }, r);
  if (!b) return false;
  const { x, z } = a.p,
    face = boxFace(s, body.scale, r, {
      x0: x + b.x - b.w / 2,
      x1: x + b.x + b.w / 2,
      base: b.y0 || -Infinity,
      height: b.y1,
      z0: z + b.z - b.d / 2,
      z1: z + b.z + b.d / 2,
    });
  resolveContact(body, b.reason, face);
  return true;
}
function check(body) {
  const s = layoutState(body),
    a = approach(s),
    surface = landingFloor(body);
  const hit = s.level > 1 ? !surface && hitsSite(body, s, a) : hitsOpenPad(body, s, a);
  if (!hit && body.y <= surface + 0.14) touchDown(body, a, surface, 'Off pad');
}

export const rules = {
  target,
  starts: ['hover'],
  start,
  ground: trainingGround,
  floor,
  approach,
  check,
  endsQuietly,
  landedView,
};
