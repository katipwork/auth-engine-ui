import '@katipwork/auth-engine-tokens/tokens.css';
import './sign-in.css';
import type { Language } from '@katipwork/auth-engine-core';
import { rootClass } from '@katipwork/auth-engine-tokens';
import { useId, type ReactNode, type Ref } from 'react';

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
  headingRef,
  lead,
  children,
}: Brand & {
  language: Language;
  heading: string;
  /** For giving the heading the focus when what is in the card changes. */
  headingRef?: Ref<HTMLHeadingElement>;
  lead: string;
  children: ReactNode;
}) {
  const leadId = useId();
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
          {/* Described by the line under it, so that both are read when it is given the focus. */}
          <h1 className="ae-heading" ref={headingRef} tabIndex={-1} aria-describedby={leadId}>
            {heading}
          </h1>
          <p className="ae-lead" id={leadId}>
            {lead}
          </p>
        </div>
        {children}
      </div>
    </div>
  );
}
