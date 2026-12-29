import {
  browserFlowMessages,
  errorPageMessage,
  signOutMessages,
} from '@katipwork/auth-engine-core';
import type { Layout } from './card.js';
import { FlowNotice, queryOf, type SearchParams } from './flow-page.js';
import type { AuthEngine } from './server.js';
import { tenantPage } from './tenant-page.js';
import { streamed } from './streamed.js';
import { report } from './upstream.js';

const codes = [
  'flow_not_found',
  'redirect_url_not_allowed',
  'login_challenge_not_found',
  'rate_limited',
];

interface FlowErrorProps {
  auth: AuthEngine;
  searchParams: SearchParams;
  layout?: Layout;
}

/** The page that `browser_error_url` names: auth-engine sends a browser there with `?error=`. */
export function FlowError(props: FlowErrorProps) {
  return streamed(ErrorPage, props);
}

async function ErrorPage({ auth, searchParams, layout = 'page' }: FlowErrorProps) {
  const { language, brand } = await tenantPage(auth);
  const { error } = await queryOf('FlowError', searchParams);
  // Only a code that is known is written to the log: anybody can write the query.
  if (typeof error === 'string' && codes.includes(error) && error !== 'flow_not_found') {
    report(
      error === 'redirect_url_not_allowed'
        ? 'A flow was refused with "redirect_url_not_allowed": is the `returnTo` in the ' +
            'Tenant’s `allowed_urls`, character for character?'
        : `A flow was refused with "${error}".`,
    );
  }
  const words = browserFlowMessages[language];
  const signedIn = await mayBeSignedIn(auth);
  return (
    <FlowNotice
      layout={layout}
      {...brand}
      language={language}
      heading={words.errorHeading}
      lead={signedIn ? '' : words.errorLead}
      message={errorPageMessage(error, language, { signedIn })}
      // auth-engine sends somebody who is signed in on from here to the Tenant's default address.
      link={{
        href: auth.signInUrl({ language }),
        text: signedIn ? signOutMessages[language].continueTo(brand.appName) : words.startAgain,
      }}
    />
  );
}

/**
 * Whether somebody is, or may be, signed in. auth-engine is asked, since a cookie can be of a
 * Session that has ended. Where it cannot say, the page is drawn with words that are true either
 * way.
 */
async function mayBeSignedIn(auth: AuthEngine) {
  try {
    return (await auth.getSession()) !== null;
  } catch (error) {
    report(`Could not ask who is signed in: ${String(error)}`);
    return true;
  }
}
