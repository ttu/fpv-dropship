import { layoutState } from './shared/scale.mjs';
import { harborSolids } from './missions/harbor/solids.mjs';
import { waters, roads, island, railX, cableRadius } from './missions/harbor/place.mjs';
import { canyonCenter } from './missions/harbor/ground.mjs';
import { harborScene, orderTree, farToNear, hides } from './scenery.mjs';
import { blockSize } from './shared/city-blocks.mjs';
import { patientMarkers, rescues, rescueTarget } from './missions/rescue/trip.mjs';
import { courierAt, cityAt } from './missions/courier/route.mjs';
import { runs, wayfarer } from './missions/carrier/runs.mjs';
import { boardingCue } from './missions/carrier/rules.mjs';
import { escortAt, gapTiming } from './missions/carrier/traffic.mjs';
import { aboard, flagship } from './missions/carrier/ships.mjs';
import { valleyGround } from './missions/valley/ground.mjs';
import { nearShortcut, passes, wayCenter } from './missions/valley/route.mjs';
import { shotLead } from './shared/defence.mjs';
import { obstacles, rockBetween } from './missions/valley/rocks.mjs';
import { cliffFoot, cliffRun } from './shared/outpost.mjs';
import { landmarks } from './missions/narrows/landmarks.mjs';
import { narrows } from './missions/narrows/route.mjs';
import { drawImpact, vectorBurst } from './shared/burst.mjs';
import { flightBars, cameraTilt } from './attitude.mjs';
import { archTiles } from './missions/free/arch.mjs';
import { landscape, heightAt } from './shared/terrain.mjs';
import { atmosphere } from './weather.mjs';
import { settlement } from './missions/descent/colony.mjs';
import { weather } from './missions/descent/sky.mjs';
import { receiver, displayScale } from './video.mjs';
import { landingSites } from './missions/pad/sites.mjs';
import { approach } from './shared/target.mjs';
import { hasObjective, missions } from './missions/index.mjs';
import { clamp } from './shared/numbers.mjs';
import { rad } from './shared/flight.mjs';
import { gateW as W, gateH as H, cut, depth } from './shared/gates.mjs';
const pi = Math.PI,
  tau = 2 * pi,
  sin = Math.sin,
  cos = Math.cos;
const random = (seed) => () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
function surface(w, h) {
  const el = document.createElement('canvas');
  el.width = w;
  el.height = h;
  return el.getContext('2d');
}
function gradient(g, stops) {
  for (let i = 0; i < stops.length; i += 2) g.addColorStop(stops[i], stops[i + 1]);
  return g;
}
function disk(c, x, y, r, color) {
  c.beginPath();
  c.arc(x, y, r, 0, tau);
  c.fillStyle = color;
  c.fill();
}
// A distant mountain range is built as concentric strips of jagged triangles.
function ridges() {
  const out = [],
    rand = random(235);
  for (let layer = 0; layer < 3; layer++) {
    const n = [154, 138, 122][layer],
      lines = [];
    for (let i = 0; i < n; i++) {
      let a = (tau * i) / n;
      if (a > pi) a -= tau;
      const amp = 0.035 + 0.155 * clamp((Math.abs(a) - 0.12) / 0.74);
      let height =
        amp *
        (0.82 +
          0.19 * Math.sin(10 * a + layer * 2) +
          0.18 * Math.cos(21 * a - layer) +
          0.4 * rand()) *
        (1.15 - 0.27 * layer);
      if (layer === 1)
        height +=
          0.12 * Math.exp(-((a + 0.69) ** 2) / 0.018) + 0.09 * Math.exp(-((a - 0.83) ** 2) / 0.004);
      const row = [];
      for (let j = 0; j <= 4; j++) {
        const t = j / 4,
          b = a + (0.9 - rand() * 1.8) * 0.026 * (j === 0 ? 0.34 : 1);
        const radius = 1 - j * 0.064;
        row.push([
          sin(b) * radius,
          height * (1 - t) ** 1.43 - (0.003 + 0.011 * layer) * t + rand() * 0.022 * sin(t * pi),
          cos(b) * radius,
        ]);
      }
      lines.push(row);
    }
    out.push(lines);
  }
  return out;
}
// Draw the small stars in batches by tint and brightness. Retain the
// individual cross flares on the brightest stars.
const starBatches = new Map(),
  mountains = ridges();
{
  const rand = random(17);
  for (let i = 0; i < 3750; i++) {
    let a = tau * rand(),
      b = rand(),
      r = Math.sqrt(1 - b * b);
    const power = rand() ** 7,
      tint = rand(),
      alpha = Math.round((0.24 + tint * 0.53 + power * 0.21) * 32) / 32;
    const color = tint > 0.65 ? '#effbff' : tint > 0.28 ? '#b8d2ea' : '#88c9ec',
      key = color + alpha;
    if (!starBatches.has(key)) starBatches.set(key, { alpha, color, stars: [] });
    starBatches.get(key).stars.push([sin(a) * r, b, cos(a) * r, power, tint]);
  }
}
// Sparse lamp posts and track lights are visual markers on the flat plane.
const field = [];
{
  const rand = random(127);
  for (let i = 0; i < 130; i++) {
    const a = rand() * tau,
      d = 88 + rand() * 82;
    field.push([sin(a) * d + 32, cos(a) * d + 20, 0.8 + rand() ** 3 * 6.4, rand()]);
  }
  for (let side of [-1, 1])
    for (let i = 0; i < 13; i++) {
      let z = 8 + i * 8,
        x = side * (15 + rand() * 13);
      if (side === 1 && z > 27) continue;
      field.push([x, z, i % 3 ? 1 + rand() * 1.3 : 3 + rand() * 4, rand()]);
    }
}
// The markings on the ground from each gate to the next, in short pieces.
const guide = (gates) =>
  gates.flatMap((a, i) => {
    const b = gates[(i + 1) % gates.length],
      n = Math.hypot(a.x - b.x, a.z - b.z);
    function curve(t) {
      const h = t * t * (3 - 2 * t),
        u = n * t * (1 - t) * (1 - t),
        v = n * t * t * (t - 1);
      return [
        a.x * (1 - h) + b.x * h + u * a.s + v * b.s,
        a.z * (1 - h) + b.z * h + u * a.c + v * b.c,
      ];
    }
    return Array.from({ length: 8 }, (_, k) => {
      const p = curve(k / 8),
        q = curve((k + 1) / 8),
        l = Math.hypot(p[0] - q[0], p[1] - q[1]);
      return { p, q, s: (q[0] - p[0]) / l, c: (q[1] - p[1]) / l, k };
    });
  });
const guides = {
  circuit: guide(missions.circuit.track),
  longcircuit: guide(missions.longcircuit.track),
};
// The lamp posts of Gate circuit would stand in the way on Long circuit.
const clearField = field.filter(([x, z]) =>
  guides.longcircuit.every(({ p }) => Math.hypot(x - p[0], z - p[1]) > 14),
);
function haloTexture(rgb) {
  const c = surface(192, 192);
  disk(
    c,
    96,
    96,
    96,
    gradient(c.createRadialGradient(96, 96, 0, 96, 96, 96), [
      0,
      rgb + 'b0',
      0.09,
      rgb + '72',
      0.25,
      rgb + '32',
      0.55,
      rgb + '10',
      1,
      rgb + '00',
    ]),
  );
  return c.canvas;
}
// Keep approach lights distinct from the cold ambient light and the red obstacle beacons.
const mint = '#89ffc2',
  blue = '#71b3f2',
  ice = '#89dcef',
  amber = '#ffc05c',
  red = '#ff5948';
const halos = {
  [mint]: haloTexture('#59ffa4'),
  [blue]: haloTexture('#4997ff'),
  [ice]: haloTexture('#6adfff'),
  [amber]: haloTexture('#ffac41'),
  [red]: haloTexture('#ff3921'),
};
// Distant scenery fades into the night haze. One color per step avoids new strings in each frame.
const hazeSteps = 14,
  hazeLength = 60;
function hazed(colors) {
  const channels = (color) => [1, 3, 5].map((i) => parseInt(color.slice(i, i + 2), 16));
  const haze = { side: '#1b3a4b', front: '#1f4153', top: '#1b3a4b', edge: '#386579' };
  return Array.from({ length: hazeSteps }, (_, i) =>
    Object.fromEntries(
      Object.entries(colors).map(([part, color]) => {
        const to = channels(haze[part]);
        const mixed = channels(color).map((v, n) =>
          Math.round(v + (to[n] - v) * (i / (hazeSteps - 1))),
        );
        return [part, 'rgb(' + mixed.join(',') + ')'];
      }),
    ),
  );
}
const shades = (side, front, top, edge) => hazed({ side, front, top, edge });
const harborStyles = {
  tower: shades('#0c1e30', '#102b3c', '#163147', '#619ba6'),
  block: shades('#182b38', '#213845', '#2a4552', '#98d4dc'),
  pier: shades('#122638', '#1a3345', '#203c4e', '#7fb9c6'),
  pylon: shades('#2a4456', '#35566a', '#47697c', '#c4ecf5'),
  beam: shades('#2a4456', '#35566a', '#1d3443', '#c4ecf5'),
  deck: shades('#0a1a2c', '#0d2134', '#10283a', '#ffd38c'),
  truss: shades('#0a1a2c', '#0d2134', '#10283a', '#89eed9'),
  rail: shades('#0a1a2c', '#0d2134', '#122c40', '#89caff'),
  train: shades('#5b2f35', '#6b3a3d', '#7a4a48', '#ffc7a0'),
  crane: shades('#7a3f1f', '#945026', '#a8602f', '#ffb068'),
  hull: shades('#26181f', '#33212a', '#2c3a44', '#c98a86'),
  house: shades('#3c4f5b', '#4d6370', '#5b7380', '#d6eef2'),
  light: shades('#6a7780', '#87959d', '#9aa8ae', '#f0fbff'),
  lamp: shades('#ffd98a', '#ffe7b0', '#ffe7b0', '#fff6da'),
  trunk: shades('#4a382c', '#5c4636', '#5c4636', '#a8825f'),
  crown: shades('#123f2c', '#185238', '#206a47', '#63d792'),
  column: shades('#7a3f1f', '#945026', '#a8602f', '#ffb068'),
  core: shades('#25333d', '#30414c', '#3a4d59', '#8fa9b5'),
  slab: shades('#3a4650', '#4a5862', '#263640', '#ffb068'),
  mast: shades('#5f4a12', '#7a6018', '#8c6f1e', '#ffd94f'),
  jib: shades('#5f4a12', '#7a6018', '#8c6f1e', '#ffd94f'),
  weight: shades('#3c4f5b', '#4d6370', '#5b7380', '#d6eef2'),
  tunnel: shades('#182b38', '#213845', '#2a4552', '#98d4dc'),
  lid: shades('#182b38', '#213845', '#2a4552', '#98d4dc'),
};
const cargoStyles = [
  shades('#5a2f2b', '#743c33', '#854a3d', '#d98a72'),
  shades('#1d4b52', '#27626a', '#327680', '#7fd3d6'),
  shades('#5c4a20', '#79622a', '#8c7234', '#e4c477'),
  shades('#2a3a66', '#354a80', '#425a95', '#90abe8'),
];
// Near towers hide much of the harbor from a pilot in a street.
const harborTowers = harborSolids.filter((b) => b.kind === 'tower'),
  screenReach = 140;
// The rock colors by light and distance.
const rockLights = 16;
const rockColors = Array.from({ length: rockLights }, (_, i) =>
  Array.from({ length: hazeSteps }, (_, j) => {
    const light = i / (rockLights - 1),
      haze = j / (hazeSteps - 1),
      shade = light * (1 - 0.5 * haze);
    const color = [
      8 + shade * 50 + haze * 17,
      18 + shade * 84 + haze * 30,
      30 + shade * 94 + haze * 38,
    ];
    return 'rgb(' + color.map(Math.floor).join(',') + ')';
  }),
);
const rockEdges = hazed({ edge: '#69a3ad' }).map(({ edge }) => edge);
// A river marks the way through the canyon.
const riverHalf = 9,
  river = Array.from({ length: 41 }, (_, i) => {
    const z = -600 + i * 30;
    return [canyonCenter(z), z];
  });
// Lights along the quays, and the bridge lights that the water mirrors.
const harborLights = [],
  harborReflections = [];
for (const polygon of [...waters, island])
  for (let i = 0; i < polygon.length; i++) {
    const [ax, az] = polygon[i],
      [bx, bz] = polygon[(i + 1) % polygon.length],
      count = Math.max(1, Math.round(Math.hypot(bx - ax, bz - az) / 30));
    for (let j = 0; j < count; j++)
      harborLights.push([ax + ((bx - ax) * j) / count, 0.4, az + ((bz - az) * j) / count, ice]);
  }
for (const [x0, x1, z0, z1] of roads)
  for (let i = 0; i <= 14; i++) {
    const t = i / 14;
    if (x1 - x0 > z1 - z0) harborLights.push([x0 + t * (x1 - x0), 0.4, z0 < 0 ? z0 : z1, amber]);
    else harborLights.push([x0 < 0 ? x0 : x1, 0.4, z0 + t * (z1 - z0), amber]);
  }
for (const [x, z] of river)
  harborLights.push([x - riverHalf, 0.4, z, ice], [x + riverHalf, 0.4, z, ice]);
for (let x = -170; x < 300; x += 24)
  harborReflections.push([x, 41, -110, amber], [x, 34, 170, ice], [x, 56, 170, ice]);
for (let z = -280; z < 300; z += 24) harborReflections.push([railX, 18.5, z, ice]);
// The ships: side, front, top and edge color, and the color of the lights.
const shipStyles = {
  hull: ['#0c2433', '#0f2b3c', '#16384b', '#5f98ab', blue],
  plate: ['#0f2c3e', '#143447', '#1a4054', '#92dfef', ice],
  tower: ['#173647', '#1d4154', '#26526a', '#92dfef', ice],
  engine: ['#10283c', '#16344c', '#1d4463', '#6fb4ff', blue],
  enemy: ['#2b1a22', '#341f29', '#432a36', '#e08b84', red],
  wreck: ['#2a2322', '#352b27', '#40342d', '#b98a63', amber],
};
// The parts of a ship never change, so each ship needs its drawing order only once.
const shipOrders = new Map(
  [flagship, ...runs.flatMap(({ objects }) => objects.map((b) => b.solids).filter(Boolean))].map(
    (solids) => [solids, orderTree(solids)],
  ),
);
// The parts of a landmark never change, so each one needs its drawing order only once.
const landmarkOrders = new WeakMap();
function landmarkOrder(place) {
  if (!landmarkOrders.has(place)) landmarkOrders.set(place, orderTree(place.solids));
  return landmarkOrders.get(place);
}
export function renderer(canvas) {
  const display = canvas.getContext('2d', { alpha: false }),
    video = receiver(display);
  let screen = display,
    mode,
    quality,
    c = display,
    backdrop = surface(1, 1),
    skyKey = null,
    theme,
    dynamic = false;
  function background() {
    // Reuse the projected starfield and distant ridges between changes in attitude.
    const key =
      theme +
      ' ' +
      dynamic +
      ' ' +
      Math.round(Math.min(0.1, eye.y / 6500) * f * 2) +
      ' ' +
      Math.round(F[1] * f * 12) +
      ' ' +
      eye.q.map((n) => Math.round(n * f * 12)).join('/') +
      ' ' +
      (eye.y < 83) +
      ' ' +
      (theme === 'descent' ? Math.round(clamp((eye.y - 150) / 80) * 35) : 0) +
      ' ' +
      f;
    if (skyKey !== key) {
      c = backdrop;
      sky();
      c = screen;
      skyKey = key;
    }
    c.drawImage(backdrop.canvas, 0, 0, w, h);
  }
  let w, h, mid, cy, f, eye, R, U, F, dpr, wide;
  function resize(setting = mode, graphics = quality) {
    quality = graphics;
    mode = setting;
    w = Math.max(1, canvas.clientWidth);
    h = Math.max(1, canvas.clientHeight);
    dpr = displayScale(w, h, window.devicePixelRatio || 1, mode, quality);
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    display.setTransform(dpr, 0, 0, dpr, 0, 0);
    screen = video.resize(w, h, mode, quality);
    backdrop.canvas.width = screen.canvas.width;
    backdrop.canvas.height = screen.canvas.height;
    backdrop.setTransform(screen.canvas.width / w, 0, 0, screen.canvas.height / h, 0, 0);
    backdrop.lineJoin = 'round';
    skyKey = null;
    mid = w * 0.5;
    wide = w > h;
    cy = wide ? h * 0.5 : h * 0.39;
  }
  const scale = ([x, y, z]) => [mid + (f * x) / z, cy - (f * y) / z];
  function rot(x, y, z) {
    return [
      x * R[0] + y * R[1] + z * R[2],
      x * U[0] + y * U[1] + z * U[2],
      x * F[0] + y * F[1] + z * F[2],
    ];
  }
  function cam(x, y, z) {
    return rot(x - eye.x, y - eye.y, z - eye.z);
  }
  const near = 0.075;
  function clip(a, b) {
    const t = (near - a[2]) / (b[2] - a[2]);
    return [a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1]), near];
  }
  function path(points) {
    c.beginPath();
    c.moveTo(points[0][0], points[0][1]);
    for (let i = 1; i < points.length; i++) c.lineTo(points[i][0], points[i][1]);
    c.closePath();
  }
  // Screen coordinates are only needed while submitting a single path.
  // Reuse storage instead of allocating two arrays per projected vertex.
  const xs = [],
    ys = [];
  function face(pts, fill, line, lw) {
    let p = pts,
      behind = 0;
    for (let i = 0; i < pts.length; i++) if (pts[i][2] < near) behind++;
    if (behind === pts.length) return false;
    if (behind) {
      p = [];
      let a = pts[pts.length - 1];
      for (const b of pts) {
        if (a[2] < near !== b[2] < near) p.push(clip(a, b));
        if (b[2] >= near) p.push(b);
        a = b;
      }
    }
    if (p.length < 3) return false;
    let outside = 15;
    for (let i = 0; i < p.length; i++) {
      const v = p[i],
        k = f / v[2],
        x = (xs[i] = mid + k * v[0]),
        y = (ys[i] = cy - k * v[1]);
      outside &= (x < -3 ? 1 : x > w + 3 ? 2 : 0) | (y < -3 ? 4 : y > h + 3 ? 8 : 0);
    }
    if (outside) return false;
    c.beginPath();
    c.moveTo(xs[0], ys[0]);
    for (let i = 1; i < p.length; i++) c.lineTo(xs[i], ys[i]);
    c.closePath();
    if (fill) {
      c.fillStyle = fill;
      c.fill();
    }
    if (line) {
      c.lineWidth = lw;
      c.strokeStyle = line;
      c.stroke();
    }
    return true;
  }
  function segment(a, b) {
    if (a[2] < near && b[2] < near) return;
    if (a[2] < near) a = clip(a, b);
    else if (b[2] < near) b = clip(b, a);
    const x = mid + (f * a[0]) / a[2],
      y = cy - (f * a[1]) / a[2],
      u = mid + (f * b[0]) / b[2],
      v = cy - (f * b[1]) / b[2];
    if (
      x >= -24 &&
      x <= w + 24 &&
      y >= -24 &&
      y <= h + 24 &&
      u >= -24 &&
      u <= w + 24 &&
      v >= -24 &&
      v <= h + 24
    ) {
      c.moveTo(x, y);
      c.lineTo(u, v);
      return true;
    }
    // Bound long grid segments near the camera before submitting them to the GPU.
    const dx = u - x,
      dy = v - y;
    let t0 = 0,
      t1 = 1;
    if (dx > 0) {
      t0 = Math.max(t0, (-24 - x) / dx);
      t1 = Math.min(t1, (w + 24 - x) / dx);
    } else if (dx < 0) {
      t0 = Math.max(t0, (w + 24 - x) / dx);
      t1 = Math.min(t1, (-24 - x) / dx);
    } else if (x < -24 || x > w + 24) return;
    if (dy > 0) {
      t0 = Math.max(t0, (-24 - y) / dy);
      t1 = Math.min(t1, (h + 24 - y) / dy);
    } else if (dy < 0) {
      t0 = Math.max(t0, (h + 24 - y) / dy);
      t1 = Math.min(t1, (-24 - y) / dy);
    } else if (y < -24 || y > h + 24) return;
    if (t1 < t0) return;
    c.moveTo(x + t0 * dx, y + t0 * dy);
    c.lineTo(x + t1 * dx, y + t1 * dy);
    return true;
  }
  function stroke(col, lw = 1) {
    c.strokeStyle = col;
    c.lineWidth = lw;
    c.stroke();
  }
  function line(a, b, col, lw = 1) {
    c.beginPath();
    if (segment(a, b)) stroke(col, lw);
  }
  function glow(p, r, col, ay = 1) {
    if (p[2] < near) return;
    let [x, y] = scale(p);
    r = Math.min(r, w);
    if (x + r < 0 || x - r > w || y + r * ay < 0 || y - r * ay > h) return;
    c.drawImage(halos[col], x - r, y - r * ay, r * 2, r * 2 * ay);
  }
  function sky() {
    const dawn = theme === 'pad',
      night = theme === 'carrier',
      drop = theme === 'descent',
      under = drop && eye.y < 83;
    const nx = -R[1],
      ny = U[1],
      dr = Math.hypot(nx, ny);
    if (night) {
      const g = c.createRadialGradient(mid, cy, 0, mid, cy, Math.hypot(w, h) * 0.66);
      c.fillStyle = gradient(g, [0, '#112838', 0.37, '#081927', 0.78, '#030915', 1, '#020611']);
    } else if (dr < 0.001) {
      c.fillStyle = F[1] > 0 ? '#040c1b' : '#071326';
    } else {
      const x = nx / dr,
        y = ny / dr,
        l = (F[1] * f) / dr;
      let horizonX = mid + l * x,
        horizonY = cy + l * y,
        span = f / dr;
      c.fillStyle = gradient(
        c.createLinearGradient(
          horizonX - x * span,
          horizonY - y * span,
          horizonX + x * span,
          horizonY + y * span,
        ),
        under
          ? [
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
            ]
          : drop
            ? [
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
              ]
            : [
                0,
                '#020712',
                0.23,
                '#061326',
                0.34,
                '#102844',
                0.4,
                dawn ? '#194d67' : night ? '#113257' : '#184569',
                0.447,
                dawn ? '#317d8b' : night ? '#245182' : '#266784',
                0.478,
                dawn ? '#6ab9a4' : night ? '#408abb' : '#52a4af',
                0.5,
                dawn ? '#c2f6d5' : night ? '#98e0ef' : '#a7e8df',
                0.501,
                '#263e53',
                0.535,
                '#142739',
                0.66,
                '#091628',
                0.87,
                '#040c1b',
                1,
                '#040b14',
              ],
      );
    }
    c.fillRect(-1, -1, w + 2, h + 2);
    if (drop && eye.y > 150) {
      c.globalAlpha = clamp((eye.y - 150) / 80);
      c.fillStyle = '#020717';
      c.fillRect(0, 0, w, h);
      c.globalAlpha = 1;
    }
    const radius = clamp(h / 740, 0.7, 1.4);
    if (!under)
      for (const { stars, alpha, color } of starBatches.values()) {
        if (quality === 'eco' && alpha < 0.5) continue;
        let count = 0;
        for (const star of stars) {
          const x = star[0],
            y = night && star[4] < 0.49 ? -star[1] : star[1],
            z = star[2],
            d = x * F[0] + y * F[1] + z * F[2];
          if (d < 0.15) continue;
          const px = mid + (f * (x * R[0] + y * R[1] + z * R[2])) / d,
            py = cy - (f * (x * U[0] + y * U[1] + z * U[2])) / d;
          if (px < 0 || py < 0 || px > w || py > h) continue;
          const a = star[3],
            r = (0.55 + a * 1.38) * radius;
          if (!count++) c.beginPath();
          c.rect(px, py, r, r);
          if (a > 0.9) {
            c.rect(px - 2 * r, py + r * 0.25, 5 * r, r * 0.5);
            c.rect(px + r * 0.27, py - 2 * r, r * 0.45, 5 * r);
          }
        }
        if (count) {
          c.globalAlpha = alpha;
          c.fillStyle = color;
          c.fill();
        }
      }
    c.globalAlpha = 1;
    if (night) return;
    if (drop && !under) {
      const sun = rot(-0.68, 0.17, 1);
      if (sun[2] > 0.1) {
        const [x, y] = scale(sun),
          r = f / sun[2];
        c.save();
        c.globalCompositeOperation = 'lighter';
        disk(
          c,
          x,
          y,
          0.54 * r,
          gradient(c.createRadialGradient(x, y, 0, x, y, 0.54 * r), [
            0,
            '#b7fbffdc',
            0.14,
            '#7adbfc8c',
            0.5,
            '#498ede3f',
            1,
            '#3c89db00',
          ]),
        );
        disk(c, x, y, 0.06 * r, '#f0ffff');
        c.restore();
      }
      return;
    }
    if (dr < 0.4) return;
    // Atmospheric layers are at the vanishing line. They rotate with the camera.
    const faces = ['#2a4e65', '#18344a', '#0b1c2f'],
      edges = dawn
        ? ['#94efd2', '#74caba', '#6295a8']
        : night
          ? ['#a2d5f3', '#6199cd', '#5387ac']
          : ['#9ce8e7', '#6cb8d8', '#6491af'];
    for (let layer = quality === 'eco' ? 1 : 0; layer < 3; layer++) {
      const m = mountains[layer];
      const project = (row) => row.map((v) => rot(v[0], v[1] - Math.min(0.1, eye.y / 6500), v[2]));
      let a = project(m[m.length - 1]);
      const lines = [];
      for (let i = 0; i < m.length; i++) {
        let b = project(m[i]);
        if (
          Math.max(a[0][2], b[0][2]) > 0.14 &&
          Math.min(Math.abs(a[0][0]), Math.abs(b[0][0])) * f <
            mid * Math.max(a[0][2], b[0][2]) + f * 0.55
        ) {
          face(
            [a[0], a[1], a[2], a[3], a[4], b[4], b[3], b[2], b[1], b[0]],
            faces[layer],
            faces[layer],
            1,
          );
          if (!dynamic)
            for (let j = 0; j < 4; j++) {
              c.globalAlpha = 0.025 + ((13 * i + 17 * j) % 9) * 0.011;
              face([a[j], a[j + 1], b[j]], edges[layer]);
              c.globalAlpha = 1;
            }
          lines.push([a, b]);
        }
        a = b;
      }
      c.beginPath();
      for (const [a, b] of lines)
        for (let j = 0; j < 4; j++) {
          segment(a[j], a[j + 1]);
          segment(a[j + 1], b[j]);
          segment(a[j + 1], b[j + 1]);
        }
      stroke(edges[layer] + (layer === 0 ? '5b' : layer === 1 ? '91' : '94'), 0.72);
      c.beginPath();
      for (const [a, b] of lines) segment(a[0], b[0]);
      stroke(layer === 0 ? '#a6e0e2' : layer === 1 ? '#80bece' : '#6cacc2', 1.08);
    }
  }
  // Rock strata cut across the steep triangles. Their slant and thickness
  // vary along the canyon, giving the pilot nearby landmarks during turns.
  const layers = new WeakMap();
  function cliffLayers(vertices) {
    if (!layers.has(vertices)) {
      const levels = vertices.map(
        ([x, y, z]) => y + 2.6 * sin(z * 0.105 + x * 0.08) + 0.9 * cos(x * 0.29 - z * 0.31),
      );
      const bands = [];
      for (const [low, high] of [
        [4, 5.6],
        [10, 10.6],
        [17, 20.5],
        [24, 25.3],
        [32, 37],
      ]) {
        if (levels.every((h) => h < low) || levels.every((h) => h > high)) continue;
        const band = [];
        for (let j = 0; j < 3; j++) {
          const k = (j + 1) % 3,
            a = levels[j],
            b = levels[k];
          if (a >= low && a <= high) band.push(vertices[j]);
          for (const h of b > a ? [low, high] : [high, low]) {
            if ((a - h) * (b - h) >= 0) continue;
            const t = (h - a) / (b - a);
            band.push(vertices[j].map((v, n) => v + (vertices[k][n] - v) * t));
          }
        }
        if (band.length > 2) bands.push(band);
      }
      layers.set(vertices, bands);
    }
    for (const band of layers.get(vertices)) {
      face(
        band.map((p) => cam(...p)),
        '#00112350',
        '#acd9d945',
        0.9,
      );
    }
  }
  // Cull terrain cells once, then draw from far to near. A second pass draws
  // ridges between the pilot and a mission target over the distant buildings.
  function relief() {
    const drop = theme === 'descent',
      high = drop && eye.y >= 83;
    const cutoff = high ? Math.min(111, eye.y - 9) : 0;
    const far = drop ? 338 : theme === 'valley' ? 104 : 254,
      queue = [];
    // Only visit terrain rows in view range.
    const { tiles, rows, spacing, extent } = landscape(eye.mission.ground, eye.level);
    const from = rows[Math.max(0, Math.floor((eye.z - far) / spacing) + extent)];
    const to = rows[Math.min(rows.length - 1, Math.ceil((eye.z + far) / spacing) + extent)];
    const add = (tile) => {
      const x = tile.x - eye.x,
        z = tile.z - eye.z,
        dist2 = x * x + z * z;
      if (dist2 > far * far || (theme !== 'valley' && cutoff > tile.peak)) return;
      // A sphere about the tile centre also covers the canyon's sheared
      // cells and negative elevations. Reject before sorting or shading.
      const y = tile.centerY - eye.y,
        r = tile.radius;
      const depth = x * F[0] + y * F[1] + z * F[2] + r;
      if (depth < near) return;
      const lateral = Math.abs(x * R[0] + y * R[1] + z * R[2]) - r;
      if (lateral * f > mid * depth) return;
      const up = x * U[0] + y * U[1] + z * U[2];
      if ((up - r) * f > cy * depth || (-up - r) * f > (h - cy) * depth) return;
      queue.push({ tile, dist2 });
    };
    for (let index = from; index < to; index++) add(tiles[index]);
    if (theme === 'free') archTiles.forEach(add);
    if (theme === 'valley') for (const rock of obstacles[eye.level - 1]) rock.tiles.forEach(add);
    queue.sort((a, b) => b.dist2 - a.dist2);
    let i = 0;
    // The sunlit faces pick up the local sky colour, with common blue-grey shadows.
    const tint =
      theme === 'valley'
        ? [58, 120, 125]
        : theme === 'pad'
          ? [73, 124, 111]
          : drop
            ? [58, 99, 123]
            : theme === 'carrier'
              ? [44, 85, 127]
              : [63, 115, 119];
    const detail = quality === 'eco' ? 0.4 : quality === 'full' ? 1 : 0.86;
    const edge = high ? '#aaeaff8f' : drop ? '#79b7cc76' : '#81bed379';
    function pass(stop = 0) {
      const origAlpha = c.globalAlpha;
      for (; i < queue.length; i++) {
        const { dist2, tile } = queue[i];
        if (dist2 < stop * stop) break;
        const d = Math.sqrt(dist2);
        const strength = clamp(1.13 - d / far, 0.15, 1);
        const back = eye.x - tile.x + (eye.z - tile.z) < 0;
        const surface = tile.tint ?? tint;
        for (let j = 0; j < tile.faces.length; j++) {
          const { vertices, nx, ny, nz, alt, light } =
            tile.faces[back ? tile.faces.length - 1 - j : j];
          const p = vertices[0];
          if (ny * (eye.y - p[1]) + nx * (eye.x - p[0]) + nz * (eye.z - p[2]) <= 0) continue;
          let verts = vertices;
          if (high) {
            if (vertices.every((p) => p[1] <= cutoff)) continue;
            if (vertices.some((p) => p[1] < cutoff)) {
              verts = [];
              let a = vertices.at(-1);
              for (let b of vertices) {
                if (a[1] < cutoff !== b[1] < cutoff) {
                  const t = (cutoff - a[1]) / (b[1] - a[1]);
                  verts.push([a[0] + t * (b[0] - a[0]), cutoff, a[2] + t * (b[2] - a[2])]);
                }
                if (b[1] >= cutoff) verts.push(b);
                a = b;
              }
            }
          }
          const shade = light * (0.48 + strength * 0.52);
          const haze = 1 - strength,
            glint = clamp((alt - 80) * 0.017) * light;
          const color = high
            ? [
                12 + shade * 62 + glint * 74,
                25 + shade * 103 + glint * 79,
                46 + shade * 128 + glint * 71,
              ]
            : [
                7 + shade * surface[0] + haze * 22,
                17 + shade * surface[1] + haze * 34,
                29 + shade * surface[2] + haze * 44,
              ];
          const rgb =
            'rgb(' +
            Math.floor(color[0]) +
            ',' +
            Math.floor(color[1]) +
            ',' +
            Math.floor(color[2]) +
            ')';
          c.globalAlpha =
            origAlpha * clamp((far - d) / 46) * (high ? clamp((alt - cutoff + 14) / 39) : 1);
          const projected = verts.map((v) => cam(v[0], v[1], v[2]));
          if (!face(projected, rgb, edge, 0.43 + strength * 0.47)) continue;
          if (theme === 'valley' && d < 63 && nx * nx + nz * nz > 1.3) cliffLayers(vertices);
          // Schist-like fractures remain on the actual plane of each near facet.
          if (verts === vertices && d < (theme === 'valley' ? 46 : 148) * detail) {
            const [a, b, q] = projected;
            const blend = (v, u, t) => [
              v[0] + (u[0] - v[0]) * t,
              v[1] + (u[1] - v[1]) * t,
              v[2] + (u[2] - v[2]) * t,
            ];
            const t = 0.32 + (Math.abs(p[0] * 73 + p[2] * 97) % 77) / 230;
            const split = blend(b, q, t);
            face([a, split, blend(q, b, 0.16)], '#00091842');
            face(
              [blend(a, b, 0.12), blend(a, b, 0.23), blend(split, q, 0.58)],
              high ? '#9be3ff40' : '#b7def323',
            );
            if (d < 80) {
              face([blend(a, q, 0.38), blend(a, q, 0.65), blend(a, b, t)], '#02091944');
              line(blend(a, b, t), blend(a, q, 0.66), '#accbd658', 0.75);
            }
          }
        }
      }
      c.globalAlpha = origAlpha;
    }
    return pass;
  }
  function floor() {
    let s = eye.y > 68 ? 12 : eye.y > 23 ? 6 : eye.y < 1.6 ? 1 : 3;
    const ox = Math.round(eye.x / s) * s,
      oz = Math.round(eye.z / s) * s;
    const n = 42;
    for (let major of [false, true]) {
      c.beginPath();
      for (let i = -n; i <= n; i++) {
        let x = ox + i * s,
          z = oz + i * s;
        if ((Math.round(x / s) % 5 === 0) === major)
          segment(cam(x, 0, oz - n * s), cam(x, 0, oz + n * s));
        if ((Math.round(z / s) % 5 === 0) === major)
          segment(cam(ox - n * s, 0, z), cam(ox + n * s, 0, z));
      }
      stroke(major ? '#639dc299' : '#416a9075', major ? 1.23 : 0.86);
    }
    // A scattering of glowing grid intersections gives scale when close to the floor.
    c.beginPath();
    for (let i = -7; i <= 7; i++)
      for (let j = -7; j <= 7; j++) {
        let x = ox + i * s,
          z = oz + j * s,
          r = s * 0.028;
        segment(cam(x - r, 0.003, z), cam(x + r, 0.003, z));
        segment(cam(x, 0.003, z - r), cam(x, 0.003, z + r));
      }
    stroke('#a4ebe2ae', 1.25);
  }
  function runway(track) {
    for (let side of [-1, 1]) {
      c.beginPath();
      for (const { p, q, s, c: cs } of track) {
        const r = side * 4.8;
        let start = cam(p[0] + cs * r, 0.02, p[1] - s * r),
          end = cam(q[0] + cs * r, 0.02, q[1] - s * r);
        segment(start, end);
      }
      stroke('#67baebc9', 1.15);
      c.beginPath();
      for (const { p, s, c: cs } of track) {
        const r = side * 4.8;
        let a = p[0] + cs * r,
          b = p[1] - s * r;
        segment(cam(a, 0.026, b), cam(a + s * 0.73, 0.026, b + cs * 0.73));
      }
      stroke('#aedcfa', 2.45);
    }
    for (const { p, s, c: cs, k } of track) {
      if (k % 2 || Math.hypot(p[0] - eye.x, p[1] - eye.z) > 58) continue;
      const at = (x, z) => cam(p[0] + x * cs + z * s, 0.026, p[1] - x * s + z * cs);
      for (const u of [-0.54, 0]) {
        face(
          [
            at(-0.68, u - 0.4),
            at(0, u),
            at(0.68, u - 0.4),
            at(0.68, u - 0.22),
            at(0, u + 0.19),
            at(-0.68, u - 0.22),
          ],
          '#8afbc2c9',
        );
      }
    }
  }
  function beacons() {
    for (const [x, z, height, m] of theme === 'longcircuit' ? clearField : field) {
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
  function gate(a, active) {
    const center = cam(a.x, a.y, a.z);
    if (center[2] < -5 || Math.abs(center[0]) * f > mid * (center[2] + 6) + f * 6) return;
    const [nx, ny, nz] = a.normal,
      [ux, uy, uz] = a.up;
    const at = (x, y, d = 0) =>
      cam(a.x + a.c * x + ux * y + nx * d, a.y + uy * y + ny * d, a.z - a.s * x + uz * y + nz * d);
    const upright = (x, y, d) => cam(a.x + a.c * x + a.s * d, a.y + y, a.z - a.s * x + a.c * d);
    const coming = (eye.x - a.x) * nx + (eye.y - a.y) * ny + (eye.z - a.z) * nz < 0;
    const side = coming ? 0 : depth,
      back = coming ? depth : 0;
    const color = active ? mint : blue;
    const pale = active ? '#ddfffc' : '#a9d9ff';
    const k = f / Math.max(1, center[2]),
      lw = clamp(k * 0.054, 1, 7);
    const ring = (r, d) => {
      let x = W + r,
        y = H + r,
        l = cut + r * 0.48;
      return [
        [-x + l, y],
        [x - l, y],
        [x, y - l],
        [x, -y + l],
        [x - l, -y],
        [-x + l, -y],
        [-x, -y + l],
        [-x, y - l],
      ].map((v) => at(v[0], v[1], d));
    };
    function strip(one, two, fill, edge, width) {
      for (let i = 0; i < 8; i++) {
        let j = (i + 1) % 8;
        face([one[i], one[j], two[j], two[i]], fill, edge, width);
      }
    }
    function outline(r, d, col, width) {
      const g = ring(r, d);
      c.beginPath();
      for (let i = 0; i < 8; i++) segment(g[i], g[(i + 1) % 8]);
      stroke(col, width);
    }
    // Lit supports and a shallow pool of reflected color at the feet.
    for (let sign of [-1, 1]) {
      const along = a.dive ? depth / 2 : side,
        pole = upright(sign * (W + 0.15), -a.y, along);
      glow(pole, k * 3.1, color, 0.28);
      line(pole, upright(sign * (W + 0.15), a.legTop + 0.16, along), '#071524', lw * 6.8);
      line(pole, upright(sign * (W + 0.15), a.legTop + 0.14, along), color, lw * 1.35);
    }
    if (k < 6) {
      outline(0.16, side, color, 1.65);
      return;
    }
    const inner = ring(0, side),
      outer = ring(0.39, side);
    strip(ring(0.39, back), outer, '#182937', color, 1);
    strip(ring(0, back), inner, active ? '#236353' : '#294975', color, 0.8);
    outline(0.01, back, color, lw * 1.1);
    strip(inner, outer, active ? '#143c35' : '#122440', color, lw * 0.83);
    if (k > 11) {
      for (let sign of [-1, 1]) {
        for (let j = 0; j < 4; j++) {
          const y = -H + cut + (H - cut) * j * 0.5;
          const x = sign * (W + 0.19);
          line(at(x, y + 0.13, side), at(x, y + (H - cut) * 0.5 - 0.13, side), color, lw * 1.6);
        }
        for (let l of [-1, 1]) {
          let x = W + 0.18,
            y = H + 0.18;
          line(
            at(sign * (x - 0.57), l * y, side),
            at(sign * x, l * (y - 0.57), side),
            pale,
            lw * 1.8,
          );
        }
        line(at(sign * 1.58, H + 0.19, side), at(sign * 2.7, H + 0.19, side), color, lw * 1.8);
      }
      if (a.id === 0) {
        for (let j = 0; j < 2; j++)
          for (let i = 0; i < 14; i++) {
            let x = (i - 7) * 0.208,
              y = H + j * 0.195;
            face(
              [
                at(x, y, side),
                at(x + 0.209, y, side),
                at(x + 0.209, y + 0.196, side),
                at(x, y + 0.196, side),
              ],
              (i + j) % 2 ? '#e1ffff' : '#04101c',
            );
          }
      }
    }
    c.save();
    c.globalCompositeOperation = 'lighter';
    outline(0.39, side, color + '0b', lw * 12);
    outline(0.39, side, color + '14', lw * 6);
    outline(0.39, side, color + '2f', lw * 2.8);
    outline(0.39, side, color, lw * 1.23);
    outline(0.39, side, pale, lw * 0.59);
    outline(0.005, side, color + '28', lw * 5);
    outline(0.005, side, pale, lw * 0.81);
    for (const p of outer) glow(p, k * 0.92, color);
    c.restore();
    // Arrows above a dive gate point down into it.
    if (a.dive)
      for (const y of [1, 2.2, 3.4]) {
        const tip = upright(0, y, 0);
        for (const x of [-1, 1]) line(tip, upright(x, y + 0.9, 0), pale, lw * 1.8);
      }
    if (active && center[2] > 3) {
      const label = upright(0, (a.dive ? 4.3 : H) + 1.04, 0);
      if (label[2] > 0.5) {
        let [x, y] = scale(label),
          size = clamp(k * 0.55, 13, 35);
        c.save();
        c.translate(x, y);
        c.font = 'bold ' + size + 'px ' + 'Arial, sans-serif';
        c.textAlign = 'center';
        c.textBaseline = 'middle';
        c.shadowColor = '#041123';
        c.shadowBlur = 6;
        let str =
          a.id === 0
            ? eye.started
              ? 'FINISH'
              : 'START'
            : 'GATE ' + String(a.id + 1).padStart(2, '0');
        let width = 0;
        for (let ch of str) width += c.measureText(ch).width + 0.14 * size;
        let left = -width / 2;
        for (let ch of str) {
          let cw = c.measureText(ch).width + size * 0.14;
          c.fillStyle = '#edffff';
          c.fillText(ch, left + cw / 2, 0);
          left += cw;
        }
        for (let sign of [-1, 1])
          for (let i = 0; i < 2; i++) {
            let x = sign * (width * 0.5 + size * (0.6 + 0.43 * i));
            c.beginPath();
            c.moveTo(x + sign * size * 0.29, -size * 0.35);
            c.lineTo(x, 0);
            c.lineTo(x + sign * size * 0.29, size * 0.35);
            stroke(i ? '#79e4ab' : '#aeffcf', size * 0.112);
          }
        c.restore();
      }
    }
  }
  // Port structures, approach markers and the carrier all share the same world projection.
  function mission(course, playing, section) {
    const p = section ?? approach(eye).p;
    const dx = p.x - eye.x,
      dy = p.y - eye.y,
      dz = p.z - eye.z;
    const a = { dx, dy, dz, dist: Math.hypot(dx, dy, dz) };
    const at = (x, y, z) => cam(p.x + x, p.y + y, p.z + z);
    const accent = course === 'pad' ? amber : eye.mission.waypoint ? ice : mint;
    const unit = clamp(f / Math.max(1, a.dist), 0.8, 36),
      e = clamp(unit * 0.095, 0.7, 2.4);
    const dark = '#152536',
      edge = '#758fa4',
      shine = '#e3f6ff';
    function beam(A, B, col = accent, size = 1) {
      let u = at(...A),
        v = at(...B);
      if (u[2] < near && v[2] < near) return;
      line(u, v, col + '21', e * size * 8);
      line(u, v, col + '49', e * size * 3);
      line(u, v, col, e * size * 1.65);
      line(u, v, '#edffff', e * size * 0.48);
    }
    function lamp(x, y, z, col = accent, k = 1) {
      let l = at(x, y, z);
      if (l[2] < near) return;
      glow(l, clamp(f / l[2], 0.85, 22) * k * 2.7, col);
      disk(c, ...scale(l), e * k, col);
      disk(c, ...scale(l), 0.58 * e * k, '#fbffff');
    }
    // Box centers are specified in the target frame. Only camera-facing sides are drawn.
    function box(x, y, z, w, h, d, paint = dark, trim = edge) {
      const x1 = x - w / 2,
        x2 = x + w / 2,
        y1 = y - h / 2,
        y2 = y + h / 2,
        z1 = z - d / 2,
        z2 = z + d / 2;
      const a1 = at(x1, y1, z1),
        b = at(x2, y1, z1),
        g = at(x2, y2, z1),
        j = at(x1, y2, z1);
      const A = at(x1, y1, z2),
        B = at(x2, y1, z2),
        G = at(x2, y2, z2),
        J = at(x1, y2, z2);
      if (-a.dx < x1) face([a1, j, J, A], '#1a3347', trim, e * 0.8);
      if (-a.dx > x2) face([b, g, G, B], '#112234', trim, e * 0.8);
      if (-a.dy > y2) face([j, g, G, J], '#51677c', trim, e * 0.85);
      if (-a.dy < y1) face([a1, b, B, A], '#060f1b', trim, e * 0.8);
      if (-a.dz < z1) face([a1, b, g, j], paint, trim, e * 0.84);
      if (-a.dz > z2) face([A, B, G, J], paint, trim, e * 0.84);
    }
    function antenna(x, y, z, h) {
      box(x, y + h * 0.14, z, 0.9, h * 0.28, 0.87, '#344f63');
      line(at(x, y, z), at(x, y + h, z), shine, e);
      lamp(x, y + h, z, red, 1.25);
    }
    function windows(x, y, z, w, count, col) {
      for (let i = 0; i < count; i++)
        if ((i * 37 + Math.round(y * 9)) % 5 !== 0) {
          let u = x + (i / count - 0.5) * w;
          line(at(u, y, z), at(u + (w / count) * 0.58, y, z), i % 4 ? col : '#eff8ff', 1.35 * e);
        }
    }
    function caution(x, y, z, w, h) {
      const n = 8,
        u = w / n;
      face([at(x, y, z), at(x + w, y, z), at(x + w, y + h, z), at(x, y + h, z)], '#0d1b29');
      for (let i = 0; i < n; i++) {
        let j = x + u * i;
        face(
          [at(j, y, z), at(j + u * 0.48, y, z), at(j + u, y + h, z), at(j + u * 0.52, y + h, z)],
          '#9abac9',
        );
      }
    }
    // The boxes are also the collision geometry of the landmark.
    function landmark({ kind, boxes }) {
      for (const [x0, x1, y0, y1, z0, z1] of boxes) {
        const [x, y, z] = [(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2];
        if (y1 - y0 < 50) {
          box(x, y, z, x1 - x0, y1 - y0, z1 - z0, '#6b5f58', '#ffcf94');
          continue;
        }
        // An open lattice mast.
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
      if (kind === 'tower') {
        for (const y of [32, 64, 96]) lamp(0, y, 0, red, 3);
        beam([-9, 84, 0], [9, 84, 0], red, 1.5);
        windows(10, 9, -5.1, 9, 5, amber);
      } else {
        caution(-15, 9, -6.1, 12, 2.4);
        windows(2, 11, -6.1, 12, 6, amber);
        beam([10, 4, -5], [14, 7, -2], amber, 1.2);
        lamp(-3, 34, 0, amber, 3);
        lamp(28, 11, -2, red, 1.4);
      }
    }
    // Segmented, annular pressure lock with an illuminated central capture aperture.
    function port() {
      for (let sign of [-1, 1]) {
        let x = sign;
        for (let j = 0; j < 3; j++) {
          const center = x * (40 + j * 10);
          box(center, 0, 9, 9.3, 17 - j * 1.9, 1, '#142c43', '#8aa9be');
          for (let t = -3; t <= 3; t++) {
            const p1 = center + t * 1.25;
            line(at(p1, -8 + j * 0.9, 8.48), at(p1, 8 - j * 0.9, 8.48), '#496985', e * 0.7);
          }
          for (let t = -2; t <= 2; t++)
            line(
              at(center - 4.5, t * 2.7, 8.45),
              at(center + 4.5, t * 2.7, 8.45),
              '#7291ad',
              e * 0.85,
            );
        }
        box(x * 44, 0, 6, 40, 1.9, 3, '#203342');
        beam([x * 36, 0.42, 4.4], [x * 63, 0.42, 4.4], blue, 0.88);
        lamp(x * 63, 1, 5, red, 1.5);
        box(x * 26, 0, 5, 21, 6, 6, '#2a3a4b', '#98b4c5');
        for (let j = 0; j < 4; j++) box(x * (20 + j * 3.1), 0, 3, 1.3, 6.8, 4, '#0a1522');
        box(x * 33, 0, 4, 5.5, 13, 7, '#395466', '#879faf');
        box(x * 33, 0, 0, 4.2, 9, 3, '#2c4154');
        beam([x * 32, 3, -1.6], [x * 32, -3, -1.6], accent, 0.85);
        beam([x * 34, 3, -1.6], [x * 34, -3, -1.6], accent, 0.85);
        antenna(x * 33, 6.5, 3, x > 0 ? 5 : 12);
        antenna(x * 30.7, 6, 4, x > 0 ? 10 : 6);
        caution(x * 26 - 4, -2.36, 1, 8, 0.96);
        windows(x * 26, 1, 1, 9, 8, '#90eaba');
        windows(x * 26, -0.5, 1, 10, 9, shine);
        lamp(x * 33, -6, 0, red, 1.4);
      }
      function polar(r, i, z) {
        const t = (i * tau) / 48;
        return at(r * cos(t), r * sin(t), z);
      }
      function band(r, R, z, Z, col, border, width = 1, from = 0, to = 48) {
        for (let j = from; j < to; j++) {
          face(
            [polar(r, j, z), polar(r, j + 1, z), polar(R, j + 1, Z), polar(R, j, Z)],
            typeof col === 'string' ? col : col(j),
            border,
            e * width,
          );
        }
      }
      function rail(r, z, col, size, gap = 0) {
        c.beginPath();
        for (let j = 0; j < 48; j++)
          if (!gap || j % gap !== 0) segment(polar(r, j, z), polar(r, j + 1, z));
        stroke(col + '22', e * size * 6);
        stroke(col + '58', e * size * 3);
        stroke(col, e * size * 1.6);
        stroke('#e6ffff', e * size * 0.62);
      }
      const z = 8;
      band(20.3, 20.3, z, 0.9, '#112239', '#7595a9', 0.78);
      band(9, 8.85, z, 0, (j) => (j % 3 ? '#1b4a57' : '#0e273b'), '#5993a6', 0.8);
      rail(9, 7, blue, 1.5);
      rail(8.95, 4, accent, 0.98, 4);
      band(17.25, 20.3, 0.8, 0.9, (j) => (j % 3 === 0 ? '#516e81' : '#2a414f'), '#8eafbe', 1);
      band(14.4, 17.2, 1.75, 0.8, (j) => (j % 4 === 0 ? '#192c3c' : '#0a1623'), '#688da6', 0.8);
      band(11.9, 14.4, 0.4, 1.75, (j) => (j % 3 === 1 ? '#1a3347' : '#3b586e'), '#9ab9cb', 0.88);
      band(9, 11.9, 0, 0.4, (j) => (j % 2 ? '#081928' : '#1b3341'), '#78adc5', 0.85);
      rail(20.1, 0.86, blue, 1.05, 4);
      rail(17.3, 0.8, blue, 1, 6);
      rail(11.55, 0.2, accent, 1.16, 4);
      rail(8.94, 0.04, accent, 2.23);
      for (let j = 0; j < 48; j++) {
        if (j % 6 === 0) {
          let t = (tau * j) / 48;
          const x = 18.9 * cos(t),
            y = 18.9 * sin(t);
          box(x, y, 0.8, 2.4, 2.4, 1.5, '#243748');
          lamp(x, y, 0, mint, 1.25);
        }
        if (j % 6 !== 0) {
          line(
            polar(15.6, j + 0.13, 1.1),
            polar(15.6, j + 0.41, 1.1),
            j % 3 ? '#b7d7e6' : '#81f6c0',
            1.5 * e,
          );
          line(polar(16.2, j + 0.53, 1.2), polar(16.2, j + 0.82, 1.2), shine, e);
        }
        if (j % 12 === 0) {
          face([polar(11.35, j - 0.78, 0), polar(11.35, j + 0.78, 0), polar(9.5, j, 0)], '#b9fffc');
        }
        if (j % 4 === 0) glow(polar(9, j, 0), unit * 4, accent);
      }
    }
    function freight({ w, h, d }) {
      const X = w / 2,
        Y = h / 2,
        Z = -d / 2;
      box(0, 0, 0, w, h, d, '#081622', '#62879e');
      if (eye.z >= p.z + Z || a.dist > 162) return;
      // Keep the cargo distinct from the moving cyan outlines.
      for (const k of [-1, 1]) {
        line(at(-X + 1, k * (Y - 1), Z), at(X - 1, k * (Y - 1), Z), '#829aab', e);
        line(at(-X + 1.5, k * (Y - 1), Z), at(X - 1.5, -k * (Y - 1), Z), '#62879e', e);
      }
    }
    function carrier() {
      // The bow points away from the pilot.
      const from = { x: eye.x - p.x, y: eye.y - p.y, z: p.z - eye.z };
      shipParts(flagship, from, (x, y, z) => at(x, y, -z));
      for (const k of [-1, 1]) line(at(k * 86, 0, 0), at(k * 166, 0, 0), red, e * 1.6);
      // The bay around the hatch.
      for (const [x, y, trim] of [
        [36, 16, '#b0605c'],
        [26, 12, '#8a4a4c'],
      ])
        face([at(-x, -y, 0), at(x, -y, 0), at(x, y, 0), at(-x, y, 0)], '#10080e', trim, e * 1.15);
      const { width: X, height: Y } = runs[eye.level - 1];
      if (eye.complete) {
        box(0, 0, 0.42, 2 * X, 2 * Y, 0.84, '#04101b', '#8effd0');
        for (let j = 0; j < 4; j++)
          for (const k of [-1, 1]) {
            const u = X * (1 - j * 0.21),
              v = Y * (1 - j * 0.21);
            beam([-u, k * v, 0], [u, k * v, 0], mint, 0.7);
            beam([k * u, -v, 0], [k * u, v, 0], mint, 0.7);
          }
        return;
      }
      // The actual collision rectangle is the illuminated blast door.
      box(0, 0, 0.42, 2 * X, 2 * Y, 0.84, '#533820', '#ffc05c');
      for (const k of [-1, 1]) {
        beam([-X, Y * k, 0], [X, Y * k, 0], amber, 1.7);
        beam([X * k, -Y, 0], [X * k, Y, 0], amber, 1.7);
        beam([k * X * 0.72, -Y * 0.52, 0], [k * X * 0.32, 0, 0], amber);
        beam([k * X * 0.72, Y * 0.52, 0], [k * X * 0.32, 0, 0], amber);
        line(at(k * 0.4, -Y, 0), at(k * 0.4, Y, 0), '#0c1820', 2);
      }
    }
    // Boxes that stand on the ground or on each other, from far to near.
    function siteBlocks({ blocks }) {
      const beside = (dist, size) => Math.max(0, Math.abs(dist) - size / 2);
      // The pilot sees the underside of a raised box behind the boxes below it.
      const depth = (b) =>
        b.y0 > eye.y ? Infinity : Math.hypot(beside(a.dx + b.x, b.w), beside(a.dz + b.z, b.d));
      for (const b of blocks.slice().sort((b, d) => depth(d) - depth(b) || 0)) siteBlock(b);
    }
    function siteBlock({ x, z, w, d, y0, y1, kind }) {
      const low = y0 - p.y,
        high = y1 - p.y,
        front = z - d / 2,
        inFront = a.dz + front > 0;
      if (kind === 'glass') {
        const [left, right] = [x - w / 2, x + w / 2];
        const pane = [at(left, low, z), at(right, low, z), at(right, high, z), at(left, high, z)];
        face(pane, '#7fd4ff1c');
        for (let i = 0; i <= 4; i++) {
          const u = left + (i * w) / 4;
          line(at(u, low, z), at(u, high, z), '#8fd9f5', e * 0.8);
        }
        beam([left, high, z], [right, high, z], ice, 1.1);
        return;
      }
      // From below, the box hides the lamps that are not on its near sides.
      const cornerLamps = (ends) => {
        for (const i of [-1, 1])
          for (const j of ends)
            if (eye.y > y1 || i * (-a.dx - x) > w / 2 || j * (-a.dz - z) > d / 2)
              lamp(x + (i * w) / 2, high, z + (j * d) / 2, red);
      };
      box(x, (low + high) / 2, z, w, high - low, d);
      if (kind === 'deck') {
        if (inFront) caution(x - w / 2, low, front - 0.02, w, high - low);
        cornerLamps([-1, 1]);
        return;
      }
      if (inFront)
        for (let y = high - 2; y > low + 1; y -= 3)
          windows(x, y, front - 0.02, w * 0.85, Math.ceil(w * 0.6), '#b3e9f9');
      if (kind === 'building') cornerLamps([-1]);
    }
    function pad() {
      const site = landingSites[eye.level - 1];
      if (site.height) siteBlocks(site);
      else if (eye.level === 1) outpost();
      if (eye.y > p.y) padMarkings();
      if (!site.height) siteBlocks(site);
    }
    function outpost() {
      const rim = eye.mission.limits[eye.level - 1].padRadius;
      for (let side of [-1, 1]) {
        let x = side * 18;
        box(x, 3, 15, 10, 6, 14, '#324655');
        box(x, 6.5, 16, 8, 2, 9, '#435d73');
        caution(x - 4, 1.2, 7.9, 8, 0.95);
        windows(x, 4, 7.99, 9, 8, '#b3e9f9');
        antenna(x, 7, 13, side < 0 ? 14 : 7);
        box(x * 1.6, 2, 12, 10, 4, 9, '#1f3145');
        windows(x * 1.6, 2.7, 7.5, 8, 6, shine);
        for (let j = -1; j <= 1; j++) {
          const dx = side * (j === 0 ? rim + 2 : 12),
            dz = j * 10;
          box(dx, 1.6, dz, 0.65, 3.2, 0.65);
          lamp(dx, 3.2, dz, accent, 1.3);
        }
      }
    }
    function padMarkings() {
      const rim = eye.mission.limits[eye.level - 1].padRadius;
      const onPad = (r, j) => at(r * cos((j * tau) / 48), -0.08, r * sin((j * tau) / 48));
      for (let j = 0; j < 48; j++) {
        face([at(0, -0.08, 0), onPad(rim, j), onPad(rim, j + 1)], '#0e1e2b', '#0e1e2b', 1);
        face(
          [onPad(rim - 2, j), onPad(rim, j), onPad(rim, j + 1), onPad(rim - 2, j + 1)],
          j % 2 ? '#334553' : '#1f2c36',
          '#7c97af',
          e * 0.9,
        );
      }
      for (const r of [Math.min(6.8, rim - 2.5), rim]) {
        c.beginPath();
        for (let j = 0; j < 48; j++) segment(onPad(r, j), onPad(r, j + 1));
        stroke('#ffaa383b', e * 9);
        stroke(accent, e * 2.6);
        stroke('#fff5cc', e);
      }
      for (let j = 0; j < 48; j += 3) glow(onPad(rim, j), unit * 3.5, accent);
      for (let i of [-1, 1])
        face(
          [
            at(i * 2.8, -0.05, -4),
            at(i * 1.65, -0.05, -4),
            at(i * 1.65, -0.05, 4),
            at(i * 2.8, -0.05, 4),
          ],
          '#ffe1a0',
        );
      face(
        [at(-2, -0.05, -0.65), at(2, -0.05, -0.65), at(2, -0.05, 0.65), at(-2, -0.05, 0.65)],
        '#ffe1a0',
      );
    }
    function colony() {
      const truss = '#b3cedd';
      const atGround = (x, z) => at(x, -0.085, z);
      // A pair of runway-light chases converge on the active landing zone.
      for (let i of [-1, 1]) {
        for (let j = 0; j < 20; j++) {
          const z = -14 - j * 3.1,
            x = i * (7 + j * 0.52),
            lit = Math.floor(eye.time * 10 + j) % 20 < 4;
          beam([x, -0.06, z], [x, -0.06, z - 1.6], amber, lit ? 2.45 : 0.75);
          if (lit) glow(atGround(x, z), unit * 5, amber);
        }
        line(atGround(i * 23, 80), atGround(i * 23, -72), '#618ba7', 1);
      }
      // The pad markings live in the horizontal plane, visible from any bank angle.
      const edgePoint = (r, i) =>
        atGround(Math.cos((i * tau) / 48) * r, Math.sin((i * tau) / 48) * r);
      const rim = eye.mission.limits[eye.level - 1].padRadius;
      face(
        Array.from({ length: 48 }, (_, i) => edgePoint(rim, i)),
        '#102233',
      );
      for (let i = 0; i < 48; i++) {
        face(
          [
            edgePoint(rim - 2, i),
            edgePoint(rim, i),
            edgePoint(rim, i + 1),
            edgePoint(rim - 2, i + 1),
          ],
          i % 2 ? '#456071' : '#243348',
          '#86a3b8',
          0.65,
        );
      }
      for (const r of [8.6, rim]) {
        c.beginPath();
        for (let j = 0; j < 48; j++) segment(edgePoint(r, j), edgePoint(r, j + 1));
        stroke('#ff8c1840', e * 10);
        stroke(amber, e * 3);
        stroke('#fff5cc', e * 1.35);
      }
      for (let i = 0; i < 48; i += 3) glow(edgePoint(rim, i), unit * 6, amber);
      // Pad number 07.
      const stencil = (x, z, X, Z) =>
        face([atGround(x, z), atGround(X, z), atGround(X, Z), atGround(x, Z)], '#fff3c8');
      stencil(-5, -4, -3.8, 4);
      stencil(-2, -4, -0.8, 4);
      stencil(-5, 3, -0.8, 4);
      stencil(-5, -4, -0.8, -3);
      stencil(0.8, 3, 5.2, 4);
      face([atGround(4, 3), atGround(5.2, 3), atGround(2.4, -4), atGround(1, -4)], '#fff3c8');
      const dist = (b) => (a.dx + b.x) ** 2 + (a.dz + b.z) ** 2;
      const ordered = settlement.slice().sort((b, d) => dist(d) - dist(b));
      for (const b of ordered) {
        let { x, z, w: width, d, h: height, kind } = b;
        const top = at(x, height, z),
          bottom = at(x, 0, z);
        if (Math.max(top[2], bottom[2]) < -d - width) continue;
        if (kind === 'flare' || kind === 'light') {
          line(bottom, top, '#122333', e * 2.7);
          lamp(x, height, z, amber, kind === 'flare' ? 1.1 : 1.75);
          if (kind === 'light') {
            beam([x, height * 0.62, z], [x, height, z], amber, 1.15);
            glow(bottom, unit * 6.4, amber, 0.4);
          }
          continue;
        }
        if (kind === 'tower') {
          for (const u of [-1.6, 1.6]) {
            line(at(x + u, 0, z), top, truss, e);
            for (let k = 0; k < 6; k++) {
              let v = k / 6;
              line(
                at(x + u * (1 - v), height * v, z),
                at(x - u * (1 - v - 1 / 6), height * (v + 1 / 6), z),
                '#849fb2',
                e * 0.69,
              );
            }
          }
          box(x, height * 0.71, z, width, 2, d, '#283f51');
          beam([x - 2, height * 0.74, z - 2], [x + 2, height * 0.74, z - 2], mint, 1);
          lamp(x, height, z, red, 1.45 + 0.65 * sin(eye.time * 4));
          continue;
        }
        const spire = kind === 'spire',
          front = z - d / 2;
        box(x, height * 0.5, z, width, height, d, spire ? '#0f2438' : '#253b4c', '#6890ad');
        box(x, height + 0.25, z, width * 0.72, 0.52, d * 0.7, '#3d566d');
        if (a.dz + front > 0) {
          // Recessed service doors, hazard paint and structural ribbing.
          const doorW = width * 0.43,
            doorH = Math.min(height * 0.48, 5);
          box(x, doorH * 0.5, front, doorW, doorH, 0.07, '#081426', '#7597b0');
          for (let j = 1; j <= 4; j++)
            line(
              at(x - doorW * 0.46, (j * doorH) / 5, front - 0.05),
              at(x + doorW * 0.46, (j * doorH) / 5, front - 0.05),
              '#345270',
              e * 0.66,
            );
          caution(x - width * 0.27, doorH, front - 0.11, width * 0.54, 0.76);
          for (let side of [-1, 1]) {
            let rx = x + side * width * 0.4;
            box(rx, height * 0.43, front, 0.6, height * 0.86, 0.74, '#365064', '#5e7e94');
            lamp(rx, height * 0.29, front - 0.42, red, 0.69);
          }
          for (let level = height - 1.8; level > 1; level -= spire ? 3 : 3.3)
            windows(
              x,
              level,
              front - 0.02,
              width * 0.9,
              Math.ceil(width * 0.6),
              spire ? '#96efcf' : '#b6e3fc',
            );
          line(at(x - width * 0.43, 0, front), at(x - width * 0.43, height, front), '#88adc4', e);
          if (spire)
            beam([x + width * 0.42, 2, front], [x + width * 0.42, height - 2, front], blue, 1.08);
        }
        if (spire) {
          for (let j of [-1, 1]) lamp(x + j * width * 0.4, height + 0.35, front, red, 1.3);
          box(x, height * 0.76, z, width + 0.7, 1.8, d + 0.6, '#214054');
          beam(
            [x - width * 0.49, height * 0.76, front - 0.4],
            [x + width * 0.49, height * 0.76, front - 0.4],
            mint,
            0.88,
          );
        } else {
          lamp(x - width * 0.37, height + 0.32, front, blue, 0.91);
          line(
            at(x - width * 0.34, height + 0.53, z),
            at(x + width * 0.34, height + 0.53, z),
            '#90aebd',
            e,
          );
        }
      }
    }
    if (course === 'descent') {
      colony();
      return;
    }
    if (eye.mission.waypoint) {
      if (section) landmark(section);
      else port();
      return;
    }
    if (course === 'carrier') {
      if (!section) carrier();
      else freight(section);
      return;
    }
    pad();
    // Passive visual approach lights. No waypoint or steering assist is applied.
    for (let j = 1; j <= 6; j++) {
      let t = j / 7;
      const y = -p.y + 0.24,
        z = -p.z * (1 - t),
        x = -p.x * (1 - t);
      for (let i of [-1, 1]) {
        const u = i * 6;
        if (playing && a.dz + z < 1.6) continue;
        beam([u + x, y, z], [u + x, y, z + 1.6], accent, 1.17);
        glow(at(u + x, y, z), clamp((1.45 * f) / Math.max(1, z + a.dz), 3, 64), accent);
      }
    }
  }
  // Green lights climb the two cliffs at the mouth of the next narrow pass.
  function passLights(pass) {
    for (const side of [-1, 1]) {
      const at = (y) =>
        cam(pass.x + side * (cliffFoot(eye.level) + (cliffRun * y) / 120), y, pass.z0 - 1);
      const k = clamp(f / Math.max(1, at(50)[2]), 0.6, 8);
      line(at(14), at(86), mint + '66', k * 0.6);
      for (let y = 14; y <= 86; y += 12) {
        const p = at(y);
        glow(p, clamp(k * 6, 5, 40), mint);
        if (p[2] > near) disk(c, ...scale(p), clamp(k * 0.7, 1.4, 5), '#d9ffec');
      }
    }
  }
  // Draws the outpost, the landmarks and the pass lights between the mountains, from far to near.
  function mountainScene(hills, playing) {
    const distanceTo = (p) => Math.hypot(p.x - eye.x, p.z - eye.z),
      pass = narrows.find(({ z0 }) => z0 > eye.z),
      scene = [{ d: approach(eye).dist, show: () => mission(theme, playing) }];
    for (const landmark of landmarks)
      scene.push({ d: distanceTo(landmark), show: () => mission(theme, playing, landmark) });
    if (pass)
      scene.push({ d: distanceTo({ x: pass.x, z: pass.z0 }), show: () => passLights(pass) });
    for (const { d, show } of scene.sort((a, b) => b.d - a.d)) {
      hills(Math.max(0, d - 20));
      show();
    }
    hills();
  }
  // Virtual gate coordinates are shared with the crossing tests. The coloured
  // brackets sit just outside the clear opening. There is no physical frame.
  function windowGate(g, active, exit = false) {
    const { x, y, z, halfWidth: u, halfHeight: v } = g;
    const center = cam(x, y, z);
    if (center[2] < 0.6) return;
    const at = (i, j) => cam(x + i * u, y + j * v, z);
    const blocked = active && gapTiming(g, eye.time)?.open === false;
    const k = clamp((f / center[2]) * 0.205, 1.6, 6),
      col = active ? (blocked ? amber : mint) : ice;
    c.save();
    c.globalAlpha = active ? clamp(center[2] / 4, 0.28, 1) : 0.68;
    const rail = (a, b) => {
      line(a, b, col + '46', k * 6);
      line(a, b, '#021725ed', k * 3.35);
      line(a, b, col, k * (active ? 1.77 : 2.1));
      if (active) line(a, b, blocked ? '#fff0cc' : '#e1fff5', k * 0.56);
    };
    for (const side of [-1, 1]) {
      for (const end of [-1, 1]) {
        rail(at(side, end * 0.62), at(side, end));
        rail(at(side, end), at(side * 0.69, end));
        if (active) glow(at(side, end), k * 8, col);
        if (active)
          for (let i = 0; i < 3; i++) {
            const a = 0.62 - 0.065 * i;
            line(at(side * a, end), at(side * (a - 0.035), end), col, k * 1.5);
          }
      }
      if (exit) {
        rail(at(side, -0.62), at(side, 0.62));
        rail(at(side * 0.69, 1), at(0, 1));
      } else {
        for (let i = -5; i < 5; i++) {
          line(at(side, i * 0.12), at(side, i * 0.12 + 0.066), col, k * 0.86);
          line(at(i * 0.12, side), at(i * 0.12 + 0.066, side), col, k * 0.86);
        }
      }
      if (active) {
        rail(at(side * 0.93, 0.12), at(side * 0.84, 0));
        rail(at(side * 0.84, 0), at(side * 0.93, -0.12));
      }
    }
    c.restore();
  }
  // The projected warning grid intersects the two walls at the same fixed
  // altitude used by radar lock. Cache those contours in world coordinates.
  const sections = new Map();
  const passX = (z, short = false) => wayCenter(z, eye.level, short);
  const inFork = (z) => {
    const { z0, z1 } = passes[eye.level - 1].shortcut;
    return z > z0 && z < z1;
  };
  const bed = (x, z) => heightAt(valleyGround, x, z, eye.level);
  // `part` is 'all', or 'short' or 'long' for the two sides of the line halfway between the ways.
  function section(z, part) {
    const key = eye.level + '/' + z + part;
    if (!sections.has(key)) {
      const x = passX(z, part === 'short'),
        middle = (passX(z, true) + passX(z)) / 2;
      const wall = (side) => {
        const between = part === (side < 0 ? 'long' : 'short');
        if (between && bed(middle, z) < eye.defence.ceiling) return middle;
        let a = x,
          b = between ? middle : x + side * 64;
        for (let j = 0; j < 7; j++) {
          const m = (a + b) * 0.5;
          if (bed(m, z) < eye.defence.ceiling) a = m;
          else b = m;
        }
        return a;
      };
      sections.set(key, [wall(-1), wall(1)]);
    }
    return sections.get(key);
  }
  function ceilingGrid(visible) {
    const { exit: exitGate, ceiling } = eye.defence,
      alert = clamp((eye.y - ceiling + 4) / 4);
    const plane = (x, z) => cam(x, ceiling, z);
    c.save();
    const origin = Math.floor(eye.z / 8) * 8;
    for (let z = origin - 64; z <= Math.min(origin + 64, exitGate.z); z += 8) {
      const end = Math.min(z + 8, exitGate.z);
      if (z === end) continue;
      if (inFork(z) || inFork(end)) {
        cell(z, end, 'short');
        cell(z, end, 'long');
      } else cell(z, end, 'all');
    }
    function cell(z, end, part) {
      const [a, b] = section(z, part),
        [A, B] = section(end, part);
      const l = plane(a, z),
        r = plane(b, z),
        L = plane(A, end),
        R = plane(B, end);
      if (Math.max(l[2], r[2], L[2], R[2]) < near) return;
      const distance = Math.abs(z + 4 - eye.z);
      if (distance > 21 && !visible(passX(z, part === 'short'), z, ceiling)) return;
      // A travelling band of light passes along the otherwise stationary grid.
      const pulse = Math.pow(0.5 + 0.5 * cos(((z + eye.time * 9 - 24) * tau) / 64), 10);
      const fade = clamp((63 - distance) / 35) * (0.69 + alert * 0.31);
      c.globalAlpha = fade;
      face([l, r, R, L], alert > 0.6 ? '#ff382327' : '#ff623c0f');
      const major = z % 24 === 0;
      line(l, r, '#ff7956', 1.45 + alert * 0.6);
      c.beginPath();
      for (let x = Math.ceil((a - 3) / 6) * 6 + 3; x < b; x += 6) {
        segment(plane(x, z), plane(clamp(x, A, B), end));
      }
      stroke('#ff8766', 2.1 + alert * 0.5);
      if (major || pulse > 0.02) {
        c.globalAlpha = fade * (0.58 + pulse * 0.41);
        line(l, r, '#ff553745', 7);
        line(l, r, '#ffb48b', 1.8);
      }
      c.globalAlpha = fade;
      line(l, L, '#ff7049', 2.4);
      line(r, R, '#ff7049', 2.4);
      c.beginPath();
      for (let x = Math.ceil((a - 3) / 6) * 6 + 3; x < b; x += 6) {
        const p = plane(x, z);
        if (p[2] < 1) continue;
        segment(plane(x - 0.17, z), plane(x + 0.17, z));
        segment(plane(x, z - 0.32), plane(x, z + 0.32));
        if (major && distance < 50) glow(p, clamp((f * 0.36) / p[2], 3, 23), red);
      }
      stroke('#ffdfb6', 2.7);
    }
    c.restore();
  }
  // A green light runs along the side of each obstacle that borders the free way.
  function openingLights(visible) {
    c.save();
    for (const { z, edge } of obstacles[eye.level - 1]) {
      const ahead = z - eye.z;
      if (ahead < -8 || ahead > 96) continue;
      c.globalAlpha = clamp((96 - ahead) / 30);
      for (let i = 1; i < edge.length; i++) {
        const [a, b] = [edge[i - 1], edge[i]],
          // A point just outside the edge, so that its own obstacle does not hide it.
          [x, y, south] = a.map((v, axis) => (v + b[axis]) / 2);
        if (!visible(x, south - 0.3, y)) continue;
        const [from, to] = [cam(...a), cam(...b)],
          k = clamp(f / Math.max(from[2], to[2], 1), 1, 80);
        line(from, to, '#72ffbd55', clamp(k * 0.5, 2, 14));
        line(from, to, mint, clamp(k * 0.16, 1.2, 6));
      }
    }
    c.restore();
  }
  function valleyRun() {
    const { exit: exitGate, markers, rail: lane } = passes[eye.level - 1];
    // Paint the route onto the actual slopes. A rise hides lamps behind it.
    const ground = (x, z, h) => cam(x, bed(x, z) + h, z);
    function visible(x, z, y = bed(x, z) + 0.22) {
      const dx = x - eye.x,
        dz = z - eye.z,
        dy = y - eye.y;
      const n = Math.ceil(Math.hypot(dx, dz) / 3);
      for (let i = 1; i < n; i++) {
        const t = i / n;
        if (bed(eye.x + t * dx, eye.z + t * dz) > eye.y + t * dy) return false;
      }
      return !rockBetween(eye.level, [eye.x, eye.y, eye.z], [x, y, z]);
    }
    for (
      let z = Math.max(8, Math.floor((eye.z - 96) / 8) * 8);
      z < Math.min(exitGate.z, eye.z + 96);
      z += 8
    ) {
      lamps(z, false);
      if (inFork(z)) lamps(z, true);
    }
    function lamps(z, short) {
      const x = passX(z, short),
        p = ground(x, z, 0.18);
      if (p[2] < 0.3 || p[2] > 158) return;
      const k = clamp(f / p[2], 1, 80);
      for (const side of [-1, 1]) {
        const u = side * lane;
        if (!visible(x + u, z)) continue;
        const rail = (v, h) => ground(passX(v, short) + u, v, h);
        for (let v = z; v < z + 8; v += 2)
          line(rail(v, 0.07), rail(v + 2, 0.07), '#91d8c99e', clamp(k * 0.08, 1, 3));
        line(rail(z, 0.19), rail(z + 2, 0.19), mint, clamp(k * 0.23, 1.6, 10));
        glow(rail(z, 0.19), k * 1.72, mint, 0.53);
      }
      if (z % 16 === 0 && visible(x, z)) {
        for (const side of [-1, 1]) {
          const a = ground(passX(z - 1.6, short) + side * Math.min(lane * 0.5, 2.4), z - 1.6, 0.16),
            b = ground(x, z, 0.16);
          line(a, b, '#a1ffd7f0', clamp(k * 0.31, 1, 11));
        }
      }
    }
    ceilingGrid(visible);
    openingLights(visible);
    // Twin luminous chevrons sit on the outside of each bend, visible
    // above the rising floor even when the next stretch is around a cliff.
    for (const { z, turn } of markers) {
      const x = passX(z) - turn * (lane + 0.6),
        y = 12.6,
        p = cam(x, y, z);
      if (p[2] < 4 || p[2] > 51 || !visible(x, z, y)) continue;
      const k = clamp((f / p[2]) * 0.17, 1.8, 7);
      c.save();
      c.globalAlpha = clamp((p[2] - 4) / 10) * clamp((51 - p[2]) / 14);
      for (const shift of [0, 1.7]) {
        const tail = x + turn * shift,
          tip = cam(tail + turn * 1.03, y, z);
        for (const side of [-1, 1]) {
          const a = cam(tail, y + side * 1.15, z);
          line(a, tip, '#041720', k * 2.65);
          line(a, tip, '#72ffbd55', k * 2);
          line(a, tip, '#aeffcf', k);
        }
        glow(tip, k * 5, mint, 0.8);
      }
      c.restore();
    }
    if (Math.abs(exitGate.z - eye.z) < 86 && visible(exitGate.x, exitGate.z, exitGate.y))
      windowGate(exitGate, true, true);
  }
  // The tracer runs from a battery toward the camera during the last part of
  // the lock countdown. Crossing back to safety cancels a pending shot.
  function incoming() {
    const d = eye.defence,
      since = eye.time - d.lastHit;
    const flying = d.exposed && d.countdown <= shotLead;
    if (!flying && since > 0.36) return;
    const hit = !flying,
      side = (d.hits - (hit ? 1 : 0)) % 2 ? 1 : -1;
    const startX = mid + side * w * 0.47,
      startY = h * 0.29;
    const x = mid + side * w * 0.14,
      y = cy + h * 0.055;
    const t = hit ? 1 : 1 - d.countdown / shotLead;
    c.save();
    c.globalAlpha = hit ? clamp(1 - since / 0.36) : 1;
    const pos = (n) => [startX + (x - startX) * n, startY + (y - startY) * n];
    if (!hit) {
      const [a, b] = pos(Math.max(0, t - 0.65)),
        [u, v] = pos(t);
      c.beginPath();
      c.moveTo(a, b);
      c.lineTo(u, v);
      stroke('#ff421e55', 9);
      stroke('#ff5732', 3.5);
      stroke('#fff5b4', 1.4);
      c.drawImage(halos[red], u - 28, v - 28, 56, 56);
    } else {
      vectorBurst(c, x, y, {
        size: Math.min(w, h) * 0.23,
        phase: since / 0.36,
        angle: side * 0.4,
      });
    }
    c.restore();
  }
  function routeWindows() {
    const { next, gates: approachGates } = eye.defence;
    // Show where the turn goes before the current gate fills the screen.
    for (let j = next; j < Math.min(next + 2, approachGates.length - 1); j++) {
      const a = approachGates[j],
        b = approachGates[j + 1];
      for (let n = 1; n < 12; n++) {
        const t = n / 12,
          p = cam(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t, a.z + (b.z - a.z) * t);
        if (p[2] < 3) continue;
        const [x, y] = scale(p),
          r = clamp((f * 0.25) / p[2], theme === 'carrier' ? 2.4 : 1.75, 4);
        disk(c, x, y, r + 1.1, '#0c243acc');
        disk(c, x, y, r, j === next ? '#b8ffe6' : '#76b2c4');
      }
    }
    for (let i = Math.min(approachGates.length - 1, next + 2); i >= next; i--)
      windowGate(approachGates[i], i === next);
  }
  function convoyHud() {
    routeWindows();
    const { run, next, aim, closing } = boardingCue(eye);
    if (locator(aim) || next !== -1) return;
    const p = cam(aim.x, aim.y, aim.z),
      [x, y] = scale(p);
    c.save();
    c.translate(x, y);
    const r = clamp((f * 2.1) / p[2], 12, 30);
    c.beginPath();
    for (let i = 0; i < 4; i++) {
      c.moveTo(-r, -0.48 * r);
      c.lineTo(-r, -r);
      c.lineTo(-0.48 * r, -r);
      c.rotate(Math.PI / 2);
    }
    stroke('#071119', 5);
    stroke(closing >= run.ram ? '#a1ffcb' : '#ffc05c', 2.5);
    c.restore();
  }
  function convoy(playing) {
    const run = runs[eye.level - 1];
    // Keep the opened hull in view once the boarding pod is latched.
    if (eye.complete) {
      const target = wayfarer(eye.time, eye.level);
      eye = { ...eye, x: target.x, y: target.y, z: eye.z - 22 };
    }
    // Let distant traffic fade into the star field. The next crossing
    // reaches full contrast well before the pilot enters its collision area.
    c.save();
    c.globalAlpha = clamp((340 - Math.abs(run.end - eye.z)) / 150);
    if (c.globalAlpha > 0) mission('carrier', playing);
    c.restore();
    // Hulls are much longer than their separation along the route. Sort
    // by depth rather than distance to a bow that may be far off screen.
    const distanceTo = (b) =>
      b.type === 'passage' ? Math.max(b.z0 - eye.z, eye.z - b.z1, 0) : Math.abs(b.z - eye.z);
    // The two ships of a crossing have the same depth. The gap between them is along their course.
    const gapTo = ({ type, vx, bounds }) => {
      if (type !== 'escort') return 0;
      return vx
        ? Math.max(bounds.x0 - eye.x, eye.x - bounds.x1)
        : Math.max(bounds.base - eye.y, eye.y - bounds.height);
    };
    const visible = run.objects
      .map((b) => (b.type === 'escort' ? crossingShip(b) : b))
      .filter((b) => {
        if (b.type === 'cargo') return cam(b.x, b.y, b.z)[2] > -12;
        return boundsVisible(b.bounds ?? shipOrders.get(b.solids));
      });
    visible.sort((a, b) => distanceTo(b) - distanceTo(a) || gapTo(b) - gapTo(a));
    for (const b of visible) {
      const alpha = clamp((265 - distanceTo(b)) / 130);
      if (!alpha) continue;
      c.save();
      c.globalAlpha = alpha;
      if (b.type === 'passage') passage(b);
      else if (b.type === 'escort') escort(b);
      else mission('carrier', playing, b);
      c.restore();
    }
  }
  function crossingShip(b) {
    const ship = escortAt(b, eye.time),
      { x0, x1, base, height, z1 } = shipOrders.get(b.solids),
      stern = ship.x + ship.side * z1;
    ship.bounds = {
      x0: Math.min(ship.x, stern),
      x1: Math.max(ship.x, stern),
      base: ship.y + base,
      height: ship.y + height,
      z0: ship.z + x0,
      z1: ship.z + x1,
    };
    return ship;
  }
  function escort(ship) {
    shipParts(ship.solids, aboard(ship, eye), (x, y, z) =>
      cam(ship.x + ship.side * z, ship.y + y, ship.z + x),
    );
  }
  // `from` is the eye and `at` is the camera, in the frame of the ship.
  function shipParts(solids, from, at) {
    farToNear(
      shipOrders.get(solids),
      from,
      () => true,
      (part) => shipPart(part, from, at),
    );
  }
  function passage(p) {
    // The way out of the wreck is lit, so it shows from the other end.
    const exit = p.kind === 'wreck' && cam(p.x, p.y, p.z1);
    if (exit) glow(exit, clamp((f * 14) / exit[2], 4, 0.5 * w), mint);
    farToNear(shipOrders.get(p.solids), eye, boundsVisible, shipPart);
    if (exit && eye.z < p.z1) {
      const [floor, left, right, roof] = p.solids;
      const corner = (x, y) => cam(x, y, p.z1);
      face(
        [
          corner(left.x1, floor.height),
          corner(right.x0, floor.height),
          corner(right.x0, roof.base),
          corner(left.x1, roof.base),
        ],
        null,
        mint,
        2.4,
      );
    }
  }
  // Draws the sides of a box that face the eye, with lights and ribs that show the speed.
  function shipPart({ x0, x1, base, height, z0, z1, kind }, from = eye, at = cam) {
    const [side, front, top, edge, light] = shipStyles[kind],
      away = Math.max(z0 - from.z, from.z - z1, x0 - from.x, from.x - x1, 0),
      lw = clamp((f * 0.2) / (away + 1), 0.7, 1.6);
    const ribs = (start, end) => {
      if (away > 90) return;
      c.beginPath();
      for (let z = Math.ceil(z0 / 6) * 6; z < z1; z += 6) segment(start(z), end(z));
      stroke(edge + '70', lw);
    };
    const exhaust = () => {
      const p = at((x0 + x1) / 2, (base + height) / 2, z1);
      if (kind === 'engine') glow(p, clamp((f * 18) / p[2], 4, w), blue);
    };
    // From ahead, the engine hides the middle of its exhaust.
    if (from.z <= z1) exhaust();
    for (const z of [z0, z1])
      if (z === z0 ? from.z < z0 : from.z > z1)
        face(
          [at(x0, base, z), at(x1, base, z), at(x1, height, z), at(x0, height, z)],
          front,
          edge,
          lw,
        );
    if (from.z > z1) exhaust();
    for (const x of [x0, x1]) {
      if (x === x0 ? from.x >= x0 : from.x <= x1) continue;
      face(
        [at(x, base, z0), at(x, base, z1), at(x, height, z1), at(x, height, z0)],
        side,
        edge,
        lw,
      );
      ribs(
        (z) => at(x, base, z),
        (z) => at(x, height, z),
      );
      for (const t of kind === 'engine' || kind === 'tower' ? [0.25, 0.5, 0.75] : [0.5]) {
        const y = base + t * (height - base);
        line(at(x, y, z0), at(x, y, z1), light, 1.6 * lw);
      }
    }
    for (const y of [base, height]) {
      if (y === base ? from.y >= base : from.y <= height) continue;
      face([at(x0, y, z0), at(x1, y, z0), at(x1, y, z1), at(x0, y, z1)], top, edge, lw);
      ribs(
        (z) => at(x0, y, z),
        (z) => at(x1, y, z),
      );
    }
  }
  function diamond(p, r, color, width) {
    const point = cam(p.x, p.y, p.z);
    if (point[2] <= 0.5) return;
    const [x, y] = scale(point);
    c.beginPath();
    c.moveTo(x - r, y);
    c.lineTo(x, y - r);
    c.lineTo(x + r, y);
    c.lineTo(x, y + r);
    c.closePath();
    stroke('#00122eaa', 4);
    stroke(color, width);
  }
  function approachHud() {
    const a = approach(eye),
      p = eye.mission.waypoint?.(eye) ?? a.p,
      unit = clamp(f / Math.max(1, a.dist), 0.8, 36);
    if (eye.rescue) {
      // The player can also choose a patient who is not the nearest one.
      c.save();
      c.globalAlpha = 0.6;
      for (const other of patientMarkers(eye.rescue, eye.level))
        if ((other.x !== p.x || other.z !== p.z) && !locator(other)) diamond(other, 9, amber, 2.3);
      c.restore();
    }
    // Inside the circle, the arrow has no useful direction. The radar shows the center.
    const offscreen = !a.inside && locator(p);
    if (a.dist > 9 && !(offscreen && eye.mission.waypoint)) {
      const r = clamp(unit * 0.84, 9, 24);
      if (eye.rescue) diamond(p, r, eye.rescue.aboard ? mint : amber, 2.3);
      else
        diamond(
          p,
          r,
          eye.mission.waypoint ? '#84eaff' : '#e8ffff',
          eye.mission.waypoint ? 2.3 : 1.2,
        );
    }
    if (a.ground && a.offset < 40) radar(a);
  }
  function descentHud() {
    const a = approach(eye),
      approachGates = eye.defence.gates;
    if (eye.defence.next < approachGates.length) {
      locator(approachGates[eye.defence.next]);
    } else if (eye.y < 68) {
      if (a.offset < 48) radar(a);
      else locator(a.p);
    }
  }
  function radar(a) {
    const radius = clamp(h * 0.079, 26, 52),
      x = mid,
      y =
        theme === 'descent'
          ? wide
            ? Math.max(h * 0.248, 61 + radius)
            : h * 0.263
          : wide
            ? Math.max(h * 0.22, 54 + radius)
            : h * 0.239;
    const facing = Math.atan2(eye.fwd[0], eye.fwd[2]),
      span = theme === 'descent' ? 25 : 18;
    const r = Math.min(1, a.offset / span) * radius * 0.84;
    const theta = Math.atan2(a.dx, a.dz) - facing;
    c.save();
    c.translate(x, y);
    disk(c, 0, 0, radius, '#041724de');
    stroke('#78aec4', 1);
    c.beginPath();
    c.moveTo(-radius, 0);
    c.lineTo(radius, 0);
    c.moveTo(0, -radius);
    c.lineTo(0, radius);
    stroke('#79a5c078', 1);
    let X = r * sin(theta),
      Y = -r * cos(theta);
    disk(c, X, Y, (a.padRadius / span) * radius * 0.84, a.ready ? '#66ffb638' : '#ffad353e');
    stroke(a.ready ? '#93ffbf' : '#ffcd84', 1.7);
    if (a.progress) {
      c.beginPath();
      c.arc(0, 0, radius, -pi / 2, -pi / 2 + a.progress * tau);
      stroke(mint, 4);
    }
    path([
      [0, -6],
      [-4, 5],
      [0, 3],
      [4, 5],
    ]);
    c.fillStyle = '#93ffbf';
    c.fill();
    c.restore();
  }
  function locator(a) {
    const p = cam(a.x, a.y, a.z);
    let [x, y] = scale(p);
    if (p[2] > 0.1 && x > w * 0.05 && x < w * 0.95 && y > h * 0.1 && y < h * 0.9) return false;
    let angle = Math.atan2(-p[1], p[0] || 0.00001);
    const dx = cos(angle),
      dy = sin(angle),
      // On a phone on its side, the sticks would cover an arrow at the edge.
      across = w * (eye.rescue && wide && h < 500 ? 0.2 : 0.4),
      r = Math.min(across / Math.abs(dx), (h * 0.28) / Math.abs(dy));
    c.save();
    c.translate(mid + r * dx, cy + r * dy);
    c.rotate(angle);
    c.shadowBlur = 5;
    c.shadowColor = '#012641';
    path([
      [10, 0],
      [-7, -8],
      [-4, 0],
      [-7, 8],
    ]);
    c.fillStyle =
      theme === 'courier' || (eye.rescue && !eye.rescue.aboard)
        ? amber
        : eye.mission.waypoint
          ? '#84eaff'
          : '#99ffc8';
    c.fill();
    c.restore();
    return true;
  }
  function tower(b, d) {
    const { x0, x1, z0, z1, height: H, id } = b;
    const near = d < 83,
      far = d > (quality === 'eco' ? 100 : 145);
    const edge = far ? '#4b7f91' : near ? '#619ba6' : '#406b85';
    const urban = eye.mission.streets;
    const light = urban
      ? ['#89ebca', '#78c4e6', '#83d5d9', '#6cafef'][id % 4]
      : id % 3 === 0
        ? '#84efd1'
        : '#71cadc';
    function wall(ax, az, bx, bz, side) {
      const at = (u, y) => cam(ax + (bx - ax) * u, y, az + (bz - az) * u);
      const fill = far
        ? '#1e404e'
        : side
          ? near
            ? '#0c1e30'
            : '#122c40'
          : near
            ? '#102b3c'
            : '#17364b';
      if (!face([at(0, 0), at(1, 0), at(1, H), at(0, H)], fill, edge, 1)) return;
      if (far) return;
      if (urban && id % 4 === 0) {
        // A few vertical fins break up the horizontal window bands.
        c.beginPath();
        for (let i = 1; i < 8; i++) segment(at(i / 8, 2), at(i / 8, H));
        stroke('#396374', 1);
        for (let y = 4; y < H; y += 14) line(at(0.02, y), at(0.98, y), light, 1.4);
        line(at(0.875, 5), at(0.875, H - 2), light, 2.1);
        return;
      }
      // Recessed service shafts and intermittent bands of lit windows.
      const shaft = id % 2 ? 0.13 : 0.8;
      face(
        [at(shaft, 0), at(shaft + 0.07, 0), at(shaft + 0.07, H), at(shaft, H)],
        '#081625',
        '#31526b',
        0.85,
      );
      const start = id % 2 ? 0.28 : 0.08;
      c.beginPath();
      for (let j = 0; j * 3.4 + 5 < H; j++) {
        if ((j + id) % 7 === 2) continue;
        for (let k = 0; k < 4; k++) {
          if ((j * 7 + id * 13 + k * 3) % 11 < 4) continue;
          const t = start + k * 0.16;
          segment(at(t, j * 3.4 + 5), at(t + 0.112, j * 3.4 + 5));
        }
      }
      stroke(
        near ? (side ? '#558fa3' : '#69bbbe') : '#488392',
        clamp((f * 0.16) / (d + 1), 0.85, 3),
      );
      line(at(0, H - 1.6), at(1, H - 1.6), light, 1.35);
      if (!near) return;
      line(at(0, 2.4), at(1, 2.4), '#39617c', 1);
      line(at(shaft, 4), at(shaft, Math.min(H - 3, 17 + (id % 12))), light, 2);
      for (const u of [0.04, 0.87]) line(at(u, 1.1), at(u + 0.09, 1.1), light, 2.3);
    }
    if (eye.x < x0) wall(x0, z1, x0, z0, true);
    if (eye.x > x1) wall(x1, z0, x1, z1, true);
    if (eye.z < z0) wall(x0, z0, x1, z0, false);
    if (eye.z > z1) wall(x1, z1, x0, z1, false);
    if (eye.y > H)
      face([cam(x0, H, z0), cam(x1, H, z0), cam(x1, H, z1), cam(x0, H, z1)], '#163147', edge, 1);
    if (!far) {
      if ((urban || b.kind === 'roof') && eye.y > H && d < 105) {
        const a = x0 + 1.5,
          b = x1 - 1.5,
          g = z0 + 1.5,
          k = z1 - 1.5;
        face([cam(a, H, g), cam(b, H, g), cam(b, H, k), cam(a, H, k)], null, light, 1.25);
        line(cam(a, H, g), cam(b, H, k), '#48677a', 1);
        line(cam(a, H, k), cam(b, H, g), '#48677a', 1);
      }
      const p = cam(x0, H, z0);
      if (p[2] > 0.1) {
        glow(p, 8, red);
        disk(c, ...scale(p), 1.25, '#ff8366');
      }
    }
  }
  // Elevated freeway, rail, skywalk and pier boxes. Only draw faces facing
  // the pilot, including the soffit when flying below a span.
  function crossing(b, d) {
    const { x0, x1, z0, z1, base: L, height: H, kind } = b;
    const pier = kind === 'pier',
      walk = kind === 'walk',
      rail = kind === 'rail';
    const rim = walk ? '#89eed9' : rail ? '#89caff' : '#98d4dc';
    const longX = x1 - x0 > z1 - z0;
    const far = d > 135;
    function side(ax, az, bx, bz) {
      const at = (u, h) => cam(ax + (bx - ax) * u, h, az + (bz - az) * u);
      if (
        !face(
          [at(0, L), at(1, L), at(1, H), at(0, H)],
          far ? '#1e404e' : pier ? '#122638' : '#0a1a2c',
          far ? '#416d81' : rim,
          1.2,
        )
      )
        return;
      if (far) return;
      if (pier) {
        line(at(0.22, 0.2), at(0.22, H - 0.3), '#66a7be', 1.3);
        for (const y of [1.4, H - 4.8]) {
          for (let j = 0; j < 3; j++) {
            const h = y + j * 0.84;
            face([at(0, h), at(1, h + 0.7), at(1, h + 1.1), at(0, h + 0.4)], '#ffb85b');
          }
        }
        return;
      }
      if ((ax !== bx) !== longX) return;
      const count = walk ? Math.ceil(Math.abs(bx - ax + bz - az) / 2) : rail ? 12 : 8;
      const lo = L + 0.55,
        hi = H - 0.55;
      line(at(0, lo), at(1, lo), rim, 1.3);
      line(at(0, hi), at(1, hi), rim, 1.3);
      c.beginPath();
      for (let i = 0; i < count; i++) {
        const u = i / count,
          v = (i + 1) / count;
        if (walk || rail) segment(at(u + 0.01, lo + 0.4), at(v - 0.01, lo + 0.4));
        else segment(at(u, i % 2 ? hi : lo), at(v, i % 2 ? lo : hi));
      }
      stroke(walk ? '#75f6cb' : rail ? '#69bfff' : '#75acbf', walk ? 3 : 1.55);
      for (const u of [0.04, 0.48, 0.92]) {
        const light = at(u + 0.02, L + 0.18);
        glow(light, clamp((f * 0.86) / Math.max(1, light[2]), 4, 22), walk ? mint : amber);
        line(at(u, L + 0.18), at(u + 0.04, L + 0.18), walk ? mint : amber, 2.7);
      }
    }
    if (eye.x < x0) side(x0, z1, x0, z0);
    if (eye.x > x1) side(x1, z0, x1, z1);
    if (eye.z < z0) side(x0, z0, x1, z0);
    if (eye.z > z1) side(x1, z1, x0, z1);
    if (eye.y < L || eye.y > H) {
      const y = eye.y < L ? L : H;
      face([cam(x0, y, z0), cam(x1, y, z0), cam(x1, y, z1), cam(x0, y, z1)], '#0b2132', rim, 1.15);
      if (!pier && !far) {
        for (const t of [0.18, 0.82]) {
          const x = x0 + t * (x1 - x0),
            z = z0 + t * (z1 - z0);
          if (longX) line(cam(x0, y, z), cam(x1, y, z), '#4d899e', 1.7);
          else line(cam(x, y, z0), cam(x, y, z1), '#4d899e', 1.7);
        }
      }
    }
  }
  function streetLights(x, z) {
    c.beginPath();
    for (const side of [-1, 1]) {
      const k = side * 6.4;
      segment(cam(x + k, 0.02, z + 7), cam(x + k, 0.02, z + blockSize - 7));
      segment(cam(x + 7, 0.02, z + k), cam(x + blockSize - 7, 0.02, z + k));
    }
    stroke('#54929f', 1.15);
    c.beginPath();
    for (let i = 10; i < blockSize - 7; i += 6) {
      segment(cam(x, 0.03, z + i), cam(x, 0.03, z + i + 2.6));
      segment(cam(x + i, 0.03, z), cam(x + i + 2.6, 0.03, z));
    }
    stroke('#87d2c8', 1.7);
  }
  // The light ends above the tallest tower, so it also shows from the rooftops.
  const lightHeight = 230;
  function ring({ x, z, roof = 0, radius: rim }, color) {
    const d = Math.hypot(x - eye.x, eye.y - roof, z - eye.z),
      at = (r, i) => cam(x + r * cos((i * tau) / 48), roof + 0.04, z + r * sin((i * tau) / 48));
    const width = clamp((f * 0.12) / Math.max(1, d), 0.8, 4);
    face(
      Array.from({ length: 48 }, (_, i) => at(rim, i)),
      '#0e1e2bcc',
    );
    for (const r of [rim * 0.55, rim]) {
      c.beginPath();
      for (let i = 0; i < 48; i++) segment(at(r, i), at(r, i + 1));
      stroke(color + '40', width * 5);
      stroke(color, width * 1.6);
    }
  }
  function clinicPad() {
    const { clinic, radius } = rescues[eye.level - 1],
      { x, z } = clinic,
      bar = (w, d) =>
        face(
          [
            [-w, -d],
            [w, -d],
            [w, d],
            [-w, d],
          ].map(([u, v]) => cam(x + u, 0.05, z + v)),
          '#d8ffe9',
        );
    ring({ x, z, radius }, mint);
    bar(4.5, 1.5);
    bar(1.5, 4.5);
  }
  function rescueLight({ x, z, roof }, color) {
    const bottom = cam(x, roof, z),
      top = cam(x, lightHeight, z),
      width = clamp((f * 0.5) / Math.max(1, Math.hypot(x - eye.x, z - eye.z)), 1.2, 7);
    line(bottom, top, color + '30', width * 5);
    line(bottom, top, color, width);
    line(bottom, top, '#f4fff9', width * 0.35);
    glow(top, width * 9, color);
  }
  // The patient lies on a stretcher. The second person waves at the pilot.
  function patient({ x, z, roof }) {
    const m = 1 / eye.scale,
      at = (u, y, v) => cam(x + u * m, roof + y * m, z + v * m),
      d = Math.hypot(x - eye.x, eye.y - roof, z - eye.z);
    const width = clamp((f * 0.16 * m) / Math.max(1, d), 1, 9),
      wave = 0.35 * sin(eye.time * 6);
    const body = (points, color) => {
      c.beginPath();
      points.slice(1).forEach((p, i) => segment(at(...points[i]), at(...p)));
      stroke(color, width);
    };
    const head = (p) => {
      const h = at(...p);
      if (h[2] > near) disk(c, ...scale(h), clamp((f * 0.14 * m) / h[2], 1, 30), '#fff5cc');
    };
    line(at(-1.1, 0.3, 0), at(1.1, 0.3, 0), '#dfeaf2', width * 1.7);
    body(
      [
        [-1, 0.45, 0],
        [0.6, 0.45, 0],
      ],
      amber,
    );
    head([0.85, 0.5, 0]);
    body(
      [
        [-0.2, 0, 1],
        [0, 0.85, 1],
        [0.2, 0, 1],
      ],
      ice,
    );
    body(
      [
        [0, 0.85, 1],
        [0, 1.45, 1],
        [0.35 + wave, 2.05, 1],
      ],
      ice,
    );
    head([0, 1.65, 1]);
  }
  // A pilot above the roof sees the patient in front of the tower. A pilot below sees only the tower.
  function markerDepth({ x, z, roof }, visible) {
    const tower =
      roof &&
      visible.find(({ b }) => b?.height === roof && b.x0 < x && x < b.x1 && b.z0 < z && z < b.z1);
    if (tower) return tower.d + (eye.y > roof ? -0.01 : 0.01);
    return (x - eye.x) ** 2 + (z - eye.z) ** 2;
  }
  function cityPractice() {
    floor();
    const visible = [],
      patients = eye.rescue ? patientMarkers(eye.rescue, eye.level) : [],
      lights = eye.rescue?.aboard ? [rescueTarget(eye.rescue, eye.level)] : patients,
      lightColor = eye.rescue?.aboard ? mint : amber,
      range = eye.y > 110 ? 335 : 242;
    const places = [];
    const collect = ({ x, z, streets, place }) => {
      if (Math.abs(x + 36 - eye.x) < 146 && Math.abs(z + 36 - eye.z) < 146) streetLights(x, z);
      if (place) places.push(place);
      for (const b of place ? [...streets, place] : streets) {
        const dx = Math.max(b.x0 - eye.x, eye.x - b.x1, 0),
          dz = Math.max(b.z0 - eye.z, eye.z - b.z1, 0);
        const d = dx * dx + dz * dz;
        if (d > range * range) continue;
        const depth = cam(
          F[0] > 0 ? b.x1 : b.x0,
          F[1] > 0 ? b.height : b.base,
          F[2] > 0 ? b.z1 : b.z0,
        )[2];
        if (depth <= near) continue;
        const center = cam((b.x0 + b.x1) * 0.5, (b.base + b.height) * 0.5, (b.z0 + b.z1) * 0.5);
        const extent = (axis) =>
          (Math.abs(axis[0]) * (b.x1 - b.x0) +
            Math.abs(axis[1]) * (b.height - b.base) +
            Math.abs(axis[2]) * (b.z1 - b.z0)) *
          0.5;
        if (
          Math.abs(center[0]) - extent(R) > (mid * depth) / f ||
          center[1] - extent(U) > (cy * depth) / f ||
          -center[1] - extent(U) > ((h - cy) * depth) / f
        )
          continue;
        const dy = Math.max(b.base - eye.y, eye.y - b.height, 0);
        visible.push({ b, d: d + dy * dy });
      }
    };
    eye.mission.streets.nearbyBlocks(eye.x, eye.z, range, collect);
    for (const place of places) landmarkGround(place);
    if (eye.rescue) clinicPad();
    for (const place of patients) if (!place.roof) ring(place, amber);
    for (const light of lights) visible.push({ light, d: markerDepth(light, visible) });
    for (const { b, d, light } of visible.sort((a, b) => b.d - a.d)) {
      if (light) {
        if (light.roof) ring(light, amber);
        rescueLight(light, lightColor);
        if (!eye.rescue.aboard) patient(light);
      } else if (b.solids) landmarkParts(b);
      else if (b.kind === 'tower') tower(b, Math.sqrt(d));
      else crossing(b, Math.sqrt(d));
    }
    // A faint copy shows the way when buildings hide the light.
    c.save();
    c.globalAlpha = 0.3;
    for (const light of lights) rescueLight(light, lightColor);
    c.restore();
  }
  const inside = (polygon, x, z) => {
    let previous = polygon[polygon.length - 1];
    for (const point of polygon) {
      const cross =
        (point[0] - previous[0]) * (z - previous[1]) - (point[1] - previous[1]) * (x - previous[0]);
      if (cross < 0) return false;
      previous = point;
    }
    return true;
  };
  const onWater = (x, z) =>
    waters.some((polygon) => inside(polygon, x, z)) && !inside(island, x, z);
  const flat = (points, fill, line, lw) =>
    face(
      points.map(([x, z]) => cam(x, 0, z)),
      fill,
      line,
      lw,
    );
  function harborWater() {
    for (const polygon of waters) flat(polygon, '#071c30', '#74d8d2', 1.6);
    // Short wave marks show the speed and the height over the open water.
    const s = eye.y > 90 ? 24 : eye.y > 30 ? 12 : 6,
      n = quality === 'eco' ? 9 : 13,
      ox = Math.round(eye.x / s + (n - 3) * F[0]),
      oz = Math.round(eye.z / s + (n - 3) * F[2]);
    c.beginPath();
    for (let i = ox - n; i <= ox + n; i++)
      for (let j = oz - n; j <= oz + n; j++) {
        const x = (i + 0.4 * sin(i * 12.9 + j * 78.2)) * s,
          z = (j + 0.4 * sin(i * 39.3 + j * 11.1)) * s,
          half = s * (0.12 + 0.08 * sin(i * 7.1 + j * 3.7));
        if (onWater(x, z)) segment(cam(x - half, 0, z), cam(x + half, 0, z));
      }
    stroke('#4f93ab', 1.1);
    flat(island, '#0d2230', '#74d8d2', 1.6);
  }
  function harborRiver() {
    const bank = (i, side) => [river[i][0] + side * riverHalf, river[i][1]];
    for (let i = 1; i < river.length; i++)
      flat([bank(i - 1, -1), bank(i - 1, 1), bank(i, 1), bank(i, -1)], '#071c30');
    c.beginPath();
    for (let i = 1; i < river.length; i++)
      for (const side of [-1, 1]) {
        const [ax, az] = bank(i - 1, side),
          [bx, bz] = bank(i, side);
        segment(cam(ax, 0, az), cam(bx, 0, bz));
      }
    stroke('#74d8d2', 1.4);
  }
  function rocks({ tile }, d) {
    const haze = Math.min(hazeSteps - 1, Math.floor(d / hazeLength)),
      reach = quality === 'eco' ? 70 : 130,
      edge = rockEdges[haze],
      width = clamp(1 - d / 600, 0.35, 0.9),
      color = (light) => rockColors[Math.round(light * (rockLights - 1))][haze],
      facing = ({ vertices: [[x, y, z]], nx, nz }) =>
        eye.y - y + nx * (eye.x - x) + nz * (eye.z - z) > 0;
    const [first, second] = tile.faces;
    // A distant square needs one shape when both of its triangles face the pilot.
    if (d > (quality === 'eco' ? 170 : 330) && second && facing(first) && facing(second)) {
      const [a, q, b] = first.vertices;
      face(
        [a, q, second.vertices[0], b].map((v) => cam(v[0], v[1], v[2])),
        color((first.light + second.light) / 2),
        edge,
        width,
      );
      return;
    }
    const back = eye.x - tile.x + (eye.z - tile.z) < 0;
    for (const side of back && second ? [second, first] : tile.faces) {
      if (!facing(side)) continue;
      const { vertices, nx, nz, light } = side,
        [x, , z] = vertices[0];
      const projected = vertices.map((v) => cam(v[0], v[1], v[2]));
      if (!face(projected, color(light), edge, width) || d > reach) continue;
      c.globalAlpha = clamp((reach - d) / 40);
      if (nx * nx + nz * nz > 1.3) cliffLayers(vertices);
      const [a, b, q] = projected,
        t = 0.32 + (Math.abs(x * 73 + z * 97) % 77) / 230,
        blend = (v, u, k) => v.map((n, j) => n + (u[j] - n) * k);
      face([a, blend(b, q, t), blend(q, b, 0.16)], '#00091842');
      line(blend(a, b, t), blend(a, q, 0.66), '#accbd658', 0.75);
      c.globalAlpha = 1;
    }
  }
  function harborRoads() {
    for (const [x0, x1, z0, z1] of roads)
      flat(
        [
          [x0, z0],
          [x1, z0],
          [x1, z1],
          [x0, z1],
        ],
        '#0a1826',
        '#5b9fae',
        1.3,
      );
    c.beginPath();
    for (const [x0, x1, z0, z1] of roads) {
      const alongX = x1 - x0 > z1 - z0,
        [from, to] = alongX ? [x0, x1] : [z0, z1],
        middle = alongX ? eye.x : eye.z;
      const start = Math.max(from + 6, from + 6 + Math.ceil((middle - 260 - from) / 14) * 14);
      for (let a = start; a < Math.min(to, middle + 260); a += 14)
        for (const t of [0.25, 0.5, 0.75])
          if (alongX) {
            const z = z0 + t * (z1 - z0);
            segment(cam(a, 0, z), cam(a + 6, 0, z));
          } else {
            const x = x0 + t * (x1 - x0);
            segment(cam(x, 0, a), cam(x, 0, a + 6));
          }
    }
    stroke('#87d2c8', 1.5);
  }
  // Lamps stand on the ground, so they are never an invisible obstacle.
  function harborLamps() {
    const size = quality === 'eco' ? 2 : 1;
    for (const [index, [x, y, z, color]] of harborLights.entries()) {
      if (index % size) continue;
      const p = cam(x, y, z);
      if (p[2] < 1) continue;
      glow(p, clamp((f * 3) / p[2], 3, 34), color, 0.5);
    }
    // Four short dashes on the water make the mirror image of a light above it.
    for (const color of [amber, ice]) {
      c.beginPath();
      for (const [x, y, z, tint] of harborReflections) {
        if (tint !== color) continue;
        for (let i = 0; i < 4; i++) {
          const depth = y * (0.7 + 0.22 * i),
            t = eye.y / (eye.y + depth),
            half = 1.9 - 0.35 * i;
          if (!onWater(eye.x + (x - eye.x) * t, eye.z + (z - eye.z) * t)) continue;
          segment(
            cam(x - half * R[0], -depth, z - half * R[2]),
            cam(x + half * R[0], -depth, z + half * R[2]),
          );
        }
      }
      stroke(color + '8c', 1.7);
    }
  }
  const boundsVisible = (b) => {
    const dx = (b.x1 - b.x0) / 2,
      dy = (b.height - b.base) / 2,
      dz = (b.z1 - b.z0) / 2,
      x = b.x0 + dx - eye.x,
      y = b.base + dy - eye.y,
      z = b.z0 + dz - eye.z;
    const extent = (axis) =>
      Math.abs(axis[0]) * dx + Math.abs(axis[1]) * dy + Math.abs(axis[2]) * dz;
    const depth = x * F[0] + y * F[1] + z * F[2] + extent(F);
    if (depth < near) return false;
    if ((Math.abs(x * R[0] + y * R[1] + z * R[2]) - extent(R)) * f > mid * depth) return false;
    const up = x * U[0] + y * U[1] + z * U[2],
      half = extent(U);
    return (up - half) * f <= cy * depth && (-up - half) * f <= (h - cy) * depth;
  };
  // Lit windows. The coarse rows show from any distance. The rows between them
  // fade in, so no detail appears suddenly.
  function windows(at, L, H, id, d) {
    const row = 3.4,
      reach = quality === 'eco' ? 0.6 : 1;
    for (const [every, limit] of [
      [8, Infinity],
      [4, 520 * reach],
      [2, 330 * reach],
      [1, 130 * reach],
    ]) {
      const strength = limit === Infinity ? 1 : clamp((limit - d) / (limit * 0.3));
      if (!strength) return;
      const first = every === 8 ? 0 : every,
        next = every === 8 ? 8 : every * 2;
      c.beginPath();
      for (let j = first; L + 4 + j * row < H - 1; j += next)
        for (let k = 0; k < 4; k++) {
          if ((j * 7 + id * 13 + k * 3) % 11 < 3) continue;
          const u = 0.08 + k * 0.215,
            y = L + 4 + j * row;
          segment(at(u, y), at(u + 0.17, y));
        }
      c.globalAlpha = strength * (0.62 + 0.38 * clamp(1 - d / 500));
      stroke(
        ['#69bbbe', '#e0b877', '#78c4e6', '#83d5d9'][id % 4],
        clamp((f * 0.7) / (d + 1), 1, 3.4),
      );
      c.globalAlpha = 1;
    }
  }
  function harborWall(b, d, at, L, H, along, span) {
    const { kind, id } = b;
    if (kind === 'tower') return windows(at, L, H, id, d);
    const limit = quality === 'eco' ? 240 : 420;
    if (d > limit) return;
    c.globalAlpha = clamp((limit - d) / 120);
    if (kind === 'mast' || (kind === 'jib' && along)) {
      const upright = kind === 'mast',
        count = Math.round((upright ? H - L : span) / 4);
      c.beginPath();
      for (let i = 0; i < count; i++) {
        const from = i / count,
          to = (i + 1) / count,
          side = i % 2;
        if (upright) segment(at(side, L + from * (H - L)), at(1 - side, L + to * (H - L)));
        else segment(at(from, side ? H : L), at(to, side ? L : H));
      }
      stroke('#ffd94f', 1.2);
    } else if (kind === 'tunnel') {
      for (const y of [3, 10])
        line(at(0, y), at(1, y), along ? amber : '#5f98ab', clamp((f * 0.3) / (d + 1), 1, 5));
    } else if (kind === 'truss' && along) {
      const count = Math.max(1, Math.round(span / 6));
      c.beginPath();
      for (let i = 0; i < count; i++)
        segment(at(i / count, i % 2 ? H : L), at((i + 1) / count, i % 2 ? L : H));
      stroke('#75acbf', 1.3);
    } else if (kind === 'deck' && along) {
      line(at(0, L + 1), at(1, L + 1), amber, clamp((f * 0.3) / (d + 1), 1, 3));
    } else if (kind === 'rail' && along) {
      line(at(0, L + 1.4), at(1, L + 1.4), '#69bfff', clamp((f * 0.3) / (d + 1), 1, 2.6));
    } else if (kind === 'train' && along) {
      face([at(0.06, H - 3.2), at(0.94, H - 3.2), at(0.94, H - 1.4), at(0.06, H - 1.4)], '#ffe2a0');
      line(at(0, L + 1.2), at(1, L + 1.2), '#ff8a5c', 1.6);
    } else if (kind === 'pier' || kind === 'block') {
      for (const y of [1.4, H - 4.8])
        if (H - L > 14 && L === 0)
          face([at(0, y), at(1, y + 1), at(1, y + 2), at(0, y + 1)], '#ffb85b');
    } else if (kind === 'pylon') {
      line(at(0.5, L), at(0.5, H), '#d8f4ff', 1.6);
    } else if (kind === 'cargo' && d < 200) {
      c.beginPath();
      for (let y = L + 5; y < H; y += 5) segment(at(0, y), at(1, y));
      stroke('#07131f', 1.6);
    } else if (kind === 'house') {
      line(at(0.1, H - 3), at(0.9, H - 3), '#ffe2a0', 2);
    } else if (kind === 'hull') {
      line(at(0, 2.4), at(1, 2.4), '#e8674f', 1.6);
    }
    c.globalAlpha = 1;
  }
  // Draws one side of a box. A side at a cut continues in the next piece, so
  // `hidden` tells which edges get no line. The edges are in the order of the points.
  function panel(quad, fill, edge, lw, hidden) {
    if (!face(quad, fill, hidden ? fill : edge, lw)) return false;
    if (!hidden) return true;
    c.beginPath();
    for (let i = 0; i < 4; i++) if (!hidden[i]) segment(quad[i], quad[(i + 1) % 4]);
    stroke(edge, lw);
    return true;
  }
  function harborBox(b, d) {
    const { x0, x1, z0, z1, base: L, height: H, kind } = b;
    const styles = kind === 'cargo' ? cargoStyles[b.id % cargoStyles.length] : harborStyles[kind],
      { side, front, top, edge } = styles[Math.min(hazeSteps - 1, Math.floor(d / hazeLength))],
      longX = x1 - x0 > z1 - z0,
      lw = clamp((f * 0.2) / (d + 1), 0.6, 1.3);
    const upright = rot(0, 1, 0);
    const wall = (ax, az, bx, bz, fill, along, start, end) => {
      const [ox, oy, oz] = cam(ax, 0, az),
        [ex, ey, ez] = rot(bx - ax, 0, bz - az);
      const at = (u, y) => [
        ox + ex * u + upright[0] * y,
        oy + ey * u + upright[1] * y,
        oz + ez * u + upright[2] * y,
      ];
      const quad = [at(0, L), at(1, L), at(1, H), at(0, H)];
      const hidden = b.cut && [b.cut.base, b.cut[end], b.cut.height, b.cut[start]];
      if (!panel(quad, fill, edge, lw, hidden)) return;
      harborWall(b, d, at, L, H, along, Math.abs(bx - ax + bz - az));
    };
    if (eye.x < x0 && !b.cut?.x0) wall(x0, z1, x0, z0, side, !longX, 'z1', 'z0');
    if (eye.x > x1 && !b.cut?.x1) wall(x1, z0, x1, z1, side, !longX, 'z0', 'z1');
    if (eye.z < z0 && !b.cut?.z0) wall(x0, z0, x1, z0, front, longX, 'x0', 'x1');
    if (eye.z > z1 && !b.cut?.z1) wall(x1, z1, x0, z1, front, longX, 'x1', 'x0');
    const above = eye.y > H && !b.cut?.height;
    if (!above && !(eye.y < L && !b.cut?.base)) return;
    const y = above ? H : L;
    panel(
      [cam(x0, y, z0), cam(x1, y, z0), cam(x1, y, z1), cam(x0, y, z1)],
      top,
      edge,
      lw,
      b.cut && [b.cut.z0, b.cut.x1, b.cut.z1, b.cut.x0],
    );
    if (kind === 'tower' && above && d < 300 && !b.cut) {
      const m = 2;
      c.globalAlpha = clamp((300 - d) / 100);
      face(
        [
          cam(x0 + m, y, z0 + m),
          cam(x1 - m, y, z0 + m),
          cam(x1 - m, y, z1 - m),
          cam(x0 + m, y, z1 - m),
        ],
        null,
        '#83d5d9',
        1.2,
      );
      c.globalAlpha = 1;
    }
    if (d > 300 || (kind !== 'deck' && kind !== 'truss' && kind !== 'rail')) return;
    c.beginPath();
    for (const t of kind === 'rail' ? [0.25, 0.75] : above ? [0.03, 0.5, 0.97] : [0.03, 0.97])
      if (longX) segment(cam(x0, y, z0 + t * (z1 - z0)), cam(x1, y, z0 + t * (z1 - z0)));
      else segment(cam(x0 + t * (x1 - x0), y, z0), cam(x0 + t * (x1 - x0), y, z1));
    c.globalAlpha = clamp((300 - d) / 100);
    stroke(kind === 'rail' ? '#a9dcff' : '#6fb4c4', 1.5);
    c.globalAlpha = 1;
  }
  // Lamps along the edges of a bridge. From below, the deck hides the far edge.
  // They follow the world position, so a cut does not move them.
  function deckLamps({ x0, x1, z0, z1, height, kind }) {
    const color = kind === 'deck' ? amber : mint,
      limit = quality === 'eco' ? 260 : 900;
    for (let x = Math.ceil(x0 / 24) * 24; x < x1; x += 24)
      for (const z of [z0, z1]) {
        if (eye.y < height && (z === z0 ? eye.z > z0 : eye.z < z1)) continue;
        const p = cam(x, height, z);
        if (p[2] < 0.5 || p[2] > limit) continue;
        c.globalAlpha = clamp((limit - p[2]) / 100);
        glow(p, clamp((f * 1.8) / p[2], 2.2, 26), color);
      }
    c.globalAlpha = 1;
  }
  const boxDistance = (b) =>
    Math.hypot(
      Math.max(b.x0 - eye.x, eye.x - b.x1, 0),
      Math.max(b.base - eye.y, eye.y - b.height, 0),
      Math.max(b.z0 - eye.z, eye.z - b.z1, 0),
    );
  const plot = (x0, x1, z0, z1, fill, edge, lw = 1) =>
    flat(
      [
        [x0, z0],
        [x1, z0],
        [x1, z1],
        [x0, z1],
      ],
      fill,
      edge,
      lw,
    );
  function landmarkGround({ kind, x0, x1, z0, z1 }) {
    const x = (x0 + x1) / 2,
      z = (z0 + z1) / 2;
    if (kind === 'park') {
      plot(x0, x1, z0, z1, '#0d3324', '#63d792', 1.4);
      plot(x0, x1, z - 1.5, z + 1.5, '#4d5f5c');
      plot(x - 1.5, x + 1.5, z0, z1, '#4d5f5c');
      for (let t = 0.06; t < 1; t += 0.11) {
        const a = cam(x0 + t * (x1 - x0), 0.1, z + 2),
          b = cam(x + 2, 0.1, z0 + t * (z1 - z0));
        for (const p of [a, b]) glow(p, clamp((f * 1.2) / p[2], 2, 24), mint, 0.5);
      }
    } else if (kind === 'site') plot(x0, x1, z0, z1, '#2b2620', '#ffd94f', 1.8);
    else {
      plot(x0 - 6, x1 + 6, z - 8.6, z + 8.6, '#0a1826', amber, 1.6);
      c.beginPath();
      for (let a = x0 - 4; a < x1 + 4; a += 7) segment(cam(a, 0, z), cam(a + 3.5, 0, z));
      stroke('#ffe2a0', 1.8);
    }
  }
  const lampWidth = (d) => clamp((f * 0.5) / (d + 1), 1.5, 6);
  function landmarkParts(place) {
    // The floor and the ceiling around a pilot hide most other floors.
    const screens =
      boxDistance(place) === 0
        ? place.solids.filter((b) => b.kind === 'slab' && Math.abs(b.base - eye.y) < 13)
        : [];
    const visible = (node) =>
      boundsVisible(node) && !screens.some((slab) => hides(slab, eye, node));
    farToNear(landmarkOrder(place), eye, visible, (b) => {
      harborBox(b, boxDistance(b));
      if (b.kind === 'lid') tunnelLamps(b, boxDistance(b));
      if (b.kind === 'slab') slabLines(b, boxDistance(b));
      if (b.kind === 'jib' && !b.cut) warningLight(b.x0, b.height, b.z0, red, boxDistance(b));
    });
    if (place.kind === 'tunnel') entrance(place);
  }
  function tunnelLamps({ x0, x1, z0, z1, base }, d) {
    if (eye.y > base) return;
    const z = (z0 + z1) / 2;
    for (let x = x0 + 4; x < x1; x += 7)
      line(cam(x, base, z - 5), cam(x, base, z + 5), '#ffe2a0', lampWidth(d));
  }
  // Without these lines, a pilot inside cannot judge the distance to a floor or a ceiling.
  function slabLines({ x0, x1, z0, z1, base, height }, d) {
    if (d > 60 || (eye.y > base && eye.y < height)) return;
    const y = eye.y < base ? base : height;
    c.beginPath();
    for (let t = 1; t < 6; t++)
      segment(cam(x0, y, z0 + (t / 6) * (z1 - z0)), cam(x1, y, z0 + (t / 6) * (z1 - z0)));
    for (let t = 1; t < 6; t++)
      segment(cam(x0 + (t / 6) * (x1 - x0), y, z0), cam(x0 + (t / 6) * (x1 - x0), y, z1));
    c.globalAlpha = clamp((60 - d) / 30);
    stroke(eye.y < base ? '#b98a5a' : '#6f8794', 1.2);
    c.globalAlpha = 1;
  }
  // The lit frame of the entrance on the side of the pilot. It is in front of all parts.
  function entrance({ x0, x1, solids }) {
    if (eye.x >= x0 && eye.x <= x1) return;
    const [south, north, lid] = solids,
      x = eye.x < x0 ? x0 : x1,
      width = lampWidth(boxDistance(lid));
    const foot = cam(x, 0, south.z1),
      left = cam(x, lid.base, south.z1),
      right = cam(x, lid.base, north.z0);
    line(foot, left, amber, width);
    line(left, right, amber, width);
    line(right, cam(x, 0, north.z0), amber, width);
  }
  function harborCables({ cables }, d) {
    const r = cableRadius;
    // Two crossed strips show the true thickness of a near cable from all sides.
    if (d < 60)
      for (const [[ax, ay, az], [bx, by, bz]] of cables) {
        face(
          [cam(ax, ay - r, az), cam(bx, by - r, bz), cam(bx, by + r, bz), cam(ax, ay + r, az)],
          '#cfeaf2',
        );
        face(
          [cam(ax, ay, az - r), cam(bx, by, bz - r), cam(bx, by, bz + r), cam(ax, ay, az + r)],
          '#cfeaf2',
        );
      }
    c.beginPath();
    for (const [a, b] of cables) segment(cam(...a), cam(...b));
    c.globalAlpha = clamp(1.1 - d / 900, 0.4, 1);
    stroke('#cfeaf2', clamp((f * 2 * r) / (d + 40), 0.8, 3));
    c.globalAlpha = 1;
  }
  function harbor() {
    floor();
    harborWater();
    harborRiver();
    harborRoads();
    harborLamps();
    const screens = harborTowers.filter(
      (b) =>
        Math.max(b.x0 - eye.x, eye.x - b.x1, b.z0 - eye.z, eye.z - b.z1) < screenReach &&
        b.height > eye.y &&
        boundsVisible(b),
    );
    const visible = (node) =>
      boundsVisible(node) && !screens.some((tower) => hides(tower, eye, node));
    farToNear(harborScene(), eye, visible, (b) => {
      const d = boxDistance(b);
      if (b.tile) rocks(b, d);
      else if (b.cables) harborCables(b, d);
      else harborBox(b, d);
      if (b.kind === 'deck' || b.kind === 'truss') deckLamps(b);
      if (b.kind === 'pylon' && !b.cut?.height)
        warningLight((b.x0 + b.x1) / 2, b.height + 1, (b.z0 + b.z1) / 2, red, d);
      else if (b.kind === 'lamp') warningLight(-100, 61, 30, amber, d / 4);
      else if (b.kind === 'tower' && b.height > 100 && !b.cut)
        warningLight(b.x0, b.height, b.z0, red, d);
    });
  }
  function warningLight(x, y, z, color, d) {
    const p = cam(x, y, z);
    if (p[2] < 0.1) return;
    glow(p, clamp((f * 5) / (d + 1), 4, 40), color);
    disk(c, ...scale(p), clamp((f * 0.5) / (d + 1), 0.9, 3), color);
  }
  function courierHull(p) {
    const { x, y, z, heading, climb, bank, braking } = p;
    const at = (u, v, l) => {
      const r = u * cos(bank) + v * sin(bank),
        up = v * cos(bank) - u * sin(bank),
        ahead = l * cos(climb) - up * sin(climb);
      return cam(
        x + r * cos(heading) + ahead * sin(heading),
        y + up * cos(climb) + l * sin(climb),
        z + ahead * cos(heading) - r * sin(heading),
      );
    };
    for (const side of [-1, 1]) {
      const plate = (points, color) =>
        face(
          points.map(([u, v, l]) => at(side * u, v, l)),
          color,
          '#ffca73',
          1.45,
        );
      plate(
        [
          [0.28, 0.2, 2],
          [2.65, 0.48, -1.45],
          [1.16, -0.16, -1.05],
          [0.3, -0.24, -1.5],
        ],
        '#7a4627',
      );
      plate(
        [
          [1, 0.18, 0],
          [1.6, 1.04, -1.9],
          [1.12, 0.03, -1.56],
        ],
        '#3c3540',
      );
      plate(
        [
          [0, 0.47, 0.8],
          [0.44, 0.2, 2.3],
          [1.33, 0.16, -1.6],
          [0, 0.58, -1.35],
        ],
        '#514243',
      );
      plate(
        [
          [0, 0.58, -1.35],
          [1.33, 0.16, -1.6],
          [0.86, -0.51, -1.58],
          [0, -0.52, -1.62],
        ],
        '#221e2a',
      );
      const a = at(side * 0.44, -0.06, -1.7),
        b = at(side * 1.03, -0.06, -1.7);
      glow(a, clamp((f * 1.2) / Math.max(a[2], 1), 7, 55), braking ? red : amber, 0.73);
      line(a, b, braking ? '#ff3b30' : '#ff8b22', braking ? 8 : 5);
      line(a, b, '#fff6b8', 2.4);
    }
  }
  function city() {
    floor();
    const p = courierAt(eye.time, eye.level);
    // Sort by the closest point of each footprint, including the courier,
    // so nearer corners can briefly hide it as it banks down a side street.
    const visible = [{ d: Math.hypot(p.x - eye.x, p.y - eye.y, p.z - eye.z) }];
    for (const b of cityAt(eye.level).solids) {
      const dz = Math.max(b.z0 - eye.z, eye.z - b.z1, 0);
      if (dz > 220) continue;
      const dy = Math.max(b.base - eye.y, eye.y - b.height, 0);
      const d = Math.hypot(dz, dy, Math.max(b.x0 - eye.x, eye.x - b.x1, 0));
      if (d > 220 || !boundsVisible(b)) continue;
      visible.push({ b, d });
    }
    for (const { b, d } of visible.sort((a, b) => b.d - a.d)) {
      if (!b) courierHull(p);
      else if (b.kind === 'tower' || b.kind === 'roof') tower(b, d);
      else crossing(b, d);
    }
    // The short telemetry trail remains readable through a blind corner.
    if (eye.launchDelay) return;
    for (let i = 0; i < 10; i++) {
      const a = courierAt(eye.time - (3 + i * 1.9) / p.speed, eye.level);
      const b = courierAt(eye.time - (4 + i * 1.9) / p.speed, eye.level);
      const start = cam(a.x, a.y, a.z),
        end = cam(b.x, b.y, b.z);
      if (Math.hypot(a.x - eye.x, a.z - eye.z) < 4) continue;
      c.globalAlpha = 0.92 - 0.078 * i;
      for (const side of [-1, 1]) {
        const shift = rot(side * 0.74 * cos(a.heading), -0.15, -side * 0.74 * sin(a.heading));
        line(
          start.map((n, j) => n + shift[j]),
          end.map((n, j) => n + shift[j]),
          amber,
          2,
        );
      }
    }
    c.globalAlpha = 1;
  }
  function courierHud() {
    const p = courierAt(eye.time, eye.level);
    if (locator(p)) return;
    const a = cam(p.x, p.y, p.z),
      [x, y] = scale(a);
    const r = clamp((3.2 * f) / a[2], 16, Math.min(w, h) * 0.22),
      t = r * 0.56;
    c.beginPath();
    for (const i of [-1, 1])
      for (const j of [-1, 1]) {
        c.moveTo(x + i * (r - 8), y + j * t);
        c.lineTo(x + i * r, y + j * t);
        c.lineTo(x + i * r, y + j * (t - 7));
      }
    stroke('#21171c', 3.6);
    stroke(eye.lost ? '#ff785f' : '#ffd481', 1.8);
  }
  function draw(body, o, playing, impact) {
    const { landedView } = body.mission;
    const s = layoutState(landedView && body.complete ? landedView(body) : body);
    if (mode !== o.video || quality !== o.graphics) resize(o.video, o.graphics);
    c = screen;
    eye = s;
    function record() {
      if (impact) drawImpact(c, w, h, impact);
      video.record();
    }
    const tilt = cameraTilt(s, o) * rad;
    const t = sin(tilt),
      a = cos(tilt);
    R = s.right;
    U = s.up.map((v, i) => v * a - s.fwd[i] * t);
    F = s.fwd.map((v, i) => v * a + s.up[i] * t);
    f = (wide ? Math.min(w, h * 2.15) : Math.min(w * 1.31, h)) / (2 * Math.tan(o.view * rad * 0.5));
    c.lineJoin = 'round';
    c.lineCap = 'round';
    theme = o.course;
    dynamic = playing;
    background();
    if (eye.mission.streets) {
      cityPractice();
      record();
      return;
    }
    if (theme === 'harbor') {
      harbor();
      record();
      return;
    }
    if (theme === 'courier') {
      city();
      record();
      return;
    }
    if (theme === 'carrier') {
      convoy(playing);
      record();
      return;
    }
    const hills = theme === 'descent' && s.y >= 185 ? null : relief();
    if (theme === 'descent') {
      atmosphere(
        c,
        { s, w, h, f, mid, cy, R, U, F, rot, quality },
        () => {
          floor();
          hills(Math.max(0, approach(s).offset - 50));
          mission(theme, playing);
          hills();
        },
        hills,
      );
      if (impact) {
        record();
        return;
      }
      routeWindows();
      record();
      return;
    }
    if (theme === 'valley') {
      hills();
      if (!impact) valleyRun();
      record();
      return;
    }
    if (!eye.mission.waypoint) {
      floor();
      beacons();
    }
    if (theme === 'narrows') mountainScene(hills, playing);
    else if (hasObjective(o.course)) {
      hills(Math.max(0, approach(s).dist - 20));
      mission(o.course, playing);
      hills();
    } else hills();
    const gates = eye.mission.track;
    if (gates) {
      runway(guides[theme]);
      const d = (g) => (g.x - s.x) ** 2 + (g.z - s.z) ** 2 + (g.y - s.y) ** 2;
      for (let a of [...gates].sort((a, b) => d(b) - d(a))) gate(a, a.id === s.next);
    }
    record();
  }
  // Replaying the cached image keeps the receiver alive on the launch screen
  // without simulating another step or rebuilding terrain and weather.
  function present(time, o, state) {
    video.play(
      time,
      theme === 'descent' && eye.y >= weather.base && eye.y <= weather.top,
      state === 'crashed' || state === 'impact',
    );
    if (state === 'impact' || state === 'crashed') return;
    c = display;
    c.lineJoin = 'round';
    c.lineCap = 'round';
    if (eye.mission.track) locator(eye.mission.track[eye.next]);
    if (o.horizon === 'both') flightBars(c, { R, U, F, mid, cy, f, w, h });
    if (theme === 'courier') {
      if (state !== 'complete') courierHud();
      return;
    }
    if (theme === 'carrier') {
      if (state !== 'complete') convoyHud();
      if (state === 'flying') incoming();
      return;
    }
    if (eye.mission.waypoint && (state === 'ready' || state === 'paused')) approachHud();
    if (state === 'flying' && hasObjective(theme)) {
      if (eye.defence) incoming();
      if (theme === 'descent') descentHud();
      else if (theme === 'valley') {
        const z = Math.min(eye.z + 24, eye.defence.exit.z);
        locator({ x: passX(z, nearShortcut(eye.x, eye.z, eye.level)), y: 11, z });
      } else approachHud();
    }
  }
  return { draw, resize, present };
}
export function compass(canvas) {
  const c = canvas.getContext('2d');
  let w, h;
  function resize() {
    w = canvas.clientWidth;
    h = canvas.clientHeight;
    canvas.width = w * 2;
    canvas.height = h * 2;
    c.setTransform(2, 0, 0, 2, 0, 0);
  }
  function draw(s) {
    if (!w) return;
    const az = Math.atan2(s.fwd[0], s.fwd[2]) / rad;
    c.clearRect(0, 0, w, h);
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    for (let t = Math.floor(az / 5) - 11; t <= Math.ceil(az / 5) + 11; t++) {
      const v = (360 + t * 5) % 360,
        x = w / 2 + ((t * 5 - az) * w) / 100,
        major = v % 15 === 0;
      c.globalAlpha = clamp((0.51 - Math.abs(x / w - 0.5)) * 4);
      c.fillStyle = v % 90 === 0 ? '#96ffc2' : '#d5e6f1';
      c.fillRect(x - 0.65, h * 0.5, 1.3, major ? 9 : 4);
      if (major) {
        c.font = 'bold ' + (w > 240 ? 13 : 11) + 'px monospace';
        c.fillText(v % 90 === 0 ? 'NESW'[v / 90] : String(v).padStart(3, '0'), x, h * 0.24);
      }
    }
    c.globalAlpha = 1;
    c.fillStyle = '#96ffc2';
    c.beginPath();
    c.moveTo(w / 2, h - 9);
    c.lineTo(w / 2 - 5, h - 2);
    c.lineTo(w / 2 + 5, h - 2);
    c.fill();
  }
  resize();
  return { resize, draw };
}
