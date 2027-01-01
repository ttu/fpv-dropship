import { test, expect } from '@playwright/test';

const deck = (page) => page.locator('#deck');
const points = (page) => page.locator('#points');
const result = (page) => page.locator('#bests');
const rows = (page) => page.locator('#scoreList li');
const isPhone = (info) => info.project.name === 'phone';
const press = (button, info) => (isPhone(info) ? button.tap() : button.click());

async function launch(page, info) {
  if (isPhone(info)) await page.locator('#go').tap();
  else await page.keyboard.press('Space');
  await expect(deck(page)).toHaveAttribute('data-state', 'flying');
}
// Free flight starts low and in motion, so it earns points without any input.
const earnPoints = (page) => expect(points(page)).toHaveText(/^[1-9]\d* pts$/, { timeout: 10000 });
async function openScores(page, info) {
  await press(page.locator('#pick'), info);
  await press(page.locator('#openScores'), info);
}

test('the points of Free flight show in flight, on pause and after a reset, and stay saved', async ({
  page,
}, info) => {
  await page.goto('/?mission=free&level=1');
  await launch(page, info);
  await earnPoints(page);
  await (isPhone(info) ? page.locator('#suspend').tap() : page.keyboard.press('Space'));
  const objective = page.locator('#objective');
  await expect(objective).toHaveText(/^[1-9]\d* pts in 00:\d\d\.\d\d$/);
  const flight = await objective.textContent(),
    best = flight.split(' ')[0];
  // The second reset must not save the flight again.
  for (let i = 0; i < 2; i++) {
    await (isPhone(info) ? page.locator('#restart').tap() : page.keyboard.press('KeyR'));
    await expect(deck(page)).toHaveAttribute('data-state', 'ready');
    await expect(result(page)).toHaveText(`${flight} Today ${best} 7 days ${best} Ever ${best} `);
  }
  await expect(points(page)).toHaveText('0 pts');

  await page.reload();
  await expect(result(page)).toBeHidden();
  await openScores(page, info);
  await expect(rows(page)).toHaveCount(1);
  await expect(rows(page).locator('b')).toHaveText(best + ' pts');
  await press(rows(page).getByRole('button'), info);
  await press(page.locator('#erase'), info);
  await expect(page.getByText('No scores yet.')).toBeVisible();
});

test('a crash in Free flight saves its points once', async ({ page }, info) => {
  test.setTimeout(60000);
  await page.goto('/?mission=free&level=1');
  await launch(page, info);
  await earnPoints(page);
  for (const key of ['Shift', 'KeyW', 'ArrowUp']) await page.keyboard.down(key);
  await expect(deck(page)).toHaveAttribute('data-state', 'crashed', { timeout: 30000 });
  for (const key of ['Shift', 'KeyW', 'ArrowUp']) await page.keyboard.up(key);
  await expect(result(page)).toHaveText(/^[\d,]+ pts in \S+ Today/);
  await press(page.getByRole('button', { name: 'Retry' }), info);
  await expect(points(page)).toHaveText(/^\d pts$/); // The next flight starts at 0.
  await page.goto('/?mission=free&level=1');
  await openScores(page, info);
  await expect(rows(page)).toHaveCount(1);
});

test('a new time scale or another flight ends Free flight, with its points under the old settings', async ({
  page,
}, info) => {
  await page.goto('/?mission=free&level=2');
  await launch(page, info);
  await earnPoints(page);
  await press(page.locator('#tune'), info);
  await page.getByLabel('Time scale').selectOption('.6');
  await press(page.locator('#close'), info);
  await expect(result(page)).toHaveText(/^[1-9]\d* pts in/);

  await launch(page, info);
  await earnPoints(page);
  await press(page.locator('#suspend'), info);
  await press(page.locator('#pick'), info);
  await press(page.getByRole('button', { name: /City Free Flight/ }), info);
  await expect(result(page)).toBeHidden();
  await expect(points(page)).toBeHidden();
  await launch(page, info);
  await expect(page.locator('#elapsed')).toBeVisible();
  await expect(points(page)).toBeHidden();
  await press(page.locator('#suspend'), info);

  await openScores(page, info);
  await expect(page.locator('summary')).toHaveText([/80 km\/h · 1×/, /80 km\/h · 0\.6×/]);
  for (const section of await page.locator('#scoreList details').all())
    await expect(section.locator('li')).toHaveCount(1);
});

test('Harbor Free Flight shows no points, and its old scores are hidden but stay saved', async ({
  page,
}, info) => {
  test.setTimeout(60000);
  const key = 'vector.scores.harbor.1.80.1',
    old = JSON.stringify([{ value: 640, at: Date.now() }]),
    objective = page.locator('#objective');
  await page.goto('/?mission=harbor');
  await page.evaluate(([name, value]) => localStorage.setItem(name, value), [key, old]);
  await page.reload();
  await launch(page, info);
  for (const key of ['Shift', 'KeyW', 'ArrowUp']) await page.keyboard.down(key);
  await expect(page.locator('#elapsed')).toBeVisible();
  await expect(points(page)).toBeHidden();
  await expect(deck(page)).toHaveAttribute('data-state', 'crashed', { timeout: 30000 });
  for (const key of ['Shift', 'KeyW', 'ArrowUp']) await page.keyboard.up(key);
  await expect(result(page)).toBeHidden();

  await press(page.getByRole('button', { name: 'Retry' }), info);
  await press(page.locator('#suspend'), info);
  await expect(objective).toHaveText(/^Fly under the tall bridges/);
  await press(page.locator('#restart'), info);
  await expect(deck(page)).toHaveAttribute('data-state', 'ready');
  await expect(result(page)).toBeHidden();
  await press(page.locator('#pick'), info);
  const card = page.getByRole('button', { name: /Harbor Free Flight/ });
  await expect(card).toBeVisible();
  await expect(card).not.toContainText('points');
  await press(page.locator('#openScores'), info);
  await expect(page.getByText('No scores yet.')).toBeVisible();
  expect(await page.evaluate((name) => localStorage.getItem(name), key)).toBe(old);
});
