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
async function setUpRadio(page) {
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
  await expect(save).toBeDisabled();
  for (const position of [-1, 1, 0]) await move(page, [position, position, position, position]);
  await save.click();
  await page.clock.runFor(50);
  await expect(status(page)).toHaveText('Radiomaster TX16S Joystick is ready.');
}

test('a gamepad launches, flies, pauses and resets', async ({ page }) => {
  await connect(page, xbox);
  await expect(page.getByText('Gamepad ready')).toBeVisible();
  await expectState(page, 'ready');
  await press(page, 0);
  await expectState(page, 'flying');
  const start = await throttle(page);
  await move(page, { 1: -1 }, 200);
  await move(page, { 1: 0 });
  const raised = await throttle(page);
  expect(raised).toBeGreaterThan(start + 20);
  await page.clock.runFor(300);
  expect(await throttle(page)).toBe(raised);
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
  await page.getByRole('button', { name: 'RC transmitter' }).click();
  await page.clock.runFor(50);
  await expect(page.locator('#controllerNote')).toContainText('The stick position is the throttle');
  await page.getByRole('button', { name: 'Gamepad', exact: true }).click();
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
