// @ts-check

// Oxlint runs first and handles most rules (see .oxlintrc.json). ESLint only
// covers what Oxlint cannot: type-aware TypeScript rules, @eslint-react,
// import sorting and CSS.

import eslintReact from '@eslint-react/eslint-plugin';
import css from '@eslint/css';
import js from '@eslint/js';
import prettier from 'eslint-config-prettier/flat';
import oxlint from 'eslint-plugin-oxlint';
import { configs as perfectionist } from 'eslint-plugin-perfectionist';
import { defineConfig, globalIgnores } from 'eslint/config';
import globals from 'globals';
import { configs as typescript } from 'typescript-eslint';

export default defineConfig([
  globalIgnores(['dist/**/*', 'public/**/*']),
  {
    extends: [
      js.configs.recommended,
      typescript.strictTypeChecked,
      perfectionist['recommended-natural'],
      eslintReact.configs['recommended-type-checked'],
      // Hooks rules run in Oxlint, as eslint-plugin-react-hooks ports
      eslintReact.configs['disable-conflict-eslint-plugin-react-hooks'],
      prettier,
    ],
    files: ['**/*.js', '**/*.ts', '**/*.tsx'],
    languageOptions: {
      globals: { ...globals.browser, ...globals.node },
      parserOptions: {
        projectService: true,
        tsconfigRootDir: import.meta.dirname,
      },
    },
    rules: {
      '@eslint-react/exhaustive-deps': 'off', // Checked by Oxlint
      '@eslint-react/no-set-state-in-component-did-mount': 'off',
      '@eslint-react/no-set-state-in-component-did-update': 'off',
      '@eslint-react/set-state-in-effect': 'off', // Checked by Oxlint
      '@typescript-eslint/consistent-type-imports': [
        'error',
        { fixStyle: 'inline-type-imports' },
      ],
      '@typescript-eslint/method-signature-style': ['error', 'property'],
      '@typescript-eslint/no-confusing-void-expression': [
        'error',
        { ignoreArrowShorthand: true },
      ],
      '@typescript-eslint/no-explicit-any': 'off',
      '@typescript-eslint/no-invalid-void-type': 'off',
      '@typescript-eslint/no-misused-promises': [
        'error',
        { checksVoidReturn: { attributes: false } },
      ],
      '@typescript-eslint/no-non-null-assertion': 'off',
      '@typescript-eslint/no-this-alias': 'off',
      '@typescript-eslint/no-unused-vars': [
        'error',
        { ignoreRestSiblings: true },
      ],
      '@typescript-eslint/restrict-template-expressions': [
        'error',
        { allowNumber: true },
      ],
      curly: 'error',
      'default-param-last': 'off', // False positives
      'no-duplicate-imports': ['error', { includeExports: true }],
      'no-empty-function': 'off',
      'no-shadow': 'error',
      'no-useless-constructor': 'off',
      'perfectionist/sort-union-types': 'off', // Put null before types
    },
    settings: {
      // Preact 11 matches the React 19 API (ref as prop, use(), <Context>)
      'react-x': { importSource: 'preact', version: '19.0.0' },
    },
  },
  {
    extends: ['css/recommended'],
    files: ['**/*.css'],
    language: 'css/css',
    plugins: { css },
    rules: {
      'css/no-important': 'off',
      'css/no-invalid-properties': ['error', { allowUnknownVariables: true }],
      'css/use-baseline': [
        'error',
        {
          allowProperties: ['accent-color', 'resize', 'user-select'],
          allowPropertyValues: { 'background-attachment': ['fixed'] },
          available: 'newly',
        },
      ],
    },
  },
  // Must stay last: turns off the rules Oxlint already checks.
  ...oxlint.buildFromOxlintConfigFile('./.oxlintrc.json'),
]);
