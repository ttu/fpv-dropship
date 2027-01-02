// The gyro uses the airframe axes. The projected horizon uses camera axes,
// which include the adjustable FPV uptilt. Neither changes the controls.
const radians = Math.PI / 180;
export function attitude({ right, up, fwd }) {
  const span = Math.hypot(right[1], up[1]);
  return {
    pitch: Math.atan2(fwd[1], span) / radians,
    roll: span < 1e-8 ? 0 : Math.atan2(-right[1], up[1]) / radians,
    vertical: span < 1e-8,
  };
}
// Only a completed landing with its own view looks down, at the landing spot.
export const cameraTilt = (s, o) => (s.mission.landedView && s.complete ? -90 : o.tilt);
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
// The short ends face the ground. Leave the centre clear for the reticle.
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
  ice = '#9decff';
export function gyro(canvas) {
  const c = canvas.getContext('2d');
  let last = '',
    compact = false;
  function resize() {
    compact = canvas.clientWidth < 117;
    const size = Math.max(
      2,
      Math.round(canvas.clientWidth * Math.max(2, Math.min(3, window.devicePixelRatio || 1))),
    );
    canvas.width = canvas.height = size;
    c.setTransform(size / 150, 0, 0, size / 150, size / 2, size / 2);
    last = '';
  }
  function draw(s) {
    const { pitch, roll } = attitude(s);
    const name = Math.round(pitch * 10) + ' ' + Math.round(roll * 10);
    if (last === name) return;
    last = name;
    c.clearRect(-75, -75, 150, 150);
    c.save();
    c.translate(0, -12);
    // One moving horizon. The shaded half stays on the ground side
    // through inverted flight. At vertical pitch the line leaves the dial.
    const radius = 54;
    c.beginPath();
    c.arc(0, 0, radius, 0, 2 * Math.PI);
    c.fillStyle = '#061727e8';
    c.fill();
    c.save();
    c.clip();
    c.rotate(-roll * radians);
    const y = (radius + 2) * Math.sin(pitch * radians);
    c.fillStyle = '#135052';
    c.fillRect(-radius, y, 2 * radius, 2 * radius + 2);
    lines(c, [[-radius, y, radius, y]], ice, compact ? 3.5 : 2.6);
    c.restore();
    c.beginPath();
    c.arc(0, 0, radius, 0, 2 * Math.PI);
    c.strokeStyle = '#82bbcf';
    c.lineWidth = compact ? 2.3 : 1.55;
    c.stroke();
    // The fixed wings stay legible when aligned with the horizon.
    const wings = [
      [-42, 0, -18, 0, -11, 7],
      [42, 0, 18, 0, 11, 7],
    ];
    lines(c, wings, '#03141c', 8);
    lines(c, wings, mint, compact ? 4.6 : 3.8);
    c.beginPath();
    c.arc(0, 0, 4.4, 0, 2 * Math.PI);
    c.strokeStyle = '#03141c';
    c.lineWidth = 4;
    c.stroke();
    c.fillStyle = mint;
    c.fill();
    c.restore();
    const degrees = Math.round(pitch) || 0;
    const label = (degrees > 0 ? '+' : '') + degrees + '°';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.font = 'bold ' + (compact ? 26 : 22) + 'px monospace';
    c.strokeStyle = '#03141c';
    c.lineWidth = 5;
    c.strokeText(label, 0, 60);
    c.fillStyle = mint;
    c.fillText(label, 0, 60);
  }
  resize();
  return { resize, draw };
}
