import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { runInNewContext } from 'node:vm';
import { portableHTML } from '../scripts/portable.mjs';
import { filesIn, generatedFiles } from '../scripts/version.mjs';
import { advance } from '../dist/shared/flight.mjs';
import { campaign, practice } from '../dist/missions/index.mjs';
import { defaults, spawn } from './spawn.mjs';

const read = (file) => readFileSync(new URL('../dist/' + file, import.meta.url), 'utf8');
const generated = generatedFiles();
const pack = JSON.parse(generated['offline.json']);
const scope = 'https://game.example/fpv/';
const index = generated['index.html'];
const worker = generated['sw.js'];

test('the published folder has every game file, and the source has no generated parts', () => {
  execFileSync(process.execPath, [
    fileURLToPath(new URL('../scripts/version.mjs', import.meta.url)),
  ]);
  const source = new URL('../dist/', import.meta.url);
  const published = new URL('../build/', import.meta.url);
  const names = filesIn(source);
  assert.ok(!names.includes('offline.json'));
  assert.doesNotMatch(read('index.html'), /importmap|(?:css|js)\?v=/);
  assert.ok(read('sw.js').includes("const revision = 'dev';"));
  assert.deepEqual(filesIn(published), [...names, 'offline.json'].sort());
  for (const name of filesIn(published)) {
    const expected = generated[name] ?? readFileSync(new URL(name, source));
    assert.ok(readFileSync(new URL(name, published)).equals(Buffer.from(expected)), name);
  }
});

test('offline document embeds the current module graph, style and icon without network dependencies', () => {
  const html = portableHTML();
  assert.equal(pack.html, html);
  assert.ok(index.includes('install.js?v=' + pack.revision + '"'));
  assert.ok(worker.includes("const revision = '" + pack.revision + "'"));
  // A link that the player opens loads nothing into the game.
  const loaded = html.replace(/<a href="[^"]*"/g, '<a');
  assert.doesNotMatch(loaded, /<script[^>]*\bsrc=|href="(?!#|data:)|\bfetch\(|\burl\(/);
  assert.ok(html.includes('<style>' + read('style.css') + '</style>'));
  assert.doesNotMatch(
    html,
    /type="(?:module|importmap)"|data:text\/javascript|^\s*(?:import|export) /m,
  );
  assert.equal(html.match(/<script>/g).length, 1);
});

test('the offline game does not offer to install the app', () => {
  assert.ok(index.includes('id="install"') && index.includes('id="installHelp"'));
  assert.doesNotMatch(
    pack.html,
    /id="install|Install the app|Install now|Plays offline too|Add to Home|Website only/,
  );
  assert.match(pack.html, /<section id="app" hidden>\s*<div id="offline"><h2>Offline play<\/h2>/);
  assert.ok(pack.html.includes('id="warning"'));
});

test('the offline script loads all bundled dependencies without a module loader', () => {
  const script = pack.html.match(/<script>\n([\s\S]*)\n<\/script>/)[1];
  // Stop just before the UI entry point, after executing the actual bundle.
  const start = script.indexOf('modules["app.mjs"]=(()=>{');
  assert.ok(start > 0);
  // The renderer creates its five light textures when imported.
  const ctx = {
    canvas: {},
    beginPath() {},
    arc() {},
    fill() {},
    createRadialGradient() {
      return { addColorStop() {} };
    },
  };
  const document = {
    createElement(type) {
      assert.equal(type, 'canvas');
      return { getContext: () => ctx };
    },
  };
  const modules = runInNewContext(script.slice(0, start) + 'return modules;})();', { document });
  const { imports } = JSON.parse(index.match(/<script type="importmap">([\s\S]*?)<\/script>/)[1]);
  assert.deepEqual(
    Object.keys(modules).sort(),
    Object.keys(imports)
      .map((key) => key.slice(2))
      .sort(),
  );
  for (const [file, exports] of Object.entries(modules)) {
    for (const [name, value] of Object.entries(exports))
      assert.notEqual(value, undefined, file + ' ' + name);
  }
  const flight = modules['shared/flight.mjs'],
    { spawn: spawnOffline } = modules['shared/spawn.mjs'],
    { missions } = modules['missions/index.mjs'];
  for (const course of [...campaign, ...practice])
    for (const level of [1, 2, 3]) {
      const o = { ...defaults, course, level },
        s = spawn(o),
        offline = spawnOffline(missions[course], o);
      for (let i = 0; i < 120; i++) {
        advance(s, o);
        flight.advance(offline, o);
      }
      assert.ok(!offline.crash && Number.isFinite(offline.y) && offline.time > 0, course);
      assert.deepEqual([offline.x, offline.y, offline.z], [s.x, s.y, s.z]);
    }
});

// Run the actual worker handlers with memory-only storage. Unreachable
// requests fail, just as fetch does on a device with no network.
function simulation() {
  const routes = {},
    stores = new Map(),
    api = { online: true, claims: 0 };
  const caches = {
    async open(name) {
      if (!stores.has(name)) {
        const data = new Map();
        stores.set(name, {
          async addAll(requests) {
            for (const r of requests) {
              assert.ok(read(new URL(r.url).pathname.split('/').pop()));
              data.set(r.url, new Response('icon'));
            }
          },
          async put(key, value) {
            data.set(key, value);
          },
          async match(key) {
            return data.get(key.url ?? key)?.clone();
          },
        });
      }
      return stores.get(name);
    },
    async keys() {
      return [...stores.keys()];
    },
    async delete(key) {
      return stores.delete(key);
    },
  };
  const self = {
    location: new URL('sw.js', scope),
    addEventListener: (type, fn) => (routes[type] = fn),
    clients: {
      claim() {
        api.claims++;
      },
    },
    skipWaiting() {
      api.waiting = false;
    },
  };
  const fetch = async (req) => {
    if (!api.online) throw new TypeError('Network unavailable');
    if (typeof req === 'string' && req === scope + 'offline.json?v=' + pack.revision)
      return new Response(api.update ?? generated['offline.json']);
    return new Response('Live page', { status: api.status ?? 200 });
  };
  runInNewContext(worker, { URL, Request, Response, caches, self, fetch });
  api.caches = caches;
  api.event = (type, props = {}) => {
    let result;
    routes[type]({ ...props, waitUntil: (p) => (result = p), respondWith: (p) => (result = p) });
    return result;
  };
  api.get = (path, mode = 'navigate', method = 'GET') =>
    api.event('fetch', { request: { url: new URL(path, scope).href, method, mode } });
  return api;
}

test('first install enables offline launch, including deep links, and leaves unrelated requests alone', async () => {
  const sw = simulation();
  await sw.caches.open('another-game');
  await sw.caches.open('fpv-dropship:/fpv/:older');
  await sw.event('install');
  await sw.event('activate');
  assert.equal(sw.claims, 1);
  assert.deepEqual(await sw.caches.keys(), ['another-game', 'fpv-dropship:/fpv/:' + pack.revision]);
  let ready;
  await sw.event('message', {
    data: 'offline-status',
    ports: [{ postMessage: (value) => (ready = value) }],
  });
  assert.equal(ready, pack.revision);
  assert.equal(await (await sw.get('./')).text(), 'Live page');
  sw.status = 403;
  assert.equal((await sw.get('./')).status, 403);
  sw.online = false;
  for (const path of [
    './',
    'index.html',
    '?mission=pad&level=1',
    'index.html?mission=carrier&level=3',
  ]) {
    const response = await sw.get(path);
    assert.ok(response.headers.get('Content-Type').startsWith('text/html'));
    assert.equal(await response.text(), pack.html);
  }
  for (const path of ['manifest.json', 'icon-192.png', 'icon-512.png']) {
    assert.equal(await (await sw.get(path, 'cors')).text(), 'icon');
  }
  assert.equal(sw.get('https://elsewhere.example/'), undefined);
  assert.equal(sw.get('api/session'), undefined);
  assert.equal(sw.get('./', 'cors'), undefined);
  assert.equal(sw.get('./', 'navigate', 'POST'), undefined);
});
test('failed or mismatched updates leave a previously saved game intact', async () => {
  const sw = simulation();
  await sw.event('install');
  await sw.event('activate');
  for (const update of ['<html>Login</html>', JSON.stringify({ ...pack, revision: 'other' })]) {
    sw.update = update;
    await assert.rejects(sw.event('install'));
  }
  sw.online = false;
  await assert.rejects(sw.event('install'));
  assert.equal(await (await sw.get('./')).text(), pack.html);
});

test('settings controls have unique IDs distinct from SVG symbols in both builds', () => {
  for (const page of [index, pack.html]) {
    const ids = Array.from(page.matchAll(/\sid="([^"]+)"/g), (match) => match[1]);
    assert.equal(ids.length, new Set(ids).size);
    assert.match(page, /<button id="close" aria-label="Close settings">/);
  }
});
