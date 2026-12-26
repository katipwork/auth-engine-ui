import { describe, expect, it } from 'vitest';
import { createAuthEngine, type AuthEngineOptions } from './server.js';

const options: AuthEngineOptions = {
  url: 'http://auth-engine:8080',
  publishableKey: 'pk_1',
  afterSignIn: '/account',
  tenantId: 'tnt_abc',
};

describe('the address that begins a sign-in', () => {
  it('is on the host of the page, in the language of the options', () => {
    expect(createAuthEngine(options).signInUrl()).toBe('/v1/tenants/tnt_abc/browser/sign-in');
    expect(createAuthEngine({ ...options, language: 'th' }).signInUrl()).toBe(
      '/v1/tenants/tnt_abc/browser/sign-in?language=th',
    );
  });

  it('takes where to return to and another language', () => {
    const auth = createAuthEngine({
      ...options,
      language: 'th',
      browserUrl: 'http://localhost:8080',
    });

    expect(auth.signInUrl({ returnTo: 'http://localhost:3000/cart', language: 'en' })).toBe(
      'http://localhost:8080/v1/tenants/tnt_abc/browser/sign-in' +
        '?return_to=http%3A%2F%2Flocalhost%3A3000%2Fcart&language=en',
    );
  });

  it('needs the id of the Tenant, which the other pages do without', () => {
    const auth = createAuthEngine({ ...options, tenantId: undefined });
    expect(() => auth.signInUrl()).toThrow('`tenantId` is missing');
  });
});

describe('the address that begins a sign-up', () => {
  it('takes what that of a sign-in takes', () => {
    const auth = createAuthEngine({ ...options, language: 'th' });

    expect(auth.signUpUrl()).toBe('/v1/tenants/tnt_abc/browser/sign-up?language=th');
    expect(auth.signUpUrl({ returnTo: 'http://localhost:3000/cart', language: 'en' })).toBe(
      '/v1/tenants/tnt_abc/browser/sign-up' +
        '?return_to=http%3A%2F%2Flocalhost%3A3000%2Fcart&language=en',
    );
    expect(() => createAuthEngine({ ...options, tenantId: undefined }).signUpUrl()).toThrow(
      '`tenantId` is missing',
    );
  });
});

describe('the address that begins a reset', () => {
  it('takes what that of a sign-in takes', () => {
    const auth = createAuthEngine({ ...options, language: 'th' });

    expect(auth.passwordResetUrl()).toBe('/v1/tenants/tnt_abc/browser/password-reset?language=th');
    expect(auth.passwordResetUrl({ returnTo: 'http://localhost:3000/cart', language: 'en' })).toBe(
      '/v1/tenants/tnt_abc/browser/password-reset' +
        '?return_to=http%3A%2F%2Flocalhost%3A3000%2Fcart&language=en',
    );
    expect(() => createAuthEngine({ ...options, tenantId: undefined }).passwordResetUrl()).toThrow(
      '`tenantId` is missing',
    );
  });
});

describe('the options of Browser Flows', () => {
  it.each(['abc', 'tnt_', 'tnt_a/..'])('refuses %s as the id of a Tenant', (tenantId) => {
    expect(() => createAuthEngine({ ...options, tenantId })).toThrow('`tenantId`');
  });

  it.each(['localhost:8080', 'http://a.example/auth', 'http://a.example/?b', 'ftp://a.example'])(
    'refuses %s as the origin of auth-engine',
    (browserUrl) => {
      expect(() => createAuthEngine({ ...options, browserUrl })).toThrow('`browserUrl`');
    },
  );

  it('takes an origin with or without its last slash', () => {
    for (const browserUrl of ['https://auth.example', 'http://localhost:8080/']) {
      expect(() => createAuthEngine({ ...options, browserUrl })).not.toThrow();
    }
  });
});

describe('the setting of the sign-out page', () => {
  it.each([undefined, 'application', { clients: { oac_1: 'application' } }] as const)(
    'takes %j',
    (signOut) => {
      expect(() => createAuthEngine({ ...options, signOut })).not.toThrow();
    },
  );

  it.each(['all', { clients: { forum: 'application' } }, { default: 'everything' }])(
    'refuses %j',
    (signOut) => {
      const wrong = signOut as AuthEngineOptions['signOut'];
      expect(() => createAuthEngine({ ...options, signOut: wrong })).toThrow('`signOut`');
    },
  );
});
