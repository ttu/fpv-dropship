import { boxFace, resolveContact } from '../../shared/contact.mjs';
import { radius } from '../../shared/scale.mjs';

// The radio tower stands where the routes split. The wreck lies where they meet again.
// The boxes are relative to the landmark: x, y and z, each from and to. The base is in the ground.
export const landmarks = [
  {
    kind: 'tower',
    strike: 'Radio tower strike',
    x: -40,
    y: 5,
    z: 528,
    boxes: [
      [-2, 2, 0, 96, -2, 2],
      [4, 16, 0, 12, -5, 5],
    ],
  },
  {
    kind: 'wreck',
    strike: 'Wreck strike',
    x: 22,
    y: 9,
    z: 856,
    boxes: [
      [-18, 10, 0, 15, -6, 6],
      [14, 28, 0, 11, -2, 9],
      [-8, 2, 15, 34, -1, 1],
    ],
  },
];
// A box with the radius r of the drone around it. It has no lower face, because its base is in the ground.
const around = ({ x, y, z }, [x0, x1, y0, y1, z0, z1], r) => ({
  x0: x + x0 - r,
  x1: x + x1 + r,
  base: y + y0,
  height: y + y1 + r,
  z0: z + z0 - r,
  z1: z + z1 + r,
});
/** Resolves the contacts with the tower and the wreck. `p` is the position in layout units. */
export function hitLandmarks(body, p) {
  for (const landmark of landmarks) {
    if (Math.abs(p.x - landmark.x) > 40 || Math.abs(p.z - landmark.z) > 40) continue;
    for (const box of landmark.boxes) {
      const face = boxFace(p, body.scale, 0, around(landmark, box, radius(body)));
      if (face[3] > 0) resolveContact(body, landmark.strike, face);
    }
  }
}
