import type { BrowserFlow } from '@katipwork/auth-engine-core';
import type { ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { drawSettingsStep } from './flow-settings-steps.js';
import { Settings } from './flow-settings.js';
import { createAuthEngine } from './server.js';

vi.mock('next/server.js', () => ({ connection: async () => {} }));
vi.mock('next/headers.js', () => ({ headers: async () => new Headers() }));

afterEach(() => {
  vi.unstubAllGlobals();
});

const flow = (rest: Partial<BrowserFlow> = {}): BrowserFlow => ({
  kind: 'settings',
  step: 'settings',
  methods: [],
  action: 'https://app.example/v1/tenants/tnt_a/browser/flows/flw_a',
  csrf_token: 'token',
  values: {},
  language: 'en',
  expires_at: '2027-01-02T00:00:00Z',
  ...rest,
});

const draw = (drawn: BrowserFlow, section?: string): ReactNode =>
  drawSettingsStep(
    drawn,
    { appName: 'App' },
    { id: 'flw_a', way: undefined, section, form: undefined },
    { providers: {}, traits: undefined, defaultCountry: undefined, timeZone: undefined },
  );
const html = (drawn: BrowserFlow, section?: string) =>
  renderToStaticMarkup(draw(drawn, section) as never);

const session = (id: string, current: boolean) => ({
  id,
  user_agent: 'Mozilla/5.0 (Windows NT 10.0) AppleWebKit/537.36 Chrome/130.0 Safari/537.36',
  ip_address: '192.0.2.1',
  created_at: '2027-01-01T00:00:00Z',
  last_used_at: '2027-01-01T00:00:00Z',
  current,
});

describe('the account page', () => {
  it('says so where there are more devices than it shows', () => {
    const shown = { sessions: [session('ses_a', true)] };
    const said = 'These are the hundred used last. There are more';
    expect(html(flow(shown), 'devices')).not.toContain(said);
    expect(html(flow({ ...shown, sessions_more: true }), 'devices')).toContain(said);
  });

  it('says that a password needs an email address first, where there is none', () => {
    const page = html(
      flow({
        password_set: false,
        identifiers: [
          { id: 'idn_a', kind: 'phone', value: '+66812345678', verified: true, primary: true },
        ],
      }),
      'password',
    );
    expect(page).toContain('A password needs a verified email address first');
    expect(page).not.toContain('<form');
  });

  it('does not draw a way that it does not know, and logs that once', () => {
    const warned = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const logged = vi.spyOn(console, 'error').mockImplementation(() => {});
    const newer = flow({
      methods: [{ method: 'add_passkey' as never, fields: [] }],
    });
    const page = html(newer);
    html(newer);
    const said = [...warned.mock.calls, ...logged.mock.calls].filter((call) =>
      call.join(' ').includes('add_passkey'),
    );
    expect(said).toHaveLength(1);
    expect(page).not.toContain('<form');
    warned.mockRestore();
    logged.mockRestore();
  });

  it('has no screen for a step that it does not know', () => {
    expect(draw(flow({ step: 'choose_passkey' as never }))).toBeNull();
  });
});

describe('the time zone of the options', () => {
  // Half past midnight on the 2nd in Bangkok.
  const when = '2020-01-01T17:30:00Z';
  const held = flow({
    second_factor: {
      enrolled: true,
      enrolled_at: when,
      recovery_codes_left: 10,
      policy: 'optional',
    },
    sessions: [{ ...session('ses_a', true), last_used_at: when }],
    consents: [
      {
        client: { client_id: 'oac_a', client_name: 'Ledger' },
        scopes: ['openid'],
        remembered: true,
        granted_at: when,
        last_used_at: when,
      },
    ],
  });

  const page = async (section: string, timeZone: string) => {
    vi.stubGlobal('fetch', async () => Response.json(held));
    const auth = createAuthEngine({
      url: 'http://auth.internal:8080',
      publishableKey: 'pk_test',
      tenantId: 'tnt_abc',
      timeZone,
    });
    const searchParams = Promise.resolve({ flow: 'flw_a', section });
    const drawn = await (Settings({ auth, searchParams }) as unknown as Promise<never>);
    return renderToStaticMarkup(drawn);
  };

  it.each([
    ['second-factor', 'Added on'],
    ['devices', 'Last used'],
    ['applications', 'allowed on'],
  ])('is the one that the date of %s is written in', async (section, said) => {
    expect(await page(section, 'Asia/Bangkok')).toContain(`${said} Jan 2, 2020`);
    expect(await page(section, 'UTC')).toContain(`${said} Jan 1, 2020`);
  });
});
