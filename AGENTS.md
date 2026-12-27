# Working in this repository

An Nx workspace with pnpm. This repository is **public**, and the auth-engine service it talks to
is private: commit none of its code or documents here.

## Commands

| Task              | All projects                                        | One project                                     |
| ----------------- | --------------------------------------------------- | ----------------------------------------------- |
| Install           | `pnpm install`                                      |                                                 |
| Lint              | `pnpm lint`                                         | `pnpm nx lint @katipwork/auth-engine-core`      |
| Type check        | `pnpm typecheck`                                    | `pnpm nx typecheck @katipwork/auth-engine-core` |
| Unit tests        | `pnpm test`                                         | `pnpm nx test @katipwork/auth-engine-core`      |
| Build             | `pnpm build`                                        | `pnpm nx build @katipwork/auth-engine-nextjs`   |
| Browser tests     | `pnpm e2e`                                          |                                                 |
| Packed files      | `pnpm nx run @katipwork/release-tools:check-packed` |                                                 |
| Format            | `pnpm format`, `pnpm format:check`                  |                                                 |
| Only what changed | `pnpm nx affected -t lint typecheck test build`     |                                                 |

The browser tests need `pnpm --filter @katipwork/e2e exec playwright install chromium` once,
Docker, `docker login ghcr.io` for the image of auth-engine, and OpenSSL 3 (`openssl`).

Run tasks through Nx, not inside a package folder, so that the packages a project reads are built
first.

## Rules

- `core` and `tokens` import no framework, and no package imports from `nextjs`. Each project has a
  `type:` tag in its `package.json`; the constraints are in `eslint.config.mjs`.
- TypeScript is strict. Relative imports in the packages end in `.js`, because they are built with
  `tsc` to native ES modules.
- Nothing is published to npm, and nothing is described as ready for use.
- Third-party GitHub Actions are pinned to a commit, and workflows get the least permissions.
- English in code, documents and commits.
