// The video signal from the camera. It changes a copy of the camera picture. The instruments and
// the marks for the way are drawn later, so a bad signal never moves them.
import { clamp } from '../numbers.mjs';
import { gradient, sequence } from './paint.mjs';

function buffer(width = 1, height = 1, alpha = false) {
  const el = document.createElement('canvas');
  el.width = width;
  el.height = height;
  return el.getContext('2d', { alpha });
}
function grainTexture(rng) {
  const grain = buffer(1024, 640, true),
    bits = grain.createImageData(1024, 640);
  for (let i = 0; i < bits.data.length; i += 4) {
    const b = rng() > 0.57 ? 1 : 0;
    bits.data[i] = b * 196;
    bits.data[i + 1] = b * 246;
    bits.data[i + 2] = b * 255;
    bits.data[i + 3] = 12 + rng() ** 3 * 77;
  }
  grain.putImageData(bits, 0, 0);
  return grain.canvas;
}
function snowColor(rng) {
  if (rng() < 0.5) return '#03101a';
  return rng() < 0.72 ? '#e1fff6' : '#88becf';
}
// In a damaged line of a video tape, bright and black parts change quickly.
function snowTexture(rng) {
  const snow = buffer(1536, 80, true);
  for (let y = 0; y < 80; y++) {
    const strength = 0.23 + 0.77 * rng() ** 1.65;
    for (let x = 0; x < 1536;) {
      const n = 1 + Math.floor(6 * rng() ** 4 + 44 * rng() ** 34);
      snow.globalAlpha = rng() * strength;
      snow.fillStyle = snowColor(rng);
      snow.fillRect(x, y, n, 1);
      x += n + Math.floor(rng() ** 3 * 9);
    }
  }
  return snow.canvas;
}
// The noise never changes. Each frame shows another part of it, which is faster than to read and
// change the pixels of the picture.
function textures() {
  const rng = sequence(914);
  return { grain: grainTexture(rng), snow: snowTexture(rng) };
}

const powers = { weak: 1, stable: 0.32 };
/**
 * The quality of the signal: a wide bar that moves down, a fault that moves a little and short
 * losses of the picture. The time is in seconds, so the frame rate does not change it.
 */
export function reception(time, mode, inCloud = false, crashed = false) {
  const tick = Math.floor(time * 18),
    t = tick / 18,
    swell = Math.max(0, Math.sin(t * 1.77 + 0.3) * 0.65 + Math.sin(t * 3.13) * 0.35),
    burst = Math.pow(swell, 5);
  return {
    tick,
    level:
      (powers[mode] ?? 0) * (0.81 + burst * 0.51 + (inCloud ? 0.29 : 0) + (crashed ? 0.45 : 0)),
    burst,
    roll: ((t * 0.105 + 0.24) % 1) * 1.32 - 0.16,
    fault:
      0.69 + 0.059 * Math.sin(t * 0.92) + 0.017 * Math.sin(t * 2.35) + 0.007 * Math.sin(t * 7.7),
    head: 0.964 + 0.006 * Math.cos(t * 2.71) + 0.002 * Math.sin(t * 13.4),
  };
}

// The largest scale, number of pixels and length of a side of the camera picture.
const cameraLimits = {
  eco: [1, 295000, 820],
  balanced: [1.25, 440000, 980],
  full: [1.5, 560000, 1100],
};
export function cameraScale(w, h, quality) {
  const [scale, pixels, side] = cameraLimits[quality] ?? cameraLimits.full;
  return Math.min(scale, Math.sqrt(pixels / (w * h)), side / Math.max(w, h));
}
/** The pixels of the canvas for each CSS pixel. `dpr` is the number on the device. */
export function displayScale({ w, h, dpr }, mode, quality) {
  const full = Math.min(dpr, 2, Math.sqrt(1680000 / (w * h)));
  if (quality === 'full') return full;
  // With the same pixels as the camera picture, the noise and the faults need no new scale.
  if (mode !== 'clean') return Math.min(full, cameraScale(w, h, quality));
  const [scale, pixels] = quality === 'eco' ? [1, 450000] : [1.5, 1050000];
  return Math.min(full, scale, Math.sqrt(pixels / (w * h)));
}

/**
 * Tells when to draw a frame. The times are on a fixed schedule, so a screen with an unusual
 * frame rate does not make it late. After a stop, the frames in between are left out.
 */
export function frameClock() {
  let next = null;
  return (t, quality, force = false) => {
    const period = quality === 'eco' ? 1000 / 30 : 1000 / 60;
    if (quality === 'full' || force || next === null || t - next >= period) {
      next = t + period;
      return true;
    }
    if (t < next - 1) return false;
    next += period;
    return true;
  };
}

// Draws the red part of the picture a little later than the other parts. The full picture is
// weaker by the same amount, so only edges with a strong contrast get a color.
function splitColors({ camera, plate, channel }, mode) {
  const src = camera.canvas,
    { width: w, height: h } = src,
    gain = mode === 'weak' ? 0.62 : 0.34,
    dx = Math.max(1, Math.round(w / 360));
  channel.drawImage(src, 0, 0);
  channel.globalCompositeOperation = 'multiply';
  channel.fillStyle = '#ff0000';
  channel.fillRect(0, 0, w, h);
  channel.globalCompositeOperation = 'source-over';
  plate.drawImage(src, 0, 0);
  plate.globalCompositeOperation = 'multiply';
  plate.globalAlpha = gain;
  plate.fillStyle = '#00ffff';
  plate.fillRect(0, 0, w, h);
  plate.globalCompositeOperation = 'lighter';
  plate.drawImage(channel.canvas, dx, 0);
  plate.globalCompositeOperation = 'source-over';
  plate.globalAlpha = gain * 0.18;
  plate.drawImage(src, -dx * 3, 0);
  plate.globalAlpha = 1;
}
function rollingBar(c, { w, h }, { roll, level }) {
  const top = (roll - 0.115) * h,
    bar = gradient(c.createLinearGradient(0, top, 0, (roll + 0.115) * h), [
      0,
      '#00091500',
      0.43,
      '#00091545',
      0.49,
      '#00091552',
      0.51,
      '#a5e9d72b',
      1,
      '#b3ffea00',
    ]);
  c.globalAlpha = Math.min(1, level * 0.83);
  c.fillStyle = bar;
  c.fillRect(0, top, w, 0.23 * h);
}
// Moves groups of lines of the picture to the side. The first lines move most.
function tear(c, { src, snow, w, h, level, rnd }, [pos, depth], [pull, opacity]) {
  const y = Math.floor(h * pos),
    n = Math.max(2, Math.round(h * depth));
  for (let i = 0; i < n;) {
    const rows = Math.min(n - i, 1 + Math.floor(rnd() * n * 0.22)),
      d = (1 - i / n) ** 2,
      dx = Math.round(w * pull * level * (d + 0.31 * (rnd() - 0.55))),
      yy = y + i;
    c.globalAlpha = clamp(0.73 * level + 0.21);
    c.drawImage(src, 0, yy, w, rows, dx, yy, w, rows);
    c.globalAlpha = clamp((0.19 + d) * opacity * level, 0, 0.92);
    c.drawImage(snow, Math.floor(rnd() * 410), Math.floor(rnd() * 52), 1024, rows, 0, yy, w, rows);
    i += rows;
  }
}
// A short part of a line that is almost white. It ends where the picture comes back.
function whiteNoise(c, { snow, w, h, level, rnd }, pos) {
  const x = Math.floor((rnd() * 1.08 - 0.24) * w),
    y = Math.floor(pos * h),
    width = Math.round((0.11 + 0.42 * rnd()) * w);
  c.globalAlpha = Math.min(0.91, level * (0.65 + rnd() * 0.41));
  c.drawImage(snow, Math.floor(rnd() * 320), Math.floor(rnd() * 62), 640, 9, x, y - 1, width, 5);
  c.fillStyle = '#ddfffd';
  for (let j = 0; j < 18; j++) {
    c.globalAlpha = Math.min(0.86, level * (0.14 + 0.7 * rnd()));
    c.fillRect(
      Math.floor(x + rnd() * width),
      y - Math.floor(rnd() ** 4 * 5),
      1 + Math.floor(w * rnd() ** 6 * 0.047),
      1,
    );
  }
}
// Groups of short losses in a line. Each group starts with its brightest part.
function dropouts(c, { snow, w, h, level, rnd }, places) {
  for (let j = 0; j < 7; j++) {
    const y = Math.floor(h * (places[j] ?? rnd())),
      x = rnd() * 0.97 * w,
      span = (0.065 + 0.36 * rnd()) * w;
    c.globalAlpha = clamp(level * (j < 3 ? 0.91 : 0.42));
    c.drawImage(snow, (rnd() * 380) | 0, (rnd() * 71) | 0, 989, 3, 0, y, w, 3);
    c.fillStyle = j % 3 === 0 ? '#cfffee' : '#adcfe1';
    for (let k = 0; k < 11; k++) {
      const start = rnd();
      c.globalAlpha = Math.min(1, (1 - start) * level * (0.08 + rnd() * 0.47));
      c.fillRect(x + span * start, y + ((rnd() * 2) | 0), 1 + w * 0.033 * rnd() ** 3, 1);
    }
  }
}
function faults(c, picture, { burst, head, fault, tick }, weak) {
  const { rnd } = picture;
  tear(c, picture, [head, 0.034], [-0.025 - rnd() * 0.041, 0.99]);
  tear(c, picture, [fault, 0.023 + burst * 0.022], [0.016 + burst * 0.022, 0.91]);
  tear(c, picture, [0.095 + 0.009 * Math.sin(tick / 14), 0.008], [-0.012, 0.56]);
  if (weak) {
    const upper = 0.296 + 0.053 * Math.cos(tick / 24) + 0.006 * Math.sin(tick / 4);
    tear(c, picture, [upper, 0.009 + burst * 0.023], [-0.01 - burst * 0.029, 0.66 + burst * 0.3]);
    for (const pos of [fault, upper, head]) whiteNoise(c, picture, pos);
  }
  dropouts(c, picture, [head, fault, 0.025]);
}
function playFrame(c, { src, noise, echo }, signal, weak) {
  const { width: w, height: h } = src,
    { level, burst, tick } = signal,
    rnd = sequence((tick + 1) * 7919);
  c.save();
  c.setTransform(c.canvas.width / w, 0, 0, c.canvas.height / h, 0, 0);
  c.drawImage(src, 0, 0);
  // A weak second picture. It is stronger when the signal is bad.
  if (echo) {
    c.globalAlpha = level * (0.079 + burst * 0.09);
    c.drawImage(src, Math.round(w * (0.013 + burst * 0.01)), 0);
    c.globalAlpha = 1;
  }
  rollingBar(c, { w, h }, signal);
  faults(c, { src, snow: noise.snow, w, h, level, rnd }, signal, weak);
  c.globalAlpha = Math.min(1, level * 0.53);
  c.drawImage(noise.grain, (rnd() * 350) | 0, (rnd() * 160) | 0, 672, 480, 0, 0, w, h);
  c.restore();
}

/** Shows the picture of the camera on `display` with the faults of an analog signal. */
export function receiver(display) {
  let camera, plate, channel, noise, mode, split, eco;
  /** Returns the canvas for the camera picture. */
  function resize(w, h, setting, quality) {
    eco = quality === 'eco';
    split = !eco && quality !== 'balanced';
    mode = setting;
    if (mode === 'clean') return display;
    if (!camera) {
      camera = buffer();
      noise = textures();
    }
    // The low resolution is a part of the look of a video tape.
    const scale = cameraScale(w, h, quality),
      width = Math.max(1, Math.round(w * scale)),
      height = Math.max(1, Math.round(h * scale));
    if (split && !plate) {
      plate = buffer();
      channel = buffer();
    }
    for (const c of split ? [camera, plate, channel] : [camera]) {
      c.canvas.width = width;
      c.canvas.height = height;
    }
    camera.setTransform(width / w, 0, 0, height / h, 0, 0);
    return camera;
  }
  // This needs six copies of the full picture. Only Full does it, so that the others are fast.
  function record() {
    if (mode !== 'clean' && split) splitColors({ camera, plate, channel }, mode);
  }
  function play(time, inCloud, crashed) {
    if (mode === 'clean') return;
    const src = split ? plate.canvas : camera.canvas,
      signal = reception(time, mode, inCloud, crashed);
    playFrame(display, { src, noise, echo: !eco }, signal, mode === 'weak');
  }
  return { resize, record, play };
}
