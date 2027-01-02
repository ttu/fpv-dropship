import js from '@eslint/js';
import globals from 'globals';

const forbid = (files, ...patterns) => ({
  files,
  rules: { 'no-restricted-imports': ['error', { patterns }] },
});
const otherLevel = 'A level must not import another level or the list of levels. Use dist/shared/.',
  page = 'Only the page code may import the page code.',
  levelInShared = 'Shared code must not import a level. Let the level give its rules to it.';

export default [
  { ignores: ['node_modules/', 'build/', '.scratch/', 'test-results/', 'playwright-report/'] },
  js.configs.recommended,
  { files: ['dist/**'], languageOptions: { globals: globals.browser } },
  { files: ['dist/sw.js'], languageOptions: { globals: globals.serviceworker } },
  {
    files: ['scripts/**', 'tests/**', 'e2e/**', '.claude/**', '*.{js,mjs}'],
    languageOptions: { globals: globals.node },
  },
  // eslint-suppressions.json lists the older code that breaks these limits.
  {
    files: ['dist/**/*.{js,mjs}', 'scripts/**/*.{js,mjs}'],
    // A comment must not turn a limit off. tests/limits.test.mjs would not see it.
    linterOptions: { noInlineConfig: true },
    rules: {
      'max-lines-per-function': ['error', 50],
      'max-lines': ['error', 300],
      complexity: ['error', 10],
      'max-depth': ['error', 3],
      'max-params': ['error', 4],
      'no-nested-ternary': 'error',
    },
  },
  // `../` is the folder of the levels in the first entry, and the folder of one level in the second.
  forbid(
    ['dist/missions/*/*.mjs'],
    { regex: String.raw`^(\./)?\.\./(?!\.\./)|/missions/`, message: otherLevel },
    { regex: '/app/', message: page },
  ),
  forbid(
    ['dist/missions/*/*/*.mjs'],
    { regex: String.raw`^(\./)?\.\./\.\./(?!\.\./)|/missions/`, message: otherLevel },
    { regex: '/app/', message: page },
  ),
  forbid(
    ['dist/shared/**/*.mjs'],
    { regex: '/missions/', message: levelInShared },
    { regex: '/app/', message: page },
  ),
];
