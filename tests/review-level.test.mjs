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
const stamps = file('dist/index.html', {
  patch:
    '@@ -1 +1 @@\n-<link href="style.css?v=06365b31abce">\n+<link href="style.css?v=54a5958ec31b">',
});
const revision = file('dist/sw.js', {
  patch: "-const revision='06365b31abce';\n+const revision='54a5958ec31b';",
});

test('docs and added tests need no review, game code needs a quick one', () => {
  assert.equal(
    level(file('README.md'), file('tests/new.test.mjs', { status: 'added', deletions: 0 })),
    'review:none',
  );
  assert.equal(level(file('tests/flight.test.mjs')), 'review:quick');
  // One added line can skip a whole test.
  assert.equal(level(file('tests/flight.test.mjs', { deletions: 0 })), 'review:quick');
  assert.equal(level(file('dist/flight.mjs'), file('README.md')), 'review:quick');
});
test('the files that npm run offline rewrites do not raise the level of a game change', () => {
  assert.equal(
    level(
      file('dist/flight.mjs'),
      stamps,
      revision,
      file('dist/offline.json', { patch: undefined }),
    ),
    'review:quick',
  );
  for (const f of [stamps, revision])
    assert.equal(level({ ...f, patch: f.patch + '\n+<script>other()</script>' }), 'review:full');
  assert.equal(level({ ...stamps, patch: undefined }), 'review:full');
  const moved = '-<script src="install.js"></script>\n <main>\n+<script src="install.js"></script>';
  assert.equal(level({ ...stamps, patch: moved }), 'review:full');
  assert.equal(level({ ...stamps, patch: '-a\n-b\n+b\n+a' }), 'review:full');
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
  ])
    assert.equal(level(file('README.md'), file(path)), 'review:full', path);
  for (const patch of [
    '+ localStorage.clear()',
    '+ save(storeName,opt)',
    "+ read('vector.completed',{})",
    undefined,
  ]) {
    assert.equal(level(file('dist/app.mjs', { patch })), 'review:full', String(patch));
  }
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
