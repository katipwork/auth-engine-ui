// What a posted answer to a logout request does. The setting and the Client are never taken from
// the form. Server only.
import {
  AuthEngineError,
  signOutModeOf,
  type Client,
  type SignOutSetting,
} from '@katipwork/auth-engine-core';
import { isFromThisOrigin } from './same-origin.js';
import { report } from './upstream.js';

/** What the page is told of a post. Nothing at all before the first. */
export interface Answered {
  /** Where the browser is to be sent, exactly as auth-engine gave it. */
  redirectTo?: string;
  failed?: 'refused' | 'over' | 'unreachable' | 'rate_limited' | 'failed';
  retryAfter?: number | undefined;
}

export async function answerSignOut({
  api,
  setting,
  challenge,
  answer,
  headers,
}: {
  api: Pick<Client, 'getLogoutRequest' | 'acceptLogoutRequest' | 'rejectLogoutRequest'>;
  setting: SignOutSetting | undefined;
  challenge: string;
  /** The value of the button that was pressed. */
  answer: unknown;
  /** Those of the post. */
  headers: Pick<Headers, 'get'>;
}): Promise<Answered> {
  if (!isFromThisOrigin(headers)) {
    report(
      'Refused to answer a logout request: the post does not say that it comes from this host. ' +
        'A proxy in front has to keep Host or set X-Forwarded-Host.',
    );
    return { failed: 'refused' };
  }
  try {
    const { client } = await api.getLogoutRequest(challenge);
    // One button there, which rejects. Nothing that the form says makes it accept.
    if (signOutModeOf(setting, client?.client_id) === 'application') {
      return { redirectTo: await api.rejectLogoutRequest(challenge) };
    }
    if (answer === 'accept') return { redirectTo: await api.acceptLogoutRequest(challenge) };
    if (answer === 'reject') return { redirectTo: await api.rejectLogoutRequest(challenge) };
    return { failed: 'failed' };
  } catch (error) {
    const code = error instanceof AuthEngineError ? error.code : undefined;
    if (code === 'logout_request_not_found') return { failed: 'over' };
    report(`Could not answer a logout request: ${String(error)}`);
    if (error instanceof AuthEngineError && code === 'rate_limited') {
      return { failed: 'rate_limited', retryAfter: error.retryAfter };
    }
    return { failed: code === 'unreachable' ? 'unreachable' : 'failed' };
  }
}
