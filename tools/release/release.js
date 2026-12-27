// What a release is held to, apart from reading files and calling npm.
import { posix } from 'node:path';

/** The packages, each after those that it depends on. */
export const packages = ['tokens', 'core', 'nextjs'];

/**
 * @param {string} tag
 * @param {Record<string, string>} versions The version of each package.
 * @returns {string | undefined} What is wrong.
 */
export function tagProblem(tag, versions) {
  const other = Object.entries(versions).filter(([, version]) => `v${version}` !== tag);
  if (other.length === 0) return undefined;
  const found = other.map(([name, version]) => `${name} is ${version}`).join(', ');
  return `The tag is ${tag}, and ${found}. A release is tagged \`v\` and the version of all three.`;
}

/**
 * @param {string} changelog
 * @param {string} version
 */
export function releaseNotes(changelog, version) {
  // Nx Release writes `##`, and `#` for a major version.
  const sections = changelog.split(/^##? /m).slice(1);
  const section = sections.find((text) => text.split(/[\s]/)[0] === version);
  const notes = section?.slice(section.indexOf('\n') + 1).trim();
  if (!notes) throw new Error(`CHANGELOG.md says nothing of ${version}.`);
  return `${notes}\n`;
}

/**
 * @param {{ status: string, conclusion: string | null }[]} runs The runs of CI on one commit.
 * @returns {'passed' | 'waiting' | 'failed'}
 */
export function ciState(runs) {
  if (runs.some((run) => run.conclusion === 'success')) return 'passed';
  if (runs.length === 0 || runs.some((run) => run.status !== 'completed')) return 'waiting';
  return 'failed';
}

// What a package holds beside its package.json: nothing else is meant for others.
const meant = /^(package\.json|README\.md|LICENSE|tokens\.css|dist\/.+\.(js|d\.ts|css|png))$/;
// A path of somebody's machine, or of a runner.
const localPath = /(\/home\/|\/Users\/|\/runner\/work\/|\b[A-Z]:\\Users\\)/;

/** @param {unknown} exported @returns {string[]} */
const targets = (exported) =>
  typeof exported === 'string'
    ? [exported]
    : Object.values(/** @type {object} */ (exported)).flatMap(targets);

/**
 * The files that a file of the package refers to, by a relative address.
 * @param {string} path
 * @param {string} text
 */
function referencesIn(path, text) {
  const found = [];
  const patterns = path.endsWith('.css')
    ? [/(?:url\(|@import\s+)\s*['"]?([^'")\s;]+)/g]
    : [
        /(?:\bfrom|\bimport)\s*\(?\s*['"](\.\.?\/[^'"]+)['"]/g,
        /new URL\(\s*['"](\.\.?\/[^'"]+)['"]\s*,\s*import\.meta\.url/g,
      ];
  for (const pattern of [...patterns, /[#@] sourceMappingURL=([^\s*]+)/g]) {
    for (const [, address] of text.matchAll(pattern)) {
      if (!address || /^([a-z]+:|#|\/)/i.test(address)) continue;
      found.push(address);
    }
  }
  return found;
}

/**
 * @param {Record<string, string>} files Each file of a packed package and what it holds.
 * @returns {string[]} What is wrong with it.
 */
export function packedProblems(files) {
  const problems = [];
  const manifest = JSON.parse(files['package.json'] ?? '{}');
  for (const needed of ['package.json', 'README.md', 'LICENSE']) {
    if (!(needed in files)) problems.push(`${needed} is missing.`);
  }
  if (!manifest.license) problems.push('package.json names no licence.');
  for (const target of targets(manifest.exports ?? {})) {
    if (!(posix.normalize(target) in files)) problems.push(`exports: ${target} is missing.`);
  }
  for (const field of ['dependencies', 'peerDependencies', 'optionalDependencies']) {
    for (const [name, range] of Object.entries(manifest[field] ?? {})) {
      if (/^(workspace|file|link|portal|catalog):|^[./]/.test(String(range))) {
        problems.push(`${field}: ${name} is ${range}, which only this repository can read.`);
      } else if (name.startsWith('@katipwork/auth-engine-') && range !== manifest.version) {
        problems.push(`${field}: ${name} is ${range}, and not exactly ${manifest.version}.`);
      }
    }
  }
  for (const [path, text] of Object.entries(files)) {
    if (!meant.test(path) || /\.test\.|(^|\/)__/.test(path)) {
      problems.push(`${path} is not meant for others.`);
    }
    const local = localPath.exec(text);
    if (local && !path.endsWith('.png')) problems.push(`${path} holds a local path: ${local[0]}`);
    if (path === 'README.md') {
      // npm shows a README away from the repository, where a relative address leads nowhere.
      for (const [, address] of text.matchAll(/\]\((?!https?:|#|mailto:)([^)]+)\)/g)) {
        problems.push(`${path} links to ${address}, which is relative.`);
      }
    }
    if (!/\.(js|d\.ts|css)$/.test(path)) continue;
    for (const address of referencesIn(path, text)) {
      const target = posix.join(posix.dirname(path), address);
      // A declaration names a module by the file that runs.
      const found = path.endsWith('.d.ts') ? target.replace(/\.js$/, '.d.ts') : target;
      if (!(found in files)) problems.push(`${path} asks for ${address}, which is missing.`);
    }
  }
  return problems;
}

/**
 * Whether npm refused because the version waits to be approved. The words are not documented, so
 * only words that say it count: a conflict alone may be anything, and is a failure. The addresses
 * that npm prints have `stage` in them, and say nothing.
 * @param {string} output
 */
export const stagedAlready = (output) =>
  /already (been )?staged|already exists as a staged|staged version already exists/i.test(
    output.replace(/https?:\/\/\S+/g, ''),
  );

/**
 * Stages each that is not on the registry. One that fails does not keep the others from being
 * tried: what is staged is approved by hand, in the order of what depends on what.
 * @typedef {{ name: string, version: string, file: string }} Packed
 * @param {Packed[]} packed In the order in which they are staged.
 * @param {{
 *   published: (one: Packed) => Promise<'same' | 'other' | undefined>,
 *   stage: (one: Packed) => Promise<{ status: number, output: string }>,
 *   log: (message: string) => void,
 * }} registry
 */
export async function stageAll(packed, { published, stage, log }) {
  const failed = [];
  for (const one of packed) {
    const spec = `${one.name}@${one.version}`;
    const found = await published(one);
    if (found === 'other') {
      failed.push(`${spec} is published already, and holds other files than these.`);
    } else if (found === 'same') {
      log(`${spec} is published already, as it is here.`);
    } else {
      const { status, output } = await stage(one);
      if (status === 0) log(`${spec} is staged, and waits to be approved.`);
      else if (stagedAlready(output)) {
        log(`${spec} is staged already. Before it is approved, see what it holds.`);
      } else failed.push(`npm did not stage ${spec}:\n${output}`);
    }
  }
  if (failed.length > 0) throw new Error(failed.join('\n'));
}
