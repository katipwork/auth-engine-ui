---
'@katipwork/auth-engine-tokens': minor
'@katipwork/auth-engine-core': minor
'@katipwork/auth-engine-nextjs': minor
---

The pages follow auth-engine 0.10.0, and work with that release and newer ones only. A Recovery
Code no longer signs in by itself: the person then chooses whether to set up a new authenticator
app, keep the one they have, or, where the Tenant's policy is `off`, stop using one. Codes have
fifteen characters, and those of ten go on working.

At the upgrade, which auth-engine and the library go through together:

- `<ForgotPassword />` is now `<Recovery />`, and `auth.passwordResetUrl()` is `auth.recoveryUrl()`.
- The Tenant's setting `browser_password_reset_url` is now `browser_recovery_url`.
- In `@katipwork/auth-engine-core`, `beginPasswordResetUrl` is now `beginRecoveryUrl` and
  `resetFlowErrorMessage` is now `recoveryFlowErrorMessage`.
