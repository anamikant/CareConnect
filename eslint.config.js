import js from '@eslint/js';
import importPlugin from 'eslint-plugin-import';
import react from 'eslint-plugin-react';
import reactHooks from 'eslint-plugin-react-hooks';
import reactRefresh from 'eslint-plugin-react-refresh';
import globals from 'globals';

// Knex methods that accept raw SQL. Their SQL must be a constant with `?` bindings (plan §8.2).
const RAW_SQL_METHODS =
  '/^(raw|whereRaw|orWhereRaw|havingRaw|orHavingRaw|orderByRaw|groupByRaw|joinRaw|selectRaw)$/';

export default [
  {
    ignores: [
      '**/node_modules/**',
      '**/dist/**',
      '**/build/**',
      '**/coverage/**',
      'backend/storage/**',
    ],
  },

  js.configs.recommended,

  // Shared rules for every workspace.
  {
    files: ['**/*.{js,jsx}'],
    plugins: { import: importPlugin },
    languageOptions: {
      ecmaVersion: 'latest',
      sourceType: 'module',
    },
    settings: {
      'import/resolver': { node: { extensions: ['.js', '.jsx'] } },
    },
    rules: {
      // No file over 800 lines (plan §9). Aim for 300 or fewer.
      'max-lines': ['error', { max: 800, skipBlankLines: true, skipComments: true }],
      'import/no-cycle': ['error', { ignoreExternal: true }],
      'import/no-self-import': 'error',
      'import/first': 'error',
      'import/no-duplicates': 'error',
      'no-unused-vars': ['error', { argsIgnorePattern: '^_', varsIgnorePattern: '^_' }],
      eqeqeq: ['error', 'always', { null: 'ignore' }],
      'prefer-const': 'error',
    },
  },

  // Node: root configs, shared, backend, end-to-end tests.
  {
    files: ['*.js', 'scripts/**/*.js', 'shared/**/*.js', 'backend/**/*.js', 'e2e/**/*.js'],
    languageOptions: { globals: { ...globals.node } },
  },

  // Backend: forbid string-built SQL (template literals with expressions, or concatenation).
  {
    files: ['backend/**/*.js'],
    rules: {
      'no-restricted-syntax': [
        'error',
        {
          selector: `CallExpression[callee.property.name=${RAW_SQL_METHODS}] > TemplateLiteral.arguments:first-child[expressions.length>0]`,
          message:
            'Do not build SQL with template literals. Use a constant string with ? bindings.',
        },
        {
          selector: `CallExpression[callee.property.name=${RAW_SQL_METHODS}] > BinaryExpression.arguments:first-child[operator='+']`,
          message: 'Do not build SQL by concatenation. Use a constant string with ? bindings.',
        },
      ],
    },
  },

  // Frontend: browser globals, React hooks and fast refresh.
  {
    files: ['frontend/**/*.{js,jsx}'],
    plugins: {
      react,
      'react-hooks': reactHooks,
      'react-refresh': reactRefresh,
    },
    languageOptions: {
      globals: { ...globals.browser },
      parserOptions: { ecmaFeatures: { jsx: true } },
    },
    settings: { react: { version: 'detect' } },
    rules: {
      // Count identifiers used only in JSX as used (React 19 needs no `React` import).
      'react/jsx-uses-vars': 'error',
      ...reactHooks.configs.recommended.rules,
      'react-refresh/only-export-components': ['warn', { allowConstantExport: true }],
    },
  },
  {
    files: ['frontend/vite.config.js'],
    languageOptions: { globals: { ...globals.node } },
  },

  // Tests may use Node globals everywhere.
  {
    files: ['**/*.test.{js,jsx}', '**/test/**/*.{js,jsx}'],
    languageOptions: { globals: { ...globals.node } },
  },
];
