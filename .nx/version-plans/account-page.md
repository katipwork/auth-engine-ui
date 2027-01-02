---
'@katipwork/auth-engine-tokens': minor
'@katipwork/auth-engine-core': minor
'@katipwork/auth-engine-nextjs': minor
---

`<Settings />` is now the account page: a menu of everything a signed-in person changes, which is their Traits, email addresses and phone numbers, password, authenticator app and recovery codes, linked accounts, devices signed in and the applications they allowed. It asks them to confirm that it is them where a change needs it. At a sign-in and a sign-up, the form that was tried stays after a refusal, and “Back to sign in” goes back to the way that was left.

At the upgrade an application upgrades auth-engine to 0.11.0, with which alone this release works. Its settings page needs no change of code; a link written as “Your details” can say “Account settings”. With providers and a `form-action` policy, the policy has to allow their pages from this page too. The new option `timeZone` of `createAuthEngine` names the zone that dates are written in. The email address and phone number no longer stand above the Traits, and with that list went the word `phone` of `settingsMessages` and the CSS class `ae-account`. An application that reads `settingsMessages` itself takes `notAvailable` from `accountMessages`.
