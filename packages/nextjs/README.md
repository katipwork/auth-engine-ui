# @katipwork/auth-engine-nextjs

**Not ready for use.** This package is not published, and every name below may still change.

auth-engine sign-in pages for the Next.js App Router. So far a person can sign up with an email
address or a phone number, sign in with an email address and a password, with a code sent by email
or SMS, or with the link in the email, replace a forgotten password, and accept an invitation; a
server component knows who they are, and they can be signed out. An account with a Second Factor
is asked for it, and one that has to add one does so on the same page, as does an account that
lacks an email address or phone number that the Tenant requires.

It needs **auth-engine 0.5.0 or newer**, Next.js 16 and React 19.2 or newer.

## Browser Flows: the way that replaces the one below

**This is the way the library is going.** The forwarding route and the pages that need it, which
the rest of this document describes, will be removed once Browser Flows have all of them. So far
`/flows` has: **signing up**, **signing in** (with an email address and a password, with a code
sent by email or SMS, with the link in that email, or with Google, GitHub or another provider),
with **the second step** that either can go on to, **a forgotten password**, **an invitation**, and **signing in for and out of another
application**, with its consent page. All can be used in one application, each on pages of its own.

auth-engine keeps the state of a sign-in. Your page's server reads it and draws a plain HTML form,
and the browser posts that form straight to auth-engine. It works with JavaScript off; a script
only helps: it shows the password, says what is missing, holds back a second press, reads a phone
number and counts down to the next code. No forwarding route is needed. It needs **auth-engine
0.5.0 or newer**.

### The application

```ts
// auth.ts
import { createAuthEngine } from '@katipwork/auth-engine-nextjs/server';

export const auth = createAuthEngine({
  url: process.env.AUTH_ENGINE_URL, // as your server reaches auth-engine
  publishableKey: process.env.AUTH_ENGINE_PUBLISHABLE_KEY,
  tenantId: process.env.AUTH_ENGINE_TENANT_ID, // tnt_…
  afterSignIn: '/account', // of the pages below; a flow does not use it
});
```

```tsx
// app/login/page.tsx: the Tenant's browser_sign_in_url
import { SignIn, type SearchParams } from '@katipwork/auth-engine-nextjs/flows';
import { auth } from '@/auth';

export default function Page({ searchParams }: { searchParams: SearchParams }) {
  return <SignIn auth={auth} searchParams={searchParams} />;
}
```

```tsx
// app/auth-error/page.tsx: the Tenant's browser_error_url
import { FlowError, type SearchParams } from '@katipwork/auth-engine-nextjs/flows';
import { auth } from '@/auth';

export default function Page({ searchParams }: { searchParams: SearchParams }) {
  return <FlowError auth={auth} searchParams={searchParams} />;
}
```

All of the components of `/flows` take `layout` as the other components do; see "The look". Without
`?flow=`, `<SignIn />` sends the browser to begin a flow.

**A "Sign in" button** of your own links to `auth.signInUrl()`. Use a plain `<a>`, not
`next/link`: a link that is fetched ahead begins flows, and auth-engine limits how many a client
address may begin.

```tsx
<a href={auth.signInUrl({ returnTo: 'https://app.example.com/cart', language: 'th' })}>Sign in</a>
```

**Where the person goes** once signed in is `returnTo`, which has to be one of the Tenant's
`allowed_urls`, in full, and otherwise its `browser_default_return_url`. A `<SignIn />` page that
is opened by itself has no `returnTo`, and `afterSignIn` has no part in a flow.

**The language** of the page is that of the flow: `language` of the link that began it, or
`language` of the configuration, or the Tenant's default.

`auth.getSession()` and `auth.signOut()` are the same as below. They send the Session token to
auth-engine themselves, so your Next.js server does not have to be one of its trusted proxies.

### Set up the Tenant

Browser Flows need cookie mode. All the pages have one origin. Do not name the sign-in page as
`browser_default_return_url`: somebody who is signed in would be sent round and round.

```sh
curl -X PATCH "$AUTH_ENGINE_URL/v1/admin/tenant/configuration" \
  -H "X-Auth-Engine-Key: $SECRET_KEY" -H 'Content-Type: application/json' \
  -d '{"browser_flows": "enabled", "session_cookie": "enabled",
       "browser_sign_in_url": "https://app.example.com/login",
       "browser_default_return_url": "https://app.example.com/account",
       "browser_error_url": "https://app.example.com/auth-error"}'
```

### Signing up

```tsx
// app/signup/page.tsx: the Tenant's browser_sign_up_url
import { SignUp, type SearchParams } from '@katipwork/auth-engine-nextjs/flows';
import { auth } from '@/auth';

export default function Page({ searchParams }: { searchParams: SearchParams }) {
  return <SignUp auth={auth} searchParams={searchParams} />;
}
```

| The Tenant sets                                  | What it does                                                        |
| ------------------------------------------------ | ------------------------------------------------------------------- |
| `browser_sign_up_url`, on the origin of the rest | the page; without it auth-engine answers `not_found` to a beginning |
| `sign_up: "open"`, which it is unless set        | else the page says that sign-up is closed, and has no form          |
| `identifier_kinds` with `email`                  | an email address with a password, which is the first form           |
| also `email_code_sign_in: "enabled"`             | an email address without one                                        |
| `identifier_kinds` with `phone`                  | a phone number, with no password                                    |

`<SignIn />` draws "No account yet? Sign up" where its flow gives `sign_up_url`, and `<SignUp />`
"Already have an account? Sign in". Both keep where the person was going. A link of your own uses
`auth.signUpUrl()`, which takes what `auth.signInUrl()` takes.

- **A Sender** is needed as for codes: the address or number is proved before the person is signed
  in. Then comes the second step, where there is one.
- **`verification_link_url` is not needed**: the link in the email of a flow goes to auth-engine,
  which sends the browser on to `browser_sign_up_url`.
- **Traits are not collected.** A Traits Schema that requires one refuses every registration, and
  your server's log says so. auth-engine names the Trait only where the User manages it.
- **An address that has an account** looks like a new one, and is sent no code. Only a Tenant that
  set `enumeration_protection` to `disabled` is told that it has one.
- **Limits.** auth-engine counts registrations and SMS by client address. The browser posts to
  auth-engine, so your proxy has to tell it the address of the visitor, as below.
- The flow does not say which way was taken. After a refused or taken email address, a check by
  Turnstile that did not go through, and "Use another email", the person is on the form with the
  password, also where they had asked for no password.
- **Turnstile** on `registration` or `new_code` needs `turnstileSiteKey`; see "Turnstile".

### Codes by email and SMS, and the link in the email

The page offers what the Tenant has turned on: a code by email where `identifier_kinds` lists
`email` and `email_code_sign_in` is `enabled`, a code by SMS where it lists `phone`. A Tenant of
phone numbers only has no password form. Each way is a form of its own, which a link leads to with
`?way=` added to the address of the flow.

The Tenant needs a sender for its email (SMTP, or the HTTP Sender). SMS always goes through the
HTTP Sender, to the numbers that `sms_allowed_prefixes` allows.

**`sign_in_link_url` is not needed**, and has no part in a flow: the link in the email of a flow
goes to auth-engine at `/v1/` on the origin of your pages, which sends the browser on to
`browser_sign_in_url`. So `/v1/` has to be answered on that origin, as behind the proxy below, or
in development with the rewrite below.

**Phone numbers.** auth-engine takes `+66812345678` only. With `defaultCountry` set, a script
turns `081 234 5678` into that form as the form is sent. Without a script the field shows an
example with the country code.

**Without a script** also: "Send again" is always there, and auth-engine answers with the wait; an
address typed on one way is typed again on the next; and the browser holds back a code that is not
six digits, as auth-engine takes no space or dash in it.

A way to a code that the Tenant guards with Turnstile needs `turnstileSiteKey`; see "Turnstile".

The flow does not say which way an answer is about. A wait (`rate_limited`) after an email address
was sent is shown on the password form, also when it was a code that was asked for.

### Google, GitHub and other providers

While the Tenant has a Sign-in Provider, `<SignIn />` and `<SignUp />` draw a button for each,
"Continue with …", above the other ways, in one form that the browser posts to auth-engine. In
Thai a button says "เข้าสู่ระบบด้วย …" at signing in and "ดำเนินการต่อด้วย …" at signing up. The
person goes to the provider and comes back signed in, or at the next step: a Second Factor, a
missing email address or phone number, or the consent page. Somebody new gets an account, and
somebody who has one is signed in by it, from either page. A sign-up that is closed offers none.

**At auth-engine**, the deployer sets `AUTH_ENGINE_PUBLIC_URL`, and the Tenant adds the provider:

```sh
curl -X PUT "$AUTH_ENGINE_URL/v1/admin/tenant/configuration/sign-in-providers/google" \
  -H "X-Auth-Engine-Key: $SECRET_KEY" -H 'Content-Type: application/json' \
  -d '{"client_id": "…", "client_secret": "…"}'
```

`google` and `github` are those two. Any other name is a provider that speaks OpenID Connect, and
takes its `issuer` as well.

**At the provider**, register the `sign_in_callback_url` that the Tenant's configuration shows as
the address to redirect to. It is one address for all providers. Your `allowed_urls` need no entry
for the way back.

**The buttons.** Google and GitHub are drawn with their names and marks. The mark of Google has
Google's colours, and that of GitHub the colour of the words. The button follows the look of the
page and not Google's own button, so compare it with
[Google's branding rules](https://developers.google.com/identity/branding-guidelines). Another
provider shows its name, unless the configuration says otherwise:

```ts
createAuthEngine({
  // …
  providers: {
    google: { label: 'Google Workspace' }, // the mark stays
    line: { label: 'LINE', icon: '/line.svg' },
    github: {}, // named only for its place
  },
});
```

**Their order** is that of the names in `providers`. Those that are not named come after, Google,
GitHub and then the others as auth-engine gives them, which is also the order without the option. A
name that the Tenant does not have is ignored.

`label` takes the place of the name in "Continue with …"; an entry without one keeps the name.
`icon` is what `logo` can be, a path of your application or an http or https address, and is shown
20 pixels square. `google` and `github` take no `icon`. Nothing is asked of anybody to draw the built-in marks.

**What came back** is said over the form. A change of mind at the provider is told as news and not
as a failure. An email address that has an account already, where auth-engine does not link the
two, says to sign in the way the person did before; your application can link the provider to the
account afterwards with auth-engine's User API, for which these pages have no screen. A refused
client id or secret, or no `AUTH_ENGINE_PUBLIC_URL`, shows as "not available", and your server's
log names it. At signing in, an account that may not be used, such as a suspended one, is
answered with the same code as a wrong password, and the page says that the email or password is
not right.

Nothing typed in the form goes through the provider, so a User made there has no Traits.

**Not tried with a real provider.** The tests run against a provider of OpenID Connect of their
own. For Google and GitHub they try the button, and for GitHub the address it leads to.

### The second step

Nothing is set for it in the application. After the first step, `<SignIn />` draws what the account
is asked for:

| The Tenant sets                        | What the person is asked for                                                  |
| -------------------------------------- | ----------------------------------------------------------------------------- |
| `second_factor_policy: "required"`     | to add an authenticator app: a QR code and its key, then ten Recovery Codes   |
| (an account that has a Second Factor)  | a code of the app, or a Recovery Code                                         |
| `required_identifier_kinds: ["phone"]` | to add a phone number that the account lacks, and the code that is sent to it |
| `required_identifier_kinds: ["email"]` | the same for an email address                                                 |

A kind has to be in `identifier_kinds` too, and needs a Sender, as codes do. When the sign-in has
ended, after ten minutes or five wrong codes, the person is at the first step, which says so.

- **The QR code is an SVG drawn by your server**, black on white in every theme, so that it shows
  with no script and its secret goes to no other service.
- **The secret and the Recovery Codes** are in the HTML of their page, and in the data that React
  sends with it, as everything that a server component draws. They are in no address, and nothing
  writes them to a log. Do not log the bodies of these pages.
- **The Recovery Codes** are shown until the person ticks the box and goes on, on a reload too.
  "Copy" and "Download" need a script. Without one the codes can be selected and printed.
- **The Back button.** The pages are answered `no-store`, and a script loads them again should the
  browser still bring one back as it was. **Without a script** `no-store` was not enough where this
  was tried: Chromium showed the Recovery Codes again to somebody who went back after going on.
- **Without a script** "Send again" is always there, and a code of six digits has to be typed with
  no space in it.

The flow does not say which of the two forms a refused code was typed in, and auth-engine sends
the browser back without `?way=`. So a refused code, of either kind, is told on the form of the
authenticator app, in words that speak of neither.

### A forgotten password and an invitation

```tsx
// app/forgot-password/page.tsx: the Tenant's browser_password_reset_url
import { ForgotPassword, type SearchParams } from '@katipwork/auth-engine-nextjs/flows';
import { auth } from '@/auth';

export default function Page({ searchParams }: { searchParams: SearchParams }) {
  return <ForgotPassword auth={auth} searchParams={searchParams} />;
}
```

```tsx
// app/invitation/page.tsx: the Tenant's browser_invitation_url
import { AcceptInvitation, type SearchParams } from '@katipwork/auth-engine-nextjs/flows';
import { auth } from '@/auth';

export default function Page({ searchParams }: { searchParams: SearchParams }) {
  return <AcceptInvitation auth={auth} searchParams={searchParams} />;
}
```

One page does the whole of a reset, from asking for the link to choosing the password, so there is
no `ResetPassword` here. Without `?flow=`, `<ForgotPassword />` sends the browser to begin a reset,
and `<AcceptInvitation />` says to open the link of the email. After the password is set the person
is on the sign-in page, which says so.

```sh
curl -X PATCH "$AUTH_ENGINE_URL/v1/admin/tenant/configuration" \
  -H "X-Auth-Engine-Key: $SECRET_KEY" -H 'Content-Type: application/json' \
  -d '{"browser_password_reset_url": "https://app.example.com/forgot-password",
       "browser_invitation_url": "https://app.example.com/invitation"}'
```

- "Forgot password?" is on `<SignIn />` once `browser_password_reset_url` is set and
  `identifier_kinds` has `email`. For a link of your own, use `auth.passwordResetUrl()`, which
  takes `returnTo` and `language` as `signInUrl` does, in a plain `<a>`.
- The Tenant needs a Sender for email: SMTP or HTTP.
- `password_reset_link_url` and `invitation_link_url` are not needed. The link of the email goes to
  auth-engine, on the origin of your pages, which sends the browser on to the page. **So `/v1/` has
  to be answered on that origin**, as behind the proxy below, or in development with the rewrite
  below.
- **Turnstile** on `reset_request` needs `turnstileSiteKey`; see "Turnstile".
- A link is sent to an address at most once in five minutes. A flow does not tell when the next
  may be asked for, so the page says the rule and counts nothing down.

### Turnstile

A Tenant can guard asking for a code, registering and asking for a reset link with
[Cloudflare Turnstile](https://developers.cloudflare.com/turnstile/). Give the pages the site key
of the widget, which is public:

```ts
export const auth = createAuthEngine({
  // …
  turnstileSiteKey: process.env.TURNSTILE_SITE_KEY,
});
```

The secret key of the same widget goes to the Tenant, and nowhere near your application:

```sh
curl -X PATCH "$AUTH_ENGINE_URL/v1/admin/tenant/configuration" \
  -H "X-Auth-Engine-Key: $SECRET_KEY" -H 'Content-Type: application/json' \
  -d '{"captcha": {"secret_key": "…", "operations": ["sign_in_code", "registration", "new_code", "reset_request"]}}'
```

The pages show the widget on each form that the Tenant guards, and on no other. Add the hosts of
your pages to the widget in Cloudflare's dashboard.

- **Without `turnstileSiteKey`** a guarded way is left out, and your server's log names the option.
- **The site key** has to be that of the Tenant's secret, or every form is answered with "did not
  pass". `createAuthEngine` refuses an auth-engine Secret Key and the secret keys that Cloudflare
  publishes for tests; it cannot tell your own Turnstile secret from a site key, so take care.
- **A script is needed.** Without one a guarded form says so in place of its button, and the other
  ways work. A Tenant that guards `registration` or `reset_request` cannot sign up, or send links
  to, people whose browsers run no script. The buttons of providers are not guarded: they need no
  script and no site key, also where every other way of a sign-up needs both.
- A press before the check is done waits for it, unless the person changes a field or presses
  something else meanwhile. A sent form is held for a minute, since
  Cloudflare takes a token once.
- **The visitor's browser talks to Cloudflare** on a page with a guarded form: it fetches the
  script from `challenges.cloudflare.com`, and the widget sends Cloudflare what it needs to judge
  the visitor. Cloudflare's documents say what that is. auth-engine also sends Cloudflare the
  token and the visitor's address. Say so in your privacy notice where you need to.
- **For tests**, Cloudflare publishes
  [site and secret keys](https://developers.cloudflare.com/turnstile/troubleshooting/testing/).

**Content-Security-Policy.** Allow Turnstile's script and frame:

```
script-src 'self' https://challenges.cloudflare.com;
frame-src https://challenges.cloudflare.com;
```

With a nonce there is nothing to pass to the components: the script they add takes the `nonce` of
the first script of the page that has one, as those of Next.js have when your `proxy.ts` sets a
policy with a nonce. `frame-src` is still needed.

### Signing in for another application, and consent

For a Tenant that is an OAuth2 provider (`oauth2_provider`): people sign in to another application
at your pages, and that application needs only an OpenID Connect library, such as Auth.js.
auth-engine's own documentation says how to register it. **The sign-in and sign-up pages need
nothing for this.** Where a flow is for an application, it says "to continue to …" with the name of
the application under the heading of the first step, and offers "Cancel" on the steps that
auth-engine lists it on, which tells the application `access_denied`.

The consent page is the one that `oauth2_consent_url` names, with `<Consent />` on it:

```tsx
// app/consent/page.tsx: the Tenant's oauth2_consent_url
import { Consent, type SearchParams } from '@katipwork/auth-engine-nextjs/flows';
import { auth } from '@/auth';

export default function Page({ searchParams }: { searchParams: SearchParams }) {
  return <Consent auth={auth} searchParams={searchParams} />;
}
```

```sh
curl -X PATCH "$AUTH_ENGINE_URL/v1/admin/tenant/configuration" \
  -H "X-Auth-Engine-Key: $SECRET_KEY" -H 'Content-Type: application/json' \
  -d '{"oauth2_provider": "enabled", "oauth2_consent_url": "https://app.example.com/consent",
       "allowed_urls": ["https://app.example.com"]}'
```

- **`allowed_urls` has to list the origin of this page**, or auth-engine refuses the press of a
  button, the page says that giving access is not available, and the log says why. A remembered
  answer that is given again as the page is opened is not held to it: there is no origin to send.
- **A Client registered with `skip_consent` needs no page.** It is for applications of your own.
- The page says which application asks and what it will get: words for `openid`, `email`, `phone`
  and `offline_access`, and any other scope by its name. The email address and phone number shown
  are the verified ones of the account. "Remember this" is ticked to begin with. Without it the
  next sign-in asks again.
- **Only a press grants anything.** One case is not asked: a request that says `skip`, which is
  one the person has a remembered answer for, is accepted as the page is opened.
- The answer is a Server Action of the library. Your server sends the person's Session and the
  Publishable Key, grants the scopes of the request as it reads them at the press, and adds no
  claims. **No Secret Key is used**, and the Session token is not in the page.
- **`audience`** that an application asks for is not shown, and a consent given here is given to it
  too. Register on a Client only the audiences it may have without asking.
- **The language** is `language` of the configuration, or the Tenant's default: a consent request
  does not say one, unlike the flow before it.
- **To take a consent back** is not on any page of this library. `offline_access` therefore says
  nothing of when the access ends.
- An application's sign-in that a person turns into another email address ("Use another email")
  goes back to the password form, not to the form of a code.

### For the consent and the sign-out page

Both pages are answered by a press on them. The library cannot set a header, so these are yours:

- **Framing.** Do not let another page frame them: send
  `Content-Security-Policy: frame-ancestors 'none'`. A frame of another site has no Session cookie
  and shows nothing to press on the consent page, but a page on another host of your own domain
  does send it.
- **Content Security Policy.** What `form-action` needs for these pages is under
  "Headers: what is yours to do".
- Each sets `<meta name="referrer" content="same-origin">` for itself, since Next.js refuses a form
  whose `Origin` a `no-referrer` policy has hidden.
- **Behind a proxy**, set `trustForwardedFor: true`, so that auth-engine counts answers by the
  person's address and not by your server's.

### Signing out of another application

For a Tenant that is an OAuth2 provider: another application sends a person who signs out there to
the page that `oauth2_logout_url` names, with `<SignOut />` on it.

```tsx
// app/logout/page.tsx: the Tenant's oauth2_logout_url
import { SignOut, type SearchParams } from '@katipwork/auth-engine-nextjs/flows';
import { auth } from '@/auth';

export default function Page({ searchParams }: { searchParams: SearchParams }) {
  return <SignOut auth={auth} searchParams={searchParams} />;
}
```

```sh
curl -X PATCH "$AUTH_ENGINE_URL/v1/admin/tenant/configuration" \
  -H "X-Auth-Engine-Key: $SECRET_KEY" -H 'Content-Type: application/json' \
  -d '{"oauth2_logout_url": "https://app.example.com/logout"}'
```

There is no route to add. The buttons are a Server Action of the library, so the page needs the
server of Next.js, as the other pages do, and works with JavaScript off.
A Server Action belongs to the build that drew it: a page left open across a new deployment fails
on a press, and servers that are built separately need one
`NEXT_SERVER_ACTIONS_ENCRYPTION_KEY` between them.

What signing out there signs a person out of is one setting of `createAuthEngine`:

| `signOut`                | The page                                                              | What ends                                                                                                             | For                         |
| ------------------------ | --------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------- | --------------------------- |
| `'everything'` (default) | asks: "Sign out" or "Stay signed in"                                  | on "Sign out", the Session of this site, and of the applications the person entered with this account in this browser | your own applications       |
| `'application'`          | says that the person is still signed in here, and has one button back | nothing: the application that asked has ended its own session already                                                 | somebody else's application |

Choose `'everything'` where the applications are yours and a person takes them for one place:
"sign out" then means all of them. Choose `'application'` for an application of somebody else,
where signing out of it should not sign the person out of your site. It can be chosen for one
application at a time, by its client id:

```ts
signOut: { default: 'everything', clients: { oac_…: 'application' } },
```

- **Give each Client of yours a `backchannel_logout_uri`.** "Sign out" ends the Session here and
  at auth-engine; an application learns of it only by the logout token sent to that address, and
  one without it keeps its own session.
- **Nothing happens because the page was opened.** Only a press answers, and a post that does not
  come from the page's own host is refused.
- **Register `post_logout_redirect_uris` for each Client**, and have the application send
  `post_logout_redirect_uri` with `id_token_hint`. The person then ends up back there. Without it
  the person ends on the sign-out page itself, also after a button that says "Back to …".
- **"You are still signed in"** is said only where this browser has a Session here.
  `?logged_out=true`, which anybody can type, changes nothing, and the page does not say "Signed
  out" while there is a Session here.
- **The language** is the first of `ui_locales` that the pages have, and otherwise as on the other
  pages.

### One host, behind a proxy

The pages and auth-engine's `/v1/` have to share one host, so that the cookies of one reach the
other. A proxy divides it. Send `/v1/` to the public listener of auth-engine
(`AUTH_ENGINE_PUBLIC_LISTEN_ADDR`), which leaves the Admin and the Management API out, and name the
proxy in `AUTH_ENGINE_TRUSTED_PROXIES`. auth-engine counts wrong passwords by the person's address
and believes it only from there.

With Caddy, which sends the headers by itself:

```
app.example.com {
	handle /v1/* {
		reverse_proxy auth-engine:8081
	}
	handle {
		reverse_proxy your-application:3000
	}
}
```

With nginx:

```nginx
server {
    server_name app.example.com;
    # ... TLS ...

    location /v1/ {
        proxy_pass http://auth-engine:8081;
        proxy_set_header Host $host;                   # the host the browser called
        proxy_set_header X-Forwarded-For $remote_addr; # replaces what a client wrote
    }

    location / {
        proxy_pass http://your-application:3000;
        proxy_set_header Host $host;
        proxy_set_header X-Forwarded-Host $host;
        proxy_set_header X-Forwarded-For $remote_addr;
    }
}
```

`$host` has no port; on a port other than 443 use `$http_host`. Leave `browserUrl` unset. Your
application must have no route of its own under `/v1/`.

### On localhost, in development

A rewrite of Next.js answers `/v1/` on the origin of your pages, so that the links of the emails
open with no proxy:

```ts
// next.config.ts
import type { NextConfig } from 'next';

const authEngine =
  process.env.NODE_ENV === 'development' ? process.env.AUTH_ENGINE_DEV_PROXY : undefined;

const nextConfig: NextConfig = {
  rewrites: async () =>
    authEngine ? [{ source: '/v1/:path*', destination: `${authEngine}/v1/:path*` }] : [],
};

export default nextConfig;
```

```sh
AUTH_ENGINE_URL=http://localhost:8080
AUTH_ENGINE_DEV_PROXY=http://localhost:8080
```

Name your application in the Tenant's pages, such as `http://localhost:3000/login`, and leave
`browserUrl` unset. auth-engine has to trust your development server, to believe the
`X-Forwarded-Host` that the rewrite sends: put the address it sees the server connect from in
`AUTH_ENGINE_TRUSTED_PROXIES` (the loopback address, or the gateway of its network where it runs in
Docker).

**For development only.** The rewrite passes on an `X-Forwarded-For` that a client wrote, and
auth-engine counts wrong passwords by it, so that a client that writes another gets past the limit.

Without the rewrite, `browserUrl: 'http://localhost:8080'` in `createAuthEngine` runs the pages and
auth-engine on two ports of `localhost`, where the links of the emails do not open.

### Headers: what is yours to do

- **`Cache-Control`.** Nothing to do. The pages are rendered for each request, and Next.js answers
  them `no-store`. Do not put a cache in front that ignores it.
- **`Content-Security-Policy`.** If your pages have one, its `form-action` has to allow every
  address that a form and the redirects after it can reach: some browsers, Chrome among them,
  apply it to redirects too. The library cannot set a header of your pages. List:
  - `'self'`, and the origin of `browserUrl` where it is set;
  - the origin of every address a flow returns to;
  - for a sign-in for another application, and for the consent and sign-out pages: the origin of
    auth-engine's public URL (`AUTH_ENGINE_PUBLIC_URL`), and that of each redirect address and
    `post_logout_redirect_uris` of your Clients;
  - with Sign-in Providers: the origin of auth-engine's public URL, and that of the page each
    provider signs people in at, such as `https://accounts.google.com` and `https://github.com`,
    and of any other that it sends the browser on to without stopping.

  Such as `form-action 'self' https://id.example.com https://accounts.google.com`.

  The mark of Google is a picture that your application serves with its stylesheets, so `img-src`
  needs `'self'`. The buttons need no inline style.

- **Referrer.** The browser's default is enough: the address of a flow alone opens nothing. Do not
  set `no-referrer` for these pages, which makes the browser hide the `Origin` of the form too, one
  of the things auth-engine checks. Nor `unsafe-url`.

**Take care with `next dev`.** `<SignIn />` and `getSession()` read the browser's cookies on your
server, and the development server streams React's debugging data to the browser, which can hold
what was read. With the packages installed as packages the Session token was not seen there; with
the packages linked from their sources, as the example of this repository is, it was (tried with
Next.js 16.5.3). A production build does not do this. Do not use real accounts with a development
server.

### When something is not set up

| What you see                                   | Check                                                                                                                                                        |
| ---------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| auth-engine answers `not_found` in the browser | `browser_flows` is `enabled`, `tenantId`, the host of the Tenant's pages, and that `/v1/` reaches auth-engine; with a rewrite, `AUTH_ENGINE_TRUSTED_PROXIES` |
| every flow "has expired"                       | one host (or `localhost` for both), HTTPS, cookies, and that `tenantId` and `publishableKey` are of one Tenant                                               |
| "Signing in is not available"                  | the server's log: the Publishable Key, `session_cookie`, or a sender that is not configured                                                                  |
| the page for errors                            | the server's log: such as `returnTo` not in `allowed_urls`                                                                                                   |

## How it works

The browser talks to your application only. A route of your application forwards the sign-in to
auth-engine and adds the Publishable Key. auth-engine gives the Session as an HttpOnly cookie
("cookie mode"), so that no script on the page ever sees the Session token. If auth-engine
answers with the token in the body, because something below is not set up, the route drops it,
ends that Session, answers the page with an error, and says on your server what to check.

## Set up auth-engine

1. **Allowed URLs.** List the origin of your application, such as `https://app.example.com`, in
   the Tenant's `allowed_urls`. For development on your own machine, `http://localhost` stands
   for every port.
2. **Cookie mode.** Set the Tenant's `session_cookie` to `enabled`.

   ```sh
   curl -X PATCH "$AUTH_ENGINE_URL/v1/admin/tenant/configuration" \
     -H "X-Auth-Engine-Key: $SECRET_KEY" -H 'Content-Type: application/json' \
     -d '{"session_cookie": "enabled", "allowed_urls": ["https://app.example.com"]}'
   ```

   The Secret Key is for this call only. Never give it to the application's configuration here:
   the library refuses it.

3. **Trust your application's server.** Start auth-engine with the address that your Next.js
   server connects from, as auth-engine sees it:

   ```sh
   AUTH_ENGINE_TRUSTED_PROXIES=10.0.3.0/24
   ```

   Without this, auth-engine does not believe which host the person's browser called, or the
   person's address. A host whose outgoing addresses are not fixed, as on many serverless
   platforms, cannot be named this way and is not supported.

## Codes and links

What the page offers follows the Tenant's settings. Nothing is set for it in the application.

| Way in        | Offered when                                                   |
| ------------- | -------------------------------------------------------------- |
| code by email | `email_code_sign_in` is `enabled` and `email` is an identifier |
| code by SMS   | `identifier_kinds` has `phone`; it has no switch of its own    |

A Tenant whose `identifier_kinds` is `["phone"]` shows the phone screen at once.

- **A Sender.** Email goes through the Tenant's SMTP or HTTP Sender, SMS through its HTTP Sender
  only. SMS also needs `sms_allowed_prefixes`, such as `["+66"]`.
- **The link.** Set the Tenant's `sign_in_link_url` to the address of the page that `<SignIn />`
  is on, such as `https://app.example.com/login`. A message then carries a link there beside the
  code, with `challenge_id` and `code` in its query. Opening it signs nobody in, since mail
  scanners open links: the page asks for a click. It takes the two values out of the address and
  draws itself once more, which also takes them out of the history state of Next.js. Your server
  is asked for the address with the values in it, so keep its access logs, and those of the
  proxy, from writing down the query.
- **Turnstile** is not shown yet. A Tenant that guards `sign_in_code` with it cannot send codes
  from this page.

A phone number can be typed with `+` and the country code. With `defaultCountry: 'TH'` it can
also be typed as it is written there, such as `081 234 5678`, and a `0` left after the country
code, as in `+66 081 234 5678`, is dropped where the rules of that country say so. The numbering
rules (about 45 kB compressed) are then fetched when the phone screen is opened, and never
otherwise.

## Signing up

`<SignUp />` is the page for a new account. Place it on the page that `pages.signUp` names:

```tsx
// app/signup/page.tsx
import { SignUp } from '@katipwork/auth-engine-nextjs';
import { auth } from '@/auth';

export default function Page() {
  return <SignUp auth={auth} />;
}
```

What it asks for follows the Tenant's settings:

| What is offered                  | Offered when                                                                           |
| -------------------------------- | -------------------------------------------------------------------------------------- |
| anything at all                  | `sign_up` is `open`, which it is unless set; else the page says that sign-up is closed |
| an email address with a password | `identifier_kinds` has `email`                                                         |
| an email address without one     | also `email_code_sign_in` is `enabled`                                                 |
| a phone number, with no password | `identifier_kinds` has `phone`                                                         |

`<SignIn />` links to it where `sign_up` is `open` and `pages.signUp` is named.

- **A Sender.** As for codes: SMTP or HTTP for email, HTTP for SMS, and `sms_allowed_prefixes`.
- **The link.** Set the Tenant's `verification_link_url` to the address of the page that
  `<SignUp />` is on, such as `https://app.example.com/signup`. auth-engine refuses a
  registration by email without it. The link is treated as that of a sign-in is: it signs nobody
  in until the button is pressed, its two values leave the address bar, and your access logs
  should not write down the query.
- **Traits** are not collected. A Traits Schema that requires one refuses every registration from
  this page, and your server's log says so.
- **An address that has an account** is answered as a new one is, and sent no code. Only a Tenant
  that set `enumeration_protection` to `disabled` is told that it has one.
- **Limits.** auth-engine takes 20 registrations an hour from a client address, and 10 requests
  that could send an SMS. Without a proxy (below) all your visitors are one address.
- **Turnstile** is not shown yet. A Tenant that guards `registration` or `new_code` with it cannot
  sign people up from this page.

## A forgotten password, and an invitation

Three components, each on a page of its own, and each with `layout` as `<SignIn />` has it:

```tsx
// app/forgot-password/page.tsx: asks for the link
import { ForgotPassword } from '@katipwork/auth-engine-nextjs';
import { auth } from '@/auth';

export default function Page() {
  return <ForgotPassword auth={auth} />;
}
```

| Component              | The page                                               |
| ---------------------- | ------------------------------------------------------ |
| `<ForgotPassword />`   | asks for the link                                      |
| `<ResetPassword />`    | the link of a reset opens it: choose a new password    |
| `<AcceptInvitation />` | the link of an invitation opens it: the first password |

Name `pages.signIn` and `pages.forgotPassword`. "Forgot password?" is on the sign-in page only
where `forgotPassword` is named. After a password is set, nobody is signed in and every Session of
the person has ended: the page goes to `signIn`, which says so once. Without `signIn` the page
says it itself.

The Tenant needs:

- **A Sender** for email, SMTP or HTTP.
- **`password_reset_link_url`**: the address of the page with `<ResetPassword />`, such as
  `https://app.example.com/reset-password`.
- **`invitation_link_url`**: the address of the page with `<AcceptInvitation />`. Without it, an
  invitation opens the page of a reset, with its words.

**The token of the link.** The link carries it in the query. The page takes it out of the address
as soon as its script runs and asks for no referrer, so do not set a policy such as `unsafe-url`
for the whole application on these pages. Your server is asked for the address with the token in
it: keep its access logs, and those of the proxy, from writing down the query. A page that is
loaded again no longer has the token, and the person opens the link from the email once more.

- **What is said.** auth-engine answers the same whether or not an account exists, unless the
  Tenant set `enumeration_protection` to `disabled`, and so does the page. A link is sent for an
  address at most once in five minutes, and the page offers to ask again after that.
- **A Tenant without `email`** in `identifier_kinds` gets a page that says a password cannot be
  reset by email here.
- **Limits.** auth-engine takes 20 requests an hour from a client address for each of the two
  steps, so set up the proxy below.
- **Turnstile** is not shown yet. A Tenant that guards `reset_request` with it cannot send links
  from this page.

## Put a proxy in front of your application

**A production setup needs a proxy in front of Next.js that writes `X-Forwarded-For`, and no way
to Next.js around it.** auth-engine slows the guessing of passwords by the person's address. A route handler of Next.js
cannot see the address of the connection: Next.js writes it into `X-Forwarded-For` only when a
request has no such header, and keeps whatever a client wrote otherwise. So only a proxy of yours
can say what the address is.

For nginx, when it is the first thing a person's connection reaches:

```nginx
server {
    server_name app.example.com;
    # ... TLS ...

    location / {
        proxy_pass http://127.0.0.1:3000;            # Next.js, reachable from here only
        proxy_set_header Host $host;
        proxy_set_header X-Forwarded-Host $host;
        proxy_set_header X-Forwarded-For $remote_addr;   # replaces what a client wrote
    }
}
```

With more proxies in front of that one, append instead (`$proxy_add_x_forwarded_for`) and name
those proxies in `AUTH_ENGINE_TRUSTED_PROXIES` as well: auth-engine takes the right-most address
that is not one of them.

Then tell the library that the proxy is there, with `trustForwardedFor: true`. **Without it the
address is not passed on at all.** auth-engine then takes every person for your server, so that
they all share one count: enough wrong passwords from anyone make everybody wait. That is what development without a proxy does. Setting it with no proxy in
front is worse: any client then chooses its own address and is not slowed by it.

In production, leaving the option out writes one warning to the server's log, at the first sign-in
or request for a code of each process. `trustForwardedFor: false` does the same as leaving it out
and says that you chose it, so nothing is written.

## The application

Set `AUTH_ENGINE_URL` (the address of auth-engine as your server reaches it, without `/v1`) and
`AUTH_ENGINE_PUBLISHABLE_KEY` (`pk_…`).

```ts
// auth.ts: the one place for the configuration, on the server only
import { createAuthEngine } from '@katipwork/auth-engine-nextjs/server';

export const auth = createAuthEngine({
  url: process.env.AUTH_ENGINE_URL,
  publishableKey: process.env.AUTH_ENGINE_PUBLISHABLE_KEY,
  afterSignIn: '/account',
  pages: { signIn: '/login', signUp: '/signup' }, // optional
  trustForwardedFor: true, // only behind a proxy, as above
  appName: 'Acme', // optional
  logo: '/logo.svg', // optional
  defaultCountry: 'TH', // optional
});
```

```ts
// app/auth-engine/[...path]/route.ts — the path has to be this one
import { auth } from '@/auth';
export const { GET, POST, PATCH, DELETE } = auth.handlers;
```

```tsx
// app/login/page.tsx
import { SignIn } from '@katipwork/auth-engine-nextjs';
import { auth } from '@/auth';

export default function Page() {
  return <SignIn auth={auth} />;
}
```

A page that needs a person signed in asks, and redirects by itself:

```tsx
// app/account/page.tsx
import { redirect } from 'next/navigation';
import { auth } from '@/auth';

async function signOut() {
  'use server';
  await auth.signOut();
  redirect('/login');
}

export default async function Page() {
  const session = await auth.getSession(); // null when nobody is signed in
  if (!session) redirect('/login');

  return (
    <form action={signOut}>
      <p>Signed in as {session.user_id}</p>
      <button type="submit">Sign out</button>
    </form>
  );
}
```

**Take care with `next dev`.** The development server streams React's debugging data to the
browser, and that data can hold what a server component read from the cookies. With the packages
installed as packages, `getSession()` was not seen to put the Session token there (tried with
Next.js 16.5.3). It does when the packages are linked from their sources, as the example of this
repository is, and so does code of your own that reads the Session cookie with `cookies()`. Then a
script on the page can get at the token. A production build does not do this. Do not use real
accounts with a development server.

The cookie is `Secure`, so the pages need HTTPS. Browsers make an exception for
`http://localhost`, though not all of them do.

## Configuration

| Option              | Holds                                                                                   |
| ------------------- | --------------------------------------------------------------------------------------- |
| `url`               | the address of auth-engine                                                              |
| `publishableKey`    | the Publishable Key; a Secret Key (`sk_…`) is refused                                   |
| `afterSignIn`       | the path of your application to go to after signing in; an address elsewhere is refused |
| `pages`             | the paths of your pages: `signIn`, `signUp`, `forgotPassword`; see below                |
| `language`          | `'en'` or `'th'`; without it, the default language of the Tenant                        |
| `trustForwardedFor` | `true` behind a proxy that writes `X-Forwarded-For`; see above                          |
| `appName`           | the name of your application, shown above the heading as given, not translated          |
| `logo`              | an image shown above the name: a path of your application, or an http or https address  |
| `defaultCountry`    | the country a phone number without `+` belongs to, such as `'TH'`; see above            |
| `signOut`           | what `<SignOut />` of `/flows` signs a person out of; see "Browser Flows"               |
| `providers`         | how the buttons of providers on `/flows` are named and ordered; see "Browser Flows"     |

Each way in has a page of its own, and you place one component on each. `pages` names those
paths, once. `pages` and each path in it may be left out: a link to a page that is not named is not
shown, and no path is guessed. A link is a whole navigation, as going to `afterSignIn` is.

On `<SignIn />` and `<SignUp />` themselves there is one setting, `layout`; see "The look".

## The second step

`<SignIn />` goes on to it by itself, and there is nothing to set.

- **A Second Factor:** the six digits of the authenticator app, or a Recovery Code.
- **An Enrolment**, where the Tenant's `second_factor_policy` is `required`: a QR code and the same
  key as text with "Copy key", for a phone that cannot scan its own screen, then the first six
  digits, then the ten Recovery Codes with "Copy" and "Download".
  They are shown once. The page warns before it is closed, and goes on only when the person ticks
  that they saved them.
- **A missing Identifier**, where the Tenant's `required_identifier_kinds` names a kind that the
  account has not proved: the address or the number, then the code sent to it, one kind after the
  other. Where somebody else holds the address, auth-engine sends it no code and says nothing, so
  the page says only that a code was sent if the address can be used. The Tenant needs the Sender
  for what it requires, and `sms_allowed_prefixes` for a number.

The QR code is drawn in the browser, with
[`qrcode-generator`](https://github.com/kazuhikoarase/qrcode-generator), which is fetched only when
an Enrolment is shown. The secret is sent to nobody to draw it. The secret, the Recovery Codes and
the token of the Pending Sign-in are kept in memory only.

A Pending Sign-in ends after ten minutes, and at the second step also after five wrong codes. The
person is then back at the first step, told why. auth-engine does not say whether a code at the second step was wrong or the Pending
Sign-in had already ended, so until the page can know, it says only that the code was not accepted.

**Set up cookie mode before you require a Second Factor.** The confirmation of an Enrolment starts
the Session and gives the Recovery Codes in one answer. When that answer holds the Session token,
because cookie mode is off or the proxy is not trusted, the route refuses all of it: the Second
Factor counts from then on, and the person has not seen their Recovery Codes. Sign in once with a
password, without a Second Factor, to check the setup first.

## On the server

`auth.getSession()` gives `{ user_id, authenticated_at, methods }`, or `null` when nobody is
signed in or the Session has ended. It asks auth-engine every time. When auth-engine cannot be
reached or refuses the question, it throws `AuthEngineError`: that is not the same as signed out.

`auth.signOut()` ends the Session and removes the cookie. Call it from a Server Action or a route
handler, which may set cookies. When the Session cannot be ended it throws `AuthEngineError` and
keeps the cookie, so that nobody is told they are signed out while the Session still works.

## The route

It forwards these requests and nothing else, never the Admin API or the Management API:

- `POST /v1/sessions`
- `POST /v1/sign-in-codes`
- `POST /v1/password-reset-requests`
- `POST /v1/password-resets`
- `POST /v1/user/second-factor`
- `POST /v1/user/second-factor/confirmation`
- `POST /v1/user/identifiers`
- `POST /v1/user/identifiers/{identifier_id}/verification`, where the id has the shape that
  auth-engine gives its ids
- `POST /v1/users`
- `POST /v1/email-verifications` and `POST /v1/phone-verifications`
- `POST /v1/email-verification-codes` and `POST /v1/phone-verification-codes`

Of the cookies of your application the route passes on the Session's only, with
`POST /v1/sessions` and `POST /v1/sign-in-codes`, and no cookie with the others. After a password
reset it asks auth-engine whether the Session of that cookie has ended, and removes the cookie if
it has. It refuses a request whose
`Origin` is not of the host that was addressed.

## The look

`<SignIn />` and `<SignUp />` draw the whole page: it fills the window with the page colour
(`--ae-color-page`) and puts one card, at most 420px wide, in the middle. Where its container
is 480px or narrower, the card has no border, starts at the top and fills the window with its own
colour. The component brings its stylesheet with it.

On a page with a header or a menu of its own, ask for the card only:

```tsx
<SignIn auth={auth} layout="card" />
```

| `layout`           | What is drawn                                            |
| ------------------ | -------------------------------------------------------- |
| `'page'` (default) | the whole window, with the card in it                    |
| `'card'`           | the card; nothing around it, and `body` is left as it is |

A browser gives `body` a margin, which would show as an edge around the page colour. While a
component in layout `'page'` is on screen, the stylesheet takes that margin away. A style of your
own for `body` wins. The one exception: a style inside a cascade layer that the browser meets
before this stylesheet. Name the layer of this library first, in the first stylesheet you load:

```css
@layer ae-page, base;
```

With `logo` and `appName`, they stand centred above the heading, the logo first. Either can be
given alone, such as a logo that already holds the name. The logo is 44px high
(`--ae-size-logo`), keeps its proportions, and has no alternative text: give `appName` too where
the picture does not say the name. The same image is used in light and in dark, so choose one that
reads on both. An image at another address is fetched from there by each visitor's browser.

**Font.** The components use Noto Sans Thai and Noto Sans where the machine has them, and the font
of its system where it does not. No font is downloaded by this library. To use a font of your own,
or to send Noto Sans with your application, load it with
[`next/font`](https://nextjs.org/docs/app/api-reference/components/font) and set
`--ae-font-family`:

```tsx
// app/layout.tsx
import { Noto_Sans_Thai } from 'next/font/google';
import './globals.css';

const font = Noto_Sans_Thai({ subsets: ['latin', 'thai'], variable: '--font-app' });

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="th" className={font.variable}>
      <body>{children}</body>
    </html>
  );
}
```

```css
/* app/globals.css */
:root {
  --ae-font-family: var(--font-app), system-ui, sans-serif;
}
```

Change the rest of the look with the properties of
[`@katipwork/auth-engine-tokens`](https://github.com/katipwork/auth-engine-ui/tree/main/packages/tokens).

Not supported yet: a `basePath` in the Next.js configuration.

Licence: Apache-2.0. See [the repository](https://github.com/katipwork/auth-engine-ui).
