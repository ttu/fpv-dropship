// The receiver degrades a separate camera image. Readouts and navigation marks
// are painted on the monitor after reception, so they never lose horizontal sync.
const limit = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
function buffer(width = 1, height = 1, alpha = false) {
  const el = document.createElement('canvas');
  el.width = width;
  el.height = height;
  return el.getContext('2d', { alpha });
}
function random(seed) {
  return () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
}

// Move a window over fixed noise instead of reading pixels back each frame.
// The fine grain is separate from the long bright streaks of tape dropout.
function textures() {
  const rng = random(914);
  const grain = buffer(1024, 640, true),
    snow = buffer(1536, 80, true);
  const bits = grain.createImageData(1024, 640);
  for (let i = 0; i < bits.data.length; i += 4) {
    const b = rng() > 0.57 ? 1 : 0;
    bits.data[i] = b * 196;
    bits.data[i + 1] = b * 246;
    bits.data[i + 2] = b * 255;
    bits.data[i + 3] = 12 + rng() ** 3 * 77;
  }
  grain.putImageData(bits, 0, 0);
  for (let y = 0; y < 80; y++) {
    // In a damaged line the read head alternates between bright peaks and black.
    const strength = 0.23 + 0.77 * rng() ** 1.65;
    for (let x = 0; x < 1536;) {
      const n = 1 + Math.floor(6 * rng() ** 4 + 44 * rng() ** 34);
      snow.globalAlpha = rng() * strength;
      snow.fillStyle = rng() < 0.5 ? '#03101a' : rng() < 0.72 ? '#e1fff6' : '#88becf';
      snow.fillRect(x, y, n, 1);
      x += n + Math.floor(rng() ** 3 * 9);
    }
  }
  return { grain: grain.canvas, snow: snow.canvas };
}

// A broad rolling hum bar, a wandering tracking fault and short bursts
// of sync loss. Timing is in seconds, independent of flight rate and refresh.
export function reception(time, mode, inCloud = false, crashed = false) {
  const power = mode === 'weak' ? 1 : mode === 'stable' ? 0.32 : 0;
  const tick = Math.floor(time * 18),
    t = tick / 18;
  const swell = Math.max(0, Math.sin(t * 1.77 + 0.3) * 0.65 + Math.sin(t * 3.13) * 0.35);
  const burst = Math.pow(swell, 5);
  const level = power * (0.81 + burst * 0.51 + (inCloud ? 0.29 : 0) + (crashed ? 0.45 : 0));
  return {
    tick,
    level,
    burst,
    roll: ((t * 0.105 + 0.24) % 1) * 1.32 - 0.16,
    fault:
      0.69 + 0.059 * Math.sin(t * 0.92) + 0.017 * Math.sin(t * 2.35) + 0.007 * Math.sin(t * 7.7),
    head: 0.964 + 0.006 * Math.cos(t * 2.71) + 0.002 * Math.sin(t * 13.4),
  };
}

// The receiver already limits the source resolution. Match its pixel grid
// in Balanced mode so noise, ghosting and tears don't require upscaling.
export function cameraScale(w, h, quality) {
  if (quality === 'eco') return Math.min(1, Math.sqrt(295000 / (w * h)), 820 / Math.max(w, h));
  if (quality === 'balanced')
    return Math.min(1.25, Math.sqrt(440000 / (w * h)), 980 / Math.max(w, h));
  return Math.min(1.5, Math.sqrt(560000 / (w * h)), 1100 / Math.max(w, h));
}
export function displayScale(w, h, dpr, mode, quality) {
  const full = Math.min(dpr, 2, Math.sqrt(1680000 / (w * h)));
  if (quality === 'full') return full;
  if (mode === 'clean')
    return Math.min(
      full,
      quality === 'eco' ? 1 : 1.5,
      Math.sqrt((quality === 'eco' ? 450000 : 1050000) / (w * h)),
    );
  return Math.min(full, cameraScale(w, h, quality));
}

// Use absolute deadlines so fractional refresh intervals don't accumulate
// drift. Discard missed slots after a stall without rendering catch-up frames.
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

export function receiver(display) {
  let camera, plate, channel, noise, mode, split, eco;
  function resize(w, h, setting, quality) {
    eco = quality === 'eco';
    split = !eco && quality !== 'balanced';
    mode = setting;
    if (mode === 'clean') return display;
    if (!camera) {
      camera = buffer();
      noise = textures();
    }
    // Reduced line count and bandwidth are part of the taped look.
    const scale = cameraScale(w, h, quality);
    const width = Math.max(1, Math.round(w * scale)),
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

  // Full quality only. Lower presets play the camera directly to avoid six
  // full-frame passes. Grain, tracking faults and rolling bands stay live.
  // Delay the red channel relative to cyan. Using the same attenuation on the
  // original keeps flat colours neutral and puts the fringe at high contrast edges.
  function record() {
    if (mode === 'clean' || !split) return;
    const src = camera.canvas,
      { width: w, height: h } = src;
    const gain = mode === 'weak' ? 0.62 : 0.34;
    const dx = Math.max(1, Math.round(w / 360));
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

  function play(time, inCloud, crashed) {
    if (mode === 'clean') return;
    const { level, burst, head, roll, fault, tick } = reception(time, mode, inCloud, crashed);
    const rnd = random((tick + 1) * 7919);
    const c = display,
      src = split ? plate.canvas : camera.canvas,
      { width: w, height: h } = src;
    const { grain, snow } = noise;
    c.save();
    c.setTransform(c.canvas.width / w, 0, 0, c.canvas.height / h, 0, 0);
    c.drawImage(src, 0, 0);
    // One trailing reflection of the image, stronger during sync loss.
    if (!eco) {
      c.globalAlpha = level * (0.079 + burst * 0.09);
      c.drawImage(src, Math.round(w * (0.013 + burst * 0.01)), 0);
      c.globalAlpha = 1;
    }
    const band = c.createLinearGradient(0, (roll - 0.115) * h, 0, (roll + 0.115) * h);
    band.addColorStop(0, '#00091500');
    band.addColorStop(0.43, '#00091545');
    band.addColorStop(0.49, '#00091552');
    band.addColorStop(0.51, '#a5e9d72b');
    band.addColorStop(1, '#b3ffea00');
    c.globalAlpha = Math.min(1, level * 0.83);
    c.fillStyle = band;
    c.fillRect(0, (roll - 0.115) * h, w, 0.23 * h);

    // Bend the actual picture one group of video lines at a time. Give the
    // centre of the frame less displacement than the unstable top/bottom edges.
    function tear(pos, depth, pull, opacity) {
      const y = Math.floor(h * pos),
        n = Math.max(2, Math.round(h * depth));
      for (let i = 0; i < n;) {
        const rows = Math.min(n - i, 1 + Math.floor(rnd() * n * 0.22));
        const d = (1 - i / n) ** 2;
        const dx = Math.round(w * pull * level * (d + 0.31 * (rnd() - 0.55)));
        const yy = y + i;
        c.globalAlpha = limit(0.73 * level + 0.21, 0, 1);
        c.drawImage(src, 0, yy, w, rows, dx, yy, w, rows);
        c.globalAlpha = limit((0.19 + d) * opacity * level, 0, 0.92);
        c.drawImage(
          snow,
          Math.floor(rnd() * 410),
          Math.floor(rnd() * 52),
          1024,
          rows,
          0,
          yy,
          w,
          rows,
        );
        i += rows;
      }
    }
    tear(head, 0.034, -0.025 - rnd() * 0.041, 0.99);
    tear(fault, 0.023 + burst * 0.022, 0.016 + burst * 0.022, 0.91);
    tear(0.095 + 0.009 * Math.sin(tick / 14), 0.008, -0.012, 0.56);
    const upper = 0.296 + 0.053 * Math.cos(tick / 24) + 0.006 * Math.sin(tick / 4);
    if (mode === 'weak') {
      tear(upper, 0.009 + burst * 0.023, -0.01 - burst * 0.029, 0.66 + burst * 0.3);
      // Brief sections of almost white noise end abruptly where sync is regained.
      for (const pos of [fault, upper, head]) {
        const x = Math.floor((rnd() * 1.08 - 0.24) * w),
          y = Math.floor(pos * h);
        const width = Math.round((0.11 + 0.42 * rnd()) * w);
        c.globalAlpha = Math.min(0.91, level * (0.65 + rnd() * 0.41));
        c.drawImage(
          snow,
          Math.floor(rnd() * 320),
          Math.floor(rnd() * 62),
          640,
          9,
          x,
          y - 1,
          width,
          5,
        );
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
    }
    // Fine horizontal dropouts occur in clusters, with a bright leading edge.
    for (let j = 0; j < 7; j++) {
      const y = Math.floor(h * (j === 0 ? head : j === 1 ? fault : j === 2 ? 0.025 : rnd()));
      const x = rnd() * 0.97 * w,
        span = (0.065 + 0.36 * rnd()) * w;
      c.globalAlpha = limit(level * (j < 3 ? 0.91 : 0.42), 0, 1);
      c.drawImage(snow, (rnd() * 380) | 0, (rnd() * 71) | 0, 989, 3, 0, y, w, 3);
      c.fillStyle = j % 3 === 0 ? '#cfffee' : '#adcfe1';
      for (let k = 0; k < 11; k++) {
        const start = rnd();
        c.globalAlpha = Math.min(1, (1 - start) * level * (0.08 + rnd() * 0.47));
        c.fillRect(x + span * start, y + ((rnd() * 2) | 0), 1 + w * 0.033 * rnd() ** 3, 1);
      }
    }
    c.globalAlpha = Math.min(1, level * 0.53);
    c.drawImage(grain, (rnd() * 350) | 0, (rnd() * 160) | 0, 672, 480, 0, 0, w, h);
    c.restore();
  }
  return { resize, record, play };
}
