import type { Client } from '@katipwork/auth-engine-core';
import type { AuthEngineOptions } from './config.js';

/** What `<SignIn />` reads from the object of `createAuthEngine`. Not part of its interface. */
export const internals: unique symbol = Symbol.for('@katipwork/auth-engine-nextjs');

export interface Internals {
  options: AuthEngineOptions;
  client: () => Client;
}
