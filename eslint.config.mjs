import js from '@eslint/js';
import tailwindcss from 'eslint-plugin-better-tailwindcss';
import { getDefaultSelectors } from 'eslint-plugin-better-tailwindcss/defaults';
import { defineConfig } from 'eslint/config';
import tseslint from 'typescript-eslint';

const CLASS_CONSTANTS = { kind: 'variable', name: '_CLASSES$', match: [{ type: 'strings' }] };

/** Up, down and sizes are the same in every language. Only left and right swap on a page read from the right. */
const NOT_MIRRORED = '^(?:.*:)?-?(?:(?:scroll-)?[mp][tb]|top|bottom|border-[tb]|(?:min-|max-)?[hw]|size)(?:-|$)';

export default defineConfig(
  {
    ignores: [
      '**/build/**',
      '**/coverage/**',
      '**/dist/**',
      '**/dist-mirror/**',
      '**/dist-with-zkpay/**',
      '**/dist-ipfs/**',
      '**/node_modules/**',
      '**/.wrangler/**',
      'playwright-report/**',
      'test-results/**',
    ],
  },
  js.configs.recommended,
  ...tseslint.configs.strictTypeChecked,
  {
    languageOptions: {
      parserOptions: {
        projectService: {
          allowDefaultProject: ['eslint.config.mjs'],
        },
        tsconfigRootDir: import.meta.dirname,
      },
    },
    rules: {
      '@typescript-eslint/no-explicit-any': 'error',
      '@typescript-eslint/ban-ts-comment': [
        'error',
        {
          'ts-expect-error': 'allow-with-description',
          'ts-ignore': true,
          'ts-nocheck': true,
          'ts-check': false,
          minimumDescriptionLength: 10,
        },
      ],
    },
  },
  {
    files: ['packages/ui/{src,gallery}/**/*.{ts,tsx}', 'apps/pay/src/**/*.{ts,tsx}'],
    ignores: ['packages/ui/src/{base/**,context.tsx,payment/components.tsx}'],
    plugins: { 'better-tailwindcss': tailwindcss },
    settings: {
      'better-tailwindcss': {
        cwd: 'packages/ui',
        entryPoint: 'src/styles/globals.css',
        selectors: [...getDefaultSelectors(), CLASS_CONSTANTS],
      },
    },
    rules: {
      'better-tailwindcss/no-unknown-classes': 'error',
      'better-tailwindcss/no-conflicting-classes': 'error',
      'better-tailwindcss/no-concatenated-classes': 'error',
      'better-tailwindcss/no-deprecated-classes': 'error',
      'better-tailwindcss/no-duplicate-classes': 'error',
      'better-tailwindcss/no-unnecessary-whitespace': 'error',
      'better-tailwindcss/enforce-canonical-classes': 'error',
      'better-tailwindcss/enforce-consistent-class-order': 'error',
      'better-tailwindcss/enforce-logical-properties': ['error', { ignore: [NOT_MIRRORED] }],
    },
  },
);
