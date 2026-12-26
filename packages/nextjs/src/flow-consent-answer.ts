// What a posted answer to a consent request does. What is granted is never taken from the form.
// Server only.
import { AuthEngineError, type Client } from '@katipwork/auth-engine-core';
import { failureOf, refused, type Answered } from './flow-answer.js';
import { isFromThisOrigin } from './same-origin.js';
import { report } from './upstream.js';

export type ConsentApi = Pick<
  Client,
  'getConsentRequest' | 'acceptConsentRequest' | 'rejectConsentRequest'
>;

interface Press {
  api: ConsentApi;
  challenge: string;
  /** The value of the button that was pressed. */
  answer: unknown;
  remember: boolean;
  /** Of the Session of this browser, as it is at the press. */
  token: string | undefined;
  /** Those of the post. */
  headers: Pick<Headers, 'get'>;
}

/**
 * Grants what the request asks for, which is read now. auth-engine takes it only with the Session
 * of the person who the request is of.
 */
export async function grant({
  api,
  challenge,
  token,
  remember,
}: Pick<Press, 'api' | 'challenge' | 'remember'> & { token: string }): Promise<Answered> {
  try {
    const { requested_scope: scopes } = await api.getConsentRequest(challenge);
    const body = { grant_scope: scopes, remember };
    return { redirectTo: await api.acceptConsentRequest(challenge, token, body) };
  } catch (error) {
    return failed(error);
  }
}

function failed(error: unknown): Answered {
  switch (error instanceof AuthEngineError ? error.code : undefined) {
    case 'consent_request_not_found':
      return { failed: 'over' };
    // Ended, or replaced by that of somebody else.
    case 'invalid_credentials':
    case 'consent_session_mismatch':
      return { failed: 'session' };
    case 'origin_not_allowed':
      report(
        'auth-engine refused the answer to a consent request: add the origin of the consent page ' +
          'to the Tenant’s `allowed_urls`.',
      );
      return { failed: 'unavailable' };
    case 'invalid_scope':
      report('The application may no longer ask for a scope of its consent request.');
      return { failed: 'unavailable' };
    default:
      return failureOf(error, 'consent request');
  }
}

export async function answerConsent({
  api,
  challenge,
  answer,
  remember,
  token,
  headers,
}: Press): Promise<Answered> {
  const kept = (answered: Answered) => (answered.redirectTo ? answered : { ...answered, remember });
  if (!isFromThisOrigin(headers)) return kept(refused('consent request'));
  if (answer === 'reject') {
    try {
      return { redirectTo: await api.rejectConsentRequest(challenge) };
    } catch (error) {
      return kept(failed(error));
    }
  }
  if (answer !== 'accept') return kept({ failed: 'failed' });
  if (!token) return kept({ failed: 'session' });
  return kept(await grant({ api, challenge, token, remember }));
}
