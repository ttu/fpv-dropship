import test from 'node:test';
import assert from 'node:assert/strict';
import { advance, axesFor, defaults, spawn, step } from '../dist/flight.mjs';
import { destination } from '../dist/missions.mjs';
import {
  advanceSetup,
  beginSetup,
  confirmMiddle,
  controllerFor,
  controllerName,
  flySticks,
  loadControllers,
  newThrottle,
  newWatch,
  pushedChannel,
  readSticks,
  setupSticks,
  throttleCue,
  usablePads,
  watchControllers,
  withController,
} from '../dist/gamepad.mjs';
import { flyTo, steer } from './sticks.mjs';

const buttons = (...held) =>
  Array.from({ length: 17 }, (_, i) => ({ pressed: held.includes(i), value: 0 }));
const gamepad = (axes = [0, 0, 0, 0], held = []) => ({
  id: 'Xbox Controller (STANDARD GAMEPAD Vendor: 045e Product: 02ea)',
  index: 0,
  mapping: 'standard',
  connected: true,
  axes,
  buttons: buttons(...held),
});
// Roll, pitch, throttle and yaw are on channels 0 to 3. The other channels are switches.
const radio = (axes = [0, 0, -1, 0, -1, 1, 0, 0], held = []) => ({
  ...gamepad(axes, held),
  id: 'OpenTX Radiomaster TX16S Joystick (Vendor: 1209 Product: 4f54)',
  index: 1,
  mapping: '',
});
const mode2 = axesFor(2);

// Moves the sticks as the setup asks. `channels` gives the axis and the sign of each stick direction.
function runSetup(pad, channels, { reach = 0.9, throttleRest = 0 } = {}) {
  const setup = beginSetup();
  pad.axes[channels[1][0]] = throttleRest;
  confirmMiddle(setup, pad.axes);
  const put = (channel, position) => {
    const [axis, sign] = channels[channel];
    pad.axes[axis] = position * sign * reach;
    advanceSetup(setup, pad.axes);
  };
  for (let i = 0; i < 4; i++) {
    assert.equal(setup.step, 'push');
    const channel = pushedChannel(setup);
    for (const position of [0.2, 0.7, 1, 0]) put(channel, position);
  }
  assert.equal(setup.step, 'edges');
  assert.equal(setupSticks(setup), null);
  for (let channel = 0; channel < 4; channel++) for (const at of [-1, 1, 0]) put(channel, at);
  return setupSticks(setup);
}
const radioChannels = [
  [3, 1],
  [2, 1],
  [0, 1],
  [1, 1],
];
const setUpRadio = () => ({
  id: radio().id,
  type: 'transmitter',
  sticks: runSetup(radio(), radioChannels),
});

test('a standard gamepad flies without a setup and follows the stick layout', () => {
  const pad = gamepad([0.5, -1, -0.25, 1]),
    controller = controllerFor([], pad);
  assert.equal(controller.type, 'gamepad');
  assert.deepEqual(readSticks(pad, controller, mode2), {
    yaw: 0.5,
    thr: 1,
    roll: -0.25,
    pitch: -1,
  });
  assert.deepEqual(readSticks(pad, controller, axesFor(1)), {
    yaw: 0.5,
    pitch: 1,
    roll: -0.25,
    thr: -1,
  });
});

test('an unknown controller does not fly before its setup', () => {
  const pad = radio();
  assert.deepEqual(controllerFor([], pad), { id: pad.id, type: 'transmitter', sticks: null });
  const watch = newWatch();
  watchControllers(watch, [pad], [], false);
  pad.axes = pad.axes.map(() => 1);
  assert.deepEqual(watchControllers(watch, [pad], [], false).actions, []);
  assert.equal(watch.active, null);
});

test('the setup finds the channels, their directions and their range', () => {
  const channels = [
    [3, -1],
    [5, 1],
    [1, 1],
    [0, -1],
  ];
  for (const throttleRest of [0, -0.9]) {
    const pad = radio(Array(8).fill(0)),
      sticks = runSetup(pad, channels, { throttleRest });
    assert.deepEqual(
      sticks.map(({ axis }) => axis),
      [3, 5, 1, 0],
    );
    const controller = { id: pad.id, type: 'transmitter', sticks };
    for (const [channel, [axis, sign]] of channels.entries())
      for (const position of [-1, 0, 1]) {
        pad.axes[axis] = position * sign * 0.9;
        const value = readSticks(pad, controller, mode2)[mode2[channel]];
        assert.ok(Math.abs(value - position) < 1e-9);
      }
  }
});

test('the setup ignores a diagonal push and a controller that sends no movement', () => {
  const setup = beginSetup();
  confirmMiddle(setup, [0, 0, 0, 0]);
  for (let i = 0; i < 100; i++) advanceSetup(setup, [0, 0, 0, 0]);
  advanceSetup(setup, [0.7, 0.7, 0, 0]);
  assert.equal(setup.push, 0);
  advanceSetup(setup, [0.2, 0.9, 0, 0]);
  assert.equal(setup.push, 1);
  assert.equal(setupSticks(setup), null);
});

test('a reversed axis turns only that stick around', () => {
  const controller = setUpRadio();
  controller.sticks[1].reversed = true;
  const pad = radio([0.9, 0, 0.9, 0, 0, 0, 0, 0]),
    values = readSticks(pad, controller, mode2);
  assert.equal(values.thr, -1);
  assert.equal(values.roll, 1);
});

test('the setup loads again, and a damaged setup does not break the game', () => {
  const good = setUpRadio(),
    saved = JSON.parse(JSON.stringify([good]));
  assert.deepEqual(loadControllers(saved), [good]);
  for (const bad of [null, 5, 'abc', {}, [null], [{}], [{ id: 5 }], [{ id: 'a', type: 'zzz' }]])
    assert.deepEqual(loadControllers(bad), []);
  const [first, ...rest] = good.sticks;
  for (const sticks of [
    null,
    {},
    'abc',
    rest,
    [null, ...rest],
    [{ ...first, axis: rest[0].axis }, ...rest],
    [{ ...first, axis: -1 }, ...rest],
    [{ ...first, axis: 1.5 }, ...rest],
    [{ ...first, low: null }, ...rest],
    [{ ...first, center: first.high }, ...rest],
    [{ ...first, high: 1e9 }, ...rest],
  ]) {
    const [loaded] = loadControllers([{ ...good, sticks }]);
    assert.equal(controllerFor([loaded], radio()).sticks, null);
  }
  // The saved channel does not exist on this controller.
  assert.equal(controllerFor([good], radio([0, 0, 0])).sticks, null);
  const other = { ...good, type: 'gamepad' };
  assert.deepEqual(withController([good], other), [other]);
});

test('only connected controllers with two sticks count', () => {
  const pad = gamepad();
  assert.deepEqual(usablePads([null, pad, gamepad([0, 0]), { ...gamepad(), connected: false }]), [
    pad,
  ]);
});

test('the settings show a short controller name', () => {
  assert.equal(controllerName(gamepad().id), 'Xbox Controller');
  assert.equal(controllerName('1209-4f54-OpenTX Joystick'), 'OpenTX Joystick');
  assert.equal(controllerName(''), 'Controller');
});

function throttleAfter(stick, seconds, { dead = 3, from = 0.3 } = {}) {
  const input = { thr: from };
  for (let i = 0; i < seconds / step; i++)
    flySticks(input, 'gamepad', { roll: 0, pitch: 0, yaw: 0, thr: stick }, null, dead, step);
  return input.thr;
}
test('a gamepad stick moves the throttle, which holds when released', () => {
  assert.ok(throttleAfter(1, 0.1) > 0.4);
  assert.ok(throttleAfter(-1, 0.1) < 0.2);
  assert.ok(throttleAfter(0.5, 0.1) < throttleAfter(1, 0.1));
  assert.equal(throttleAfter(1, 5), 1);
  assert.equal(throttleAfter(-1, 5), 0);
  for (const drift of [0, 0.1, -0.1]) assert.equal(throttleAfter(drift, 60), 0.3);
  assert.equal(throttleAfter(0.12, 60, { dead: 12 }), 0.3);
});

test('a transmitter throttle waits for the stick and then follows it', () => {
  const input = { thr: 0.32 },
    throttle = newThrottle();
  const put = (position) => {
    const values = { roll: 0.5, pitch: 0, yaw: 0, thr: position * 2 - 1 };
    flySticks(input, 'transmitter', values, throttle, 3, step);
    return throttleCue(input, 'transmitter', values, throttle);
  };
  assert.equal(put(0), 'Raise throttle stick to 32%');
  assert.equal(input.thr, 0.32);
  assert.equal(input.roll, 0.5);
  assert.equal(put(0.2), 'Raise throttle stick to 32%');
  assert.equal(put(0.6), ''); // A fast stick can pass the throttle between two frames.
  assert.ok(Math.abs(input.thr - 0.6) < 1e-9);
  put(0);
  assert.equal(input.thr, 0);

  // On the ground, a stick that is not at zero does not start the motors.
  Object.assign(input, { thr: 0 });
  Object.assign(throttle, newThrottle());
  assert.equal(put(0.7), 'Lower throttle stick to 0%');
  assert.equal(input.thr, 0);
  put(0);
  put(0.1);
  assert.ok(Math.abs(input.thr - 0.1) < 1e-9);
});

test('the controller that the player used last flies, and an unused one does not', () => {
  const controllers = [setUpRadio()],
    pad = gamepad([0.1, 0, 0, 0]),
    tx = radio(),
    watch = newWatch();
  const look = (busy = false) => watchControllers(watch, [pad, tx], controllers, busy);
  assert.equal(look().connected.length, 2);
  pad.axes = [0.15, 0.05, 0, 0]; // drift
  tx.axes[4] = 1; // a switch
  look();
  assert.equal(watch.active, null);
  tx.axes[0] = 0.3;
  look();
  assert.equal(watch.active, tx.index);
  pad.axes = [0, -0.8, 0, 0];
  look();
  assert.equal(watch.active, pad.index);
  look(true);
  assert.equal(watch.active, null);
  look();
  assert.equal(watch.active, null); // A stick that stays in place does not take over again.
  pad.axes = [0, 0, 0, 0];
  look();
  assert.equal(watch.active, pad.index);
});

test('only the loss of the controller that flies counts', () => {
  const pad = gamepad(),
    other = { ...gamepad(), index: 2 },
    watch = newWatch();
  const look = (...pads) => watchControllers(watch, pads, [], false);
  look(pad, other);
  pad.axes = [0, 0, 1, 0];
  look(pad, other);
  assert.equal(look(pad).lost, false);
  assert.equal(look().lost, true);
  assert.equal(look().lost, false);
  assert.equal(look(pad).connected.length, 1);
});

test('buttons act once per press on a standard gamepad and never on a transmitter', () => {
  const watch = newWatch(),
    controllers = [setUpRadio()];
  const press = (pad) => watchControllers(watch, [pad], controllers, false).actions;
  assert.deepEqual(press(gamepad(undefined, [9])), []); // The press that connects it does not launch.
  assert.deepEqual(press(gamepad()), []);
  assert.deepEqual(press(gamepad(undefined, [0])), ['launch']);
  assert.deepEqual(press(gamepad(undefined, [0])), []);
  assert.deepEqual(press(gamepad(undefined, [9])), ['toggle']);
  assert.deepEqual(press(gamepad(undefined, [8])), ['reset']);
  assert.deepEqual(press(gamepad(undefined, [1, 2, 3, 4, 5])), []);
  press(radio());
  assert.deepEqual(press(radio(undefined, [0, 8, 9])), []);
});

// The pilot sees and moves the sticks 60 times per second and sets only raw controller channels.
function land(pad, controllers, writeSticks, mode) {
  const o = { ...defaults, course: 'pad', mode },
    s = spawn(o),
    throttle = newThrottle(),
    axes = axesFor(mode),
    goal = destination(o.course, 0, o.level);
  const [x, z] = [goal.x * s.scale, goal.z * s.scale];
  for (let frame = 0; frame < 60 * 60 && !s.complete && !s.crash; frame++) {
    const held = s.input,
      wanted = { ...s, input: {} };
    const down = Math.hypot(x - s.x, z - s.z) < 0.5 ? 1.2 : 0;
    steer(wanted, o, flyTo(x - s.x, s.vx), 2 * (-down - s.vy), flyTo(z - s.z, s.vz));
    writeSticks(pad, axes, { yaw: 0, ...wanted.input }, held.thr);
    const controller = controllerFor(controllers, pad),
      values = readSticks(pad, controller, axes);
    for (let i = 0; i < 4; i++) {
      flySticks(s.input, controller.type, values, throttle, o.dead, step);
      advance(s, o);
    }
  }
  return s;
}
for (const mode of [1, 2, 3, 4]) {
  test(`a gamepad lands on the pad with only its sticks in mode ${mode}`, () => {
    const s = land(
      gamepad(),
      [],
      (pad, axes, wanted, thr) => {
        const gap = wanted.thr - thr,
          stick = { ...wanted, thr: Math.sign(gap) * Math.min(1, 0.1 + 2 * Math.abs(gap)) };
        pad.axes = axes.map((axis, i) => (i % 2 ? -stick[axis] : stick[axis]));
      },
      mode,
    );
    assert.ok(s.complete && !s.crash);
  });
  test(`a transmitter lands on the pad after the setup in mode ${mode}`, () => {
    const s = land(
      radio(),
      [setUpRadio()],
      (pad, axes, wanted) => {
        const position = { ...wanted, thr: wanted.thr * 2 - 1 };
        axes.forEach((axis, i) => (pad.axes[radioChannels[i][0]] = position[axis] * 0.9));
      },
      mode,
    );
    assert.ok(s.complete && !s.crash);
  });
}
