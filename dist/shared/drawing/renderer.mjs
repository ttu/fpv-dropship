// Draws a frame: the sky, the scene of the level, the video signal and the marks for the pilot.
// It asks the level for its scene. "Drawing" in AGENTS.md describes what a scene contains.
import { drawImpact } from '../burst.mjs';
import { layoutState } from '../scale.mjs';
import { flightBars } from './instruments.mjs';
import { locator } from './marks.mjs';
import { surface } from './paint.mjs';
import { nightSky } from './sky.mjs';
import { displayScale, receiver } from './video.mjs';
import { aim, newView } from './view.mjs';

function resize(frame, mode = frame.mode, quality = frame.view.quality) {
  const { canvas, display, video, backdrop, view } = frame,
    w = Math.max(1, canvas.clientWidth),
    h = Math.max(1, canvas.clientHeight),
    dpr = displayScale({ w, h, dpr: window.devicePixelRatio || 1 }, mode, quality),
    wide = w > h;
  canvas.width = Math.round(w * dpr);
  canvas.height = Math.round(h * dpr);
  display.setTransform(dpr, 0, 0, dpr, 0, 0);
  const screen = video.resize(w, h, mode, quality),
    { width, height } = screen.canvas;
  backdrop.canvas.width = width;
  backdrop.canvas.height = height;
  backdrop.setTransform(width / w, 0, 0, height / h, 0, 0);
  backdrop.lineJoin = 'round';
  Object.assign(frame, { screen, mode, skyKey: null });
  Object.assign(view, { w, h, wide, quality, mid: w * 0.5, cy: wide ? h * 0.5 : h * 0.39 });
}
const inTwelfths = (n, f) => Math.round(n * f * 12);
// The sky needs much time and changes little between two frames. This text is the same as long as
// the last picture of the sky is good enough.
function skyKeyOf({ eye, f, F, playing }, scene) {
  return [
    playing,
    Math.round(Math.min(0.1, eye.y / 6500) * f * 2),
    inTwelfths(F[1], f),
    ...eye.q.map((n) => inTwelfths(n, f)),
    // Only the clouds of one level need this height. #87 can move it to `skyPhase` there.
    eye.y < 83,
    scene.skyPhase?.(eye),
    f,
  ].join(' ');
}
function drawSky(frame, scene) {
  const { view, backdrop, screen } = frame,
    key = skyKeyOf(view, scene);
  if (frame.skyKey !== key || frame.skyScene !== scene) {
    view.c = backdrop;
    (scene.sky ?? nightSky)(view);
    view.c = screen;
    frame.skyKey = key;
    frame.skyScene = scene;
  }
  view.c.drawImage(backdrop.canvas, 0, 0, view.w, view.h);
}
function roundLines(c) {
  c.lineJoin = 'round';
  c.lineCap = 'round';
}
function draw(frame, body, o, { playing, impact }) {
  const { view, video } = frame,
    { landedView, scene } = body.mission;
  if (frame.mode !== o.video || view.quality !== o.graphics) resize(frame, o.video, o.graphics);
  view.c = frame.screen;
  aim(view, layoutState(landedView && body.complete ? landedView(body) : body), o);
  Object.assign(view, { playing, impact });
  roundLines(view.c);
  drawSky(frame, scene);
  scene.draw(view);
  if (impact) drawImpact(view.c, view.w, view.h, impact);
  video.record();
}
// The start screen shows the last frame again with a new video signal. This needs no new step of
// the flight and no new picture of the level.
function present({ view, video, display }, time, o, state) {
  const { eye } = view,
    { scene, track } = eye.mission,
    crashed = state === 'crashed' || state === 'impact';
  video.play(time, !!scene.inCloud?.(eye), crashed);
  if (crashed) return;
  view.c = display;
  roundLines(display);
  if (track) locator(view, track[eye.next]);
  if (o.horizon === 'both') flightBars(display, view);
  scene.marks?.(view, state);
}
/**
 * The renderer for one canvas. Call `draw` for each new state of the flight, and then `present`
 * for each picture on the screen. `playing` is true during the flight, and `impact` is the
 * animation after a crash.
 */
export function renderer(canvas) {
  const display = canvas.getContext('2d', { alpha: false }),
    frame = {
      canvas,
      display,
      screen: display,
      video: receiver(display),
      view: newView(display),
      backdrop: surface(1, 1),
      mode: undefined,
      skyKey: null,
      skyScene: null,
    };
  return {
    resize: (video, graphics) => resize(frame, video, graphics),
    draw: (body, o, playing, impact) => draw(frame, body, o, { playing, impact }),
    present: (time, o, state) => present(frame, time, o, state),
  };
}
