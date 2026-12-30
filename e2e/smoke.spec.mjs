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

test('the standalone file works without a server', async ({ page }, info) => {
  const file = info.outputPath('offline.html');
  writeFileSync(file, portableHTML());
  await page.goto(pathToFileURL(file).href);
  await launch(page);
});
