import '@katipwork/auth-engine-tokens/tokens.css';
import './sign-in.css';
import type { Language } from '@katipwork/auth-engine-core';
import { rootClass } from '@katipwork/auth-engine-tokens';
import type { ReactNode } from 'react';

/** What the application calls itself on every page. */
export interface Brand {
  appName?: string;
  logo?: string;
}

/** The one card that every page is drawn in. */
export function Card({
  language,
  appName,
  logo,
  heading,
  lead,
  children,
}: Brand & { language: Language; heading: string; lead: string; children: ReactNode }) {
  return (
    <div className={`${rootClass} ae-sign-in`} lang={language}>
      <div className="ae-card">
        <div className="ae-header">
          {appName || logo ? (
            <div className="ae-brand">
              {/* No words of its own: the name stands beside it, or is part of the picture. A
                  plain img, since next/image would need configuration in the application. */}
              {logo ? <img className="ae-logo" src={logo} alt="" /> : null}
              {appName ? <span>{appName}</span> : null}
            </div>
          ) : null}
          <h1 className="ae-heading">{heading}</h1>
          <p className="ae-lead">{lead}</p>
        </div>
        {children}
      </div>
    </div>
  );
}
