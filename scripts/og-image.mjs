// Draws the picture that chat apps show for a shared link: dist/og-image.jpg, 1200x630.
// The view is a real flight in Breach the Planet’s Defenses. Run it from the repo root:
// `node scripts/og-image.mjs`. The picture is different on each run, so look at it before you commit it.
import { readFileSync, statSync } from 'node:fs';
import { chromium } from '@playwright/test';

process.env.PORT ??= '5231';
await import('./serve.mjs');

const out = 'dist/og-image.jpg';
const logo = readFileSync('dist/index.html', 'utf8').match(/<svg class="logo"[\s\S]*?<\/svg>/)[0];
const card = `<div id="card">
  <p class="kicker">Free FPV drone simulator</p>
  ${logo}
  <p class="lede">Fly the missions.<br>Build muscle memory.<br>Right in your browser.</p>
  <p class="site">fpvdropship.app</p>
</div>`;
const style = `
  #deck > :not(#world, #card) { display: none !important; }
  #card { position: absolute; inset: 0 auto 0 0; width: 1200px; box-sizing: border-box; padding: 84px 64px;
    background: linear-gradient(90deg, #060f18f2 0%, #060f18cc 34%, #060f1800 66%); font-family: Menlo, var(--mono); }
  #card p { margin: 0; font-weight: bold; }
  #card .kicker { font-size: 25px; letter-spacing: 0.1em; text-transform: uppercase; color: var(--paper); }
  #card .logo { display: block; width: 500px; height: auto; margin: 34px 0 44px; }
  #card .lede { font-size: 35px; line-height: 1.4; color: var(--a); }
  #card .site { position: absolute; left: 64px; bottom: 56px; font-size: 27px; letter-spacing: 0.06em; color: var(--signal); }`;

const browser = await chromium.launch();
// The page is wider than the picture, so that the gate is to the right of the text.
const page = await browser.newPage({ viewport: { width: 1900, height: 630 } });
await page.goto(`http://127.0.0.1:${process.env.PORT}/?mission=descent&level=1`);
await page.getByRole('button', { name: 'Flight settings' }).click();
await page.getByLabel('Video signal').selectOption('clean');
await page.getByRole('button', { name: 'Close settings' }).click();
await page.getByRole('button', { name: 'Launch' }).click();
await page.waitForTimeout(1200);
await page.addStyleTag({ content: style });
await page
  .locator('#deck')
  .evaluate((deck, html) => deck.insertAdjacentHTML('beforeend', html), card);
await page.screenshot({ path: out, quality: 88, clip: { x: 0, y: 0, width: 1200, height: 630 } });
await browser.close();
console.log(`${out}: ${Math.round(statSync(out).size / 1024)} KB`);
process.exit();
