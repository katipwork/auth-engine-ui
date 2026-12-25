# auth-engine-ui

Ready-made sign-in pages for auth-engine, a headless authentication service: an application
installs a package, configures it, places a component on a page and has a working sign-in.
Next.js comes first. Other frameworks, such as Angular, are meant to follow on the same design
tokens and the same flow logic.

**Not ready for use.** There are [design tokens](packages/tokens) and no sign-in page yet, and
nothing is published to npm. Progress is in the
[issues](https://github.com/katipwork/auth-engine-ui/issues).

## Packages

| Package                                            | Holds or will hold                                 | May import       |
| -------------------------------------------------- | -------------------------------------------------- | ---------------- |
| [`@katipwork/auth-engine-tokens`](packages/tokens) | Design tokens                                      | no framework     |
| [`@katipwork/auth-engine-core`](packages/core)     | API client, sign-in flow, messages                 | no framework     |
| [`@katipwork/auth-engine-nextjs`](packages/nextjs) | React components, forwarding route, server helpers | `core`, `tokens` |

No package imports from `nextjs`. The lint enforces these borders.

[`apps/example`](apps/example) is a Next.js application that uses the packages, and
[`e2e`](e2e) holds the browser tests that run against it.

## Supported versions

**Next.js 16, App Router only.** The Pages Router is not supported. Next.js 16 is the Active LTS
major. Next.js 15 is not supported: its security releases end on 31 January 2027
([support policy](https://nextjs.org/support-policy)), before this library is likely to have a
release worth installing. React 19.2 or newer in the 19 line.

The packages are native ES modules that declare their entry points in `exports`. A TypeScript
application needs `moduleResolution` set to `bundler` (what `create-next-app` writes), `node16`
or `nodenext`.

**Node.js.** The repository needs 22.13 or newer, and CI runs on 22, 24 and 26.

## Working on the repository

You need Node.js (see above) and [pnpm](https://pnpm.io) 11. The exact pnpm version is in
`package.json`.

```sh
pnpm install --frozen-lockfile
pnpm lint
pnpm typecheck
pnpm test
pnpm build
pnpm format:check
```

The browser tests need Chromium once, then run against a production build of the example:

```sh
pnpm --filter @katipwork/e2e exec playwright install chromium
pnpm e2e
```

On a Linux machine that lacks the libraries Chromium needs, add `--with-deps` to the first command.

To see the example application, run `pnpm build`, then
`pnpm --filter @katipwork/example dev`.

Nx Cloud and the analytics of Nx are off in `nx.json`, and the scripts turn off the telemetry of
Next.js.

## Licence

[Apache-2.0](LICENSE).
