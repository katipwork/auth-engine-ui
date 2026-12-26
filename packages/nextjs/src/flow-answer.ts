// What the pages that are answered on the application's own server tell of a post. Server only,
// but for the type.
import { AuthEngineError } from '@katipwork/auth-engine-core';
import { report } from './upstream.js';

/** What the page is told of a post. Nothing at all before the first. */
export interface Answered {
  /** Where the browser is to be sent, exactly as auth-engine gave it. */
  redirectTo?: string;
  /**
   * `over` and `session` are told by the page itself, which is loaded again. `unavailable` is a
   * set-up that does not allow the answer.
   */
  failed?:
    'refused' | 'over' | 'session' | 'unavailable' | 'unreachable' | 'rate_limited' | 'failed';
  retryAfter?: number | undefined;
  /** Whether "Remember this" was ticked, so that it still is where the form is shown again. */
  remember?: boolean;
}

export function refused(what: string): Answered {
  report(
    `Refused to answer a ${what}: the post does not say that it comes from this host. ` +
      'A proxy in front has to keep Host or set X-Forwarded-Host.',
  );
  return { failed: 'refused' };
}

/** What a call of auth-engine that failed is told as, where the page has nothing more to say. */
export function failureOf(error: unknown, what: string): Answered {
  report(`Could not answer a ${what}: ${String(error)}`);
  if (error instanceof AuthEngineError && error.code === 'rate_limited') {
    return { failed: 'rate_limited', retryAfter: error.retryAfter };
  }
  const unreachable = error instanceof AuthEngineError && error.code === 'unreachable';
  return { failed: unreachable ? 'unreachable' : 'failed' };
}
