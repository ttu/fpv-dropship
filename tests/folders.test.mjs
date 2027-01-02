import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { runInNewContext } from 'node:vm';
import { expectedTitle, gameInFolders } from './folders.mjs';

const game = gameInFolders();
test.after(game.remove);
const built = (path) => readFileSync(join(game.folder, 'build', path), 'utf8');

test('the offline copy runs modules from folders, also two with the same name', () => {
  const { html } = JSON.parse(built('offline.json')),
    document = {};
  runInNewContext(html.match(/<script>\n([\s\S]*)\n<\/script>/)[1], { document });
  assert.equal(document.title, expectedTitle);
});

test('each module in a folder is published and gets the version stamp', () => {
  const { revision } = JSON.parse(built('offline.json')),
    map = built('index.html').match(/<script type="importmap">([\s\S]*?)<\/script>/)[1];
  const paths = [
    './missions/index.mjs',
    './missions/port/rules.mjs',
    './missions/port/texts.mjs',
    './missions/valley/rules.mjs',
    './missions/valley/texts.mjs',
    './shared/ground.mjs',
  ];
  assert.deepEqual(
    JSON.parse(map).imports,
    Object.fromEntries(paths.map((path) => [path, path + '?v=' + revision])),
  );
  for (const path of paths)
    assert.equal(built(path), readFileSync(join(game.folder, 'dist', path), 'utf8'));
});

test('the local server serves files in folders, and an edit there changes the version', async () => {
  const server = spawn(process.execPath, [join(game.folder, 'scripts/serve.mjs')], {
    env: { ...process.env, PORT: '0' },
  });
  try {
    const [line] = await once(server.stdout.setEncoding('utf8'), 'data'),
      url = line.match(/http:\S+/)[0];
    const revision = async () => (await (await fetch(url + 'offline.json')).json()).revision;
    const response = await fetch(url + 'missions/valley/rules.mjs?v=1');
    assert.match(response.headers.get('Content-Type'), /^text\/javascript/);
    assert.match(await response.text(), /ground\(10\)/);
    for (const path of ['missions/valley', 'missions/', 'valley/rules.mjs'])
      assert.equal((await fetch(url + path)).status, 404, path);
    const before = await revision();
    writeFileSync(
      join(game.folder, 'dist/missions/valley/texts.mjs'),
      "export const text = 'pass';\n",
    );
    assert.notEqual(await revision(), before);
  } finally {
    server.kill();
  }
});
