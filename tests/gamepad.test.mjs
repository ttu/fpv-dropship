import test from 'node:test';
import assert from 'node:assert/strict';
import { advance, axesFor, step } from '../dist/shared/flight.mjs';
import {
  advanceSetup,
  beginSetup,
  confirmEdges,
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
  setupType,
  throttleCue,
  usablePads,
  watchControllers,
  withController,
} from '../dist/gamepad.mjs';
import { flyTo, steer } from './sticks.mjs';
import { defaults, spawn } from './spawn.mjs';
import { missions } from '../dist/missions/index.mjs';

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

const centered = { roll: 0, pitch: 0, yaw: 0, thr: 0 };
// The throttle after one simulation step in the air.
function gamepadThrottle(stick, settings = {}) {
  const input = { thr: 0.9 },
    opt = { ...defaults, ...settings };
  flySticks(input, 'gamepad', { ...centered, thr: stick }, newThrottle(), opt, false);
  return input.thr;
}
test('a gamepad stick is the throttle at once, and its center is the hover throttle', () => {
  for (const hover of [20, 32, 50]) {
    assert.equal(gamepadThrottle(-1, { hover }), 0);
    assert.equal(gamepadThrottle(0, { hover }), hover / 100);
    assert.equal(gamepadThrottle(1, { hover }), 1);
    const middle = { hover, dead: 0 };
    assert.ok(Math.abs(gamepadThrottle(-0.5, middle) - hover / 200) < 1e-9);
    assert.ok(Math.abs(gamepadThrottle(0.5, middle) - (1 + hover / 100) / 2) < 1e-9);
  }
  for (const drift of [0.1, -0.1]) assert.equal(gamepadThrottle(drift, { dead: 10 }), 0.32);
});

test('full sticks of a controller turn and lift the drone exactly like full touch sticks', () => {
  const o = { ...defaults, course: 'free', start: 'hover' };
  for (const [controller, full] of [
    [controllerFor([], gamepad()), 1],
    [setUpRadio(), 0.9],
    [{ ...setUpRadio(), type: 'gamepad' }, 0.9],
  ])
    for (const axis of mode2)
      for (const sign of [-1, 1]) {
        const touch = spawn(o),
          flown = spawn(o),
          pad = { axes: Array(8).fill(0) },
          stick = controller.sticks[mode2.indexOf(axis)];
        pad.axes[stick.axis] = Math.sign(stick.high - stick.low) * sign * full;
        touch.input.thr = controller.type === 'gamepad' ? 0.32 : 0.5;
        touch.input[axis] = axis === 'thr' ? (1 + sign) / 2 : sign;
        // This is a transmitter throttle after its pickup.
        const throttle = { ...newThrottle(), caught: true },
          values = readSticks(pad, controller, mode2);
        for (let i = 0; i < 24; i++) {
          flySticks(flown.input, controller.type, values, throttle, o, flown.ground);
          for (const key of mode2)
            assert.ok(Math.abs(flown.input[key] - touch.input[key]) < 1e-9, key);
          for (const s of [flown, touch]) advance(s, o);
        }
        for (const key of ['x', 'y', 'z', 'r', 'p', 'yaw', 'motor'])
          assert.ok(Math.abs(flown[key] - touch[key]) < 1e-6, key);
      }
});

test('a gamepad does not lift the drone from the ground before the throttle stick moves', () => {
  const o = { ...defaults, course: 'free', start: 'pad' };
  for (const rest of [0, 0.1, 0.3, -1]) {
    const s = spawn(o),
      throttle = newThrottle(),
      { y } = s;
    const fly = (thr, seconds) => {
      for (let i = 0; i < seconds / step; i++) {
        flySticks(s.input, 'gamepad', { ...centered, thr }, throttle, o, s.ground);
        advance(s, o);
      }
    };
    fly(rest, 3);
    assert.ok(s.ground && s.y === y && s.input.thr === 0);
    fly(1, step);
    assert.equal(s.input.thr, 1);
    fly(1, 0.5);
    assert.ok(!s.ground && s.y > y + 0.5);
    fly(0, step);
    assert.equal(s.input.thr, 0.32);
  }
});

// The USB id and the names come from the EdgeTX source, and the id formats from the browser sources.
// Chrome shows 8 channels. Firefox and Safari on a Mac show 6.
const pocketIds = [
  ['RadioMaster Pocket Joystick (Vendor: 1209 Product: 4f54)', 8],
  ['Radiomaster Pocket Joystick (STANDARD GAMEPAD Vendor: 1209 Product: 4f54)', 8],
  ['Unknown Gamepad (Vendor: 1209 Product: 4f54)', 8],
  ['1209-4f54-Radiomaster Pocket Joystick', 6],
  ['Radiomaster Pocket Joystick Extended Gamepad', 4],
];
test('a RadioMaster Pocket is always a transmitter, also with a saved wrong type', () => {
  for (const [id, channels] of pocketIds)
    for (const mapping of ['', 'standard']) {
      const pad = { ...radio(Array(channels).fill(0)), id, mapping };
      assert.deepEqual(controllerFor([], pad), { id, type: 'transmitter', sticks: null });
      const sticks = runSetup(pad, radioChannels, { reach: 1, throttleRest: -1 }),
        controllers = [{ id, type: 'gamepad', sticks }],
        controller = controllerFor(controllers, pad),
        input = { thr: 0.32 },
        throttle = newThrottle();
      assert.equal(controller.type, 'transmitter');
      const fly = (position) => {
        pad.axes[2] = position;
        const values = readSticks(pad, controller, mode2);
        flySticks(input, controller.type, values, throttle, defaults, false);
      };
      for (const position of [-1, -0.36, -1]) fly(position);
      assert.equal(input.thr, 0);
      fly(1);
      assert.equal(input.thr, 1);
      // The switches of a radio can show up as buttons.
      const watch = newWatch();
      watchControllers(watch, [pad], controllers, false);
      pad.buttons = buttons(0, 8, 9);
      assert.deepEqual(watchControllers(watch, [pad], controllers, false).actions, []);
    }
  assert.equal(controllerFor([], gamepad()).type, 'gamepad');
});

test('the released throttle stick shows the type of an unknown controller', () => {
  for (const [released, type] of [
    [0.05, 'gamepad'],
    [-0.9, 'transmitter'],
    [-0.5, null],
  ]) {
    const setup = beginSetup(true),
      axes = [0, 0, 0, 0];
    const put = (axis, value) => {
      axes[axis] = value;
      advanceSetup(setup, axes);
    };
    confirmMiddle(setup, axes);
    for (const axis of [1, 0, 3, 2]) for (const value of [0.9, 0]) put(axis, value);
    for (const axis of [0, 1, 2, 3]) for (const value of [-0.9, 0]) put(axis, value);
    assert.equal(setupType(setup, axes, 1), null);
    confirmEdges(setup);
    // A stick that did not go down yet shows nothing.
    assert.equal(setupType(setup, axes, 1), null);
    for (const value of [-0.9, released]) {
      put(1, value);
      setupType(setup, axes, 1);
    }
    assert.equal(setupType(setup, axes, 1), type);
  }
});

test('a transmitter throttle waits for the stick and then follows it', () => {
  const input = { thr: 0.32 },
    throttle = newThrottle();
  const put = (position) => {
    const values = { roll: 0.5, pitch: 0, yaw: 0, thr: position * 2 - 1 };
    flySticks(input, 'transmitter', values, throttle, defaults, false);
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
    goal = missions[o.course].target({ level: o.level });
  const [x, z] = [goal.x * s.scale, goal.z * s.scale];
  for (let frame = 0; frame < 60 * 60 && !s.complete && !s.crash; frame++) {
    const wanted = { ...s, input: {} };
    const down = Math.hypot(x - s.x, z - s.z) < 0.5 ? 1.2 : 0;
    steer(wanted, o, flyTo(x - s.x, s.vx), 2 * (-down - s.vy), flyTo(z - s.z, s.vz));
    writeSticks(pad, axes, { yaw: 0, ...wanted.input });
    const controller = controllerFor(controllers, pad),
      values = readSticks(pad, controller, axes);
    for (let i = 0; i < 4; i++) {
      flySticks(s.input, controller.type, values, throttle, o, s.ground);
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
      (pad, axes, wanted) => {
        const hover = defaults.hover / 100,
          up = wanted.thr > hover,
          x = up ? (wanted.thr - hover) / (1 - hover) : 1 - wanted.thr / hover,
          dead = defaults.dead / 100,
          stick = { ...wanted, thr: (up ? 1 : -1) * (dead + (1 - dead) * x) };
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
