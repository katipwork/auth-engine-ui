// Holds a tag to the versions in the packages: `node check-tag.js v0.1.0`.
import { manifestOf } from './files.js';
import { packages, tagProblem } from './release.js';

const problem = tagProblem(
  process.argv[2] ?? '',
  Object.fromEntries(packages.map((name) => [name, manifestOf(name).version])),
);
if (problem) {
  console.error(problem);
  process.exit(1);
}
