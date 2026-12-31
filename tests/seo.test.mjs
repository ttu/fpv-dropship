// Checks what search engines and chat apps read from the website.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { portableHTML } from '../scripts/portable.mjs';

const official = 'https://fpvdropship.app/';
const read = (file) => readFileSync(new URL('../dist/' + file, import.meta.url), 'utf8');
const index = read('index.html');
const meta = (key) =>
  index.match(new RegExp(`<meta (?:name|property)="${key}" content="([^"]*)">`))?.[1];

test('every copy of the page names the official address', () => {
  assert.deepEqual(index.match(/<link rel="canonical"[^>]*>/g), [
    `<link rel="canonical" href="${official}">`,
  ]);
  assert.equal(meta('og:url'), official);
});

test('a shared link shows a title, a description and a picture', () => {
  assert.equal(meta('og:title'), index.match(/<title>(.*)<\/title>/)[1]);
  assert.equal(meta('og:description'), meta('description'));
  assert.equal(meta('twitter:card'), 'summary_large_image');
  assert.equal(meta('og:image'), official + 'og-image.jpg');
  const picture = readFileSync(new URL('../dist/og-image.jpg', import.meta.url));
  assert.equal(picture.readUInt16BE(0), 0xffd8, 'a JPEG file');
  assert.ok(picture.length < 300 * 1024, 'small enough for chat apps');
});

test('search engines can read the site and know that it is a free game', () => {
  assert.match(read('robots.txt'), /^Allow: \/$/m);
  assert.ok(read('robots.txt').includes(`Sitemap: ${official}sitemap.xml`));
  assert.deepEqual(read('sitemap.xml').match(/<loc>.*<\/loc>/g), [`<loc>${official}</loc>`]);
  const game = JSON.parse(
    index.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1],
  );
  assert.equal(game['@type'], 'VideoGame');
  assert.equal(game.url, official);
  assert.equal(game.isAccessibleForFree, true);
  assert.equal(game.description, meta('description'));
});

test('the offline game has none of the website tags', () => {
  // The About tab shows the contact address, which is not a website tag.
  assert.doesNotMatch(
    portableHTML(),
    /canonical|"og:|"twitter:|ld\+json|(?<!help@)fpvdropship\.app/,
  );
});
