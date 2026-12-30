import js from '@eslint/js';
import globals from 'globals';

export default [
  { ignores: ['node_modules/', 'test-results/', 'playwright-report/'] },
  js.configs.recommended,
  { files: ['dist/**'], languageOptions: { globals: globals.browser } },
  { files: ['dist/sw.js'], languageOptions: { globals: globals.serviceworker } },
  {
    files: ['scripts/**', 'tests/**', 'e2e/**', '.claude/**', '*.js'],
    languageOptions: { globals: globals.node },
  },
];
