'use client';

import {
  createClient,
  createSignInFlow,
  messages,
  passwordResetMessages,
  secondStepMessages,
  type Language,
  type Messages,
  type PhoneCountry,
  type SignInError,
  type SignInWays,
} from '@katipwork/auth-engine-core';
import { useEffect, useId, useRef, useState, useSyncExternalStore, type SubmitEvent } from 'react';
import { Card, type Look } from './card.js';
import { useCodeSignIn } from './code-sign-in.js';
import { PageLink } from './page-link.js';
import { PasswordSetNotice } from './password-set-notice.js';
import { SecondStep } from './second-step.js';

/** Where the route of the library is mounted in an application. */
const route = '/auth-engine/v1';

const describe = (words: Messages, ended: string, error: SignInError) => {
  switch (error.kind) {
    case 'ended':
      return ended;
    case 'wrong_credentials':
      return words.wrongCredentials;
    case 'wait':
      return words.wait(error.seconds);
    case 'unreachable':
      return words.unreachable;
    case 'not_available':
      return words.notAvailable;
    case 'sms_limit':
      return words.smsLimit(error.seconds);
    case 'broken_link':
      return words.brokenLink;
    // These stand under their field.
    case 'wrong_code':
    case 'invalid_phone':
    case 'phone_not_allowed':
      return null;
  }
};

const never = () => () => {};

export function SignInForm({
  language,
  afterSignIn,
  initialError,
  ways,
  defaultCountry,
  signUp,
  forgotPassword,
  ...brand
}: Look & {
  language: Language;
  afterSignIn: string;
  initialError?: SignInError;
  ways: SignInWays;
  defaultCountry?: PhoneCountry;
  /** The page for signing up, where the Tenant takes new accounts. */
  signUp?: string;
  forgotPassword?: string;
}) {
  const [client] = useState(() =>
    createClient({
      baseUrl: route,
      headers: {},
      fetch: (url, init) => fetch(url, { ...init, cache: 'no-store' }),
    }),
  );
  const [flow] = useState(() => createSignInFlow(client, initialError));
  const state = useSyncExternalStore(flow.subscribe, flow.getState, flow.getState);
  // Before React has taken over, a submit would be the browser's own.
  const ready = useSyncExternalStore(
    never,
    () => true,
    () => false,
  );
  const [shown, setShown] = useState(false);
  const [invalid, setInvalid] = useState<{ email?: boolean; password?: boolean }>({});
  const emailInput = useRef<HTMLInputElement>(null);
  // Set when the second step was left, so that the focus is put on the screen that follows.
  const returned = useRef(false);
  // The notice of a new password is for the screen that the person arrives at.
  const [left, setLeft] = useState(false);
  const id = useId();
  const words = messages[language];
  const ended = state.status === 'ready' && state.error?.kind === 'ended';
  const code = useCodeSignIn({
    flow,
    state,
    ready,
    language,
    ways,
    defaultCountry,
    signUp,
    describedBy: ended ? `${id}alert` : undefined,
    // What was said of the fields of the password form is of no use once it was left.
    onLeave: () => {
      setLeft(true);
      setInvalid({});
      setShown(false);
    },
  });
  const { headingRef, field: codeField } = code;

  useEffect(() => {
    // A whole navigation, so that nothing drawn for a signed-out person is shown again.
    if (state.status === 'signed_in') window.location.assign(afterSignIn);
  }, [state.status, afterSignIn]);

  useEffect(() => {
    if (state.status !== 'ready' || !returned.current) return;
    returned.current = false;
    // An explanation is read with the field that the focus lands on. The first screen is the
    // password form, or the phone screen for a Tenant that takes numbers only.
    if (state.error) (emailInput.current ?? codeField.current)?.focus();
    else headingRef.current?.focus();
  }, [state, headingRef, codeField]);

  const submit = (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();
    const field = (name: string) =>
      event.currentTarget.elements.namedItem(name) as HTMLInputElement;
    const email = field('email');
    const password = field('password');
    // The browser says what is wrong; the words are ours, in the language of the page.
    const wrong = { email: !email.validity.valid, password: !password.validity.valid };
    setInvalid(wrong);
    if (wrong.email) return email.focus();
    if (wrong.password) return password.focus();
    void flow.submitPassword({ email: email.value, password: password.value });
  };
  const fieldState = (name: 'email' | 'password') => ({
    'aria-invalid': invalid[name] || undefined,
    'aria-describedby': invalid[name] ? `${id}${name}-error` : undefined,
    onChange: () => setInvalid((now) => ({ ...now, [name]: false })),
  });
  const fieldError = (name: 'email' | 'password', message: string) =>
    invalid[name] ? (
      <span className="ae-field-error" id={`${id}${name}-error`}>
        {message}
      </span>
    ) : null;
  const busy = state.status === 'submitting' || state.status === 'signed_in';

  if (state.status === 'pending') {
    return (
      <SecondStep
        client={client}
        pending={state.pending}
        language={language}
        afterSignIn={afterSignIn}
        brand={brand}
        defaultCountry={defaultCountry}
        onLeave={(error) => {
          returned.current = true;
          setShown(false);
          setInvalid({});
          flow.restart(error);
        }}
      />
    );
  }

  return (
    <Card
      language={language}
      heading={code.screen?.heading ?? words.signIn}
      headingRef={headingRef}
      lead={code.screen?.lead ?? words.signInLead}
      {...brand}
    >
      {left ? null : <PasswordSetNotice language={language} />}
      {/* Both regions are there from the start, so that what appears in them is announced. */}
      <div className="ae-alert" role="alert" id={`${id}alert`}>
        {/* Put in by the browser, also when the server knew it: what is in the page from
              the start is not announced. */}
        {ready && state.status === 'ready'
          ? (code.alert ??
            (state.error ? describe(words, secondStepMessages[language].ended, state.error) : null))
          : null}
      </div>
      {code.screen ? (
        code.screen.body
      ) : (
        <form className="ae-form" method="post" noValidate onSubmit={submit}>
          <div className="ae-field">
            <label htmlFor={`${id}email`}>{words.email}</label>
            <input
              id={`${id}email`}
              name="email"
              type="email"
              autoComplete="username"
              autoCapitalize="none"
              spellCheck={false}
              required
              ref={emailInput}
              defaultValue={code.email}
              {...fieldState('email')}
              {...(ended && !invalid.email ? { 'aria-describedby': `${id}alert` } : {})}
            />
            {fieldError('email', words.enterEmail)}
          </div>
          <div className="ae-field">
            {/* The link stands beside the label and not in it, which would name the field. */}
            <div className="ae-label-row">
              <label htmlFor={`${id}password`}>{words.password}</label>
              <PageLink href={forgotPassword}>
                {passwordResetMessages[language].forgotLink}
              </PageLink>
            </div>
            <div className="ae-password">
              <input
                id={`${id}password`}
                name="password"
                type={shown ? 'text' : 'password'}
                autoComplete="current-password"
                autoCapitalize="none"
                spellCheck={false}
                required
                {...fieldState('password')}
              />
              <button
                type="button"
                className="ae-show"
                aria-label={shown ? words.hidePassword : words.showPassword}
                aria-controls={`${id}password`}
                onClick={() => setShown(!shown)}
              >
                {shown ? words.hide : words.show}
              </button>
            </div>
            {fieldError('password', words.enterPassword)}
          </div>
          {/* Not disabled while it sends, which would take the focus away from it. */}
          <button
            type="submit"
            className="ae-submit"
            disabled={!ready}
            aria-disabled={busy || undefined}
          >
            {words.signIn}
          </button>
          {code.links}
        </form>
      )}
    </Card>
  );
}
