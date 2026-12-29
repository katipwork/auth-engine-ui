---
'@katipwork/auth-engine-tokens': minor
'@katipwork/auth-engine-core': minor
'@katipwork/auth-engine-nextjs': minor
---

`<Settings />` is the page on which a signed-in person changes their own Traits, for the Tenant’s `browser_settings_url`, and `auth.settingsUrl()` is the address of a link to it. It draws the fields of the sign-up with what the person has, a boolean as a choice of yes and no, and the verified email address and phone number above them. This page needs auth-engine 0.7.0 or newer; the other pages work as before from 0.5.0 on.
