// Stages the packed packages on npm, from where a person approves them:
// `node stage.js <folder of tarballs>`. Run again, it goes on where it stopped.
import { spawnSync } from 'node:child_process';
import { resolve } from 'node:path';
import { packedIn, publishedState } from './files.js';
import { stageAll } from './release.js';

await stageAll(packedIn(resolve(process.argv[2] ?? '')), {
  published: async (one) => publishedState(one),
  async stage({ version, file }) {
    // A pre-release is not what `npm install` should give.
    const tag = version.includes('-') ? 'next' : 'latest';
    const { status, stdout, stderr } = spawnSync(
      'npm',
      ['stage', 'publish', file, '--access', 'public', '--provenance', '--tag', tag],
      { encoding: 'utf8' },
    );
    const output = `${stdout}${stderr}`;
    console.log(output);
    return { status: status ?? 1, output };
  },
  log: console.log,
});
