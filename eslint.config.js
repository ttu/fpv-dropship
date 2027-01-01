import js from '@eslint/js';
import globals from 'globals';

export default [
  { ignores: ['node_modules/', 'build/', '.scratch/', 'test-results/', 'playwright-report/'] },
  js.configs.recommended,
  { files: ['dist/**'], languageOptions: { globals: globals.browser } },
  { files: ['dist/sw.js'], languageOptions: { globals: globals.serviceworker } },
  {
    files: ['scripts/**', 'tests/**', 'e2e/**', '.claude/**', '*.{js,mjs}'],
    languageOptions: { globals: globals.node },
  },
];
