import { readdirSync, readFileSync } from 'node:fs';
import js from '@eslint/js';
import nx from '@nx/eslint-plugin';
import { defineConfig, globalIgnores } from 'eslint/config';
import prettier from 'eslint-config-prettier/flat';
import * as jsonParser from 'jsonc-eslint-parser';
import tseslint from 'typescript-eslint';

const code = '**/*.{ts,tsx,mts,cts,js,jsx,mjs,cjs}';

// What a framework-free package may neither import nor depend on. A framework's type-only
// package counts as the framework.
const frameworks = [
  'react',
  'react-dom',
  'react-native',
  '@types/react',
  '@types/react-dom',
  'next',
  '@angular/*',
  'vue',
  '@vue/*',
  'svelte',
  '@sveltejs/*',
  'solid-js',
  'preact',
  'lit',
];
const frameworksAndSubpaths = frameworks.flatMap((name) => [name, `${name}/*`]);

// The same list as a regular expression for the selectors below. There a "/" ends the
// expression, so each one is written as \u002F.
const alternatives = frameworks.map((name) => name.replace('/*', '/.+')).join('|');
const frameworkName = `/^(${alternatives})($|/)/`.slice(1, -1).replaceAll('/', '\\u002F');
const message = 'core and tokens import no framework.';

// The packages tagged framework-free, so that the tag is the only place that says which they are.
const frameworkFree = readdirSync(new URL('packages/', import.meta.url)).filter((name) =>
  JSON.parse(
    readFileSync(new URL(`packages/${name}/package.json`, import.meta.url), 'utf8'),
  ).nx.tags.includes('type:framework-free'),
);
const inFrameworkFree = `packages/{${frameworkFree.join(',')}}`;

export default defineConfig(
  globalIgnores(['**/dist/', '**/.next/', '**/next-env.d.ts']),
  { files: [code], extends: [js.configs.recommended, tseslint.configs.recommended] },
  {
    files: [code],
    plugins: { '@nx': nx },
    rules: {
      '@nx/enforce-module-boundaries': [
        'error',
        {
          enforceBuildableLibDependency: true,
          depConstraints: [
            {
              sourceTag: 'type:framework-free',
              onlyDependOnLibsWithTags: ['type:framework-free'],
              bannedExternalImports: frameworksAndSubpaths,
            },
            {
              sourceTag: 'type:framework',
              onlyDependOnLibsWithTags: ['type:framework-free'],
            },
            {
              sourceTag: 'type:app',
              onlyDependOnLibsWithTags: ['type:framework-free', 'type:framework'],
            },
            {
              sourceTag: 'type:e2e',
              onlyDependOnLibsWithTags: ['type:app'],
            },
          ],
        },
      ],
    },
  },
  {
    // The rule above only sees an external package that is installed where the project can
    // resolve it. These refuse the import by its name.
    files: [`${inFrameworkFree}/${code}`],
    rules: {
      'no-restricted-imports': ['error', { patterns: [{ group: frameworksAndSubpaths, message }] }],
      'no-restricted-syntax': [
        'error',
        { selector: `ImportExpression > Literal[value=/${frameworkName}/]`, message },
        { selector: `TSImportType Literal[value=/${frameworkName}/]`, message },
      ],
    },
  },
  {
    files: [`${inFrameworkFree}/package.json`],
    languageOptions: { parser: jsonParser },
    rules: {
      'no-restricted-syntax': [
        'error',
        {
          selector: `JSONProperty[key.value=/ependencies$/] JSONProperty[key.value=/${frameworkName}/]`,
          message: 'core and tokens depend on no framework.',
        },
      ],
    },
  },
  prettier,
);
