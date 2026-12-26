// Starts everything the browser tests need, and returns what stops it again.
import { randomBytes } from 'node:crypto';
import { settle, startAuthEngine } from './docker.js';
import { setupFlows } from './flows.js';
import { freePort, startExample, startProxy } from './processes.js';
import { createTenant } from './tenants.js';

export const password = 'correct horse battery staple';
// Of their own for every test: auth-engine sends an address or a number one code a minute.
const coded = [
  'code',
  'link',
  'twice',
  'other',
  'followed',
  'wrong',
  'wait',
  'keyboard',
  'light',
  'dark',
];
const numbers = ['+66812340001', '+66812340002', '+66812340003', '+12133734253'];
export const brandName = 'Tea <b>House</b> & Co';
export const longBrandName = 'Extraordinarily'.repeat(6);

export default async function setup() {
  const stops: (() => Promise<unknown>)[] = [];
  const stop = async () => {
    await settle(stops.splice(0));
  };

  try {
    const engine = await startAuthEngine();
    stops.push(engine.stop);

    const sender = {
      email_sender: 'http',
      http_sender: { url: engine.senderUrl, secret: randomBytes(32).toString('hex') },
    } as const;
    const phones = { sms_allowed_prefixes: ['+66', '+1'], ...sender };
    const codes = { email_code_sign_in: 'enabled', ...sender } as const;

    const tenant = async (
      configuration: Parameters<typeof createTenant>[2],
      names = ['ada', 'grace'],
      tenantName?: string,
    ) => {
      const created = await createTenant(
        engine.url,
        engine.instanceCredential,
        configuration,
        tenantName,
      );
      const users: Record<string, string> = {};
      for (const name of names) {
        users[name] = await created.createUser(`${name}@example.com`, password);
      }
      return { ...created, users };
    };
    const cookieMode = await tenant({ session_cookie: 'enabled' });
    const noCookie = await tenant({ session_cookie: 'disabled' });
    // Of its own, so that its wrong passwords make nobody else wait.
    const limited = await tenant({ session_cookie: 'enabled' });
    // Also the one where no SMS may be sent.
    const thai = await tenant(
      {
        session_cookie: 'enabled',
        default_language: 'th',
        identifier_kinds: ['email', 'phone'],
        ...phones,
        ...codes,
      },
      ['ada', 'message'],
    );
    await thai.limit({ sms_daily_cap: 0 });
    const byCode = await tenant(
      { session_cookie: 'enabled', identifier_kinds: ['email', 'phone'], ...phones, ...codes },
      coded,
    );
    for (const number of numbers) await byCode.createPhoneUser(number);
    const phoneOnly = await tenant(
      { session_cookie: 'enabled', identifier_kinds: ['phone'], ...phones },
      [],
    );
    await phoneOnly.createPhoneUser('+66812340004');
    const forged = await tenant({ session_cookie: 'enabled' });
    const secondFactor = await tenant({
      session_cookie: 'enabled',
      second_factor_policy: 'required',
      ...codes,
    });
    const both = {
      identifier_kinds: ['email', 'phone'] as ('email' | 'phone')[],
      ...phones,
      ...codes,
    };
    const signUp = await tenant({ session_cookie: 'enabled', ...both });
    const signUpUnprotected = await tenant({
      session_cookie: 'enabled',
      enumeration_protection: 'disabled',
      ...both,
    });
    await signUpUnprotected.createPhoneUser('+66812340005');
    const signUpClosed = await tenant({ session_cookie: 'enabled', sign_up: 'closed' });
    // The one that a test closes while its page is open.
    const signUpClosing = await tenant({ session_cookie: 'enabled', ...sender });
    // Phone numbers only, and a Second Factor for every account.
    const secondPhone = await tenant(
      {
        session_cookie: 'enabled',
        identifier_kinds: ['phone'],
        second_factor_policy: 'required',
        ...phones,
      },
      [],
    );
    // Of their own, so that their wrong codes make nobody else wait.
    const secondLimited = await tenant({
      session_cookie: 'enabled',
      second_factor_policy: 'required',
    });
    const secondNoCookie = await tenant({
      session_cookie: 'disabled',
      second_factor_policy: 'required',
    });
    // A name that is long in an otpauth address, since every Thai letter is nine characters there.
    const secondThai = await tenant(
      { session_cookie: 'enabled', second_factor_policy: 'required', default_language: 'th' },
      undefined,
      'ร้านใบชาคัดมือจากดอยสูง',
    );
    const needsPhone = {
      identifier_kinds: ['email', 'phone'] as ('email' | 'phone')[],
      required_identifier_kinds: ['phone'] as 'phone'[],
      ...phones,
    };
    const identifier = await tenant({ session_cookie: 'enabled', ...needsPhone });
    const enrolThenIdentifier = await tenant({
      session_cookie: 'enabled',
      second_factor_policy: 'required',
      ...needsPhone,
    });
    const needsEmail = await tenant(
      {
        session_cookie: 'enabled',
        identifier_kinds: ['email', 'phone'],
        required_identifier_kinds: ['email'],
        ...phones,
      },
      [],
    );
    // Every test adds and registers from one address, more often than a person would.
    for (const created of [
      identifier,
      enrolThenIdentifier,
      needsEmail,
      secondFactor,
      noCookie,
      phoneOnly,
      signUp,
      signUpUnprotected,
      signUpClosing,
    ]) {
      await created.limit({
        rate_limits: {
          registration_by_client_address: 1000,
          sms_by_client_address: 1000,
          verification_by_client_address: 1000,
          new_code_by_client_address: 1000,
        },
      });
    }
    await noCookie.configure(sender);

    // Every test of the reset makes a User of its own: an address is sent one link in five
    // minutes. They all ask from one address, more often than a person would.
    const reset = await tenant({ session_cookie: 'enabled', ...sender }, []);
    // Tells of an unknown address. Also the one whose minimum length a test changes.
    const open = await tenant(
      { session_cookie: 'enabled', enumeration_protection: 'disabled', ...sender },
      [],
    );
    for (const created of [reset, open]) {
      await created.limit({
        rate_limits: { reset_request_by_client_address: 1000, reset_token_by_client_address: 1000 },
      });
    }

    const app = async (
      url: string,
      publishableKey: string,
      { trust = true, env = {} }: { trust?: boolean; env?: Record<string, string> } = {},
    ) => {
      const server = await startExample({
        AUTH_ENGINE_URL: url,
        AUTH_ENGINE_PUBLISHABLE_KEY: publishableKey,
        AUTH_ENGINE_TRUST_FORWARDED_FOR: `${trust}`,
        ...env,
      });
      stops.push(server.stop);
      const proxy = await startProxy(server.port);
      stops.push(proxy.stop);
      return { origin: `http://localhost:${proxy.port}`, direct: server.port };
    };

    const main = await app(engine.url, cookieMode.publishableKey);
    process.env['E2E_URL'] = main.origin;
    const apps = {
      E2E_COOKIE_OFF_URL: await app(engine.url, noCookie.publishableKey),
      E2E_UNTRUSTED_URL: await app(engine.untrustingUrl, cookieMode.publishableKey),
      E2E_LIMITED_URL: await app(engine.url, limited.publishableKey),
      E2E_THAI_URL: await app(engine.url, thai.publishableKey),
      // Told of no proxy, and reached without one.
      E2E_NO_PROXY_URL: await app(engine.url, forged.publishableKey, { trust: false }),
      E2E_BRAND_URL: await app(engine.url, cookieMode.publishableKey, {
        env: { EXAMPLE_APP_NAME: brandName, EXAMPLE_LOGO: '/logo.svg' },
      }),
      // One long word, and a picture far wider than the card.
      E2E_LONG_BRAND_URL: await app(engine.url, cookieMode.publishableKey, {
        env: { EXAMPLE_APP_NAME: longBrandName, EXAMPLE_LOGO: '/logo-wide.svg' },
      }),
      E2E_SECOND_FACTOR_URL: await app(engine.url, secondFactor.publishableKey),
      E2E_CODE_URL: await app(engine.url, byCode.publishableKey, {
        env: { EXAMPLE_DEFAULT_COUNTRY: 'TH' },
      }),
      // Phone numbers only, and no default country.
      E2E_PHONE_URL: await app(engine.url, phoneOnly.publishableKey),
      E2E_SECOND_PHONE_URL: await app(engine.url, secondPhone.publishableKey),
      E2E_SECOND_LIMITED_URL: await app(engine.url, secondLimited.publishableKey),
      E2E_SECOND_COOKIE_OFF_URL: await app(engine.url, secondNoCookie.publishableKey),
      E2E_SECOND_UNTRUSTED_URL: await app(engine.untrustingUrl, secondFactor.publishableKey),
      E2E_SECOND_THAI_URL: await app(engine.url, secondThai.publishableKey, {
        env: { EXAMPLE_APP_NAME: brandName },
      }),
      E2E_IDENTIFIER_URL: await app(engine.url, identifier.publishableKey, {
        env: { EXAMPLE_DEFAULT_COUNTRY: 'TH' },
      }),
      E2E_NEEDS_EMAIL_URL: await app(engine.url, needsEmail.publishableKey),
      E2E_ENROL_IDENTIFIER_URL: await app(engine.url, enrolThenIdentifier.publishableKey),
      E2E_SIGNUP_URL: await app(engine.url, signUp.publishableKey, {
        env: { EXAMPLE_DEFAULT_COUNTRY: 'TH' },
      }),
      E2E_NO_PAGES_URL: await app(engine.url, signUp.publishableKey, {
        env: { EXAMPLE_NO_PAGES: 'true' },
      }),
      E2E_UNPROTECTED_URL: await app(engine.url, signUpUnprotected.publishableKey, {
        env: { EXAMPLE_DEFAULT_COUNTRY: 'TH' },
      }),
      E2E_CLOSED_URL: await app(engine.url, signUpClosed.publishableKey, {
        env: { EXAMPLE_NO_PAGES: 'true' },
      }),
      E2E_CLOSING_URL: await app(engine.url, signUpClosing.publishableKey, {
        env: { EXAMPLE_APP_NAME: brandName },
      }),
      E2E_RESET_URL: await app(engine.url, reset.publishableKey),
      // The same Tenant, in an application that names no pages.
      E2E_RESET_BARE_URL: await app(engine.url, reset.publishableKey, {
        env: { EXAMPLE_NO_PAGES: 'true' },
      }),
      // With a logo on another host, which is told nothing of the token.
      E2E_RESET_LOGO_URL: await app(engine.url, reset.publishableKey, {
        env: { EXAMPLE_LOGO: 'http://logo.example.test/logo.svg' },
      }),
      E2E_RESET_OPEN_URL: await app(engine.url, open.publishableKey),
      E2E_UNREACHABLE_URL: await app(
        `http://127.0.0.1:${await freePort()}`,
        cookieMode.publishableKey,
      ),
    };
    for (const [name, { origin }] of Object.entries(apps)) process.env[name] = origin;
    // The port of the application is known only now. The link keeps what the address has.
    await byCode.configure({
      sign_in_link_url: `${apps.E2E_CODE_URL.origin}/login?from=mail%20box`,
    });
    await secondFactor.configure({
      sign_in_link_url: `${apps.E2E_SECOND_FACTOR_URL.origin}/login`,
    });
    // Where the link of a verification points. It keeps what the address has.
    for (const [created, { origin }] of [
      [signUp, apps.E2E_SIGNUP_URL],
      [signUpUnprotected, apps.E2E_UNPROTECTED_URL],
      [signUpClosing, apps.E2E_CLOSING_URL],
      [secondFactor, apps.E2E_SECOND_FACTOR_URL],
      [identifier, apps.E2E_IDENTIFIER_URL],
      [enrolThenIdentifier, apps.E2E_ENROL_IDENTIFIER_URL],
      [noCookie, apps.E2E_COOKIE_OFF_URL],
    ] as const) {
      await created.configure({ verification_link_url: `${origin}/signup?from=mail%20box` });
    }
    for (const [created, { origin }] of [
      [reset, apps.E2E_RESET_URL],
      [open, apps.E2E_RESET_OPEN_URL],
    ] as const) {
      await created.configure({
        password_reset_link_url: `${origin}/reset-password?from=mail%20box`,
        invitation_link_url: `${origin}/welcome`,
      });
    }
    process.env['E2E_MESSAGES_URL'] = engine.messagesUrl;
    process.env['E2E_CODE_SECRET_KEY'] = byCode.secretKey;
    process.env['E2E_CODE_USERS'] = JSON.stringify(byCode.users);
    process.env['E2E_DIRECT_PORT'] = `${main.direct}`;
    process.env['E2E_LIMITED_DIRECT_PORT'] = `${apps.E2E_LIMITED_URL.direct}`;
    process.env['E2E_NO_PROXY_PORT'] = `${apps.E2E_NO_PROXY_URL.direct}`;
    process.env['E2E_USER_ID'] = cookieMode.users['ada']!;
    process.env['E2E_GRACE_ID'] = cookieMode.users['grace']!;
    process.env['E2E_SECRET_KEY'] = cookieMode.secretKey;
    process.env['E2E_COOKIE_OFF_SECRET_KEY'] = noCookie.secretKey;
    process.env['E2E_COOKIE_OFF_USER_ID'] = noCookie.users['ada']!;
    process.env['E2E_PUBLISHABLE_KEY'] = cookieMode.publishableKey;
    process.env['E2E_AUTH_ENGINE_URL'] = engine.url;
    // The keys of the Tenants whose Users the tests of the second step make for themselves.
    for (const [name, created] of Object.entries({
      SECOND: secondFactor,
      SECOND_PHONE: secondPhone,
      SECOND_LIMITED: secondLimited,
      SECOND_COOKIE_OFF: secondNoCookie,
      SECOND_THAI: secondThai,
      IDENTIFIER: identifier,
      ENROL_IDENTIFIER: enrolThenIdentifier,
      NEEDS_EMAIL: needsEmail,
      SIGNUP: signUp,
      CLOSING: signUpClosing,
      RESET: reset,
      RESET_OPEN: open,
    })) {
      process.env[`E2E_${name}_KEYS`] = JSON.stringify([created.publishableKey, created.secretKey]);
    }
    await setupFlows(engine, (stopping) => stops.push(stopping));
    return stop;
  } catch (error) {
    await stop().catch(console.error);
    throw error;
  }
}
