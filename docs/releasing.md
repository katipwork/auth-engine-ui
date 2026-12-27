# Releasing

The three packages have one version and are released together. While it begins with 0, a minor
version may change names. A release is a tag `v<version>`. The workflow
[`release.yml`](../.github/workflows/release.yml) puts the packages on npm's
[staging](https://docs.npmjs.com/staged-publishing) by
[trusted publishing](https://docs.npmjs.com/trusted-publishers), with provenance, and a person
approves them with a second factor. No npm token is stored or read.

## While working

A change that an application can see gets a
[version plan](https://nx.dev/recipes/nx-release/file-based-versioning-version-plans), a file in
`.nx/version-plans/` with what the changelog is to say:

```sh
pnpm nx release plan
```

While the version begins with 0: `minor` for new names or changed ones, `patch` for the rest.

## Making a release

1. On a branch from `main`, write the version and the changelog from the plans. This commits,
   tags and pushes nothing.

   ```sh
   pnpm nx release --skip-publish   # --dry-run first; --first-release where there is no tag yet
   ```

2. Where the lowest auth-engine changes, change the table in [the README](../README.md), and the
   releases that CI runs the browser tests against (`ci.yml`).
3. Commit as `Release <version>`, open a pull request and merge it once CI has passed, so that the
   commit on `main` is the one that was tested.
4. Tag that commit and push the tag:

   ```sh
   git tag v<version> && git push origin v<version>
   ```

The workflow holds the tag to the version of the packages and to a commit of `main` for which CI
passed (it waits for a run that is still going), builds, checks the packed files, stages the
three, and makes the GitHub Release. Where it stopped half way, run it again: what is published or
staged already is left.

## Approving it

The packages are not installable before a person approves each, in the order `tokens`, `core`,
`nextjs`: on npmjs.com under **Staged Packages**, or with npm 11.15 or newer:

```sh
npm stage list
npm stage download <stage-id>   # to see what it holds
npm stage approve <stage-id>    # asks for the second factor
npm stage reject <stage-id>     # instead, to throw it away
```

Then `npm view @katipwork/auth-engine-nextjs version` shows the new version.

## A bad release

A version cannot be replaced. Deprecate it and release a new one:

```sh
for name in tokens core nextjs; do
  npm deprecate @katipwork/auth-engine-$name@<version> "<what is wrong>; use <good version>"
done
```

An empty message takes it back. [Unpublishing](https://docs.npmjs.com/policies/unpublish) is
limited, and a version number can never be used again.

## The first time

npm sets a trusted publisher only for a package that exists. So the first version is published by
the maintainer from their own machine, signed in by themselves, from the tagged commit, and it has
no provenance. `main` and the tag are pushed together after that
(`git push --atomic origin main v<version>`), so that the workflow finds the version published,
stages nothing and makes the GitHub Release. Then, for each package:

```sh
npm trust github @katipwork/auth-engine-<name> --file release.yml \
  --repo katipwork/auth-engine-ui --allow-stage-publish
```

`--allow-stage-publish` alone lets the workflow stage and not publish. npm lets a new trusted
publisher expire where no publish through it succeeds within 2 days
([as it says](https://docs.npmjs.com/trusted-publishers)). Where a release comes later than that,
look first, and where it has expired, remove it and add it again:

```sh
npm trust list @katipwork/auth-engine-<name>
npm trust revoke @katipwork/auth-engine-<name> --id <id>
```
