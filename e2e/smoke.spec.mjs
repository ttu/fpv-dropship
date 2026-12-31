// Opens the real page, which `npm test` does not do. An error anywhere on the page fails the test.
import { writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { test as base, expect } from '@playwright/test';
import { missions } from '../dist/missions.mjs';
import { portableHTML } from '../scripts/portable.mjs';

const test = base.extend({
  page: async ({ page }, use) => {
    const errors = [];
    page.on('pageerror', (error) => errors.push(error.message));
    page.on('console', (message) => message.type() === 'error' && errors.push(message.text()));
    await use(page);
    expect(errors).toEqual([]);
  },
});
const deck = (page) => page.locator('#deck');

async function launch(page) {
  await page.getByRole('button', { name: 'Launch' }).click();
  await expect(deck(page)).toHaveAttribute('data-state', 'flying');
  await page.waitForTimeout(700); // about 40 drawn frames
  await expect(deck(page)).toHaveAttribute('data-state', 'flying');
}

for (const [key, { name }] of Object.entries(missions)) {
  test(`${name} opens, launches, pauses and resets`, async ({ page }) => {
    await page.goto(`/?mission=${key}&level=1`);
    await expect(page.getByRole('heading', { level: 1, name })).toBeVisible();
    await launch(page);
    await page.getByRole('button', { name: 'Pause flight' }).click();
    await expect(deck(page)).toHaveAttribute('data-state', 'paused');
    await page.getByRole('button', { name: 'Reset flight' }).click();
    await expect(deck(page)).toHaveAttribute('data-state', 'ready');
  });
}

for (const [key, text] of [
  ['valley', /^EXIT 1\.\d km · AGL \d+\.\dm · GRID 8\.4m$/],
  ['rescue', /^01:4\d · Patient 1\/3 · \d+ m$/],
  ['courier', /^\d\d:\d\d · Courier \d+\.\d \/ 19\.6 m$/],
]) {
  test(`${missions[key].name} shows distances with at most one decimal in flight`, async ({
    page,
  }) => {
    await page.goto(`/?mission=${key}&level=3`);
    await launch(page);
    await expect(page.locator('#range')).toHaveText(text);
  });
}

test('a flight into the canyon wall shows a tip and can start again', async ({ page }) => {
  await page.goto('/?mission=valley&level=1');
  await page.keyboard.press('Space');
  for (const key of ['Shift', 'KeyW', 'ArrowUp']) await page.keyboard.down(key);
  await expect(deck(page)).toHaveAttribute('data-state', 'crashed', { timeout: 15000 });
  // The time of each key press varies, so the drone can hit the slope or the floor.
  await expect(
    page.getByRole('heading', { level: 1, name: /^(Terrain|Ground) impact$/ }),
  ).toBeVisible();
  await expect(page.locator('#objective')).not.toBeEmpty();
  await page.getByRole('button', { name: 'Retry' }).click();
  await expect(deck(page)).toHaveAttribute('data-state', 'flying');
});

test('Board the Wayfarer warns before the drone reaches the top of the flight area', async ({
  page,
}) => {
  await page.goto('/?mission=carrier&level=1');
  await page.keyboard.press('Space');
  for (const key of ['Shift', 'KeyW']) await page.keyboard.down(key);
  await expect(page.getByText('Flight area ends · Descend')).toBeVisible({ timeout: 15000 });
  await expect(deck(page)).toHaveAttribute('data-state', 'flying');
  await expect(page.getByRole('heading', { level: 1, name: 'Outside flight area' })).toBeVisible({
    timeout: 10000,
  });
});

async function tabTo(page, button) {
  for (let i = 0; i < 10; i++) {
    await page.keyboard.press('Tab');
    if (await button.evaluate((el) => el.matches(':focus'))) return;
  }
  throw new Error('Tab did not reach the button');
}

test('Space presses a button that the player reached with Tab', async ({ page }) => {
  await page.goto('/?mission=pad&level=1');
  await tabTo(page, page.locator('#speaker'));
  await page.keyboard.press('Space');
  await expect(page.getByRole('button', { name: 'Mute motor sound' })).toBeVisible();
  await expect(deck(page)).toHaveAttribute('data-state', 'ready');
  // The sound button keeps the focus, but a flight key makes Space pause again.
  await page.keyboard.press('KeyW');
  await expect(deck(page)).toHaveAttribute('data-state', 'flying');
  await page.keyboard.press('Space');
  await expect(deck(page)).toHaveAttribute('data-state', 'paused');
  await expect(page.getByRole('button', { name: 'Mute motor sound' })).toBeVisible();
});

test('Space launches, pauses and resumes from the focused Launch button', async ({ page }) => {
  await page.goto('/?mission=pad&level=1');
  await tabTo(page, page.locator('#go'));
  for (const state of ['flying', 'paused', 'flying']) {
    await page.keyboard.press('Space');
    await expect(deck(page)).toHaveAttribute('data-state', state);
  }
});

test('Space presses the focused Pause button once and then resumes', async ({ page }) => {
  await page.goto('/?mission=pad&level=1');
  await page.keyboard.press('KeyW');
  await tabTo(page, page.locator('#suspend'));
  for (const state of ['paused', 'flying']) {
    await page.keyboard.press('Space');
    await expect(deck(page)).toHaveAttribute('data-state', state);
  }
});

test('Space launches and pauses after a mouse click on a button', async ({ page }) => {
  await page.goto('/?mission=pad&level=1');
  await page.locator('#speaker').click();
  await expect(page.getByRole('button', { name: 'Mute motor sound' })).toBeVisible();
  await page.keyboard.press('KeyR');
  for (const state of ['flying', 'paused']) {
    await page.keyboard.press('Space');
    await expect(deck(page)).toHaveAttribute('data-state', state);
  }
  await expect(page.getByRole('button', { name: 'Mute motor sound' })).toBeVisible();
});

test('Space launches after the mouse opened the mission list and Escape closed it', async ({
  page,
}) => {
  await page.goto('/?mission=pad&level=1');
  await page.locator('#pick').click();
  await page.keyboard.press('Tab');
  await page.keyboard.press('Escape');
  await expect(page.locator('#picker')).toBeHidden();
  await page.keyboard.press('Space');
  await expect(deck(page)).toHaveAttribute('data-state', 'flying');
});

test('a landing at Kestrel shows more than the paint under the drone', async ({ page }) => {
  await page.goto('/?mission=pad&level=1');
  await page.keyboard.press('Space');
  await page.keyboard.press('KeyS', { delay: 100 }); // Easy accepts 1 to 9% less throttle.
  await expect(page.getByRole('heading', { level: 1, name: 'Touchdown' })).toBeVisible({
    timeout: 15000,
  });
  const paint = () =>
    page.locator('#world').evaluate((canvas) => {
      const { data } = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height);
      let count = 0;
      for (let i = 0; i < data.length; i += 4) if (data[i] > data[i + 2] + 30) count++;
      return count / (data.length / 4);
    });
  await expect.poll(paint).toBeGreaterThan(0.01);
  expect(await paint()).toBeLessThan(0.5);
});

test('settings and the choice of mission are still there after a reload', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Flight settings' }).click();
  await page.getByLabel('Video signal').selectOption('clean');
  await page.getByRole('button', { name: 'Close settings' }).click();
  await page.getByRole('button', { name: 'Select flight' }).click();
  await page.getByRole('button', { name: /City Free Flight/ }).click();
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1, name: 'City Free Flight' })).toBeVisible();
  await expect(deck(page)).toHaveAttribute('data-video', 'clean');
});

for (const bad of [
  { hover: 'abc' },
  { mode: 77 },
  { actual: null },
  { topSpeed: 'fast' },
  { speed: null },
  { course: 'zzz', level: 8 },
]) {
  test(`the game flies with the damaged setting ${JSON.stringify(bad)}`, async ({ page }) => {
    await page.addInitScript(
      (saved) => localStorage.setItem('vector.flight.1', saved),
      JSON.stringify({ video: 'clean', ...bad }),
    );
    await page.goto('/');
    await launch(page);
    for (const id of ['#thr', '#vel', '#alt'])
      await expect(page.locator(id)).toHaveText(/^[\d.]+$/);
    const deadline = page.locator('#deadline');
    await expect(deadline).toHaveText(/\d/);
    await expect(deadline).not.toHaveText(await deadline.textContent()); // The time runs.
    await expect(deck(page)).toHaveAttribute('data-video', 'clean');
    await page.getByRole('button', { name: 'Flight settings' }).click();
    await expect(page.locator('#maxRates')).toHaveText('Full stick · 650 / 650 / 500 °/s');
  });
}

test('the start screen shows the keys on a computer, but not on a phone', async ({
  page,
}, info) => {
  const left = page.locator('#left .keys');
  const right = page.locator('#right .keys');
  const touchTip = page.getByText('Best with touch controls on a phone or tablet');
  await page.goto('/');
  if (info.project.name === 'phone') {
    await expect(page.getByRole('button', { name: 'Launch' })).toBeVisible();
    for (const size of [
      { width: 360, height: 740 },
      { width: 740, height: 360 },
    ]) {
      await page.setViewportSize(size);
      for (const help of [left, right, touchTip]) await expect(help).toBeHidden();
    }
    return;
  }
  await expect(touchTip).toBeVisible();
  await expect(page.getByText('SpaceLAUNCH')).toBeVisible();
  await expect(left).toHaveText('WSTHROTTLEADYAW');
  await expect(right).toHaveText('↑↓PITCH←→ROLL');

  await page.getByRole('button', { name: 'Flight settings' }).click();
  await page.getByRole('button', { name: 'Controls', exact: true }).click();
  await page.getByLabel('Stick layout').selectOption('1');
  await page.getByRole('button', { name: 'Close settings' }).click();
  await expect(left).toHaveText('↑↓PITCHADYAW');
  await expect(right).toHaveText('WSTHROTTLE←→ROLL');

  await launch(page);
  for (const help of [left, right, touchTip]) await expect(help).toBeHidden();
});

test('the standalone file works without a server', async ({ page }, info) => {
  const file = info.outputPath('offline.html');
  writeFileSync(file, portableHTML());
  await page.goto(pathToFileURL(file).href);
  await launch(page);
});
