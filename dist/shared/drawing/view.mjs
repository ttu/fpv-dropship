// The view: the canvas, the camera and the tools that draw on it. The renderer makes one view and
// gives it to the scene of a level. All positions are in layout units.
import { rad } from '../flight.mjs';
import { haloTextures, tau } from './paint.mjs';

/** Nothing closer to the camera than this is drawn. */
export const near = 0.075;
// After a clean landing, a level can look down at the place of the landing.
export const cameraTilt = (s, o) => (s.mission.landedView && s.complete ? -90 : o.tilt);
/** Points the camera. `s` is the flight in layout units. */
export function aim(view, s, o) {
  const { w, h, wide } = view,
    tilt = cameraTilt(s, o) * rad,
    t = Math.sin(tilt),
    a = Math.cos(tilt);
  view.eye = s;
  view.R = s.right;
  view.U = s.up.map((v, i) => v * a - s.fwd[i] * t);
  view.F = s.fwd.map((v, i) => v * a + s.up[i] * t);
  view.f =
    (wide ? Math.min(w, h * 2.15) : Math.min(w * 1.31, h)) / (2 * Math.tan(o.view * rad * 0.5));
}
function cameraTools(view) {
  const scale = ([x, y, z]) => [view.mid + (view.f * x) / z, view.cy - (view.f * y) / z];
  function rot(x, y, z) {
    const { R, U, F } = view;
    return [
      x * R[0] + y * R[1] + z * R[2],
      x * U[0] + y * U[1] + z * U[2],
      x * F[0] + y * F[1] + z * F[2],
    ];
  }
  function cam(x, y, z) {
    const { eye } = view;
    return rot(x - eye.x, y - eye.y, z - eye.z);
  }
  return { scale, rot, cam };
}
// The point between a and b where the picture starts.
function clip(a, b) {
  const t = (near - a[2]) / (b[2] - a[2]);
  return [a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1]), near];
}
const nothing = [];
// The part of a shape in front of the camera.
function inFront(points) {
  let behind = 0;
  for (let i = 0; i < points.length; i++) if (points[i][2] < near) behind++;
  if (!behind) return points;
  if (behind === points.length) return nothing;
  const part = [];
  let a = points[points.length - 1];
  for (const b of points) {
    if (a[2] < near !== b[2] < near) part.push(clip(a, b));
    if (b[2] >= near) part.push(b);
    a = b;
  }
  return part;
}
const beyond = (v, size) => (v < -3 ? 1 : 0) | (v > size + 3 ? 2 : 0);
function faceTools(view) {
  // Only one path at a time needs coordinates on the screen. Two lists for all paths save two new
  // arrays for each point.
  const xs = [],
    ys = [];
  // Returns false if the shape is completely beside the screen.
  function project(points) {
    const { f, mid, cy, w, h } = view;
    let outside = 15;
    for (let i = 0; i < points.length; i++) {
      const v = points[i],
        k = f / v[2];
      xs[i] = mid + k * v[0];
      ys[i] = cy - k * v[1];
      outside &= beyond(xs[i], w) | (beyond(ys[i], h) << 2);
    }
    return !outside;
  }
  /** Draws a shape with points from `cam`. Returns false if no part of it is on the screen. */
  function face(pts, fill, line, lw) {
    const points = inFront(pts);
    if (points.length < 3 || !project(points)) return false;
    const { c } = view;
    c.beginPath();
    c.moveTo(xs[0], ys[0]);
    for (let i = 1; i < points.length; i++) c.lineTo(xs[i], ys[i]);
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
  /** Draws a shape on the level ground. Each point is x and z. */
  const flat = (points, fill, line, lw) =>
    face(
      points.map(([x, z]) => view.cam(x, 0, z)),
      fill,
      line,
      lw,
    );
  return { face, flat };
}
const margin = 24;
function segmentTools(view) {
  const inside = (x, y) =>
    x >= -margin && x <= view.w + margin && y >= -margin && y <= view.h + margin;
  const part = [0, 1];
  // Cuts `part` to the piece of the line between the two edges of the screen, along one axis.
  function cut(from, way, size) {
    if (!way) return !(from < -margin || from > size + margin);
    const low = (-margin - from) / way,
      high = (size + margin - from) / way;
    part[0] = Math.max(part[0], way > 0 ? low : high);
    part[1] = Math.min(part[1], way > 0 ? high : low);
    return true;
  }
  /** Adds a line to the path. Returns false if no part of it is on the screen. */
  function segment(a, b) {
    if (a[2] < near && b[2] < near) return false;
    if (a[2] < near) a = clip(a, b);
    else if (b[2] < near) b = clip(b, a);
    const { c, f, mid, cy } = view,
      x = mid + (f * a[0]) / a[2],
      y = cy - (f * a[1]) / a[2],
      u = mid + (f * b[0]) / b[2],
      v = cy - (f * b[1]) / b[2];
    if (inside(x, y) && inside(u, v)) {
      c.moveTo(x, y);
      c.lineTo(u, v);
      return true;
    }
    // A line near the camera can be very long on the screen. The canvas gets only a short part.
    const dx = u - x,
      dy = v - y;
    part[0] = 0;
    part[1] = 1;
    if (!cut(x, dx, view.w) || !cut(y, dy, view.h) || part[1] < part[0]) return false;
    c.moveTo(x + part[0] * dx, y + part[0] * dy);
    c.lineTo(x + part[1] * dx, y + part[1] * dy);
    return true;
  }
  return { segment };
}
function lineTools(view) {
  function stroke(col, lw = 1) {
    const { c } = view;
    c.strokeStyle = col;
    c.lineWidth = lw;
    c.stroke();
  }
  function line(a, b, col, lw = 1) {
    view.c.beginPath();
    if (view.segment(a, b)) stroke(col, lw);
  }
  /** Adds a closed shape with points on the screen to the canvas. */
  function path(points) {
    const { c } = view;
    c.beginPath();
    c.moveTo(points[0][0], points[0][1]);
    for (let i = 1; i < points.length; i++) c.lineTo(points[i][0], points[i][1]);
    c.closePath();
  }
  function disk(x, y, r, color) {
    const { c } = view;
    c.beginPath();
    c.arc(x, y, r, 0, tau);
    c.fillStyle = color;
    c.fill();
  }
  /** Draws the light around the lamp at `p`. `ay` makes it less high, for a light on the ground. */
  function glow(p, r, col, ay = 1) {
    if (p[2] < near) return;
    const { c, w, h } = view,
      [x, y] = view.scale(p);
    r = Math.min(r, w);
    if (x + r < 0 || x - r > w || y + r * ay < 0 || y - r * ay > h) return;
    c.drawImage(view.halos[col], x - r, y - r * ay, r * 2, r * 2 * ay);
  }
  return { stroke, line, path, disk, glow };
}
function boxTools(view) {
  /** False if the screen shows no part of a box. */
  function boundsVisible(b) {
    const { eye, R, U, F, f, mid, cy, h } = view,
      dx = (b.x1 - b.x0) / 2,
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
  }
  const boxDistance = (b) => {
    const { eye } = view;
    return Math.hypot(
      Math.max(b.x0 - eye.x, eye.x - b.x1, 0),
      Math.max(b.base - eye.y, eye.y - b.height, 0),
      Math.max(b.z0 - eye.z, eye.z - b.z1, 0),
    );
  };
  return { boundsVisible, boxDistance };
}
/**
 * The view for one canvas. "Drawing" in AGENTS.md describes its fields. The tools read the
 * fields at each call, so the renderer can change the canvas and the camera.
 */
export function newView(c) {
  const view = {
    c,
    w: 1,
    h: 1,
    mid: 0.5,
    cy: 0.5,
    wide: false,
    quality: undefined,
    f: 1,
    eye: null,
    R: null,
    U: null,
    F: null,
    playing: false,
    impact: null,
    halos: haloTextures(),
  };
  return Object.assign(
    view,
    cameraTools(view),
    faceTools(view),
    segmentTools(view),
    lineTools(view),
    boxTools(view),
  );
}
