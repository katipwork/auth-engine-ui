// The steps of the second step, server side: `second_factor`, `enrolment`, `recovery_codes`,
// `identifier` and `identifier_code`. They are of a flow of any kind.
import {
  messages,
  secondStepFlowError,
  secondStepMessages,
  traitErrorOf,
  traitFieldsOf,
  type BrowserFlow,
  type PhoneCountry,
  type TraitWords,
} from '@katipwork/auth-engine-core';
import type { ReactNode } from 'react';
import { Card, type Look } from './card.js';
import { CancelWay } from './flow-cancel.js';
import { CodeFlowForm, EmailCodeForm, NewCodeForm, PhoneCodeForm } from './flow-code-forms.js';
import { reportFlowError } from './flow-code-steps.js';
import { FlowForm, FlowSubmit } from './flow-form.js';
import { drawnWays } from './flow-page.js';
import { qrCodeOf } from './flow-qr.js';
import {
  CopyKey,
  NotBroughtBack,
  RecoveryCodesForm,
  RecoveryFlowForm,
  StartOverForm,
  TraitsForm,
} from './flow-second-step-forms.js';
import './flow-codes.css';
import './second-step.css';
import './flow-second-step.css';

interface Step {
  flow: BrowserFlow;
  look: Look;
}

/** What the `?flow=` of the page and the rest of its address say. */
interface Query {
  id: string;
  way: string | string[] | undefined;
}

/** The screen of a step of the second step, or nothing where the flow is at another step. */
export function drawSecondStep(
  flow: BrowserFlow,
  look: Look,
  query: Query,
  defaultCountry: PhoneCountry | undefined,
  words: TraitWords | undefined,
): ReactNode {
  switch (flow.step) {
    case 'second_factor':
      return <SecondFactor flow={flow} look={look} query={query} />;
    case 'enrolment':
      return <Enrolment flow={flow} look={look} />;
    case 'recovery_codes':
      return <RecoveryCodes flow={flow} look={look} />;
    case 'identifier':
      return (
        <Identifier flow={flow} look={look} flowId={query.id} defaultCountry={defaultCountry} />
      );
    case 'identifier_code':
      return <IdentifierCode flow={flow} look={look} />;
    case 'traits':
      return <Traits flow={flow} look={look} words={words} />;
    default:
      return null;
  }
}

/**
 * Writes to the log what a person did not bring about, and hands back what is to be said: under
 * the field of the screen where it is about that one, and else over the form.
 */
function wrong(flow: BrowserFlow, field: 'code' | 'email' | 'phone', address?: 'email' | 'phone') {
  const said = secondStepFlowError(flow, address);
  if (said) reportFlowError(flow);
  const here = said?.field === field;
  return {
    underField: here ? said.message : undefined,
    overForm: here ? undefined : said?.message,
  };
}

/**
 * A screen of this step. The heading takes the focus as the page loads, unless something was
 * wrong: then a field does, or the heading with what was wrong where there is no field.
 */
function Screen({
  flow,
  look,
  heading,
  lead,
  said,
  field = true,
  children,
}: Step & {
  heading: string;
  lead: string;
  said: { underField: string | undefined; overForm: string | undefined };
  /** Whether the screen has a field that takes the focus where something is wrong. */
  field?: boolean;
  children: ReactNode;
}) {
  const focusOn =
    said.underField || (said.overForm && field) ? undefined : said.overForm ? 'flow-message' : '';
  return (
    <Card
      language={flow.language}
      heading={heading}
      lead={lead}
      {...(focusOn === undefined ? {} : { focusOn })}
      {...look}
    >
      {/* There from the start, so that the field with the focus can be described by it. */}
      <div className="ae-alert" role="alert" id="flow-message">
        {said.overForm}
      </div>
      {children}
    </Card>
  );
}

// `start_over` is at each of these steps but that of the Recovery Codes, and "Cancel" stands under
// it in a sign-in for another application. `children` are the links that stand over it.
function BackToSignIn({
  flow,
  className = 'ae-link',
  children,
}: {
  flow: BrowserFlow;
  className?: 'ae-submit' | 'ae-link';
  children?: ReactNode;
}) {
  return (
    <>
      <div className="ae-links">
        {children}
        {flow.methods.some(({ method }) => method === 'start_over') ? (
          <StartOverForm action={flow.action} csrfToken={flow.csrf_token} className={className}>
            {messages[flow.language].backToSignIn}
          </StartOverForm>
        ) : null}
      </div>
      <CancelWay flow={flow} />
    </>
  );
}

function SecondFactor({ flow, look, query }: Step & { query: Query }) {
  const { language, action, csrf_token: csrfToken } = flow;
  const own = secondStepMessages[language];
  const ways = drawnWays(flow, ['totp', 'recovery_code', 'start_over', 'cancel']);
  const way = query.way === 'recovery_code' ? 'recovery_code' : 'totp';
  // A form that was chosen since the answer is shown as new.
  const said =
    query.way === way ? { underField: undefined, overForm: undefined } : wrong(flow, 'code');
  const app = way === 'totp';
  const other = app ? 'recovery_code' : 'totp';
  const form = {
    language,
    action,
    csrfToken,
    error: said.underField,
    describedBy: said.overForm ? 'flow-message' : undefined,
  };
  return (
    <Screen
      flow={flow}
      look={look}
      heading={app ? own.factorHeading : own.recoveryHeading}
      lead={app ? own.factorLead : own.recoveryLead}
      said={said}
    >
      {app ? (
        <CodeFlowForm key={`${action} totp`} {...form} method="totp" incomplete={own.enterCode} />
      ) : (
        <RecoveryFlowForm key={`${action} recovery`} {...form} />
      )}
      <BackToSignIn flow={flow}>
        {ways.has(other) ? (
          <a className="ae-link" href={`?flow=${query.id}&way=${other}`}>
            {app ? own.useRecoveryCode : own.useApp}
          </a>
        ) : null}
      </BackToSignIn>
    </Screen>
  );
}

function Enrolment({ flow, look }: Step) {
  const { language, action, csrf_token: csrfToken, secret = '', otpauth_url: url = '' } = flow;
  const own = secondStepMessages[language];
  drawnWays(flow, ['confirm', 'start_over', 'cancel']);
  const said = wrong(flow, 'code');
  // Nothing can be confirmed any more, so nothing is shown to scan or to type.
  const gone = ['no_enrolment', 'second_factor_disabled'].includes(flow.error?.code ?? '');
  const picture = gone ? undefined : qrCodeOf(url, own.qrCode);
  return (
    <Screen
      flow={flow}
      look={look}
      heading={own.enrolHeading}
      lead={own.enrolLead(look.appName)}
      said={said}
      field={!gone}
    >
      {gone ? (
        <BackToSignIn flow={flow} className="ae-submit" />
      ) : (
        <>
          <div className="ae-enrolment">
            {picture}
            <div>
              <p>{picture ? own.scan : own.typeKey}</p>
              {/* In groups of four for the eye, and with no space in what is copied. */}
              <p className="ae-secret" id="flow-secret">
                {secret.match(/.{1,4}/g)?.map((group, at) => (
                  <span key={at}>{group}</span>
                ))}
              </p>
              <CopyKey language={language} from="flow-secret" />
            </div>
          </div>
          <CodeFlowForm
            key={action}
            language={language}
            action={action}
            csrfToken={csrfToken}
            method="confirm"
            incomplete={own.enterCode}
            error={said.underField}
            describedBy={said.overForm ? 'flow-message' : undefined}
          />
          <BackToSignIn flow={flow} />
        </>
      )}
      <NotBroughtBack />
    </Screen>
  );
}

// Shown until the person goes on, on a reload too.
function RecoveryCodes({ flow, look }: Step) {
  const { language, action, csrf_token: csrfToken, recovery_codes: codes = [] } = flow;
  const own = secondStepMessages[language];
  drawnWays(flow, ['continue']);
  const said = wrong(flow, 'code');
  return (
    <Screen
      flow={flow}
      look={look}
      heading={own.codesHeading}
      lead={own.codesLead}
      said={said}
      field={false}
    >
      <ul className="ae-codes" id="flow-codes">
        {/* By their place, so that no code is in the tree that a tool may collect. */}
        {codes.map((code, at) => (
          <li key={at}>{code}</li>
        ))}
      </ul>
      <RecoveryCodesForm
        language={language}
        action={action}
        csrfToken={csrfToken}
        from="flow-codes"
      />
      <NotBroughtBack />
    </Screen>
  );
}

function Identifier({
  flow,
  look,
  flowId,
  defaultCountry,
}: Step & { flowId: string; defaultCountry: PhoneCountry | undefined }) {
  const { language, action, csrf_token: csrfToken, values, error } = flow;
  const own = secondStepMessages[language];
  const ways = drawnWays(flow, ['email', 'phone', 'start_over', 'cancel']);
  // One at a time: that of what was sent, and else the first that is missing.
  const sent =
    error?.field === 'phone' || values['phone'] !== undefined
      ? 'phone'
      : values['email'] !== undefined
        ? 'email'
        : undefined;
  const kind =
    sent && ways.has(sent)
      ? sent
      : flow.methods.find(({ method }) => method === 'email' || method === 'phone')?.method ===
          'phone'
        ? 'phone'
        : 'email';
  const said = wrong(flow, kind, kind);
  const byEmail = kind === 'email';
  const heading = byEmail ? own.addEmailHeading : own.addPhoneHeading;
  const lead = byEmail ? own.addEmailLead : own.addPhoneLead;
  const focused = said.underField !== undefined || said.overForm !== undefined;
  // The form of a phone number has its own box for what concerns the whole of it.
  if (!byEmail) {
    return (
      <Card
        language={language}
        heading={heading}
        lead={lead}
        {...(focused ? {} : { focusOn: '' })}
        {...look}
      >
        <PhoneCodeForm
          key={action}
          language={language}
          action={action}
          csrfToken={csrfToken}
          method="phone"
          flowId={flowId}
          phone={values['phone'] ?? ''}
          error={said.underField}
          message={said.overForm}
          focused={focused}
          defaultCountry={defaultCountry}
        />
        <BackToSignIn flow={flow} />
      </Card>
    );
  }
  return (
    <Screen flow={flow} look={look} heading={heading} lead={lead} said={said}>
      <EmailCodeForm
        key={action}
        language={language}
        action={action}
        csrfToken={csrfToken}
        method="email"
        autoComplete="email"
        email={values['email'] ?? ''}
        error={said.underField}
        focused={focused}
        describedBy={said.overForm ? 'flow-message' : undefined}
      />
      <BackToSignIn flow={flow} />
    </Screen>
  );
}

function IdentifierCode({ flow, look }: Step) {
  const { language, action, csrf_token: csrfToken, sent_to: to = '' } = flow;
  const words = messages[language];
  const own = secondStepMessages[language];
  const ways = drawnWays(flow, ['code', 'new_code', 'change_address', 'start_over', 'cancel']);
  // An address can begin with "+" too.
  const byPhone = /^\+\d+$/.test(to);
  const said = wrong(flow, 'code', byPhone ? 'phone' : 'email');
  return (
    <Screen
      flow={flow}
      look={look}
      heading={words.codeHeading}
      lead={byPhone ? own.codeSentPhone(to) : own.codeSentEmail(to)}
      said={said}
    >
      {ways.has('code') ? (
        <CodeFlowForm
          key={action}
          language={language}
          action={action}
          csrfToken={csrfToken}
          error={said.underField}
          describedBy={said.overForm ? 'flow-message' : undefined}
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
        {ways.has('change_address') ? (
          <FlowForm action={action} csrfToken={csrfToken} method="change_address">
            <FlowSubmit className="ae-link">
              {byPhone ? words.otherPhone : words.otherEmail}
            </FlowSubmit>
          </FlowForm>
        ) : null}
      </div>
      <BackToSignIn flow={flow} />
    </Screen>
  );
}

// Asked last, after any way of signing in, of a person who lacks what is required of them now.
function Traits({ flow, look, words }: Step & { words: TraitWords | undefined }) {
  const { language, action, csrf_token: csrfToken } = flow;
  drawnWays(flow, ['traits', 'start_over', 'cancel']);
  const fields = traitFieldsOf(flow, 'traits', words);
  const refused = traitErrorOf(flow, fields);
  const said = refused ? { underField: refused.message, overForm: undefined } : wrong(flow, 'code');
  return (
    <Screen
      flow={flow}
      look={look}
      heading={secondStepMessages[language].traitsHeading}
      lead=""
      said={said}
      field={false}
    >
      <TraitsForm
        key={action}
        language={language}
        action={action}
        csrfToken={csrfToken}
        traits={{ fields, refused }}
      />
      <BackToSignIn flow={flow} />
    </Screen>
  );
}
