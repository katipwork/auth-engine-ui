# auth-engine-ui

Ready-made sign-in pages for auth-engine, a headless authentication service: an application
installs a package, configures it, places a component on a page and has a working sign-in.
Next.js comes first. Other frameworks, such as Angular, are meant to follow on the same design
tokens and the same flow logic.

**You need an auth-engine to talk to, and the right to pull its image.** These packages are only its
pages, and the image, `ghcr.io/katipwork/auth-engine`, is private.

```sh
npm install @katipwork/auth-engine-nextjs
```

**While the version begins with 0, names may change** in a minor version. The three packages have
one version and are released together; see the [changelog](CHANGELOG.md). Progress is in the
[issues](https://github.com/katipwork/auth-engine-ui/issues).

**To get a sign-in in a Next.js application, follow the
[README of the Next.js package](packages/nextjs#readme):** it goes from an empty folder to a
working sign-in on `localhost`, and then covers the other pages and going live.

## Packages

| Package                                            | Holds                                       | May import       |
| -------------------------------------------------- | ------------------------------------------- | ---------------- |
| [`@katipwork/auth-engine-tokens`](packages/tokens) | Design tokens                               | no framework     |
| [`@katipwork/auth-engine-core`](packages/core)     | API client, reading Browser Flows, messages | no framework     |
| [`@katipwork/auth-engine-nextjs`](packages/nextjs) | React components, server helpers            | `core`, `tokens` |

No package imports from `nextjs`. The lint enforces these borders.

[`apps/example`](apps/example) is a Next.js application that uses the packages, and
[`e2e`](e2e) holds the browser tests that run against it.

## Supported versions

**auth-engine.** A release of the library supports the lowest version of auth-engine named here
and newer ones, but for 0.5.0, which works with auth-engine 0.11.0 and no other.

| Release of the library | Lowest auth-engine | What needs a newer one                                                                 |
| ---------------------- | ------------------ | -------------------------------------------------------------------------------------- |
| 0.1.0                  | 0.5.0              | 0.5.1: sending on a second tab that another has overtaken                              |
| 0.2.0                  | 0.5.0              | 0.5.1: sending on a second tab that another has overtaken; 0.6.0: the fields of Traits |
| 0.3.0                  | 0.5.0              | the same, and 0.7.0: the page on which a person changes their Traits                   |
| 0.4.0                  | 0.10.0             |                                                                                        |
| 0.5.0                  | 0.11.0 only        |                                                                                        |

0.1.0 to 0.3.0 work with auth-engine before 0.10.0 only. What an application changes at the upgrade
is in the README of the Next.js package, for [0.4.0](packages/nextjs#upgrading-to-040) and for
[0.5.0](packages/nextjs#upgrading-to-050).

**Next.js 16, App Router only.** The Pages Router is not supported. Next.js 16 is the Active LTS
major. Next.js 15 is not supported: its security releases end on 31 January 2027
([support policy](https://nextjs.org/support-policy)). React 19.2 or newer in the 19 line.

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

The browser tests run against a production build of the example and a real auth-engine. They need
Docker, the right to pull `ghcr.io/katipwork/auth-engine` (which is private, so `docker login
ghcr.io` first), OpenSSL 3 (`openssl`), and Chromium once:

```sh
pnpm --filter @katipwork/e2e exec playwright install chromium
pnpm e2e
```

One of them runs the example with `next dev`, so stop a `dev` of your own first.
They start PostgreSQL and auth-engine in containers, on free ports, and remove them again. On a Linux machine that lacks the libraries Chromium
needs, add `--with-deps` to the first command. CI runs them on Node.js 24, and skips them for a
pull request from a fork, which cannot pull the image.

To see the example application, run `pnpm build`, then `pnpm --filter @katipwork/example dev`
with `AUTH_ENGINE_URL`, `AUTH_ENGINE_TENANT_ID` and `AUTH_ENGINE_PUBLISHABLE_KEY` (and, if you like, `EXAMPLE_DEFAULT_COUNTRY`,
such as `TH`, and `EXAMPLE_TURNSTILE_SITE_KEY`) set to an auth-engine set up as the
[Next.js package](packages/nextjs#readme) describes. With `AUTH_ENGINE_DEV_PROXY` set to the same
address, `dev` also answers `/v1/`, so that the links of the emails open
([as here](packages/nextjs#5-add-the-files)).

CI also packs the three packages as a release would and holds the packed files to what is
published (`pnpm nx run @katipwork/release-tools:check-packed`). How a release is made and approved
is in [docs/releasing.md](docs/releasing.md).

Nx Cloud and the analytics of Nx are off in `nx.json`, and the scripts turn off the telemetry of
Next.js.

## Licence

[Apache-2.0](LICENSE).
