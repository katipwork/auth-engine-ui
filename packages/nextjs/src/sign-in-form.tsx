'use client';

import '@katipwork/auth-engine-tokens/tokens.css';
import './sign-in.css';
import {
  createClient,
  createSignInFlow,
  messages,
  type Language,
  type Messages,
  type SignInError,
} from '@katipwork/auth-engine-core';
import { rootClass } from '@katipwork/auth-engine-tokens';
import { useEffect, useId, useState, useSyncExternalStore, type SubmitEvent } from 'react';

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
  }
};

const never = () => () => {};

export function SignInForm({
  language,
  afterSignIn,
  initialError,
}: {
  language: Language;
  afterSignIn: string;
  initialError?: SignInError;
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
  const id = useId();
  const words = messages[language];

  useEffect(() => {
    // A whole navigation, so that nothing drawn for a signed-out person is shown again.
    if (state.status === 'signed_in') window.location.assign(afterSignIn);
  }, [state.status, afterSignIn]);

  const submit = (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    void flow.submitPassword({
      email: String(data.get('email')),
      password: String(data.get('password')),
    });
  };
  const busy = state.status === 'submitting' || state.status === 'signed_in';

  return (
    <div className={`${rootClass} ae-sign-in`} lang={language}>
      <div className="ae-card">
        <div className="ae-header">
          <h1 className="ae-heading">{words.signIn}</h1>
          <p className="ae-lead">{words.signInLead}</p>
        </div>
        {/* Both regions are there from the start, so that what appears in them is announced. */}
        <div className="ae-alert" role="alert">
          {state.status === 'ready' && state.error ? describe(words, state.error) : null}
        </div>
        <div className="ae-notice" role="status">
          {state.status === 'pending' ? words.unsupportedStep : null}
        </div>
        {state.status === 'pending' ? null : (
          <form className="ae-form" method="post" onSubmit={submit}>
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
              />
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
          </form>
        )}
      </div>
    </div>
  );
}
