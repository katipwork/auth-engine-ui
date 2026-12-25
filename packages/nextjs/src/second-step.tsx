'use client';

import './code-sign-in.css';
import './second-step.css';
import {
  createSecondStepFlow,
  messages,
  secondStepMessages,
  type Client,
  type Language,
  type PendingSignIn,
  type PhoneCountry,
  type SecondStepError,
  type SecondStepState,
  type SignInError,
} from '@katipwork/auth-engine-core';
import { useEffect, useId, useRef, useState, type ReactNode, type SubmitEvent } from 'react';
import { AddressForm } from './address-form.js';
import { Card, type Look } from './card.js';
import { CodeForm } from './code-form.js';
import { QrCode } from './qr-code.js';

/** The name of the file that "Download" makes. */
const fileName = 'recovery-codes.txt';

const warnBeforeLeaving = (event: BeforeUnloadEvent) => {
  event.preventDefault();
  // For browsers that look for this and not for preventDefault().
  event.returnValue = true;
};

const describe = (language: Language, state: SecondStepState, error: SecondStepError) => {
  const words = messages[language];
  const own = secondStepMessages[language];
  switch (error.kind) {
    case 'code_refused':
      return state.step === 'second_factor' && state.method === 'recovery'
        ? own.recoveryCodeRefused
        : own.codeRefused;
    case 'wrong_code':
      return state.step === 'identifier' ? words.wrongCode : own.wrongCode;
    case 'enrolment_expired':
      return own.enrolmentExpired;
    case 'wait':
      return words.wait(error.seconds);
    case 'unreachable':
      return words.unreachable;
    case 'not_available':
      return words.notAvailable;
    case 'sms_limit':
      return words.smsLimit(error.seconds);
    // Said under the field, by the form that has it.
    case 'invalid_email':
    case 'invalid_phone':
    case 'phone_not_allowed':
    case 'identifier_held':
      return null;
  }
};

/**
 * What every way in goes on to with a Pending Sign-in. It replaces the screen that was there, and
 * ends in `afterSignIn`, or in `onLeave` when the person has to begin again or wants to.
 */
export function SecondStep({
  client,
  pending,
  language,
  afterSignIn,
  brand,
  defaultCountry,
  canLeave = true,
  onLeave,
}: {
  client: Client;
  pending: PendingSignIn;
  language: Language;
  afterSignIn: string;
  brand: Look;
  defaultCountry?: PhoneCountry | undefined;
  /** `false` where there is nowhere to go back to, so that no way back is offered. */
  canLeave?: boolean;
  onLeave: (error?: SignInError) => void;
}) {
  const [flow] = useState(() => createSecondStepFlow(client, pending, language));
  const [view, setView] = useState(flow.getState);
  // The address in the QR code that could not be drawn.
  const [undrawn, setUndrawn] = useState<string>();
  // The address or number as it was typed, for somebody who comes back to change it.
  const [typed, setTyped] = useState('');
  const heading = useRef<HTMLHeadingElement>(null);
  const notice = useRef<HTMLDivElement>(null);
  const leave = useRef(onLeave);
  const words = messages[language];
  const own = secondStepMessages[language];

  useEffect(() => {
    leave.current = onLeave;
  });

  // Before the effect that starts the Enrolment, so that nothing it does is missed.
  useEffect(() => {
    const follow = () => {
      const state = flow.getState();
      // While the Recovery Codes are shown, and at no other time.
      if (state.step === 'recovery_codes') {
        window.addEventListener('beforeunload', warnBeforeLeaving);
      } else {
        window.removeEventListener('beforeunload', warnBeforeLeaving);
      }
      if (state.step === 'ended') return leave.current({ kind: 'ended' });
      if (state.step !== 'signed_in') return setView(state);
      // The screen stays until the next page is there, without the codes.
      setView((last) => (last.step === 'recovery_codes' ? { ...last, codes: [] } : last));
      // A whole navigation, so that nothing drawn for a signed-out person is shown again.
      window.location.assign(afterSignIn);
    };
    const unsubscribe = flow.subscribe(follow);
    // Also when this runs again, so that the warning is back and nothing was missed.
    follow();
    return () => {
      unsubscribe();
      window.removeEventListener('beforeunload', warnBeforeLeaving);
    };
  }, [flow, afterSignIn]);

  useEffect(() => {
    void flow.start();
  }, [flow]);

  // The next kind that is missing starts with an empty field.
  const missing = view.step === 'identifier' ? view.kind : undefined;
  const [last, setLast] = useState(missing);
  if (last !== missing) {
    setLast(missing);
    setTyped('');
  }

  // An Enrolment with nothing to scan is a screen of its own: its field, which may have had the
  // focus, is gone.
  const screen =
    view.step === 'second_factor'
      ? view.method
      : view.step === 'enrolment' && !view.enrolment && view.error
        ? 'no_qr_code'
        : view.step === 'identifier'
          ? `${view.kind} ${view.sent ? 'code' : 'address'}`
          : view.step;
  useEffect(() => {
    if (screen === 'unsupported') notice.current?.focus();
    // A field that was just refused keeps the focus, so that what is said of it is read.
    else if (document.activeElement?.getAttribute('aria-invalid') !== 'true') {
      heading.current?.focus();
    }
  }, [screen]);

  const card = (title: string, lead: string, children: ReactNode) => (
    <Card language={language} heading={title} lead={lead} headingRef={heading} {...brand}>
      {children}
    </Card>
  );
  const error = 'error' in view ? view.error : undefined;
  // A refused code is said under its field, and what concerns the whole form in the box above.
  const refusal =
    error?.kind === 'code_refused' || error?.kind === 'wrong_code' ? error : undefined;
  // What is said of an address stands under its field too.
  const ofAddress =
    view.step === 'identifier' && !view.sent && error && describe(language, view, error) === null
      ? error
      : undefined;
  const concern = error && !refusal ? describe(language, view, error) : null;
  const alert = (
    <div className="ae-alert" role="alert">
      {concern}
    </div>
  );
  const said = (refusal && describe(language, view, refusal)) ?? undefined;
  const busy = 'busy' in view && view.busy;
  const back = canLeave ? (
    <button
      type="button"
      className="ae-link"
      aria-disabled={busy || undefined}
      onClick={() => (busy ? undefined : onLeave())}
    >
      {words.backToSignIn}
    </button>
  ) : null;
  const links = <div className="ae-links">{back}</div>;
  const send = (code: string) => void flow.submitCode(code);

  switch (view.step) {
    case 'second_factor': {
      const app = view.method === 'app';
      return card(
        app ? own.factorHeading : own.recoveryHeading,
        app ? own.factorLead : own.recoveryLead,
        <>
          {alert}
          <CodeForm
            key={view.method}
            words={words}
            busy={busy}
            refused={refusal}
            refusal={said}
            label={app ? words.code : own.recoveryCode}
            incomplete={app ? own.enterCode : own.enterRecoveryCode}
            recovery={!app}
            onSubmit={send}
          />
          <div className="ae-links">
            <button
              type="button"
              className="ae-link"
              aria-disabled={busy || undefined}
              onClick={() => flow.useMethod(app ? 'recovery' : 'app')}
            >
              {app ? own.useRecoveryCode : own.useApp}
            </button>
            {back}
          </div>
        </>,
      );
    }
    case 'enrolment': {
      const { enrolment } = view;
      return card(
        own.enrolHeading,
        own.enrolLead(brand.appName),
        <>
          {alert}
          <div className="ae-preparing" role="status">
            {!enrolment && !error ? own.preparing : null}
          </div>
          {enrolment ? (
            <>
              <div className="ae-enrolment">
                <QrCode
                  text={enrolment.otpauthUrl}
                  label={own.qrCode}
                  onFail={() => setUndrawn(enrolment.otpauthUrl)}
                />
                <SecretKey secret={enrolment.secret} language={language}>
                  <p>{undrawn === enrolment.otpauthUrl ? own.typeKey : own.scan}</p>
                </SecretKey>
              </div>
              <CodeForm
                words={words}
                busy={busy}
                refused={refusal}
                refusal={said}
                incomplete={own.enterCode}
                onSubmit={send}
              />
            </>
          ) : error ? (
            <button
              type="button"
              className="ae-submit"
              onClick={() => void flow.restartEnrolment()}
            >
              {error.kind === 'enrolment_expired' ? own.newQrCode : own.tryAgain}
            </button>
          ) : null}
          {links}
        </>,
      );
    }
    case 'identifier': {
      const { kind, sent } = view;
      const email = kind === 'email';
      if (!sent) {
        return card(
          email ? own.addEmailHeading : own.addPhoneHeading,
          email ? own.addEmailLead : own.addPhoneLead,
          <>
            <AddressForm
              key={kind}
              kind={kind}
              language={language}
              defaultCountry={defaultCountry}
              defaultValue={typed}
              busy={busy}
              refused={ofAddress}
              said={concern}
              onAddress={(address, as) => {
                setTyped(as);
                void flow.askCode(address);
              }}
            />
            {links}
          </>,
        );
      }
      return card(
        words.codeHeading,
        email ? own.codeSentEmail(sent.value) : own.codeSentPhone(sent.value),
        <>
          {alert}
          <div className="ae-form">
            <CodeForm
              key={kind}
              words={words}
              busy={busy}
              refused={refusal}
              again={{ at: sent.again, onAgain: () => void flow.askCode(sent.value) }}
              other={
                <button
                  type="button"
                  className="ae-link"
                  aria-disabled={busy || undefined}
                  onClick={flow.changeIdentifier}
                >
                  {email ? words.otherEmail : words.otherPhone}
                </button>
              }
              onSubmit={send}
            />
          </div>
          {links}
        </>,
      );
    }
    case 'recovery_codes':
      return card(
        own.codesHeading,
        own.codesLead,
        <RecoveryCodes codes={view.codes} language={language} onContinue={flow.proceed} />,
      );
    default:
      // A step that is not there yet, shown as the first screen with a notice.
      return card(
        words.signIn,
        words.signInLead,
        <>
          <div className="ae-notice" role="status" ref={notice} tabIndex={-1}>
            {words.unsupportedStep}
          </div>
          {links}
        </>,
      );
  }
}

/** Copying, and whether it worked: `undefined` until it was tried with this text. */
function useCopy(text: string) {
  const [tried, setTried] = useState<{ text: string; copied: boolean }>();
  const copy = async () => {
    setTried(undefined);
    try {
      // Missing outside a secure context, which fails here like a refusal.
      await navigator.clipboard.writeText(text);
      setTried({ text, copied: true });
    } catch {
      setTried({ text, copied: false });
    }
  };
  return [tried?.text === text ? tried.copied : undefined, () => void copy()] as const;
}

/**
 * The key beside the QR code, for typing, or for copying where the phone shows this page. How the
 * copying went is told under both, where there is room for it.
 */
function SecretKey({
  secret,
  language,
  children,
}: {
  secret: string;
  language: Language;
  children: ReactNode;
}) {
  const [copied, copy] = useCopy(secret);
  const own = secondStepMessages[language];
  return (
    <>
      <div>
        {children}
        {/* In groups of four for the eye, and with no space in what is copied. */}
        <p className="ae-secret">
          {secret.match(/.{1,4}/g)?.map((group, at) => (
            <span key={at}>{group}</span>
          ))}
        </p>
        <button type="button" className="ae-plain" onClick={copy}>
          {own.copyKey}
        </button>
      </div>
      <div className="ae-notice" role="status">
        {copied === undefined ? null : copied ? own.copied : own.keyCopyFailed}
      </div>
    </>
  );
}

function RecoveryCodes({
  codes,
  language,
  onContinue,
}: {
  codes: readonly string[];
  language: Language;
  onContinue: () => void;
}) {
  const [unsaved, setUnsaved] = useState(false);
  const id = useId();
  const own = secondStepMessages[language];
  const text = `${codes.join('\n')}\n`;
  const [copied, copy] = useCopy(text);

  // A file made in the browser, with no request.
  const download = () => {
    const url = URL.createObjectURL(new Blob([text], { type: 'text/plain' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = fileName;
    link.click();
    // Not at once: a browser may not have read it yet.
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  const submit = (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();
    const box = event.currentTarget.elements.namedItem('saved') as HTMLInputElement;
    setUnsaved(!box.checked);
    if (!box.checked) return box.focus();
    onContinue();
  };

  return (
    <>
      <ul className="ae-codes">
        {/* By their place, so that no code is in the tree that a tool may collect. */}
        {codes.map((code, at) => (
          <li key={at}>{code}</li>
        ))}
      </ul>
      <div className="ae-two">
        <button type="button" onClick={copy}>
          {own.copy}
        </button>
        <button type="button" onClick={download}>
          {own.download}
        </button>
      </div>
      <div className="ae-notice" role="status">
        {copied === undefined ? null : copied ? own.copied : own.copyFailed}
      </div>
      <form className="ae-form" method="post" noValidate onSubmit={submit}>
        <div className="ae-field">
          <label className="ae-check">
            <input
              type="checkbox"
              name="saved"
              required
              aria-invalid={unsaved || undefined}
              aria-describedby={unsaved ? `${id}error` : undefined}
              onChange={() => setUnsaved(false)}
            />
            <span>{own.saved}</span>
          </label>
          {unsaved ? (
            <span className="ae-field-error" id={`${id}error`}>
              {own.tickSaved}
            </span>
          ) : null}
        </div>
        <button type="submit" className="ae-submit">
          {own.goOn}
        </button>
      </form>
    </>
  );
}
