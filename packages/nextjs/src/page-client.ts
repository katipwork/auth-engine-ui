import { createClient } from '@katipwork/auth-engine-core';

/** Where the route of the library is mounted in an application. */
const route = '/auth-engine/v1';

/**
 * The client of a page. The address of one that a link opens holds a value of that link, so no
 * request says which page it is from. The origin alone is named, since the route of the library
 * asks for the `Origin` header, which a browser writes as `null` where a page sends no referrer at
 * all.
 */
export const pageClient = () =>
  createClient({
    baseUrl: route,
    headers: {},
    fetch: (url, init) => fetch(url, { ...init, cache: 'no-store', referrerPolicy: 'origin' }),
  });
