import js from '@eslint/js';
import prettier from 'eslint-config-prettier';
import reactHooks from 'eslint-plugin-react-hooks';
import reactRefresh from 'eslint-plugin-react-refresh';
import { defineConfig, globalIgnores } from 'eslint/config';
import globals from 'globals';
import tseslint from 'typescript-eslint';

// Layers the pure-TypeScript code must not reach into. Covers both the "@/x" alias and
// relative paths ("../../lib/x").
const appLayers = ['**/app/**', '**/features/**', '**/components/**', '**/lib/**'];
const frameworks = ['react', 'react-*', 'react/*', 'lucide-react', '@supabase/*', '@tanstack/*'];
const pureMessage =
  'src/engine and src/domain are pure TypeScript: no React, Supabase, browser APIs or app code. ' +
  'This keeps the engine unit-testable in Node and portable (e.g. to an Edge Function later).';

export default defineConfig([
  globalIgnores(['dist', 'dev-dist', 'coverage', 'supabase/.temp']),
  {
    files: ['**/*.{ts,tsx}'],
    extends: [
      js.configs.recommended,
      tseslint.configs.strictTypeChecked,
      reactHooks.configs.flat.recommended,
      reactRefresh.configs.vite,
    ],
    languageOptions: {
      globals: globals.browser,
      parserOptions: { projectService: true, tsconfigRootDir: import.meta.dirname },
    },
    rules: {
      '@typescript-eslint/consistent-type-imports': 'error',
      '@typescript-eslint/restrict-template-expressions': ['error', { allowNumber: true }],
    },
  },
  {
    files: ['src/engine/**/*.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        { patterns: [{ group: [...frameworks, ...appLayers], message: pureMessage }] },
      ],
    },
  },
  {
    // domain/ is the lowest layer: it may not import the engine either.
    files: ['src/domain/**/*.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            { group: [...frameworks, ...appLayers, '**/engine/**'], message: pureMessage },
          ],
        },
      ],
    },
  },
  // Must be last: turns off formatting rules that would fight Prettier.
  prettier,
]);
