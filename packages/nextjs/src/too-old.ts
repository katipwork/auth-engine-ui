// An auth-engine that is older than the library needs. It gives no version number, so it is told
// by what it answers: a path that it does not have is `not_found`.
import { AuthEngineError, type Client } from '@katipwork/auth-engine-core';
import { report } from './upstream.js';

export const isNotThere = (error: unknown) =>
  error instanceof AuthEngineError && error.code === 'not_found';

export const reportTooOld = (asked: string) =>
  report(
    `auth-engine answered \`not_found\` to ${asked}. This library needs auth-engine 0.11.0 or ` +
      'newer. Check also that `url` is the address of its public API, without `/v1`.',
  );

// Kept for as long as the server runs: an auth-engine does not lose them.
const found = new WeakSet<object>();

/** Whether this auth-engine has Browser Flows. Throws where it cannot be asked. */
export async function hasBrowserFlows(auth: object, client: Client, tenantId: string) {
  if (found.has(auth)) return true;
  if (!(await client.hasBrowserFlows(tenantId))) return false;
  found.add(auth);
  return true;
}
