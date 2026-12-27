// Writes what CHANGELOG.md says of a version: `node release-notes.js 0.1.0`.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { root } from './files.js';
import { releaseNotes } from './release.js';

process.stdout.write(
  releaseNotes(readFileSync(join(root, 'CHANGELOG.md'), 'utf8'), process.argv[2] ?? ''),
);
