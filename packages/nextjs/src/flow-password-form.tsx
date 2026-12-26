'use client';

// A plain form that the browser posts to auth-engine. It works before and without its script,
// which only shows the password, says what is missing and holds back a second press.
import { messages, type Language } from '@katipwork/auth-engine-core';
import { useEffect, useId, useRef, useState, useSyncExternalStore, type SubmitEvent } from 'react';

const never = () => () => {};

export function PasswordFlowForm({
  language,
  action,
  csrfToken,
  email,
  describedBy,
}: {
  language: Language;
  /** The `action` of the flow, and nothing else. */
  action: string;
  csrfToken: string;
  email: string;
  /** The id of what was wrong the last time. */
  describedBy: string | undefined;
}) {
  const ready = useSyncExternalStore(
    never,
    () => true,
    () => false,
  );
  const [shown, setShown] = useState(false);
  const [sent, setSent] = useState(false);
  const [invalid, setInvalid] = useState<{ email?: boolean; password?: boolean }>({});
  const sending = useRef(false);
  const id = useId();
  const words = messages[language];
  // The field to type in again: the password, unless there is no address to go with it.
  const focused = describedBy ? (email ? 'password' : 'email') : undefined;

  // A page that the browser brings back keeps its state, and its button has to work.
  useEffect(() => {
    const again = () => {
      sending.current = false;
      setSent(false);
    };
    window.addEventListener('pageshow', again);
    return () => window.removeEventListener('pageshow', again);
  }, []);

  const submit = (event: SubmitEvent<HTMLFormElement>) => {
    if (sending.current) return event.preventDefault();
    const field = (name: string) =>
      event.currentTarget.elements.namedItem(name) as HTMLInputElement;
    const wrong = {
      email: !field('email').validity.valid,
      password: !field('password').validity.valid,
    };
    setInvalid(wrong);
    if (wrong.email || wrong.password) {
      event.preventDefault();
      return field(wrong.email ? 'email' : 'password').focus();
    }
    sending.current = true;
    setSent(true);
  };
  const fieldState = (name: 'email' | 'password') => ({
    // Read with the field that is given the focus when the page has loaded.
    autoFocus: focused === name,
    'aria-invalid': invalid[name] || undefined,
    'aria-describedby': invalid[name]
      ? `${id}${name}-error`
      : focused === name
        ? describedBy
        : undefined,
    onChange: () => setInvalid((now) => ({ ...now, [name]: false })),
  });
  const fieldError = (name: 'email' | 'password', message: string) =>
    invalid[name] ? (
      <span className="ae-field-error" id={`${id}${name}-error`}>
        {message}
      </span>
    ) : null;

  return (
    // The browser's own words stand in until ours can be shown.
    <form className="ae-form" method="post" action={action} noValidate={ready} onSubmit={submit}>
      <input type="hidden" name="csrf_token" value={csrfToken} />
      <input type="hidden" name="method" value="password" />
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
          defaultValue={email}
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
          {/* Not there where it could do nothing. */}
          {ready ? (
            <button
              type="button"
              className="ae-show"
              aria-label={shown ? words.hidePassword : words.showPassword}
              aria-controls={`${id}password`}
              onClick={() => setShown(!shown)}
            >
              {shown ? words.hide : words.show}
            </button>
          ) : null}
        </div>
        {fieldError('password', words.enterPassword)}
      </div>
      {/* Not disabled while it sends, which would take the focus away from it. */}
      <button type="submit" className="ae-submit" aria-disabled={sent || undefined}>
        {words.signIn}
      </button>
    </form>
  );
}
