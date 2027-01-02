import {
  asProviderSaid,
  AuthEngineError,
  browserFlowCookies,
  browserFlowMessages,
  clientFlowMessages,
  codeFlowError,
  flowCodeMessages,
  flowCookieName,
  flowWayOf,
  flowWays,
  isFlowId,
  isPhoneCountry,
  messages,
  passwordResetMessages,
  providersOf,
  signInError,
  signUpMessages,
  type BrowserFlow,
  type FlowWay,
  type Language,
  type ProviderLooks,
  type SignInError,
  type SignInOptions,
} from '@katipwork/auth-engine-core';
import { headers } from 'next/headers.js';
import { redirect } from 'next/navigation.js';
import { connection } from 'next/server.js';
import type { ReactNode } from 'react';
import { Card, type Layout, type Look } from './card.js';
import { tenantIdOf } from './config.js';
import { CancelWay } from './flow-cancel.js';
import { WayLinks } from './flow-code-forms.js';
import { CodeStep, CodeWay, LinkStep, reportFlowError } from './flow-code-steps.js';
import {
  drawnWays,
  failureMessage,
  FlowNotice,
  queryOf,
  reportOnce,
  tryAgain,
  type SearchParams,
} from './flow-page.js';
import { LoadDocument } from './load-document.js';
import { PasswordFlowForm } from './flow-password-form.js';
import { drawPasswordStep } from './flow-password-steps.js';
import { cancelledWords, FlowNews, ProvidersOnly, ProviderWays } from './flow-providers.js';
import { drawSecondStep } from './flow-second-steps.js';
import { drawSettingsStep } from './flow-settings-steps.js';
import { drawSignUpStep } from './flow-sign-up-steps.js';
import { drawGuarded } from './flow-captcha-page.js';
import { internals } from './internals.js';
import type { AuthEngine } from './server.js';
import { tenantPage } from './tenant-page.js';
import { hasBrowserFlows, isNotThere, reportTooOld } from './too-old.js';
import { streamed } from './streamed.js';
import { report } from './upstream.js';

/** What `<SignIn />` and the other pages of a flow take. */
export interface FlowPageProps {
  auth: AuthEngine;
  searchParams: SearchParams;
  layout?: Layout;
}

/**
 * What one page does differently from another: what there is without a flow, and what it says of
 * one that cannot be read. A flow that can be read is drawn by its `kind` and `step`, whichever
 * page it is found on, since a flow changes its kind while its page is open.
 */
export interface Entry {
  /** The name of the component, for what is said to the developer. */
  component: string;
  /** Without `?flow=`. */
  begin: (auth: AuthEngine, look: Look) => ReactNode | Promise<ReactNode>;
  /** The heading and the line under it, for where there is no flow to draw. */
  words: (language: Language) => { heading: string; lead: string };
  /** What is said where the page does not work. Without it, that signing in does not. */
  notAvailable?: (language: Language) => string;
  /** What keeps the page from beginning, of what the Tenant says: written to the log. */
  unset?: (tenant: SignInOptions) => string | undefined;
  /** For a flow that is unknown, over, or not this browser's. */
  over: (auth: AuthEngine, look: Look, language: Language) => ReactNode;
}

/**
 * The sign-in page of a Browser Flow, for the page that `browser_sign_in_url` names. It reads the
 * flow of `?flow=` and draws it; without one it sends the browser to auth-engine to begin. A flow
 * with `signed_in_url` is not drawn: the browser is sent there.
 */
export function SignIn(props: FlowPageProps) {
  return streamed(SignInFlow, props);
}

function SignInFlow(props: FlowPageProps) {
  return flowPage(signInPage, props);
}

const signInPage: Entry = {
  component: 'SignIn',
  begin: (auth, look) =>
    beginAt(auth, look, signInPage, () => auth.signInUrl(), 'browser_sign_in_url'),
  words: (language) => ({
    heading: messages[language].signIn,
    lead: messages[language].signInLead,
  }),
  over: (auth, look, language) => (
    <FlowNotice
      {...look}
      {...signInPage.words(language)}
      language={language}
      message={browserFlowMessages[language].over}
      link={{ href: auth.signInUrl({ language }), text: browserFlowMessages[language].startAgain }}
    />
  ),
};

export async function flowPage(
  entry: Entry,
  { auth, searchParams, layout = 'page' }: FlowPageProps,
) {
  // Before anything that could be caught: it keeps the page from being built ahead of a request.
  await connection();
  const { options, client } = auth[internals];
  const tenantId = tenantIdOf(options);
  const { flow: id, way, section, form } = await queryOf(entry.component, searchParams);
  const look: Look = {
    layout,
    ...(options.appName ? { appName: options.appName } : {}),
    ...(options.logo ? { logo: options.logo } : {}),
  };

  if (id === undefined) return entry.begin(auth, look);

  // For the screens that have no flow, and so no language of one.
  const without = async () => (await tenantPage(auth)).language;
  const over = async () => entry.over(auth, look, await without());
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
    if (isNotThere(error)) reportTooOld('a request for a flow');
    else report(`Could not read the flow: ${String(error)}`);
    const language = await without();
    return (
      <FlowNotice
        {...look}
        {...entry.words(language)}
        language={language}
        message={failureMessage(signInError(error), language, entry.notAvailable?.(language))}
        link={tryAgain(language)}
      />
    );
  }
  // Another tab, say, has signed this browser in. Whether that is so is for auth-engine to say:
  // the page looks at this field and nothing else.
  if (flow.signed_in_url) return sendTo(flow.signed_in_url);
  return drawGuarded(flow, options.turnstileSiteKey, (drawn) =>
    draw(auth, drawn, look, { id, way, section, form }),
  );
}

// To an address at which auth-engine begins, whether from nothing or from a flow that there is.
async function sendTo(url: string) {
  // A script asked for this page, as it does where the application redirects here from a Server
  // Action or links here with `next/link`. It may not be the one to go to auth-engine.
  if ((await headers()).get('sec-fetch-dest') === 'empty') return <LoadDocument href={url} />;
  redirect(url);
}

// Without `?flow=`. A flow that cannot be read does not come here: it is told, with a link, so
// that nothing that is not set up can make a loop.
export async function beginAt(
  auth: AuthEngine,
  look: Look,
  entry: Entry,
  address: () => string,
  /** The setting of the Tenant that names this page. */
  setting: string,
) {
  const { tenant, error, language } = await tenantPage(auth);
  const cannotBegin = (why: SignInError | undefined) => (
    <FlowNotice
      {...look}
      {...entry.words(language)}
      language={language}
      message={failureMessage(why, language, entry.notAvailable?.(language))}
      link={tryAgain(language)}
    />
  );
  // Asked first, so that a browser is not sent to an auth-engine that does not answer.
  if (!tenant) return cannotBegin(error);
  // Nor to one with no Browser Flows, which would answer it in words that are not for a visitor.
  const { options, client } = auth[internals];
  try {
    if (!(await hasBrowserFlows(auth, client(), tenantIdOf(options)))) {
      reportTooOld('a request for a flow');
      return cannotBegin(undefined);
    }
  } catch (cause) {
    report(`Could not ask auth-engine for a flow: ${String(cause)}`);
    return cannotBegin(signInError(cause));
  }
  const unset = entry.unset?.(tenant);
  if (unset) {
    report(unset);
    return cannotBegin(undefined);
  }
  if (tenant.session_cookie !== 'enabled') {
    report('Browser Flows need cookie mode. Set the Tenant’s `session_cookie` to `enabled`.');
    return (
      <FlowNotice
        {...look}
        {...entry.words(language)}
        language={language}
        message={entry.notAvailable?.(language) ?? messages[language].notAvailable}
      />
    );
  }
  const url = address();
  // Whether flows are on is not told to this server: the browser would be, by a bare 404.
  reportOnce(
    `Sending the browser to ${url.split('?')[0]} to begin. If auth-engine answers \`not_found\` ` +
      'there, check that the Tenant’s `browser_flows` is `enabled`, that `tenantId` is its id, ' +
      `that its \`${setting}\` is set, and that the host is that of it.`,
  );
  return sendTo(url);
}

/**
 * The `?flow=` of the page, the `?way=` that a link between the ways adds to it, and the
 * `?section=` and `?form=` of the account page.
 */
interface Query {
  id: string;
  way: string | string[] | undefined;
  section: string | string[] | undefined;
  form: string | string[] | undefined;
}

function defaultCountryOf(auth: AuthEngine) {
  const { defaultCountry } = auth[internals].options;
  return defaultCountry && isPhoneCountry(defaultCountry) ? defaultCountry : undefined;
}

// Chosen by the `kind` and the `step` of the flow. A later step is added here.
function draw(auth: AuthEngine, flow: BrowserFlow, look: Look, query: Query) {
  const { language } = flow;
  const looks = auth[internals].options.providers ?? {};
  flow = asProviderSaid(flow);
  const reset = drawPasswordStep(flow, look);
  if (reset) return reset;
  const { traits } = auth[internals].options;
  // A settings flow has steps of its own, and shares no other with a sign-in.
  const own =
    flow.kind === 'settings'
      ? drawSettingsStep(flow, look, query, {
          providers: looks,
          traits,
          defaultCountry: defaultCountryOf(auth),
          timeZone: auth[internals].options.timeZone,
        })
      : drawSecondStep(flow, look, query, defaultCountryOf(auth), traits);
  if (own) return own;
  const signUp = drawSignUpStep(flow, look, query, defaultCountryOf(auth), looks, traits);
  if (signUp) return signUp;
  if (flow.kind === 'sign_in' && flow.step === 'credentials') {
    return <Credentials auth={auth} flow={flow} look={look} query={query} looks={looks} />;
  }
  if (flow.kind === 'sign_in' && flow.step === 'code') {
    return <CodeStep flow={flow} text={messages[language]} look={look} />;
  }
  if (flow.kind === 'sign_in' && flow.step === 'link') {
    const words = messages[language];
    return (
      <LinkStep
        flow={flow}
        look={look}
        text={{
          heading: words.linkHeading,
          lead: words.linkLead,
          confirm: words.signIn,
          back: words.backToSignIn,
          broken: flowCodeMessages[language].brokenLink,
          notAvailable: words.notAvailable,
        }}
      />
    );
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
    >
      <CancelWay flow={flow} />
    </FlowNotice>
  );
}

function Credentials({
  auth,
  flow,
  look,
  query,
  looks,
}: {
  auth: AuthEngine;
  flow: BrowserFlow;
  look: Look;
  query: Query;
  looks: ProviderLooks;
}) {
  const { language, values, notice } = flow;
  const reset = passwordResetMessages[language];
  // Only for what it writes to the log: which of them are shown is for `flowWayOf` to say.
  drawnWays(flow, ['password', 'email_code', 'phone_code', 'provider', 'cancel']);
  const { way, error: told } = flowWayOf(flow, query.way);
  const cancelled = cancelledWords(flow, told);
  const error = cancelled ? undefined : told;
  // Why the person is here, after a password was set, and that they came back from a provider
  // without going on: said on whichever way is shown.
  const news =
    notice || cancelled ? (
      <>
        {notice ? (notice === 'password_changed' ? reset.resetDone : reset.invitationDone) : null}
        {notice && cancelled ? <br /> : null}
        {cancelled}
      </>
    ) : null;
  if (!way) {
    reportFlowError(flow);
    if (providersOf(flow).length > 0) {
      return (
        <ProvidersOnly
          flow={flow}
          looks={looks}
          look={look}
          heading={messages[language].signIn}
          lead={
            flow.client
              ? clientFlowMessages[language].continueTo(flow.client.client_name)
              : messages[language].signInLead
          }
          news={news}
          message={error && codeFlowError(error, flow.step, language).message}
        >
          {flow.sign_up_url ? (
            <div className="ae-links">
              <NoAccount href={flow.sign_up_url} language={language} />
            </div>
          ) : null}
        </ProvidersOnly>
      );
    }
    return (
      <FlowNotice
        {...look}
        language={language}
        message={messages[language].unsupportedStep}
        link={{ href: auth.signInUrl({ language }), text: messages[language].backToSignIn }}
      >
        <CancelWay flow={flow} />
      </FlowNotice>
    );
  }
  reportFlowError(flow);
  // Chosen since the answer, so that the person is taken to the top of a new screen.
  const chosen = query.way === way;
  const said = <FlowNews>{news}</FlowNews>;
  const read = news ? 'flow-notice flow-message' : 'flow-message';
  const providers = <ProviderWays flow={flow} looks={looks} />;
  // Where the page of today asks: under the password, and by SMS where there is no email.
  const asks = way === 'password' || (way === 'phone_code' && flowWays(flow).length === 1);
  const links = (
    <WayLinks flowId={query.id} links={otherWays(flow, way, query.id)}>
      {asks && flow.sign_up_url ? <NoAccount href={flow.sign_up_url} language={language} /> : null}
    </WayLinks>
  );
  if (way !== 'password') {
    return (
      <CodeWay
        way={way}
        flow={flow}
        flowId={query.id}
        error={error}
        notice={
          <>
            {said}
            {providers}
          </>
        }
        // Read with the heading where no field takes the focus to be described by it.
        focusOn={chosen || (news && !error) ? read : undefined}
        defaultCountry={defaultCountryOf(auth)}
        links={links}
        look={look}
      />
    );
  }
  // Only what the form holds goes to the browser, and never the flow as a whole.
  return (
    <Card
      language={language}
      heading={messages[language].signIn}
      lead={
        flow.client
          ? clientFlowMessages[language].continueTo(flow.client.client_name)
          : messages[language].signInLead
      }
      {...(chosen ? { focusOn: read } : {})}
      {...look}
    >
      {/* The field with the focus is described by it, so that it is read out, until there is
          something wrong to say instead. */}
      {said}
      {providers}
      {/* There from the start, so that the field with the focus can be described by it. */}
      <div className="ae-alert" role="alert" id="flow-message">
        {error ? codeFlowError(error, flow.step, language).message : null}
      </div>
      <PasswordFlowForm
        key={flow.action}
        language={language}
        action={flow.action}
        csrfToken={flow.csrf_token}
        email={values['email'] ?? ''}
        describedBy={error ? 'flow-message' : news && !chosen ? 'flow-notice' : undefined}
        recoveryUrl={flow.recovery_url}
      />
      {links}
      <CancelWay flow={flow} />
    </Card>
  );
}

function NoAccount({ href, language }: { href: string; language: Language }) {
  const words = signUpMessages[language];
  return (
    <p className="ae-ask">
      {words.noAccount}{' '}
      <a className="ae-link" href={href}>
        {words.signUp}
      </a>
    </p>
  );
}

// The links under a way: to the other ways of the same flow.
function otherWays(flow: BrowserFlow, way: FlowWay, flowId: string) {
  const words = messages[flow.language];
  const ways = flowWays(flow);
  const to = (other: FlowWay, text: string) =>
    ways.includes(other) ? [{ href: `?flow=${flowId}&way=${other}`, text }] : [];
  switch (way) {
    case 'password':
      return [...to('email_code', words.useCode), ...to('phone_code', words.usePhone)];
    case 'email_code':
      return [...to('password', words.usePassword), ...to('phone_code', words.usePhone)];
    case 'phone_code':
      return to('password', words.useEmail);
  }
}
