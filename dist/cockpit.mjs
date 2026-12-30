// Fixed canopy, machined edge trims and patina. Repaint on resize only.
export function cockpit(el, video) {
  const w = el.clientWidth,
    h = el.clientHeight;
  const d = Math.min(window.devicePixelRatio || 1.5, 2, Math.sqrt(1760000 / (w * h)));
  el.width = Math.round(w * d);
  el.height = Math.round(h * d);
  const c = el.getContext('2d');
  c.setTransform(d, 0, 0, d, 0, 0);
  let seed = 36501;
  const rnd = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  function shape(points, color, edge, width = 1) {
    c.beginPath();
    c.moveTo(...points[0]);
    for (let i = 1; i < points.length; i++) c.lineTo(...points[i]);
    c.closePath();
    c.fillStyle = color;
    c.fill();
    if (edge) {
      c.strokeStyle = edge;
      c.lineWidth = width;
      c.stroke();
    }
  }
  function line(x, y, X, Y, col, width = 1) {
    c.beginPath();
    c.moveTo(x, y);
    c.lineTo(X, Y);
    c.strokeStyle = col;
    c.lineWidth = width;
    c.stroke();
  }
  function bolt(x, y, r) {
    for (const [shift, size, col] of [
      [0.9, 1.08, '#6d8591'],
      [0, 1.05, '#050a10'],
      [0, 0.73, '#495e69'],
    ]) {
      c.beginPath();
      c.arc(x, y + shift, r * size, 0, Math.PI * 2);
      c.fillStyle = col;
      c.fill();
    }
    line(x - 0.47 * r, y + 0.4 * r, x + 0.47 * r, y - 0.4 * r, '#0c1921', 1.45);
  }
  function scar(x, y, W, H, count) {
    for (let i = 0; i < count; i++) {
      let u = x + rnd() * W,
        v = y + rnd() * H;
      line(
        u,
        v,
        u + Math.pow(rnd(), 6) * 12 + rnd(),
        v - rnd() * 1.3,
        rnd() > 0.5 ? '#ccedff40' : '#0207117a',
        0.5 + rnd(),
      );
    }
  }
  function hazard(x, y, count) {
    for (let j = 0; j < count; j++) {
      let u = x + j * 10;
      shape(
        [
          [u, y],
          [u + 5, y],
          [u + 9, y - 7],
          [u + 4, y - 7],
        ],
        j % 3 ? '#6597ab' : '#a3cbd7',
      );
    }
  }
  const scale = Math.min(1.45, Math.max(0.67, Math.min(w / 670, h / 480)));
  const W = w / scale,
    H = h / scale;
  const paint = c.createLinearGradient(0, 0, 30, 80);
  paint.addColorStop(0, '#162530');
  paint.addColorStop(0.4, '#415663');
  paint.addColorStop(0.68, '#253643');
  paint.addColorStop(1, '#0a131c');
  for (let hand of [1, -1]) {
    c.save();
    c.translate(hand === 1 ? 0 : w, 0);
    c.scale(hand * scale, scale);
    // Upper sill and side pillar.
    const corner = [
      [0, 0],
      [W * 0.5 + 0.5, 0],
      [W * 0.5 + 0.5, 5],
      [W * 0.33, 5],
      [W * 0.33 - 14, 11],
      [85, 11],
      [71, 18],
      [39, 18],
      [15, 49],
      [15, 100],
      [6, 138],
      [6, H],
      [0, H],
    ];
    shape(corner, '#071017', '#000b', 4);
    shape(
      [
        [0, 0],
        [W * 0.34, 0],
        [W * 0.33 - 14, 8],
        [82, 8],
        [68, 14],
        [36, 14],
        [11, 46],
        [11, 103],
        [4, 133],
        [4, H],
        [0, H],
      ],
      paint,
      '#6e8591',
    );
    line(33, 14, 10, 43, '#9ab6c6', 1.3);
    line(0, 57, 12, 57, '#040b10', 3);
    line(0, 102, 12, 102, '#040b10', 3);
    bolt(15, 15, 5.3);
    bolt(5, 73, 3);
    for (let j = 0; j < 6; j++) line(40 + 5 * j, 3, 37 + 5 * j, 10, '#060c11', 2.4);
    for (let i = 0; i < 4; i++) line(3, 125 + i * 12, 3, 131 + i * 12, '#849fac', 1.35);
    scar(0, 1, W * 0.31, 6, 190);
    scar(0, 0, 10, 120, 70);
    // The lower edge carries the ribbed metal grips and safety paint.
    c.translate(0, H);
    c.scale(1, -1);
    shape(
      [
        [0, 0],
        [W * 0.5 + 0.5, 0],
        [W * 0.5 + 0.5, 6],
        [W * 0.35, 6],
        [W * 0.35 - 16, 15],
        [92, 15],
        [73, 22],
        [38, 22],
        [17, 52],
        [17, 100],
        [7, 124],
        [0, 124],
      ],
      '#0d1a26',
      '#02060d',
      4,
    );
    shape(
      [
        [0, 0],
        [W * 0.37, 0],
        [W * 0.35 - 15, 12],
        [90, 12],
        [71, 18],
        [36, 18],
        [12, 48],
        [12, 96],
        [0, 121],
      ],
      paint,
      '#566d79',
    );
    shape(
      [
        [0, 0],
        [43, 0],
        [0, 53],
      ],
      '#243642',
      '#040911',
      2,
    );
    bolt(13, 16, 6.6);
    bolt(6, 63, 3.8);
    line(14, 48, 36, 19, '#9ab6c6', 1.5);
    for (let i = 0; i < 4; i++) line(4, 77 + i * 5, 10, 75 + i * 5, '#061018', 2.5);
    hazard(43, 13, Math.min(7, Math.floor((W * 0.35 - 69) / 10)));
    scar(0, 0, 15, 86, 75);
    scar(0, 0, W * 0.35, 11, 330);
    c.restore();
  }
  // Edge wear and dust stay fixed on the glass when the received image slips.
  if (video !== 'clean') {
    const strength = video === 'weak' ? 1 : 0.6;
    c.save();
    c.globalAlpha = strength;
    for (let side of [1, -1]) {
      c.save();
      c.translate(side === 1 ? 0 : w, 0);
      c.scale(side, 1);
      for (let i = 0; i < 88; i++) {
        const x = 4 * scale + rnd() ** 3 * w * 0.084,
          y = rnd() * h;
        const length = (1 + rnd() ** 7 * 48) * scale,
          dx = length * (0.15 + 0.65 * rnd());
        line(x, y, x + dx, y - length, '#01081275', 1.4);
        line(x + 1, y, x + dx + 1, y - length, '#b3e2e932', 0.7);
      }
      for (let i = 0; i < 210; i++) {
        const x = rnd() ** 3 * w * 0.28,
          y = rnd() * h;
        c.fillStyle = rnd() > 0.4 ? '#b4dce83b' : '#00051085';
        c.fillRect(x, y, 0.5 + rnd() ** 8 * 2.7, 0.6 + rnd() * 1.7);
      }
      // Worn enamel exposes bare metal along the inside lip.
      for (let edge of [0, h])
        for (let i = 0; i < 275; i++) {
          const x = rnd() * w * 0.49;
          const inset = (x < w * 0.33 ? 10 : 4) * scale;
          const y = edge + (edge ? -1 : 1) * (inset - 4 + rnd() * 4);
          const dx = rnd() ** 4 * 11 + 0.5;
          line(
            x,
            y,
            x + dx,
            y - rnd() * 1.8,
            rnd() > 0.45 ? '#bbd2d87a' : '#020914bd',
            rnd() * 1.4 + 0.35,
          );
        }
      c.restore();
    }
    const glass = c.createRadialGradient(
      w / 2,
      h / 2,
      0.22 * Math.min(w, h),
      w / 2,
      h / 2,
      Math.hypot(w, h) * 0.51,
    );
    glass.addColorStop(0, '#00061100');
    glass.addColorStop(0.79, '#04102211');
    glass.addColorStop(1, '#000812a8');
    c.fillStyle = glass;
    c.fillRect(0, 0, w, h);
    c.restore();
  }
  // The phosphor raster stays aligned to the monitor, independent of the video.

  const tile = document.createElement('canvas');
  tile.width = tile.height = 192;
  const t = tile.getContext('2d'),
    img = t.createImageData(192, 192);
  for (let i = 0; i < img.data.length; i += 4) {
    const value = rnd() > 0.5 ? 250 : 0;
    img.data[i] = img.data[i + 1] = img.data[i + 2] = value;
    img.data[i + 3] = rnd() ** 2 * 26;
  }
  t.putImageData(img, 0, 0);
  c.fillStyle = c.createPattern(tile, 'repeat');
  c.fillRect(0, 0, w, h);
  c.fillStyle = video === 'weak' ? '#01071450' : video === 'stable' ? '#01071436' : '#03122014';
  for (let i = 0; i < h; i += 3) c.fillRect(0, i, w, video === 'clean' ? 0.9 : 1.04);
  if (video !== 'clean') {
    c.fillStyle = '#60ffcd0b';
    for (let i = 1; i < h; i += 3) c.fillRect(0, i, w, 0.74);
    c.fillStyle = '#01061114';
    for (let i = 1; i < w; i += 3) c.fillRect(i, 0, 0.68, h);
  }
}

// Hand-cut display lettering. Line breaks cut through the heavy strokes
// like the breaks in a physical stencil on the aircraft.
const glyphs = {
  '’': 'M0 0H2.5V2.1L1 3.8H0L.8 2.1H0Z',
  A: 'M0 10V1.6L1.6 0H6.4L8 1.6V10H5.6V6.4H2.4V10ZM2.4 2V4.4H5.6V2Z',
  B: 'M0 0H6.7L8 1.3V4L7 5L8 6V8.7L6.7 10H0ZM2.4 2V4H5.5V2ZM2.4 6V8H5.5V6Z',
  C: 'M8 3.6H5.5V2.1H2.5V7.9H5.5V6.4H8V8.6L6.6 10H1.4L0 8.6V1.4L1.4 0H6.6L8 1.4Z',
  D: 'M0 0H6L8 2V8L6 10H0ZM2.5 2V8H5.5V2Z',
  E: 'M0 0H7.6V2H2.5V3.9H6.8V6H2.5V8H7.6V10H0Z',
  F: 'M0 0H7.8V2.2H2.5V4.1H7V6.2H2.5V10H0Z',
  G: 'M8 3.3H5.6V2H2.4V8H5.6V6.1H4V4.2H8V8.6L6.6 10H1.4L0 8.6V1.4L1.4 0H6.6L8 1.4Z',
  H: 'M0 0H2.5V3.9H5.5V0H8V10H5.5V6.1H2.5V10H0Z',
  I: 'M0 0H2.5V10H0Z',
  J: 'M5.5 0H8V8.5L6.5 10H1.4L0 8.6V5.8H2.5V7.9H5.5Z',
  K: 'M0 0H2.5V3.9H3.5L5.5 0H8.3L5.5 4.9L8.4 10H5.6L3.5 6H2.5V10H0Z',
  L: 'M0 0H2.5V7.8H7V10H0Z',
  M: 'M0 0H3L5 4.7L7 0H10V10H7.7V4.3L5.8 8.6H4.2L2.3 4.3V10H0Z',
  N: 'M0 0H2.5L5.7 5.7V0H8V10H5.5L2.3 4.3V10H0Z',
  O: 'M1.5 0H6.5L8 1.5V8.5L6.5 10H1.5L0 8.5V1.5ZM2.5 2.1V7.9H5.5V2.1Z',
  P: 'M0 0H6.6L8 1.4V5.4L6.6 6.8H2.5V10H0ZM2.5 2V4.8H5.5V2Z',
  R: 'M0 0H6.6L8 1.4V5L6.6 6.4H6.1L8.4 10H5.5L3.4 6.4H2.5V10H0ZM2.5 2V4.4H5.5V2Z',
  S: 'M8 3H5.55V2H2.45V3.7L6.7 4.15L8 5.45V8.65L6.65 10H1.35L0 8.65V7H2.45V8H5.55V6.25L1.3 5.8L0 4.5V1.35L1.35 0H6.65L8 1.35Z',
  T: 'M0 0H8V2.2H5.25V10H2.75V2.2H0Z',
  U: 'M0 0H2.5V7.9H5.5V0H8V8.6L6.6 10H1.4L0 8.6Z',
  V: 'M0 0H2.6L4.1 7L5.7 0H8.3L5.6 10H2.6Z',
  W: 'M0 0H2.5L3.2 6.6L4.7 0H6.8L8.1 6.6L9 0H11.4L9.7 10H6.9L5.7 4.4L4.4 10H1.6Z',
  X: 'M0 0H2.8L4.1 3L5.55 0H8.3L5.6 4.9L8.4 10H5.6L4.1 6.8L2.7 10H0L2.6 4.9Z',
  Y: 'M0 0H2.7L4.2 3.9L5.8 0H8.4L5.45 6.1V10H2.95V6.1Z',
  Z: 'M0 0H8V2L3.1 8H8V10H0V8L4.9 2H0Z',
  0: 'M1.5 0H6.5L8 1.5V8.5L6.5 10H1.5L0 8.5V1.5ZM2.5 2V8H5.5V2Z',
  7: 'M0 0H8V2L4.7 10H2L5.2 2H0Z',
};
export function stencil(el, title) {
  const str = title.toUpperCase();
  el.textContent = title;
  if ([...str].some((ch) => ch !== ' ' && !glyphs[ch])) return;
  let x = 0,
    paths = '';
  for (const ch of str) {
    if (ch === ' ') {
      x += 4.5;
      continue;
    }
    paths += '<path transform="translate(' + x + ')" d="' + glyphs[ch] + '"/>';
    x += ({ '’': 2.5, I: 2.5, L: 7, M: 10, W: 11.4 }[ch] || 8) + 1.55;
  }
  const width = x - 1.55;
  el.innerHTML =
    '<span>' +
    str +
    '</span><svg aria-hidden="true" viewBox="0 0 ' +
    width +
    ' 10" style="width:' +
    width / 10 +
    'em"><g fill-rule="evenodd">' +
    paths +
    '</g></svg>';
}
