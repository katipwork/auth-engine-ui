// The steps of the flows of a forgotten password and of an invitation. Server only.
import {
  messages,
  passwordFlowMessages,
  passwordResetMessages,
  resetFlowErrorMessage,
  type BrowserFlow,
} from '@katipwork/auth-engine-core';
import type { ReactNode } from 'react';
import { Card, type Look } from './card.js';
import { CancelWay } from './flow-cancel.js';
import { FlowForm, FlowSubmit } from './flow-form.js';
import { drawnWays, FlowNotice, reportOnce } from './flow-page.js';
import { ForgotPasswordFlowForm, NewPasswordFlowForm } from './flow-password-step-forms.js';
import { report } from './upstream.js';

/** What auth-engine asks for unless a Tenant asks for more, and the flow does not say. */
const usualMinLength = 8;

interface Step {
  flow: BrowserFlow;
  look: Look;
}

/** The methods that the screen of each step draws. */
const drawn: Partial<Record<BrowserFlow['step'], string[]>> = {
  password_reset: ['email', 'cancel'],
  link_sent: ['start_over', 'cancel'],
  new_password: ['password', 'cancel'],
  link_over: ['start_over', 'cancel'],
  closed: ['cancel'],
};

/** The screen of a step of a password, or nothing where the flow is at another step. */
export function drawPasswordStep(flow: BrowserFlow, look: Look): ReactNode {
  const { kind, step } = flow;
  if (kind !== 'password_reset' && kind !== 'invitation') return null;
  // Says in the log which of them are not drawn.
  if (drawn[step]) drawnWays(flow, drawn[step]);
  switch (step) {
    case 'password_reset':
      return <Ask flow={flow} look={look} />;
    case 'link_sent':
      return <Sent flow={flow} look={look} />;
    case 'new_password':
      return <Choose flow={flow} look={look} />;
    case 'link_over':
      return <Over flow={flow} look={look} />;
    case 'closed':
      return <Closed flow={flow} look={look} />;
    default:
      return null;
  }
}

// The codes that a person brings about. Any other is of the set-up, and the log names it.
const usual = [
  'identifier_not_found',
  'invalid_request',
  'password_too_short',
  'password_too_long',
  'password_breached',
  'rate_limited',
  'captcha_required',
  'captcha_failed',
];

/**
 * The `error` of the flow, but for one that says only that the form of an earlier step was posted,
 * as by a second press without a script or from a second tab. The step that is drawn is the truth
 * then, and there is nothing to try again.
 */
const errorOf = ({ error }: BrowserFlow) =>
  error?.code === 'invalid_request' && error.field === 'method' ? undefined : error;

/** What was wrong, and whether it is said under the field or over the form. */
function wrong(flow: BrowserFlow, field: 'email' | 'password', minLength = usualMinLength) {
  const { language } = flow;
  const error = errorOf(flow);
  if (!error) return {};
  if (!usual.includes(error.code)) {
    report(`A step of a ${flow.kind} flow was answered with "${error.code.replace(/\W/g, '')}".`);
  }
  const message = resetFlowErrorMessage(error, language, minLength);
  return error.field === field || error.code === 'identifier_not_found'
    ? { underField: message }
    : { overForm: message };
}

/** There from the start, so that the field with the focus can be described by it. */
const Alert = ({ children }: { children: ReactNode }) => (
  <div className="ae-alert" role="alert" id="flow-message">
    {children}
  </div>
);

const BackToSignIn = ({ flow }: { flow: BrowserFlow }) =>
  flow.sign_in_url ? (
    <div className="ae-links">
      <a className="ae-link" href={flow.sign_in_url}>
        {messages[flow.language].backToSignIn}
      </a>
    </div>
  ) : null;

function Ask({ flow, look }: Step) {
  const { language, values } = flow;
  const words = passwordResetMessages[language];
  // A step with no way to ask has no form. So it is where the way is guarded with Turnstile and
  // there is no site key, which the log has been told.
  if (!flow.methods.some(({ method }) => method === 'email')) {
    return (
      <FlowNotice
        {...look}
        language={language}
        heading={words.forgotHeading}
        lead=""
        message={words.cannotSend}
        link={
          flow.sign_in_url
            ? { href: flow.sign_in_url, text: messages[language].backToSignIn }
            : undefined
        }
      >
        <CancelWay flow={flow} />
      </FlowNotice>
    );
  }
  const { underField, overForm } = wrong(flow, 'email');
  return (
    <Card language={language} heading={words.forgotHeading} lead={words.forgotLead} {...look}>
      <Alert>{overForm}</Alert>
      <ForgotPasswordFlowForm
        key={flow.action}
        language={language}
        action={flow.action}
        csrfToken={flow.csrf_token}
        email={values['email'] ?? ''}
        fieldError={underField}
        describedBy={overForm ? 'flow-message' : undefined}
      />
      <BackToSignIn flow={flow} />
      <CancelWay flow={flow} />
    </Card>
  );
}

// The same for an address with an account and for one without, as the flow is.
function Sent({ flow, look }: Step) {
  const { language } = flow;
  const error = errorOf(flow);
  const words = passwordResetMessages[language];
  return (
    <Card
      language={language}
      heading={words.sentHeading}
      lead={words.sentLead(flow.sent_to ?? '')}
      // Read with the lead when the page has loaded.
      focusOn=""
      {...look}
    >
      <Alert>{error ? resetFlowErrorMessage(error, language, usualMinLength) : null}</Alert>
      <div className="ae-form">
        <div className="ae-who">
          {/* The flow tells no time to ask again, so none is counted down and no sending is
              promised. */}
          <p className="ae-countdown">{passwordFlowMessages[language].linkLimit}</p>
          <FlowForm action={flow.action} csrfToken={flow.csrf_token} method="start_over">
            <FlowSubmit className="ae-link">{messages[language].otherEmail}</FlowSubmit>
          </FlowForm>
        </div>
        <BackToSignIn flow={flow} />
      </div>
      <CancelWay flow={flow} />
    </Card>
  );
}

function Choose({ flow, look }: Step) {
  const { language } = flow;
  const words = passwordResetMessages[language];
  const invited = flow.kind === 'invitation';
  const field = flow.methods
    .find(({ method }) => method === 'password')
    ?.fields.find(({ name }) => name === 'password');
  if (!field) reportOnce(`A ${flow.kind} flow at "new_password" offers no password field.`);
  const minLength = field?.min_password_length ?? usualMinLength;
  const { underField, overForm } = wrong(flow, 'password', minLength);
  return (
    <Card
      language={language}
      heading={invited ? words.welcomeHeading : words.resetHeading}
      lead={invited ? words.welcomeLead : words.resetLead}
      {...look}
    >
      <Alert>{overForm}</Alert>
      <NewPasswordFlowForm
        key={flow.action}
        language={language}
        action={flow.action}
        csrfToken={flow.csrf_token}
        invited={invited}
        minLength={minLength}
        refusal={underField ? flow.error?.code : undefined}
        fieldError={underField}
        describedBy={overForm ? 'flow-message' : undefined}
      />
      <CancelWay flow={flow} />
    </Card>
  );
}

function Over({ flow, look }: Step) {
  const { language } = flow;
  const error = errorOf(flow);
  const words = passwordResetMessages[language];
  const invited = flow.kind === 'invitation';
  return (
    <Card
      language={language}
      heading={words.expiredHeading}
      lead={invited ? passwordFlowMessages[language].invitationOverLead : words.expiredLead}
      focusOn=""
      {...look}
    >
      <Alert>{error ? resetFlowErrorMessage(error, language, usualMinLength) : null}</Alert>
      <div className="ae-form">
        {flow.methods.some(({ method }) => method === 'start_over') ? (
          <FlowForm action={flow.action} csrfToken={flow.csrf_token} method="start_over">
            <FlowSubmit>{words.askNewLink}</FlowSubmit>
          </FlowForm>
        ) : null}
        <BackToSignIn flow={flow} />
      </div>
      <CancelWay flow={flow} />
    </Card>
  );
}

// A password cannot be asked for by email here. A link that was sent goes on working.
function Closed({ flow, look }: Step) {
  const { language } = flow;
  const words = passwordResetMessages[language];
  return (
    <Card
      language={language}
      heading={words.forgotHeading}
      lead={words.noEmail}
      focusOn=""
      {...look}
    >
      <BackToSignIn flow={flow} />
      <CancelWay flow={flow} />
    </Card>
  );
}
