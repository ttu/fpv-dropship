import test from 'node:test';
import assert from 'node:assert/strict';
import {
  gradeComment,
  isAgentPr,
  lowestLevel,
  parseGrade,
} from '../.claude/skills/flow/review-level.mjs';

const file = (filename, change = {}) => ({
  filename,
  status: 'modified',
  additions: 3,
  deletions: 1,
  patch: '+a\n-b',
  ...change,
});
const level = (...files) => lowestLevel(files).level;

test('docs and added tests need no review, game code needs a quick one', () => {
  assert.equal(
    level(file('README.md'), file('tests/new.test.mjs', { status: 'added', deletions: 0 })),
    'review:none',
  );
  assert.equal(level(file('tests/flight.test.mjs')), 'review:quick');
  // One added line can skip a whole test.
  assert.equal(level(file('tests/flight.test.mjs', { deletions: 0 })), 'review:quick');
  assert.equal(level(file('dist/shared/flight.mjs'), file('README.md')), 'review:quick');
  for (const path of [
    'dist/missions/index.mjs',
    'dist/missions/port/rules.mjs',
    'dist/shared/city-blocks.mjs',
    'dist/app/input.mjs',
    'eslint-suppressions.json',
  ])
    assert.equal(level(file(path)), 'review:quick', path);
  assert.equal(level(file('docs/missions/port.md')), 'review:none');
});
test('protected files, saved data and unknown files need a full review', () => {
  for (const path of [
    'package.json',
    'package-lock.json',
    'scripts/portable.mjs',
    '.github/workflows/test.yml',
    'wrangler.jsonc',
    'AGENTS.md',
    '.claude/skills/flow/grading.md',
    'docs/.claude/skills/x/SKILL.md',
    'docs/claude.md',
    'dist/style.css',
    'dist/index.html',
    'dist/sw.js',
    'dist/install.js',
    'dist/manifest.json',
    'dist/mark.svg',
    'dist/icon-192.png',
    'new-tool.config.json',
    'eslint.config.js',
    'tests/recordings/port.json',
    'dist/missions/port/style.css',
    'dist/missions/port/scene/tower.mjs',
    'dist/missions/pad/scene.mjs',
    'dist/missions/pad/view.mjs',
    'dist/missions/carrier/ship-view.mjs',
    'dist/shared/drawing/relief.mjs',
    'dist/other/a.mjs',
  ])
    assert.equal(level(file('README.md'), file(path)), 'review:full', path);
  for (const patch of [
    '+ localStorage.clear()',
    '+    draw: (view) => relief(view)(),',
    "-import { lapScene } from '../../shared/drawing/laps.mjs';",
    '+ save(storeName,opt)',
    "+ read('vector.completed',{})",
    "-  controllersKey = 'vector.controllers';",
    "+    key = ['vector.scores', course, level].join('.');",
    "+save('vector.warned', true);",
    undefined,
  ]) {
    for (const path of ['dist/app.mjs', 'dist/app/scores.mjs', 'dist/missions/port/rules.mjs'])
      assert.equal(level(file(path, { patch })), 'review:full', `${path} ${patch}`);
  }
  assert.equal(level(file('dist/app.mjs', { patch: '+ vectorBurst(c, 1)' })), 'review:quick');
  assert.equal(level(file('tests/flight.test.mjs', { status: 'removed' })), 'review:full');
  assert.equal(
    level(
      file('docs/flow.md', {
        status: 'renamed',
        previous_filename: '.claude/skills/flow/SKILL.md',
      }),
    ),
    'review:full',
  );
  assert.equal(level(), 'review:full');
});
test('only an agent branch of this repository is an agent PR, never a fork', () => {
  const repo = { full_name: 'ttu/fpv-dropship' },
    pr = (ref, from) => ({ head: { ref, repo: from }, base: { repo } });
  assert.ok(isAgentPr(pr('agent/1-tip', repo)));
  assert.ok(!isAgentPr(pr('feature', repo)));
  assert.ok(!isAgentPr(pr('agent/1-tip', { full_name: 'stranger/fpv-dropship' })));
  assert.ok(!isAgentPr(pr('agent/1-tip', null)));
});
test('a grading comment keeps its commit and level, and other comments do not count as one', () => {
  const sha = 'a'.repeat(40),
    body = gradeComment(sha, 'review:quick', 'Only moves code\naround.');
  assert.ok(
    body.startsWith('<!-- flow-agent -->\n') &&
      body.includes('**`review:quick`**: Only moves code around.'),
  );
  assert.deepEqual(parseGrade(body), { sha, level: 'review:quick' });
  assert.equal(parseGrade('<!-- flow-agent -->\n**Status:** merge #1 first.'), null);
  assert.equal(parseGrade('> ' + body), null);
});
