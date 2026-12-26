'use client';

import { useEffect } from 'react';

/**
 * Has the browser load an address as a document, in place of this page. For a page that the router
 * of Next.js asked for, which would follow a redirect to auth-engine with `fetch`.
 */
export function LoadDocument({ href }: { href: string }) {
  useEffect(() => location.replace(href), [href]);
  return null;
}
