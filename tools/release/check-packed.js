// Packs the three packages as a release publishes them, and holds the packed files to what a
// release is held to. Build them first, as the Nx target does. The tarballs stay in the folder
// that is given, or in `tools/release/dist`; they are what gets published.
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { filesOf, packedIn, root } from './files.js';
import { packages, packedProblems } from './release.js';

const out = resolve(process.argv[2] ?? join(root, 'tools/release/dist'));
rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });

/** @param {string} command @param {string[]} args @param {string} cwd */
const run = (command, args, cwd = root) => execFileSync(command, args, { cwd, stdio: 'inherit' });

for (const name of packages) {
  run('pnpm', ['pack', '--pack-destination', out], join(root, 'packages', name));
}
const packed = packedIn(out);

let failed = false;
for (const { name, short, file } of packed) {
  const files = filesOf(file);
  const problems = packedProblems(files);
  // What the stylesheet and the pages cannot do without, and no import may name.
  const needed = { tokens: ['tokens.css'], core: [], nextjs: ['dist/google-g.png'] }[short] ?? [];
  problems.push(...needed.filter((path) => !(path in files)).map((path) => `${path} is missing.`));
  console.log(`${name}: ${Object.keys(files).length} files`);
  for (const problem of problems) console.error(`  ${problem}`);
  failed ||= problems.length > 0;

  run('pnpm', ['exec', 'publint', file, '--strict'], join(root, 'tools/release'));
  run(
    'pnpm',
    [
      ...['exec', 'attw', file, '--profile', 'esm-only', '--no-emoji'],
      // A stylesheet has no types, and no program imports it for one.
      ...(short === 'tokens' ? ['--exclude-entrypoints', 'tokens.css'] : []),
    ],
    join(root, 'tools/release'),
  );
}
if (failed) process.exit(1);

// With npm, in an application that knows nothing of this repository: no pnpm and no workspace.
const app = mkdtempSync(join(tmpdir(), 'ae-install-'));
try {
  writeFileSync(join(app, 'package.json'), '{ "private": true, "type": "module" }\n');
  run(
    'npm',
    [
      ...['install', '--no-audit', '--no-fund', '--ignore-scripts'],
      // A cache of its own, so that nothing of a version that is not published is kept.
      ...['--cache', join(app, '.npm-cache')],
      ...packed.map(({ file }) => file),
    ],
    app,
  );
  const script = `
    for (const name of ${JSON.stringify([
      '@katipwork/auth-engine-tokens',
      '@katipwork/auth-engine-core',
      '@katipwork/auth-engine-nextjs/server',
    ])}) {
      const found = await import(name);
      if (Object.keys(found).length === 0) throw new Error(name + ' exports nothing.');
    }
    // The components import stylesheets, which only a bundler reads.
    for (const name of ['@katipwork/auth-engine-nextjs', '@katipwork/auth-engine-tokens/tokens.css']) {
      import.meta.resolve(name);
    }
  `;
  // As a server of Next.js loads them: `server-only` refuses anything else.
  run('node', ['--conditions=react-server', '--input-type=module', '-e', script], app);
  console.log('They install with npm and load.');
} finally {
  rmSync(app, { recursive: true, force: true });
}
