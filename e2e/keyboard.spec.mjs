// Holds real keys on the real page. A controlled clock makes the time of each press exact.
import { test, expect } from '@playwright/test';

const deck = (page) => page.locator('#deck');
const throttle = async (page) => Number(await page.locator('#thr').textContent());

test.beforeEach(async ({ page }) => {
  await page.clock.install({ time: 0 });
  await page.goto('/?mission=pad&level=1');
  await page.clock.pauseAt(10000);
  await page.keyboard.press('Space');
  await page.clock.runFor(100);
  await expect(deck(page)).toHaveAttribute('data-state', 'flying');
  expect(await throttle(page)).toBe(32);
});

async function hold(page, key, ms) {
  await page.keyboard.down(key);
  await page.clock.runFor(ms);
}

test('a tap of W or S changes the throttle a little and it stays there', async ({ page }) => {
  for (const [key, low, high] of [
    ['KeyW', 33, 35],
    ['KeyS', 31, 33],
  ]) {
    await hold(page, key, 100);
    await page.keyboard.up(key);
    await page.clock.runFor(50);
    const after = await throttle(page);
    expect(after).toBeGreaterThanOrEqual(low);
    expect(after).toBeLessThanOrEqual(high);
    await page.clock.runFor(500);
    expect(await throttle(page)).toBe(after);
  }
});

test('a held W or S soon reaches the end of the throttle', async ({ page }) => {
  await hold(page, 'KeyS', 450);
  expect(await throttle(page)).toBe(0);
  await page.keyboard.up('KeyS');
  await hold(page, 'KeyW', 750);
  expect(await throttle(page)).toBe(100);
});

test('Shift with an arrow key moves the stick to its edge', async ({ page }) => {
  const offset = () =>
    page.locator('#right .handle').evaluate((el) => parseFloat(el.style.transform.split('(')[1]));
  await hold(page, 'ArrowRight', 200);
  const limited = await offset();
  await hold(page, 'Shift', 200);
  expect(limited / (await offset())).toBeCloseTo(0.36, 2);
  await page.keyboard.up('ArrowRight');
  await page.clock.runFor(50);
  expect(await offset()).toBe(0);
});

for (const [name, stop, state] of [
  ['a pause', (page) => page.keyboard.press('Space'), 'paused'],
  [
    'a lost window focus',
    (page) =>
      page
        .locator('body')
        .evaluate((el) => el.ownerDocument.defaultView.dispatchEvent(new Event('blur'))),
    'paused',
  ],
  ['a reset', (page) => page.keyboard.press('KeyR'), 'ready'],
]) {
  test(`${name} during a held W stops the throttle and the next press starts gently`, async ({
    page,
  }) => {
    await hold(page, 'KeyW', 300);
    await stop(page);
    await expect(deck(page)).toHaveAttribute('data-state', state);
    await page.keyboard.press('Space');
    await page.clock.runFor(100);
    await expect(deck(page)).toHaveAttribute('data-state', 'flying');
    const before = await throttle(page);
    await page.clock.runFor(300);
    expect(await throttle(page)).toBe(before);
    await page.keyboard.up('KeyW');
    await hold(page, 'KeyW', 100);
    const change = (await throttle(page)) - before;
    expect(change).toBeGreaterThanOrEqual(1);
    expect(change).toBeLessThanOrEqual(4);
  });
}
