import js from '@eslint/js';
import globals from 'globals';

export default [
  {
    ignores: ['dist/', 'dist-desktop/', 'coverage/', 'playwright-report/', 'test-results/', 'docs/reference/', 'tmp/'],
  },
  js.configs.recommended,
  {
    files: ['src/**/*.js'],
    languageOptions: {
      globals: { ...globals.browser, __APP_VERSION__: 'readonly' },
    },
  },
  {
    files: ['*.config.js', 'desktop/*.config.js', 'tests/**/*.js'],
    languageOptions: {
      globals: { ...globals.node, ...globals.browser },
    },
  },
  {
    files: ['desktop/**/*.{cjs,mjs}'],
    languageOptions: {
      globals: globals.node,
    },
  },
  {
    rules: {
      'no-unused-vars': ['error', { argsIgnorePattern: '^_', caughtErrors: 'none' }],
    },
  },
];
