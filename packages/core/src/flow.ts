import { AuthEngineError } from './client.js';

/** Why something could not be read from auth-engine, as far as a page tells it apart. */
export type SignInError = { kind: 'unreachable' } | { kind: 'not_available' };

export function signInError(error: unknown): SignInError {
  const code = error instanceof AuthEngineError ? error.code : undefined;
  return code === 'unreachable' || code === 'unavailable'
    ? { kind: 'unreachable' }
    : { kind: 'not_available' };
}
