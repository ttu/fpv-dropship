import { clamp } from '../../shared/numbers.mjs';
import { cliffFoot, cliffRun } from '../../shared/outpost.mjs';
import { outpost, outpostMarks } from '../../shared/drawing/outpost.mjs';
import { amber, mint, red } from '../../shared/drawing/paint.mjs';
import { relief } from '../../shared/drawing/relief.mjs';
import { siteAt } from '../../shared/drawing/site.mjs';
import { near } from '../../shared/drawing/view.mjs';
import { approach } from '../../shared/target.mjs';
import { landmarks } from './landmarks.mjs';
import { narrows } from './route.mjs';

// An open mast of thin bars.
function mast({ line }, { at, e }, [x0, x1, y0, y1, z0, z1]) {
  for (const [i, j] of [
    [x0, z0],
    [x1, z0],
    [x0, z1],
    [x1, z1],
  ])
    line(at(i, y0, j), at(i, y1, j), '#e6f3f8', e * 2.2);
  for (let h = y0; h < y1; h += 8)
    for (const j of [z0, z1]) {
      line(at(x0, h, j), at(x1, h + 8, j), '#a9c8d8', e * 1.3);
      line(at(x1, h, j), at(x0, h + 8, j), '#a9c8d8', e * 1.3);
    }
}
// The rules test the same boxes.
function landmarkBox(view, site, box) {
  const [x0, x1, y0, y1, z0, z1] = box;
  if (y1 - y0 >= 50) mast(view, site, box);
  else
    site.box(
      [(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2],
      [x1 - x0, y1 - y0, z1 - z0],
      '#6b5f58',
      '#ffcf94',
    );
}
const details = {
  tower({ lamp, beam, windows }) {
    for (const y of [32, 64, 96]) lamp([0, y, 0], red, 3);
    beam([-9, 84, 0], [9, 84, 0], red, 1.5);
    windows([10, 9, -5.1], 9, 5, amber);
  },
  wreck({ lamp, beam, windows, caution }) {
    caution([-15, 9, -6.1], 12, 2.4);
    windows([2, 11, -6.1], 12, 6, amber);
    beam([10, 4, -5], [14, 7, -2], amber, 1.2);
    lamp([-3, 34, 0], amber, 3);
    lamp([28, 11, -2], red, 1.4);
  },
};
function drawLandmark(view, landmark) {
  const site = siteAt(view, landmark);
  for (const box of landmark.boxes) landmarkBox(view, site, box);
  details[landmark.kind](site);
}
// The green lights on the two cliffs show where the next pass starts.
function passLights({ eye, f, cam, scale, line, glow, disk }, pass) {
  for (const side of [-1, 1]) {
    const at = (y) =>
      cam(pass.x + side * (cliffFoot(eye.level) + (cliffRun * y) / 120), y, pass.z0 - 1);
    const k = clamp(f / Math.max(1, at(50)[2]), 0.6, 8);
    line(at(14), at(86), mint + '66', k * 0.6);
    for (let y = 14; y <= 86; y += 12) {
      const p = at(y);
      glow(p, clamp(k * 6, 5, 40), mint);
      if (p[2] > near) disk(...scale(p), clamp(k * 0.7, 1.4, 5), '#d9ffec');
    }
  }
}
export const scene = {
  // Draws the objects between the mountains, from far to near.
  draw(view) {
    const { eye } = view,
      hills = relief(view),
      distanceTo = (x, z) => Math.hypot(x - eye.x, z - eye.z),
      pass = narrows.find(({ z0 }) => z0 > eye.z),
      objects = [{ d: approach(eye).dist, show: () => outpost(view) }];
    for (const landmark of landmarks)
      objects.push({
        d: distanceTo(landmark.x, landmark.z),
        show: () => drawLandmark(view, landmark),
      });
    if (pass) objects.push({ d: distanceTo(pass.x, pass.z0), show: () => passLights(view, pass) });
    for (const { d, show } of objects.sort((a, b) => b.d - a.d)) {
      hills(Math.max(0, d - 20));
      show();
    }
    hills();
  },
  marks: outpostMarks,
};
