import { createClient } from '@katipwork/auth-engine-core';

/**
 * The client of a page that a link with a token opens, or that sends a password. No request says
 * which page it is from. The origin alone is named, since the route of the library asks for the
 * `Origin` header, which a browser writes as `null` where a page sends no referrer at all.
 */
export const pageClient = () =>
  createClient({
    baseUrl: '/auth-engine/v1',
    headers: {},
    fetch: (url, init) => fetch(url, { ...init, cache: 'no-store', referrerPolicy: 'origin' }),
  });
