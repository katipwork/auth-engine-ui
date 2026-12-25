'use client';

import { signInLinkOf, withoutSignInLink, type SignInLink } from '@katipwork/auth-engine-core';
import { useRouter, useSearchParams } from 'next/navigation.js';
import { useEffect, useState } from 'react';

/**
 * The link of a message in the address of the page. It is read once, and then its two values
 * leave the address bar and the history entry, so that they are in memory only.
 */
export function useLink(): SignInLink | undefined {
  const query = useSearchParams();
  const router = useRouter();
  const [link] = useState(() => signInLinkOf(query));

  useEffect(() => {
    if (!link) return;
    // After the effects of this first render: Next.js watches the history only from its own, and
    // would otherwise go on holding the address with the values in it.
    const timer = setTimeout(() => {
      const { pathname, search, hash } = window.location;
      window.history.replaceState(null, '', `${pathname}${withoutSignInLink(search)}${hash}`);
      // The router also keeps the query it drew the page from, and writes it into the history
      // state. Drawing the page again, from the address as it is now, takes it out there too.
      router.refresh();
    });
    return () => clearTimeout(timer);
  }, [link, router]);

  return link;
}
