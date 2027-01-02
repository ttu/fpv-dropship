// Opens the real page, which `npm test` does not do. An error anywhere on the page fails the test.
import { writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { test as base, expect } from '@playwright/test';
import { missions } from '../dist/missions/index.mjs';
import { landAtKestrel } from './kestrel.mjs';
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

test('Thread the Passes first shows the way to the first pass', async ({ page }) => {
  await page.goto('/?mission=narrows&level=1');
  await launch(page);
  await expect(page.locator('#range')).toHaveText(/^First pass · \d+ m$/);
});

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
  ['valley', /^EXIT 9\d\d m · AGL \d+\.\dm · GRID 8\.4m$/],
  ['rescue', /^01:1\d · Patient 1\/3 · \d+ m$/],
  ['courier', /^\d\d:\d\d · Leader \d+\.\d \/ 19\.6 m$/],
]) {
  test(`${missions[key].name} shows distances with at most one decimal in flight`, async ({
    page,
  }) => {
    await page.goto(`/?mission=${key}&level=3`);
    await launch(page);
    await expect(page.locator('#range')).toHaveText(text);
  });
}

for (const [width, height] of [
  [360, 740],
  [740, 360],
  [1280, 800],
]) {
  test(`the cliff warning is a box, the bend text is not, and both fit on ${width}x${height}`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height });
    await page.clock.install();
    await page.goto('/?mission=valley&level=1');
    await page.clock.pauseAt((await page.evaluate(() => Date.now())) + 1000);
    await page.getByRole('button', { name: 'Launch' }).click();
    const advice = page.locator('#advice');
    const fits = async () => {
      const text = await advice.boundingBox();
      const buttons = await page.locator('nav').boundingBox();
      expect(text.x).toBeGreaterThanOrEqual(4);
      expect(text.x + text.width).toBeLessThanOrEqual(width - 4);
      expect(text.x + text.width <= buttons.x || text.y >= buttons.y + buttons.height).toBe(true);
    };
    await page.clock.runFor(320);
    await expect(advice).toHaveText('Bend 1/15 · Follow green lights');
    await expect(advice).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)');
    await fits();
    // With centered sticks, the drone flies straight at the right cliff of the narrow part.
    for (let i = 0; i < 120 && !/Cliff/.test(await advice.textContent()); i++)
      await page.clock.runFor(96);
    await expect(advice).toHaveText('Cliff right!');
    await expect(advice).toHaveCSS('background-color', 'rgb(255, 195, 97)');
    await fits();
  });
}

for (const [width, height] of [
  [360, 740],
  [740, 360],
  [1280, 800],
]) {
  test(`the wall warning in mission 3 is the same box and fits on ${width}x${height}`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height });
    // The canyon is at the end of a long descent, so this flight starts there, close to the left wall.
    await page.route('**/spawn.mjs*', async (route) => {
      const response = await route.fetch();
      const source = await response.text();
      const start = 'Object.assign(s, { x: -20 * k, y: 45 * k, z: 40 * k });';
      const body = source.replace('  basis(s);', start + '$&');
      expect(body).toContain(start);
      await route.fulfill({ response, body });
    });
    await page.clock.install();
    await page.goto('/?mission=descent&level=1');
    await page.clock.pauseAt((await page.evaluate(() => Date.now())) + 1000);
    await page.getByRole('button', { name: 'Launch' }).click();
    const advice = page.locator('#advice');
    await page.clock.runFor(320);
    await expect(advice).toHaveText('Terrain · Bank right');
    await expect(advice).toHaveCSS('background-color', 'rgb(255, 195, 97)');
    const text = await advice.boundingBox();
    const buttons = await page.locator('nav').boundingBox();
    expect(text.x).toBeGreaterThanOrEqual(4);
    expect(text.x + text.width).toBeLessThanOrEqual(width - 4);
    expect(text.x + text.width <= buttons.x || text.y >= buttons.y + buttons.height).toBe(true);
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

test('Board the Enemy Ship warns before the drone reaches the top of the flight area', async ({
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
  for (let i = 0; i < 20; i++) {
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
  await page.clock.install();
  await page.goto('/?mission=pad&level=1');
  await landAtKestrel(page);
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

test('the camera uptilt can change at Kestrel', async ({ page }) => {
  await page.goto('/?mission=pad&level=1');
  await page.getByRole('button', { name: 'Flight settings' }).click();
  await expect(page.locator('#set-tilt')).toBeEnabled();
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
      JSON.stringify({ video: 'clean', course: 'port', ...bad }),
    );
    await page.goto('/');
    await launch(page);
    for (const id of ['#thr', '#vel', '#alt'])
      await expect(page.locator(id)).toHaveText(/^[\d.]+$/);
    // Free flight replaces a damaged course. It has no deadline, so its flight time must run.
    const time = page.locator(bad.course ? '#elapsed' : '#deadline');
    await expect(time).toHaveText(/\d/);
    await expect(time).not.toHaveText(await time.textContent());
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

const repoLink = (page) => page.getByRole('link', { name: 'github.com/ttu/fpv-dropship' });
const mailLink = (page) => page.getByRole('link', { name: 'help@fpvdropship.app' });

async function openAbout(page) {
  await page.getByRole('button', { name: 'Flight settings' }).click();
  await page.getByRole('button', { name: 'About', exact: true }).click();
}

async function expectContactLinks(page) {
  await expect(page.getByRole('heading', { name: 'Open source' })).toBeVisible();
  await expect(repoLink(page)).toHaveAttribute('href', 'https://github.com/ttu/fpv-dropship');
  await expect(repoLink(page)).toHaveAttribute('target', '_blank');
  await expect(repoLink(page)).toHaveAttribute('rel', 'noopener');
  await expect(mailLink(page)).toHaveAttribute(
    'href',
    'mailto:help@fpvdropship.app?subject=FPV%20Dropship%20feedback',
  );
}

test('the About tab opens from the start screen and from a paused flight', async ({ page }) => {
  await page.context().route('https://github.com/**', (route) => route.fulfill({ body: 'repo' }));
  await page.goto('/?mission=pad&level=1');
  await openAbout(page);
  await expectContactLinks(page);
  await page.getByRole('button', { name: 'Done' }).click();
  await launch(page);
  await page.getByRole('button', { name: 'Pause flight' }).click();
  await openAbout(page);
  await expectContactLinks(page);
  const opened = page.waitForEvent('popup');
  await repoLink(page).click();
  await expect(await opened).toHaveURL('https://github.com/ttu/fpv-dropship');
  await expect(mailLink(page)).toBeVisible();
  await expect(deck(page)).toHaveAttribute('data-state', 'paused');
});

for (const state of ['ready', 'paused']) {
  test(`the keyboard opens the About tab and its link while the flight is ${state}`, async ({
    page,
  }) => {
    await page.context().route('https://github.com/**', (route) => route.fulfill({ body: 'repo' }));
    await page.goto('/?mission=pad&level=1');
    if (state === 'paused') {
      await launch(page);
      await page.keyboard.press('Space');
    }
    await expect(deck(page)).toHaveAttribute('data-state', state);
    const throttle = await page.locator('#thr').textContent();
    await tabTo(page, page.locator('#tune'));
    await page.keyboard.press('Enter');
    const about = page.getByRole('button', { name: 'About', exact: true });
    for (const key of ['Space', 'Enter']) {
      await page.getByRole('button', { name: 'Controls', exact: true }).click();
      await tabTo(page, about);
      await page.keyboard.press(key);
      await expect(repoLink(page)).toBeVisible();
    }
    await tabTo(page, repoLink(page));
    await page.keyboard.press('Space'); // Space does not open a link in a browser.
    const opened = page.waitForEvent('popup');
    await page.keyboard.press('Enter');
    await expect(await opened).toHaveURL('https://github.com/ttu/fpv-dropship');
    await tabTo(page, mailLink(page));
    await page.keyboard.press('Space');
    await expect(deck(page)).toHaveAttribute('data-state', state);
    await expect(page.locator('#thr')).toHaveText(throttle);
  });
}

test('the settings tabs and the contact links fit on each screen', async ({ page }) => {
  await page.goto('/?mission=pad&level=1');
  await openAbout(page);
  for (const size of [
    { width: 320, height: 568 },
    { width: 360, height: 740 },
    { width: 740, height: 360 },
    { width: 1280, height: 800 },
  ]) {
    await page.setViewportSize(size);
    // The text can be wider than its button, so this measures the text.
    const tabs = await page.locator('#tabs button').evaluateAll((buttons) =>
      buttons.map((button) => {
        const range = button.ownerDocument.createRange();
        range.selectNodeContents(button);
        const { left, right } = range.getBoundingClientRect();
        return { left, right, height: button.offsetHeight };
      }),
    );
    expect(tabs).toHaveLength(5);
    for (const { height } of tabs) expect(height).toBeGreaterThanOrEqual(44);
    const panel = await page.locator('#panel').boundingBox();
    expect(panel.x).toBeGreaterThanOrEqual(0);
    expect(panel.x + panel.width).toBeLessThanOrEqual(size.width);
    expect(tabs[0].left).toBeGreaterThan(panel.x);
    expect(tabs[4].right).toBeLessThan(panel.x + panel.width);
    for (let i = 1; i < 5; i++) expect(tabs[i].left - tabs[i - 1].right).toBeGreaterThan(5);
    for (const link of [repoLink(page), mailLink(page)]) {
      await expect(link).toBeInViewport({ ratio: 1 });
      expect((await link.boundingBox()).height).toBeGreaterThanOrEqual(44);
    }
  }
});

const tab = (page, name) => page.locator('#flightTabs').getByRole('button', { name });
const shownFlights = (page) => page.locator('#choices button:visible b');
const names = (numbered) =>
  Object.values(missions)
    .filter(({ id }) => !!id === numbered)
    .map(({ name }) => name);

test('a new player starts Free flight with Launch', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1, name: 'Free flight' })).toBeVisible();
  await expect(page.locator('#warning')).toContainText('Free flight is already selected.');
  await launch(page);
  await expect(page.locator('#points')).toBeVisible();
});

test('a link opens its flight and not the saved flight', async ({ page }) => {
  await page.addInitScript(() =>
    localStorage.setItem('vector.flight.1', JSON.stringify({ course: 'rescue', level: 2 })),
  );
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1, name: 'Bring Them Home' })).toBeVisible();
  await page.goto('/?mission=circuit&level=1');
  await expect(page.getByRole('heading', { level: 1, name: 'Gate circuit' })).toBeVisible();
});

for (const [course, open, numbered] of [
  ['courier', 'Missions', true],
  ['city', 'Practice', false],
]) {
  test(`Select flight opens on the ${open} tab for ${missions[course].name}`, async ({
    page,
  }, info) => {
    const press = (button) => (info.project.name === 'phone' ? button.tap() : button.click());
    await page.goto(`/?mission=${course}&level=1`);
    await press(page.locator('#pick'));
    await expect(tab(page, open)).toHaveAttribute('aria-pressed', 'true');
    await expect(shownFlights(page)).toHaveText(names(numbered));
    await expect(page.locator('#choices button.selected:visible b')).toHaveText(
      missions[course].name,
    );

    const other = tab(page, numbered ? 'Practice' : 'Missions');
    await press(other);
    await expect(shownFlights(page)).toHaveText(names(!numbered));
    await press(page.getByRole('button', { name: 'L2 Medium' }));
    await expect(other).toHaveAttribute('aria-pressed', 'true');
    await expect(shownFlights(page)).toHaveText(names(!numbered));

    await press(page.locator('#back'));
    await press(page.locator('#pick'));
    await expect(tab(page, open)).toHaveAttribute('aria-pressed', 'true');
  });
}

test('the keyboard changes the flight tab and starts a mission', async ({ page }) => {
  await page.goto('/');
  await tabTo(page, page.locator('#pick'));
  await page.keyboard.press('Enter');
  for (const [name, key] of [
    ['Missions', 'Space'],
    ['Practice', 'Enter'],
    ['Missions', 'Enter'],
  ]) {
    await tabTo(page, tab(page, name));
    await page.keyboard.press(key);
    await expect(tab(page, name)).toHaveAttribute('aria-pressed', 'true');
  }
  await tabTo(page, page.getByRole('button', { name: /Race to the Outpost/ }));
  await page.keyboard.press('Enter');
  await expect(page.getByRole('heading', { level: 1, name: 'Race to the Outpost' })).toBeVisible();
});

test('the flight tabs and a flight fit on each screen', async ({ page }) => {
  await page.goto('/');
  await page.locator('#pick').click();
  for (const size of [
    { width: 360, height: 740 },
    { width: 740, height: 360 },
    { width: 1280, height: 800 },
  ]) {
    await page.setViewportSize(size);
    for (const name of ['Missions', 'Practice']) {
      await expect(tab(page, name)).toBeInViewport({ ratio: 1 });
      expect((await tab(page, name).boundingBox()).height).toBeGreaterThanOrEqual(44);
      await tab(page, name).click();
      await expect(page.locator('#choices button:visible').first()).toBeInViewport({ ratio: 1 });
    }
  }
});

test('the offline page works without a server', async ({ page }, info) => {
  const file = info.outputPath('offline.html');
  writeFileSync(file, portableHTML());
  await page.goto(pathToFileURL(file).href);
  await openAbout(page);
  await expectContactLinks(page);
  await page.getByRole('button', { name: 'Done' }).click();
  await launch(page);
});
