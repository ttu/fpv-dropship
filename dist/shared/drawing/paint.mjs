// The colors and the small canvas tools that all drawing code shares.
export const tau = 2 * Math.PI;
/** A list of random numbers that is the same each time. */
export const sequence = (seed) => () =>
  (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
export function surface(w, h) {
  const el = document.createElement('canvas');
  el.width = w;
  el.height = h;
  return el.getContext('2d');
}
/** `stops` has a place and a color in turn. */
export function gradient(g, stops) {
  for (let i = 0; i < stops.length; i += 2) g.addColorStop(stops[i], stops[i + 1]);
  return g;
}

// The lights on the way must look different from the cold light around them and from the red
// lights on obstacles.
export const mint = '#89ffc2',
  blue = '#71b3f2',
  ice = '#89dcef',
  amber = '#ffc05c',
  red = '#ff5948';
function haloTexture(rgb) {
  const c = surface(192, 192),
    steps = [0, 'b0', 0.09, '72', 0.25, '32', 0.55, '10', 1, '00'],
    light = gradient(
      c.createRadialGradient(96, 96, 0, 96, 96, 96),
      steps.map((step, i) => (i % 2 ? rgb + step : step)),
    );
  c.beginPath();
  c.arc(96, 96, 96, 0, tau);
  c.fillStyle = light;
  c.fill();
  return c.canvas;
}
/** The soft light around a lamp, for each color. It needs a page, so call it from there. */
export const haloTextures = () => ({
  [mint]: haloTexture('#59ffa4'),
  [blue]: haloTexture('#4997ff'),
  [ice]: haloTexture('#6adfff'),
  [amber]: haloTexture('#ffac41'),
  [red]: haloTexture('#ff3921'),
});

// Objects that are far away fade into the night haze. One color for each step makes no new
// strings in a frame.
export const hazeSteps = 14;
const hazeLength = 60,
  haze = { side: '#1b3a4b', front: '#1f4153', top: '#1b3a4b', edge: '#386579' };
const channels = (color) => [1, 3, 5].map((i) => parseInt(color.slice(i, i + 2), 16));
function mixed(color, to, part) {
  const mix = channels(color).map((v, n) => Math.round(v + (to[n] - v) * part));
  return 'rgb(' + mix.join(',') + ')';
}
/** The colors of the parts of an object, for each step of the haze. */
export const hazed = (colors) =>
  Array.from({ length: hazeSteps }, (_, i) =>
    Object.fromEntries(
      Object.entries(colors).map(([part, color]) => [
        part,
        mixed(color, channels(haze[part]), i / (hazeSteps - 1)),
      ]),
    ),
  );
export const shades = (side, front, top, edge) => hazed({ side, front, top, edge });
/** The step of the haze at the distance `d`. */
export const hazeStep = (d) => Math.min(hazeSteps - 1, Math.floor(d / hazeLength));
