'use client';

import './code-sign-in.css';
import type { ReactNode } from 'react';

/**
 * A link to another page of the application, or nothing where `pages` does not name it. It is a
 * whole navigation, as the one to `afterSignIn` is.
 */
export function PageLink({
  href,
  className = 'ae-link',
  children,
}: {
  href: string | undefined;
  /** `ae-submit` where it is the main thing to do on the screen. */
  className?: 'ae-link' | 'ae-submit';
  children: ReactNode;
}) {
  return href === undefined ? null : (
    <a className={className} href={href}>
      {children}
    </a>
  );
}
