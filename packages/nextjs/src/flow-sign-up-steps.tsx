// The steps of a sign-up flow: `sign_up`, `closed`, `code` and `link`. Server only. The second
// step, and the flow once it has become a sign-in, are drawn as those of any other.
import {
  clientFlowMessages,
  flowWays,
  isPasswordRefusal,
  messages,
  providersOf,
  signUpErrorOf,
  signUpFlowError,
  signUpMessages,
  signUpWayOf,
  type BrowserFlow,
  type FlowWay,
  type PhoneCountry,
  type ProviderLooks,
} from '@katipwork/auth-engine-core';
import type { ReactNode } from 'react';
import { Card, type Look } from './card.js';
import { CancelWay } from './flow-cancel.js';
import { EmailCodeForm, PhoneCodeForm, WayLinks } from './flow-code-forms.js';
import { CodeStep, LinkStep, reportFlowError } from './flow-code-steps.js';
import { drawnWays, FlowNotice, reportOnce } from './flow-page.js';
import { cancelledWords, ProvidersOnly, ProviderWays } from './flow-providers.js';
import { SignUpFlowForm } from './flow-sign-up-form.js';
import './flow-codes.css';

/** What auth-engine asks for unless a Tenant asks for more. */
const usualMinLength = 8;

interface Step {
  flow: BrowserFlow;
  look: Look;
}

/** What the `?flow=` of the page and the rest of its address say. */
interface Query {
  id: string;
  way: string | string[] | undefined;
}

/** The screen of a step of signing up, or nothing where the flow is at another. */
export function drawSignUpStep(
  flow: BrowserFlow,
  look: Look,
  query: Query,
  defaultCountry: PhoneCountry | undefined,
  looks: ProviderLooks,
): ReactNode {
  if (flow.kind !== 'sign_up') return null;
  switch (flow.step) {
    case 'sign_up':
      return (
        <Register
          flow={flow}
          look={look}
          query={query}
          defaultCountry={defaultCountry}
          looks={looks}
        />
      );
    case 'closed':
      return <Closed flow={flow} look={look} />;
    case 'code':
      return <Code flow={flow} look={look} />;
    case 'link':
      return <Link flow={flow} look={look} />;
    default:
      return null;
  }
}

const signIn = ({ sign_in_url: href, language }: BrowserFlow) =>
  href ? { href, text: messages[language].signIn } : undefined;

/** "Have an account? Sign in", where the flow says where that is. */
function HaveAccount({ flow }: { flow: BrowserFlow }) {
  const to = signIn(flow);
  return to ? (
    <p className="ae-ask">
      {signUpMessages[flow.language].haveAccount}{' '}
      <a className="ae-link" href={to.href}>
        {to.text}
      </a>
    </p>
  ) : null;
}

// Writes down what was wrong where it is not of the person's doing.
function reportSignUpError(flow: BrowserFlow) {
  const { error } = flow;
  if (error?.code !== 'invalid_traits') return reportFlowError(flow);
  // auth-engine names a Trait only where the User manages it themselves.
  const trait = error.field?.replace(/^traits\./, '').replace(/[^\w.-]/g, '');
  reportOnce(
    `A registration was refused with "invalid_traits": the Tenant's Traits Schema requires ` +
      `${trait ? `the Trait "${trait}"` : 'a Trait'}, and these pages collect none. Make it ` +
      'optional in the schema, or close sign-up and create the Users from your backend.',
  );
}

const leads = {
  password: 'lead',
  email_code: 'passwordlessLead',
  phone_code: 'phoneLead',
} as const;

function Register({
  flow,
  look,
  query,
  defaultCountry,
  looks,
}: Step & { query: Query; defaultCountry: PhoneCountry | undefined; looks: ProviderLooks }) {
  const { language, action, csrf_token: csrfToken, values } = flow;
  const words = messages[language];
  const own = signUpMessages[language];
  drawnWays(flow, ['password', 'email_code', 'phone_code', 'provider', 'cancel']);
  const { way, error: told } = signUpWayOf(flow, query.way);
  const cancelled = cancelledWords(flow, told);
  const error = cancelled ? undefined : told;
  const news = cancelled ? (
    <div className="ae-notice" role="status" id="flow-notice">
      {cancelled}
    </div>
  ) : null;
  if (!way) {
    if (providersOf(flow).length > 0) {
      if (error) reportSignUpError(flow);
      return (
        <ProvidersOnly
          flow={flow}
          looks={looks}
          look={look}
          heading={own.heading}
          lead={flow.client && clientFlowMessages[language].continueTo(flow.client.client_name)}
          cancelled={cancelled}
          message={error && signUpFlowError(flow, usualMinLength)?.message}
        >
          <div className="ae-links">
            <HaveAccount flow={flow} />
          </div>
        </ProvidersOnly>
      );
    }
    return (
      <FlowNotice
        {...look}
        language={language}
        heading={own.heading}
        lead=""
        message={own.notAvailable}
        link={signIn(flow)}
      >
        <CancelWay flow={flow} />
      </FlowNotice>
    );
  }
  const minLength =
    flow.methods
      .find(({ method }) => method === 'password')
      ?.fields.find(({ name }) => name === 'password')?.min_password_length ?? usualMinLength;
  if (error) reportSignUpError(flow);
  const said = error && signUpFlowError(flow, minLength);
  // Under its field where the form of this way has one, and else over the form.
  const under = (field: 'email' | 'password' | 'phone') =>
    said?.field === field &&
    (field === 'phone'
      ? way === 'phone_code'
      : field === 'email'
        ? way !== 'phone_code'
        : way === 'password')
      ? said.message
      : undefined;
  const fieldSaid = under('email') ?? under('password') ?? under('phone');
  const message = fieldSaid ? undefined : said?.message;
  const refusal =
    under('password') && error
      ? isPasswordRefusal(error.code)
        ? error.code
        : // A field that was sent empty is as short as one can be.
          'password_too_short'
      : undefined;

  const ways = flowWays(flow);
  const to = (other: FlowWay, text: string) =>
    ways.includes(other) ? [{ href: `?flow=${query.id}&way=${other}`, text }] : [];
  const links =
    way === 'password'
      ? [...to('email_code', own.withoutPassword), ...to('phone_code', words.usePhone)]
      : way === 'email_code'
        ? [...to('password', own.withPassword), ...to('phone_code', words.usePhone)]
        : to(ways.includes('password') ? 'password' : 'email_code', words.useEmail);
  // Chosen since the answer, so that the person is taken to the top of a new screen.
  const chosen = query.way === way;
  const alert = (
    // There from the start, so that the field with the focus can be described by it.
    <div className="ae-alert" role="alert" id="flow-message">
      {message}
    </div>
  );

  return (
    <Card
      language={language}
      heading={own.heading}
      // Whom it is for, as at signing in, and that a code is sent.
      lead={
        flow.client ? (
          <>
            {clientFlowMessages[language].continueTo(flow.client.client_name)}
            <br />
            {own[leads[way]]}
          </>
        ) : (
          own[leads[way]]
        )
      }
      {...(chosen
        ? { focusOn: 'flow-message' }
        : cancelled
          ? { focusOn: 'flow-notice flow-message' }
          : {})}
      {...look}
    >
      {news}
      <ProviderWays flow={flow} looks={looks} />
      {way === 'phone_code' ? (
        <PhoneCodeForm
          key={action}
          language={language}
          action={action}
          csrfToken={csrfToken}
          flowId={query.id}
          phone={values['phone'] ?? ''}
          error={under('phone')}
          message={message}
          focused={error !== undefined}
          defaultCountry={defaultCountry}
        />
      ) : way === 'email_code' ? (
        <>
          {alert}
          <EmailCodeForm
            key={action}
            language={language}
            action={action}
            csrfToken={csrfToken}
            email={values['email'] ?? ''}
            error={under('email')}
            focused={error !== undefined}
            describedBy={message ? 'flow-message' : undefined}
          />
        </>
      ) : (
        <>
          {alert}
          <SignUpFlowForm
            key={action}
            language={language}
            action={action}
            csrfToken={csrfToken}
            email={values['email'] ?? ''}
            emailError={under('email')}
            minLength={minLength}
            refusal={refusal}
            focused={error ? (under('password') ? 'password' : 'email') : undefined}
            describedBy={message ? 'flow-message' : undefined}
          />
        </>
      )}
      <WayLinks flowId={query.id} links={links}>
        <HaveAccount flow={flow} />
      </WayLinks>
      <CancelWay flow={flow} />
    </Card>
  );
}

function Closed({ flow, look }: Step) {
  const { language } = flow;
  const own = signUpMessages[language];
  drawnWays(flow, ['cancel']);
  // A closed sign-up is told by the step. What else was wrong, with a provider, is said too.
  if (signUpErrorOf(flow)) reportSignUpError(flow);
  const said = signUpFlowError(flow, usualMinLength);
  const cancelled = cancelledWords(flow, signUpErrorOf(flow));
  const to = signIn(flow);
  return (
    <Card
      language={language}
      heading={own.closedHeading}
      lead={own.closedLead(look.appName)}
      focusOn=""
      {...look}
    >
      {cancelled ? (
        <div className="ae-notice" role="status">
          {cancelled}
        </div>
      ) : null}
      <div className="ae-alert" role="alert" id="flow-message">
        {cancelled ? null : said?.message}
      </div>
      {to ? (
        <a className="ae-submit" href={to.href}>
          {to.text}
        </a>
      ) : null}
      <CancelWay flow={flow} />
    </Card>
  );
}

function Code({ flow, look }: Step) {
  const own = signUpMessages[flow.language];
  // A form that was posted twice says nothing of the step that is drawn.
  const told = { ...flow };
  if (!signUpErrorOf(flow)) delete told.error;
  return (
    <CodeStep flow={told} text={own} confirm={own.confirmAndGoOn} look={look}>
      <div className="ae-links">
        <HaveAccount flow={flow} />
      </div>
    </CodeStep>
  );
}

function Link({ flow, look }: Step) {
  const own = signUpMessages[flow.language];
  return (
    <LinkStep
      flow={flow}
      look={look}
      signIn={signIn(flow)}
      text={{
        heading: own.linkHeading,
        lead: own.linkLead,
        confirm: own.confirmAndGoOn,
        back: own.signUpAgain,
        broken: own.brokenLink,
        notAvailable: own.notAvailable,
      }}
    />
  );
}
