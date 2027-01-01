// Flies with fake controllers. The test replaces what the browser reports, not the game.
import { test, expect } from '@playwright/test';

const deck = (page) => page.locator('#deck');
const throttle = async (page) => Number(await page.locator('#thr').textContent());
const expectState = (page, state) => expect(deck(page)).toHaveAttribute('data-state', state);
const xbox = {
  id: 'Xbox Controller (STANDARD GAMEPAD Vendor: 045e Product: 02ea)',
  mapping: 'standard',
  axes: [0, 0, 0, 0],
};
// Roll, pitch, throttle and yaw are on channels 0 to 3. The other channels are switches.
const radio = {
  id: 'Radiomaster TX16S Joystick (Vendor: 1209 Product: 4f54)',
  mapping: '',
  axes: [0, 0, 0, 0, -1, 1, 0, 0],
};
const errors = [];
const frame = 34; // ms, for the next drawn picture at the limit of 60 per second

test.beforeEach(async ({ page }) => {
  errors.length = 0;
  page.on('pageerror', (error) => errors.push(error.message));
  await page.addInitScript(() => {
    globalThis.fakePads = [];
    navigator.getGamepads = () => globalThis.fakePads;
  });
  await page.clock.install({ time: 0 });
  await page.goto('/?mission=pad&level=1');
  await page.clock.pauseAt(10000);
});
test.afterEach(() => expect(errors).toEqual([]));

async function connect(page, pad, index = 0) {
  await page.evaluate(
    ([pad, index]) => {
      const buttons = Array.from({ length: 17 }, () => ({ pressed: false, value: 0 }));
      globalThis.fakePads[index] = { ...pad, index, connected: true, buttons };
      globalThis.dispatchEvent(new Event('gamepadconnected'));
    },
    [pad, index],
  );
  await page.clock.runFor(50);
}
async function disconnect(page, index = 0) {
  await page.evaluate((index) => (globalThis.fakePads[index] = null), index);
  await page.clock.runFor(50);
}
async function move(page, channels, ms = 50, index = 0) {
  await page.evaluate(
    ([channels, index]) => Object.assign(globalThis.fakePads[index].axes, channels),
    [channels, index],
  );
  await page.clock.runFor(ms);
}
async function press(page, button, index = 0) {
  for (const pressed of [true, false]) {
    await page.evaluate(
      ([button, pressed, index]) => (globalThis.fakePads[index].buttons[button].pressed = pressed),
      [button, pressed, index],
    );
    await page.clock.runFor(50);
  }
}
const knob = (page, side) =>
  page.locator(`${side} .handle`).evaluate((el) => {
    const [x, y] = el.style.transform.match(/-?[\d.e-]+(?=px)/g).map(Number);
    return { x, y };
  });
async function openControls(page) {
  await page.getByRole('button', { name: 'Flight settings' }).click();
  await page.getByRole('button', { name: 'Controls', exact: true }).click();
}
const status = (page) => page.locator('#controllerStatus');
// Without `release`, the game knows the radio. Otherwise it is the position of the released throttle stick.
async function setUpRadio(page, { name = 'Radiomaster TX16S Joystick', release } = {}) {
  await page.getByRole('button', { name: 'Set up the sticks' }).click();
  await expect(status(page)).toContainText('Put both sticks in the middle');
  await page.getByRole('button', { name: 'Next' }).click();
  for (const [text, channel] of [
    ['left stick up, all the way (throttle)', 2],
    ['left stick to the right, all the way (yaw)', 3],
    ['right stick up, all the way (pitch)', 1],
    ['right stick to the right, all the way (roll)', 0],
  ]) {
    await page.clock.runFor(50);
    await expect(status(page)).toContainText(text);
    await move(page, { [channel]: 1 });
    await move(page, { [channel]: 0 });
  }
  const save = page.getByRole('button', { name: 'Save' });
  const next = page.getByRole('button', { name: 'Next' });
  await expect(release === undefined ? save : next).toBeDisabled();
  for (const position of [-1, 1, 0]) await move(page, [position, position, position, position]);
  if (release !== undefined) {
    await next.click();
    await expect(status(page)).toContainText('Pull the left stick all the way down and let go');
    await expect(save).toBeDisabled();
    await move(page, { 2: -1 });
    await move(page, { 2: release });
  }
  await save.click();
  await page.clock.runFor(50);
  await expect(status(page)).toHaveText(name + ' is ready.');
}

test('a gamepad launches, flies, pauses and resets', async ({ page }) => {
  await connect(page, xbox);
  await expect(page.getByText('Gamepad ready')).toBeVisible();
  await expectState(page, 'ready');
  await press(page, 0);
  await expectState(page, 'flying');
  const start = await throttle(page);
  expect(start).toBe(32);
  for (const [stick, percent] of [
    [-1, 100],
    [1, 0],
    [0, 32],
  ]) {
    await move(page, { 1: stick }, frame);
    expect(await throttle(page)).toBe(percent);
  }
  await move(page, { 2: 0.5, 3: -0.5 });
  const right = await knob(page, '#right');
  expect(right.x).toBeGreaterThan(5);
  expect(right.y).toBeLessThan(-5);
  await move(page, { 2: 0, 3: 0 });
  await press(page, 9);
  await expectState(page, 'paused');
  await press(page, 9);
  await expectState(page, 'flying');
  await press(page, 8);
  await expectState(page, 'ready');
});

test('a full controller stick moves the on-screen stick like a full touch, at once', async ({
  page,
}) => {
  await connect(page, xbox);
  await press(page, 9);
  for (const [side, channels] of [
    ['#left', [0, 1]],
    ['#right', [2, 3]],
  ])
    for (const [x, y] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ]) {
      await move(page, { [channels[0]]: x, [channels[1]]: y }, frame);
      const controller = await knob(page, side);
      await move(page, { [channels[0]]: 0, [channels[1]]: 0 }, frame);
      const dial = await page.locator(`${side} .dial`).boundingBox();
      const [cx, cy] = [dial.x + dial.width / 2, dial.y + dial.height / 2];
      await page.mouse.move(cx, cy);
      await page.mouse.down();
      await page.mouse.move(cx + x * dial.width, cy + y * dial.height);
      await page.clock.runFor(frame);
      const touch = await knob(page, side);
      await page.mouse.up();
      await page.clock.runFor(frame);
      const axis = x ? 'x' : 'y';
      expect(Math.abs(touch[axis])).toBeGreaterThan(20);
      expect(controller[axis]).toBeCloseTo(touch[axis], 3);
    }
});

test('the throttle of a gamepad follows the stick after a pause, and waits on the ground', async ({
  page,
}) => {
  await connect(page, xbox);
  await press(page, 9);
  await move(page, { 1: -0.5 });
  await press(page, 9);
  await move(page, { 1: 0 });
  await press(page, 9);
  expect(await throttle(page)).toBe(32);
  await press(page, 8);
  await page.goto('/?mission=free');
  await page.clock.runFor(100);
  await page.getByRole('button', { name: 'Flight settings' }).click();
  await page.getByLabel('Start position').selectOption('pad');
  await page.getByRole('button', { name: 'Done' }).click();
  await connect(page, xbox);
  await press(page, 9);
  await page.clock.runFor(1000);
  await expectState(page, 'flying');
  expect(await throttle(page)).toBe(0);
  await move(page, { 1: -0.5 }, frame);
  expect(await throttle(page)).toBeGreaterThan(50);
});

for (const mapping of ['', 'standard']) {
  test(`a RadioMaster Pocket with the mapping "${mapping}" flies without a choice of type`, async ({
    page,
  }) => {
    const name = 'RadioMaster Pocket Joystick',
      type = page.locator('#controllerType');
    await connect(page, { ...radio, mapping, id: name + ' (Vendor: 1209 Product: 4f54)' });
    await expect(page.getByText('Set up controller in settings')).toBeVisible();
    await openControls(page);
    await page.clock.runFor(50);
    await expect(type).toBeHidden();
    await setUpRadio(page, { name });
    await expect(type).toBeHidden();
    await page.getByRole('button', { name: 'Done' }).click();
    await move(page, { 2: -1 });
    await page.keyboard.press('Space');
    await page.clock.runFor(50);
    await move(page, { 2: 0 });
    await move(page, { 2: -1 });
    expect(await throttle(page)).toBe(0);
    await move(page, { 2: 1 }, frame);
    expect(await throttle(page)).toBe(100);
  });
}

for (const [released, answer] of [
  [0, 'springs back to the center'],
  [-1, 'stays where you leave it'],
]) {
  test(`the setup of an unknown controller finds that its throttle stick ${answer}`, async ({
    page,
  }) => {
    const id = 'USB Joystick';
    // An earlier wrong choice. The new setup corrects it.
    const wrong = released === 0 ? 'transmitter' : 'gamepad';
    await page.evaluate(
      ([id, type]) => localStorage.setItem('vector.controllers', JSON.stringify([{ id, type }])),
      [id, wrong],
    );
    await page.reload();
    await page.clock.runFor(100);
    await connect(page, { ...radio, id });
    await openControls(page);
    await setUpRadio(page, { name: id, release: released });
    await expect(page.getByRole('button', { name: answer })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
  });
}

test('the game pauses when the controller disconnects, and flies on after it is back', async ({
  page,
}) => {
  await connect(page, xbox);
  await press(page, 9);
  await disconnect(page);
  await expectState(page, 'paused');
  await expect(page.getByText('Controller disconnected')).toBeVisible();
  await connect(page, xbox);
  await press(page, 9);
  await expectState(page, 'flying');
});

test('an unused gamepad does not change a keyboard flight, also when it disconnects', async ({
  page,
}) => {
  await connect(page, { ...xbox, axes: [0.1, 0.1, -0.1, 0.1] });
  await page.keyboard.press('Space');
  await page.clock.runFor(100);
  await page.keyboard.down('ArrowRight');
  await page.clock.runFor(200);
  expect((await knob(page, '#right')).x).toBeGreaterThan(5);
  await page.keyboard.up('ArrowRight');
  await page.clock.runFor(50);
  expect(await knob(page, '#right')).toEqual({ x: 0, y: 0 });
  await disconnect(page);
  await expectState(page, 'flying');
});

test('a flight key and a touch take over from a gamepad', async ({ page }) => {
  await connect(page, xbox);
  await press(page, 9);
  await move(page, { 2: 0.5 });
  await page.keyboard.down('ArrowLeft');
  await page.clock.runFor(200);
  expect((await knob(page, '#right')).x).toBeLessThan(-5);
  await page.keyboard.up('ArrowLeft');
  await move(page, { 2: -0.5 });
  expect((await knob(page, '#right')).x).toBeLessThan(-5);
  const dial = await page.locator('#right .dial').boundingBox();
  const [x, y] = [dial.x + dial.width / 2, dial.y + dial.height / 2];
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + 20, y);
  await page.clock.runFor(50);
  expect((await knob(page, '#right')).x).toBeGreaterThan(5);
  await page.mouse.up();
});

test('the buttons of a gamepad do nothing behind a dialog', async ({ page }) => {
  await connect(page, xbox);
  await page.getByRole('button', { name: 'Select flight' }).click();
  await page.getByRole('button', { name: 'Scores' }).click();
  await press(page, 9);
  await press(page, 0);
  await page.getByRole('button', { name: 'Close scores' }).click();
  await press(page, 9);
  await expectState(page, 'ready');
  await page.getByRole('button', { name: 'Back', exact: true }).click();
  await press(page, 9);
  await expectState(page, 'flying');
  await page.getByRole('button', { name: 'Flight settings' }).click();
  await press(page, 8);
  await press(page, 9);
  await expectState(page, 'paused');
});

test('a transmitter flies after its setup, which is still there after a reload', async ({
  page,
}) => {
  await connect(page, radio);
  await expect(page.getByText('Set up controller in settings')).toBeVisible();
  await page.keyboard.press('Space');
  await page.clock.runFor(50);
  const start = await throttle(page);
  await move(page, { 0: 1, 2: 1 });
  expect(await throttle(page)).toBe(start);
  expect(await knob(page, '#right')).toEqual({ x: 0, y: 0 });
  await move(page, { 0: 0, 2: 0 });
  await page.keyboard.press('KeyR');

  await openControls(page);
  await setUpRadio(page);
  await page.reload();
  await page.clock.runFor(100);
  await connect(page, { ...radio, axes: [0, 0, -1, 0, -1, 1, 0, 0] });
  await expect(page.getByText('RC transmitter ready')).toBeVisible();
  await press(page, 9);
  await expectState(page, 'ready');
  await page.getByRole('button', { name: 'Launch' }).click();
  await move(page, { 0: 0.5 });
  expect((await knob(page, '#right')).x).toBeGreaterThan(5);
  await expect(page.getByText(`Raise throttle stick to ${start}%`)).toBeVisible();
  expect(await throttle(page)).toBe(start);
  await move(page, { 0: 0, 2: 0 });
  expect(await throttle(page)).toBe(50);
  await expect(page.locator('#toast')).toBeEmpty();
  await page.clock.runFor(300);
  expect(await throttle(page)).toBe(50);
  await move(page, { 2: -0.5 });
  expect(await throttle(page)).toBeLessThan(28);
});

test('the player can reverse an axis and change the type of a controller', async ({ page }) => {
  await connect(page, xbox);
  await openControls(page);
  await page.clock.runFor(50);
  const roll = page.getByRole('button', { name: 'roll' });
  await roll.click();
  await page.clock.runFor(50);
  await expect(roll).toHaveAttribute('aria-pressed', 'true');
  const springs = page.getByRole('button', { name: 'springs back' });
  await expect(springs).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('button', { name: 'stays where you leave it' }).click();
  await page.clock.runFor(50);
  await expect(page.locator('#controllerNote')).toContainText('At launch, move the stick');
  await springs.click();
  await page.getByRole('button', { name: 'Done' }).click();
  await press(page, 9);
  await move(page, { 2: 0.5 });
  expect((await knob(page, '#right')).x).toBeLessThan(-5);
});

test('the setup stops when its controller disconnects, and the other one can be chosen', async ({
  page,
}) => {
  await connect(page, xbox);
  await connect(page, radio, 1);
  await openControls(page);
  await page.getByRole('button', { name: 'Radiomaster TX16S Joystick' }).click();
  await page.clock.runFor(50);
  await expect(status(page)).toContainText('needs a setup');
  await page.getByRole('button', { name: 'Set up the sticks' }).click();
  await disconnect(page, 1);
  await expect(status(page)).toHaveText('Xbox Controller is ready.');
  await disconnect(page);
  await expect(status(page)).toContainText('No controller found');
});

test('the game flies with a damaged controller setup', async ({ page }) => {
  await page.evaluate(
    (id) =>
      localStorage.setItem(
        'vector.controllers',
        JSON.stringify([null, { id, type: 'gamepad', sticks: [{ axis: 99 }, 5] }]),
      ),
    xbox.id,
  );
  await page.reload();
  await page.clock.runFor(100);
  await connect(page, xbox);
  await press(page, 9);
  await move(page, { 1: -1 }, 200);
  await expectState(page, 'flying');
  await expect(page.locator('#thr')).toHaveText(/^\d+$/);
});

test('the controller setup fits on each screen', async ({ page }) => {
  await connect(page, radio);
  await openControls(page);
  for (const size of [
    { width: 320, height: 568 },
    { width: 360, height: 740 },
    { width: 740, height: 360 },
    { width: 1280, height: 800 },
  ]) {
    await page.setViewportSize(size);
    await page.clock.runFor(50);
    const scroll = page.locator('#panel .scroll');
    expect(await scroll.evaluate((el) => el.scrollWidth - el.clientWidth)).toBe(0);
    await page.getByRole('button', { name: 'Set up the sticks' }).click();
    await page.clock.runFor(50);
    await expect(status(page)).toBeInViewport({ ratio: 1 });
    await expect(page.getByRole('button', { name: 'Next' })).toBeInViewport({ ratio: 1 });
    await page.getByRole('button', { name: 'Cancel' }).click();
    await page.clock.runFor(50);
  }
});
