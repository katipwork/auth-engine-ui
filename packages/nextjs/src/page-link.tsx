'use client';

import './code-sign-in.css';
import type { ReactNode } from 'react';

/**
 * A link to another page of the application, or nothing where there is none to go to. It is a
 * whole navigation.
 */
export function PageLink({ href, children }: { href: string | undefined; children: ReactNode }) {
  return href === undefined ? null : (
    <a className="ae-link" href={href}>
      {children}
    </a>
  );
}
