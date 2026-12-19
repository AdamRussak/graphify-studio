import js from '@eslint/js';
import { defineConfig, globalIgnores } from 'eslint/config';
import reactHooks from 'eslint-plugin-react-hooks';
import globals from 'globals';
import tseslint from 'typescript-eslint';

// Type-aware rules need a tsconfig that exists in the repo. hosts/orca extends
// generated .orca types, so it stays on the syntactic recommended set.
const typeChecked = [
  'packages/protocol/src/**/*.ts',
  'packages/core/src/**/*.ts',
  'packages/ui/src/**/*.{ts,tsx}',
  'hosts/vscode/src/**/*.ts',
];

export default defineConfig([
  globalIgnores([
    '**/dist/**',
    '**/node_modules/**',
    '**/*.vsix',
    'hosts/orca/dist/**',
    '**/coverage/**',
    '**/.orca/**',
    '**/.agent/**',
  ]),
  {
    files: ['eslint.config.mjs', 'hosts/*/build.mjs', 'scripts/**/*.mjs', 'tests/**/*.{js,mjs,cjs}', 'e2e/**/*.{js,mjs,cjs}'],
    extends: [js.configs.recommended],
    languageOptions: {
      ecmaVersion: 2022,
      sourceType: 'module',
      globals: globals.node,
    },
  },
  {
    files: ['packages/*/src/**/*.{ts,tsx}', 'hosts/*/src/**/*.{ts,tsx}'],
    extends: [js.configs.recommended, tseslint.configs.recommended],
    rules: {
      // Callback and signature parameters kept for callers are prefixed with _.
      '@typescript-eslint/no-unused-vars': [
        'error',
        {
          argsIgnorePattern: '^_',
          varsIgnorePattern: '^_',
          caughtErrorsIgnorePattern: '^_',
        },
      ],
    },
  },
  {
    files: ['packages/ui/src/**/*.{ts,tsx}'],
    plugins: { 'react-hooks': reactHooks },
    rules: {
      ...reactHooks.configs.flat.recommended.rules,
      // Latest-value refs are written during render so event handlers see the current props before effects run.
      'react-hooks/refs': 'off',
      // Effects reset lens and search state when the workspace or selection changes; rewriting that changes update timing.
      'react-hooks/set-state-in-effect': 'off',
    },
  },
  {
    files: typeChecked,
    languageOptions: {
      parserOptions: {
        projectService: true,
        tsconfigRootDir: import.meta.dirname,
      },
    },
    rules: {
      // Cheap, stable type-aware checks. The rest of recommendedTypeChecked
      // (no-unsafe-*, restrict-template-expressions, unbound-method) is noisy
      // on this graph JSON and is left off.
      '@typescript-eslint/await-thenable': 'error',
      '@typescript-eslint/no-floating-promises': 'error',
      '@typescript-eslint/no-for-in-array': 'error',
      '@typescript-eslint/no-implied-eval': 'error',
      '@typescript-eslint/no-misused-promises': 'error',
    },
  },
]);
