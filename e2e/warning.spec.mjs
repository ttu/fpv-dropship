/* global document, getComputedStyle, innerHeight, innerWidth, window */
import { test, expect } from '@playwright/test';
import { missions } from '../dist/missions/index.mjs';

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
      'This ship flies like a real FPV drone in acro mode, with no assistance. Release the stick and it stays tilted. ' +
        (key === 'free'
          ? 'New? Free flight is already selected.'
          : 'New? Start with Free flight practice.'),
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

const reload = async (page) => {
  await page.reload();
  await expect(page.locator('#objective')).not.toBeEmpty(); // The game started.
};
async function chooseFlight(page, name) {
  await page.getByRole('button', { name: 'Select flight' }).click();
  await page.locator('#choices').getByRole('button', { name }).click();
  await expect(page.getByRole('heading', { level: 1, name })).toBeVisible();
}

test('the warning stays until the first launch and never comes back', async ({ page }) => {
  await page.goto('/?mission=pad&level=1');
  await expect(heading(page)).toBeVisible();
  await chooseFlight(page, 'Gate circuit');
  await page.getByRole('button', { name: 'Reset flight' }).click();
  await expect(heading(page)).toBeVisible();

  await page.getByRole('button', { name: 'Launch' }).click();
  await expect(deck(page)).toHaveAttribute('data-state', 'flying');
  await expect(heading(page)).toBeHidden();
  await page.getByRole('button', { name: 'Pause flight' }).click();
  await expect(deck(page)).toHaveAttribute('data-state', 'paused');
  await expect(heading(page)).toBeHidden();
  await page.getByRole('button', { name: 'Reset flight' }).click();
  await expect(deck(page)).toHaveAttribute('data-state', 'ready');
  await expect(heading(page)).toBeHidden();
  await chooseFlight(page, 'Landing practice');
  await expect(heading(page)).toBeHidden();
  await reload(page);
  await expect(heading(page)).toBeHidden();
});

test('the second load has no warning, also without a launch', async ({ page }) => {
  await page.goto('/?mission=pad&level=1');
  await expect(heading(page)).toBeVisible();
  await reload(page);
  await expect(heading(page)).toBeHidden();
});

test('the game works and warns on each load when the browser blocks storage', async ({ page }) => {
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.addInitScript(() =>
    Object.defineProperty(window, 'localStorage', {
      get() {
        throw new Error('Blocked');
      },
    }),
  );
  await page.goto('/?mission=pad&level=1');
  for (let load = 0; load < 2; load++) {
    await expect(heading(page)).toBeVisible();
    await page.getByRole('button', { name: 'Launch' }).click();
    await expect(deck(page)).toHaveAttribute('data-state', 'flying');
    await expect(heading(page)).toBeHidden();
    await reload(page);
  }
  expect(errors).toEqual([]);
});

test('a damaged saved value shows the warning once more', async ({ page }) => {
  await page.goto('/?mission=pad&level=1');
  await page.evaluate(() => localStorage.setItem('vector.warned', '{damaged'));
  await reload(page);
  await expect(heading(page)).toBeVisible();
  await reload(page);
  await expect(heading(page)).toBeHidden();
});

test('without the warning the readings, the gauge and the keys show again', async ({
  page,
}, info) => {
  await page.goto('/?mission=pad&level=1');
  await reload(page);
  const keys = ['#left .keys', '#right .keys', '#ready .keys'];
  // The gauge gives its space to the keys in an upright window with a mouse.
  const visible =
    info.project.name === 'phone'
      ? [
          [360, 740, ['#telemetry', '#gyro']],
          [360, 640, ['#telemetry', '#gyro']],
          [740, 360, ['#telemetry', '#gyro']],
        ]
      : [
          [600, 720, ['#telemetry', ...keys]],
          [800, 900, ['#telemetry', ...keys]],
          [1280, 800, ['#telemetry', '#gyro', ...keys]],
        ];
  for (const [width, height, parts] of visible) {
    await page.setViewportSize({ width, height });
    for (const part of parts) {
      await expect(page.locator(part)).toBeVisible();
      await expect(page.locator(part)).toHaveCSS('opacity', '1');
    }
  }
});
