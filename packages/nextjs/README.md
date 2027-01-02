# @katipwork/auth-engine-nextjs

Sign-in pages for [auth-engine](https://github.com/katipwork/auth-engine), a headless
authentication service, in a Next.js application. You install the package, give it the address of
auth-engine, the id of a Tenant and its Publishable Key, and put a component on a page.

**You need an auth-engine to talk to, and the right to pull its image**,
`ghcr.io/katipwork/auth-engine`, which is private. These packages are only its pages.

```sh
npm install @katipwork/auth-engine-nextjs
```

**While the version begins with 0, names may change** in a minor version
([changelog](https://github.com/katipwork/auth-engine-ui/blob/main/CHANGELOG.md)).

A person can sign up, sign in (with a password, a code, the link in an email, or a provider such
as Google), pass a second step, replace a forgotten password, and change their Traits, such as
their name. auth-engine keeps the state of a
sign-in. Your server reads it and draws a plain HTML form, and the browser posts that form straight
to auth-engine.

## What you need

- A Next.js 16 application with the **App Router**, and React 19.2 or newer.
- **auth-engine**, in a version of this table. Its image, `ghcr.io/katipwork/auth-engine`, is
  private: you need the right to pull it, and `docker login ghcr.io`.
- For the steps below: Docker, `curl`, `jq` and `openssl`.

| Release of the library | Lowest auth-engine | What needs a newer one                                                                                     |
| ---------------------- | ------------------ | ---------------------------------------------------------------------------------------------------------- |
| 0.1.0                  | 0.5.0              | 0.5.1: sending on [a second tab](#a-second-tab)                                                            |
| 0.2.0                  | 0.5.0              | 0.5.1: sending on [a second tab](#a-second-tab); 0.6.0: [Traits](#a-name-a-date-of-birth-and-other-traits) |
| 0.3.0                  | 0.5.0              | the same, and 0.7.0: [changing them](#changing-them-later)                                                 |
| 0.4.0                  | 0.10.0             |                                                                                                            |
| 0.5.0                  | 0.11.0 only        |                                                                                                            |

0.1.0 to 0.3.0 work with auth-engine before 0.10.0 only: 0.10.0 renamed the flow of a forgotten
password and changed what a Recovery Code does.

## Upgrading to 0.5.0

Upgrade auth-engine to 0.11.0 and this library together. What an application can see:

- The page of `<Settings />` is now [the account page](#the-account-page): a menu of everything a
  signed-in person can change, headed "Your account", and no longer the Traits alone. The code of
  your page stays as it is.
- A link that you wrote as "Your details" can say "Account settings".
- What a person may do there follows the settings of the Tenant, such as `second_factor_policy`,
  the providers and `email_code_sign_in`. Look at the page as your users will see it.
- With providers and a `form-action` policy,
  [the policy](#headers-and-the-content-security-policy) now has to allow their pages on the account
  page too.
- The Traits no longer have the email address and phone number of the account above them: those
  are in a part of their own.
- If your application reads `settingsMessages` of `@katipwork/auth-engine-core` itself:
  `notAvailable` is now in `accountMessages`, and `phone` is gone.

## Upgrading to 0.4.0

Upgrade auth-engine to 0.10.0 and this library together. Between the two upgrades a forgotten
password and a Recovery Code do not work, and the rest does.

| Before                                            | Now                    |
| ------------------------------------------------- | ---------------------- |
| `<ForgotPassword />`                              | `<Recovery />`         |
| `auth.passwordResetUrl()`                         | `auth.recoveryUrl()`   |
| the Tenant's setting `browser_password_reset_url` | `browser_recovery_url` |

The path of your page, such as `/forgot-password`, is your own and can stay. If your application
reads flows with `@katipwork/auth-engine-core` itself, `beginPasswordResetUrl` is now
`beginRecoveryUrl` and `resetFlowErrorMessage` is now `recoveryFlowErrorMessage`.

A Recovery Code no longer signs a person in by itself: they then choose what becomes of their
authenticator app. New codes have fifteen characters, and those of ten that people already hold go
on working.

## A sign-in on `localhost`

The steps run auth-engine on port 8080 and your application on port 3000. Run them in one
terminal, so that the variables stay.

### 1. Start auth-engine

```sh
mkdir auth-engine-local && cd auth-engine-local
docker network create auth-engine
docker run -d --name auth-engine-db --network auth-engine \
  -e POSTGRES_PASSWORD=postgres postgres:17-alpine
until docker exec auth-engine-db pg_isready -h 127.0.0.1 -U postgres; do sleep 1; done

INSTANCE_CREDENTIAL=$(openssl rand -hex 32)
cat > auth-engine.env <<EOF
AUTH_ENGINE_DATABASE_URL=postgres://postgres:postgres@auth-engine-db:5432/postgres?sslmode=disable
AUTH_ENGINE_INSTANCE_CREDENTIAL=$INSTANCE_CREDENTIAL
AUTH_ENGINE_MASTER_KEYS=$(openssl rand -base64 32)
AUTH_ENGINE_TRUSTED_PROXIES=127.0.0.0/8,10.0.0.0/8,172.16.0.0/12,192.168.0.0/16
EOF

IMAGE=ghcr.io/katipwork/auth-engine:0.11.0
docker run --rm --network auth-engine --env-file auth-engine.env $IMAGE migrate
docker run -d --name auth-engine --network auth-engine -p 127.0.0.1:8080:8080 \
  --env-file auth-engine.env $IMAGE serve
until curl -sf http://localhost:8080/v1/health >/dev/null; do sleep 1; done
```

`AUTH_ENGINE_TRUSTED_PROXIES` lets your development server, which stands in front of auth-engine
here, say which host the browser called. So wide a list is for your own machine only.

### 2. Make a Tenant

A Tenant is one set of users with its own settings. It has a **Publishable Key** (`pk_…`), which
your application gets, and a **Secret Key** (`sk_…`), which it never gets.

```sh
API=http://localhost:8080/v1
operator="Authorization: Bearer $INSTANCE_CREDENTIAL"
json='Content-Type: application/json'

TENANT_ID=$(curl -sf -X POST $API/management/tenants -H "$operator" -H "$json" \
  -d '{"name": "My application"}' | jq -r .id)
PUBLISHABLE_KEY=$(curl -sf -X POST $API/management/tenants/$TENANT_ID/keys -H "$operator" \
  -H "$json" -d '{"name": "web", "kind": "publishable"}' | jq -r .value)
SECRET_KEY=$(curl -sf -X POST $API/management/tenants/$TENANT_ID/keys -H "$operator" \
  -H "$json" -d '{"name": "admin", "kind": "secret"}' | jq -r .value)
```

### 3. Set the Tenant up

Tell it to use Browser Flows with cookies, and where your pages are. Then make a user to sign in
with.

```sh
curl -sf -X PATCH $API/admin/tenant/configuration -H "X-Auth-Engine-Key: $SECRET_KEY" -H "$json" \
  -d '{"session_cookie": "enabled",
       "browser_flows": "enabled",
       "allowed_urls": ["http://localhost"],
       "browser_sign_in_url": "http://localhost:3000/login",
       "browser_default_return_url": "http://localhost:3000/account",
       "browser_error_url": "http://localhost:3000/error"}'

curl -sf -X POST $API/admin/users -H "X-Auth-Engine-Key: $SECRET_KEY" -H "$json" \
  -d '{"email": "ada@example.com", "password": "correct horse battery staple"}'
```

| Setting                      | What it is                                                             |
| ---------------------------- | ---------------------------------------------------------------------- |
| `session_cookie`             | `enabled`: the Session is an HttpOnly cookie, which no script can read |
| `browser_flows`              | `enabled`: the pages of this library                                   |
| `allowed_urls`               | where a person may be sent; `http://localhost` stands for every port   |
| `browser_sign_in_url`        | your page with `<SignIn />`                                            |
| `browser_default_return_url` | where a person goes once signed in                                     |
| `browser_error_url`          | your page with `<FlowError />`                                         |

Do not name the sign-in page as `browser_default_return_url`: somebody who is signed in would be
sent round and round.

### 4. Install the package

In your application (to start a new one, beside `auth-engine-local`:
`cd .. && npx create-next-app@16 my-app --yes`):

```sh
cd my-app
npm install @katipwork/auth-engine-nextjs
```

### 5. Add the files

These paths are for a project without a `src` folder, with the `@/*` alias that `create-next-app`
sets up.

```sh
cat > .env.local <<EOF
AUTH_ENGINE_URL=http://localhost:8080
AUTH_ENGINE_TENANT_ID=$TENANT_ID
AUTH_ENGINE_PUBLISHABLE_KEY=$PUBLISHABLE_KEY
AUTH_ENGINE_DEV_PROXY=http://localhost:8080
EOF
```

```ts
// auth.ts: the one place for the configuration, on the server only
import { createAuthEngine } from '@katipwork/auth-engine-nextjs/server';

export const auth = createAuthEngine({
  url: process.env.AUTH_ENGINE_URL,
  tenantId: process.env.AUTH_ENGINE_TENANT_ID,
  publishableKey: process.env.AUTH_ENGINE_PUBLISHABLE_KEY,
});
```

```tsx
// app/login/page.tsx
import { SignIn, type SearchParams } from '@katipwork/auth-engine-nextjs';
import { auth } from '@/auth';

export default function Page({ searchParams }: { searchParams: SearchParams }) {
  return <SignIn auth={auth} searchParams={searchParams} />;
}
```

```tsx
// app/error/page.tsx: what went wrong where there is no flow to show it in
import { FlowError, type SearchParams } from '@katipwork/auth-engine-nextjs';
import { auth } from '@/auth';

export default function Page({ searchParams }: { searchParams: SearchParams }) {
  return <FlowError auth={auth} searchParams={searchParams} />;
}
```

```tsx
// app/account/page.tsx: a page that needs somebody signed in
import { redirect } from 'next/navigation';
import { Suspense } from 'react';
import { auth } from '@/auth';

async function signOut() {
  'use server';
  await auth.signOut();
  redirect('/login');
}

async function Account() {
  const session = await auth.getSession(); // null when nobody is signed in
  if (!session) redirect('/login');

  return (
    <main>
      <p>Signed in as {session.user_id}</p>
      <form action={signOut}>
        <button type="submit">Sign out</button>
      </form>
    </main>
  );
}

export default function Page() {
  return (
    <Suspense>
      <Account />
    </Suspense>
  );
}
```

A new application has Cache Components on, and Next.js then asks for that `<Suspense>` around
whatever a page of your own reads at each request.

With Cache Components off you may leave out the `<Suspense>`: the page then answers with a redirect
or an error status of its own. The pages of this library need none of your own, on or off.

The pages and auth-engine's `/v1/` have to be on one origin. In development a rewrite of Next.js
does that. Add the rewrite to the `next.config.ts` that you have: the two lines of `authEngine`
above the configuration, and `rewrites` inside it. Keep everything else that is there.

```ts
// next.config.ts
import type { NextConfig } from 'next';

const authEngine =
  process.env.NODE_ENV === 'development' ? process.env.AUTH_ENGINE_DEV_PROXY : undefined;

const nextConfig: NextConfig = {
  // … what you have already
  rewrites: async () =>
    authEngine ? [{ source: '/v1/:path*', destination: `${authEngine}/v1/:path*` }] : [],
};

export default nextConfig;
```

The rewrite is **for development only**. It passes on an `X-Forwarded-For` that a client wrote, and
auth-engine counts wrong passwords by it. In production a proxy divides the host; see
[Going live](#going-live).

### 6. Sign in

```sh
npm run dev
```

Open <http://localhost:3000/login> and sign in as `ada@example.com` with
`correct horse battery staple`. You end on `/account`.

When you are done: `docker rm -f -v auth-engine auth-engine-db && docker network rm auth-engine`.

## Cache Components

There is nothing to do, whether your application has `cacheComponents` on, as a new one does, or
off. With it off, a page is sent whole, and where there is no flow yet the first answer is a
redirect. With it on, each component holds its own `<Suspense>`: what is around it is prerendered,
an empty page colour stands in its place (nothing, with `layout="card"`), and the page follows in
the same answer. Then:

- A page is answered `200`, and a browser is sent on to auth-engine by the page rather than by the
  status.
- A nonce-based Content Security Policy
  [does not work](https://nextjs.org/docs/app/guides/content-security-policy) with Cache
  Components. That is so for all of Next.js.

## The other pages

Each page is one component on one file, and one setting of the Tenant that names it. Add the
settings with the `PATCH` of step 3. Use the origin of your own pages.

A page is drawn from the flow that auth-engine holds. Without `?flow=` in its address it sends the
browser to begin one. The invitation page is the exception: it begins none.

### A second tab

A person may have the sign-in or the sign-up page open in two tabs and sign in in one of them.
Reloading the other tab takes them where that tab was headed,
or back to the application that sent them, and they do not see its form again. auth-engine makes
the choice, and you set nothing up. The form stays if they have been signed out again, or if the
application wants a newer sign-in than the one they have.

### Signing up

```tsx
// app/signup/page.tsx
import { SignUp, type SearchParams } from '@katipwork/auth-engine-nextjs';
import { auth } from '@/auth';

export default function Page({ searchParams }: { searchParams: SearchParams }) {
  return <SignUp auth={auth} searchParams={searchParams} />;
}
```

Tenant setting: `browser_sign_up_url`. Without it auth-engine answers `not_found`.

The Tenant needs a **sender** for email or SMS (see [Codes](#codes-by-email-and-sms)): the address
or number is proved before the person is signed in.

| The Tenant sets                             | The page offers                         |
| ------------------------------------------- | --------------------------------------- |
| `identifier_kinds` with `email`             | an email address with a password        |
| also `email_code_sign_in: "enabled"`        | an email address without one            |
| `identifier_kinds` with `phone`             | a phone number, with no password        |
| `sign_up: "closed"` (it is `open` if unset) | no form: it says that sign-up is closed |

- `<SignIn />` draws "No account yet? Sign up" once the Tenant has the setting, and `<SignUp />`
  draws "Already have an account? Sign in".
- The page also asks for the [Traits](#a-name-a-date-of-birth-and-other-traits) of your schema.
- An address that has an account looks like a new one, and is sent no code. Only a Tenant that set
  `enumeration_protection` to `disabled` is told that it has one.
- auth-engine takes 20 registrations an hour from one address, and 10 requests that could send an
  SMS, unless the Tenant's limits say otherwise. See [Going live](#going-live).
- The flow does not say which way was taken. After a refused or taken email address, a check by
  Turnstile that did not go through, and "Use another email", the person is on the form with the
  password, also where they had asked for none.

### A name, a date of birth and other Traits

A Tenant describes what it keeps about its users, the **Traits**, with a JSON Schema. `<SignUp />`
draws a field for each, and you write no field in your application.

Set the schema with the Secret Key, from your own machine or your backend. `$API` and `$SECRET_KEY`
are those of [step 2](#2-make-a-tenant).

```sh
curl -sf -X PUT $API/admin/tenant/traits-schema \
  -H "X-Auth-Engine-Key: $SECRET_KEY" -H 'Content-Type: application/json' \
  -d '{"schema": {
         "type": "object",
         "properties": {
           "first_name": {"type": "string", "title": "First name", "x-order": 1},
           "birthdate": {"type": "string", "format": "date", "title": "Date of birth", "x-order": 2},
           "shirt_size": {"type": "string", "enum": ["S", "M", "L"], "x-order": 3}
         },
         "required": ["first_name"]
       },
       "user_managed": ["first_name", "birthdate", "shirt_size"]}'
```

That is all: the sign-up page now has a text field, a date field and a choice.

- **`user_managed`** names the Traits that a person may give. A page draws these and no others. A
  required Trait that is not among them leaves nobody able to sign up.
- **`x-order`** orders the fields. A field with no number stands after the numbered ones, sorted by
  its name. All of them are under the email address, password or phone number.
- **Anybody can read what your sign-up page draws**, without signing in: the names and `title` of
  these Traits, their `description`, choices, `default`, `pattern` and limits. Keep notes for your
  team out of them.

To name a field or a value, or to say a line under a field, in your own words, give `traits` to
`createAuthEngine`. A string holds for both languages:

```ts
traits: {
  first_name: { label: { en: 'First name', th: 'ชื่อ' } },
  shirt_size: {
    label: 'ไซซ์เสื้อ',
    description: { en: 'For the member gift', th: 'สำหรับของขวัญสมาชิก' },
    choices: { S: { en: 'Small', th: 'เล็ก' } },
  },
},
```

A field without words shows the `title` of the schema, or else its name made readable
(`shirt_size` as "Shirt size"). A value without words shows as it is.

| In the schema                            | On the sign-up page                                         |
| ---------------------------------------- | ----------------------------------------------------------- |
| `"type": "string"`                       | a text field; `email` and `uri` have their own              |
| `"format": "date"`                       | the date field of the browser                               |
| `"format": "date-time"`                  | a text field, with a line that says how to write the offset |
| `"type": "number"` or `"integer"`        | a number field, with `minimum`, `maximum` and `multipleOf`  |
| `enum`                                   | a choice, empty to begin with                               |
| `"type": "boolean"`                      | a tick box                                                  |
| the same, required                       | a choice of yes and no                                      |
| the same, required, with `"const": true` | a tick box that has to be ticked, as for terms              |

- `description` stands under the field, and `default` is its first value. Your words for the
  description come before that of the schema, and may be given where the schema has none. A language
  that you give no words for shows that of the schema, or no line.
- A `pattern` is given to the browser only where it is anchored with `^` and `$`, a browser can
  read it, and it has no `\s` or `\S`, which mean more signs there. auth-engine holds every value to
  the whole schema whatever the browser did.
- A value that auth-engine refuses gets its message under the field, and the person finds their
  other values still there, all but the password. auth-engine says that a value is wrong and not
  why, so the words come from the field.
- A date is chosen in the browser's own date picker.
- A required list or object cannot be in a form. The page then says that signing up is not
  available, keeps the [provider](#google-github-and-other-providers) buttons, and your server's log
  names the Trait.
- What was typed for a Trait is not carried over to another way of signing up, as an email address
  or a phone number is.
- A person changes these later on [the account page](#changing-them-later).

**Somebody who signs up with a provider, or whose account is older than the requirement,** has no
value for it. To ask them for it when they next sign in, set the Tenant's `required_traits_at_sign_in`:

```sh
curl -sf -X PATCH $API/admin/tenant/configuration \
  -H "X-Auth-Engine-Key: $SECRET_KEY" -H 'Content-Type: application/json' \
  -d '{"required_traits_at_sign_in": "enabled"}'
```

After signing in, by any way and also on the way to another application, they see "A little more
about you" with only those fields. There is no page to add. **Set it only once your pages run
version 0.2.0 of this library or newer:** an older one cannot draw the step.

### Changing them later

A person changes their Traits on [the account page](#the-account-page), under "Personal details".
The fields, their look and the words of `traits` are those of the sign-up, with these differences:

- Each field shows what the person has. **The `default` of the schema is not filled in**: it would
  look saved and is not.
- **A boolean is a choice of yes and no**, required or not.
- A stored value that is no longer among the choices stays shown and chosen. auth-engine holds all
  of the Traits to the schema when they are saved, so the person has to pick another before anything
  is saved. The same holds for any value that the schema no longer takes. Where the date field of
  the browser cannot show the stored text, it is empty, and a date has to be picked.
- An optional field can be emptied, which removes the Trait. A date has a button for it.
- A field that the person did not touch is not changed, so what your backend wrote meanwhile stays.

### The account page

`<Settings />` is the page on which a signed-in person changes their account: their Traits, email
addresses and phone numbers, password, authenticator app and recovery codes, linked accounts, the
devices they are signed in on, and the applications they allowed. It is one page with a menu. A row
is there only where there is something to show or to do, which the settings of the Tenant decide.

```tsx
// app/settings/page.tsx
import { Settings, type SearchParams } from '@katipwork/auth-engine-nextjs';
import { auth } from '@/auth';

export default function Page({ searchParams }: { searchParams: SearchParams }) {
  return <Settings auth={auth} searchParams={searchParams} />;
}
```

Tenant setting: `browser_settings_url`. Without the setting, the page says that the account page is
not available, and your server's log says why.

Somebody who is not signed in is asked to sign in first, and comes back. To link to it:

```tsx
<a href={auth.settingsUrl()}>Account settings</a>
```

It takes a `language`, and no `returnTo`. Use a plain `<a>`, not `next/link`. The address goes to
auth-engine, which answers `not_found` where the setting is not there: where that may be so, link to
your own page instead, as in `<a href="/settings">`.

- Which part is shown is in the address, as `section`, with `form` beside it for a form inside a
  part. Pass the page's `searchParams` to `<Settings />` as they are.
- Some changes need a recent sign-in. The page then asks the person to confirm that it is them, by
  a way that their account has, and does the change with no second press. Somebody who has no such
  way is told to sign out and sign in again.
- A form that is sent once it has expired, or after somebody else signed in, changes nothing. It
  lands on your page with `<FlowError />`, which asks somebody who is signed in to open the page
  again.
- A device is named by its browser and system, as its `User-Agent` says them.
- Dates are written in the time zone of your server, unless the option `timeZone` of
  `createAuthEngine` names another.

### A forgotten password

```tsx
// app/forgot-password/page.tsx
import { Recovery, type SearchParams } from '@katipwork/auth-engine-nextjs';
import { auth } from '@/auth';

export default function Page({ searchParams }: { searchParams: SearchParams }) {
  return <Recovery auth={auth} searchParams={searchParams} />;
}
```

Tenant setting: `browser_recovery_url`. The Tenant needs a sender for email.

- The one page asks for the link and, once it is opened, takes the new password. Then the person is
  on the sign-in page, which says so, and every Session they had has ended.
- An address with no account is answered as one that has, unless the Tenant set
  `enumeration_protection` to `disabled`.
- "Forgot password?" is on `<SignIn />` once the setting is there and `identifier_kinds` has
  `email`.
- A link is sent to an address at most once in five minutes. The page says so and counts nothing
  down.
- auth-engine takes 20 requests an hour from one address for each of the two steps.

### An invitation

```tsx
// app/invitation/page.tsx
import { AcceptInvitation, type SearchParams } from '@katipwork/auth-engine-nextjs';
import { auth } from '@/auth';

export default function Page({ searchParams }: { searchParams: SearchParams }) {
  return <AcceptInvitation auth={auth} searchParams={searchParams} />;
}
```

Tenant setting: `browser_invitation_url`. The link of the invitation email leads here, and the
person chooses a first password. Opened by itself the page says to open the link of the email.

### Codes by email and SMS

No page to add: `<SignIn />` offers what the Tenant has turned on.

| Way in        | Offered when                                                   |
| ------------- | -------------------------------------------------------------- |
| code by email | `email_code_sign_in` is `enabled` and `email` is an identifier |
| code by SMS   | `identifier_kinds` has `phone`                                 |

- **A sender.** Email goes through the Tenant's SMTP or HTTP Sender. SMS goes through its HTTP
  Sender only, to the numbers that `sms_allowed_prefixes` allows, such as `["+66"]`.
- The email also has a link. It leads to auth-engine at `/v1/` on your origin, and on to the
  sign-in page, which asks for a click before it signs anybody in.
- **Phone numbers.** auth-engine takes `+66812345678` only. With `defaultCountry: 'TH'` a script
  turns `081 234 5678` into that form. The numbering rules, about 45 kB compressed, are fetched only
  where a phone number is asked for.
- The flow does not say which way an answer is about. A wait after an email address was sent is
  shown on the password form, also when a code was asked for.

### The second step

No page to add either. After the first step `<SignIn />` asks for what the account needs.

| The Tenant sets                        | What the person is asked for                                               |
| -------------------------------------- | -------------------------------------------------------------------------- |
| `second_factor_policy: "required"`     | to add an authenticator app: a QR code and its key, then 10 Recovery Codes |
| (an account that has a Second Factor)  | a code of the app, or a Recovery Code and then what becomes of the app     |
| `required_identifier_kinds: ["phone"]` | a phone number that the account lacks, and the code sent to it             |
| `required_identifier_kinds: ["email"]` | the same for an email address                                              |

A kind has to be in `identifier_kinds` too, and needs a sender. Where somebody else holds the
address or number that is typed, no code is sent to it, and the page does not say so. A sign-in that
waits at this step ends after ten minutes or five wrong codes, and the first step says so.

A Recovery Code is for a person who has lost their app. It is spent, auth-engine sends them an
email about it where their account has an address, and no Session starts until they choose:

| Choice                          | Offered                             | What follows                                    |
| ------------------------------- | ----------------------------------- | ----------------------------------------------- |
| Set up a new authenticator app  | `second_factor_policy` is not `off` | a new QR code, then 10 new Recovery Codes       |
| Stop using an authenticator app | `second_factor_policy` is `off`     | the Second Factor is removed                    |
| Keep the app I have             | always                              | one new Recovery Code in place of the one spent |

A person who leaves before choosing has still spent the code.

- The QR code is an SVG drawn by your server, so its secret goes to no other service.
- The secret and the Recovery Codes are in the HTML of their page, and in the data that React sends
  with it. They are in no address, and nothing writes them to a log. Do not log the bodies of these
  pages.
- The Recovery Codes are shown until the person ticks the box and goes on, on a reload too.
- The pages are answered `no-store`, and a script loads them again should the browser bring one
  back. **Without a script** Chromium still showed the Recovery Codes to somebody who went back.
- A refused code, of the app or a Recovery Code, is told on the form of the app, because the flow
  does not say which form it was typed in.

## Configuration

`createAuthEngine` takes these. It is for the server only.

| Option              | What it holds                                                                                   |
| ------------------- | ----------------------------------------------------------------------------------------------- |
| `url`               | the address of auth-engine as **your server** reaches it, without `/v1`. Required               |
| `tenantId`          | the id of the Tenant, `tnt_…`. Required                                                         |
| `publishableKey`    | the Publishable Key, `pk_…`. A Secret Key is refused. Required                                  |
| `browserUrl`        | the origin at which a **browser** reaches auth-engine, only where that is not the page's origin |
| `language`          | `'en'` or `'th'`; without it, the Tenant's default                                              |
| `appName`           | the name of your application, shown above the heading as given                                  |
| `logo`              | an image above the name: a path of your application, or an http or https address                |
| `defaultCountry`    | the country of a phone number without `+`, such as `'TH'`                                       |
| `timeZone`          | the zone that dates are written in, such as `'Asia/Bangkok'`; without it, your server's         |
| `providers`         | names, icons and order of the [provider](#google-github-and-other-providers) buttons            |
| `traits`            | your words for the fields of [Traits](#a-name-a-date-of-birth-and-other-traits)                 |
| `turnstileSiteKey`  | the site key of the Tenant's [Turnstile](#turnstile) widget                                     |
| `signOut`           | what [`<SignOut />`](#signing-out-of-another-application) signs a person out of                 |
| `trustForwardedFor` | `true` where a proxy in front of your application writes `X-Forwarded-For`; see below           |

Each component takes `auth`, `searchParams` and, if you like, `layout`; see [The look](#the-look).

Instead of the rewrite of step 5, `browserUrl: 'http://localhost:8080'` runs the pages and
auth-engine on two ports of `localhost`. The links in emails do not open then.

## Reading the Session and signing out

`auth.getSession()` gives `{ user_id, authenticated_at, methods }`, or `null` when nobody is signed
in. It asks auth-engine every time. When auth-engine cannot say, it throws `AuthEngineError`: that
is not the same as signed out.

`auth.signOut()` ends the Session and removes the cookie. Call it from a Server Action or a route
handler. When the Session cannot be ended it throws and keeps the cookie.

**Links of your own** begin a flow. Use a plain `<a>`, not `next/link`: a link that is fetched
ahead begins flows, and auth-engine limits how many an address may begin.

```tsx
<a href={auth.signInUrl({ returnTo: 'https://app.example.com/cart', language: 'th' })}>Sign in</a>
```

`auth.signUpUrl()` and `auth.recoveryUrl()` take the same. `returnTo` is where the person goes
once signed in. It has to be one of the Tenant's `allowed_urls`, in full, and without it they go to
`browser_default_return_url`.

The session cookie is `Secure`, so the pages need HTTPS. Browsers make an exception for
`http://localhost`, though not all of them do.

**Take care with `next dev`.** A development server streams React's debugging data to the browser,
and that data can hold what a server component read from the cookies. With the packages installed
as above, the Session token was not seen there; with packages linked from their sources, or code of
your own that reads the cookie, it can be (tried with Next.js 16.5.3). A production build does not
do this. Do not use real accounts with a development server.

## Going live

### One host behind a proxy

The pages and auth-engine's `/v1/` share one host, and a proxy divides it. Send `/v1/` to the
public listener of auth-engine (`AUTH_ENGINE_PUBLIC_LISTEN_ADDR`), which leaves out the Admin and
Management API, and name the proxy in `AUTH_ENGINE_TRUSTED_PROXIES`. Your application must have no
route under `/v1/`. Leave `browserUrl` unset, and set the Tenant's pages and `allowed_urls` to your
real origin.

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

`$host` has no port; on a port other than 443 use `$http_host`.

### Access logs

The link in an email is an address under `/v1/tenants/…/browser/link/` with a secret in its path,
which lets whoever holds it go on with the sign-in or set the password. Keep the access logs of
your proxy from writing that path down.

### `X-Forwarded-For`

auth-engine counts wrong passwords, registrations and messages by the visitor's address. It gets it
from your proxy, for everything the browser posts to `/v1/`, and believes it only from the networks
in `AUTH_ENGINE_TRUSTED_PROXIES`. With more proxies in front, append
(`$proxy_add_x_forwarded_for`) and name them all there.

The answers of the consent and sign-out pages are sent by your server. Set
`trustForwardedFor: true` so that it passes the address on, **and name your Next.js server too in
`AUTH_ENGINE_TRUSTED_PROXIES`**, or auth-engine does not believe it. Set it only behind a proxy that writes
the header, with no way around it: otherwise a client chooses its own address. Without it those
answers are all counted as your server. `false` says that you chose this; leaving it out writes one
warning to the log in production.

### Headers and the Content Security Policy

The library cannot set a header of your pages.

- **`Cache-Control`:** nothing to do. The pages are rendered for each request and answered
  `no-store`. Do not put a cache in front that ignores it.
- **`Referrer-Policy`:** the browser's default is enough. Do not set `no-referrer` for these pages,
  which hides the `Origin` that auth-engine checks. Nor `unsafe-url`.
- **Framing:** do not let another page frame the consent and sign-out pages:
  `Content-Security-Policy: frame-ancestors 'none'`.
- **`form-action`:** if your policy has it, it has to allow every address that a form and the
  redirects after it can reach, since some browsers, Chrome among them, apply it to redirects too:
  - `'self'`, and the origin of `browserUrl` where it is set;
  - the origin of every address a flow returns to;
  - for another application, and the consent and sign-out pages: the origin of auth-engine's public
    URL (`AUTH_ENGINE_PUBLIC_URL`), and of each redirect address and `post_logout_redirect_uris` of
    your Clients;
  - with providers: the origin of auth-engine's public URL, and of the page each provider signs
    people in at, such as `https://accounts.google.com` and `https://github.com`, and of any other
    it sends the browser on to without stopping.
- **`img-src`** needs `'self'`: the mark of Google is a picture served with your stylesheets.
- For Turnstile, see below.

## Turnstile

A Tenant can guard asking for a code, registering and asking for a reset link with
[Cloudflare Turnstile](https://developers.cloudflare.com/turnstile/). Give the pages the site key
of the widget, which is public:

```ts
turnstileSiteKey: process.env.TURNSTILE_SITE_KEY,
```

The secret key of the same widget goes to the Tenant, not to your application:

```sh
curl -sf -X PATCH $API/admin/tenant/configuration -H "X-Auth-Engine-Key: $SECRET_KEY" -H "$json" \
  -d '{"captcha": {"secret_key": "…",
                   "operations": ["sign_in_code", "registration", "new_code", "reset_request"]}}'
```

Add the hosts of your pages to the widget in Cloudflare's dashboard.

- Without `turnstileSiteKey` a guarded way is left out, and your server's log names the option.
- The site key has to belong to the Tenant's secret. `createAuthEngine` refuses an auth-engine
  Secret Key and the test secrets that Cloudflare publishes; it cannot tell your own Turnstile
  secret from a site key, so take care.
- **A script is needed** for a guarded form. Without one it says so in place of its button.
  Provider buttons are not guarded.
- A press before the check is done waits for it, unless the person changes a field or presses
  something else. A sent form is held for a minute, since Cloudflare takes a token once.
- On a guarded form the visitor's browser talks to `challenges.cloudflare.com`, and auth-engine
  sends Cloudflare the token and the visitor's address. Say so in your privacy notice if you need
  to.
- For tests, Cloudflare publishes
  [site and secret keys](https://developers.cloudflare.com/turnstile/troubleshooting/testing/).
- A Content Security Policy needs `script-src https://challenges.cloudflare.com` and
  `frame-src https://challenges.cloudflare.com`. With a nonce, the script takes the nonce of the
  first script of the page that has one.

## Google, GitHub and other providers

While the Tenant has a Sign-in Provider, `<SignIn />` and `<SignUp />` draw a "Continue with …"
button for each, above the other ways. Somebody new gets an account and somebody who has one is
signed in. A closed sign-up offers no new account.

The deployer of auth-engine sets `AUTH_ENGINE_PUBLIC_URL`, and the Tenant adds the provider:

```sh
curl -sf -X PUT $API/admin/tenant/configuration/sign-in-providers/google \
  -H "X-Auth-Engine-Key: $SECRET_KEY" -H "$json" \
  -d '{"client_id": "…", "client_secret": "…"}'
```

`google` and `github` are those two. Any other name is an OpenID Connect provider and takes its
`issuer` as well. At the provider, register the `sign_in_callback_url` that the Tenant's
configuration shows.

```ts
providers: {
  google: { label: 'Google Workspace' }, // the mark stays
  line: { label: 'LINE', icon: '/line.svg' },
  github: {}, // named only for its place
},
```

- The buttons come in the order of the names in `providers`, then Google, GitHub and the others.
- `label` takes the place of the name. `icon` is what `logo` can be, shown 20 pixels square;
  `google` and `github` have their own marks and take none.
- The buttons follow the look of the page and not Google's own, so compare them with
  [Google's branding rules](https://developers.google.com/identity/branding-guidelines).
- An email address that has an account already, where auth-engine does not link the two, is told
  to sign in as before. Your application can link the provider afterwards with auth-engine's User
  API; these pages have no screen for it.
- A refused client id or secret, or no `AUTH_ENGINE_PUBLIC_URL`, shows as "not available", and
  your server's log names it. At signing in, an account that may not be used, such as a suspended
  one, is told as a wrong password.
- Nothing typed in the form goes through the provider, so a user made there has no Traits. A
  Tenant can [ask for the required ones at sign-in](#a-name-a-date-of-birth-and-other-traits).
- **Tried with Google**, with a real account and auth-engine 0.5.0. GitHub and other providers were
  not tried with a real account. The tests use a provider of their own.

## Another application, consent and sign-out

For a Tenant that is an OAuth2 provider (`oauth2_provider: "enabled"`): people sign in to another
application at your pages, and that application needs only an OpenID Connect library. auth-engine's
documentation says how to register it. Where a flow is for an application, the first step says "to
continue to …", and the steps that auth-engine allows offer "Cancel".

### Consent

```tsx
// app/consent/page.tsx
import { Consent, type SearchParams } from '@katipwork/auth-engine-nextjs';
import { auth } from '@/auth';

export default function Page({ searchParams }: { searchParams: SearchParams }) {
  return <Consent auth={auth} searchParams={searchParams} />;
}
```

Tenant settings: `oauth2_consent_url`, and the origin of this page in `allowed_urls`; without it
auth-engine refuses the press of a button. A Client registered with `skip_consent` needs no page.

- The page says which application asks and what it gets: words for `openid`, `email`, `phone` and
  `offline_access`, and any other scope by name. "Remember this" is ticked to begin with.
- Only a press grants anything, except where the person has a remembered answer for the request.
- The answer is a Server Action of the library: your server sends the person's Session and the
  Publishable Key. No Secret Key is used, and the Session token is not in the page.
- An `audience` that an application asks for is not shown, and a consent given here is given to it
  too. Register only audiences it may have without asking.
- The language is `language`, or the Tenant's default.
- No page of this library takes a consent back.
- "Use another email" in an application's sign-in goes back to the password form.

### Signing out of another application

```tsx
// app/logout/page.tsx
import { SignOut, type SearchParams } from '@katipwork/auth-engine-nextjs';
import { auth } from '@/auth';

export default function Page({ searchParams }: { searchParams: SearchParams }) {
  return <SignOut auth={auth} searchParams={searchParams} />;
}
```

Tenant setting: `oauth2_logout_url`.

| `signOut`                | The page                                                 | What ends                                                                                         |
| ------------------------ | -------------------------------------------------------- | ------------------------------------------------------------------------------------------------- |
| `'everything'` (default) | asks: "Sign out" or "Stay signed in"                     | on "Sign out", the Session here and of the applications entered with this account in this browser |
| `'application'`          | says the person is still signed in here, with a way back | nothing: the application that asked has ended its own session                                     |

Choose `'everything'` for applications of your own, and `'application'` for somebody else's. It can
be chosen for each client id:

```ts
signOut: { default: 'everything', clients: { oac_…: 'application' } },
```

- Give each Client a `backchannel_logout_uri`. An application learns of a sign-out only by the
  token sent there.
- Register `post_logout_redirect_uris`, and have the application send `post_logout_redirect_uri`
  with `id_token_hint`, so that the person ends up back there. Without it the person ends on the
  sign-out page itself, also after a button that says "Back to …".
- Only a press answers. A post that does not come from the page's own host is refused.
- A Server Action belongs to the build that drew it: a page left open across a deployment fails on
  a press, and servers built separately need one `NEXT_SERVER_ACTIONS_ENCRYPTION_KEY`.
- The page is in the first of the application's `ui_locales` that it has.

On the consent and sign-out pages, set `frame-ancestors` and `trustForwardedFor` as in
[Going live](#going-live).

## The look

A component draws the whole page: the page colour (`--ae-color-page`) and one card, at most 420px
wide, in the middle. Where its container is 480px or narrower the card fills it. On a page with a
header of your own, ask for the card only:

```tsx
<SignIn auth={auth} searchParams={searchParams} layout="card" />
```

| `layout`           | What is drawn                                            |
| ------------------ | -------------------------------------------------------- |
| `'page'` (default) | the whole window, with the card in it                    |
| `'card'`           | the card; nothing around it, and `body` is left as it is |

In layout `'page'` the stylesheet takes away the margin of `body`. A style of your own for `body`
wins, except one in a cascade layer that the browser meets before this stylesheet. Then name the
layer of this library first: `@layer ae-page, base;`.

`logo` and `appName` stand above the heading. The logo is 44px high (`--ae-size-logo`) and has no
alternative text, so give `appName` too where the picture does not say the name. The same image is
used in light and dark. An image at another address is fetched from there by each visitor's
browser.

The components use Noto Sans Thai and Noto Sans where the machine has them. No font is downloaded.
To use your own, load it with [`next/font`](https://nextjs.org/docs/app/api-reference/components/font)
and set `--ae-font-family`. Colours, sizes and dark mode are set with the properties of
[`@katipwork/auth-engine-tokens`](https://github.com/katipwork/auth-engine-ui/tree/main/packages/tokens).

## What it does not do

- The device page of auth-engine's OAuth2 provider.
- The Pages Router, Next.js 15 and older, and a `basePath` in the Next.js configuration.
- Sign in on another host than auth-engine's `/v1/`. An application elsewhere signs people in
  through auth-engine's OAuth2 provider.
- Give the Session token to a script, or take a Secret Key.

## When something is not set up

| What you see                                   | Check                                                                                                                                                                 |
| ---------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| auth-engine answers `not_found` in the browser | `browser_flows` is `enabled`, `tenantId`, the setting that names the page, and that `/v1/` on your origin reaches auth-engine, with `AUTH_ENGINE_TRUSTED_PROXIES` set |
| every page "has expired"                       | one origin, HTTPS (or `localhost`), cookies, and that `tenantId` and `publishableKey` are of one Tenant                                                               |
| "Your account page is not available"           | your server's log: the setting `browser_settings_url`                                                                                                                 |
| "Signing in is not available"                  | your server's log: the Publishable Key, `session_cookie`, a sender that is not set up, or an auth-engine with no Browser Flows, which the log says                    |
| the error page                                 | your server's log: such as a `returnTo` that is not in `allowed_urls`                                                                                                 |

Licence: Apache-2.0. See [the repository](https://github.com/katipwork/auth-engine-ui).
