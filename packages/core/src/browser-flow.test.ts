import { describe, expect, it } from 'vitest';
import {
  beginSettingsUrl,
  beginSignInUrl,
  browserFlowCookies,
  browserFlowErrorMessage,
  browserFlowMessages,
  errorPageMessage,
  isFlowId,
} from './browser-flow.js';
import { createClient, type Fetch } from './client.js';
import { messages } from './messages.js';

describe('what goes into the path of a request', () => {
  it('takes the id of a flow and nothing that names another path', () => {
    expect(isFlowId('flw_01jabc')).toBe(true);
    for (const value of ['..', 'flw_', 'flw_a/../b', 'flw_a.b', 'tnt_a', ['flw_a'], undefined]) {
      expect(isFlowId(value)).toBe(false);
    }
  });
});

describe('the cookies that are passed on', () => {
  it('are those of the flows of this Tenant and of the Session, as they were sent', () => {
    const header = [
      'theme=dark',
      '__Host-auth_engine_flow_tnt_a=one%2Btwo.three',
      '__Host-auth_engine_flow_tnt_ab=of another Tenant',
      '__Host-auth_engine_session=st_1',
      'x__Host-auth_engine_session=no',
    ].join('; ');

    expect(browserFlowCookies(header, 'tnt_a')).toBe(
      '__Host-auth_engine_flow_tnt_a=one%2Btwo.three; __Host-auth_engine_session=st_1',
    );
    expect(browserFlowCookies(null, 'tnt_a')).toBe('');
  });
});

describe('the address that begins a sign-in', () => {
  it('is on the host of the page unless another origin is named', () => {
    expect(beginSignInUrl({ tenantId: 'tnt_a' })).toBe('/v1/tenants/tnt_a/browser/sign-in');
    expect(beginSignInUrl({ tenantId: 'tnt_a', browserUrl: 'http://localhost:8080/' })).toBe(
      'http://localhost:8080/v1/tenants/tnt_a/browser/sign-in',
    );
  });

  it('says where to return to and in which language', () => {
    const url = beginSignInUrl({
      tenantId: 'tnt_a',
      returnTo: 'https://shop.example/cart?a=1&b=2',
      language: 'th',
    });
    const query = new URL(url, 'https://shop.example').searchParams;

    expect([...query]).toEqual([
      ['return_to', 'https://shop.example/cart?a=1&b=2'],
      ['language', 'th'],
    ]);
  });
});

describe('the words', () => {
  it('say what was wrong', () => {
    expect(browserFlowErrorMessage({ code: 'invalid_credentials' }, 'en')).toBe(
      messages.en.wrongCredentials,
    );
    expect(browserFlowErrorMessage({ code: 'rate_limited', retry_after_seconds: 30 }, 'th')).toBe(
      messages.th.wait(30),
    );
    expect(browserFlowErrorMessage({ code: 'rate_limited' }, 'en')).toBe(
      browserFlowMessages.en.waitAWhile,
    );
    expect(browserFlowErrorMessage({ code: 'something_new' }, 'en')).toBe(
      browserFlowMessages.en.failed,
    );
  });

  it('are fixed ones on the page for errors, whatever the query holds', () => {
    expect(errorPageMessage('flow_not_found', 'en')).toBe(browserFlowMessages.en.over);
    for (const code of ['<b>', 'constructor', ['flow_not_found'], undefined]) {
      expect(errorPageMessage(code, 'en')).toBe(browserFlowMessages.en.failed);
    }
  });

  it('do not speak of signing in to somebody who is signed in', () => {
    const signedIn = { signedIn: true };
    for (const language of ['en', 'th'] as const) {
      const words = browserFlowMessages[language];
      expect(errorPageMessage('flow_not_found', language, signedIn)).toBe(words.openAgain);
      expect(errorPageMessage('redirect_url_not_allowed', language, signedIn)).toBe(
        words.redirectNotAllowedHere,
      );
      // Those that say nothing of the person are the same for everybody.
      for (const code of ['login_challenge_not_found', 'rate_limited', 'other']) {
        expect(errorPageMessage(code, language, signedIn)).toBe(errorPageMessage(code, language));
      }
    }
    expect(browserFlowMessages.en.openAgain).toBe(
      'This page has expired. Open it again from where you came',
    );
    expect(browserFlowMessages.en.redirectNotAllowedHere).not.toMatch(/sign/i);
    for (const words of [
      browserFlowMessages.th.openAgain,
      browserFlowMessages.th.redirectNotAllowedHere,
    ]) {
      expect(words).toMatch(/\p{Script=Thai}/u);
    }
  });
});

describe('reading a flow', () => {
  const read = async (status: number, body: object) => {
    const sent: Parameters<Fetch>[] = [];
    const client = createClient({
      baseUrl: 'https://auth.example/v1',
      headers: { 'X-Auth-Engine-Key': 'pk_1' },
      fetch: async (...request) => {
        sent.push(request);
        return { status, headers: { get: () => null }, text: async () => JSON.stringify(body) };
      },
    });
    return { flow: client.getBrowserFlow('tnt_a', 'flw_b', 'c=1'), sent };
  };

  it('sends the key and the cookie', async () => {
    const answer = {
      kind: 'sign_in',
      step: 'credentials',
      methods: [],
      action: 'https://shop.example/v1/x',
      csrf_token: 't',
      values: {},
    };
    const { flow, sent } = await read(200, answer);

    await expect(flow).resolves.toEqual(answer);
    expect(sent).toEqual([
      [
        'https://auth.example/v1/tenants/tnt_a/browser/flows/flw_b',
        { method: 'GET', headers: { 'X-Auth-Engine-Key': 'pk_1', Cookie: 'c=1' } },
      ],
    ]);
  });

  it('refuses an answer that is not a flow', async () => {
    const { flow } = await read(200, { kind: 'sign_in' });
    await expect(flow).rejects.toMatchObject({ code: 'unexpected_response' });
  });

  it('gives the code of a flow that is over', async () => {
    const { flow } = await read(404, { error: { code: 'flow_not_found', message: '' } });
    await expect(flow).rejects.toMatchObject({ code: 'flow_not_found' });
  });
});

describe('the address that begins the setting-flow', () => {
  it('takes a language, and no address to go back to', () => {
    expect(beginSettingsUrl({ tenantId: 'tnt_a' })).toBe('/v1/tenants/tnt_a/browser/settings');
    expect(
      beginSettingsUrl({ browserUrl: 'https://auth.example/', tenantId: 'tnt_a', language: 'th' }),
    ).toBe('https://auth.example/v1/tenants/tnt_a/browser/settings?language=th');
  });
});
