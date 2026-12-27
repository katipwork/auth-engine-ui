// Waits until CI has passed for a commit that was pushed to `main`, and fails where it did not.
// Reads GITHUB_REPOSITORY and GITHUB_TOKEN: `node wait-for-ci.js <commit>`.
import { ciState } from './release.js';

const commit = process.argv[2];
const { GITHUB_REPOSITORY: repository, GITHUB_TOKEN: token } = process.env;
if (!commit || !repository || !token) throw new Error('No commit, repository or token.');
const address =
  `https://api.github.com/repos/${repository}/actions/workflows/ci.yml/runs` +
  `?head_sha=${commit}&event=push&branch=main`;

const until = Date.now() + 45 * 60_000;
for (;;) {
  const response = await fetch(address, {
    headers: { Authorization: `Bearer ${token}`, Accept: 'application/vnd.github+json' },
  });
  if (!response.ok) throw new Error(`GitHub answered ${response.status}.`);
  const answer = /** @type {{ workflow_runs: Parameters<typeof ciState>[0] }} */ (
    await response.json()
  );
  const state = ciState(answer.workflow_runs);
  if (state === 'passed') break;
  if (state === 'failed') throw new Error(`CI did not pass for ${commit}.`);
  if (Date.now() > until) throw new Error(`No run of CI has passed for ${commit}.`);
  console.log('Waiting for CI.');
  await new Promise((resolve) => setTimeout(resolve, 30_000));
}
console.log(`CI passed for ${commit}.`);
