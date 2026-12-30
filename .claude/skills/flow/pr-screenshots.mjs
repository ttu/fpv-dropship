// Takes the PR screenshots (and, with --gif, records a short video for a GIF)
// of the game on a running local server, at phone, phone-on-its-side and desktop
// sizes. Copy it to your scratchpad and edit `show` (and `steps` for a GIF) so
// it opens the screen your change is about. Install `playwright` in the
// scratchpad, start the game from the repo root, then run the copy:
//
//   PORT=5211 npm start &
//   node <copy>.mjs http://127.0.0.1:5211 <out-dir> <prefix> [--gif]
//
// It writes <out-dir>/<prefix>-phone.png, -sideways.png and -desktop.png.
// With --gif it also records `steps` on the phone and writes
// <out-dir>/<prefix>-phone.gif (only the steps, not the page load), which needs
// ffmpeg.
import { execFileSync } from 'node:child_process';
import { mkdirSync, rmSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { chromium, devices } from 'playwright';

const [base, outDir, prefix, flag] = process.argv.slice(2);
if (!base || !outDir || !prefix) {
  console.error('usage: node pr-screenshots.mjs <base-url> <out-dir> <prefix> [--gif]');
  process.exit(2);
}
mkdirSync(outDir, { recursive: true });

const phone = { ...devices['Pixel 5'], viewport: { width: 360, height: 740 } };
const sizes = {
  phone,
  sideways: { ...phone, viewport: { width: 740, height: 360 } },
  desktop: { ...devices['Desktop Chrome'], viewport: { width: 1280, height: 800 } },
};

/** Opens the screen to capture. Edit this for your change. */
async function show(page) {
  await page.goto(`${base}/?mission=pad&level=1`);
  await page.getByRole('button', { name: 'Launch' }).waitFor();
}

/** The steps the GIF shows, after `show`. Keep it to a few seconds. Edit this for your change. */
async function steps(page) {
  await page.getByRole('button', { name: 'Launch' }).click();
  await page.waitForTimeout(4000);
}

const browser = await chromium.launch();
try {
  for (const [name, options] of Object.entries(sizes)) {
    const context = await browser.newContext(options);
    const page = await context.newPage();
    await show(page);
    await page.screenshot({ path: join(outDir, `${prefix}-${name}.png`) });
    await context.close();
  }
  if (flag === '--gif') {
    const context = await browser.newContext({
      ...phone,
      recordVideo: { dir: outDir, size: phone.viewport },
    });
    const page = await context.newPage();
    const started = Date.now();
    await show(page);
    const skip = (Date.now() - started) / 1000; // the GIF starts where the steps do
    await steps(page);
    const video = page.video();
    await context.close();
    const webm = await video.path();
    const gif = join(outDir, `${prefix}-phone.gif`);
    const palette =
      'fps=10,scale=360:-1:flags=lanczos,split[a][b];[a]palettegen=max_colors=128[p];[b][p]paletteuse';
    execFileSync('ffmpeg', [
      '-v',
      'error',
      '-y',
      '-ss',
      String(skip),
      '-i',
      webm,
      '-vf',
      palette,
      '-loop',
      '0',
      gif,
    ]);
    rmSync(webm);
    const mb = statSync(gif).size / 1e6;
    console.log(`${gif}: ${mb.toFixed(1)} MB${mb > 5 ? ' (too big: shorten the steps)' : ''}`);
  }
} finally {
  await browser.close();
}
