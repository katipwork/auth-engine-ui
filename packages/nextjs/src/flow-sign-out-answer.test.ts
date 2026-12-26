import { AuthEngineError, type SignOutSetting } from '@katipwork/auth-engine-core';
import { describe, expect, it, vi } from 'vitest';
import { answerSignOut } from './flow-sign-out-answer.js';

const here = new Headers({ 'sec-fetch-site': 'same-origin' });

const engine = (clientId: string | null = 'oac_forum') => ({
  getLogoutRequest: vi.fn(async (challenge: string) => ({
    challenge,
    subject: 'usr_1',
    client: clientId === null ? null : { client_id: clientId, client_name: 'Forum' },
    rp_initiated: true as const,
    expires_at: '2026-01-01T00:00:00Z',
  })),
  acceptLogoutRequest: vi.fn(async () => 'https://app.test/accepted?a=%2F'),
  rejectLogoutRequest: vi.fn(async () => 'https://app.test/rejected'),
});

const post = (
  api: ReturnType<typeof engine>,
  answer: unknown,
  { setting, headers = here }: { setting?: SignOutSetting; headers?: Headers } = {},
) => answerSignOut({ api, setting, challenge: 'ogc_1', answer, headers });

describe('a posted answer to a logout request', () => {
  it('accepts or rejects, and gives the address as auth-engine gave it', async () => {
    expect(await post(engine(), 'accept')).toEqual({
      redirectTo: 'https://app.test/accepted?a=%2F',
    });
    const api = engine();
    expect(await post(api, 'reject')).toEqual({ redirectTo: 'https://app.test/rejected' });
    expect(api.acceptLogoutRequest).not.toHaveBeenCalled();
  });

  it('only rejects for a Client that is set to `application`, whatever the form says', async () => {
    for (const setting of [
      'application',
      { clients: { oac_forum: 'application' } },
    ] as SignOutSetting[]) {
      const api = engine();
      expect(await post(api, 'accept', { setting })).toEqual({
        redirectTo: 'https://app.test/rejected',
      });
      expect(api.acceptLogoutRequest).not.toHaveBeenCalled();
    }
  });

  it('takes the Client from auth-engine, and the rest of the setting where it names none', async () => {
    const setting = { default: 'application', clients: { oac_forum: 'everything' } } as const;
    expect(await post(engine(null), 'accept', { setting })).toEqual({
      redirectTo: 'https://app.test/rejected',
    });
  });

  it('accepts nothing that is not said in so many words', async () => {
    for (const answer of [null, '', 'yes']) {
      const api = engine();
      expect(await post(api, answer)).toEqual({ failed: 'failed' });
      expect(api.acceptLogoutRequest).not.toHaveBeenCalled();
      expect(api.rejectLogoutRequest).not.toHaveBeenCalled();
    }
  });

  it('asks auth-engine nothing for a post from another site', async () => {
    const api = engine();
    const headers = new Headers({ 'sec-fetch-site': 'cross-site' });
    expect(await post(api, 'accept', { headers })).toEqual({ failed: 'refused' });
    expect(api.getLogoutRequest).not.toHaveBeenCalled();
    expect(api.acceptLogoutRequest).not.toHaveBeenCalled();
  });

  it.each([
    [new AuthEngineError('logout_request_not_found', 404), { failed: 'over' }],
    [new AuthEngineError('unreachable'), { failed: 'unreachable' }],
    [new AuthEngineError('rate_limited', 429, 30), { failed: 'rate_limited', retryAfter: 30 }],
    [new AuthEngineError('unauthenticated', 401), { failed: 'failed' }],
  ])('says what came of %s', async (error, answered) => {
    const api = engine();
    api.acceptLogoutRequest.mockRejectedValue(error);
    expect(await post(api, 'accept')).toEqual(answered);
  });
});
