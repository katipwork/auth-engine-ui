import { AuthEngineError } from '@katipwork/auth-engine-core';
import { describe, expect, it, vi } from 'vitest';
import { answerConsent } from './flow-consent-answer.js';

const here = new Headers({ 'sec-fetch-site': 'same-origin' });

const engine = () => ({
  getConsentRequest: vi.fn(async (challenge: string) => ({
    challenge,
    subject: 'usr_1',
    client: { client_id: 'oac_forum', client_name: 'Forum' },
    requested_scope: ['openid', 'email', 'read:x'],
    requested_audience: [],
    skip: false,
    expires_at: '2026-01-01T00:00:00Z',
  })),
  acceptConsentRequest: vi.fn(async () => 'https://app.test/accepted?a=%2F'),
  rejectConsentRequest: vi.fn(async () => 'https://app.test/rejected'),
});

const post = (
  api: ReturnType<typeof engine>,
  answer: unknown,
  {
    remember = false,
    headers = here,
    token,
  }: { remember?: boolean; headers?: Headers; token?: string | undefined } = { token: 'st_1' },
) => answerConsent({ api, challenge: 'occ_1', answer, remember, token, headers });

describe('a posted answer to a consent request', () => {
  it('grants the scopes of the request, read at the press, with the Session', async () => {
    const api = engine();
    expect(await post(api, 'accept', { remember: true, token: 'st_1' })).toEqual({
      redirectTo: 'https://app.test/accepted?a=%2F',
    });
    expect(api.acceptConsentRequest).toHaveBeenCalledWith('occ_1', 'st_1', {
      grant_scope: ['openid', 'email', 'read:x'],
      remember: true,
    });
  });

  it('rejects, which needs no Session', async () => {
    const api = engine();
    expect(await post(api, 'reject', {})).toEqual({ redirectTo: 'https://app.test/rejected' });
    expect(api.acceptConsentRequest).not.toHaveBeenCalled();
  });

  it('accepts nothing without a Session', async () => {
    const api = engine();
    expect(await post(api, 'accept', {})).toEqual({ failed: 'session', remember: false });
    expect(api.acceptConsentRequest).not.toHaveBeenCalled();
  });

  it('accepts nothing that is not said in so many words', async () => {
    for (const answer of [null, '', 'yes']) {
      const api = engine();
      expect(await post(api, answer)).toEqual({ failed: 'failed', remember: false });
      expect(api.acceptConsentRequest).not.toHaveBeenCalled();
      expect(api.rejectConsentRequest).not.toHaveBeenCalled();
    }
  });

  it.each([{ 'sec-fetch-site': 'cross-site' }, { 'sec-fetch-site': 'same-site' }, {}])(
    'asks auth-engine nothing for a post that says %j',
    async (said) => {
      const api = engine();
      const headers = new Headers(said as Record<string, string>);
      expect(await post(api, 'accept', { headers, token: 'st_1' })).toEqual({
        failed: 'refused',
        remember: false,
      });
      expect(api.getConsentRequest).not.toHaveBeenCalled();
      expect(api.acceptConsentRequest).not.toHaveBeenCalled();
    },
  );

  it.each([
    [new AuthEngineError('consent_request_not_found', 404), { failed: 'over' }],
    [new AuthEngineError('invalid_credentials', 401), { failed: 'session' }],
    [new AuthEngineError('consent_session_mismatch', 403), { failed: 'session' }],
    [new AuthEngineError('origin_not_allowed', 403), { failed: 'unavailable' }],
    [new AuthEngineError('invalid_scope', 400), { failed: 'unavailable' }],
    [new AuthEngineError('unreachable'), { failed: 'unreachable' }],
    [new AuthEngineError('rate_limited', 429, 30), { failed: 'rate_limited', retryAfter: 30 }],
    [new AuthEngineError('unauthenticated', 401), { failed: 'failed' }],
  ])('says what came of %s, and keeps the choice to remember', async (error, answered) => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const api = engine();
    api.acceptConsentRequest.mockRejectedValue(error);
    expect(await post(api, 'accept', { remember: true, token: 'st_1' })).toEqual({
      ...answered,
      remember: true,
    });
  });
});
