import { expect } from '@playwright/test';

// These keys fly from the start of Easy Kestrel and land on the pad. `null` is a pause.
// Each time is a whole number of drawn frames (16 ms), so each flight is the same.
const landing = [
  ['ArrowUp', 352],
  ['KeyW', 64],
  [null, 3840],
  ['ArrowDown', 800],
  [null, 640],
  ['ArrowUp', 448],
  [null, 320],
  ['KeyS', 192],
  [null, 4000],
];

// Call `page.clock.install()` before the page opens.
export async function landAtKestrel(page) {
  await page.clock.pauseAt((await page.evaluate(() => Date.now())) + 1000);
  await page.keyboard.press('Space');
  await page.clock.runFor(96);
  for (const [key, ms] of landing) {
    if (key) await page.keyboard.down(key);
    await page.clock.runFor(ms);
    if (key) await page.keyboard.up(key);
  }
  await page.clock.resume();
  await expect(page.getByRole('heading', { level: 1, name: 'Touchdown' })).toBeVisible();
}
