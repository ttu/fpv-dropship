import { boxFace, resolveContact } from './contact.mjs';
import { layoutPoint, radius } from './scale.mjs';
import { outsideArea } from './bounds.mjs';
// Convert simulated metres per second to km/h for the HUD and boarding checks.
export const speedScale = 3.6;
// Frigate station coordinates run aft from the bow. Plates are extruded
// along the same oblique axis in the renderer and in the collision test.
export const rake = 0.12;
const classes = [
  { length: 4, height: 3, beam: 1.8 },
  { length: 4.8, height: 3.4, beam: 2 },
  { length: 3.6, height: 2.8, beam: 1.7 },
];
// Sample the cubic curves once. Rendering and collisions share the same rim.
function profile(start, curves) {
  const points = [start];
  for (const [a, b, c, d, x, y] of curves) {
    const [u, v] = points.at(-1);
    for (let i = 1; i <= 10; i++) {
      const t = i / 10,
        r = 1 - t;
      points.push([
        u * r ** 3 + 3 * a * t * r * r + 3 * c * t * t * r + x * t ** 3,
        v * r ** 3 + 3 * b * t * r * r + 3 * d * t * t * r + y * t ** 3,
      ]);
    }
  }
  return points;
}
export const escortHull = {
  depth: 5.5,
  // Armored prow, recessed neck, raised command deck and drive shoulders.
  outline: profile(
    [0, 0],
    [
      [0, 3.8, 4, 6.9, 8, 7.2],
      [15, 7.2, 14, 4.2, 18, 4.2],
      [22, 4.2, 21, 6.3, 25, 6.3],
      [29, 6.3, 27, 11, 32, 11],
      [37, 11, 35, 6.4, 39, 6.4],
      [43, 6.4, 42, 4, 45, 4],
      [47, 4, 46, 6.8, 49, 6.8],
      [54, 6.8, 55, 6.5, 55, 4],
      [55, 1, 55, -1, 55, -4],
      [55, -6.5, 54, -6.8, 49, -6.8],
      [46, -6.8, 47, -4, 45, -4],
      [39, -4, 40, -9, 32, -9],
      [21, -9, 23, -4, 17, -4],
      [14, -4, 14, -6.1, 9, -6.1],
      [5, -6.1, 0, -3.5, 0, 0],
    ],
  ).slice(0, -1),
};
// Looking aft at the command ship, the two hangars flank a narrow spar.
const wing = profile(
  [0, 10],
  [
    [12, 10, 16, 10, 18, 7],
    [21, 2.5, 19, 2.5, 23, 2.5],
    [26, 2.5, 24, 6.4, 29, 6.4],
    [36, 6.4, 38, 5.1, 38, 0],
    [38, -5.1, 36, -6.4, 29, -6.4],
    [24, -6.4, 26, -2.5, 23, -2.5],
    [19, -2.5, 21, -2.5, 18, -7],
    [16, -10, 12, -10, 0, -10],
  ],
);
export const flagship = {
  length: 4.5,
  height: 3.3,
  beam: 1.75,
  outline: wing.concat(
    wing
      .slice(1, -1)
      .reverse()
      .map(([x, y]) => [-x, y]),
  ),
};
export function escortHit(b, s) {
  const { length, height, beam } = b.size;
  const u = ((s.x - b.x) * b.side) / length,
    v = (s.y - b.y) / height,
    z = Math.abs((s.z - b.z) / beam + rake * u);
  const { depth, outline } = escortHull;
  if (u < 0 || u > 55 || v < -9 || v > 11 || z > depth) return false;
  return insideProfile(outline, u, v);
}
// Find the nearest side plate or rim segment, in layout coordinates.
// A glancing scrape and a frigate sweeping across the pilot differ by
// the component of the frigate's velocity along that surface normal.
function escortFace(b, p, k) {
  const { length, height, beam } = b.size;
  const slope = (rake * beam * b.side) / length,
    offset = p.z - b.z + slope * (p.x - b.x);
  const f = (Math.sign(offset) || 1) / Math.hypot(slope, 1);
  let face = [slope * f, 0, f, (escortHull.depth * beam - Math.abs(offset)) * Math.abs(f)];
  const rim = escortHull.outline;
  for (let i = 0, j = rim.length - 1; i < rim.length; j = i++) {
    const dx = b.side * length * (rim[i][0] - rim[j][0]),
      dy = height * (rim[i][1] - rim[j][1]);
    const x = b.x + b.side * length * rim[j][0] - p.x,
      y = b.y + height * rim[j][1] - p.y;
    const t = Math.max(0, Math.min(1, -(x * dx + y * dy) / (dx * dx + dy * dy)));
    const u = x + t * dx,
      v = y + t * dy,
      d = Math.hypot(u, v);
    if (d < face[3] && d > 0) face = [u / d, v / d, 0, d];
  }
  face[3] *= k;
  face.push(k * (face[0] * b.vx + face[1] * b.vy));
  return face;
}
function insideProfile(outline, u, v) {
  let inside = false;
  for (let i = 0, j = outline.length - 1; i < outline.length; j = i++) {
    const [x, y] = outline[i],
      [a, h] = outline[j];
    if (y > v !== h > v && u < x + ((a - x) * (v - y)) / (h - y)) inside = !inside;
  }
  return inside;
}

// Sparse traffic by gate index. Empty stretches let the pilot line up
// before the next crossing. Hard adds a second ship behind each opening.
const traffic = [
  { 1: [23, 'right'], 4: [51, 'down'] },
  { 1: [23, 'left'], 2: [36, 'up'], 6: [64, 'right'] },
  { 1: [10.4, 'right'], 2: [19.3, 'left'], 4: [27.1, 'up'], 7: [41.2, 'down'], 9: [49.5, 'right'] },
];
export function gapTiming(g, time) {
  const p = g.patrol;
  if (!p) return null;
  if (time >= p.clear) return { open: true, seconds: Infinity };
  if (time < p.opens) return { open: false, seconds: p.opens - time };
  if (time < p.closes) return { open: true, seconds: p.closes - time };
  return { open: false, seconds: 0, missed: true };
}
export function escortAt(ship, time) {
  // Extrapolate in both directions. A frigate never parks or reverses
  // in the camera frustum, even if the pilot stops to watch it pass.
  const dt = time - ship.transit;
  return { ...ship, x: ship.x + ship.vx * dt, y: ship.y + ship.vy * dt };
}
function formation(g, tier, index, objects) {
  const crossing = traffic[tier][index];
  if (!crossing) return;
  const [peak, direction] = crossing;
  const vertical = direction === 'up' || direction === 'down';
  const sign = direction === 'up' || direction === 'right' ? 1 : -1;
  // The first Hard crossing is only eight seconds from launch. Allow
  // the whole ship to enter from beyond the widest forward view.
  const horizontalSpeed = tier === 2 && index === 1 ? 110 : [58, 60, 62][tier];
  const speed = vertical ? [13, 16, 19][tier] : horizontalSpeed;
  const halfWindow = [7, 4.7, 1.8][tier];

  g.patrol = {
    peak,
    direction,
    clear: Infinity,
    opens: peak - halfWindow,
    closes: tier === 2 ? peak + halfWindow : Infinity,
  };
  for (const lead of tier === 2 ? [true, false] : [true]) {
    const size = classes[(index + (lead ? 0 : 1)) % classes.length];
    const edge = lead ? sign : -sign;
    const side = vertical ? (lead ? 1 : -1) : -sign;
    // Vertical passages run between the keel of one ship and the bridge
    // of the other. Horizontal passages run from stern to following bow.
    const u = vertical ? 32 : lead ? 55 : 0;
    // Anchor the trailing edge at the opening and the next bow at
    // closing. Allow the pod to cross the entire beam at approach speed.
    const buffer = (escortHull.depth * size.beam) / (tier === 2 ? 10 : 7) + 0.18;
    const transit = lead ? g.patrol.opens - buffer : g.patrol.closes + buffer;
    const offset =
      edge * ((vertical ? (edge > 0 ? 9 : 11) * size.height + g.halfHeight : g.halfWidth) + 1);
    const x = g.x - side * u * size.length + (vertical ? 0 : offset);
    const y = g.y + (vertical ? offset : edge);
    const z = g.z + rake * u * size.beam;
    const vx = vertical ? 0 : sign * speed,
      vy = vertical ? sign * speed : 0;
    objects.push({
      type: 'escort',
      side,
      size,
      z,
      lead,
      gate: index,
      patrol: g.patrol,
      transit,
      x,
      y,
      vx,
      vy,
    });
    if (!lead) {
      const span = vertical
        ? 20 * size.height + 2 * g.halfHeight
        : 55 * size.length + 2 * g.halfWidth;
      g.patrol.clear = transit + (span + 2) / speed + buffer;
    }
  }
}

// Half the width and height of the way past the big ships, for each level.
const openings = [
  [12, 9],
  [8, 6.5],
  [5.2, 4.2],
];
// Each row is a solid part: kind, x0, x1, base, height, z0, z1. The offsets start at
// the center of the way. No two parts overlap, because the drawing order needs that.
// An engine is a little farther from the center than the wall before it, so a drone
// that slides along the wall does not hit the front of the engine.
function sideShip(side, w, start, end) {
  return [
    ['hull', 3, 15, -11, 5, start, start + 10],
    ['plate', 0, 20, -14, 10, start + 10, end - 8],
    ['hull', 3, 16, -22, -14, start + 14, end - 12],
    ['tower', 4, 12, 10, 25, start + 20, end - 12],
    ['engine', 2, 11, -10, 6, end - 8, end],
  ].map(([kind, near, far, ...rest]) => {
    const [a, b] = [side * (w + near), side * (w + far)];
    return [kind, Math.min(a, b), Math.max(a, b), ...rest];
  });
}
function trenchShip(w, h, start, end) {
  const stern = end - 18;
  return [
    ['hull', -w - 7, w + 7, -h - 8, -h - 2, start, start + 12],
    ['hull', -w - 11, w + 11, -h - 10, -h, start + 12, stern],
    ['plate', -w - 11, -w, -h, h, start + 16, stern],
    ['plate', w, w + 11, -h, h, start + 16, stern],
    ['hull', -w - 9, -w - 3, h, h + 3, start + 22, start + 34],
    ['tower', w + 3, w + 10, h, h + 12, stern - 24, stern - 6],
    ['engine', -w - 10, -w - 0.5, -h - 3, h + 4, stern, end],
    ['engine', w + 0.5, w + 10, -h - 3, h + 4, stern, end],
  ];
}
function wreck(w, h, start, end) {
  const middle = (start + end) / 2;
  return [
    ['wreck', -w - 5, w + 5, -h - 5, -h, start, end],
    ['wreck', -w - 4, -w, -h, h, start, end - 5],
    ['wreck', w, w + 4, -h, h, start + 5, end],
    ['wreck', -w - 5, w + 5, h, h + 4, start + 3, middle - 2],
    ['wreck', -w - 5, w + 5, h, h + 4, middle + 2, end],
    ['wreck', -w - 2, w - 2, h + 4, h + 9, start + 6, middle - 4],
    ['wreck', w + 9, w + 13, -h, -h + 5, start + 2, start + 9],
    ['wreck', -w - 14, -w - 9, h - 2, h + 3, middle, middle + 6],
  ];
}
function passage(kind, x, y, rows) {
  const solids = rows.map(([kind, x0, x1, base, height, z0, z1]) => ({
    kind,
    x0: x + x0,
    x1: x + x1,
    base: y + base,
    height: y + height,
    z0,
    z1,
  }));
  const z0 = Math.min(...solids.map((b) => b.z0)),
    z1 = Math.max(...solids.map((b) => b.z1));
  return { type: 'passage', kind, x, y, z: (z0 + z1) / 2, z0, z1, solids };
}

// A gate is x, y and the distance z from launch along the convoy axis. A gate
// with `true` is between or inside the big ships, so it has the size of the opening.
export const runs = [
  {
    gap: 26,
    ram: 30,
    width: 9,
    height: 6,
    end: 546,
    turns: [
      [16, 0, 92],
      [-15, 0, 202],
      [4, 0, 250, true],
      [4, 0, 375, true],
      [-15, 0, 422],
      [0, 0, 458, true],
    ],
    passages: ([w, h]) => [
      passage('ships', 4, 0, [...sideShip(1, w, 234, 352), ...sideShip(-1, w, 290, 385)]),
      passage('wreck', 0, 0, wreck(w, h, 458, 504)),
    ],
  },
  {
    gap: 22,
    ram: 40,
    width: 7.5,
    height: 5,
    end: 640,
    turns: [
      [17, 0, 92],
      [-17, 6, 194],
      [17, -6, 296],
      [2, 4, 346, true],
      [2, 4, 418, true],
      [-10, 0, 462, true],
      [16, 0, 516],
      [0, 0, 552, true],
    ],
    passages: ([w, h]) => [
      passage('trench', 2, 4, trenchShip(w, h, 328, 418)),
      passage('ships', -10, 0, [...sideShip(1, w, 438, 476), ...sideShip(-1, w, 430, 488)]),
      passage('wreck', 0, 0, wreck(w, h, 552, 592)),
    ],
  },
  // Hard alternates switchbacks with two same-side vertical reversals.
  {
    gap: 22,
    ram: 58,
    width: 4.2,
    height: 2.9,
    seconds: 60,
    end: 786,
    turns: [
      [-20, 6, 92],
      [21, -12, 175],
      [-18, 14, 254],
      [-12, -15, 316],
      [24, 8, 388],
      [8, -4, 440, true],
      [8, -4, 502, true],
      [-12, 12, 558],
      [6, -10, 620, true],
      [-10, 5, 696],
      [1, -1, 728, true],
    ],
    passages: ([w, h]) => [
      passage('trench', 8, -4, trenchShip(w, h, 422, 502)),
      passage('ships', 6, -10, [...sideShip(1, w, 584, 656), ...sideShip(-1, w, 600, 640)]),
      passage('wreck', 1, -1, wreck(w, h, 728, 754)),
    ],
  },
].map(({ passages, ...run }, tier) => {
  const objects = passages(openings[tier]),
    gates = [];
  for (const [i, [x, y, z, inside]] of run.turns.entries()) {
    const [halfWidth, halfHeight] = inside
      ? openings[tier].map((half) => half - 1)
      : [
          [13, 10],
          [10.5, 8],
          [4.5, 3.4],
        ][tier];
    const gate = { x, y, z, halfWidth, halfHeight };
    gates.push(gate);
    formation(gate, tier, i, objects);
    if (!gate.patrol && !inside) {
      objects.push({
        type: 'cargo',
        x: x + Math.sign(x) * (run.gap + 9),
        y: y + (i % 2 ? -26 : 19),
        z: z + 30,
        w: 14,
        h: 9,
        d: 12,
      });
    }
  }
  return { ...run, objects, gates };
});

// The flagship maintains a steady diagonal course through the final run.
export function wayfarer(t, level = 1) {
  const [arrival, duration, vx, vy] = [
    [58, 115, 0.32, -0.12],
    [70, 100, -0.54, 0.18],
    [54, 60, 1.15, -0.52],
  ][level - 1];
  const elapsed = Math.min(duration, t) - arrival;
  return {
    x: vx * elapsed,
    y: vy * elapsed,
    z: runs[level - 1].end,
    vx: t < duration ? vx : 0,
    vy: t < duration ? vy : 0,
    vz: 0,
  };
}

// Use the same whole km/h for the HUD and the impact threshold.
function closingSpeed(s) {
  return Math.floor(s.vz * speedScale + 1e-8);
}

export function boardingCue(s) {
  const run = runs[s.level - 1],
    target = wayfarer(s.time, s.level);
  const next = s.defence.next < run.gates.length ? s.defence.next : -1;
  const closing = closingSpeed(s);
  return { run, target, next, aim: run.gates[next] ?? target, closing };
}

function passageFace({ solids, z0, z1 }, p, k, r) {
  if (p.z < z0 - r || p.z > z1 + r) return null;
  for (const b of solids)
    if (
      p.x > b.x0 - r &&
      p.x < b.x1 + r &&
      p.y > b.base - r &&
      p.y < b.height + r &&
      p.z > b.z0 - r &&
      p.z < b.z1 + r
    )
      return boxFace(p, k, r, b.x0, b.x1, b.base, b.height, b.z0, b.z1);
  return null;
}

// The shared FPV integrator has already moved the dropship this tick.
export function checkConvoy(s, oldZ) {
  const run = runs[s.level - 1];
  if (run.seconds && s.time >= run.seconds - 1e-8) {
    s.time = run.seconds;
    s.crash = 'Time expired';
    return;
  }
  const pos = layoutPoint(s),
    r = radius(s);
  for (const b of run.objects) {
    if (b.type === 'escort') {
      if (Math.abs(pos.z - b.z) > 16 * b.size.beam || !escortHit(escortAt(b, s.time), pos))
        continue;
      resolveContact(s, 'Escort strike', escortFace(escortAt(b, s.time), pos, s.scale));
    } else if (b.type === 'passage') {
      const face = passageFace(b, pos, s.scale, r);
      if (!face) continue;
      resolveContact(s, b.kind === 'wreck' ? 'Wreck strike' : 'Ship strike', face);
    } else {
      if (
        Math.abs(pos.z - b.z) > b.d / 2 + r ||
        Math.abs(pos.x - b.x) > b.w / 2 + r ||
        Math.abs(pos.y - b.y) > b.h / 2 + r
      )
        continue;
      resolveContact(
        s,
        'Cargo strike',
        boxFace(
          pos,
          s.scale,
          r,
          b.x - b.w / 2,
          b.x + b.w / 2,
          b.y - b.h / 2,
          b.y + b.h / 2,
          b.z - b.d / 2,
          b.z + b.d / 2,
        ),
      );
    }
    return;
  }
  if (oldZ < run.end * (s.scale ?? 1) && pos.z >= run.end) {
    const p = wayfarer(s.time, s.level),
      dx = Math.abs(pos.x - p.x),
      dy = Math.abs(pos.y - p.y);
    const stern = [0, 0, -1, s.z - run.end * s.scale];
    if (dx <= run.width && dy <= run.height) {
      if (closingSpeed(s) < run.ram) resolveContact(s, 'Ram too slow', stern);
      else s.complete = true;
    } else if (insideProfile(flagship.outline, dx / flagship.length, dy / flagship.height))
      resolveContact(s, 'Hull strike', stern);
    else s.crash = 'Missed approach';
  } else if (outsideArea(s)) s.crash = 'Outside flight area';
}
