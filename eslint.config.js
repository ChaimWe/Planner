// The rules for the whole project: server, site and tools. Prettier owns the look of the code; ESLint looks for mistakes.
import js from '@eslint/js';
import prettier from 'eslint-config-prettier/flat';
import reactHooks from 'eslint-plugin-react-hooks';
import { defineConfig, globalIgnores } from 'eslint/config';
import globals from 'globals';
import tseslint from 'typescript-eslint';

// Planner-git is a separate copy of the original project, with its own rules.
export default defineConfig(
  globalIgnores(['**/node_modules/', '**/dist/', 'data/', 'backups/', '**/public/', 'Planner-git/']),
  {
    files: ['**/*.{js,mjs,ts,tsx}'],
    extends: [js.configs.recommended, tseslint.configs.recommended],
    languageOptions: { globals: globals.node },
    rules: {
      '@typescript-eslint/no-unused-vars': [
        'error',
        { argsIgnorePattern: '^_', varsIgnorePattern: '^_', ignoreRestSiblings: true },
      ],
    },
  },
  { files: ['planner-fe/{src,tests/browser}/**/*.{js,ts,tsx}'], languageOptions: { globals: globals.browser } },
  {
    files: ['planner-fe/src/**/*.{ts,tsx}'],
    plugins: { 'react-hooks': reactHooks },
    rules: { 'react-hooks/rules-of-hooks': 'error', 'react-hooks/exhaustive-deps': 'warn' },
  },
  { files: ['**/tests/**'], rules: { '@typescript-eslint/no-explicit-any': 'off' } },
  prettier,
);
