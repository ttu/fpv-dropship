/* global document, getComputedStyle, innerHeight, innerWidth */
import { test, expect } from '@playwright/test';
import { missions } from '../dist/missions.mjs';

const sizes = [
  [360, 740],
  [360, 640],
  [740, 360],
  [800, 900],
  [1280, 800],
];
const deck = (page) => page.locator('#deck');
const heading = (page) => page.getByRole('heading', { name: 'Hard to fly at first' });

// Returns the parts of the start screen that overlap each other or leave the screen.
const problems = (page) =>
  page.evaluate(() => {
    const box = (selector) => {
      const el = document.querySelector(selector);
      if (!el.checkVisibility({ opacityProperty: true, visibilityProperty: true })) return null;
      const range = document.createRange();
      range.selectNodeContents(el);
      return (el.matches('#objective') ? range : el).getBoundingClientRect();
    };
    const overlap = (a, b) =>
      a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
    const others =
      '#missionName,#objective,#bests,#gyro,#telemetry,#go,#pick,#left .dial,#right .dial,#left .keys,#right .keys,#ready .keys,nav,.identity';
    const found = [];
    const compare = (part, selectors) => {
      const a = box(part);
      if (!a) return;
      for (const other of selectors.split(',')) {
        const b = box(other);
        if (other !== part && b && overlap(a, b)) found.push(`${part} covers ${other}`);
      }
    };
    compare('#warning', others);
    compare('#ready .keys', '#missionName,#objective,#bests');
    compare('#go', '#left .keys,#right .keys,#left .dial,#right .dial');
    for (const part of ['#warning', '#go']) {
      const a = box(part);
      if (!a || a.top < 0 || a.left < 0 || a.bottom > innerHeight || a.right > innerWidth)
        found.push(`${part} is not on the screen`);
    }
    return found;
  });

async function checkSizes(page) {
  for (const [width, height] of sizes) {
    await page.setViewportSize({ width, height });
    await expect(heading(page)).toBeVisible();
    expect(await problems(page), `${width}x${height}`).toEqual([]);
  }
}

for (const [key, { name }] of Object.entries(missions)) {
  test(`${name} warns that the ship is hard to fly, and covers nothing`, async ({ page }) => {
    await page.goto(`/?mission=${key}&level=1`);
    await expect(page.locator('#warning p')).toHaveText(
      'This ship flies like a real FPV drone in acro mode, with no assistance. Release the stick and it stays tilted. New? Start with Kestrel Outpost.',
    );
    await checkSizes(page);
    await page.getByRole('button', { name: 'Launch' }).click();
    await expect(deck(page)).toHaveAttribute('data-state', 'flying');
    await expect(heading(page)).toBeHidden();
  });
}

test('the warning is large next to the task', async ({ page }) => {
  await page.goto('/?mission=pad&level=1');
  const size = (selector) =>
    page.locator(selector).evaluate((el) => parseFloat(getComputedStyle(el).fontSize));
  for (const [width, height] of sizes) {
    await page.setViewportSize({ width, height });
    const task = await size('#objective');
    expect(await size('#warning h2')).toBeGreaterThan(task * 1.4);
    expect(await size('#warning p')).toBeGreaterThanOrEqual(task);
  }
});

test('the warning leaves the points of the last Free flight visible, and is not on the pause screen', async ({
  page,
}) => {
  await page.goto('/?mission=free&level=1');
  await page.keyboard.press('Space');
  await expect(page.locator('#points')).toHaveText(/^[1-9]\d* pts$/, { timeout: 10000 });
  await page.keyboard.press('Space');
  await expect(deck(page)).toHaveAttribute('data-state', 'paused');
  await expect(heading(page)).toBeHidden();
  await page.keyboard.press('KeyR');
  await expect(page.locator('#bests')).toBeVisible();
  await checkSizes(page);
});

test('the warning is not on the crash screen', async ({ page }) => {
  await page.goto('/?mission=valley&level=1');
  await page.keyboard.press('Space');
  for (const key of ['Shift', 'KeyW', 'ArrowUp']) await page.keyboard.down(key);
  await expect(deck(page)).toHaveAttribute('data-state', 'crashed', { timeout: 15000 });
  await expect(heading(page)).toBeHidden();
});

test('the warning is not on the result screen', async ({ page }) => {
  await page.goto('/?mission=pad&level=1');
  await page.keyboard.press('Space');
  await page.keyboard.press('KeyS', { delay: 200 });
  await expect(deck(page)).toHaveAttribute('data-state', 'complete', { timeout: 15000 });
  await expect(heading(page)).toBeHidden();
});
