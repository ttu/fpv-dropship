/* global document, matchMedia, window */
import { writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { test, expect } from '@playwright/test';
import { portableHTML } from '../scripts/portable.mjs';

const webkit = 'AppleWebKit/605.1.15 (KHTML, like Gecko)';
const iPhone = `Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) ${webkit}`;
const iPad = `Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) ${webkit}`;
const safari = 'Version/18.5 Mobile/15E148 Safari/604.1';
const android = 'Mozilla/5.0 (Linux; Android 15; Pixel 9';
const chrome = 'AppleWebKit/537.36 (KHTML, like Gecko) Chrome/138.0.0.0 Mobile Safari/537.36';
const phones = {
  iPhone: { agent: `${iPhone} ${safari}`, touch: 5, first: /^Tap Share/ },
  iPad: { agent: `${iPad} ${safari}`, touch: 5, first: /^Tap Share/ },
  Android: { agent: `${android}) ${chrome}`, touch: 5, first: /^Tap the browser’s menu/ },
};
const mac = { agent: `${iPad} Version/18.5 Safari/605.1.15`, touch: 0 };
const sizes = [
  { width: 360, height: 740 },
  { width: 740, height: 360 },
  { width: 1280, height: 800 },
];

const deck = (page) => page.locator('#deck');
const part = (page) => page.locator('#install');
const steps = (page) => part(page).locator('li:visible span');
const installHelp = (page) =>
  page.getByRole('button', { name: 'Plays offline too. Install the app' });
const installNow = (page) => page.getByRole('button', { name: 'Install now' });

const open = async (page, { agent, touch }) => {
  await page.addInitScript(
    ([userAgent, maxTouchPoints]) => {
      Object.defineProperty(navigator, 'userAgent', { get: () => userAgent });
      Object.defineProperty(navigator, 'maxTouchPoints', { get: () => maxTouchPoints });
    },
    [agent, touch],
  );
  await page.goto('/?mission=pad&level=1');
  await expect(page.locator('#objective')).not.toBeEmpty(); // The game started.
};
const openSettings = async (page) => {
  await page.getByRole('button', { name: 'Flight settings' }).click();
  await page.getByRole('button', { name: 'App', exact: true }).click();
};

// The browser offers to install the game. The page records each opened install window.
const offerInstall = (page, outcome) =>
  page.evaluate((result) => {
    const event = new window.Event('beforeinstallprompt', { cancelable: true });
    event.prompt = () => (window.prompts = (window.prompts ?? 0) + 1);
    event.userChoice = Promise.resolve({ outcome: result });
    window.dispatchEvent(event);
  }, outcome);
const prompts = (page) => page.evaluate(() => window.prompts ?? 0);

for (const [name, phone] of Object.entries(phones)) {
  test(`${name} shows its own steps first and can switch to the others`, async ({ page }) => {
    await open(page, phone);
    await openSettings(page);
    await expect(steps(page).first()).toHaveText(phone.first);
    await expect(installNow(page)).toBeHidden();
    const ios = page.getByRole('button', { name: 'iPhone and iPad' });
    const other = page.getByRole('button', { name: 'Android', exact: true });
    const [own, second] = name === 'Android' ? [other, ios] : [ios, other];
    await expect(own).toHaveAttribute('aria-pressed', 'true');
    await second.click();
    await expect(second).toHaveAttribute('aria-pressed', 'true');
    await expect(own).toHaveAttribute('aria-pressed', 'false');
    await expect(steps(page).first()).not.toHaveText(phone.first);
    await own.click();
    await expect(steps(page).first()).toHaveText(phone.first);
    await expect(part(page).getByText('separate from Safari')).toBeVisible({
      visible: name !== 'Android',
    });
  });

  test(`${name} offers to install the game only on the first load`, async ({ page }) => {
    await open(page, phone);
    await installHelp(page).click();
    await expect(part(page).getByRole('heading', { name: 'Install the app' })).toBeInViewport();
    await expect(steps(page).first()).toHaveText(phone.first);
    await page.getByRole('button', { name: 'Done' }).click();
    await expect(installHelp(page)).toBeVisible();
    await page.reload();
    await expect(page.locator('#objective')).not.toBeEmpty();
    await expect(installHelp(page)).toBeHidden();
    await openSettings(page);
    await expect(steps(page).first()).toHaveText(phone.first);
  });
}

for (const [app, agent, browser] of [
  ['Instagram on an iPhone', `${iPhone} Mobile/15E148 Instagram 385.0.0`, 'Safari'],
  ['Messenger on an iPhone', `${iPhone} Mobile/15E148 [FBAN/MessengerForiOS;FBAV/510.0]`, 'Safari'],
  ['Instagram on Android', `${android}; wv) ${chrome} Instagram 385.0.0`, 'Chrome'],
]) {
  test(`${app} first says to open the page in ${browser}`, async ({ page }) => {
    await open(page, { agent, touch: 5 });
    await openSettings(page);
    await expect(steps(page).first()).toContainText('open inside another app');
    await expect(steps(page).first()).toContainText(browser);
  });
}

for (const [name, setup] of [
  [
    'display mode',
    () => {
      const real = matchMedia.bind(window);
      window.matchMedia = (query) =>
        query === '(display-mode: standalone)' ? { matches: true } : real(query);
    },
  ],
  ['iPhone', () => Object.defineProperty(navigator, 'standalone', { value: true })],
]) {
  test(`the installed app (${name}) does not offer to install the game`, async ({ page }) => {
    await page.addInitScript(setup);
    await open(page, phones.iPhone);
    await expect(page.locator('#warning')).toBeVisible();
    await expect(installHelp(page)).toBeHidden();
    await openSettings(page);
    await expect(page.getByRole('heading', { name: 'Offline play' })).toBeVisible();
    await expect(part(page)).toBeHidden();
  });
}

test('the fullscreen button does not make the game look installed', async ({ page }) => {
  await page.setViewportSize({ width: 740, height: 360 }); // An upright phone hides the button.
  await open(page, phones.Android);
  await page.getByRole('button', { name: 'Fullscreen', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Exit fullscreen' })).toBeVisible();
  await installHelp(page).click();
  await expect(steps(page).first()).toHaveText(phones.Android.first);
});

test('a computer without direct install shows no steps', async ({ page }) => {
  await open(page, mac);
  await expect(page.locator('#warning')).toBeVisible();
  await expect(installHelp(page)).toBeHidden();
  await openSettings(page);
  await expect(page.getByRole('heading', { name: 'Offline play' })).toBeVisible();
  await expect(part(page)).toBeHidden();
});

for (const [name, device] of [
  ['Android', phones.Android],
  ['a computer', mac],
]) {
  test(`Install now opens the install window on ${name}`, async ({ page }) => {
    await open(page, device);
    await offerInstall(page, 'accepted');
    await openSettings(page);
    await expect(steps(page)).toHaveCount(0);
    expect(await prompts(page)).toBe(0);
    await installNow(page).click();
    await expect(part(page)).toContainText('Installed. Open FPV Dropship');
    expect(await prompts(page)).toBe(1);
    await expect(installNow(page)).toBeHidden();
    await expect(steps(page)).toHaveCount(0);
    await page.getByRole('button', { name: 'Done' }).click();
    await expect(installHelp(page)).toBeHidden();
  });

  test(`a dismissed install window leaves a way to install on ${name}`, async ({ page }) => {
    await open(page, device);
    await offerInstall(page, 'dismissed');
    await openSettings(page);
    await installNow(page).click();
    await expect(installNow(page)).toBeHidden();
    if (device === mac) {
      await expect(part(page)).toContainText('reload the game');
      await expect(steps(page)).toHaveCount(0);
    } else await expect(steps(page).first()).toHaveText(device.first);
    await offerInstall(page, 'accepted'); // The browser can offer it again.
    await expect(part(page)).not.toContainText('Not installed');
    await installNow(page).click();
    await expect(part(page)).toContainText('Installed. Open FPV Dropship');
  });
}

test('an install from the menu of the browser removes the offer', async ({ page }) => {
  await open(page, phones.Android);
  await offerInstall(page, 'accepted');
  await page.evaluate(() => window.dispatchEvent(new window.Event('appinstalled')));
  await expect(installHelp(page)).toBeHidden();
  await openSettings(page);
  await expect(installNow(page)).toBeHidden();
  await expect(part(page)).toContainText('Installed. Open FPV Dropship');
});

test('the keyboard uses the install controls and does not fly the drone', async ({ page }) => {
  const tabTo = async (target) => {
    for (let i = 0; i < 12; i++) {
      await page.keyboard.press('Tab');
      if (await target.evaluate((el) => el.matches(':focus'))) return;
    }
    throw new Error('Tab did not reach the button');
  };
  await open(page, phones.iPhone);
  const throttle = await page.locator('#thr').textContent();
  const onGround = async () => {
    await expect(deck(page)).toHaveAttribute('data-state', 'ready');
    await expect(page.locator('#thr')).toHaveText(throttle);
  };
  await tabTo(installHelp(page));
  for (const key of ['Enter', 'Space']) {
    await page.keyboard.press(key);
    await expect(part(page).getByRole('heading')).toBeFocused();
    await tabTo(page.getByRole('button', { name: 'Android', exact: true }));
    await page.keyboard.press(key);
    await expect(steps(page).first()).toHaveText(phones.Android.first);
    await onGround();
    await page.keyboard.press('Escape');
    await expect(page.locator('#panel')).toBeHidden();
    await expect(installHelp(page)).toBeFocused();
  }
  await offerInstall(page, 'dismissed');
  await page.keyboard.press('Enter');
  await tabTo(installNow(page));
  await page.keyboard.press('Space');
  await expect(part(page).getByRole('heading')).toBeFocused();
  expect(await prompts(page)).toBe(1);
  await onGround();
});

test('the install steps fit on each screen', async ({ page }) => {
  await open(page, phones.iPhone);
  await installHelp(page).click();
  for (const size of sizes) {
    await page.setViewportSize(size);
    const panel = await page.locator('#panel').boundingBox();
    expect(panel.x).toBeGreaterThanOrEqual(0);
    expect(panel.x + panel.width).toBeLessThanOrEqual(size.width);
    const scroll = page.locator('#panel .scroll');
    expect(await scroll.evaluate((el) => el.scrollWidth - el.clientWidth)).toBe(0);
    for (const item of await part(page).locator('button:visible, li:visible').all()) {
      await item.scrollIntoViewIfNeeded();
      await expect(item).toBeInViewport({ ratio: 0.98 }); // Scrolling stops at whole pixels.
    }
  }
});

test('the install strip covers nothing and is easy to tap', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await open(page, phones.iPhone);
  for (const [width, height] of [
    [360, 740],
    [390, 664],
    [375, 553],
    [320, 568],
    [740, 360],
    [667, 375],
    [667, 331],
    [844, 340],
    [568, 320],
    [820, 1180],
    [1180, 820],
  ]) {
    await page.setViewportSize({ width, height });
    await expect(installHelp(page)).toBeInViewport({ ratio: 1 });
    const covered = () =>
      page.evaluate(() => {
        const boxes = (selector) => {
          const range = document.createRange();
          range.selectNodeContents(document.querySelector(selector));
          return [...range.getClientRects()];
        };
        const strip = document.querySelector('#installHelp').getBoundingClientRect();
        return ['#objective', '#missionName', '#chapter', '#warning', 'nav', '.action', '#right']
          .filter((selector) =>
            boxes(selector).some(
              (box) =>
                box.left < strip.right &&
                strip.left < box.right &&
                box.top < strip.bottom &&
                strip.top < box.bottom,
            ),
          )
          .join();
      });
    await expect.poll(covered, `${width}x${height}`).toBe('');
    const touch = await installHelp(page).evaluate((el) => {
      const { left, top, width: wide } = el.getBoundingClientRect();
      let count = 0;
      for (let y = top - 20; y < top + 70; y++)
        if (document.elementFromPoint(left + wide / 2, y) === el) count++;
      return count;
    });
    expect(touch, `${width}x${height}`).toBeGreaterThanOrEqual(44);
  }
});

test('the offline page does not offer to install the game', async ({ page }, info) => {
  const file = info.outputPath('offline.html');
  writeFileSync(file, portableHTML());
  await page.goto(pathToFileURL(file).href);
  await expect(page.locator('#warning')).toBeVisible();
  await expect(page.getByText('Install the app')).toHaveCount(0);
  await openSettings(page);
  await expect(page.getByRole('heading', { name: 'Offline play' })).toBeVisible();
});

test('the game starts and flies without a connection after one visit', async ({
  page,
  context,
}) => {
  await open(page, phones.Android);
  await openSettings(page);
  await expect(page.locator('#offlineStatus')).toContainText('Ready offline');
  await expect(page.getByText(/download/i)).toHaveCount(0);
  await context.setOffline(true);
  await page.goto('/?mission=carrier&level=1');
  await openSettings(page);
  await expect(page.locator('#offlineStatus')).toContainText('available offline');
  await page.getByRole('button', { name: 'Done' }).click();
  await page.getByRole('button', { name: 'Launch' }).click();
  await expect(deck(page)).toHaveAttribute('data-state', 'flying');
});

test('a browser that cannot keep the game says so and suggests no download', async ({ page }) => {
  await page.addInitScript(() => {
    navigator.serviceWorker.register = () => Promise.reject(Error('Not allowed'));
  });
  await open(page, phones.Android);
  await openSettings(page);
  await expect(page.locator('#offlineStatus')).toHaveText(
    'This browser cannot keep the game for offline play. You need a connection to play.',
  );
});
