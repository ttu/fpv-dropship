import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { ESLint } from 'eslint';

const root = fileURLToPath(new URL('../', import.meta.url)),
  listName = 'eslint-suppressions.json';
const eslint = new ESLint({ cwd: root });
// The rules that a text breaks when it is at a path. The file does not have to exist.
async function broken(filePath, text) {
  const [{ messages }] = await eslint.lintText(text, { filePath: root + filePath });
  return messages.map(({ ruleId }) => ruleId);
}
const lines = (count) => 'globalThis.a = 1;\n'.repeat(count);
const nested = (depth) =>
  'if (globalThis.a) {'.repeat(depth) + 'globalThis.b();' + '}'.repeat(depth);

test('the code limits apply to the game and the scripts, also in folders, but not to tests', async () => {
  const limits = [
    ['max-lines-per-function', `export function f() {\n${lines(49)}}`],
    ['max-lines', lines(301)],
    ['complexity', `export const f = (a) => ${Array(11).fill('a').join(' || ')};`],
    ['max-depth', `export function f() { ${nested(4)} }`],
    ['max-params', 'export const f = (a, b, c, d, e) => [a, b, c, d, e];'],
    ['no-nested-ternary', 'export const f = (a) => (a ? 1 : a === 0 ? 2 : 3);'],
  ];
  for (const [rule, text] of limits) {
    for (const path of [
      'dist/a.mjs',
      'dist/install.js',
      'dist/missions/port/a.mjs',
      'scripts/a.mjs',
    ])
      assert.deepEqual(await broken(path, text), [rule], path);
    assert.deepEqual(await broken('tests/a.test.mjs', text), []);
  }
  const allowed = [
    `export function f() {\n${lines(48)}}`,
    lines(300),
    `export const f = (a) => ${Array(10).fill('a').join(' || ')};`,
    `export function f() { ${nested(3)} }`,
    'export const f = (a, b, c, d) => [a, b, c, d];',
  ];
  for (const text of allowed) assert.deepEqual(await broken('dist/a.mjs', text), []);
});

test('a comment cannot turn a limit off', async () => {
  const text = '/* eslint-disable */\nexport const f = (a, b, c, d, e) => [a, b, c, d, e];';
  assert.ok((await broken('dist/a.mjs', text)).includes('max-params'));
});

test('a level does not import another level, and shared code does not import a level', async () => {
  const check = async (from, path, allowed) =>
    assert.deepEqual(
      await broken(from, `import { a } from '${path}';\nexport const b = a;`),
      allowed ? [] : ['no-restricted-imports'],
      `${from} imports ${path}`,
    );
  const level = 'dist/missions/port/rules.mjs',
    part = 'dist/missions/port/scene/tower.mjs';
  for (const [from, path] of [
    [level, './texts.mjs'],
    [level, './scene/tower.mjs'],
    [level, '../../shared/outpost.mjs'],
    [level, '../../flight.mjs'],
    [part, './lights.mjs'],
    [part, '../rules.mjs'],
    [part, '../../../shared/outpost.mjs'],
    ['dist/shared/terrain.mjs', './noise.mjs'],
    ['dist/shared/terrain.mjs', '../flight.mjs'],
    ['dist/missions/index.mjs', './port/rules.mjs'],
    ['dist/app/loop.mjs', '../missions/index.mjs'],
  ])
    await check(from, path, true);
  for (const [from, path] of [
    [level, '../valley/rules.mjs'],
    [level, './../valley/rules.mjs'],
    [level, '../../missions/valley/rules.mjs'],
    [level, '../index.mjs'],
    [level, '../../app/loop.mjs'],
    [part, '../../valley/rules.mjs'],
    [part, '../../index.mjs'],
    [part, '../../../app/loop.mjs'],
    ['dist/shared/terrain.mjs', '../missions/port/rules.mjs'],
    ['dist/shared/terrain.mjs', '../missions/index.mjs'],
    ['dist/shared/city/blocks.mjs', '../../missions/city/rules.mjs'],
    ['dist/shared/terrain.mjs', '../app/loop.mjs'],
  ])
    await check(from, path, false);
});

// The number of exceptions for each rule. A file that moves keeps its exceptions.
function exceptions(list) {
  const totals = {};
  for (const rules of Object.values(list))
    for (const [rule, { count }] of Object.entries(rules))
      totals[rule] = (totals[rule] ?? 0) + count;
  return totals;
}
function grown(before, after) {
  const old = exceptions(before);
  return Object.entries(exceptions(after))
    .filter(([rule, count]) => count > (old[rule] ?? 0))
    .map(([rule, count]) => `${rule}: ${old[rule] ?? 0} before, ${count} now`);
}
test('the check of the exceptions accepts a move and finds a new one', () => {
  const before = { 'dist/a.mjs': { complexity: { count: 2 } } };
  assert.deepEqual(grown(before, { 'dist/shared/a.mjs': { complexity: { count: 2 } } }), []);
  assert.deepEqual(grown(before, {}), []);
  const after = {
    ...before,
    'dist/b.mjs': { complexity: { count: 1 }, 'max-depth': { count: 1 } },
  };
  assert.deepEqual(grown(before, after), [
    'complexity: 2 before, 3 now',
    'max-depth: 0 before, 1 now',
  ]);
});

const git = (...args) =>
  execFileSync('git', args, { cwd: root, encoding: 'utf8', stdio: 'pipe' }).trim();
// The list on main where this branch starts, or null if this copy of the repository has no main.
function listOnMain() {
  let start;
  try {
    start = git('merge-base', 'HEAD', 'origin/main');
  } catch {
    return null;
  }
  // The commit that adds the list has no older one.
  return git('ls-tree', '--name-only', start, listName)
    ? JSON.parse(git('show', `${start}:${listName}`))
    : undefined;
}
// ESLint itself fails on a new problem and on an exception that the code does not need.
test('the list of exceptions does not get longer than on main', (t) => {
  const before = listOnMain();
  assert.ok(before !== null || !process.env.CI, 'CI needs origin/main for this check.');
  if (!before) return t.skip('There is no list on main to compare with.');
  const now = JSON.parse(readFileSync(root + listName, 'utf8'));
  assert.deepEqual(grown(before, now), [], 'Make the code fit the limits. Do not add exceptions.');
});
