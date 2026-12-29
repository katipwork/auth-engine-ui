---
'@katipwork/auth-engine-tokens': minor
'@katipwork/auth-engine-core': minor
'@katipwork/auth-engine-nextjs': minor
---

`<Settings />` is the page on which a signed-in person changes their own Traits, for the Tenant’s `browser_settings_url`, and `auth.settingsUrl()` is the address of a link to it. It draws the fields of the sign-up with what the person has, a boolean as a choice of yes and no, and the verified email address and phone number above them. This page needs auth-engine 0.7.0 or newer; the other pages work as before from 0.5.0 on.

`<FlowError />` no longer tells somebody who is signed in that they are not. They read that the page has expired and is to be opened again from where they came, with a link to go on. It asks auth-engine whether they are signed in; somebody who is not sees what they saw before. `errorPageMessage` of `core` takes `{ signedIn: true }` for these words.
