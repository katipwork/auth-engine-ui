import {
  AuthEngineError,
  browserFlowCookies,
  browserFlowErrorMessage,
  browserFlowMessages,
  flowCookieName,
  isFlowId,
  messages,
  signInError,
  type BrowserFlow,
} from '@katipwork/auth-engine-core';
import { headers } from 'next/headers.js';
import { redirect } from 'next/navigation.js';
import { connection } from 'next/server.js';
import { Card, type Layout, type Look } from './card.js';
import { tenantIdOf } from './config.js';
import {
  failureMessage,
  FlowNotice,
  queryOf,
  reportOnce,
  tryAgain,
  type SearchParams,
} from './flow-page.js';
import { PasswordFlowForm } from './flow-password-form.js';
import { internals } from './internals.js';
import type { AuthEngine } from './server.js';
import { tenantPage } from './tenant-page.js';
import { report } from './upstream.js';

/**
 * The sign-in page of a Browser Flow, for the page that `browser_sign_in_url` names. It reads the
 * flow of `?flow=` and draws it; without one it sends the browser to auth-engine to begin.
 */
export async function SignIn({
  auth,
  searchParams,
  layout = 'page',
}: {
  auth: AuthEngine;
  searchParams: SearchParams;
  layout?: Layout;
}) {
  // Before anything that could be caught: it keeps the page from being built ahead of a request.
  await connection();
  const { options, client } = auth[internals];
  const tenantId = tenantIdOf(options);
  const { flow: id } = await queryOf('SignIn', searchParams);
  const look: Look = {
    layout,
    ...(options.appName ? { appName: options.appName } : {}),
    ...(options.logo ? { logo: options.logo } : {}),
  };

  if (id === undefined) return begin(auth, look);

  // For the screens that have no flow, and so no language of one.
  const without = async () => (await tenantPage(auth)).language;
  const over = async () => {
    const language = await without();
    const words = browserFlowMessages[language];
    return (
      <FlowNotice
        {...look}
        language={language}
        message={words.over}
        link={{ href: auth.signInUrl({ language }), text: words.startAgain }}
      />
    );
  };
  if (!isFlowId(id)) return over();

  const cookie = browserFlowCookies((await headers()).get('cookie'), tenantId);
  let flow: BrowserFlow;
  try {
    flow = await client().getBrowserFlow(tenantId, id, cookie);
  } catch (error) {
    if (error instanceof AuthEngineError && error.code === 'flow_not_found') {
      report(
        cookie.includes(`${flowCookieName(tenantId)}=`)
          ? 'A flow was not found, though the browser sent a flow cookie. It is normal for one ' +
              'that has expired. If it happens to every flow, check that `tenantId` and ' +
              '`publishableKey` are of the same Tenant, and `url` of the same auth-engine.'
          : 'A flow was not found, and the browser sent no flow cookie of this Tenant. If it ' +
              'happens to every flow, check that the pages and `/v1/` are on one host (or both ' +
              'on localhost), that the host is served over HTTPS (but for localhost), that ' +
              'cookies are allowed, and `tenantId`.',
      );
      return over();
    }
    report(`Could not read the flow: ${String(error)}`);
    const language = await without();
    return (
      <FlowNotice
        {...look}
        language={language}
        message={failureMessage(signInError(error), language)}
        link={tryAgain(language)}
      />
    );
  }
  return draw(auth, flow, look);
}

// Without `?flow=`. It is the only time that the browser is sent on by itself, so that nothing
// that is not set up can make a loop: a flow that cannot be read is told, with a link.
async function begin(auth: AuthEngine, look: Look) {
  const { tenant, error, language } = await tenantPage(auth);
  // Asked first, so that a browser is not sent to an auth-engine that does not answer.
  if (!tenant) {
    return (
      <FlowNotice
        {...look}
        language={language}
        message={failureMessage(error, language)}
        link={tryAgain(language)}
      />
    );
  }
  if (tenant.session_cookie !== 'enabled') {
    report('Browser Flows need cookie mode. Set the Tenant’s `session_cookie` to `enabled`.');
    return <FlowNotice {...look} language={language} message={messages[language].notAvailable} />;
  }
  const url = auth.signInUrl();
  // Whether flows are on is not told to this server: the browser would be, by a bare 404.
  reportOnce(
    `Sending the browser to ${url.split('?')[0]} to begin. If auth-engine answers \`not_found\` ` +
      'there, check that the Tenant’s `browser_flows` is `enabled`, that `tenantId` is its id, ' +
      'and that the host is that of its `browser_sign_in_url`.',
  );
  redirect(url);
}

// Chosen by the `kind` and the `step` of the flow. A later step is added here.
function draw(auth: AuthEngine, flow: BrowserFlow, look: Look) {
  const { language } = flow;
  if (flow.kind === 'sign_in' && flow.step === 'credentials') {
    return <Credentials auth={auth} flow={flow} look={look} />;
  }
  report(`The step "${flow.step}" of a ${flow.kind} flow cannot be drawn yet.`);
  return (
    <FlowNotice
      {...look}
      language={language}
      message={messages[language].unsupportedStep}
      link={{
        href: auth.signInUrl({ language }),
        text: messages[language].backToSignIn,
      }}
    />
  );
}

function Credentials({ auth, flow, look }: { auth: AuthEngine; flow: BrowserFlow; look: Look }) {
  const { language, error, values } = flow;
  for (const { method } of flow.methods) {
    if (method !== 'password') reportOnce(`The way "${method}" of a flow is not drawn yet.`);
  }
  if (!flow.methods.some(({ method }) => method === 'password')) {
    return (
      <FlowNotice
        {...look}
        language={language}
        message={messages[language].unsupportedStep}
        link={{ href: auth.signInUrl({ language }), text: messages[language].backToSignIn }}
      />
    );
  }
  if (error && !['invalid_credentials', 'rate_limited'].includes(error.code)) {
    report(`A sign-in was answered with "${error.code.replace(/[^\w]/g, '')}".`);
  }
  // Only what the form holds goes to the browser, and never the flow as a whole.
  return (
    <Card
      language={language}
      heading={messages[language].signIn}
      lead={messages[language].signInLead}
      {...look}
    >
      {/* There from the start, so that the field with the focus can be described by it. */}
      <div className="ae-alert" role="alert" id="flow-message">
        {error ? browserFlowErrorMessage(error, language) : null}
      </div>
      <PasswordFlowForm
        key={flow.action}
        language={language}
        action={flow.action}
        csrfToken={flow.csrf_token}
        email={values['email'] ?? ''}
        describedBy={error ? 'flow-message' : undefined}
      />
    </Card>
  );
}
