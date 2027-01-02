import { layoutState, metresText, courseScale } from './shared/scale.mjs';
import { chases } from './missions/courier/chases.mjs';
import { courierAt } from './missions/courier/route.mjs';
import { rockWarning } from './missions/valley/rocks.mjs';
import { bendCue } from './missions/valley/cue.mjs';
import { canyonTurn } from './missions/descent/route.mjs';
import { shotLead } from './shared/defence.mjs';
import { boardingCue } from './missions/carrier/rules.mjs';
import { gapTiming } from './missions/carrier/traffic.mjs';
import { areaWarning } from './shared/bounds.mjs';
import { beginImpact, beginBreach, advanceImpact } from './shared/impact.mjs';
import { compass, gyro } from './shared/drawing/instruments.mjs';
import { cockpit, stencil } from './cockpit.mjs';
import { clock, remaining } from './shared/clock.mjs';
import { station } from './shared/outpost.mjs';
import { clearance, terrainWarning } from './shared/terrain.mjs';
import { cliffWarning } from './missions/valley/warnings.mjs';
import { descentCue } from './missions/descent/cue.mjs';
import { flightPhase } from './missions/descent/sky.mjs';
import { navigation, distance } from './shared/navigation.mjs';
import { approach } from './shared/target.mjs';
import { practiceCue } from './missions/pad/cue.mjs';
import {
  missions,
  failedFlightTip,
  levels,
  campaign,
  practice,
  hasObjective,
  nextFlight,
  missionCopy,
} from './missions/index.mjs';
import { step, axesFor, rates, advance } from './shared/flight.mjs';
import { clamp } from './shared/numbers.mjs';
import { spawn } from './shared/spawn.mjs';
import { moveStick } from './keyboard.mjs';
import {
  advanceSetup,
  beginSetup,
  confirmEdges,
  confirmMiddle,
  controllerFor,
  controllerName,
  flySticks,
  isRadio,
  isStandardGamepad,
  loadControllers,
  newThrottle,
  newWatch,
  pushCount,
  pushedChannel,
  readSticks,
  setupSticks,
  setupType,
  throttleCue,
  usablePads,
  watchControllers,
  withController,
} from './gamepad.mjs';
import { preset, ranges, rateLimits, loadSettings } from './settings.mjs';
import {
  bestScores,
  eraseAllScores,
  eraseScore,
  flightScore,
  loadScores,
  recordScore,
  scoreKind,
  scoreKinds,
  scoresKey,
} from './scores.mjs';
import { patientTime, rescues } from './missions/rescue/trip.mjs';
import { rescueCue } from './missions/rescue/cue.mjs';
import { addPoints, earnsPoints } from './shared/points.mjs';
import { frameClock } from './shared/drawing/video.mjs';
import { renderer } from './shared/drawing/renderer.mjs';
const $ = (id) => document.getElementById(id),
  deck = $('deck'),
  panel = $('panel');
const copy = (o) => JSON.parse(JSON.stringify(o)),
  storeName = 'vector.flight.1',
  controllersKey = 'vector.controllers';
function read(key, fallback) {
  try {
    return JSON.parse(localStorage.getItem(key)) ?? fallback;
  } catch {
    return fallback;
  }
}
function save(key, data) {
  try {
    localStorage.setItem(key, JSON.stringify(data));
  } catch {
    // The game still works when the browser blocks storage.
  }
}
function remove(key) {
  try {
    localStorage.removeItem(key);
  } catch {
    // The browser blocks storage, so there is nothing to remove.
  }
}
const store = { read, save, remove };
const motion = matchMedia('(prefers-reduced-motion: reduce)');
let opt = loadSettings(read(storeName, {}));
const requested = new URLSearchParams(location.search).get('mission');
if (Object.hasOwn(missions, requested)) opt.course = requested;
const requestedLevel = Number(new URLSearchParams(location.search).get('level'));
if (levels[requestedLevel - 1]) opt.level = requestedLevel;
// The warning counts as shown from the first load, also when the player does not launch.
deck.classList.toggle('warn', !read('vector.warned', false));
save('vector.warned', true);
let sim = spawn(missions[opt.course], opt),
  state = 'ready',
  impact = null,
  padAxes,
  toastId;
let elapsed = 0,
  // The settings can change before a flight ends, so keep what it was flown with.
  flightKind = scoreKind(opt),
  lastResult = null,
  previous = null,
  redraw = true,
  rafId = null,
  idleTimer;
const view = renderer($('world')),
  nav = compass($('bearing')),
  att = gyro($('gyro'));
const sides = [$('left'), $('right')],
  pads = sides.map((el) => ({
    el,
    knob: el.querySelector('.handle'),
    dial: el.querySelector('.dial'),
    pointer: null,
  })),
  keys = new Map(); // the hold time of each pressed key, for moveStick
const watch = newWatch();
let controllers = loadControllers(read(controllersKey, [])),
  throttle = newThrottle(),
  flown = null, // the type and the stick positions of the controller that flies, read once per frame
  waiting = false, // The toast shows where to move the throttle stick.
  polling = false,
  setup = null,
  shownController = null; // its index, in the settings
function msg(text, ms = 1750) {
  clearTimeout(toastId);
  $('toast').textContent = text;
  $('toast').classList.remove('waiting');
  if (text) toastId = setTimeout(() => msg(''), ms);
}
function format(t) {
  const ticks = Math.floor(t * 100),
    two = (x) => String(x).padStart(2, '0');
  return (
    two(Math.floor(ticks / 6000)) + ':' + two(Math.floor(ticks / 100) % 60) + '.' + two(ticks % 100)
  );
}
const numbers = new Intl.NumberFormat('en');
const formatPoints = (points) => numbers.format(Math.floor(points)) + ' pts';
const pointsResult = (body) => formatPoints(body.points) + ' in ' + format(body.time);
let context,
  gain,
  tones = [],
  sound = false;
function toggleAudio() {
  try {
    if (!context) {
      context = new (window.AudioContext || window.webkitAudioContext)();
      gain = context.createGain();
      gain.gain.value = 0;
      const filter = context.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 1050;
      gain.connect(filter).connect(context.destination);
      for (let i = 0; i < 4; i++) {
        let motor = context.createOscillator();
        motor.type = 'sawtooth';
        motor.connect(gain);
        motor.start();
        tones.push(motor);
      }
    }
    sound = !sound;
    if (sound) context.resume();
    $('speaker')
      .querySelector('use')
      .setAttribute('href', sound ? '#sound' : '#mute');
    $('speaker').title = sound ? 'Mute motor sound' : 'Turn on motor sound';
    $('speaker').setAttribute('aria-label', $('speaker').title);
    audio();
    msg(sound ? 'Motor sound on' : 'Motor sound off');
  } catch {
    msg('Audio unavailable');
  }
}
function impactSound(fatal = false) {
  if (!sound || !context) return;
  const t = context.currentTime,
    pulse = context.createOscillator(),
    amp = context.createGain();
  if (fatal) {
    const buffer = context.createBuffer(
      1,
      Math.floor(context.sampleRate * 1.35),
      context.sampleRate,
    );
    const noise = buffer.getChannelData(0);
    for (let i = 0; i < noise.length; i++) {
      const age = i / context.sampleRate;
      const echo = age > 0.54 ? 0.42 * Math.exp(-6 * (age - 0.54)) : 0;
      noise[i] = (Math.random() * 2 - 1) * (Math.exp(-4.3 * age) + echo);
    }
    const blast = context.createBufferSource(),
      filter = context.createBiquadFilter(),
      volume = context.createGain();
    blast.buffer = buffer;
    volume.gain.value = 0.48;
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(3400, t);
    filter.frequency.exponentialRampToValueAtTime(115, t + 1.25);
    blast.connect(filter).connect(volume).connect(context.destination);
    blast.start(t);
  }
  pulse.type = 'triangle';
  pulse.frequency.setValueAtTime(620, t);
  pulse.frequency.exponentialRampToValueAtTime(42, t + 0.17);
  amp.gain.setValueAtTime(0.001, t);
  amp.gain.linearRampToValueAtTime(0.29, t + 0.009);
  amp.gain.exponentialRampToValueAtTime(0.001, t + 0.31);
  pulse.connect(amp);
  amp.connect(context.destination);
  pulse.start(t);
  pulse.stop(t + 0.32);
}
function audio() {
  if (!context) return;
  const time = context.currentTime;
  gain.gain.setTargetAtTime(
    sound && state === 'flying' ? 0.014 + sim.motor * 0.019 : 0,
    time,
    0.025,
  );
  if (!sound || state !== 'flying') return;
  const speed = 88 + sim.motor * 444;
  const mix = [
    sim.r + sim.p - sim.yaw,
    sim.r - sim.p + sim.yaw,
    -sim.r + sim.p + sim.yaw,
    -sim.r - sim.p - sim.yaw,
  ];
  tones.forEach((v, i) =>
    v.frequency.setTargetAtTime(
      Math.max(60, speed * (0.983 + i * 0.011) + mix[i] * 5),
      time,
      0.018,
    ),
  );
}
function change(to) {
  if (to !== 'impact' && to !== 'crashed') impact = null;
  state = to;
  throttle = newThrottle();
  deck.dataset.state = to;
  $('tune').disabled = to === 'impact';
  if (to !== 'flying') {
    for (let p of pads) release(p);
    keys.clear();
    sim.input.pitch = sim.input.roll = sim.input.yaw = 0;
  } else if (sound) context.resume();
  brief();
  nav.resize();
  previous = null;
  elapsed = 0;
  audio();
  refresh();
}
function newFlight() {
  sim = spawn(missions[opt.course], opt);
  flightKind = scoreKind(opt);
}
function clearResult() {
  lastResult = null;
  $('bests').hidden = true;
}
function reset(report = true) {
  // A crash or a finish already gave its score.
  if (state === 'flying' || state === 'paused') scoreFlight();
  // The points of a flight stay on the start screen until the next launch.
  if (!earnsPoints(missions[opt.course]) || flightKind.course !== opt.course) clearResult();
  newFlight();
  change('ready');
  msg(report && !lastResult ? 'Flight reset' : '');
}
function start() {
  if (state === 'impact' || panel.open || $('picker').open) return;
  if (state === 'complete' && missions[opt.course].id) {
    const next = nextFlight(opt.course, opt.level);
    selectMission(next.course, next.level);
    return;
  }
  if (state === 'crashed' || state === 'complete') newFlight();
  if (state !== 'flying') {
    deck.classList.remove('warn');
    if (state !== 'paused') clearResult();
    msg('');
    change('flying');
  }
}
function pause() {
  if (state === 'flying') change('paused');
}
$('suspend').onclick = pause;
$('go').onclick = start;
$('restart').onclick = () => reset();
$('speaker').onclick = toggleAudio;
if (document.fullscreenEnabled) {
  const b = $('full');
  b.hidden = false;
  b.onclick = async () => {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await document.documentElement.requestFullscreen();
    } catch {
      msg('Fullscreen unavailable');
    }
  };
  document.addEventListener('fullscreenchange', () => {
    b.querySelector('use').setAttribute('href', document.fullscreenElement ? '#shrink' : '#expand');
    b.title = document.fullscreenElement ? 'Exit fullscreen' : 'Fullscreen';
    b.setAttribute('aria-label', b.title);
    resize();
  });
}
function measure() {
  const w = deck.clientWidth,
    h = deck.clientHeight,
    landscape = w > h;
  document.documentElement.style.setProperty(
    '--scale',
    Math.min(opt.travel / 100, landscape ? 1.26 : 1.04),
  );
  for (const p of pads) {
    let rect = p.dial.getBoundingClientRect();
    p.cx = rect.x + rect.width / 2;
    p.cy = rect.y + rect.height / 2;
    p.radius = rect.width * 0.386 * Math.max(1, opt.travel / 100 / (landscape ? 1.26 : 1.04));
    p.display = rect.width * 0.386;
  }
}
function resize() {
  measure();
  view.resize(opt.video, opt.graphics);
  nav.resize();
  att.resize();
  cockpit($('frame'), opt.video);
  for (const p of pads) release(p);
  refresh();
}
const axisKeys = {
  thr: ['W', 'S'],
  yaw: ['A', 'D'],
  pitch: ['↑', '↓'],
  roll: ['←', '→'],
};
function layout() {
  deck.dataset.video = opt.video;
  $('gyro').style.visibility = opt.horizon === 'off' ? 'hidden' : 'visible';
  padAxes = axesFor(opt.mode);
  $('modeTag').textContent = 'MODE ' + opt.mode;
  $('slow').textContent = opt.speed === 1 ? '' : opt.speed + '×';
  const label = (x) => (x === 'thr' ? 'THROTTLE' : x.toUpperCase());
  for (let side = 0; side < 2; side++) {
    const p = pads[side];
    p.x = padAxes[side * 2];
    p.y = padAxes[side * 2 + 1];
    p.el.querySelector('.caption').innerHTML = label(p.y) + '<span>/</span>' + label(p.x);
    p.el.querySelector('.keys').innerHTML = [p.y, p.x]
      .map((axis) => `<div><kbd>${axisKeys[axis].join('</kbd><kbd>')}</kbd>${label(axis)}</div>`)
      .join('');
    const vert = 'M49 4h2v7h-2zM49 89h2v7h-2zM4 49h7v2H4zM89 49h7v2h-7z';
    p.dial.querySelector('svg')?.remove();
    p.dial.insertAdjacentHTML(
      'beforeend',
      '<svg viewBox="0 0 100 100"><path fill="var(--signal)" d="' +
        vert +
        '"/><circle cx="50" cy="50" r="1" fill="var(--paper)"/></svg>',
    );
  }
  measure();
  att.resize();
  refresh();
}
function release(p) {
  if (p.pointer === null) return;
  p.pointer = null;
  p.el.classList.remove('active');
  sim.input[p.x] = 0;
  if (p.y !== 'thr') sim.input[p.y] = 0;
}
function control(p, e) {
  const i = sim.input;
  i[p.x] = clamp((e.clientX - p.ox) / p.radius, -1, 1);
  let y = clamp((p.oy - e.clientY) / p.radius, -1, 1);
  i[p.y] = p.y === 'thr' ? (1 + y) * 0.5 : y;
}
deck.addEventListener('pointerdown', (e) => {
  if (
    e.target.closest('button') ||
    e.button !== 0 ||
    panel.open ||
    $('picker').open ||
    (state !== 'ready' && state !== 'flying')
  )
    return;
  const p = pads[+(e.clientX >= deck.clientWidth / 2)];
  if (p.pointer !== null || e.clientY < Math.min(p.cy - p.radius - 32, deck.clientHeight * 0.3))
    return;
  if (state === 'ready' && Math.hypot(e.clientX - p.cx, e.clientY - p.cy) > p.radius * 1.77) return;
  e.preventDefault();
  deck.setPointerCapture(e.pointerId);
  if (state === 'ready') start();
  p.pointer = e.pointerId;
  p.el.classList.add('active');
  const relative = opt.input === 'relative';
  p.ox = relative ? e.clientX : p.cx;
  p.oy = relative ? e.clientY + (p.y === 'thr' ? sim.input.thr * 2 - 1 : 0) * p.radius : p.cy;
  control(p, e);
});
deck.addEventListener('pointermove', (e) => {
  const p = pads.find((p) => p.pointer === e.pointerId);
  if (!p) return;
  e.preventDefault();
  control(p, e);
});
function endPointer(e) {
  const p = pads.find((p) => p.pointer === e.pointerId);
  if (p) release(p);
}
for (const ev of ['pointerup', 'lostpointercapture', 'pointercancel'])
  deck.addEventListener(ev, endPointer);
document.addEventListener('contextmenu', (e) => {
  if (!panel.open) e.preventDefault();
});
window.addEventListener('blur', pause);
document.addEventListener('visibilitychange', () => {
  if (document.hidden) pause();
});
window.addEventListener('resize', resize);
window.addEventListener('orientationchange', pause);
const commands = [
  'ArrowUp',
  'ArrowDown',
  'ArrowLeft',
  'ArrowRight',
  'KeyW',
  'KeyS',
  'KeyA',
  'KeyD',
  'ShiftLeft',
  'ShiftRight',
];
// A mouse click also moves the focus, so the game records if Tab was the last to move it.
let tabbed = false;
window.addEventListener('pointerdown', () => (tabbed = false), true);
function tabbedToButton() {
  const el = document.activeElement;
  // Launch and Pause disappear after a press, but can keep the focus until the next frame.
  return tabbed && el.matches('button') && el.getClientRects().length > 0;
}
window.addEventListener('keydown', (e) => {
  if (panel.open || $('picker').open || e.altKey || e.ctrlKey || e.metaKey) return;
  if (e.code === 'Tab') {
    tabbed = true;
    return;
  }
  if (e.code === 'Space') {
    if (tabbedToButton()) return;
    e.preventDefault();
    if (!e.repeat) state === 'flying' ? pause() : start();
    return;
  }
  if (e.code === 'KeyR') {
    if (!e.repeat) reset();
    return;
  }
  if (e.code === 'Escape') {
    pause();
    return;
  }
  if (!commands.includes(e.code)) return;
  e.preventDefault();
  tabbed = false;
  if (state === 'ready') start();
  if (state === 'flying' && !keys.has(e.code)) keys.set(e.code, 0);
});
window.addEventListener('keyup', (e) => keys.delete(e.code));
function keyboard(dt) {
  for (const p of pads) {
    if (p.pointer !== null) continue;
    moveStick(sim.input, p.x, keys, dt);
    moveStick(sim.input, p.y, keys, dt);
  }
}
function moveSticks(dt) {
  if (flown) flySticks(sim.input, flown.type, flown.values, throttle, opt, sim.ground);
  else keyboard(dt);
}
function connectedControllers() {
  try {
    return usablePads(navigator.getGamepads?.() ?? []);
  } catch {
    // A page inside another site can block controllers. Touch and keyboard still work.
    return [];
  }
}
function announce(controller) {
  if (!controller.sticks) msg('Set up controller in settings', 5000);
  else msg(controller.type === 'gamepad' ? 'Gamepad ready' : 'RC transmitter ready');
}
function pressController(action) {
  if (action === 'reset') reset();
  else if (state !== 'flying') start();
  else if (action === 'toggle') pause();
}
function readControllers() {
  const found = connectedControllers(),
    last = watch.active,
    busy = keys.size > 0 || pads.some((p) => p.pointer !== null);
  const { connected, lost, actions } = watchControllers(watch, found, controllers, busy);
  if (watch.active !== last) throttle = newThrottle();
  const active = found.find((controller) => controller.index === watch.active);
  flown = null;
  if (active) {
    const controller = controllerFor(controllers, active);
    flown = { type: controller.type, values: readSticks(active, controller, padAxes) };
  }
  if (lost) {
    pause();
    msg('Controller disconnected');
  }
  for (const controller of connected) announce(controllerFor(controllers, controller));
  if (document.hasFocus() && !document.querySelector('dialog[open]'))
    actions.forEach(pressController);
  if (panel.open) showControllers(found);
}
// The main loop reads the controllers during a flight. This loop reads them on all other screens.
function pollControllers() {
  polling = false;
  if (state !== 'flying') readControllers();
  if (watch.seen.size || connectedControllers().length) startPolling();
}
function startPolling() {
  if (polling) return;
  polling = true;
  requestAnimationFrame(pollControllers);
}
window.addEventListener('gamepadconnected', startPolling);
function showThrottleCue() {
  const cue = flown ? throttleCue(sim.input, flown.type, flown.values, throttle) : '';
  if (cue && $('toast').textContent !== cue) {
    msg(cue);
    $('toast').classList.add('waiting');
  } else if (!cue && waiting) msg('');
  waiting = cue !== '';
}
function readout(id, value) {
  const el = $(id),
    next = String(value);
  if (el.textContent !== next) el.textContent = next;
}
function visibility(id, hidden) {
  const el = $(id);
  if (el.hidden !== hidden) el.hidden = hidden;
}
function telemetry(body) {
  const i = body.input;
  for (let p of pads) {
    let x = i[p.x],
      y = p.y === 'thr' ? 2 * i.thr - 1 : i[p.y];
    const transform = 'translate(' + x * p.display + 'px,' + -y * p.display + 'px)';
    if (p.transform !== transform) {
      p.knob.style.transform = transform;
      p.transform = transform;
    }
  }
  readout('thr', Math.round(i.thr * 100));
  const { height, range, kmh } = navigation(body);
  readout(
    'alt',
    height >= 1000
      ? (height / 1000).toFixed(height >= 100000 ? 0 : 1)
      : height.toFixed(height >= 100 ? 0 : 1),
  );
  readout('heightUnit', height >= 1000 ? 'km' : 'm');
  readout('vel', String(Math.round(kmh)));
  if (state === 'flying') hullDisplay(body);
  if (hasObjective(opt.course)) {
    if (state === 'flying') {
      instruments(range, layoutState(body), body);
      areaGuidance(areaWarning(body), terrainWarning(body));
      if (body.bump.goAround) {
        readout(
          'advice',
          opt.course === 'descent'
            ? 'Outside Pad 07 · Move onto pad'
            : body.bump.landingReason + ' · Lift above 1 m',
        );
        $('guidance').classList.add('fast');
        $('guidance').classList.remove('alarm');
      }
    }
    return;
  }
  const warning = state === 'flying' && terrainWarning(sim);
  const area = state === 'flying' && areaWarning(sim);
  visibility('guidance', !warning && !area);
  if (warning) {
    $('guidance').classList.add('fast');
    readout('range', '');
    readout('advice', 'Terrain · Climb');
  } else if (area) readout('range', '');
  areaGuidance(area, warning);
  readout('elapsed', format(sim.time - sim.last));
  visibility('tally', !earnsPoints(missions[opt.course]));
  readout('points', formatPoints(body.points));
  const gates = missions[opt.course].track;
  visibility('counter', !gates);
  if (gates)
    readout(
      'progress',
      String(sim.started ? sim.next || gates.length : 0).padStart(2, '0') + ' / ' + gates.length,
    );
}
function areaGuidance(cue, terrain) {
  if (!cue) return;
  // Low flight near a limit needs both warnings, so keep the terrain cue on the line above.
  if (terrain) readout('range', $('advice').textContent);
  $('guidance').classList.add('fast');
  $('guidance').classList.remove('alarm');
  readout('advice', cue);
}
function scheduleFrame() {
  if (rafId === null) rafId = requestAnimationFrame(loop);
}
function refresh() {
  clearTimeout(idleTimer);
  redraw = true;
  scheduleFrame();
}
motion.addEventListener('change', refresh);
$('picker').addEventListener('close', refresh);
const due = frameClock();
function loop(t) {
  rafId = null;
  if (state === 'flying') readControllers();
  if (state === 'flying') {
    elapsed += Math.min(0.1, (t - (previous ?? t)) / 1000) * opt.speed;
    previous = t;
    while (elapsed >= step) {
      moveSticks(step);
      const last = sim.next,
        hits = sim.defence?.hits,
        contacts = sim.bump.count;
      advance(sim, opt);
      addPoints(sim, step);
      elapsed -= step;
      if (
        !sim.crash &&
        (hits !== sim.defence?.hits || (contacts !== sim.bump.count && sim.bump.speed > 5))
      )
        impactSound();
      if (sim.complete) {
        scoreFlight();
        if (missions[opt.course].id) {
          const completions = read('vector.completed', {});
          completions[recordKey(opt.course, opt.level)] = true;
          save('vector.completed', completions);
        }
        if (opt.course === 'carrier') {
          impact = beginBreach(sim, motion.matches);
          impactSound(true);
          change('impact');
          previous = t;
        } else change('complete');
        break;
      }
      if (sim.crash) {
        scoreFlight();
        impact = beginImpact(sim, motion.matches);
        if (impact) {
          impactSound(true);
          msg('');
          change('impact');
          previous = t;
        } else change('crashed');
        break;
      }
      if (last === 0 && sim.next === 1 && sim.lap) {
        const best = bestLap();
        keepScore(sim.lap);
        msg((!best || best.value > sim.lap ? 'New best  ' : 'Lap  ') + format(sim.lap));
      }
    }
    if (state === 'flying') showThrottleCue();
    audio();
  } else if (state === 'impact') {
    const dt = Math.min(0.18, (t - previous) / 1000);
    previous = t;
    if (advanceImpact(impact, dt)) change(impact.boarded ? 'complete' : 'crashed');
  }
  // Always poll input and advance the fixed-step simulation above, even on
  // display refreshes that don't need a new camera image.
  if (state === 'flying' || state === 'impact') {
    if (!due(t, opt.graphics, redraw)) {
      scheduleFrame();
      return;
    }
    redraw = true;
  }
  if (redraw) {
    const body = impact?.body ?? sim;
    view.draw(body, opt, state === 'flying', impact);
    nav.draw(body);
    if (opt.horizon !== 'off') att.draw(body);
    telemetry(body);
    redraw = false;
  }
  view.present(motion.matches ? 0 : t / 1000, opt, state);
  if (state === 'flying' || state === 'impact') scheduleFrame();
  else if (
    state === 'ready' &&
    opt.video !== 'clean' &&
    !motion.matches &&
    !panel.open &&
    !$('picker').open
  ) {
    idleTimer = setTimeout(
      scheduleFrame,
      opt.graphics === 'eco' ? 250 : opt.graphics === 'balanced' ? 125 : 80,
    );
  }
}
const recordKey = (course, level) => (level === 1 ? course : course + '.' + level);
function brief() {
  const pos = layoutState(sim);
  const m = missionCopy(opt.course, opt.level, sim.scale),
    type = opt.course,
    failed = state === 'crashed',
    won = state === 'complete',
    hold = state === 'paused',
    toOutpost = !!missions[type].waypoint;
  deck.classList.toggle('guided', hasObjective(type));
  $('altLabel').textContent = type === 'carrier' ? 'RNG' : 'ALT';
  $('lostControl').textContent = impact?.boarded ? 'Boarding' : 'Control lost';
  deck.classList.toggle('drop', !!sim.defence);
  $('weather').hidden = !toOutpost || state !== 'flying';
  deck.classList.toggle('mountains', toOutpost);
  deck.classList.toggle('outpost', type === 'pad');
  $('defence').hidden = state !== 'flying' || !sim.defence;
  $('guidance').hidden = !hasObjective(type);
  $('guidance').classList.remove('alarm');
  const title = m.id ? 'Mission ' + m.id : 'Practice';
  const chapter = hasObjective(type)
    ? title + '  /  L' + opt.level + ' ' + levels[opt.level - 1]
    : title;
  $('chapter').textContent = failed
    ? 'Flight interrupted'
    : hold
      ? 'Flight paused'
      : won && m.id
        ? 'Mission complete'
        : chapter;
  if (failed) $('missionName').textContent = sim.crash;
  else stencil($('missionName'), won ? m.finish : m.name);
  let goal = m.task;
  if (hold && type === 'carrier' && m.seconds)
    goal = clock(m.seconds - sim.time) + ' until jump · Ram the hatch at ' + m.ram + '+ km/h.';
  if (hold && type === 'courier')
    goal = clock(m.seconds - sim.time) + ' left. Stay within ' + m.range + ' m of the leader.';
  if (hold && toOutpost)
    goal =
      clock(remaining(sim, missions[type].limits)) +
      (type === 'port'
        ? ' left. Follow the cyan diamond to the outpost.'
        : ' left. Follow the green lights through the passes to the outpost.');
  if (hold && type === 'rescue')
    goal = clock(patientTime(sim)) + ' left to reach the clinic with this patient.';
  if (hold && earnsPoints(missions[type])) goal = pointsResult(sim);
  if (failed) goal = failedFlightTip(sim, type);
  if (won && type === 'courier') {
    goal = 'Tracking complete · ' + clock(sim.time) + ' through the city';
  } else if (won && type === 'rescue') {
    const { patient } = sim.rescue;
    goal = (patient === 1 ? '1 patient' : patient + ' patients') + ' safe in ' + format(sim.time);
  } else if (won && type === 'carrier') {
    goal =
      sim.defence.cleared +
      '/' +
      sim.defence.gates.length +
      ' gates  ·  Hull ' +
      sim.defence.hull +
      '%  ·  ' +
      boardingCue(sim).closing +
      ' km/h at impact';
  } else if (won && toOutpost) {
    const left = clock(remaining(sim, missions[type].limits));
    goal = 'Outpost reached in ' + format(sim.time) + '  ·  ' + left + ' left';
  } else if (won && type === 'valley') {
    goal =
      format(sim.time) +
      '  ·  Hull ' +
      sim.defence.hull +
      '%  ·  ' +
      (sim.defence.hits === 0
        ? 'No enemy hits'
        : sim.defence.hits === 1
          ? '1 enemy hit'
          : sim.defence.hits + ' enemy hits');
  } else if (won && type === 'descent') {
    goal =
      sim.defence.cleared +
      '/' +
      sim.defence.gates.length +
      ' gates  ·  Hull ' +
      sim.defence.hull +
      '%  ·  ' +
      sim.touchdownSpeed.toFixed(1) +
      ' m/s down';
  } else if (won && type === 'pad') {
    const a = approach(pos);
    goal =
      a.speed.toFixed(1) +
      ' m/s down · ' +
      a.drift.toFixed(1) +
      ' m/s drift · ' +
      (a.offset * sim.scale).toFixed(1) +
      ' m from center';
  }
  $('objective').textContent = goal;
  $('firstFlight').textContent =
    type === 'free'
      ? 'New? Free flight is already selected.'
      : 'New? Start with Free flight practice.';
  $('go').querySelector('span').textContent = hold
    ? 'Resume'
    : failed
      ? 'Retry'
      : won && !m.id
        ? 'Practice again'
        : won
          ? type === campaign.at(-1)
            ? opt.level === levels.length
              ? 'Play again'
              : 'Next level'
            : 'Next mission'
          : 'Launch';
}
function hullDisplay(body) {
  const d = body.defence,
    b = body.bump,
    hull = (d ?? b).hull;
  visibility('defence', !d && hull === 100);
  if ($('defence').hidden) return;
  if ($('hull').textContent !== hull + '%') {
    readout('hull', hull + '%');
    Array.from($('cells').children).forEach((el, i) => {
      el.style.setProperty('--fill', clamp(hull - i * 25, 0, 25) * 4 + '%');
    });
    $('health').classList.toggle('critical', hull <= 25);
  }
  const shot = d && body.time - d.lastHit < 0.62;
  $('defence').classList.toggle('danger', !!(b.flash || d?.exposed || shot));
  let status = hull <= 25 ? 'CRITICAL' : 'DAMAGED';
  if (shot) status = 'HIT  −25%';
  else if (b.flash) status = 'IMPACT  −' + b.loss + '%';
  else if (d?.exposed)
    status = d.countdown <= shotLead ? 'INCOMING' : 'LOCK  ' + d.countdown.toFixed(1) + ' s';
  else if (
    opt.course === 'valley' ||
    (opt.course === 'descent' && body.y <= d.ceiling * body.scale)
  )
    status = 'RADAR CLEAR';
  else if (d)
    status =
      d.next < d.gates.length ? 'ON ROUTE' : opt.course === 'carrier' ? 'FINAL RUN' : 'ROUTE CLEAR';
  readout('radar', status);
}
function valleyGuidance(range, sim, body) {
  const d = sim.defence,
    { exit } = d;
  const agl = clearance(body),
    margin = 2.4 * sim.scale,
    risk = terrainWarning(body, margin),
    cliff = sim.ground ? '' : cliffWarning(body, margin);
  const rock = sim.ground ? '' : rockWarning(body, margin);
  let tip = bendCue(sim);
  if (exit.z - sim.z < 38 && Math.abs(exit.x - sim.x) < exit.halfWidth - 1)
    tip = 'Through the green gate';
  if (sim.fwd[2] < 0) tip = 'Turn back toward the exit';
  if (sim.y > d.ceiling - 2 && sim.vy > 0) tip = 'Near radar · Lower throttle';
  if (d.exposed) tip = 'Enemy lock · Descend now';
  if (risk && !sim.ground) tip = cliff || 'Rising ground · Climb';
  if (rock && !cliff) tip = rock;
  readout(
    'range',
    'EXIT ' +
      distance(range) +
      ' · AGL ' +
      agl.toFixed(1) +
      'm · GRID ' +
      metresText(sim.defence.ceiling * sim.scale) +
      'm',
  );
  readout('advice', tip);
  $('guidance').classList.toggle('fast', risk || !!rock || d.exposed || sim.y > d.ceiling - 2);
  $('guidance').classList.toggle('alarm', !!(cliff || rock));
}
function gateGuidance(tip, sim) {
  const d = sim.defence,
    next = d.gates[d.next];
  if (next) {
    const ahead = Math.max(0, next.z - sim.z) * sim.scale,
      eta = Math.min(7, ahead / Math.max(1, sim.vz));
    // Project the current velocity only for the cue. No steering is applied.
    const dx = next.x - sim.x - (eta * sim.vx) / sim.scale,
      dy = next.y - sim.y - (eta * sim.vy) / sim.scale;
    const time = sim.vz > 1 ? (ahead / sim.vz).toFixed(1) + 's' : 'TURN';
    readout(
      'range',
      flightPhase(sim.y) + ' · GATE ' + (d.next + 1) + '/' + d.gates.length + ' · ' + time,
    );
    if (sim.up[1] < 0.3) return tip;
    if (d.exposed && sim.time - d.lastGate < 1) return 'Gate missed · Clear next gate';
    if (sim.fwd[2] < 0) return 'Turn toward the gate';
    if (dy > next.halfHeight * 0.75) return 'Below path · Raise throttle';
    if (dy < -next.halfHeight * 0.75) return 'Above path · Lower throttle';
    const following = d.gates[d.next + 1];
    if (eta < 2 && following && Math.abs(dx) < next.halfWidth * 0.93)
      return following.x > next.x ? 'Next turn · Bank right' : 'Next turn · Bank left';
    if (Math.abs(dx) > next.halfWidth * 0.58)
      return dx > 0 ? 'Steer right to gate' : 'Steer left to gate';
    if (d.exposed) return 'Clear gate to break lock';
    if (d.next && sim.time - d.lastGate < 1) return 'Gate clear';
    if (sim.y < 70 && sim.vy < -7) return 'Slow descent · Raise throttle';
    return 'Hold course through gate';
  }
  if (d.exposed && sim.y > d.ceiling + 2 && sim.vy > -6)
    return 'Descend below ' + metresText(sim.defence.ceiling * sim.scale) + ' m to evade';
  if (
    !d.missed &&
    sim.time - d.lastGate < 1.1 &&
    !/Brake|Raise|Reduce|Slow|Climb|Recover/.test(tip)
  )
    return 'Gates clear · Find Pad 07';
  return tip;
}
function meridianGuidance(range, sim, body) {
  const { mission } = sim,
    wind = mission.wind(body),
    left = remaining(sim, mission.limits);
  const { dy, dist } = approach(sim);
  readout('deadline', clock(left));
  $('deadline').classList.toggle('urgent', left <= 10);
  readout('wind', 'WIND ' + Math.round(wind.speed * 3.6) + ' km/h');
  const direction = Math.atan2(wind.vx, wind.vz) - Math.atan2(sim.fwd[0], sim.fwd[2]);
  $('drift').style.transform = 'rotate(' + direction + 'rad)';
  $('air').classList.toggle('urgent', wind.shear > 0.07 || wind.exposure > 0.38);
  const goal = mission.waypoint(sim);
  readout(
    'range',
    goal === station
      ? 'Outpost · ' + distance(Math.hypot(range, dy * sim.scale))
      : 'First pass · ' + distance(Math.hypot(goal.x - sim.x, goal.z - sim.z) * sim.scale),
  );
  const rock = terrainWarning(body);
  let cue = '';
  if (rock) cue = 'Terrain · Climb or turn';
  else if (wind.shear > 0.75) cue = 'Jet stream · Strong turbulence';
  else if (wind.shear > 0.07) cue = 'High wind · Descend';
  else if (wind.exposure > 0.38) cue = 'Gusts · Clear the slope';
  else if (dist < 95)
    cue =
      Math.abs(dy) > 12 ? (dy > 0 ? 'Climb' : 'Descend') + ' to the beacon' : 'Close on the beacon';
  else if (wind.exposure > 0.18) cue = 'Rising wind';
  readout('advice', cue);
  $('guidance').classList.toggle('fast', rock || wind.shear > 0.07 || wind.exposure > 0.38);
}
function convoyGuidance(sim) {
  const { run, next, aim, closing } = boardingCue(sim);
  const short = closing < run.ram,
    d = sim.defence;
  const missed = d.missed && sim.time - d.lastGate < 1.2;
  const gap = gapTiming(aim, sim.time);
  if (run.seconds) {
    const left = run.seconds - sim.time;
    readout('radar', 'JUMP ' + clock(left));
    $('defence').classList.toggle(
      'danger',
      left < 10 || sim.time - d.lastHit < 0.62 || sim.bump.flash > 0,
    );
  }
  $('guidance').classList.toggle('fast', missed || (next < 0 && short) || !!(gap && !gap.open));
  if (next < 0) {
    readout('range', 'Closing ' + closing + ' / ' + run.ram + ' km/h');
    readout(
      'advice',
      short
        ? 'Pitch forward · Add throttle'
        : run.seconds
          ? 'Lead the moving hatch'
          : 'Ram the amber hatch',
    );
  } else {
    const behind = run.seconds && sim.vz * (run.seconds - sim.time) < (run.end - sim.z) * sim.scale;
    readout(
      'range',
      'Gate ' +
        (next + 1) +
        '/' +
        run.gates.length +
        ' · ' +
        distance((aim.z - sim.z) * sim.scale) +
        (behind ? ' · Behind pace' : ''),
    );
    if (sim.fwd[2] < 0) readout('advice', 'Turn toward the gate');
    else if (gap) {
      const eta = sim.vz > 0 ? ((aim.z - sim.z) * sim.scale) / sim.vz : Infinity;
      const arrival = eta < 100 ? 'ETA ' + eta.toFixed(1) + 's' : 'Pitch forward';
      readout(
        'advice',
        gap.missed
          ? 'Gap closed · Avoid the hull'
          : !Number.isFinite(gap.seconds)
            ? 'Passage clear · ' + arrival
            : (gap.open ? 'Closes in ' : 'Opens in ') + gap.seconds.toFixed(1) + 's · ' + arrival,
      );
    } else {
      readout(
        'advice',
        sim.vz < 1
          ? 'Pitch forward to accelerate'
          : sim.time - d.lastGate < 1.2
            ? 'Gate clear'
            : 'Fly through the green gate',
      );
    }
  }
  if (missed) readout('advice', 'Gate missed · Hull −25%');
}
function rescueGuidance(range, sim) {
  const a = approach(sim),
    left = patientTime(sim),
    { stops, ceiling } = rescues[sim.level - 1];
  readout(
    'range',
    clock(left) +
      ' · Patient ' +
      (sim.rescue.patient + 1) +
      '/' +
      stops.length +
      ' · ' +
      distance(range),
  );
  const cue = rescueCue(sim, a, metresText(ceiling * sim.scale));
  readout('advice', cue);
  $('guidance').classList.toggle('fast', left <= 15 || /Brake|Slow|Descend/.test(cue));
}
function instruments(range, sim, body) {
  if (opt.course === 'courier') {
    const run = chases[sim.level - 1],
      left = Math.max(0, run.seconds - sim.time);
    const limit = run.range * sim.scale,
      closing = range < 9 * sim.scale,
      behind = range > limit * 0.8;
    readout(
      'range',
      clock(left) + ' · Leader ' + range.toFixed(1) + ' / ' + metresText(limit) + ' m',
    );
    readout(
      'advice',
      sim.launchDelay
        ? 'Accelerate · Leader leaves in ' + Math.ceil(sim.launchDelay) + ' s'
        : sim.lost
          ? 'Catch up · ' + Math.min(left, run.grace - sim.lost).toFixed(1) + ' s'
          : closing
            ? 'Too close · Brake'
            : behind
              ? 'Catch up · Near limit'
              : 'Tracking · ' +
                Math.round(courierAt(sim.time, sim.level).speed * 3.6 * sim.scale) +
                ' km/h',
    );
    $('guidance').classList.toggle('fast', closing || behind);
    return;
  }
  if (sim.mission.waypoint) {
    meridianGuidance(range, sim, body);
    return;
  }
  if (opt.course === 'rescue') {
    rescueGuidance(range, sim);
    return;
  }
  if (opt.course === 'carrier') {
    convoyGuidance(sim);
    return;
  }
  if (opt.course === 'valley') {
    valleyGuidance(range, sim, body);
    return;
  }
  const a = approach(sim);
  let tip;
  if (opt.course !== 'descent')
    readout(
      'range',
      a.offset < 30
        ? 'Down ' +
            a.speed.toFixed(1) +
            '/' +
            a.limit +
            ' · Drift ' +
            a.drift.toFixed(1) +
            '/' +
            a.driftLimit +
            ' m/s'
        : distance(range) + ' · Down ' + a.speed.toFixed(1) + ' m/s',
    );
  if (opt.course === 'descent') {
    tip = descentCue(sim, a);
    if (!sim.defence.gates[sim.defence.next]) {
      if (sim.y > 67)
        readout(
          'range',
          Math.round(clearance(body)) +
            ' m AGL  ·  ' +
            (sim.vy > 0 ? 'Up ' : 'Down ') +
            Math.abs(sim.vy).toFixed(1) +
            ' m/s',
        );
      else if (a.offset >= 30)
        readout('range', 'Colony ' + distance(range) + '  ·  Down ' + a.speed.toFixed(1) + ' m/s');
      else
        readout('range', 'Down ' + a.speed.toFixed(1) + ' · Drift ' + a.drift.toFixed(1) + ' m/s');
    }
    tip = gateGuidance(tip, sim);
  } else tip = practiceCue(sim, a, opt.hover);
  const danger = terrainWarning(body);
  const turn = danger && opt.course === 'descent' && canyonTurn(sim);
  if (danger) tip = 'Terrain · ' + (turn || 'Climb');
  $('guidance').classList.toggle('alarm', !!turn);
  $('guidance').classList.toggle(
    'fast',
    danger ||
      sim.defence?.exposed ||
      (a.tilted && a.dist < 44) ||
      (opt.course === 'descent'
        ? /Recover|Raise|Reduce|Brake|Slow|Climb/.test(tip)
        : a.fast && a.dist < 44),
  );
  readout('advice', tip);
}
function selectMission(type, level = opt.level) {
  opt.course = type;
  opt.level = level;
  // File readers may use about:blank, custom schemes or sandboxed frames.
  // A failed bookmark update must never prevent changing missions.
  if (location.protocol === 'https:' || location.protocol === 'http:') {
    try {
      const current = new URL(location.href);
      current.searchParams.set('mission', type);
      current.searchParams.set('level', level);
      history.replaceState(null, '', current);
    } catch {
      // Keep the old address.
    }
  }
  save(storeName, opt);
  reset(false);
  $('picker').close();
}
function pickLevel(level) {
  const completed = read('vector.completed', {});
  for (const [i, b] of [...$('levels').children].entries())
    b.setAttribute('aria-pressed', String(level === i + 1));
  $('levelInfo').textContent = [
    'Wide gates, gentler turns and more time between shots.',
    'Tighter bends, smaller gates and lower landing speeds.',
    'The narrowest pass, sharp turns and precision landings.',
  ][level - 1];
  for (const [id, courses] of Object.entries({ campaign, practice })) {
    $(id).replaceChildren();
    for (const key of courses) {
      const m = missionCopy(key, level, courseScale(opt)),
        b = document.createElement('button');
      b.classList.toggle(
        'selected',
        opt.course === key && (!hasObjective(key) || opt.level === level),
      );
      const done = m.id && completed[recordKey(key, level)] ? '<em>✓ Clear</em>' : '';
      b.innerHTML =
        '<span>' +
        (m.id || '◇') +
        '</span><b>' +
        m.name +
        done +
        '</b><p>' +
        m.brief +
        '</p>' +
        (m.tip ? '<small>' + m.tip + '</small>' : '');
      b.onclick = () => selectMission(key, level);
      $(id).append(b);
    }
  }
  $('choices').scrollTop = 0;
}
levels.forEach((name, i) => {
  const b = document.createElement('button');
  b.textContent = 'L' + (i + 1) + ' ' + name;
  b.onclick = () => pickLevel(i + 1);
  $('levels').append(b);
});
function showTab(tabs, id) {
  for (const item of $(tabs).children) {
    const shown = item.dataset.id === id;
    item.classList.toggle('selected', shown);
    item.setAttribute('aria-pressed', String(shown));
    $(item.dataset.id).hidden = !shown;
  }
  $(id).closest('.scroll').scrollTop = 0;
}
for (const tabs of ['tabs', 'flightTabs'])
  for (const b of $(tabs).children) b.onclick = () => showTab(tabs, b.dataset.id);
showTab('tabs', 'quad');
$('pick').onclick = () => {
  pickLevel(opt.level);
  showTab('flightTabs', campaign.includes(opt.course) ? 'campaign' : 'practice');
  $('picker').showModal();
};
$('back').onclick = () => $('picker').close();
const scoreCell = (label, value) => `<span><small>${label}</small> <b>${value || '–'}</b></span> `;
function bestCells(kind, scores) {
  const { today, week, ever } = bestScores(kind.course, scores, Date.now());
  // Three large numbers with a unit are too wide for a phone.
  const show = earnsPoints(missions[kind.course]) ? numbers.format : format;
  return (
    scoreCell('Today', today && show(today.value)) +
    scoreCell('7 days', week && show(week.value)) +
    scoreCell('Ever', ever && show(ever.value))
  );
}
function showResult(scores) {
  $('bests').innerHTML = lastResult.cells + bestCells(lastResult.kind, scores);
  $('bests').hidden = false;
}
function keepScore(value) {
  const kind = flightKind;
  const cells = earnsPoints(missions[kind.course])
    ? `<b class="flight">${pointsResult(sim)}</b> `
    : scoreCell(missions[kind.course].track ? 'Last lap' : 'Time', format(value));
  lastResult = { kind, cells };
  showResult(value ? recordScore(store, kind, value, Date.now()) : loadScores(store, kind));
}
function scoreFlight() {
  const value = flightScore(flightKind.course, sim);
  // A flight without points gives no score, but the player still sees its result.
  if (value || earnsPoints(missions[flightKind.course])) keepScore(value ?? 0);
}
function confirmErase(question, action) {
  $('question').textContent = question;
  $('erase').onclick = () => {
    $('confirm').close();
    action();
    if (lastResult) showResult(loadScores(store, lastResult.kind));
  };
  $('confirm').showModal();
}
const scoreDate = ({ at }) =>
  at === null
    ? 'No date'
    : new Date(at).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
function scoreRow(kind, score) {
  const row = document.createElement('li'),
    erase = document.createElement('button'),
    value = (earnsPoints(missions[kind.course]) ? formatPoints : format)(score.value),
    date = scoreDate(score);
  row.innerHTML = `<b>${value}</b><span>${date}</span>`;
  erase.textContent = 'Erase';
  erase.setAttribute('aria-label', `Erase ${value}, ${date}`);
  erase.onclick = () =>
    confirmErase(`Erase the score ${value} (${date})?`, () => {
      const section = row.closest('details'),
        index = [...row.parentNode.children].indexOf(row);
      eraseScore(store, kind, score);
      const next = scoreSection(kind);
      if (!next) {
        section.remove();
        if (!$('scoreList').children.length) listScores();
        $('closeScores').focus();
        return;
      }
      next.open = true;
      section.replaceWith(next);
      const buttons = next.querySelectorAll('li button');
      buttons[Math.min(index, buttons.length - 1)].focus();
    });
  row.append(erase);
  return row;
}
function scoreSection(kind) {
  const scores = loadScores(store, kind);
  if (!scores.length) return null;
  const { id, name } = missions[kind.course],
    section = document.createElement('details'),
    rows = document.createElement('ul');
  const level = hasObjective(kind.course)
    ? 'L' + kind.level + ' ' + levels[kind.level - 1] + ' · '
    : '';
  section.innerHTML =
    `<summary><b>${id} ${name}</b> <span>${level}${kind.topSpeed} km/h · ${kind.speed}×</span> ` +
    `<span class="bests">${bestCells(kind, scores)}</span></summary>`;
  rows.append(...scores.map((score) => scoreRow(kind, score)).reverse());
  section.append(rows);
  return section;
}
function listScores() {
  const list = $('scoreList'),
    current = scoresKey(scoreKind(opt));
  list.replaceChildren();
  let open = null;
  for (const kind of scoreKinds) {
    const section = scoreSection(kind);
    if (!section) continue;
    if (scoresKey(kind) === current) open = section;
    list.append(section);
  }
  $('eraseAll').disabled = !list.children.length;
  if (!list.children.length)
    list.innerHTML =
      '<p>No scores yet. Finish a mission, a landing or a lap, or fly low in Free flight.</p>';
  if (open) open.open = true;
  return open;
}
$('openScores').onclick = () => {
  const open = listScores();
  $('scores').showModal();
  $('scoreList').scrollTop = 0;
  open?.scrollIntoView({ block: 'start' });
};
$('closeScores').onclick = () => $('scores').close();
$('keep').onclick = () => $('confirm').close();
$('eraseAll').onclick = () =>
  confirmErase('Erase all scores of all flights? “Clear” marks and settings stay.', () => {
    eraseAllScores(store);
    listScores();
    $('closeScores').focus();
  });
for (const [key, text, min, max, step, unit] of ranges) {
  const e = document.createElement('div');
  e.className = 'field';
  e.innerHTML =
    '<label>' +
    text +
    '<output id="out-' +
    key +
    '"></output><input type="range" min="' +
    min +
    '" max="' +
    max +
    '" step="' +
    step +
    '" id="set-' +
    key +
    '"></label>';
  $(key === 'travel' || key === 'dead' ? 'touchRanges' : 'flightRanges').append(e);
  $('set-' + key).oninput = (ev) => {
    opt[key] = +ev.currentTarget.value;
    $('out-' + key).textContent = opt[key] + unit;
    if (key === 'travel') measure();
  };
}
let before;
const colors = ['#a8ffc6', '#85c4ff', '#d6dce7'];
function drawCurves() {
  const canvas = $('curves'),
    c = canvas.getContext('2d');
  canvas.width = 760;
  canvas.height = 276;
  const max = [0, 1, 2].map((a) => Math.round(rates(1, a, opt))),
    peak = Math.max(...max, 100);
  c.beginPath();
  for (let i = 0; i < 5; i++) {
    c.moveTo(i * 190, 0);
    c.lineTo(i * 190, 276);
    c.moveTo(0, i * 69);
    c.lineTo(760, i * 69);
  }
  c.strokeStyle = '#445966';
  c.lineWidth = 2;
  c.stroke();
  for (let a = 0; a < 3; a++) {
    c.beginPath();
    for (let j = 0; j <= 200; j++)
      c.lineTo((760 * j) / 200, 273 - (rates(j / 200, a, opt) / peak) * 266);
    c.strokeStyle = colors[a];
    c.setLineDash(a === 1 ? [10, 10] : []);
    c.lineWidth = 4;
    c.stroke();
  }
  $('maxRates').textContent = 'Full stick · ' + max.join(' / ') + ' °/s';
}
function rateTable() {
  const actual = opt.model === 'actual',
    cols = actual ? ['Center', 'Max', 'Expo'] : ['RC rate', 'Super', 'Expo'];
  $('table').innerHTML = '<span></span>' + cols.map((t) => '<span>' + t + '</span>').join('');
  ['Roll', 'Pitch', 'Yaw'].forEach((name, axis) => {
    const label = document.createElement('b');
    label.textContent = name;
    label.style.color = colors[axis];
    $('table').append(label);
    cols.forEach((text, j) => {
      let i = document.createElement('input');
      i.type = 'number';
      i.inputMode = actual && j !== 2 ? 'numeric' : 'decimal';
      i.setAttribute('aria-label', name + ' ' + text);
      const [lo, hi, st] = rateLimits[opt.model][j];
      i.min = lo;
      i.max = hi;
      i.step = st;
      i.value = opt[opt.model][axis][j];
      i.onchange = () => {
        let v = i.value === '' ? opt[opt.model][axis][j] : clamp(+i.value, lo, hi);
        const row = opt[opt.model][axis];
        row[j] = v;
        if (actual && row[1] < row[0]) {
          row[j] = row[1 - j];
        }
        i.value = row[j];
        drawCurves();
      };
      $('table').append(i);
    });
  });
  drawCurves();
}
function gestures() {
  const [x, y, z, t] = axesFor(opt.mode).map((a) => (a === 'thr' ? 'throttle' : a));
  $('axes').textContent =
    'Left stick controls ' + y + ' and ' + x + '. Right stick controls ' + t + ' and ' + z + '.';
  $('gesture').textContent =
    opt.input === 'relative'
      ? 'Drag from your first touch on either side. Pick the throttle back up anywhere without a jump.'
      : 'Each stick follows your finger’s position on its dial. Touch the throttle knob before moving.';
}
const channelAxis = (i) => axesFor(opt.mode)[i],
  axisName = (axis) => (axis === 'thr' ? 'throttle' : axis),
  channelName = (i) => axisName(channelAxis(i));
const pushText = (i) =>
  `Push the ${i < 2 ? 'left' : 'right'} stick ${i % 2 ? 'up' : 'to the right'}, all the way (${channelName(i)}).`;
const throttleChannel = () => axesFor(opt.mode).indexOf('thr');
function controllerStatus(found, pad, controller) {
  if (!navigator.getGamepads) return 'This browser does not support controllers.';
  if (!pad)
    return 'No controller found. Connect it by USB or Bluetooth, then press a button or move a stick.';
  if (setup?.step === 'middle') return 'Put both sticks in the middle. Then press Next.';
  if (setup?.step === 'push')
    return `Step ${setup.push + 1} of ${pushCount}. ${pushText(pushedChannel(setup))}`;
  if (setup?.step === 'release')
    return `Pull the ${throttleChannel() < 2 ? 'left' : 'right'} stick all the way down and let go. Then press Save.`;
  if (setup)
    return `Move both sticks around all their edges. Then press ${setup.findType ? 'Next' : 'Save'}.`;
  const name = controllerName(pad.id);
  return controller.sticks ? name + ' is ready.' : name + ' needs a setup. Move each stick once.';
}
function controllerNote({ type }, pad) {
  if (type === 'transmitter')
    return 'The stick position is the throttle. At launch, move the stick to the throttle of the drone to take over. Launch with Space or on the screen.';
  const buttons = isStandardGamepad(pad)
    ? ' A or ✕ launches. Start launches, pauses or resumes. Back or Select resets.'
    : '';
  return 'The stick position is the throttle. The center is the hover throttle.' + buttons;
}
function listControllers(found, pad) {
  const list = $('controllerList'),
    names = found.map(({ id, index }) => index + ' ' + id).join('\n');
  if (list.dataset.names !== names) {
    list.dataset.names = names;
    list.replaceChildren(
      ...found.map(({ id, index }) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.textContent = controllerName(id);
        b.onclick = () => {
          shownController = index;
          setup = null;
        };
        return b;
      }),
    );
  }
  visibility('controllerList', found.length < 2);
  found.forEach((controller, i) =>
    list.children[i].setAttribute('aria-pressed', String(controller === pad)),
  );
}
function showMonitor(pad, controller) {
  const values = readSticks(pad, controller, axesFor(opt.mode));
  for (const [side, el] of [...$('monitor').children].entries()) {
    const x = values[channelAxis(side * 2)],
      y = values[channelAxis(side * 2 + 1)];
    el.firstElementChild.style.transform = `translate(${x * 30}px, ${-y * 30}px)`;
  }
}
// Runs once per frame while the settings are open and a controller is connected.
function showControllers(found) {
  const pad =
    found.find(({ index }) => index === (shownController ?? watch.active)) ?? found[0] ?? null;
  if (setup && pad?.index !== setup.index) setup = null;
  shownController = pad && pad.index;
  const controller = pad && controllerFor(controllers, pad);
  if (setup) advanceSetup(setup, pad.axes);
  readout('controllerStatus', controllerStatus(found, pad, controller));
  visibility('controller', !pad);
  if (!pad) return;
  listControllers(found, pad);
  for (const b of $('controllerType').children)
    b.setAttribute('aria-pressed', String(b.dataset.type === controller.type));
  const ready = !setup && !!controller.sticks;
  visibility('controllerNote', !ready);
  visibility('monitor', !ready);
  visibility('reverse', !ready);
  visibility('controllerTypes', !ready || isRadio(pad));
  if (ready) {
    readout('controllerNote', controllerNote(controller, pad));
    showMonitor(pad, controller);
    for (const [i, b] of [...$('reverse').querySelectorAll('button')].entries()) {
      if (b.textContent !== channelName(i)) b.textContent = channelName(i);
      b.setAttribute('aria-pressed', String(controller.sticks[i].reversed));
    }
  }
  visibility('setUp', setup?.step === 'push');
  visibility('cancelSetup', !setup);
  readout('setUp', !setup ? 'Set up the sticks' : nextStep() ? 'Next' : 'Save');
  const complete = nextStep() ? setupSticks(setup) : setup && finishedSetup(pad);
  $('setUp').disabled = !!setup && setup.step !== 'middle' && !complete;
}
// The setup of an unknown controller has one more step after the edges.
const nextStep = () => setup?.step === 'middle' || (setup?.step === 'edges' && setup.findType);
// The channels and the type that the setup found, or null before it is complete.
function finishedSetup(pad) {
  const sticks = setupSticks(setup),
    type = setup.findType ? setupType(setup, pad.axes, throttleChannel()) : 'transmitter';
  return sticks && type && { sticks, type };
}
function changeController(change) {
  const pad = connectedControllers().find(({ index }) => index === shownController);
  if (!pad) return;
  controllers = withController(controllers, change(controllerFor(controllers, pad)));
  save(controllersKey, controllers);
}
for (const b of $('controllerType').children)
  b.onclick = () => changeController((controller) => ({ ...controller, type: b.dataset.type }));
for (const [i, b] of [...$('reverse').querySelectorAll('button')].entries())
  b.onclick = () =>
    changeController((controller) => ({
      ...controller,
      sticks: controller.sticks.map((stick, channel) =>
        channel === i ? { ...stick, reversed: !stick.reversed } : stick,
      ),
    }));
$('setUp').onclick = () => {
  const pad = connectedControllers().find(({ index }) => index === shownController);
  if (!pad) return;
  if (!setup) setup = { ...beginSetup(!isRadio(pad)), index: pad.index };
  else if (setup.step === 'middle') {
    confirmMiddle(setup, pad.axes);
    $('cancelSetup').focus(); // Next disappears during the pushes.
  } else if (nextStep()) confirmEdges(setup);
  else {
    const finished = finishedSetup(pad);
    if (!finished) return;
    setup = null;
    changeController((controller) => ({ ...controller, ...finished }));
  }
  showControllers(connectedControllers());
  // The next instruction can be above the visible part on a small screen.
  $('controllerStatus').scrollIntoView({ block: 'start' });
};
$('cancelSetup').onclick = () => {
  setup = null;
  visibility('setUp', false);
  $('setUp').focus();
};
// Flights without laps show the best lap of Gate circuit in the settings.
const lapCourse = () => (missions[opt.course].track ? opt.course : 'circuit');
function bestLap() {
  const kind = scoreKind({ ...opt, course: lapCourse() });
  return bestScores(kind.course, loadScores(store, kind), Date.now()).ever;
}
function personal() {
  const b = bestLap();
  $('personal').textContent = b
    ? (lapCourse() === 'circuit' ? 'Best circuit at ' : 'Best long circuit at ') +
      opt.speed +
      '× speed · ' +
      format(b.value)
    : '';
}
function populate() {
  $('spaceNote').hidden = opt.course !== 'carrier';
  $('start').disabled = opt.course === 'descent' || opt.course === 'pad';
  $('landingNote')?.toggleAttribute('hidden', opt.course !== 'pad');
  $('start').querySelector('[value=pad]').disabled = opt.course === 'carrier';
  $('dropNote').hidden = opt.course !== 'descent';
  const start =
    opt.course === 'pad'
      ? 'hover'
      : opt.course === 'carrier' && opt.start === 'pad'
        ? 'cruise'
        : opt.start;
  for (let key of [
    'start',
    'speed',
    'topSpeed',
    'model',
    'mode',
    'input',
    'horizon',
    'video',
    'graphics',
  ]) {
    let select = $(key === 'speed' ? 'speedSelect' : key);
    select.value = key === 'start' ? start : String(opt[key]).replace(/^0\./, '.');
    select.onchange = () => {
      opt[key] = ['mode', 'speed', 'topSpeed'].includes(key) ? +select.value : select.value;
      if (key === 'model') rateTable();
      personal();
      gestures();
    };
  }
  for (let [key, , , , , unit] of ranges) {
    $('set-' + key).value = opt[key];
    $('out-' + key).textContent = opt[key] + unit;
  }
  rateTable();
  gestures();
  personal();
  showControllers(connectedControllers());
}
$('tune').onclick = () => {
  pause();
  before = copy(opt);
  populate();
  panel.showModal();
};
$('defaults').onclick = () => {
  opt = { ...copy(preset), course: opt.course, level: opt.level };
  populate();
};
$('close').onclick = () => panel.close();
$('done').onclick = () => panel.close();
panel.onclose = () => {
  setup = null;
  save(storeName, opt);
  layout();
  if (opt.video !== before.video) cockpit($('frame'), opt.video);
  if (
    state === 'ready' ||
    opt.start !== before.start ||
    opt.speed !== before.speed ||
    opt.topSpeed !== before.topSpeed
  )
    reset(false);
  else brief();
};
layout();
resize();
change('ready');
startPolling();
