// The server side of a form that is answered on the application's own server. Server only.
import { sessionCookieName } from '@katipwork/auth-engine-core';
import { cookies, headers } from 'next/headers.js';
import { redirect } from 'next/navigation.js';
import type { Connection } from './config.js';
import type { Answered } from './flow-answer.js';
import { warnUndecided } from './route.js';
import { isToken, serverClient } from './upstream.js';

/** The token of the Session of this browser, as it is now. It goes to auth-engine only. */
export async function sessionToken(): Promise<string | undefined> {
  const value = (await cookies()).get(sessionCookieName)?.value;
  return isToken(value) ? value : undefined;
}

/**
 * What the Server Action of a page does around its answer. `origin` passes on that of the post,
 * so that auth-engine holds the answer to the Tenant's `allowed_urls`.
 */
export async function answerHere(
  engine: Connection,
  { trustForwardedFor, origin }: { trustForwardedFor: boolean | undefined; origin?: boolean },
  answer: (api: ReturnType<typeof serverClient>, incoming: Headers) => Promise<Answered>,
): Promise<Answered> {
  const incoming = await headers();
  // auth-engine counts answers by the person's address.
  warnUndecided({ trustForwardedFor });
  const forwardedFor = trustForwardedFor ? incoming.get('x-forwarded-for') : null;
  const from = origin ? incoming.get('origin') : null;
  const api = serverClient(engine, {
    ...(forwardedFor ? { 'X-Forwarded-For': forwardedFor } : {}),
    ...(from ? { Origin: from } : {}),
  });
  const answered = await answer(api, incoming);
  // A post of the browser itself, with no script: it is redirected. A script is given the
  // address, since Next.js would follow a redirect to this host from its own server.
  if (answered.redirectTo && !incoming.has('next-action')) redirect(answered.redirectTo);
  return answered;
}
