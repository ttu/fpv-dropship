import { clamp } from './shared/numbers.mjs';
const moved = 0.15, // A smaller change is noise or drift, not a player who takes the controller.
  detected = 0.5, // of the raw range from -1 to 1, to find the channel of a stick in the setup
  leastSide = 0.3, // the least raw travel from the center to each end
  leastTravel = 1, // the least raw travel from end to end
  endMargin = 0.02, // A stick does not stop at exactly the same end each time.
  pickup = 0.03; // of the full throttle range

// Each controller has four stick channels in the order of `axesFor`:
// left sideways, left up, right sideways, right up.
// `low` is the raw value at the left or lower end. `high` is the value at the other end, and can be below `low`.
const standardSticks = [0, 1, 2, 3].map((axis) => {
  const up = axis % 2 === 1;
  return { axis, low: up ? 1 : -1, center: 0, high: up ? -1 : 1, reversed: false };
});
const buttonActions = { 0: 'launch', 8: 'reset', 9: 'toggle' }; // in the standard button layout
const controllerTypes = ['gamepad', 'transmitter'];

const finite = (...values) => values.every((value) => Number.isFinite(value));
function validStick(stick) {
  if (!stick || !Number.isInteger(stick.axis) || stick.axis < 0) return false;
  const { low, center, high } = stick;
  if (!finite(low, center, high) || Math.max(Math.abs(low), Math.abs(high)) > 1) return false;
  const direction = Math.sign(high - low);
  return (
    Math.min((high - center) * direction, (center - low) * direction) >= leastSide - 2 * endMargin
  );
}
function validSticks(sticks) {
  if (!Array.isArray(sticks) || sticks.length !== 4 || !sticks.every(validStick)) return null;
  if (new Set(sticks.map(({ axis }) => axis)).size !== 4) return null;
  return sticks.map(({ axis, low, center, high, reversed }) => ({
    axis,
    low,
    center,
    high,
    reversed: reversed === true,
  }));
}
// Browser storage can hold anything. A controller with damaged channels needs the setup again.
export function loadControllers(saved) {
  return (Array.isArray(saved) ? saved : [])
    .filter((item) => typeof item?.id === 'string' && controllerTypes.includes(item.type))
    .map(({ id, type, sticks }) => ({ id, type, sticks: validSticks(sticks) }));
}
export const withController = (controllers, controller) => [
  ...controllers.filter(({ id }) => id !== controller.id),
  controller,
];

// EdgeTX and OpenTX radios share one USB id. Chrome writes "Vendor: 1209 Product: 4f54".
// Firefox and Safari write "1209-4f54-". Safari can also give only the name of the radio.
const radioId = /\b1209\b.{1,10}\b4f54\b|edgetx|opentx|radiomaster|jumper|frsky|betafpv/i;
export const isRadio = (pad) => radioId.test(pad.id);
// A browser can give a radio the standard layout, but its channels can have any order.
export const isStandardGamepad = (pad) => pad.mapping === 'standard' && !isRadio(pad);
// The type and the channels of a connected controller. `sticks` is null before the setup.
// A known radio is always a transmitter, also when an older setup has the wrong type.
export function controllerFor(controllers, pad) {
  const saved = controllers.find(({ id }) => id === pad.id),
    standard = isStandardGamepad(pad),
    automatic = standard ? 'gamepad' : 'transmitter',
    type = isRadio(pad) ? 'transmitter' : (saved?.type ?? automatic),
    sticks = saved?.sticks ?? (standard ? standardSticks : null);
  return {
    id: pad.id,
    type,
    sticks: sticks?.every(({ axis }) => axis < pad.axes.length) ? sticks : null,
  };
}
// Some keyboards and pedals also show up as a gamepad, but cannot fly.
export const usablePads = (pads) =>
  [...pads].filter((pad) => pad && pad.connected !== false && pad.axes.length >= 4);

// Chrome adds "(… Vendor: 1209 Product: 4f54)". Firefox starts with "1209-4f54-".
export const controllerName = (id) =>
  id
    .replace(/\s*\([^()]*Vendor:[^()]*\)/i, '')
    .replace(/^[\da-f]{1,4}-[\da-f]{1,4}-/i, '')
    .trim() || 'Controller';

// From -1 to 1, with 0 at the center.
function deflection(stick, raw) {
  const side = (raw - stick.center) * (stick.high - stick.low) > 0;
  const range = side ? stick.high - stick.center : stick.center - stick.low;
  return clamp((raw - stick.center) / range, -1, 1) * (stick.reversed ? -1 : 1);
}
// From -1 to 1 along the full travel. A throttle stick has no exact center.
function travel(stick, raw) {
  const position = clamp((2 * (raw - stick.low)) / (stick.high - stick.low) - 1, -1, 1);
  return position * (stick.reversed ? -1 : 1);
}
// The stick positions from -1 to 1 by flight axis. `axes` comes from `axesFor`.
export function readSticks(pad, { type, sticks }, axes) {
  const values = {};
  sticks.forEach((stick, i) => {
    const read = type === 'transmitter' && axes[i] === 'thr' ? travel : deflection,
      raw = pad.axes[stick.axis];
    values[axes[i]] = read(stick, Number.isFinite(raw) ? raw : stick.center);
  });
  return values;
}

// A gamepad stick springs back, so its center is the hover throttle. The ends are 0% and 100%.
function gamepadThrottle(stick, { dead, hover }) {
  const x = Math.max(0, Math.abs(stick) - dead / 100) / (1 - dead / 100),
    center = hover / 100;
  return stick > 0 ? center + (1 - center) * x : center * (1 - x);
}
// The throttle of a transmitter waits until the stick meets the throttle of the drone.
// This prevents a jump at launch, after a pause and after a change of input.
function stickMeets(input, throttle, position) {
  const gap = position - input.thr,
    passed = throttle.last !== null && gap * (throttle.last - input.thr) < 0;
  throttle.last = position;
  return passed || Math.abs(gap) <= pickup;
}
// On the ground, the throttle of a gamepad waits until the stick moves. Its center would lift the drone.
function stickMoved(throttle, stick) {
  throttle.first ??= stick;
  return Math.abs(stick - throttle.first) > moved;
}
export const newThrottle = () => ({ caught: false, first: null, last: null });
// Moves the sticks of the drone for one simulation step. `opt` has the settings of the player.
export function flySticks(input, type, values, throttle, opt, ground) {
  input.roll = values.roll;
  input.pitch = values.pitch;
  input.yaw = values.yaw;
  const transmitter = type === 'transmitter',
    position = transmitter ? (values.thr + 1) / 2 : gamepadThrottle(values.thr, opt);
  throttle.caught ||= transmitter
    ? stickMeets(input, throttle, position)
    : !ground || stickMoved(throttle, values.thr);
  if (throttle.caught) input.thr = position;
}
export function throttleCue(input, type, values, throttle) {
  if (type !== 'transmitter' || throttle.caught) return '';
  const raise = (values.thr + 1) / 2 < input.thr;
  return `${raise ? 'Raise' : 'Lower'} throttle stick to ${Math.round(input.thr * 100)}%`;
}

// `active` is the index of the controller that flies, or null for touch and keyboard.
export const newWatch = () => ({ active: null, seen: new Map() });
const heldButtons = (pad) => pad.buttons.map((button) => button.pressed);
// Compares the controllers with the previous frame. The last controller that the player used flies.
// While `busy`, the player holds a key or touches a stick, and no controller can take over.
export function watchControllers(watch, pads, controllers, busy) {
  const result = { connected: [], lost: false, actions: [] };
  for (const [index, { id }] of watch.seen)
    if (!pads.some((pad) => pad.index === index && pad.id === id)) {
      watch.seen.delete(index);
      if (watch.active === index) {
        watch.active = null;
        result.lost = true;
      }
    }
  if (busy) watch.active = null;
  for (const pad of pads) {
    const held = heldButtons(pad),
      seen = watch.seen.get(pad.index);
    if (!seen) {
      // A browser shows a controller after its first button press. That press does not launch.
      watch.seen.set(pad.index, { id: pad.id, axes: [...pad.axes], held });
      result.connected.push(pad);
      continue;
    }
    const { type, sticks } = controllerFor(controllers, pad);
    const actions =
      type === 'gamepad' && isStandardGamepad(pad)
        ? Object.keys(buttonActions).filter((button) => held[button] && !seen.held[button])
        : [];
    result.actions.push(...actions.map((button) => buttonActions[button]));
    seen.held = held;
    const used =
      actions.length > 0 ||
      sticks?.some(({ axis }) => Math.abs(pad.axes[axis] - seen.axes[axis]) > moved);
    if (!sticks && watch.active === pad.index) watch.active = null;
    if (sticks && used && !busy) watch.active = pad.index;
    if (used || busy || watch.active === pad.index) seen.axes = [...pad.axes];
  }
  return result;
}

// The setup: both sticks in the middle, four pushes, then both sticks around their edges.
// With `findType`, the player then pulls the throttle stick down and lets go, which shows the type.
const pushes = [1, 0, 3, 2]; // the stick channel that each push finds
export const pushCount = pushes.length;
export const beginSetup = (findType = false) => ({
  step: 'middle',
  push: 0,
  sticks: [],
  findType,
  pulled: false,
});
export function confirmMiddle(setup, axes) {
  Object.assign(setup, { step: 'push', rest: [...axes], least: [...axes], most: [...axes] });
}
export const pushedChannel = (setup) => pushes[setup.push];
function findPush(setup, axes) {
  const taken = setup.sticks.filter(Boolean).map(({ axis }) => axis);
  let best = null,
    second = 0;
  axes.forEach((raw, axis) => {
    const change = raw - setup.rest[axis];
    // A direction pad can show up as a channel with values outside -1 to 1.
    if (taken.includes(axis) || Math.abs(raw) > 1 || Math.abs(setup.rest[axis]) > 1) return;
    if (Math.abs(change) > Math.abs(best?.change ?? 0)) {
      second = Math.abs(best?.change ?? 0);
      best = { axis, change };
    } else second = Math.max(second, Math.abs(change));
  });
  // A diagonal push does not show which channel the player means.
  if (!best || Math.abs(best.change) < Math.max(detected, second * 1.5)) return;
  setup.sticks[pushedChannel(setup)] = { axis: best.axis, up: best.change > 0 };
  setup.push++;
  if (setup.push === pushCount) setup.step = 'edges';
}
// Reads the channels once per frame during the setup.
export function advanceSetup(setup, axes) {
  if (setup.step === 'middle') return;
  axes.forEach((raw, axis) => {
    setup.least[axis] = Math.min(setup.least[axis], raw);
    setup.most[axis] = Math.max(setup.most[axis], raw);
  });
  if (setup.step === 'push') findPush(setup, axes);
}
// The finished stick channels, or null while a stick did not reach both ends.
export function setupSticks(setup) {
  if (setup.step !== 'edges' && setup.step !== 'release') return null;
  const sticks = setup.sticks.map(({ axis, up }) => {
    const least = Math.max(-1, setup.least[axis]),
      most = Math.min(1, setup.most[axis]),
      travelled = most - least,
      margin = travelled * endMargin,
      rest = setup.rest[axis];
    if (travelled < leastTravel) return null;
    // The player can leave a throttle stick at its end and not in the middle.
    const center = Math.abs(rest) > detected ? (least + most) / 2 : rest;
    if (Math.min(most - center, center - least) < leastSide) return null;
    const ends = [least + margin, most - margin];
    const [low, high] = up ? ends : ends.reverse();
    return { axis, low, center, high, reversed: false };
  });
  return sticks.every(Boolean) ? sticks : null;
}
// Only after the player confirms the edges, a stick that goes down shows that the player pulls it.
export const confirmEdges = (setup) => Object.assign(setup, { step: 'release', pulled: false });
// The type that the released throttle stick shows, or null while it is not clear.
// Reads the throttle channel once per frame.
export function setupType(setup, axes, channel) {
  if (setup.step !== 'release') return null;
  const stick = setupSticks(setup)[channel],
    position = travel(stick, axes[stick.axis]);
  if (position < -0.8) {
    setup.pulled = true;
    return 'transmitter';
  }
  return setup.pulled && Math.abs(position) < 0.25 ? 'gamepad' : null;
}
