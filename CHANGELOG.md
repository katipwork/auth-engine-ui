## 0.4.0 (2027-01-01)

### 🚀 Features

- The pages follow auth-engine 0.10.0, in which a Recovery Code recovers an account and no longer signs in by itself.

  - After a right code the person chooses: set up a new authenticator app, keep the one they have, or, where the Tenant’s policy is `off`, stop using one.
  - Codes have fifteen characters, and those of ten go on working.
  - This release works with auth-engine 0.10.0 and newer only. Upgrade auth-engine and the library together.

- The names follow the flow of a forgotten password, which auth-engine now names `recovery`. No old name is kept.

  - `<ForgotPassword />` is now `<Recovery />`, and `auth.passwordResetUrl()` is `auth.recoveryUrl()`.
  - The Tenant’s setting `browser_password_reset_url` is now `browser_recovery_url`.
  - In `@katipwork/auth-engine-core`, `beginPasswordResetUrl` is now `beginRecoveryUrl` and `resetFlowErrorMessage` is now `recoveryFlowErrorMessage`.

## 0.3.0 (2026-12-29)

### 🚀 Features

- `<Settings />` is the page on which a signed-in person changes their own Traits.

  - It is for the Tenant’s `browser_settings_url`, and `auth.settingsUrl()` is the address of a link to it.
  - It draws the fields of the sign-up with what the person has, a boolean as a choice of yes and no.
  - The verified email address and phone number stand above them.
  - This page needs auth-engine 0.7.0 or newer; the other pages work as before from 0.5.0 on.

- `<FlowError />` no longer tells somebody who is signed in that they are not.

  - They read that the page has expired and is to be opened again from where they came, with a link to go on.
  - It asks auth-engine whether they are signed in; somebody who is not sees what they saw before.
  - `errorPageMessage` of `core` takes `{ signedIn: true }` for these words.

## 0.2.0 (2026-12-27)

### 🚀 Features

- The pages draw the fields of a Tenant's own Traits Schema.

  - Sign up asks for them: a text, a number, a date, a tick box or a choice.
  - A sign-in that lacks a required one has a page of its own, "A little more about you".
  - `createAuthEngine` takes `traits`: your `label`, `description` and `choices` for them.
  - A date is chosen in the browser's own date picker.
  - Needs auth-engine 0.6.0 or newer for this; the library still works with 0.5.0.
  - Set `required_traits_at_sign_in` only once your pages run 0.2.0.
  - Working without JavaScript is no longer tested or promised.

## 0.1.0 (2026-12-27)

### 🚀 Features

- The first release: sign-in pages for auth-engine in a Next.js 16 application with the App Router.

  - Sign up and sign in, with a password, a code, the link in an email or a provider such as Google.
  - A second step, a forgotten password and an invitation.
  - Consent for another application, and signing out from one.
  - Plain forms that work with JavaScript off, in English and Thai, themed by design tokens.
  - Needs auth-engine 0.5.0 or newer; sending on a second tab needs 0.5.1.