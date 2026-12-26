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

/**
 * `page` fills the window with the page colour and centres the card in it. `card` draws the card
 * only, for a page of the application that has a header or a menu of its own.
 */
export type Layout = 'page' | 'card';

/** How an application has the card drawn, on every screen. */
export interface Look extends Brand {
  layout?: Layout;
}

/** The one card that every page is drawn in. */
export function Card({
  language,
  layout = 'page',
  appName,
  logo,
  heading,
  headingRef,
  focusOn,
  lead,
  children,
}: Look & {
  language: Language;
  heading: string;
  /** For giving the heading the focus when what is in the card changes. */
  headingRef?: Ref<HTMLHeadingElement>;
  /**
   * The id of what the heading is read with, where it takes the focus as the page loads. Empty
   * where the line under it is all there is to read.
   */
  focusOn?: string;
  lead: ReactNode;
  children: ReactNode;
}) {
  const leadId = useId();
  const card = (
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
        <h1
          className="ae-heading"
          ref={headingRef}
          tabIndex={-1}
          autoFocus={focusOn !== undefined}
          // Not the attribute of `autoFocus`, which React leaves out where it draws in the browser.
          data-ae-read={focusOn !== undefined || undefined}
          aria-describedby={focusOn ? `${leadId} ${focusOn}` : leadId}
        >
          {heading}
        </h1>
        <p className="ae-lead" id={leadId}>
          {lead}
        </p>
      </div>
      {children}
    </div>
  );
  return (
    <div className={`${rootClass} ae-sign-in`} lang={language}>
      {layout === 'page' ? <div className="ae-page">{card}</div> : card}
    </div>
  );
}
