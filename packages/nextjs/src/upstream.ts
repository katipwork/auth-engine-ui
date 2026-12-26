import { createClient, sessionCookieName, type Fetch } from '@katipwork/auth-engine-core';
import type { Connection } from './config.js';

/** The cookie that auth-engine gives a Session in, in cookie mode. */
export const sessionCookie = sessionCookieName;

export const isToken = (value: string | undefined): value is string =>
  value !== undefined && /^[A-Za-z0-9_-]+$/.test(value);

/** Every request to auth-engine: nothing about a person is cached, and no redirect is followed. */
export const upstreamFetch = (
  url: string,
  init: { method: string; headers: Record<string, string>; body?: string },
) =>
  fetch(url, {
    ...init,
    cache: 'no-store',
    redirect: 'manual',
    signal: AbortSignal.timeout(10_000),
  });

export const serverClient = (
  { url, publishableKey }: Connection,
  headers: Record<string, string> = {},
) =>
  createClient({
    baseUrl: `${url}/v1`,
    headers: { ...headers, 'X-Auth-Engine-Key': publishableKey },
    fetch: upstreamFetch satisfies Fetch,
  });

export const report = (message: string) => console.error(`[auth-engine] ${message}`);
