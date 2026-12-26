// What a posted answer to a logout request does. The setting and the Client are never taken from
// the form. Server only.
import {
  AuthEngineError,
  signOutModeOf,
  type Client,
  type SignOutSetting,
} from '@katipwork/auth-engine-core';
import { failureOf, refused, type Answered } from './flow-answer.js';
import { isFromThisOrigin } from './same-origin.js';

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
  if (!isFromThisOrigin(headers)) return refused('logout request');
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
    return failureOf(error, 'logout request');
  }
}
