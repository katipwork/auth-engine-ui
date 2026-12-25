import { useRouter } from 'next/navigation.js';
import { useEffect } from 'react';

/**
 * Takes what a link carried out of the address bar as soon as the page runs, by replacing the
 * history entry. `without` gives the query without it, and has to be the same function each time.
 */
export function useLeaveAddress(present: boolean, without: (search: string) => string): void {
  const router = useRouter();
  useEffect(() => {
    if (!present) return;
    // After the effects of this first render: Next.js watches the history only from its own, and
    // would otherwise go on holding the address with the values in it.
    const timer = setTimeout(() => {
      const { pathname, search, hash } = window.location;
      window.history.replaceState(null, '', `${pathname}${without(search)}${hash}`);
      // The router also keeps the query it drew the page from, and writes it into the history
      // state. Drawing the page again, from the address as it is now, takes it out there too.
      router.refresh();
    });
    return () => clearTimeout(timer);
  }, [present, without, router]);
}
