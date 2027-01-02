import { describe, expect, it } from 'vitest';
import type { BrowserFlow } from './browser-flow.js';
import { codeFlowError, isPersonsError } from './flow-codes.js';
import {
  asProviderSaid,
  flowProviderMessages,
  orderProviders,
  providerLabel,
  providersOf,
} from './flow-providers.js';
import { signUpFlowError } from './flow-sign-up.js';
import { messages } from './messages.js';
import { signUpMessages } from './sign-up-messages.js';

const flowOf = (change: Partial<BrowserFlow> = {}): BrowserFlow => ({
  kind: 'sign_in',
  step: 'credentials',
  methods: [
    { method: 'password', fields: [] },
    { method: 'provider', fields: [] },
  ],
  providers: [{ name: 'google', kind: 'google' }],
  action: 'http://localhost/v1/tenants/tnt_1/browser/flows/flw_1',
  csrf_token: 'token',
  values: {},
  expires_at: '2026-12-26T00:00:00Z',
  language: 'en',
  ...change,
});

describe('providersOf', () => {
  it('lists them with the way `provider` alone', () => {
    expect(providersOf(flowOf())).toEqual([{ name: 'google', kind: 'google' }]);
    expect(providersOf(flowOf({ methods: [{ method: 'password', fields: [] }] }))).toEqual([]);
  });
});

describe('the words of a button', () => {
  it('says in Thai what the button does, and in English the same of both', () => {
    expect(flowProviderMessages.th.signInWith('Google')).toBe('เข้าสู่ระบบด้วย Google');
    expect(flowProviderMessages.th.signUpWith('Google')).toBe('ดำเนินการต่อด้วย Google');
    expect(flowProviderMessages.en.signInWith('Google')).toBe('Continue with Google');
    expect(flowProviderMessages.en.signUpWith('Google')).toBe('Continue with Google');
  });
});

describe('orderProviders', () => {
  // As auth-engine lists them: by name.
  const offered = [
    { name: 'acme', kind: 'oidc' },
    { name: 'github', kind: 'github' },
    { name: 'google', kind: 'google' },
    { name: 'line', kind: 'oidc' },
    { name: 'zulu', kind: 'oidc' },
  ] as const;
  const order = (looks: Parameters<typeof orderProviders>[1]) =>
    orderProviders([...offered], looks).map(({ name }) => name);

  it('has Google and GitHub first where none is named, then the others as given', () => {
    expect(order({})).toEqual(['google', 'github', 'acme', 'line', 'zulu']);
  });

  it('has those that are named first, in the order of their names', () => {
    expect(order({ zulu: {}, github: {} })).toEqual(['zulu', 'github', 'google', 'acme', 'line']);
  });

  it('follows the names where all are named', () => {
    const all = { line: {}, zulu: {}, github: {}, acme: {}, google: {} };
    expect(order(all)).toEqual(['line', 'zulu', 'github', 'acme', 'google']);
  });

  it('ignores a name that the flow does not offer', () => {
    expect(order({ facebook: {}, line: {} })).toEqual(['line', 'google', 'github', 'acme', 'zulu']);
  });

  it('leaves the list that it was given as it was', () => {
    const given = [...offered];
    orderProviders(given, { zulu: {} });
    expect(given).toEqual(offered);
  });
});

describe('providerLabel', () => {
  it('keeps the usual name where an entry has no label', () => {
    expect(providerLabel({ name: 'google', kind: 'google' }, { google: {} })).toBe('Google');
    expect(providerLabel({ name: 'line', kind: 'oidc' }, { line: { icon: '/a.svg' } })).toBe(
      'line',
    );
  });

  it('knows Google and GitHub, and shows the name of another', () => {
    expect(providerLabel({ name: 'google', kind: 'google' }, {})).toBe('Google');
    expect(providerLabel({ name: 'github', kind: 'github' }, {})).toBe('GitHub');
    expect(providerLabel({ name: 'staff-sso', kind: 'oidc' }, {})).toBe('staff-sso');
  });

  it('takes the label of the configuration', () => {
    const given = { line: { label: 'LINE' }, google: { label: 'Workspace' } };
    expect(providerLabel({ name: 'line', kind: 'oidc' }, given)).toBe('LINE');
    expect(providerLabel({ name: 'google', kind: 'google' }, given)).toBe('Workspace');
  });

  it('takes no label from what every object has', () => {
    expect(providerLabel({ name: 'constructor', kind: 'oidc' }, {})).toBe('constructor');
  });
});

const codes = [
  'access_denied',
  'provider_unavailable',
  'provider_error',
  'link_required',
  'registration_closed',
] as const;

describe.each(['en', 'th'] as const)('what came back from a provider, in %s', (language) => {
  it.each(codes)('has words of its own for %s', (code) => {
    const said = codeFlowError({ code }, 'credentials', language);
    expect(said.field).toBeUndefined();
    expect(said.message).toBe(flowProviderMessages[language].said[code]);
  });

  it.each(['provider_rejected_client', 'provider_not_found', 'public_url_not_configured'])(
    'says that %s is not available',
    (code) => {
      expect(codeFlowError({ code }, 'credentials', language).message).toBe(
        messages[language].notAvailable,
      );
      const flow = flowOf({ kind: 'sign_up', step: 'sign_up', language, error: { code } });
      expect(signUpFlowError(flow, 8)?.message).toBe(signUpMessages[language].notAvailable);
    },
  );

  it('says at `closed` what was wrong', () => {
    const flow = flowOf({
      kind: 'sign_up',
      step: 'closed',
      language,
      error: { code: 'link_required' },
    });
    expect(signUpFlowError(flow, 8)?.message).toBe(
      flowProviderMessages[language].said.link_required,
    );
  });
});

describe.each(['en', 'th'] as const)('at `closed`, in %s', (language) => {
  // Nothing but "Sign in" and "Cancel" is there, so no other way is spoken of.
  it.each(['access_denied', 'provider_unavailable', 'provider_error'] as const)(
    'offers no other way for %s',
    (code) => {
      const said = codeFlowError({ code }, 'closed', language).message;
      expect(said).toBe(flowProviderMessages[language].saidAtClosed[code]);
      expect(said).not.toBe(flowProviderMessages[language].said[code]);
    },
  );
});

describe('asProviderSaid', () => {
  const refused = { code: 'invalid_credentials' };
  const said = (flow: BrowserFlow) => {
    const { error, step, language } = asProviderSaid(flow);
    return codeFlowError(error!, step, language).message;
  };

  it('leaves it where a password can have caused it', () => {
    expect(said(flowOf({ error: refused }))).toBe(messages.en.wrongCredentials);
  });

  it.each(['sign_up', 'closed'] as const)('does not say a password was wrong at %s', (step) => {
    const flow = flowOf({ kind: 'sign_up', step, error: refused });
    expect(said(flow)).toBe(flowProviderMessages.en.refused);
    expect(isPersonsError(asProviderSaid(flow).error!)).toBe(true);
  });

  it('nor where no password is offered', () => {
    const flow = flowOf({ methods: [{ method: 'provider', fields: [] }], error: refused });
    expect(said(flow)).toBe(flowProviderMessages.en.refused);
  });

  it('nor where `tried` says that a provider was the way, beside a password', () => {
    expect(said(flowOf({ tried: 'provider', error: refused }))).toBe(
      flowProviderMessages.en.refused,
    );
    expect(said(flowOf({ tried: 'password', error: refused }))).toBe(messages.en.wrongCredentials);
  });

  it('leaves the other steps', () => {
    const flow = flowOf({ step: 'second_factor', methods: [], error: refused });
    expect(asProviderSaid(flow)).toBe(flow);
  });
});

describe('isPersonsError', () => {
  it('knows what a person can cause at a provider', () => {
    for (const code of ['access_denied', 'link_required', 'registration_closed']) {
      expect(isPersonsError({ code })).toBe(true);
    }
    for (const code of ['provider_unavailable', 'provider_error', 'provider_rejected_client']) {
      expect(isPersonsError({ code })).toBe(false);
    }
  });
});
