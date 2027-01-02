import { ringTiles, rockFace, surfaceDistance } from '../../shared/rock.mjs';
import { layoutPoint, radius } from '../../shared/scale.mjs';
import { arch } from './places.mjs';
// The rock arch of Free flight. The ground has one height for each place, so the arch is a closed
// mesh of its own. Drawing, collision and points use the same faces, in layout units.
const span = 32, // from the middle to the center of a foot
  rise = 38,
  buried = 1,
  parts = 9,
  sides = 6;
// A ring of corners around the rock, at one place along the curve. The feet are thicker.
function ring(part) {
  const t = (Math.PI * part) / parts,
    foot = Math.abs(Math.cos(t)) ** 3,
    [outX, outY] = [rise * Math.cos(t), span * Math.sin(t)],
    out = Math.hypot(outX, outY);
  return Array.from({ length: sides }, (_, side) => {
    const around = (2 * Math.PI * (side + 0.5)) / sides,
      rough = 1 + 0.16 * Math.sin(part * 5.3 + side * 2.9),
      across = Math.cos(around) * (7.5 + 3.5 * foot) * rough,
      deep = Math.sin(around) * (8 + 4 * foot) * rough;
    return [
      arch.x + span * Math.cos(t) + (across * outX) / out,
      rise * Math.sin(t) + (across * outY) / out - buried,
      arch.z + deep + 3 * Math.sin(part * 1.1),
    ];
  });
}
export const archTiles = ringTiles(Array.from({ length: parts + 1 }, (_, part) => ring(part)));
/** The distance to the surface of the arch, or `limit` if the arch is not nearer. */
export const archDistance = (p, limit) => surfaceDistance(archTiles, p, limit);
/** The contact face if the drone touches the arch. */
export const archContact = (body) =>
  rockFace(archTiles, layoutPoint(body), radius(body), body.scale ?? 1);
