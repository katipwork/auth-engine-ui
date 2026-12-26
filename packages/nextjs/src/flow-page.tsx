// What the pages of Browser Flows share. Server only.
import {
  browserFlowMessages,
  isGuarded,
  messages,
  type BrowserFlow,
  type Language,
  type SignInError,
} from '@katipwork/auth-engine-core';
import type { ReactNode } from 'react';
import { Card, type Look } from './card.js';
import './code-sign-in.css';

/** The `searchParams` of a page of the App Router, as Next.js hands them over. */
export type SearchParams =
  | Promise<Record<string, string | string[] | undefined>>
  | Record<string, string | string[] | undefined>;

export async function queryOf(component: string, searchParams: SearchParams | undefined) {
  if (searchParams === undefined) {
    throw new Error(
      `<${component} /> needs the \`searchParams\` of its page: ` +
        `<${component} auth={auth} searchParams={searchParams} />`,
    );
  }
  return searchParams;
}

const said = new Set<string>();

/** For what would otherwise be written at every load of a page. */
export function reportOnce(message: string) {
  if (said.has(message)) return;
  said.add(message);
  console.warn(`[auth-engine] ${message}`);
}

/** The ways of a step that can be drawn. The rest are written to the log. */
export function drawnWays({ methods }: BrowserFlow, drawn: string[]) {
  const ways = new Set<string>();
  for (const method of methods) {
    if (!drawn.includes(method.method)) {
      reportOnce(`The way "${method.method}" of a flow is not drawn yet.`);
    } else if (isGuarded(method)) {
      reportOnce(
        `The way "${method.method}" of a flow is guarded with Turnstile, which is not shown yet.`,
      );
    } else {
      ways.add(method.method);
    }
  }
  return ways;
}

export const failureMessage = (
  error: SignInError | undefined,
  language: Language,
  /** In the words of the page. */
  notAvailable = messages[language].notAvailable,
) => (error?.kind === 'unreachable' ? messages[language].unreachable : notAvailable);

/**
 * A card with words and one way on, and no form. The focus is put on the heading, with the words
 * as its description, so that a screen reader says them after the page has loaded.
 */
export function FlowNotice({
  language,
  heading,
  lead,
  message,
  link,
  children,
  ...look
}: Look & {
  language: Language;
  heading?: string;
  lead?: string;
  message: string;
  link?: { href: string; text: string } | undefined;
  /** What stands under the way on. */
  children?: ReactNode;
}) {
  return (
    <Card
      language={language}
      heading={heading ?? messages[language].signIn}
      lead={lead ?? messages[language].signInLead}
      focusOn="flow-message"
      {...look}
    >
      <div className="ae-alert" role="alert" id="flow-message">
        {message}
      </div>
      {link ? (
        // A whole navigation: an empty address loads this page again.
        <a className="ae-submit" href={link.href}>
          {link.text}
        </a>
      ) : null}
      {children}
    </Card>
  );
}

export const tryAgain = (language: Language) => ({
  href: '',
  text: browserFlowMessages[language].tryAgain,
});
