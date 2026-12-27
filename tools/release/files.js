// Packed packages on disk.
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync, readdirSync, readFileSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { packages } from './release.js';

export const root = fileURLToPath(new URL('../../', import.meta.url));

/** @param {string} name One of `packages`. */
export const manifestOf = (name) =>
  JSON.parse(readFileSync(join(root, 'packages', name, 'package.json'), 'utf8'));

/** The file name that `pnpm pack` gives a package. */
const tarballName = (/** @type {{ name: string, version: string }} */ { name, version }) =>
  `${name.replace('@', '').replace('/', '-')}-${version}.tgz`;

/**
 * The packages of the repository as packed into `directory`, in the order of `packages`.
 * @param {string} directory
 */
export const packedIn = (directory) =>
  packages.map((short) => {
    const { name, version } = manifestOf(short);
    const file = join(directory, tarballName({ name, version }));
    statSync(file);
    return { short, name, version, file };
  });

/**
 * Each file of a tarball and what it holds.
 * @param {string} tarball
 * @returns {Record<string, string>}
 */
export function filesOf(tarball) {
  const directory = mkdtempSync(join(tmpdir(), 'ae-packed-'));
  try {
    execFileSync('tar', ['-xzf', tarball, '-C', directory]);
    const from = join(directory, 'package');
    return Object.fromEntries(
      readdirSync(from, { recursive: true, withFileTypes: true })
        .filter((entry) => !entry.isDirectory())
        .map((entry) => {
          const path = join(entry.parentPath, entry.name);
          return [relative(from, path).split(sep).join('/'), readFileSync(path, 'latin1')];
        }),
    );
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
}

/** Whether two tarballs hold the same files. The archives themselves may differ. */
export function sameFiles(/** @type {string} */ one, /** @type {string} */ other) {
  const [first, second] = [filesOf(one), filesOf(other)];
  const paths = Object.keys(first);
  return (
    paths.length === Object.keys(second).length &&
    paths.every((path) => first[path] === second[path])
  );
}

/**
 * Whether the version of a packed package is on the registry, and holds the same files. Undefined
 * where it is not published.
 * @param {{ name: string, version: string, file: string }} packed
 * @returns {'same' | 'other' | undefined}
 */
export function publishedState({ name, version, file }) {
  const spec = `${name}@${version}`;
  const view = spawnSync('npm', ['view', spec, 'version'], { encoding: 'utf8' });
  // Nothing is said, or E404, of what is not published.
  if (view.status !== 0 && !view.stderr.includes('E404')) throw new Error(view.stderr);
  if (view.status !== 0 || !view.stdout.trim()) return undefined;
  const downloads = mkdtempSync(join(tmpdir(), 'ae-published-'));
  try {
    const [answer] = JSON.parse(
      execFileSync('npm', ['pack', spec, '--json', '--pack-destination', downloads], {
        encoding: 'utf8',
      }),
    );
    return sameFiles(file, join(downloads, answer.filename)) ? 'same' : 'other';
  } finally {
    rmSync(downloads, { recursive: true, force: true });
  }
}
