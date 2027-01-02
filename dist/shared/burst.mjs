import { clamp } from './numbers.mjs';

// Fixed spokes keep each pulse continuous across dropped video frames.
const rays = Array.from({ length: 32 }, (_, i) => {
  const a = i * 2.39996;
  return {
    x: Math.cos(a),
    y: Math.sin(a),
    reach: 0.65 + 0.35 * Math.sin(13 * i + 0.8),
    length: 0.12 + 0.26 * Math.cos(i * 3.4) ** 2,
  };
});
export function vectorBurst(c, x, y, { size, phase, angle = 0, opacity = 1 }) {
  if (phase < 0 || phase >= 1 || opacity <= 0) return;
  const spread = 1 - (1 - phase) ** 3,
    r = size * (0.1 + 0.9 * spread);
  c.save();
  c.translate(x, y);
  c.rotate(angle);
  c.lineJoin = 'miter';
  c.lineCap = 'butt';
  const width = clamp(size * 0.009, 1.8, 4);
  c.beginPath();
  for (const v of rays) {
    const tip = r * v.reach,
      tail = tip * (1 - v.length * (1 - phase));
    c.moveTo(v.x * tail, v.y * tail);
    c.lineTo(v.x * tip, v.y * tip);
  }
  // Broken octagonal shock front around a hollow centre.
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4,
      b = a + Math.PI / 4,
      ring = r * 0.48;
    const ax = Math.cos(a) * ring,
      ay = Math.sin(a) * ring;
    const dx = Math.cos(b) * ring - ax,
      dy = Math.sin(b) * ring - ay;
    c.moveTo(ax + 0.09 * dx, ay + 0.09 * dy);
    c.lineTo(ax + 0.91 * dx, ay + 0.91 * dy);
  }
  c.globalAlpha = opacity * clamp((1 - phase) * 1.6);
  c.strokeStyle = '#ff001d50';
  c.lineWidth = width * 3;
  c.stroke();
  c.strokeStyle = '#ff2034';
  c.lineWidth = width;
  c.stroke();
  c.restore();
}
export function drawImpact(c, w, h, fx) {
  const { age, side, reduced, duration } = fx,
    unit = Math.min(w, h);
  const burst = (x, y, look) => vectorBurst(c, w * x, h * y, { ...look, size: unit * look.size });
  if (reduced) {
    burst(0.5, 0.55, { size: 0.38, phase: 0.32, opacity: clamp(1 - age / duration) });
    return;
  }
  if (fx.force < 0.4) {
    burst(0.5, 0.56, { size: 0.26 + fx.force * 0.6, phase: age / 0.85 });
    return;
  }
  const phase = (age * 2.2) / duration;
  burst(0.5 + side * 0.09, 0.56, { size: 0.56, phase: phase / 0.9 });
  burst(0.5 - side * 0.28, 0.68, { size: 0.39, phase: (phase - 0.55) / 0.85, angle: 0.32 });
  burst(0.5 + side * 0.26, 0.34, { size: 0.43, phase: (phase - 1.18) / 0.94, angle: -0.21 });
}
