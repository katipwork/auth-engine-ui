# @katipwork/auth-engine-core

**Not ready for use.** This package is not published, and every name below may still change.

Framework-free logic of the auth-engine sign-in pages: what a component of any framework needs
to sign a person in. It depends on no framework and not on the DOM.

| Export                   | Holds                                                                      |
| ------------------------ | -------------------------------------------------------------------------- |
| `createClient`           | the User API calls the pages make; errors carry the code and `Retry-After` |
| `createSignInFlow`       | the sign-in as a state machine: password, code by email or SMS, and link   |
| `createSignUpFlow`       | registration and verification: password or none, phone, code and link      |
| `createSecondStepFlow`   | what follows a Pending Sign-in: Second Factor, Enrolment, Identifier       |
| `createResetRequestFlow` | asking for the link of a password reset                                    |
| `createNewPasswordFlow`  | choosing a password with the token of a reset or an invitation             |
| `passwordResetMessages`  | the words of those two                                                     |
| `resetTokenOf`           | the token of such a link in a query; `withoutResetToken` removes it        |
| `browserFlowCookies`     | the cookies that reading a Browser Flow needs, out of a `Cookie` header    |
| `beginSignInUrl`         | the address that begins a sign-in through a Browser Flow                   |
| `beginPasswordResetUrl`  | the address that begins a password reset through a Browser Flow            |
| `resetFlowErrorMessage`  | what was wrong at a step of a reset or invitation flow                     |
| `browserFlowMessages`    | the words that pages of Browser Flows add                                  |
| `flowWayOf`, `flowWays`  | which form a flow is drawn with, and the ways it can be drawn with         |
| `codeFlowError`          | what was wrong at a step of a code or a link; `flowCodeMessages` its words |
| `providersOf`            | the providers a flow offers; `providerLabel` names each                    |
| `orderProviders`         | puts them in the order that the application names them in                  |
| `flowProviderMessages`   | the words of the buttons and of what came back from a provider             |
| `asProviderSaid`         | tells an account a provider refused from a wrong password, where it can    |
| `messages`               | the words of the pages, in English (`en`) and Thai (`th`)                  |
| `secondStepMessages`     | the words of the second step                                               |
| `signUpMessages`         | the words of signing up                                                    |
| `signUpWays`             | what a Tenant's sign-in options offer a new person                         |
| `checkNewPassword`       | what can be said of a new password before it is sent                       |
| `signInWays`             | which ways in a Tenant's sign-in options offer                             |
| `signInLinkOf`           | the link of a sign-in message in a query; `withoutSignInLink` removes it   |
| `readCode`               | a 6-digit code from what was typed or pasted; `readRecoveryCode` likewise  |
| `toPhoneNumber`          | a phone number as auth-engine takes it; `isPhoneCountry`, `loadNumbering`  |
| `withoutGuarded`         | a flow without the ways that Turnstile guards; `isGuarded` tells one       |
| `flowCaptchaMessages`    | what a page says of Turnstile and of its check, in English and Thai        |

`getBrowserFlow` of the client reads a flow, from a server only. `browserFlowErrorMessage` and
`errorPageMessage` say what was wrong.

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

The browser tests run against the image of the release that is named there.

See [the repository](https://github.com/katipwork/auth-engine-ui). Licence: Apache-2.0.
