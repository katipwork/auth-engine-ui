'use client';

import { signInLinkOf, withoutSignInLink, type SignInLink } from '@katipwork/auth-engine-core';
import { useSearchParams } from 'next/navigation.js';
import { useState } from 'react';
import { useLeaveAddress } from './use-leave-address.js';

/**
 * The link of a message in the address of the page. It is read once, and then its two values
 * leave the address bar and the history entry, so that they are in memory only.
 */
export function useLink(): SignInLink | undefined {
  const query = useSearchParams();
  const [link] = useState(() => signInLinkOf(query));

  useLeaveAddress(Boolean(link), withoutSignInLink);

  return link;
}
