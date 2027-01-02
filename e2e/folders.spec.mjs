// Opens a small game with modules in folders. The address of the page is not real:
// the test answers each request with a published file.
import { join } from 'node:path';
import { expect, test } from '@playwright/test';
import { expectedTitle, gameInFolders } from '../tests/folders.mjs';

test('the browser loads each module from its folder with the version stamp', async ({ page }) => {
  const game = gameInFolders(),
    loaded = [];
  await page.route('http://folders.test/**', (route) => {
    const { pathname, search } = new URL(route.request().url());
    if (pathname.endsWith('.mjs')) loaded.push(pathname + search.replace(/[0-9a-f]{12}$/, '…'));
    return route.fulfill({
      path: join(game.folder, 'build', pathname === '/' ? 'index.html' : pathname),
    });
  });
  try {
    await page.goto('http://folders.test/?mission=port');
    await expect(page).toHaveTitle(expectedTitle);
    expect(loaded.sort()).toEqual([
      '/app.mjs?v=…',
      '/missions/index.mjs?v=…',
      '/missions/port/rules.mjs?v=…',
      '/missions/port/texts.mjs?v=…',
      '/missions/valley/rules.mjs?v=…',
      '/missions/valley/texts.mjs?v=…',
      '/shared/ground.mjs?v=…',
    ]);
  } finally {
    game.remove();
  }
});
