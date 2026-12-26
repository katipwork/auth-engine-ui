// The screens of a code and of a link, server side. The steps `code` and `link` are of a flow of
// any kind: what differs from one kind to another is handed in.
import {
  codeFlowError,
  flowCodeMessages,
  isGuarded,
  isPersonsError,
  messages,
  type BrowserFlow,
  type FlowWay,
  type Messages,
  type PhoneCountry,
} from '@katipwork/auth-engine-core';
import type { ReactNode } from 'react';
import { Card, type Look } from './card.js';
import { CodeFlowForm, EmailCodeForm, NewCodeForm, PhoneCodeForm } from './flow-code-forms.js';
import { FlowForm, FlowSubmit } from './flow-form.js';
import { reportOnce } from './flow-page.js';
import './flow-codes.css';
import { report } from './upstream.js';

/** Writes down what was wrong where it is not of the person's doing. */
export function reportFlowError({ error, kind }: BrowserFlow) {
  if (error?.code === 'phone_not_allowed') {
    // A person causes it, and so does a Tenant that is not set up to send any.
    reportOnce(
      'A number was answered with "phone_not_allowed". If every number is, check the Tenant’s ' +
        '`sms_allowed_prefixes` and its HTTP Sender.',
    );
  }
  if (!error || isPersonsError(error)) return;
  report(`A ${kind} flow was answered with "${error.code.replace(/[^\w]/g, '')}".`);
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

/** The first step of one of the ways that send a code. `links` lead to the other ways. */
export function CodeWay({
  way,
  flow,
  flowId,
  error,
  focusHeading,
  defaultCountry,
  links,
  look,
}: {
  way: Exclude<FlowWay, 'password'>;
  flow: BrowserFlow;
  flowId: string;
  /** What is to be said on this form of what was tried. */
  error: BrowserFlow['error'];
  /** For a person who has just come from another way. */
  focusHeading: boolean;
  defaultCountry: PhoneCountry | undefined;
  links: ReactNode;
  look: Look;
}) {
  const { language, action, csrf_token: csrfToken, values } = flow;
  const words = messages[language];
  const said = error && codeFlowError(error, flow.step, language);
  const field = said?.field === (way === 'email_code' ? 'email' : 'phone') ? said : undefined;
  const message = said && !field ? said.message : undefined;
  const byEmail = way === 'email_code';
  return (
    <Card
      language={language}
      heading={byEmail ? words.askCodeHeading : words.phoneHeading}
      lead={byEmail ? words.askCodeLead : words.phoneLead}
      {...(focusHeading ? { focusOn: 'flow-message' } : {})}
      {...look}
    >
      {byEmail ? (
        <>
          <div className="ae-alert" role="alert" id="flow-message">
            {message}
          </div>
          <EmailCodeForm
            key={action}
            language={language}
            action={action}
            csrfToken={csrfToken}
            email={values['email'] ?? ''}
            error={field?.message}
            focused={error !== undefined}
            describedBy={message ? 'flow-message' : undefined}
          />
        </>
      ) : (
        <PhoneCodeForm
          key={action}
          language={language}
          action={action}
          csrfToken={csrfToken}
          flowId={flowId}
          phone={values['phone'] ?? ''}
          error={field?.message}
          message={message}
          focused={error !== undefined}
          defaultCountry={defaultCountry}
        />
      )}
      {links}
    </Card>
  );
}

/** What the step of a code says, which depends on what the code does. */
export type CodeWords = Pick<Messages, 'codeSentEmail' | 'codeSentPhone' | 'notAvailable'>;

// What `codeFlowError` says of a set-up that does not work is in the words of signing in.
function saidOf(flow: BrowserFlow, notAvailable: string) {
  const { error, language } = flow;
  const said = error && codeFlowError(error, flow.step, language);
  return said?.message === messages[language].notAvailable
    ? { ...said, message: notAvailable }
    : said;
}

/** The step `code`: the code that was sent, another one, and another address. */
export function CodeStep({ flow, text, look }: { flow: BrowserFlow; text: CodeWords; look: Look }) {
  const { language, action, csrf_token: csrfToken, error, sent_to: to = '' } = flow;
  const words = messages[language];
  const ways = drawnWays(flow, ['code', 'new_code', 'start_over']);
  reportFlowError(flow);
  const said = saidOf(flow, text.notAvailable);
  // An address can begin with "+" too.
  const byPhone = /^\+\d+$/.test(to);
  const message = said && !said.field ? said.message : undefined;
  return (
    <Card
      language={language}
      heading={words.codeHeading}
      lead={byPhone ? text.codeSentPhone(to) : text.codeSentEmail(to)}
      // The field takes the focus where something is wrong, and the heading otherwise.
      {...(error ? {} : { focusOn: flow.has_link ? 'flow-has-link' : 'flow-message' })}
      {...look}
    >
      {flow.has_link ? (
        <p className="ae-hint" id="flow-has-link">
          {flowCodeMessages[language].hasLink}
        </p>
      ) : null}
      <div className="ae-alert" role="alert" id="flow-message">
        {message}
      </div>
      {ways.has('code') ? (
        <CodeFlowForm
          key={action}
          language={language}
          action={action}
          csrfToken={csrfToken}
          error={said?.field === 'code' ? said.message : undefined}
          describedBy={message ? 'flow-message' : undefined}
        />
      ) : null}
      <div className="ae-who">
        {ways.has('new_code') ? (
          <NewCodeForm
            language={language}
            action={action}
            csrfToken={csrfToken}
            seconds={flow.resend_after_seconds ?? 0}
          />
        ) : null}
        {ways.has('start_over') ? (
          <FlowForm action={action} csrfToken={csrfToken} method="start_over">
            <FlowSubmit className="ae-link">
              {byPhone ? words.otherPhone : words.otherEmail}
            </FlowSubmit>
          </FlowForm>
        ) : null}
      </div>
    </Card>
  );
}

/** What the step of a link says, which depends on what the link does. */
export interface LinkWords {
  heading: string;
  lead: string;
  /** The button that uses the link. */
  confirm: string;
  /** The button for where the link can be used no more. */
  back: string;
  /** Said where the link can be used no more. */
  broken: string;
  notAvailable: string;
}

/** The step `link`: nothing is used until the button is pressed. */
export function LinkStep({ flow, text, look }: { flow: BrowserFlow; text: LinkWords; look: Look }) {
  const { language, action, csrf_token: csrfToken, error, signed_in: signedIn } = flow;
  const ways = drawnWays(flow, ['continue', 'start_over']);
  reportFlowError(flow);
  const kept = ways.has('continue');
  // A link that is kept no more is said to be of no use, whatever was wrong with it.
  const message = !kept ? text.broken : saidOf(flow, text.notAvailable)?.message;
  const focusOn = [message && 'flow-message', kept && signedIn && 'flow-signed-in']
    .filter(Boolean)
    .join(' ');
  return (
    <Card
      language={language}
      heading={text.heading}
      lead={kept ? text.lead : ''}
      {...(focusOn ? { focusOn } : {})}
      {...look}
    >
      {kept && signedIn ? (
        <p className="ae-hint" id="flow-signed-in">
          {flowCodeMessages[language].signedInAlready}
        </p>
      ) : null}
      <div className="ae-alert" role="alert" id="flow-message">
        {message}
      </div>
      {kept ? (
        <FlowForm action={action} csrfToken={csrfToken} method="continue">
          <FlowSubmit>{text.confirm}</FlowSubmit>
        </FlowForm>
      ) : null}
      {/* One button at first. The other way is offered once there is a reason to take it. */}
      {ways.has('start_over') && (!kept || error) ? (
        <FlowForm action={action} csrfToken={csrfToken} method="start_over">
          <FlowSubmit className={kept ? 'ae-link' : 'ae-submit'}>{text.back}</FlowSubmit>
        </FlowForm>
      ) : null}
    </Card>
  );
}
