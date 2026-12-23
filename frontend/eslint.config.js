import js from '@eslint/js'
import jsxA11y from 'eslint-plugin-jsx-a11y-x'
import reactHooks from 'eslint-plugin-react-hooks'
import reactRefresh from 'eslint-plugin-react-refresh'
import globals from 'globals'
import { readdirSync } from 'node:fs'
import path from 'node:path'
import tseslint from 'typescript-eslint'

// Feature entry points (CODING_STANDARDS ARCH-1, ARCH-6; docs/architecture/README.md "Frontend").
// Code outside a feature imports it only through `@/features/<name>`, its index.ts. The patterns
// reject a path that goes on past the feature's name, and a relative path that climbs into a folder
// named after another feature. One block per feature, because ESLint replaces (does not merge) the
// options of a rule that two blocks configure for the same file.
const features = readdirSync(path.join(import.meta.dirname, 'src/features'), {
  withFileTypes: true,
})
  .filter((entry) => entry.isDirectory())
  .map((entry) => entry.name)

const entryPointMessage =
  "Import another feature through its entry point, '@/features/<name>'; its other files are internal."

const intoAnyFeature = [
  { regex: '^@/features/[^/]+/', message: entryPointMessage },
  { regex: '^(\\.\\./)+features/', message: entryPointMessage },
]

// three.js lives only in the How it works scene, its own chunk (How it works design 17.1, ADR-0038):
// the page knows the scene through one interface and never sees a three.js object. Every block
// below carries this pattern, and the scene's own block states the feature's patterns without it.
const SCENE = 'src/features/how-it-works/scene'
const noThree = [
  {
    regex: '^three($|/)',
    message: `three.js belongs to the How it works scene alone (${SCENE}/); the page knows it through sceneContract.ts.`,
  },
]

/** The patterns of a feature's block: the entry points, and no climbing into another feature. */
function featurePatterns(feature) {
  const others = features.filter((name) => name !== feature)
  const intoOtherFeature =
    others.length === 0
      ? []
      : [{ regex: `^(\\.\\./)+(${others.join('|')})(/|$)`, message: entryPointMessage }]
  return [...intoAnyFeature, ...intoOtherFeature]
}

const featureBoundaries = [
  {
    files: ['src/**/*.{ts,tsx}'],
    rules: { 'no-restricted-imports': ['error', { patterns: [...intoAnyFeature, ...noThree] }] },
  },
  ...features.map((feature) => ({
    files: [`src/features/${feature}/**/*.{ts,tsx}`],
    rules: {
      'no-restricted-imports': ['error', { patterns: [...featurePatterns(feature), ...noThree] }],
    },
  })),
  {
    files: [`${SCENE}/**/*.{ts,tsx}`],
    rules: {
      'no-restricted-imports': ['error', { patterns: featurePatterns('how-it-works') }],
    },
  },
]

export default tseslint.config(
  // src/shared/api/generated is written by `npm run generate:api` (ADR-0030): not ours to lint.
  { ignores: ['dist', 'coverage', 'src/shared/api/generated'] },
  {
    files: ['**/*.{ts,tsx}'],
    // Type-aware (CODING_STANDARDS TOOL-1, TS-13): the rules read the types of tsconfig.app.json
    // and tsconfig.node.json through the TypeScript project service.
    extends: [js.configs.recommended, ...tseslint.configs.strictTypeChecked],
    languageOptions: {
      ecmaVersion: 2023,
      globals: globals.browser,
      parserOptions: {
        projectService: true,
        tsconfigRootDir: import.meta.dirname,
      },
    },
    plugins: {
      'react-hooks': reactHooks,
      'react-refresh': reactRefresh,
    },
    rules: {
      ...reactHooks.configs.recommended.rules,
      'react-refresh/only-export-components': ['warn', { allowConstantExport: true }],
      // Two options of strictTypeChecked loosened, each where the strict form adds noise, not safety:
      // a number in a template string is deliberate formatting (`${count} Games`), and a void call
      // in an arrow shorthand is React's handler idiom (`onClick={() => setOpen(true)}`).
      // The rule's own defaults allow much more, so the strict settings are spelled out again.
      '@typescript-eslint/restrict-template-expressions': [
        'error',
        {
          allowAny: false,
          allowArray: false,
          allowBoolean: false,
          allowNever: false,
          allowNullish: false,
          allowNumber: true,
          allowRegExp: false,
        },
      ],
      '@typescript-eslint/no-confusing-void-expression': ['error', { ignoreArrowShorthand: true }],
      'react-hooks/exhaustive-deps': 'error',
      'no-eval': 'error',
      // TS-6: every member of the union has its own case, also when a `default` calls unreachable().
      '@typescript-eslint/switch-exhaustiveness-check': 'error',
      // TS-3: no `as` and no `<Type>value`; `as const` stays. (The non-null `!` is strictTypeChecked's.)
      '@typescript-eslint/consistent-type-assertions': ['error', { assertionStyle: 'never' }],
      // TS-10: an exported function says what it returns. Test files are off, below.
      '@typescript-eslint/explicit-module-boundary-types': 'error',
      // GEN-4: no block deeper than 3 levels inside its function.
      'max-depth': ['error', 3],
      // GEN-7. An error that is caught and shown to the reader is still reported to the console.
      'no-console': ['error', { allow: ['error'] }],
      'no-restricted-syntax': [
        'error',
        {
          selector: "JSXAttribute[name.name='dangerouslySetInnerHTML']",
          message:
            'Render text or elements. If the HTML is sanitized, say how where you disable this (R-15).',
        },
      ],
    },
  },
  {
    // Config files are the exception: the tools that load them ask for a default export.
    files: ['src/**/*.{ts,tsx}', 'e2e/**/*.ts', 'scripts/**/*.ts'],
    rules: {
      'no-restricted-exports': [
        'error',
        {
          restrictDefaultExports: {
            direct: true,
            named: true,
            defaultFrom: true,
            namedFrom: true,
            namespaceFrom: true,
          },
        },
      ],
    },
  },
  {
    files: ['src/**/*.{ts,tsx}'],
    ignores: ['src/shared/api/client.ts'],
    rules: {
      'no-restricted-globals': [
        'error',
        {
          globals: [
            {
              name: 'fetch',
              message:
                'Call getJson, postJson or sendJson (shared/api/client.ts): they check the response (R-4, TS-7).',
            },
          ],
          checkGlobalObject: true, // also `window.fetch`
        },
      ],
    },
  },
  {
    // Accessibility (CODING_STANDARDS R-14). `eslint-plugin-jsx-a11y-x` is the eslint-community fork
    // of `eslint-plugin-jsx-a11y`, whose releases don't support ESLint 10. Same rules, `-x` prefix.
    files: ['**/*.tsx'],
    ...jsxA11y.configs.recommended,
  },
  ...featureBoundaries,
  {
    // TS-10 is about what other modules call; a test file exports nothing of its own.
    files: ['**/*.{test,spec}.{ts,tsx}'],
    rules: { '@typescript-eslint/explicit-module-boundary-types': 'off' },
  },
  {
    // shadcn/ui primitives are generated by the CLI and export variant helpers next to components.
    // The chart's one <style> tag is explained where it stands (chart.tsx, R-15). They are vendored,
    // so the rules about how our own code is written (TS-3, TS-10) don't apply to them.
    files: ['src/shared/ui/**/*.{ts,tsx}'],
    rules: {
      'react-refresh/only-export-components': 'off',
      'no-restricted-syntax': 'off',
      '@typescript-eslint/consistent-type-assertions': 'off',
      '@typescript-eslint/explicit-module-boundary-types': 'off',
    },
  },
)
