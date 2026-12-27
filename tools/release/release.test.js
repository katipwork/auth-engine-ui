import { describe, expect, test } from 'vitest';
import {
  ciState,
  packedProblems,
  releaseNotes,
  stageAll,
  tagProblem,
  stagedAlready,
} from './release.js';

const versions = (/** @type {string} */ version) => ({
  'auth-engine-tokens': version,
  'auth-engine-core': version,
  'auth-engine-nextjs': version,
});

describe('the tag of a release', () => {
  test('is the version of the packages with a v before it', () => {
    expect(tagProblem('v0.1.0', versions('0.1.0'))).toBeUndefined();
  });

  test.each([
    ['v0.1.1', versions('0.1.0')],
    ['0.1.0', versions('0.1.0')],
    ['v0.1.0', { ...versions('0.1.0'), 'auth-engine-core': '0.0.9' }],
  ])('is refused as %s', (tag, found) => {
    expect(tagProblem(tag, found)).toMatch(/0\.1\.0/);
  });
});

describe('the notes of a release', () => {
  const changelog = [
    '## 0.2.0 (2027-01-02)',
    '',
    '- Second',
    '',
    '## 0.1.0 (2026-12-27)',
    '',
    '- First',
    '',
  ].join('\n');

  test('are what the changelog says of that version', () => {
    expect(releaseNotes(changelog, '0.2.0')).toBe('- Second\n');
    expect(releaseNotes(changelog, '0.1.0')).toBe('- First\n');
  });

  test('are found under the larger heading that a major release has', () => {
    const major = ['# 1.0.0 (2027-03-01)', '', '- Stable', '', changelog].join('\n');

    expect(releaseNotes(major, '1.0.0')).toBe('- Stable\n');
    expect(releaseNotes(major, '0.2.0')).toBe('- Second\n');
  });

  test('are not made up where the changelog says nothing of it', () => {
    expect(() => releaseNotes(changelog, '0.1')).toThrow('0.1');
  });
});

describe('the run of CI on the commit', () => {
  const run = (/** @type {string} */ status, /** @type {string | null} */ conclusion) => ({
    status,
    conclusion,
  });

  test.each([
    ['passed', [run('completed', 'success')]],
    ['passed', [run('completed', 'failure'), run('completed', 'success')]],
    ['waiting', []],
    ['waiting', [run('in_progress', null)]],
    ['waiting', [run('completed', 'failure'), run('queued', null)]],
    ['failed', [run('completed', 'failure')]],
    ['failed', [run('completed', 'cancelled')]],
  ])('is %s', (state, runs) => {
    expect(ciState(runs)).toBe(state);
  });
});

describe('a packed package', () => {
  const manifest = {
    name: '@katipwork/auth-engine-nextjs',
    version: '0.1.0',
    license: 'Apache-2.0',
    exports: { '.': { types: './dist/index.d.ts', default: './dist/index.js' } },
    dependencies: { '@katipwork/auth-engine-core': '0.1.0' },
  };
  const files = {
    'package.json': JSON.stringify(manifest),
    'README.md': '[the repository](https://github.com/katipwork/auth-engine-ui)',
    LICENSE: 'Apache',
    'dist/index.js': "import './a.css';\nexport * from './a.js';",
    'dist/index.d.ts': "export * from './a.js';",
    'dist/a.js': 'export {};',
    'dist/a.d.ts': 'export {};',
    'dist/a.css': ".a::after { content: '' }",
  };
  const problems = (/** @type {Record<string, string>} */ change, fields = {}) =>
    packedProblems({
      ...files,
      'package.json': JSON.stringify({ ...manifest, ...fields }),
      ...change,
    });

  test('has nothing wrong with it', () => {
    expect(problems({})).toEqual([]);
  });

  test.each([
    ['a test', { 'dist/a.test.js': '' }, {}, 'dist/a.test.js'],
    ['a source', { 'src/a.ts': '' }, {}, 'src/a.ts'],
    ['a file of a tool', { '.env': '' }, {}, '.env'],
    ['a missing export', {}, { exports: { './x': './dist/x.js' } }, 'dist/x.js'],
    ['a missing import', { 'dist/a.js': "import './gone.css';" }, {}, 'gone.css'],
    ['a missing url of a style', { 'dist/a.css': 'a{b:url(g.png)}' }, {}, 'g.png'],
    ['a missing map', { 'dist/a.js': '//# sourceMappingURL=a.js.map' }, {}, 'a.js.map'],
    ['a local path', { 'dist/a.js': '// /home/somebody/x' }, {}, '/home/'],
    ['the workspace protocol', {}, { dependencies: { x: 'workspace:*' } }, 'workspace:'],
    [
      'another version',
      {},
      { dependencies: { '@katipwork/auth-engine-core': '^0.1.0' } },
      '^0.1.0',
    ],
    ['a relative link', { 'README.md': '[core](../core)' }, {}, '../core'],
  ])('is refused with %s', (_, change, fields, said) => {
    expect(problems(change, fields).join('\n')).toContain(said);
  });

  test('is refused without a licence or a README', () => {
    const rest = Object.fromEntries(
      Object.entries(files).filter(([path]) => !['LICENSE', 'README.md'].includes(path)),
    );
    expect(packedProblems(rest).join('\n')).toMatch(/LICENSE[^]*README|README[^]*LICENSE/);
  });
});

describe('staging', () => {
  const packed = ['tokens', 'core', 'nextjs'].map((name) => ({
    name: `@katipwork/auth-engine-${name}`,
    version: '0.1.0',
    file: `${name}.tgz`,
  }));

  /** A registry: what is published, and what answers a stage. */
  function registry({
    published = /** @type {Record<string, 'same' | 'other'>} */ ({}),
    answer = /** @type {(file: string) => {status: number, output: string}} */ (
      () => ({ status: 0, output: '' })
    ),
  } = {}) {
    /** @type {string[]} */
    const staged = [];
    return {
      staged,
      published: async (/** @type {{file: string}} */ { file }) => published[file],
      stage: async (/** @type {{file: string}} */ { file }) => {
        staged.push(file);
        return answer(file);
      },
      log: () => {},
    };
  }

  test('stages each in the order of what depends on what', async () => {
    const found = registry();

    await stageAll(packed, found);

    expect(found.staged).toEqual(['tokens.tgz', 'core.tgz', 'nextjs.tgz']);
  });

  test('leaves out what is published as it is here', async () => {
    const found = registry({ published: { 'tokens.tgz': 'same' } });

    await stageAll(packed, found);

    expect(found.staged).toEqual(['core.tgz', 'nextjs.tgz']);
  });

  test('stops where the version is published with other files', async () => {
    const found = registry({ published: { 'core.tgz': 'other' } });

    await expect(stageAll(packed, found)).rejects.toThrow('auth-engine-core@0.1.0');
    expect(found.staged).toEqual(['tokens.tgz', 'nextjs.tgz']);
  });

  test('goes on past a version that is staged already', async () => {
    const found = registry({
      answer: (file) =>
        file === 'tokens.tgz'
          ? { status: 1, output: 'npm error 409 Conflict: version 0.1.0 is already staged' }
          : { status: 0, output: '' },
    });

    await stageAll(packed, found);

    expect(found.staged).toEqual(['tokens.tgz', 'core.tgz', 'nextjs.tgz']);
  });

  test('tries the others after a refusal, and then fails', async () => {
    const found = registry({
      answer: (file) =>
        file === 'tokens.tgz'
          ? { status: 1, output: 'npm error code ENEEDAUTH' }
          : { status: 0, output: '' },
    });

    await expect(stageAll(packed, found)).rejects.toThrow('auth-engine-tokens@0.1.0');
    expect(found.staged).toEqual(['tokens.tgz', 'core.tgz', 'nextjs.tgz']);
  });

  test.each([
    ['npm error Version 0.1.0 is already staged', true],
    [
      'npm error code E409\nnpm error 409 Conflict - POST https://registry.npmjs.org/-/stage/package/x',
      false,
    ],
    [
      'npm error code E409\nnpm error 409 Conflict - POST https://registry.npmjs.org/-/stage/package/x - Failed to save packument',
      false,
    ],
    ['npm error Cannot stage: version 0.1.0 already exists as a staged version', true],
    ['npm error 403 You cannot publish over the previously published versions', false],
    ['npm error 401 Unauthorized - the OIDC token already expired', false],
    ['npm error code E409 Failed to save packument', false],
  ])('reads %s', (output, is) => {
    expect(stagedAlready(output)).toBe(is);
  });
});
