import { test as base, expect } from '@playwright/test';
import { landAtKestrel } from './kestrel.mjs';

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
const rows = (page) => page.locator('#scoreList li');
const daysAgo = (days) => Date.now() - days * 24 * 3600 * 1000;

// Puts saved data in the browser once, so a reload shows what the game saved.
async function openWith(page, saved, address = '/?mission=port&level=1') {
  await page.goto(address);
  await page.evaluate((items) => {
    for (const [key, value] of Object.entries(items)) localStorage.setItem(key, value);
  }, saved);
  await page.goto(address);
}
async function openScores(page) {
  await page.getByRole('button', { name: 'Select flight' }).click();
  await page.getByRole('button', { name: 'Scores', exact: true }).click();
  await expect(page.locator('#scores')).toBeVisible();
}
test('a landing shows its time and the bests, and the scores stay after a reload', async ({
  page,
}) => {
  await page.clock.install();
  await page.goto('/?mission=pad&level=1');
  await landAtKestrel(page);
  await expect(page.locator('#bests')).toHaveText(
    /^Time (\d\d:\d\d\.\d\d) Today \1 7 days \1 Ever \1 $/,
  );
  await landAtKestrel(page);
  await page.getByRole('button', { name: 'Reset flight' }).click();
  await expect(page.locator('#bests')).toBeHidden();
  await page.reload();
  await openScores(page);
  await expect(rows(page)).toHaveCount(2);
  const times = await rows(page).locator('b').allTextContents();
  await expect(page.locator('summary .bests b').first()).toHaveText(times.sort()[0]);
});

test('a crash in Follow the Leader gives a score, and a crash in a race gives none', async ({
  page,
}) => {
  test.setTimeout(60000);
  for (const [mission, shown] of [
    ['courier', true],
    ['valley', false],
  ]) {
    await page.goto(`/?mission=${mission}&level=1`);
    await page.keyboard.press('Space');
    for (const key of ['Shift', 'KeyW']) await page.keyboard.down(key);
    await expect(deck(page)).toHaveAttribute('data-state', 'crashed', { timeout: 20000 });
    for (const key of ['Shift', 'KeyW']) await page.keyboard.up(key);
    await expect(page.locator('#bests')).toBeVisible({ visible: shown });
  }
});

const saved = {
  'vector.scores.port.1.80.1.route2': JSON.stringify([
    { value: 90, at: daysAgo(30) },
    null,
    { value: 'damaged' },
    { value: 100, at: Date.now() },
  ]),
  'vector.scores.valley.1.80.1': '[{"value":',
  'vector.best.1.standard': '31.5',
  'vector.completed': '{"port":true}',
};

test('the player erases one score and then all scores, and the Clear mark stays', async ({
  page,
}, info) => {
  await openWith(page, saved);
  await openScores(page);
  const press = (button) => (info.project.name === 'phone' ? button.tap() : button.click());
  const race = page.locator('details', { hasText: 'Race to the Outpost' });
  const lap = page.locator('details', { hasText: 'Gate circuit' });
  await expect(page.locator('#scoreList details')).toHaveCount(2);
  await expect(race.locator('.bests')).toHaveText(
    /Today 01:40\.00 7 days 01:40\.00 Ever 01:30\.00/,
  );
  await expect(lap.locator('.bests')).toHaveText(/Today – 7 days – Ever 00:31\.50/);

  await press(race.getByRole('button', { name: /Erase 01:30\.00/ }));
  await press(page.getByRole('button', { name: 'Cancel' }));
  await expect(race.locator('li')).toHaveCount(2);
  await press(race.getByRole('button', { name: /Erase 01:30\.00/ }));
  await press(page.getByRole('button', { name: 'Erase', exact: true }));
  await expect(race.locator('li')).toHaveCount(1);
  await expect(race.locator('.bests')).toHaveText(/Ever 01:40\.00/);

  await page.reload();
  await openScores(page);
  await expect(race.locator('li')).toHaveCount(1);
  await press(page.getByRole('button', { name: 'Erase all scores' }));
  await press(page.getByRole('button', { name: 'Erase', exact: true }));
  await expect(page.getByText('No scores yet.')).toBeVisible();

  await page.reload();
  await openScores(page);
  await expect(page.getByText('No scores yet.')).toBeVisible();
  await press(page.getByRole('button', { name: 'Close scores' }));
  await expect(page.locator('#choices em')).toHaveText('✓ Clear');
});

test('the Scores page works with only the keyboard', async ({ page }) => {
  await openWith(page, saved);
  const focus = page.locator(':focus');
  const tabTo = async (target) => {
    for (let i = 0; i < 20; i++) {
      await page.keyboard.press('Tab');
      if (await target.evaluate((el) => el.matches(':focus'))) return;
    }
    throw new Error('Tab did not reach the control');
  };
  await tabTo(page.locator('#pick'));
  await page.keyboard.press('Enter');
  await tabTo(page.locator('#openScores'));
  await page.keyboard.press('Enter');
  const lap = page.locator('details', { hasText: 'Gate circuit' });
  await tabTo(lap.locator('summary'));
  await page.keyboard.press('Space');
  await expect(lap.locator('li')).toBeVisible();
  await tabTo(lap.locator('li button'));
  await page.keyboard.press('Enter');
  await expect(focus).toHaveText('Cancel');
  await page.keyboard.press('Escape');
  await expect(lap.locator('li button')).toBeFocused();
  await page.keyboard.press('Enter');
  await tabTo(page.locator('#erase'));
  await page.keyboard.press('Enter');
  await expect(lap).toHaveCount(0);
  await expect(page.locator('#closeScores')).toBeFocused();
  await tabTo(rows(page).first().locator('button'));
  await page.keyboard.press('Enter');
  await tabTo(page.locator('#erase'));
  await page.keyboard.press('Space');
  await expect(rows(page)).toHaveCount(1);
  await expect(rows(page).locator('button')).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(page.locator('#scores')).toBeHidden();
  await page.keyboard.press('Escape');
  await expect(deck(page)).toHaveAttribute('data-state', 'ready');
});

test('a landing still shows the result when the browser blocks storage', async ({ page }) => {
  await page.addInitScript(() => {
    for (const name of ['getItem', 'setItem', 'removeItem'])
      Storage.prototype[name] = () => {
        throw new Error('blocked');
      };
  });
  await page.clock.install();
  await page.goto('/?mission=pad&level=1');
  await landAtKestrel(page);
  await expect(page.locator('#bests')).toHaveText(/^Time (\S+) Today \1 7 days \1 Ever \1 $/);
  await openScores(page);
  await expect(page.getByText('No scores yet.')).toBeVisible();
});

test('each gate circuit shows its own gate count and best lap', async ({ page }) => {
  const laps = {
    'vector.best.1.standard': '31.5',
    'vector.scores.longcircuit.1.80.1': JSON.stringify([{ value: 52.25, at: Date.now() }]),
  };
  for (const [mission, gates, best] of [
    ['circuit', '00 / 12', 'Best circuit at 1× speed · 00:31.50'],
    ['longcircuit', '00 / 18', 'Best long circuit at 1× speed · 00:52.25'],
  ]) {
    await openWith(page, laps, `/?mission=${mission}`);
    await expect(page.locator('#progress')).toHaveText(gates);
    await page.getByRole('button', { name: 'Flight settings' }).click();
    await expect(page.locator('#personal')).toHaveText(best);
    await page.getByRole('button', { name: 'Done' }).click();
  }
  await openScores(page);
  for (const [name, best] of [
    ['Gate circuit', '00:31.50'],
    ['Long circuit', '00:52.25'],
  ])
    await expect(
      page.locator('#scoreList details', { hasText: name }).locator('.bests'),
    ).toHaveText(new RegExp(`Ever ${best}`));
});
