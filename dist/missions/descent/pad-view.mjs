// Draws Pad 07 and the buildings around it.
import { amber, blue, mint, red, tau } from '../../shared/drawing/paint.mjs';
import { circle, siteAt } from '../../shared/drawing/site.mjs';
import { colony, settlement } from './colony.mjs';
import { limits } from './limits.mjs';

const truss = '#b3cedd';
// Two rows of lights lead to the pad. The bright part of each row moves towards it.
function approachLights({ eye, line, glow }, { beam, unit }, atGround) {
  for (const i of [-1, 1]) {
    for (let j = 0; j < 20; j++) {
      const z = -14 - j * 3.1,
        x = i * (7 + j * 0.52),
        lit = Math.floor(eye.time * 10 + j) % 20 < 4;
      beam([x, -0.06, z], [x, -0.06, z - 1.6], amber, lit ? 2.45 : 0.75);
      if (lit) glow(atGround(x, z), unit * 5, amber);
    }
    line(atGround(i * 23, 80), atGround(i * 23, -72), '#618ba7', 1);
  }
}
function padNumber({ face }, atGround) {
  const draw = (points) =>
    face(
      points.map(([x, z]) => atGround(x, z)),
      '#fff3c8',
    );
  const bar = (x, z, X, Z) =>
    draw([
      [x, z],
      [X, z],
      [X, Z],
      [x, Z],
    ]);
  // The digit 0.
  bar(-5, -4, -3.8, 4);
  bar(-2, -4, -0.8, 4);
  bar(-5, 3, -0.8, 4);
  bar(-5, -4, -0.8, -3);
  // The digit 7.
  bar(0.8, 3, 5.2, 4);
  draw([
    [4, 3],
    [5.2, 3],
    [2.4, -4],
    [1, -4],
  ]);
}
// The marks are on the ground, so the pilot sees them from each side.
function pad(view, { e, unit }, atGround) {
  const { eye, face, glow, stroke } = view,
    rim = limits[eye.level - 1].padRadius,
    edge = (r, i) => atGround(Math.cos((i * tau) / 48) * r, Math.sin((i * tau) / 48) * r);
  face(
    Array.from({ length: 48 }, (_, i) => edge(rim, i)),
    '#102233',
  );
  for (let i = 0; i < 48; i++)
    face(
      [edge(rim - 2, i), edge(rim, i), edge(rim, i + 1), edge(rim - 2, i + 1)],
      i % 2 ? '#456071' : '#243348',
      '#86a3b8',
      0.65,
    );
  for (const r of [8.6, rim]) {
    circle(view, (j) => edge(r, j));
    stroke('#ff8c1840', e * 10);
    stroke(amber, e * 3);
    stroke('#fff5cc', e * 1.35);
  }
  for (let i = 0; i < 48; i += 3) glow(edge(rim, i), unit * 6, amber);
  padNumber(view, atGround);
}

function lampPost({ line, glow }, { at, beam, lamp, e, unit }, { x, z, h, kind }) {
  const bottom = at(x, 0, z);
  line(bottom, at(x, h, z), '#122333', e * 2.7);
  lamp([x, h, z], amber, kind === 'flare' ? 1.1 : 1.75);
  if (kind === 'flare') return;
  beam([x, h * 0.62, z], [x, h, z], amber, 1.15);
  glow(bottom, unit * 6.4, amber, 0.4);
}
function radioTower({ eye, line }, { at, box, beam, lamp, e }, { x, z, w, d, h }) {
  const top = at(x, h, z);
  for (const u of [-1.6, 1.6]) {
    line(at(x + u, 0, z), top, truss, e);
    for (let k = 0; k < 6; k++) {
      const v = k / 6;
      line(
        at(x + u * (1 - v), h * v, z),
        at(x - u * (1 - v - 1 / 6), h * (v + 1 / 6), z),
        '#849fb2',
        e * 0.69,
      );
    }
  }
  box([x, h * 0.71, z], [w, 2, d], '#283f51');
  beam([x - 2, h * 0.74, z - 2], [x + 2, h * 0.74, z - 2], mint, 1);
  lamp([x, h, z], red, 1.45 + 0.65 * Math.sin(eye.time * 4));
}
function door({ line }, { at, box, caution, e }, { x, w, h }, front) {
  const width = w * 0.43,
    height = Math.min(h * 0.48, 5);
  box([x, height * 0.5, front], [width, height, 0.07], '#081426', '#7597b0');
  for (let j = 1; j <= 4; j++)
    line(
      at(x - width * 0.46, (j * height) / 5, front - 0.05),
      at(x + width * 0.46, (j * height) / 5, front - 0.05),
      '#345270',
      e * 0.66,
    );
  caution([x - w * 0.27, height, front - 0.11], w * 0.54, 0.76);
}
// The side of a building that the pilot sees on the way to the pad.
function frontWall(view, site, block, front) {
  const { at, box, beam, lamp, windows, e } = site,
    { x, w, h, kind } = block,
    spire = kind === 'spire';
  door(view, site, block, front);
  for (const side of [-1, 1]) {
    const rib = x + side * w * 0.4;
    box([rib, h * 0.43, front], [0.6, h * 0.86, 0.74], '#365064', '#5e7e94');
    lamp([rib, h * 0.29, front - 0.42], red, 0.69);
  }
  for (let y = h - 1.8; y > 1; y -= spire ? 3 : 3.3)
    windows([x, y, front - 0.02], w * 0.9, Math.ceil(w * 0.6), spire ? '#96efcf' : '#b6e3fc');
  view.line(at(x - w * 0.43, 0, front), at(x - w * 0.43, h, front), '#88adc4', e);
  if (spire) beam([x + w * 0.42, 2, front], [x + w * 0.42, h - 2, front], blue, 1.08);
}
function building(view, site, block) {
  const { way, at, box, beam, lamp, e } = site,
    { x, z, w, d, h, kind } = block,
    spire = kind === 'spire',
    front = z - d / 2;
  box([x, h * 0.5, z], [w, h, d], spire ? '#0f2438' : '#253b4c', '#6890ad');
  box([x, h + 0.25, z], [w * 0.72, 0.52, d * 0.7], '#3d566d');
  if (way.dz + front > 0) frontWall(view, site, block, front);
  if (spire) {
    for (const j of [-1, 1]) lamp([x + j * w * 0.4, h + 0.35, front], red, 1.3);
    box([x, h * 0.76, z], [w + 0.7, 1.8, d + 0.6], '#214054');
    beam([x - w * 0.49, h * 0.76, front - 0.4], [x + w * 0.49, h * 0.76, front - 0.4], mint, 0.88);
  } else {
    lamp([x - w * 0.37, h + 0.32, front], blue, 0.91);
    view.line(at(x - w * 0.34, h + 0.53, z), at(x + w * 0.34, h + 0.53, z), '#90aebd', e);
  }
}
const drawBlock = { flare: lampPost, light: lampPost, tower: radioTower };
export function landingPlace(view) {
  const site = siteAt(view, colony),
    { at, way } = site,
    atGround = (x, z) => at(x, -0.085, z);
  approachLights(view, site, atGround);
  pad(view, site, atGround);
  const dist = (b) => (way.dx + b.x) ** 2 + (way.dz + b.z) ** 2;
  for (const block of settlement.slice().sort((b, d) => dist(d) - dist(b))) {
    const { x, z, w, d, h, kind } = block;
    if (Math.max(at(x, h, z)[2], at(x, 0, z)[2]) < -d - w) continue;
    (drawBlock[kind] ?? building)(view, site, block);
  }
}
