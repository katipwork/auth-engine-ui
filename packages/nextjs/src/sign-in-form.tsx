'use client';

import {
  createClient,
  createSignInFlow,
  messages,
  type Language,
  type Messages,
  type PhoneCountry,
  type SignInError,
  type SignInWays,
} from '@katipwork/auth-engine-core';
import { useEffect, useId, useRef, useState, useSyncExternalStore, type SubmitEvent } from 'react';
import { Card, type Brand } from './card.js';
import { useCodeSignIn } from './code-sign-in.js';

/** Where the route of the library is mounted in an application. */
const route = '/auth-engine/v1';

const describe = (words: Messages, error: SignInError) => {
  switch (error.kind) {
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
  ...brand
}: Brand & {
  language: Language;
  afterSignIn: string;
  initialError?: SignInError;
  ways: SignInWays;
  defaultCountry?: PhoneCountry;
}) {
  const [flow] = useState(() =>
    createSignInFlow(
      createClient({
        baseUrl: route,
        headers: {},
        fetch: (url, init) => fetch(url, { ...init, cache: 'no-store' }),
      }),
      initialError,
    ),
  );
  const state = useSyncExternalStore(flow.subscribe, flow.getState, flow.getState);
  // Before React has taken over, a submit would be the browser's own.
  const ready = useSyncExternalStore(
    never,
    () => true,
    () => false,
  );
  const [shown, setShown] = useState(false);
  const [invalid, setInvalid] = useState<{ email?: boolean; password?: boolean }>({});
  const notice = useRef<HTMLDivElement>(null);
  const id = useId();
  const words = messages[language];
  const code = useCodeSignIn({
    flow,
    state,
    ready,
    language,
    ways,
    defaultCountry,
    // What was said of the fields of the password form is of no use once it was left.
    onLeave: () => {
      setInvalid({});
      setShown(false);
    },
  });

  useEffect(() => {
    // A whole navigation, so that nothing drawn for a signed-out person is shown again.
    if (state.status === 'signed_in') window.location.assign(afterSignIn);
  }, [state.status, afterSignIn]);

  useEffect(() => {
    // The form is gone, and the focus would go with it.
    if (state.status === 'pending') notice.current?.focus();
  }, [state.status]);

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

  return (
    <Card
      language={language}
      heading={code.screen?.heading ?? words.signIn}
      headingRef={code.headingRef}
      lead={code.screen?.lead ?? words.signInLead}
      {...brand}
    >
      {/* Both regions are there from the start, so that what appears in them is announced. */}
      <div className="ae-alert" role="alert">
        {/* Put in by the browser, also when the server knew it: what is in the page from
              the start is not announced. */}
        {ready && state.status === 'ready'
          ? (code.alert ?? (state.error ? describe(words, state.error) : null))
          : null}
      </div>
      <div className="ae-notice" role="status" ref={notice} tabIndex={-1}>
        {state.status === 'pending' ? words.unsupportedStep : null}
      </div>
      {state.status === 'pending' ? null : code.screen ? (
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
              defaultValue={code.email}
              {...fieldState('email')}
            />
            {fieldError('email', words.enterEmail)}
          </div>
          <div className="ae-field">
            <label htmlFor={`${id}password`}>{words.password}</label>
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
