'use client';

// The password fields of the account page and of the proof. The forms work before and without
// their script, which shows the password, says what is missing and holds back a second press.
import {
  accountMessages,
  checkNewPassword,
  messages,
  type Language,
  type PasswordRefusal,
} from '@katipwork/auth-engine-core';
import { useId, useState, type SubmitEvent } from 'react';
import { FieldError } from './field-error.js';
import { useReady } from './flow-code-forms.js';
import { FlowForm, FlowSubmit } from './flow-form.js';
import { NewPasswordField } from './new-password-field.js';

interface Posted {
  language: Language;
  /** The `action` of the flow, and nothing else. */
  action: string;
  csrfToken: string;
}

/** A password that the account has, with its button that shows it. */
function PasswordField({
  language,
  name,
  label,
  error,
  autoFocus,
  describedBy,
  onChange,
}: {
  language: Language;
  name: 'password' | 'current_password';
  label: string;
  error: string | undefined;
  autoFocus: boolean;
  describedBy: string | undefined;
  onChange: () => void;
}) {
  const ready = useReady();
  const [shown, setShown] = useState(false);
  const id = useId();
  const words = messages[language];
  return (
    <div className="ae-field">
      <label htmlFor={id}>{label}</label>
      <div className="ae-password">
        <input
          id={id}
          name={name}
          type={shown ? 'text' : 'password'}
          autoComplete="current-password"
          autoCapitalize="none"
          spellCheck={false}
          required
          autoFocus={autoFocus}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? `${id}error` : describedBy}
          onChange={onChange}
        />
        {ready ? (
          <button
            type="button"
            className="ae-show"
            aria-label={shown ? words.hidePassword : words.showPassword}
            aria-controls={id}
            onClick={() => setShown(!shown)}
          >
            {shown ? words.hide : words.show}
          </button>
        ) : null}
      </div>
      <FieldError id={`${id}error`}>{error}</FieldError>
    </div>
  );
}

// For a password manager, which is to know whose password it saves. With no name it is not posted.
const WhoseIt = ({ username }: { username: string | undefined }) =>
  username ? (
    <input type="text" autoComplete="username" value={username} readOnly hidden />
  ) : null;

/** `change_password`, or without `current` the way `set_password`. */
export function PasswordForm({
  language,
  action,
  csrfToken,
  change,
  username,
  minLength,
  currentError,
  refusal,
  describedBy,
}: Posted & {
  change: boolean;
  username: string | undefined;
  minLength: number;
  /** What is wrong with the current password. */
  currentError?: string | undefined;
  /** Why the new one was refused. */
  refusal?: PasswordRefusal | undefined;
  /** The id of what was said above the form. */
  describedBy: string | undefined;
}) {
  const ready = useReady();
  const [missing, setMissing] = useState(false);
  const [edited, setEdited] = useState<{ current?: boolean; next?: boolean }>({});
  const [unsent, setUnsent] = useState<PasswordRefusal>();
  const words = messages[language];
  const own = accountMessages[language];

  const submit = (event: SubmitEvent<HTMLFormElement>) => {
    const field = (name: string) =>
      event.currentTarget.elements.namedItem(name) as HTMLInputElement;
    const none = change && !field('current_password').value;
    const wrong = checkNewPassword(field('password').value, minLength);
    setMissing(none);
    setUnsent(wrong);
    if (!none && !wrong) return;
    event.preventDefault();
    field(none ? 'current_password' : 'password').focus();
  };

  return (
    <FlowForm
      action={action}
      csrfToken={csrfToken}
      method={change ? 'change_password' : 'set_password'}
      noValidate={ready}
      onSubmit={submit}
    >
      <WhoseIt username={username} />
      {change ? (
        <PasswordField
          language={language}
          name="current_password"
          label={own.currentPassword}
          error={missing ? words.enterPassword : edited.current ? undefined : currentError}
          autoFocus={currentError !== undefined}
          describedBy={describedBy}
          onChange={() => {
            setMissing(false);
            setEdited((now) => ({ ...now, current: true }));
          }}
        />
      ) : null}
      <NewPasswordField
        words={words}
        label={own.newPassword}
        minLength={minLength}
        refusal={unsent ?? (edited.next ? undefined : refusal)}
        canShow={ready}
        autoFocus={currentError === undefined && refusal !== undefined}
        describedBy={change ? undefined : describedBy}
        onChange={() => {
          setUnsent(undefined);
          setEdited((now) => ({ ...now, next: true }));
        }}
      />
      <FlowSubmit>{change ? own.changePassword : own.setPassword}</FlowSubmit>
    </FlowForm>
  );
}

/** The password as a proof. */
export function ProofPasswordForm({
  language,
  action,
  csrfToken,
  error,
  describedBy,
}: Posted & { error?: string | undefined; describedBy: string | undefined }) {
  const ready = useReady();
  const [missing, setMissing] = useState(false);
  const [edited, setEdited] = useState(false);
  const words = messages[language];

  const submit = (event: SubmitEvent<HTMLFormElement>) => {
    const field = event.currentTarget.elements.namedItem('password') as HTMLInputElement;
    setMissing(!field.value);
    if (field.value) return;
    event.preventDefault();
    field.focus();
  };

  return (
    <FlowForm
      action={action}
      csrfToken={csrfToken}
      method="password"
      noValidate={ready}
      onSubmit={submit}
    >
      <PasswordField
        language={language}
        name="password"
        label={words.password}
        error={missing ? words.enterPassword : edited ? undefined : error}
        autoFocus={error !== undefined || describedBy !== undefined}
        describedBy={describedBy}
        onChange={() => {
          setMissing(false);
          setEdited(true);
        }}
      />
      <FlowSubmit>{accountMessages[language].confirm}</FlowSubmit>
    </FlowForm>
  );
}
