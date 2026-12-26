'use client';

// It works before and without its script, which only shows the password, says what is missing
// and, as every form of a flow does, holds back a second press.
import { messages, passwordResetMessages, type Language } from '@katipwork/auth-engine-core';
import { useId, useState, useSyncExternalStore, type SubmitEvent } from 'react';
import { FlowForm, FlowSubmit } from './flow-form.js';
import { PageLink } from './page-link.js';

const never = () => () => {};

export function PasswordFlowForm({
  language,
  action,
  csrfToken,
  email,
  describedBy,
  forgotPasswordUrl,
}: {
  language: Language;
  /** The `action` of the flow, and nothing else. */
  action: string;
  csrfToken: string;
  email: string;
  /** The id of what was wrong the last time, or of why the person is here. */
  describedBy: string | undefined;
  /** The `password_reset_url` of the flow, as it gives it. */
  forgotPasswordUrl: string | undefined;
}) {
  const ready = useSyncExternalStore(
    never,
    () => true,
    () => false,
  );
  const [shown, setShown] = useState(false);
  const [invalid, setInvalid] = useState<{ email?: boolean; password?: boolean }>({});
  const id = useId();
  const words = messages[language];
  // The field to type in again: the password, unless there is no address to go with it.
  const focused = describedBy ? (email ? 'password' : 'email') : undefined;

  const submit = (event: SubmitEvent<HTMLFormElement>) => {
    const field = (name: string) =>
      event.currentTarget.elements.namedItem(name) as HTMLInputElement;
    const wrong = {
      email: !field('email').validity.valid,
      password: !field('password').validity.valid,
    };
    setInvalid(wrong);
    if (wrong.email || wrong.password) {
      event.preventDefault();
      field(wrong.email ? 'email' : 'password').focus();
    }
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
    <FlowForm
      action={action}
      csrfToken={csrfToken}
      method="password"
      // The browser's own words stand in until ours can be shown.
      noValidate={ready}
      onSubmit={submit}
    >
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
        {/* The link stands beside the label and not in it, which would name the field. */}
        <div className="ae-label-row">
          <label htmlFor={`${id}password`}>{words.password}</label>
          {/* A plain link: one that is fetched ahead would begin flows. */}
          <PageLink href={forgotPasswordUrl}>{passwordResetMessages[language].forgotLink}</PageLink>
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
      <FlowSubmit>{words.signIn}</FlowSubmit>
    </FlowForm>
  );
}
