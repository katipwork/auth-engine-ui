import { browserFlowMessages, errorPageMessage } from '@katipwork/auth-engine-core';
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
  return (
    <FlowNotice
      layout={layout}
      {...brand}
      language={language}
      heading={words.errorHeading}
      lead={words.errorLead}
      message={errorPageMessage(error, language)}
      link={{ href: auth.signInUrl({ language }), text: words.startAgain }}
    />
  );
}
