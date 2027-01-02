// The instruments that show the direction of the drone. The gyro uses the axes of the drone. The
// lines at the horizon use the axes of the camera, which the pilot can tilt. They only show a
// direction and do not change the controls.
import { rad } from '../flight.mjs';
import { clamp } from '../numbers.mjs';
import { tau } from './paint.mjs';

export function attitude({ right, up, fwd }) {
  const span = Math.hypot(right[1], up[1]);
  return {
    pitch: Math.atan2(fwd[1], span) / rad,
    roll: span < 1e-8 ? 0 : Math.atan2(-right[1], up[1]) / rad,
    vertical: span < 1e-8,
  };
}
export function cameraHorizon(R, U, F, f) {
  const span = Math.hypot(R[1], U[1]);
  if (span < 1e-8) return null;
  return { angle: Math.atan2(R[1], U[1]), offset: (F[1] * f) / span };
}
function lines(c, paths, color, width) {
  c.beginPath();
  for (const path of paths) {
    c.moveTo(path[0], path[1]);
    for (let j = 2; j < path.length; j += 2) c.lineTo(path[j], path[j + 1]);
  }
  c.strokeStyle = color;
  c.lineWidth = width;
  c.stroke();
}
// The short ends point to the ground. The middle stays free, so the pilot sees the way ahead.
export function flightBars(c, { R, U, F, mid, cy, f, w, h }) {
  const horizon = cameraHorizon(R, U, F, f);
  if (!horizon) return;
  const { offset, angle } = horizon,
    falloff = 1 - Math.max(0, Math.abs(offset) / h - 0.34) * 8;
  if (falloff <= 0) return;
  const len = Math.min(Math.max(38, w * 0.085), h * 0.17, 121);
  const paths = [];
  for (const sign of [-1, 1]) {
    const x = sign * len;
    paths.push([x * 0.45, 0, x, 0, x, 6]);
  }
  c.save();
  c.translate(mid, cy);
  c.rotate(angle);
  c.translate(0, offset);
  c.lineJoin = 'miter';
  c.lineCap = 'butt';
  c.globalAlpha = falloff;
  lines(c, paths, '#020a13', 4.6);
  lines(c, paths, '#98ffc1', 2.2);
  c.restore();
}
const mint = '#97ffbf',
  ice = '#9decff',
  dialRadius = 54;
function dialRing(c) {
  c.beginPath();
  c.arc(0, 0, dialRadius, 0, tau);
}
// The dark half is always the side of the ground, also when the drone flies upside down. In a
// vertical climb or dive, the line leaves the dial.
function dial(c, { pitch, roll }, compact) {
  dialRing(c);
  c.fillStyle = '#061727e8';
  c.fill();
  c.save();
  c.clip();
  c.rotate(-roll * rad);
  const y = (dialRadius + 2) * Math.sin(pitch * rad);
  c.fillStyle = '#135052';
  c.fillRect(-dialRadius, y, 2 * dialRadius, 2 * dialRadius + 2);
  lines(c, [[-dialRadius, y, dialRadius, y]], ice, compact ? 3.5 : 2.6);
  c.restore();
  dialRing(c);
  c.strokeStyle = '#82bbcf';
  c.lineWidth = compact ? 2.3 : 1.55;
  c.stroke();
}
const wings = [
  [-42, 0, -18, 0, -11, 7],
  [42, 0, 18, 0, 11, 7],
];
function drone(c, compact) {
  // The dark edge keeps the wings visible on the line of the horizon.
  lines(c, wings, '#03141c', 8);
  lines(c, wings, mint, compact ? 4.6 : 3.8);
  c.beginPath();
  c.arc(0, 0, 4.4, 0, tau);
  c.strokeStyle = '#03141c';
  c.lineWidth = 4;
  c.stroke();
  c.fillStyle = mint;
  c.fill();
}
function pitchText(c, pitch, compact) {
  const degrees = Math.round(pitch) || 0,
    label = (degrees > 0 ? '+' : '') + degrees + '°';
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.font = 'bold ' + (compact ? 26 : 22) + 'px monospace';
  c.strokeStyle = '#03141c';
  c.lineWidth = 5;
  c.strokeText(label, 0, 60);
  c.fillStyle = mint;
  c.fillText(label, 0, 60);
}
export function gyro(canvas) {
  const c = canvas.getContext('2d');
  let last = '',
    compact = false;
  function resize() {
    compact = canvas.clientWidth < 117;
    const scale = Math.max(2, Math.min(3, window.devicePixelRatio || 1)),
      size = Math.max(2, Math.round(canvas.clientWidth * scale));
    canvas.width = canvas.height = size;
    c.setTransform(size / 150, 0, 0, size / 150, size / 2, size / 2);
    last = '';
  }
  function draw(s) {
    const { pitch, roll } = attitude(s),
      name = Math.round(pitch * 10) + ' ' + Math.round(roll * 10);
    if (last === name) return;
    last = name;
    c.clearRect(-75, -75, 150, 150);
    c.save();
    c.translate(0, -12);
    dial(c, { pitch, roll }, compact);
    drone(c, compact);
    c.restore();
    pitchText(c, pitch, compact);
  }
  resize();
  return { resize, draw };
}

// One mark of the compass, at `degrees` from the north.
function compassMark(c, { w, h, heading }, degrees) {
  const v = (360 + degrees) % 360,
    x = w / 2 + ((degrees - heading) * w) / 100,
    major = v % 15 === 0;
  c.globalAlpha = clamp((0.51 - Math.abs(x / w - 0.5)) * 4);
  c.fillStyle = v % 90 === 0 ? '#96ffc2' : '#d5e6f1';
  c.fillRect(x - 0.65, h * 0.5, 1.3, major ? 9 : 4);
  if (!major) return;
  c.font = 'bold ' + (w > 240 ? 13 : 11) + 'px monospace';
  c.fillText(v % 90 === 0 ? 'NESW'[v / 90] : String(v).padStart(3, '0'), x, h * 0.24);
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
    const heading = Math.atan2(s.fwd[0], s.fwd[2]) / rad;
    c.clearRect(0, 0, w, h);
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    for (let t = Math.floor(heading / 5) - 11; t <= Math.ceil(heading / 5) + 11; t++)
      compassMark(c, { w, h, heading }, t * 5);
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
