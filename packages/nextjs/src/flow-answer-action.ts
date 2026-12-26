// The server side of a form that is answered on the application's own server. Server only.
import { sessionCookieName } from '@katipwork/auth-engine-core';
import { cookies, headers } from 'next/headers.js';
import { redirect } from 'next/navigation.js';
import type { Connection } from './config.js';
import type { Answered } from './flow-answer.js';
import { isToken, serverClient } from './upstream.js';

/** The token of the Session of this browser, as it is now. It goes to auth-engine only. */
export async function sessionToken(): Promise<string | undefined> {
  const value = (await cookies()).get(sessionCookieName)?.value;
  return isToken(value) ? value : undefined;
}

// On globalThis, so that it is once in a process however often this module is loaded.
const warned = Symbol.for('@katipwork/auth-engine-nextjs:warned');

/**
 * Says once that nobody decided about `trustForwardedFor`. In production only, and from a request:
 * `next build` runs as production too and has nothing to be warned of.
 */
function warnUndecided(trustForwardedFor: boolean | undefined) {
  const loaded = globalThis as { [warned]?: true };
  if (trustForwardedFor !== undefined || process.env['NODE_ENV'] !== 'production') return;
  if (loaded[warned]) return;
  loaded[warned] = true;
  console.warn(
    '[auth-engine] `trustForwardedFor` is not set, so what this server sends to auth-engine for ' +
      'a visitor, on the consent and sign-out pages, carries no address of theirs: auth-engine ' +
      'counts it all as one address. Behind a proxy that writes X-Forwarded-For itself, set ' +
      '`trustForwardedFor: true`. Otherwise set `trustForwardedFor: false` to keep it so and ' +
      'silence this warning. See "Going live" in the README of @katipwork/auth-engine-nextjs.',
  );
}

/**
 * The header that tells auth-engine the person's address, by which it counts answers, where the
 * application says that it can be believed.
 */
export function forwardedFrom(incoming: Headers, trustForwardedFor: boolean | undefined) {
  warnUndecided(trustForwardedFor);
  const address = trustForwardedFor ? incoming.get('x-forwarded-for') : null;
  return address ? { 'X-Forwarded-For': address } : {};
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
  const from = origin ? incoming.get('origin') : null;
  const api = serverClient(engine, {
    ...forwardedFrom(incoming, trustForwardedFor),
    ...(from ? { Origin: from } : {}),
  });
  const answered = await answer(api, incoming);
  // A post of the browser itself, with no script: it is redirected. A script is given the
  // address, since Next.js would follow a redirect to this host from its own server.
  if (answered.redirectTo && !incoming.has('next-action')) redirect(answered.redirectTo);
  return answered;
}
