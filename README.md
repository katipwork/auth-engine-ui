# auth-engine-ui

Ready-made sign-in pages for auth-engine, a headless authentication service: an application
installs a package, configures it, places a component on a page and has a working sign-in.
Next.js comes first. Other frameworks, such as Angular, are meant to follow on the same design
tokens and the same flow logic.

**Not ready for use.** A person can sign up on Next.js with an email address or a phone number, sign
in with a password, with a code by email or SMS, or with the link in the email, replace a forgotten
password, accept an invitation, and go on to a Second Factor, an Enrolment or a missing email
address or phone number where the account needs one; the other ways in are not built, and nothing is
published to npm. The first pages that go through auth-engine's Browser Flows (signing up, signing in
with a password, a code, the link in the email or a provider, a forgotten password, an invitation,
and signing out of another application) are in `@katipwork/auth-engine-nextjs/flows`; they
will replace the forwarding route. Progress is in the
[issues](https://github.com/katipwork/auth-engine-ui/issues).

The whole setup, of auth-engine, of the proxy and of the application, is in the
[README of the Next.js package](packages/nextjs#readme). **The lowest version of auth-engine that
is supported is 0.5.0.**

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
with `AUTH_ENGINE_URL` and `AUTH_ENGINE_PUBLISHABLE_KEY` (and, if you like, `EXAMPLE_DEFAULT_COUNTRY`,
such as `TH`, and `EXAMPLE_TURNSTILE_SITE_KEY`) set to an auth-engine set up as the
[Next.js package](packages/nextjs#readme) describes. With `AUTH_ENGINE_DEV_PROXY` set to the same
address, `dev` also answers `/v1/`, so that the links of the emails open
([in development](packages/nextjs#on-localhost-in-development)).

Nx Cloud and the analytics of Nx are off in `nx.json`, and the scripts turn off the telemetry of
Next.js.

## Licence

[Apache-2.0](LICENSE).
