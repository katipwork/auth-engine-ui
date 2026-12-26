import { describe, expect, it } from 'vitest';
import { AuthEngineError, createClient, type Fetch } from './client.js';
import { addressesOf, consentMessages, isConsentChallenge } from './consent.js';

const answering = (status: number, answer: unknown) => {
  const sent: {
    url: string;
    method: string;
    headers: Record<string, string>;
    body: unknown;
  }[] = [];
  const fetch: Fetch = async (url, { method, headers, body }) => {
    sent.push({ url, method, headers, body: body && JSON.parse(body) });
    return { status, headers: { get: () => null }, text: async () => JSON.stringify(answer) };
  };
  return { sent, client: createClient({ baseUrl: 'https://auth.test/v1', headers: {}, fetch }) };
};

const request = {
  challenge: 'occ_1',
  client: { client_id: 'oac_1', client_name: 'Forum' },
  requested_scope: ['openid', 'email'],
  requested_audience: [],
  subject: 'usr_1',
  skip: false,
  expires_at: '2026-01-01T00:00:00Z',
};

describe('a consent request', () => {
  it('is named by one challenge, and nothing that names another path', () => {
    expect(isConsentChallenge('occ_mRd-g5_a')).toBe(true);
    for (const value of ['..', 'occ_', 'occ_a/b', 'ogc_a', ['occ_a'], undefined]) {
      expect(isConsentChallenge(value)).toBe(false);
    }
  });

  it('is read by its challenge', async () => {
    const { client, sent } = answering(200, request);
    expect(await client.getConsentRequest('occ_1')).toEqual(request);
    expect(sent[0]).toMatchObject({
      url: 'https://auth.test/v1/oauth2/consent-requests/occ_1',
      method: 'GET',
    });
  });

  it.each([
    {},
    { ...request, client: null },
    { ...request, requested_scope: 'openid' },
    { ...request, requested_scope: [1] },
    { ...request, subject: undefined },
    { ...request, skip: 'false' },
  ])('is not one as %j', async (answer) => {
    const { client } = answering(200, answer);
    await expect(client.getConsentRequest('occ_1')).rejects.toThrow(AuthEngineError);
  });

  it('is accepted with the Session and with what is granted', async () => {
    const { client, sent } = answering(200, { redirect_to: 'https://auth.test/on?a=%2F' });
    const to = await client.acceptConsentRequest('occ_1', 'st_1', {
      grant_scope: ['openid'],
      remember: true,
    });
    expect(to).toBe('https://auth.test/on?a=%2F');
    expect(sent[0]).toMatchObject({
      url: 'https://auth.test/v1/oauth2/consent-requests/occ_1/accept',
      method: 'POST',
      headers: { Authorization: 'Bearer st_1' },
      body: { grant_scope: ['openid'], remember: true },
    });
  });

  it('is rejected with no Session', async () => {
    const { client, sent } = answering(200, { redirect_to: 'https://app.test/no' });
    expect(await client.rejectConsentRequest('occ_1')).toBe('https://app.test/no');
    expect(sent[0]?.url).toBe('https://auth.test/v1/oauth2/consent-requests/occ_1/reject');
    expect(sent[0]?.headers).not.toHaveProperty('Authorization');
  });
});

describe('who is signed in', () => {
  it('is read with the Session, for the id and the addresses', async () => {
    const user = { id: 'usr_1', identifiers: [] };
    const { client, sent } = answering(200, user);
    expect(await client.getOwnUser('st_1')).toEqual(user);
    expect(sent[0]).toMatchObject({
      url: 'https://auth.test/v1/user',
      headers: { Authorization: 'Bearer st_1' },
    });
  });

  const identifier = (kind: 'email' | 'phone', value: string, more: object = {}) => ({
    id: `idn_${value}`,
    kind,
    value,
    verified: true,
    primary: false,
    ...more,
  });

  it('has the verified address of each kind, the primary one before the others', () => {
    expect(
      addressesOf([
        identifier('email', 'claim@example.com', { verified: false }),
        identifier('email', 'other@example.com'),
        identifier('email', 'ada@example.com', { primary: true }),
        identifier('phone', '+66812340001'),
      ]),
    ).toEqual({ email: 'ada@example.com', phone: '+66812340001' });
    expect(addressesOf([identifier('email', 'claim@example.com', { verified: false })])).toEqual(
      {},
    );
  });
});

it('has words in both languages for the scopes it knows', () => {
  for (const words of Object.values(consentMessages)) {
    for (const scope of ['openid', 'email', 'phone', 'offline_access']) {
      expect(words.scopes[scope as keyof typeof words.scopes]).toBeTruthy();
    }
  }
});
