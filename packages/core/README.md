# @katipwork/auth-engine-core

While the version begins with 0, a minor version may change names. An application does not
install this package itself: `@katipwork/auth-engine-nextjs` brings it.

Framework-free logic of the auth-engine sign-in pages. auth-engine keeps the state of a sign-in in
a Browser Flow; a library of any framework reads the flow on its server, draws a plain HTML form
and lets the browser post it to auth-engine. This package holds what such a library needs beside
the drawing. It depends on no framework and not on the DOM.

| Export                                                      | Holds                                                                                                     |
| ----------------------------------------------------------- | --------------------------------------------------------------------------------------------------------- |
| `createClient`                                              | the calls of a server: Session, options, flow, consent, sign-out; errors carry the code and `Retry-After` |
| `beginSignInUrl`, `beginSignUpUrl`, `beginRecoveryUrl`      | the addresses that begin a flow                                                                           |
| `browserFlowCookies`, `flowCookieName`, `sessionCookieName` | the cookies that reading a flow needs, out of a `Cookie` header                                           |
| `isFlowId`, `isTenantId`                                    | whether a value has the shape of one                                                                      |
| `flowWayOf`, `flowWays`                                     | which form a flow is drawn with, and the ways it can be drawn with                                        |
| `codeFlowError`, `secondStepFlowError`                      | what was wrong at a step of a sign-in                                                                     |
| `signUpWayOf`, `signUpErrorOf`, `signUpFlowError`           | the same for signing up                                                                                   |
| `recoveryFlowErrorMessage`, `errorPageMessage`              | the same for a password reset or invitation, and for the error page                                       |
| `isPersonsError`                                            | tells what the person can put right from what the developer has to                                        |
| `providersOf`, `providerLabel`, `orderProviders`            | the providers a flow offers, their names and their order                                                  |
| `asProviderSaid`                                            | tells an account a provider refused from a wrong password, where it can                                   |
| `isGuarded`, `withoutGuarded`                               | the ways that Turnstile guards                                                                            |
| `isLogoutChallenge`, `signOutModeOf`, `isSignOutSetting`    | signing out of another application                                                                        |
| `languageOfUiLocales`                                       | the language an application asked for                                                                     |
| `isConsentChallenge`, `addressesOf`                         | the consent page                                                                                          |
| `checkNewPassword`, `isPasswordRefusal`                     | what can be said of a new password before it is sent                                                      |
| `readCode`, `readRecoveryCode`                              | a code from what was typed or pasted                                                                      |
| `toPhoneNumber`, `isPhoneCountry`, `loadNumbering`          | a phone number as auth-engine takes it                                                                    |
| `accountViewOf`, `accountRowsOf`, `accountErrorOf`          | what the account page of a settings flow draws, and what was wrong at one of its steps                    |
| `accountSections`, `sectionOfWay`, `sectionOfNotice`        | its sections, and which of them each way and each thing done belongs to                                   |
| `addableKinds`                                              | the kinds of Identifier that a person can add                                                             |
| `deviceOf`, `dateOf`, `lastUsedOf`, `accessOf`              | a Session and a Consent in words                                                                          |
| `signInError`                                               | whether auth-engine could not be reached                                                                  |

The words of the pages, in English (`en`) and Thai (`th`), are `messages` and the tables whose
names end in `Messages`.

The client takes a `fetch` of the caller, so that it runs wherever its caller does.

It has one dependency, [`libphonenumber-js`](https://www.npmjs.com/package/libphonenumber-js),
for the numbering rules of phone numbers. `toPhoneNumber` imports it only when a country is given,
so a bundler puts it in a script of its own.

## The part of the API it uses

`openapi/auth-engine.json` holds the operations of auth-engine's OpenAPI document that the
library calls, without descriptions, and names the release of auth-engine it came from. The types
in `src/api.ts` are written from it. To move to another release, or to add an operation, edit the
list in the script and give it the document:

```sh
node scripts/vendor-openapi.js <path to openapi.yaml> <release>
pnpm nx test @katipwork/auth-engine-core -u
```

The browser tests run against the image of the release that is named there, and CI runs them against
each release that its matrix names.

See [the repository](https://github.com/katipwork/auth-engine-ui). Licence: Apache-2.0.
