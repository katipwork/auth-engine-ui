---
'@katipwork/auth-engine-tokens': minor
'@katipwork/auth-engine-core': minor
'@katipwork/auth-engine-nextjs': minor
---

The sign-up page draws the fields of the Tenant's Traits Schema: a text, a number, a date chosen in the browser's own picker, a tick box or a choice. A flow that asks at sign-in for required Traits is a page of its own, "A little more about you". `createAuthEngine` takes `traits`, your words for the fields, the lines under them and their choices. This needs auth-engine 0.6.0 or newer; with an older one the pages are as before. Set the Tenant's `required_traits_at_sign_in` only once your pages run this version. Working without JavaScript is no longer tested or promised.
