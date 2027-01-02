import { lowPeaks, scatteredPeaks } from '../../shared/mountains.mjs';
import { clamp, ease, random } from '../../shared/numbers.mjs';
import { slopes } from './rises.mjs';
import { passes, passShape, wayCenter } from './route.mjs';

// The pass needs fine samples at the cliff feet, only along its narrow strip.
const spacing = 4;
// In the fork, the ground is the lower one of the shortcut and the long way.
function passHeight(x, z, outer, level) {
  const shape = passShape(z, level),
    { x: short, z0, z1, width } = passes[level - 1].shortcut,
    at = { x, z, outer },
    height = wayHeight(at, level, shape);
  return z <= z0 || z >= z1
    ? height
    : Math.min(height, wayHeight(at, level, { ...shape, x: short, width }));
}
function wayHeight({ x, z, outer }, level, { x: center, width, floor }) {
  const offset = x - center,
    d = Math.abs(offset),
    tier = level - 1;
  const { wall, exit, width: narrowest } = passes[tier];
  // Alternating buttresses interrupt the cliff faces. Keep the centre clear
  // when the floor climbs toward the radar ceiling.
  const side = Math.sign(offset),
    wave = Math.sin(0.087 * z + side * 1.6);
  const foot = width + 1.15 * wave + 0.65 * Math.cos(z * 0.16 + side);
  // The cliffs are steep beside a narrow floor and less steep around an open area.
  const shoulder = ease(clamp((d - foot) / (wall + 0.35 * (width - narrowest))));
  const ridge = 1 - ease(clamp((d - width - 42) / 57));
  const summit = (41 + tier * 6 + wave * 8) * (0.78 + 0.46 * random(x, z, 173));
  const bank = ease(clamp((d - width * 0.53) / (width * 0.65))) * (1 + random(x, z, 249) * 2.1);
  // The launch patch and exit are level. The intervening gullies drop below
  // the launch datum. The collision mesh includes both positive and negative Y.
  const run = ease(clamp(z / 12)) * ease(clamp((exit.z - 4 - z) / 22));
  let rises = 0;
  for (const [crest, h, span, skew] of slopes.get(z) ?? []) {
    const t = Math.abs(z - crest + offset * skew) / span;
    if (t < 1) rises += h * ease(1 - t) * (1 + tier * 0.17);
  }
  const bed = 0.1 + random(x, z, 57) * 0.9 + floor + rises * clamp(1 - Math.abs(floor) / 4);
  return (1 - shoulder) * (bed * run + bank) + shoulder * Math.max(outer, summit * ridge);
}
// The grid lines follow the shortcut. In the fork, `forkLines` steps to the right of it, the lines
// follow the long way. The lines between them move together where the two ways meet.
const forkLines = 12,
  blend = 40;
const passLineCenter = (z, level) => wayCenter(z, level, true);
function passLine(i, z, level) {
  const { z0, z1 } = passes[level - 1].shortcut,
    center = passLineCenter(z, level),
    outside = clamp(Math.max(z0 - z, z - z1) / blend),
    even = forkLines * spacing,
    closest = even / 3,
    gap = Math.max(wayCenter(z, level, false) - center, closest + (even - closest) * outside);
  if (i <= 0) return center + i * spacing;
  return center + (i < forkLines ? (gap * i) / forkLines : gap + (i - forkLines) * spacing);
}
export function valleyGround(level) {
  const north = spacing * Math.ceil((passes[level - 1].exit.z + 160) / spacing);
  return {
    level,
    spacing,
    north,
    side: 144,
    peaks: [...lowPeaks, ...scatteredPeaks({ north, spacing })],
    // Shear the mesh along the pass. Every strip has a centre vertex
    // and a continuous bed even when the heading changes by almost 90 degrees.
    center: (z) => passLineCenter(z, level),
    line: (i, z) => passLine(i, z, level),
    height: (x, z, peak) => passHeight(x, z, peak, level),
    belowZero: true,
  };
}
